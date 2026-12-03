// =============================================================
//  Banco de dados: PostgreSQL (produção) ou memória (desenvolvimento)
// =============================================================
import pg from 'pg';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(24) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS matches (
  id SERIAL PRIMARY KEY,
  mode VARCHAR(20) NOT NULL,
  winner SMALLINT,
  duration INT NOT NULL,
  kills_aurora INT NOT NULL DEFAULT 0,
  kills_crepusculo INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS match_players (
  id SERIAL PRIMARY KEY,
  match_id INT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  name VARCHAR(32) NOT NULL,
  is_bot BOOLEAN NOT NULL DEFAULT false,
  team SMALLINT NOT NULL,
  champion VARCHAR(24) NOT NULL,
  level INT NOT NULL DEFAULT 1,
  kills INT NOT NULL DEFAULT 0,
  deaths INT NOT NULL DEFAULT 0,
  assists INT NOT NULL DEFAULT 0,
  cs INT NOT NULL DEFAULT 0,
  gold INT NOT NULL DEFAULT 0,
  damage INT NOT NULL DEFAULT 0,
  items TEXT NOT NULL DEFAULT '',
  win BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS idx_match_players_user ON match_players(user_id);
CREATE INDEX IF NOT EXISTS idx_match_players_match ON match_players(match_id);
`;

class PgStore {
  constructor(url) {
    this.pool = new pg.Pool({ connectionString: url, max: 10 });
    this.kind = 'postgres';
  }
  async init() {
    // espera o banco subir (útil no docker compose)
    for (let i = 0; i < 30; i++) {
      try { await this.pool.query('SELECT 1'); break; }
      catch (e) {
        if (i === 29) throw e;
        console.log(`[db] aguardando PostgreSQL... (${e.code || e.message})`);
        await new Promise(r => setTimeout(r, 2000));
      }
    }
    await this.pool.query(SCHEMA);
    console.log('[db] PostgreSQL conectado e tabelas prontas');
  }
  async createUser(username, hash) {
    const r = await this.pool.query('INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id, username, created_at', [username, hash]);
    return r.rows[0];
  }
  async findUserByName(username) {
    const r = await this.pool.query('SELECT * FROM users WHERE lower(username) = lower($1)', [username]);
    return r.rows[0] || null;
  }
  async getUser(id) {
    const r = await this.pool.query('SELECT id, username, created_at FROM users WHERE id = $1', [id]);
    return r.rows[0] || null;
  }
  async touchLogin(id) { await this.pool.query('UPDATE users SET last_login = now() WHERE id = $1', [id]); }
  async saveMatch(mode, s) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const m = await client.query('INSERT INTO matches (mode, winner, duration, kills_aurora, kills_crepusculo) VALUES ($1,$2,$3,$4,$5) RETURNING id',
        [mode, s.winner, s.duration, s.teams[0].kills, s.teams[1].kills]);
      const id = m.rows[0].id;
      for (const p of s.players) {
        await client.query(`INSERT INTO match_players (match_id, user_id, name, is_bot, team, champion, level, kills, deaths, assists, cs, gold, damage, items, win)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [id, p.userId || null, p.name.slice(0, 32), p.isBot, p.team, p.champId, p.level, p.kills, p.deaths, p.assists, p.cs, p.gold, p.damage, p.items.join(','), p.win]);
      }
      await client.query('COMMIT');
      return id;
    } catch (e) { await client.query('ROLLBACK'); throw e; }
    finally { client.release(); }
  }
  async profile(userId) {
    const tot = await this.pool.query(`SELECT count(*)::int AS games, count(*) FILTER (WHERE win)::int AS wins,
      coalesce(sum(kills),0)::int AS kills, coalesce(sum(deaths),0)::int AS deaths, coalesce(sum(assists),0)::int AS assists
      FROM match_players WHERE user_id = $1`, [userId]);
    const champs = await this.pool.query(`SELECT champion, count(*)::int AS games, count(*) FILTER (WHERE win)::int AS wins
      FROM match_players WHERE user_id = $1 GROUP BY champion ORDER BY games DESC LIMIT 10`, [userId]);
    const recent = await this.pool.query(`SELECT mp.champion, mp.kills, mp.deaths, mp.assists, mp.cs, mp.level, mp.win, mp.items, m.duration, m.mode, m.created_at
      FROM match_players mp JOIN matches m ON m.id = mp.match_id WHERE mp.user_id = $1 ORDER BY m.created_at DESC LIMIT 15`, [userId]);
    return { totals: tot.rows[0], champions: champs.rows, recent: recent.rows };
  }
  async leaderboard() {
    const r = await this.pool.query(`SELECT u.username, count(*)::int AS games, count(*) FILTER (WHERE mp.win)::int AS wins,
      coalesce(sum(mp.kills),0)::int AS kills FROM match_players mp JOIN users u ON u.id = mp.user_id
      GROUP BY u.username ORDER BY wins DESC, games ASC LIMIT 20`);
    return r.rows;
  }
}

class MemoryStore {
  constructor() { this.users = []; this.matches = []; this.players = []; this.kind = 'memória'; }
  async init() { console.log('[db] DATABASE_URL não definido — usando armazenamento em MEMÓRIA (os dados somem ao reiniciar)'); }
  async createUser(username, hash) {
    if (this.users.some(u => u.username.toLowerCase() === username.toLowerCase())) { const e = new Error('duplicado'); e.code = '23505'; throw e; }
    const u = { id: this.users.length + 1, username, password_hash: hash, created_at: new Date() };
    this.users.push(u);
    return { id: u.id, username, created_at: u.created_at };
  }
  async findUserByName(name) { return this.users.find(u => u.username.toLowerCase() === name.toLowerCase()) || null; }
  async getUser(id) { const u = this.users.find(x => x.id === id); return u ? { id: u.id, username: u.username, created_at: u.created_at } : null; }
  async touchLogin() {}
  async saveMatch(mode, s) {
    const id = this.matches.length + 1;
    this.matches.push({ id, mode, winner: s.winner, duration: s.duration, created_at: new Date() });
    for (const p of s.players) this.players.push({ match_id: id, user_id: p.userId || null, ...p, champion: p.champId, items: p.items.join(',') });
    return id;
  }
  async profile(userId) {
    const mine = this.players.filter(p => p.user_id === userId);
    const totals = { games: mine.length, wins: mine.filter(p => p.win).length, kills: sum(mine, 'kills'), deaths: sum(mine, 'deaths'), assists: sum(mine, 'assists') };
    const byChamp = {};
    for (const p of mine) { byChamp[p.champion] = byChamp[p.champion] || { champion: p.champion, games: 0, wins: 0 }; byChamp[p.champion].games++; if (p.win) byChamp[p.champion].wins++; }
    const recent = mine.slice(-15).reverse().map(p => {
      const m = this.matches.find(x => x.id === p.match_id);
      return { ...p, duration: m.duration, mode: m.mode, created_at: m.created_at };
    });
    return { totals, champions: Object.values(byChamp).sort((a, b) => b.games - a.games), recent };
  }
  async leaderboard() {
    const by = {};
    for (const p of this.players) {
      if (!p.user_id) continue;
      const u = this.users.find(x => x.id === p.user_id);
      by[u.username] = by[u.username] || { username: u.username, games: 0, wins: 0, kills: 0 };
      by[u.username].games++; if (p.win) by[u.username].wins++; by[u.username].kills += p.kills;
    }
    return Object.values(by).sort((a, b) => b.wins - a.wins).slice(0, 20);
  }
}
const sum = (arr, k) => arr.reduce((s, x) => s + (x[k] || 0), 0);

export async function createStore() {
  const url = process.env.DATABASE_URL;
  const store = url ? new PgStore(url) : new MemoryStore();
  await store.init();
  return store;
}
