// =============================================================
//  Vórtice: Arena das Lendas — servidor HTTP + WebSocket
// =============================================================
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import { createStore } from './db.js';
import { RoomManager } from './rooms.js';
import { GAME_NAME, VERSION } from '../shared/constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8080);
const JWT_SECRET = process.env.JWT_SECRET || 'troque-este-segredo-em-producao';
if (!process.env.JWT_SECRET) console.warn('[aviso] JWT_SECRET não definido — use um segredo forte em produção!');

const store = await createStore();
const rooms = new RoomManager(store);
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '20kb' }));

// ---------- limitador simples por IP ----------
const hits = new Map();
function limit(max, windowMs) {
  return (req, res, next) => {
    const key = `${req.ip}|${req.path}`;
    const now = Date.now();
    const h = hits.get(key) || { n: 0, reset: now + windowMs };
    if (now > h.reset) { h.n = 0; h.reset = now + windowMs; }
    h.n++;
    hits.set(key, h);
    if (h.n > max) return res.status(429).json({ error: 'Muitas tentativas. Aguarde um pouco.' });
    next();
  };
}
setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (now > h.reset) hits.delete(k); }, 60000).unref();

// ---------- autenticação ----------
const NAME_RE = /^[A-Za-z0-9_À-ÿ.-]{3,20}$/;
function sign(user) { return jwt.sign({ uid: user.id, name: user.username }, JWT_SECRET, { expiresIn: '30d' }); }
function readToken(token) { try { return jwt.verify(token, JWT_SECRET); } catch { return null; } }

app.post('/api/register', limit(10, 60000), async (req, res) => {
  const { username, password } = req.body || {};
  if (!NAME_RE.test(String(username || ''))) return res.status(400).json({ error: 'Nome deve ter 3 a 20 caracteres (letras, números, _ . -).' });
  if (String(password || '').length < 6) return res.status(400).json({ error: 'A senha precisa de pelo menos 6 caracteres.' });
  try {
    const hash = await bcrypt.hash(String(password), 10);
    const user = await store.createUser(String(username), hash);
    res.json({ token: sign(user), user: { id: user.id, name: user.username } });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Esse nome já está em uso.' });
    console.error(e);
    res.status(500).json({ error: 'Erro ao criar conta.' });
  }
});

app.post('/api/login', limit(15, 60000), async (req, res) => {
  const { username, password } = req.body || {};
  const user = await store.findUserByName(String(username || ''));
  if (!user || !(await bcrypt.compare(String(password || ''), user.password_hash))) return res.status(401).json({ error: 'Usuário ou senha incorretos.' });
  await store.touchLogin(user.id);
  res.json({ token: sign(user), user: { id: user.id, name: user.username } });
});

app.get('/api/profile', async (req, res) => {
  const tok = readToken(String(req.headers.authorization || '').replace('Bearer ', ''));
  if (!tok) return res.status(401).json({ error: 'Faça login para ver seu perfil.' });
  const user = await store.getUser(tok.uid);
  if (!user) return res.status(404).json({ error: 'Conta não encontrada.' });
  res.json({ user: { id: user.id, name: user.username, since: user.created_at }, ...(await store.profile(user.id)) });
});

app.get('/api/leaderboard', async (req, res) => res.json(await store.leaderboard()));
app.get('/api/health', (req, res) => res.json({ ok: true, game: GAME_NAME, version: VERSION, db: store.kind, rooms: rooms.rooms.size }));

// ---------- arquivos do cliente ----------
const dist = path.resolve(__dirname, '../dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get(/^(?!\/api|\/ws).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
} else {
  app.get('/', (req, res) => res.send(`<h1>${GAME_NAME}</h1><p>Rode <code>npm run build</code> para gerar o cliente, ou use <code>npm run dev:client</code>.</p>`));
}

const server = http.createServer(app);

// ---------- WebSocket ----------
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });
const conns = new Set();

rooms.onLobbyChange = (list) => {
  for (const c of conns) if (c.player && !rooms.roomOf(c.player.id)) c.send({ t: 'rooms', rooms: list });
};

wss.on('connection', (ws, req) => {
  const conn = {
    ws, player: null, msgCount: 0, msgReset: Date.now() + 1000,
    send(obj) { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); },
  };
  conns.add(conn);
  ws.on('message', (raw) => {
    // limite de mensagens por segundo
    const now = Date.now();
    if (now > conn.msgReset) { conn.msgCount = 0; conn.msgReset = now + 1000; }
    if (++conn.msgCount > 80) return;
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    try { handle(conn, msg); } catch (e) { console.error('[ws]', e); }
  });
  ws.on('close', () => {
    conns.delete(conn);
    if (conn.player) rooms.detach(conn);
  });
  void req;
});

function handle(conn, msg) {
  if (msg.t === 'hello') {
    let player = null;
    const tok = msg.token ? readToken(msg.token) : null;
    if (tok) player = { id: `u${tok.uid}`, userId: tok.uid, name: tok.name, guest: false };
    else {
      const gid = typeof msg.guestId === 'string' && /^[a-z0-9-]{8,40}$/.test(msg.guestId) ? msg.guestId : randomUUID();
      const name = NAME_RE.test(String(msg.name || '')) ? String(msg.name) : `Convidado-${gid.slice(0, 4)}`;
      player = { id: `g${gid}`, userId: null, name, guest: true, guestId: gid };
    }
    // derruba conexão antiga do mesmo jogador
    for (const c of conns) if (c !== conn && c.player && c.player.id === player.id) { c.player = null; try { c.ws.close(); } catch { /* */ } }
    conn.player = player;
    conn.send({ t: 'welcome', player: { id: player.id, name: player.name, guest: player.guest, guestId: player.guestId } });
    rooms.attach(conn);
    if (!rooms.roomOf(player.id)) conn.send({ t: 'rooms', rooms: rooms.publicList() });
    return;
  }
  if (!conn.player) return;
  const pid = conn.player.id;
  const room = rooms.roomOf(pid);
  switch (msg.t) {
    case 'cmd': if (room) room.command(pid, msg.c || {}); break;
    case 'quick': rooms.quickPlay(conn, msg); break;
    case 'listRooms': conn.send({ t: 'rooms', rooms: rooms.publicList() }); break;
    case 'createRoom': rooms.createRoom(conn, msg); break;
    case 'joinRoom': rooms.join(conn, String(msg.id || '')); break;
    case 'leaveRoom': rooms.leave(conn); conn.send({ t: 'rooms', rooms: rooms.publicList() }); break;
    case 'pick': if (room) room.setPick(pid, msg.champId, msg.spells, msg.role); break;
    case 'slot': if (room) room.moveSlot(pid, msg.idx | 0); break;
    case 'difficulty': if (room) room.setDifficulty(pid, msg.difficulty); break;
    case 'start': if (room) room.start(pid); break;
    case 'surrender': if (room) room.surrender(pid); break;
    case 'roomChat': if (room) { const text = String(msg.text || '').slice(0, 140); for (const c of room.conns.values()) c.send({ t: 'roomChat', from: conn.player.name, text }); } break;
    case 'ping': conn.send({ t: 'pong', ts: msg.ts }); break;
  }
}

server.listen(PORT, () => {
  console.log(`\n  ${GAME_NAME} v${VERSION}`);
  console.log(`  Servidor rodando em http://localhost:${PORT}  (banco: ${store.kind})\n`);
});

function shutdown() {
  console.log('Encerrando...');
  for (const r of rooms.rooms.values()) r.stop();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
