// =============================================================
//  Salas: partida rápida contra bots e salas personalizadas 5v5
// =============================================================
import { randomUUID } from 'crypto';
import { Game } from './game/Game.js';
import { buildSnapshot, createViewer } from './game/snapshot.js';
import { CHAMPIONS, ROLE_ORDER, ROLE_PICKS } from '../shared/champions.js';
import { SPELLS } from '../shared/spells.js';
import { TICK_RATE, SNAPSHOT_EVERY, SCOREBOARD_EVERY, TEAM_SIZE } from '../shared/constants.js';

const DIFFS = ['facil', 'normal', 'dificil'];

function cleanSpells(sp, champ) {
  if (Array.isArray(sp) && sp.length === 2 && sp[0] !== sp[1] && SPELLS[sp[0]] && SPELLS[sp[1]]) return sp;
  return CHAMPIONS[champ]?.spells || ['lampejo', 'curar'];
}

export class RoomManager {
  constructor(store) {
    this.store = store;
    this.rooms = new Map();
    this.playerRoom = new Map(); // playerId -> room
  }

  publicList() {
    return [...this.rooms.values()].filter(r => !r.private).map(r => r.info());
  }

  roomOf(playerId) { return this.playerRoom.get(playerId) || null; }

  // ---------- conexões ----------
  attach(conn) {
    const room = this.roomOf(conn.player.id);
    if (room) room.reconnect(conn);
  }
  detach(conn) {
    const room = this.roomOf(conn.player.id);
    if (room) room.disconnect(conn);
  }

  createRoom(conn, { name, difficulty, private: priv } = {}) {
    this.leave(conn);
    const room = new Room(this, {
      name: String(name || `Sala de ${conn.player.name}`).slice(0, 32),
      difficulty: DIFFS.includes(difficulty) ? difficulty : 'normal',
      private: !!priv,
    });
    this.rooms.set(room.id, room);
    room.join(conn);
    this.broadcastLobby();
    return room;
  }

  quickPlay(conn, { champId, spells, difficulty, role }) {
    const room = this.createRoom(conn, { name: 'Partida rápida', difficulty, private: true });
    room.quick = true;
    room.setPick(conn.player.id, champId, spells, role);
    room.start(conn.player.id);
  }

  join(conn, roomId) {
    const room = this.rooms.get(roomId);
    if (!room) return conn.send({ t: 'error', msg: 'Sala não encontrada.' });
    if (room.state !== 'lobby') return conn.send({ t: 'error', msg: 'A partida desta sala já começou.' });
    this.leave(conn);
    if (!room.join(conn)) return conn.send({ t: 'error', msg: 'Sala cheia.' });
    this.broadcastLobby();
  }

  leave(conn) {
    const room = this.roomOf(conn.player.id);
    if (!room) return;
    room.leave(conn.player.id);
    if (room.isEmpty()) this.destroy(room);
    this.broadcastLobby();
  }

  destroy(room) {
    room.stop();
    for (const s of room.slots) if (s && !s.isBot) this.playerRoom.delete(s.playerId);
    this.rooms.delete(room.id);
  }

  broadcastLobby() {
    if (this.onLobbyChange) this.onLobbyChange(this.publicList());
  }
}

class Room {
  constructor(mgr, { name, difficulty, private: priv }) {
    this.mgr = mgr;
    this.id = randomUUID().slice(0, 8);
    this.name = name;
    this.difficulty = difficulty;
    this.private = priv;
    this.slots = new Array(TEAM_SIZE * 2).fill(null);
    this.conns = new Map();
    this.hostId = null;
    this.state = 'lobby';
    this.game = null;
    this.loop = null;
    this.quick = false;
    this.createdAt = Date.now();
  }

  info() {
    return {
      id: this.id, name: this.name, state: this.state, difficulty: this.difficulty,
      players: this.slots.filter(s => s && !s.isBot).length, host: this.hostName(),
    };
  }
  hostName() { const s = this.slots.find(s => s && s.playerId === this.hostId); return s ? s.name : '-'; }
  isEmpty() { return !this.slots.some(s => s && !s.isBot); }

  join(conn) {
    const p = conn.player;
    // escolhe o time com menos humanos
    const count = (team) => this.slots.slice(team * TEAM_SIZE, team * TEAM_SIZE + TEAM_SIZE).filter(Boolean).length;
    const team = count(0) <= count(1) ? 0 : 1;
    let idx = this.slots.findIndex((s, i) => !s && Math.floor(i / TEAM_SIZE) === team);
    if (idx < 0) idx = this.slots.findIndex(s => !s);
    if (idx < 0) return false;
    this.slots[idx] = { playerId: p.id, userId: p.userId, name: p.name, champId: 'brasa', spells: ['lampejo', 'incendiar'], role: null, isBot: false, ready: false };
    this.conns.set(p.id, conn);
    this.mgr.playerRoom.set(p.id, this);
    if (!this.hostId) this.hostId = p.id;
    this.sendRoom();
    return true;
  }

  leave(playerId) {
    const idx = this.slots.findIndex(s => s && s.playerId === playerId);
    this.conns.delete(playerId);
    this.mgr.playerRoom.delete(playerId);
    if (this.state === 'game' && this.game) {
      const p = this.game.players.get(playerId);
      if (p) { p.connected = false; p.leftForGood = true; }
    } else if (idx >= 0) this.slots[idx] = null;
    if (this.hostId === playerId) {
      const next = this.slots.find(s => s && !s.isBot && this.conns.has(s.playerId));
      this.hostId = next ? next.playerId : null;
    }
    this.sendRoom();
  }

  reconnect(conn) {
    this.conns.set(conn.player.id, conn);
    if (this.game) {
      const p = this.game.players.get(conn.player.id);
      if (p && !p.leftForGood) {
        p.connected = true;
        p.brain = null;
        this.sendGameStart(conn);
      }
    } else this.sendRoom();
  }

  disconnect(conn) {
    const cur = this.conns.get(conn.player.id);
    if (cur !== conn) return;
    this.conns.delete(conn.player.id);
    if (this.game) {
      const p = this.game.players.get(conn.player.id);
      if (p) p.connected = false; // um bot assume até voltar
    } else {
      this.leave(conn.player.id);
      if (this.isEmpty()) this.mgr.destroy(this);
      this.mgr.broadcastLobby();
    }
  }

  setPick(playerId, champId, spells, role) {
    const s = this.slots.find(s => s && s.playerId === playerId);
    if (!s || this.state !== 'lobby') return;
    if (CHAMPIONS[champId]) s.champId = champId;
    s.spells = cleanSpells(spells, s.champId);
    if (role && ROLE_ORDER.includes(role)) s.role = role;
    this.sendRoom();
  }

  moveSlot(playerId, idx) {
    if (this.state !== 'lobby' || idx < 0 || idx >= this.slots.length || this.slots[idx]) return;
    const cur = this.slots.findIndex(s => s && s.playerId === playerId);
    if (cur < 0) return;
    this.slots[idx] = this.slots[cur];
    this.slots[cur] = null;
    this.sendRoom();
  }

  setDifficulty(playerId, d) {
    if (playerId !== this.hostId || !DIFFS.includes(d)) return;
    this.difficulty = d;
    this.sendRoom();
  }

  sendRoom() {
    const data = {
      t: 'room', id: this.id, name: this.name, host: this.hostId, state: this.state, difficulty: this.difficulty,
      slots: this.slots.map(s => s ? { name: s.name, champId: s.champId, spells: s.spells, role: s.role, isBot: s.isBot, playerId: s.playerId } : null),
    };
    for (const c of this.conns.values()) c.send(data);
  }

  // ---------- início da partida ----------
  start(playerId) {
    if (playerId !== this.hostId || this.state !== 'lobby') return;
    const players = [];
    for (let team = 0; team < 2; team++) {
      const teamSlots = this.slots.slice(team * TEAM_SIZE, team * TEAM_SIZE + TEAM_SIZE);
      const humans = teamSlots.filter(Boolean);
      const usedRoles = new Set();
      const usedChamps = new Set();
      // define funções dos humanos
      for (const h of humans) {
        let role = h.role;
        if (!role || usedRoles.has(role)) {
          const champ = CHAMPIONS[h.champId];
          role = champ.lanes.find(l => !usedRoles.has(l)) || ROLE_ORDER.find(r => !usedRoles.has(r));
        }
        usedRoles.add(role);
        usedChamps.add(h.champId);
        players.push({ playerId: h.playerId, userId: h.userId, name: h.name, champId: h.champId, spells: h.spells, team, isBot: false, role });
      }
      // completa com bots
      let n = 1;
      for (const role of ROLE_ORDER) {
        if (players.filter(p => p.team === team).length >= TEAM_SIZE) break;
        if (usedRoles.has(role)) continue;
        const opts = ROLE_PICKS[role].filter(c => !usedChamps.has(c));
        const champId = opts.length ? opts[Math.floor(Math.random() * opts.length)] : Object.keys(CHAMPIONS).find(c => !usedChamps.has(c));
        usedChamps.add(champId);
        usedRoles.add(role);
        players.push({ playerId: `bot_${this.id}_${team}_${role}`, name: `${CHAMPIONS[champId].name} (bot)`, champId, team, isBot: true, role });
        n++;
      }
    }
    this.state = 'game';
    this.game = new Game({ players, botDifficulty: this.difficulty, onEnd: (summary) => this.onEnd(summary) });
    // DEV_FAST_FORWARD (só para testes): adianta N segundos com bots jogando por todos
    const ff = Number(process.env.DEV_FAST_FORWARD || 0);
    if (ff > 0) {
      const humans = [...this.game.players.values()].filter(p => !p.isBot);
      humans.forEach(p => { p.connected = false; });
      while (this.game.time < ff && !this.game.over) { this.game.step(); this.game.events.length = 0; }
      humans.forEach(p => { p.connected = true; p.brain = null; });
    }
    this.viewers = new Map();
    for (const p of players) if (!p.isBot) this.viewers.set(p.playerId, createViewer(p.team, this.game.players.get(p.playerId).unitId));
    for (const conn of this.conns.values()) this.sendGameStart(conn);
    this.mgr.broadcastLobby();
    this.runLoop();
  }

  sendGameStart(conn) {
    const p = this.game.players.get(conn.player.id);
    if (!p) return;
    // reinicia o estado delta do espectador
    this.viewers.set(conn.player.id, createViewer(p.team, p.unitId));
    conn.send({
      t: 'start', roomId: this.id, team: p.team, unitId: p.unitId, quick: this.quick,
      players: [...this.game.players.values()].map(q => ({ name: q.name, team: q.team, unitId: q.unitId, champId: this.game.units.get(q.unitId).champId, isBot: q.isBot })),
    });
  }

  runLoop() {
    // SIM_SPEED só para testes (acelera o tempo do jogo)
    const tickMs = 1000 / TICK_RATE / Math.max(1, Number(process.env.SIM_SPEED || 1));
    let next = performance.now();
    let idleSince = null;
    const tick = () => {
      if (!this.game) return;
      const now = performance.now();
      let steps = 0;
      while (now >= next && steps < 40) {
        this.game.step();
        next += tickMs;
        steps++;
        if (this.game.tick % SNAPSHOT_EVERY === 0) this.broadcastSnapshots();
        if (this.game.over) break;
      }
      if (now - next > 1000) next = now; // evita espiral se o servidor travar
      // encerra salas sem humanos
      const humansOn = [...this.game.players.values()].some(p => !p.isBot && p.connected);
      if (!humansOn) { idleSince = idleSince || Date.now(); if (Date.now() - idleSince > 90000) { this.abandon(); return; } }
      else idleSince = null;
      if (this.game && !this.game.over) this.loop = setTimeout(tick, Math.max(1, next - performance.now()));
    };
    this.loop = setTimeout(tick, tickMs);
  }

  broadcastSnapshots() {
    const g = this.game;
    const withSb = g.tick % SCOREBOARD_EVERY === 0;
    for (const [pid, conn] of this.conns) {
      const viewer = this.viewers.get(pid);
      if (!viewer) continue;
      const snap = buildSnapshot(g, viewer, withSb);
      conn.send(snap);
    }
    g.events.length = 0;
  }

  async onEnd(summary) {
    this.broadcastSnapshots();
    let matchId = null;
    try { matchId = await this.mgr.store.saveMatch(this.quick ? 'contra-bots' : 'personalizada', summary); }
    catch (e) { console.error('[db] erro ao salvar partida', e.message); }
    for (const conn of this.conns.values()) conn.send({ t: 'end', summary, matchId });
    this.stop();
    this.game = null;
    if (this.quick) {
      for (const s of this.slots) if (s && !s.isBot) this.mgr.playerRoom.delete(s.playerId);
      this.mgr.rooms.delete(this.id);
    } else {
      this.state = 'lobby';
      // remove quem saiu durante a partida
      this.slots = this.slots.map(s => (s && this.conns.has(s.playerId)) ? s : null);
      if (this.isEmpty()) this.mgr.destroy(this);
      else setTimeout(() => this.sendRoom(), 500);
    }
    this.mgr.broadcastLobby();
  }

  abandon() {
    console.log(`[sala ${this.id}] encerrada por inatividade`);
    this.stop();
    this.game = null;
    this.mgr.destroy(this);
    this.mgr.broadcastLobby();
  }

  surrender(playerId) {
    if (!this.game || this.game.over) return;
    const p = this.game.players.get(playerId);
    if (!p) return;
    const humans = [...this.game.players.values()].filter(q => q.team === p.team && !q.isBot && q.connected);
    // em partidas contra bots, 1 humano decide; senão precisa de todos os humanos do time
    p.surrender = true;
    if (humans.every(q => q.surrender)) {
      this.game.announce(`O time ${p.team === 0 ? 'Aurora' : 'Crepúsculo'} se rendeu.`);
      this.game.endGame(1 - p.team);
    } else {
      this.game.announce(`${p.name} votou para render-se (${humans.filter(q => q.surrender).length}/${humans.length}).`, p.team);
    }
  }

  stop() { if (this.loop) clearTimeout(this.loop); this.loop = null; }

  command(playerId, msg) {
    if (!this.game) return;
    this.game.playerCommand(playerId, msg);
  }
}
