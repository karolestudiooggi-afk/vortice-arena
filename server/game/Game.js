// =============================================================
//  Simulação autoritativa de uma partida 5v5
// =============================================================
import * as C from '../../shared/constants.js';
import { NavGrid, STRUCTURES, LANES, CAMPS, FOUNTAINS, pathLength, pointAtDistance } from '../../shared/map.js';
import { CHAMPIONS, rankVal } from '../../shared/champions.js';
import { ITEMS, purchasePlan } from '../../shared/items.js';
import { MINIONS, MINION_VS_CHAMP, MINION_VS_STRUCT, TOWER_VS_MINION, STRUCT_STATS, STRUCT_RADIUS, TOWER_DMG_GROWTH, MONSTERS, CAMP_DEFS, JUNGLE_BUFFS, HUNTER_DMG_VS_MONSTER, HUNTER_DMG_TAKEN_FROM_MONSTER } from '../../shared/units.js';
import { computeChampionStats, resistMult, cooldownWithHaste } from './stats.js';
import { castAbility, castSpell, updateProjectiles, updateZones, applyEffects, onAttackHitPassives, onAbilityCastPassives, onDamagedPassives } from './abilities.js';
import { updateMinion, updateTower, updateMonster } from './ai.js';
import { BotBrain } from './bot.js';
import { computeVision } from './vision.js';
import { SpatialHash } from './spatial.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Game {
  constructor({ players, botDifficulty = 'normal', onEnd = null }) {
    this.nav = new NavGrid();
    this.time = 0;
    this.tick = 0;
    this.dt = 1 / C.TICK_RATE;
    this.units = new Map();
    this.nextId = 1;
    this.projectiles = [];
    this.zones = [];
    this.delayed = [];
    this.events = [];
    this.spawnQueue = [];
    this.spatial = new SpatialHash(500);
    this.teams = [0, 1].map(() => ({ kills: 0, towers: 0, draco: 0, inhibDown: { top: false, mid: false, bot: false }, colossoUntil: 0 }));
    this.players = new Map();
    this.over = false;
    this.winner = null;
    this.onEnd = onEnd;
    this.botDifficulty = botDifficulty;
    this.nextWave = C.FIRST_WAVE_AT;
    this.waveCount = 0;
    this.firstBlood = false;
    this.camps = [];
    this.structByKey = new Map();
    this.setupStructures();
    this.setupCamps();
    this.setupChampions(players);
  }

  // ---------------------------------------------------------- setup
  newId() { return this.nextId++; }

  addUnit(u) {
    u.id = this.newId();
    u.alive = true;
    u.buffs = u.buffs || [];
    u.shields = [];
    u.atkCd = 0;
    u.windup = null;
    u.path = null;
    u.facing = u.team === 1 ? Math.PI : 0;
    u.visibleTo = [u.team === 0, u.team === 1];
    u.revealedUntil = [0, 0];
    u.lastHitBy = null;
    u.combatUntil = 0;
    this.units.set(u.id, u);
    return u;
  }

  setupStructures() {
    for (const s of STRUCTURES) {
      let st;
      if (s.kind === 'tower') st = STRUCT_STATS.tower[s.tier];
      else st = STRUCT_STATS[s.kind];
      const u = this.addUnit({
        kind: s.kind, team: s.team, x: s.pos[0], y: s.pos[1], radius: STRUCT_RADIUS[s.kind],
        hp: st.hp, maxHp: st.hp, mp: 0, maxMp: 0, name: st.name, key: s.key, lane: s.lane, tier: s.tier,
        st: { ad: st.ad || 0, armor: st.armor, mr: st.mr, as: st.as || 0, range: C.TOWER_RANGE, ms: 0 },
        warm: 0, warmUntil: 0, platesLost: 0,
      });
      this.structByKey.set(s.key, u);
      this.blockCells(u, true);
    }
    // Fontes (plataformas que protegem a base)
    for (const team of [0, 1]) {
      this.addUnit({ kind: 'fountain', team, x: FOUNTAINS[team][0], y: FOUNTAINS[team][1], radius: 1, hp: 1, maxHp: 1, mp: 0, maxMp: 0, name: 'Fonte', st: { ad: 0, armor: 0, mr: 0, as: 2, range: C.FOUNTAIN_RADIUS, ms: 0 }, untargetable: true });
    }
  }

  blockCells(u, block) {
    const r = u.radius + 20;
    const n = this.nav.n;
    for (let j = Math.floor((u.y - r) / C.CELL); j <= Math.floor((u.y + r) / C.CELL); j++) {
      for (let i = Math.floor((u.x - r) / C.CELL); i <= Math.floor((u.x + r) / C.CELL); i++) {
        if (i < 0 || j < 0 || i >= n || j >= n) continue;
        const cx = (i + 0.5) * C.CELL, cy = (j + 0.5) * C.CELL;
        if (Math.hypot(cx - u.x, cy - u.y) <= r) this.nav.walk[j * n + i] = block ? 0 : this.nav.baseWalk[j * n + i];
      }
    }
  }

  setupCamps() {
    for (const c of CAMPS) {
      const def = CAMP_DEFS[c.type];
      let first = C.CAMP_FIRST_SPAWN;
      if (c.type === 'draco') first = C.DRACO_FIRST_SPAWN;
      if (c.type === 'colosso') first = C.COLOSSO_FIRST_SPAWN;
      this.camps.push({ id: c.id, type: c.type, pos: c.pos, side: c.side, def, alive: false, members: [], respawnAt: first, spawns: 0 });
    }
  }

  setupChampions(players) {
    const slotsByTeam = [0, 0];
    for (const p of players) {
      const champ = CHAMPIONS[p.champId] || CHAMPIONS.brasa;
      const team = p.team;
      const idx = slotsByTeam[team]++;
      const ang = (idx / 5) * Math.PI * 2;
      const [fx, fy] = FOUNTAINS[team];
      const u = this.addUnit({
        kind: 'champion', team, champ, champId: champ.id, name: p.name,
        x: fx + Math.cos(ang) * 250, y: fy + Math.sin(ang) * 250, radius: 65,
        level: 1, xp: 0, gold: C.START_GOLD, goldEarned: C.START_GOLD,
        items: new Array(C.ITEM_SLOTS).fill(null),
        abil: { Q: 0, W: 0, E: 0, R: 0 }, points: 1,
        cds: { Q: 0, W: 0, E: 0, R: 0 }, cdMax: { Q: 1, W: 1, E: 1, R: 1 },
        spells: (p.spells && p.spells.length === 2) ? p.spells : (p.isBot && p.role === 'jg') ? ['lampejo', 'punir'] : champ.spells, spellCds: [0, 0], spellCdMax: [1, 1],
        wardCharges: C.WARD_CHARGES, wardCd: 0,
        kills: 0, deaths: 0, assists: 0, cs: 0, dmgToChamps: 0,
        streak: 0, deathStreak: 0, multi: 0, multiUntil: 0,
        respawnAt: 0, recall: null, cmd: { type: 'idle' }, lastCmdAt: 0,
        damagers: new Map(),
        passiveState: {},
        role: p.role || null,
      });
      u.st = computeChampionStats(u, this);
      u.maxHp = u.st.maxHp; u.hp = u.maxHp;
      u.maxMp = u.st.maxMp; u.mp = u.maxMp;
      const player = { id: p.playerId, userId: p.userId || null, name: p.name, team, unitId: u.id, isBot: !!p.isBot, connected: !p.isBot, pending: [] };
      u.player = player;
      if (player.isBot) player.brain = new BotBrain(this, u, p.role, this.botDifficulty);
      this.players.set(p.playerId, player);
    }
  }

  // ---------------------------------------------------------- eventos
  emit(ev, vis = -1) { this.events.push({ ev, vis, tick: this.tick }); }
  announce(text, team = -1, kind = 'info') { this.emit({ e: 'ann', text, kind }, team); }

  // ---------------------------------------------------------- consultas
  query(x, y, r, filter) {
    const out = [];
    this.spatial.query(x, y, r + 300, (u) => {
      if (!u.alive) return;
      if (Math.hypot(u.x - x, u.y - y) <= r + (u.radius || 0)) {
        if (!filter || filter(u)) out.push(u);
      }
    });
    return out;
  }
  isEnemy(a, b) { return a.team !== b.team; }
  targetable(u) {
    return u && u.alive && !u.untargetable && u.kind !== 'ward' && u.kind !== 'fountain';
  }
  canSee(team, u) {
    if (!u || !u.alive) return false;
    if (u.team === team) return true;
    if (u.kind === 'tower' || u.kind === 'inhib' || u.kind === 'nexus') return true;
    return !!u.visibleTo[team];
  }
  isProtected(u) {
    if (u.kind === 'tower') {
      if (u.tier === 1) return false;
      if (u.tier === 2) return this.structAlive(`t1_${u.lane}_${u.team}`);
      if (u.tier === 3) return this.structAlive(`t2_${u.lane}_${u.team}`);
      if (u.tier === 4) { const t = this.teams[u.team].inhibDown; return !(t.top || t.mid || t.bot); }
    }
    if (u.kind === 'inhib') return this.structAlive(`t3_${u.lane}_${u.team}`);
    if (u.kind === 'nexus') return this.structAlive(`t4_0_${u.team}`) || this.structAlive(`t4_1_${u.team}`);
    return false;
  }
  structAlive(key) { const s = this.structByKey.get(key); return s && s.alive; }

  // ---------------------------------------------------------- comandos
  playerCommand(playerId, msg) {
    const p = this.players.get(playerId);
    if (!p) return;
    p.pending.push(msg);
    if (p.pending.length > 30) p.pending.shift();
  }

  issue(u, msg) {
    if (u.kind !== 'champion') return;
    const t = msg.t;
    if (!u.alive && !['buy', 'sell', 'lvl', 'chat', 'ping', 'use'].includes(t)) return;
    switch (t) {
      case 'move': {
        if (!isFinite(msg.x) || !isFinite(msg.y)) return;
        this.cancelRecall(u);
        u.cmd = { type: 'move' };
        this.setPath(u, msg.x, msg.y);
        u.lastCmdAt = this.time;
        break;
      }
      case 'attack': {
        const target = this.units.get(msg.id);
        if (!this.targetable(target) || target.team === u.team || !this.canSee(u.team, target)) return;
        this.cancelRecall(u);
        u.cmd = { type: 'attack', targetId: target.id };
        u.path = null;
        u.lastCmdAt = this.time;
        break;
      }
      case 'amove': {
        if (!isFinite(msg.x) || !isFinite(msg.y)) return;
        this.cancelRecall(u);
        u.cmd = { type: 'amove', x: msg.x, y: msg.y };
        this.setPath(u, msg.x, msg.y);
        u.lastCmdAt = this.time;
        break;
      }
      case 'stop': u.cmd = { type: 'idle' }; u.path = null; u.lastCmdAt = this.time; break;
      case 'cast': this.cancelRecall(u); castAbility(this, u, msg.slot, msg); break;
      case 'spell': castSpell(this, u, msg.idx | 0, msg); break;
      case 'lvl': this.levelAbility(u, msg.slot); break;
      case 'buy': this.buyItem(u, msg.item); break;
      case 'sell': this.sellItem(u, msg.slot | 0); break;
      case 'use': this.useItem(u, msg.slot | 0); break;
      case 'recall': this.startRecall(u); break;
      case 'ward': this.placeWard(u, msg.x, msg.y); break;
      case 'ping': this.emit({ e: 'ping', x: msg.x | 0, y: msg.y | 0, from: u.name, kind: msg.kind || 'alerta' }, u.team); break;
      case 'chat': {
        const text = String(msg.text || '').slice(0, 140);
        if (text) this.emit({ e: 'chat', from: u.name, champ: u.champId, text, all: !!msg.all, team: u.team }, msg.all ? -1 : u.team);
        break;
      }
    }
  }

  setPath(u, x, y) {
    x = Math.max(0, Math.min(C.MAP_SIZE, x));
    y = Math.max(0, Math.min(C.MAP_SIZE, y));
    const p = this.nav.findPath(u.x, u.y, x, y);
    u.path = p && p.length ? p : null;
    u.pathGoal = [x, y];
    u.pathAt = this.time;
  }

  // ---------------------------------------------------------- loop
  step() {
    if (this.over) return;
    const dt = this.dt;
    this.time += dt;
    this.tick++;

    this.spatial.clear();
    for (const u of this.units.values()) if (u.alive) this.spatial.insert(u);

    this.updateSpawns(dt);
    this.updateCamps();
    this.updateInhibs();

    // jogadores e bots
    for (const p of this.players.values()) {
      const u = this.units.get(p.unitId);
      if (!u) continue;
      while (p.pending.length) this.issue(u, p.pending.shift());
      if (p.isBot || !p.connected) {
        if (!p.brain) p.brain = new BotBrain(this, u, u.role, this.botDifficulty);
        p.brain.update(dt);
      }
    }

    for (const u of this.units.values()) {
      if (u.kind === 'champion') this.updateChampion(u, dt);
      else if (!u.alive) continue;
      else if (u.kind === 'minion') { this.updateCommon(u, dt); updateMinion(this, u, dt); }
      else if (u.kind === 'tower' || u.kind === 'fountain') { this.updateCommon(u, dt); updateTower(this, u, dt); }
      else if (u.kind === 'monster') { this.updateCommon(u, dt); updateMonster(this, u, dt); }
      else if (u.kind === 'nexus') { if (u.hp < u.maxHp && this.time - u.combatUntil > 0) u.hp = Math.min(u.maxHp, u.hp + STRUCT_STATS.nexus.regen * dt); }
      else if (u.kind === 'ward') { if (this.time >= u.expires) this.removeUnit(u); }
    }

    this.resolveCollisions(dt);
    updateProjectiles(this, dt);
    updateZones(this, dt);
    this.runDelayed();
    if (this.tick % 3 === 0) computeVision(this);
    this.cleanup();
  }

  runDelayed() {
    if (!this.delayed.length) return;
    const now = this.time;
    const keep = [];
    const due = [];
    for (const d of this.delayed) (d.at <= now ? due : keep).push(d);
    this.delayed = keep;
    for (const d of due) d.fn();
  }
  after(sec, fn) { this.delayed.push({ at: this.time + sec, fn }); }

  cleanup() {
    for (const [id, u] of this.units) {
      if (u.removeAt && this.time >= u.removeAt) this.units.delete(id);
    }
  }
  removeUnit(u) { u.alive = false; u.removeAt = this.time; }

  // ---------------------------------------------------------- unidades comuns
  updateCommon(u, dt) {
    this.updateBuffs(u, dt);
    if (u.atkCd > 0) u.atkCd -= dt;
    this.updateWindup(u, dt);
  }

  updateBuffs(u, dt) {
    if (!u.buffs.length && !u.shields.length) return;
    const now = this.time;
    let changed = false;
    for (const b of u.buffs) {
      if (b.dot && u.alive) {
        b.dotAcc = (b.dotAcc || 0) + dt;
        while (b.dotAcc >= 0.5 && u.alive) {
          b.dotAcc -= 0.5;
          const src = this.units.get(b.dot.srcId) || null;
          if (b.dot.dps > 0) this.dealDamage(src, u, b.dot.dps * 0.5, b.dot.type, { isDot: true });
          else if (b.dot.hps > 0) this.heal(u, b.dot.hps * 0.5, src);
        }
      }
    }
    const before = u.buffs.length;
    const expired = u.buffs.filter(b => b.until <= now);
    if (expired.length) {
      u.buffs = u.buffs.filter(b => b.until > now);
      for (const b of expired) if (b.onExpire) b.onExpire(b);
    }
    if (u.buffs.length !== before) changed = true;
    if (u.shields.length) u.shields = u.shields.filter(s => s.until > now && s.amt > 0);
    return changed;
  }

  cc(u) {
    let stun = false, root = false, silence = false, air = false, stealth = false;
    for (const b of u.buffs) {
      if (b.stun) stun = true;
      if (b.root) root = true;
      if (b.silence) silence = true;
      if (b.airborne) air = true;
      if (b.stealth) stealth = true;
    }
    return { stun: stun || air, root, silence, air, stealth, canMove: !(stun || root || air), canAct: !(stun || air), canCast: !(stun || air || silence) };
  }

  // ---------------------------------------------------------- campeões
  updateChampion(u, dt) {
    if (!u.alive) {
      if (this.time >= u.respawnAt) this.respawn(u);
      return;
    }
    this.updateBuffs(u, dt);
    u.st = computeChampionStats(u, this);
    // manter proporção de vida/mana quando o máximo muda
    if (u.st.maxHp !== u.maxHp) { const d = u.st.maxHp - u.maxHp; u.maxHp = u.st.maxHp; if (d > 0) u.hp += d; u.hp = Math.min(u.hp, u.maxHp); }
    if (u.st.maxMp !== u.maxMp) { const d = u.st.maxMp - u.maxMp; u.maxMp = u.st.maxMp; if (d > 0) u.mp += d; u.mp = Math.min(u.mp, u.maxMp); }

    // regeneração
    const inFountain = Math.hypot(u.x - FOUNTAINS[u.team][0], u.y - FOUNTAINS[u.team][1]) < C.FOUNTAIN_RADIUS;
    let hpReg = u.st.hpRegen, mpReg = u.st.mpRegen;
    if (inFountain) { hpReg += u.maxHp * 0.12; mpReg += u.maxMp * 0.12; }
    u.hp = Math.min(u.maxHp, u.hp + hpReg * dt);
    u.mp = Math.min(u.maxMp, u.mp + mpReg * dt);

    // recargas
    for (const k of C.SPELL_KEYS) if (u.cds[k] > 0) u.cds[k] = Math.max(0, u.cds[k] - dt);
    for (let i = 0; i < 2; i++) if (u.spellCds[i] > 0) u.spellCds[i] = Math.max(0, u.spellCds[i] - dt);
    if (u.atkCd > 0) u.atkCd -= dt;
    if (u.wardCharges < C.WARD_CHARGES) {
      u.wardCd -= dt;
      if (u.wardCd <= 0) { u.wardCharges++; u.wardCd = u.wardCharges < C.WARD_CHARGES ? C.WARD_RECHARGE : 0; }
    }
    // ouro passivo
    if (this.time >= C.PASSIVE_GOLD_START) this.giveGold(u, C.PASSIVE_GOLD_PER_SEC * dt, false);
    if (u.multiUntil && this.time > u.multiUntil) { u.multi = 0; u.multiUntil = 0; }

    // movimento forçado (avanços, arremessos)
    if (u.forced) { this.updateForced(u, dt); return; }
    if (u.castLock && this.time < u.castLock) { this.updateWindup(u, dt); return; }

    // retorno à base
    if (u.recall) {
      if (this.time >= u.recall.until) {
        u.recall = null;
        this.teleport(u, FOUNTAINS[u.team][0] + (Math.random() - 0.5) * 200, FOUNTAINS[u.team][1] + (Math.random() - 0.5) * 200);
        this.emit({ e: 'recalled', id: u.id });
        u.cmd = { type: 'idle' }; u.path = null;
      }
      return;
    }

    const cc = this.cc(u);
    this.updateWindup(u, dt);
    if (!cc.canAct) return;

    const cmd = u.cmd;
    switch (cmd.type) {
      case 'move':
        if (cc.canMove) { if (!this.followPath(u, dt)) u.cmd = { type: 'idle' }; }
        break;
      case 'attack': {
        const t = this.units.get(cmd.targetId);
        if (!this.targetable(t) || !this.canSee(u.team, t)) { u.cmd = { type: 'idle' }; u.path = null; break; }
        this.chaseAndAttack(u, t, dt, cc);
        break;
      }
      case 'amove': {
        const t = this.findAutoTarget(u, 650);
        if (t) { u.cmd = { type: 'attack', targetId: t.id }; u.path = null; break; }
        if (cc.canMove && !this.followPath(u, dt)) u.cmd = { type: 'idle' };
        break;
      }
      case 'castmove': {
        const t = cmd.targetId ? this.units.get(cmd.targetId) : null;
        if (cmd.targetId && (!t || !t.alive || !this.canSee(u.team, t))) { u.cmd = { type: 'idle' }; break; }
        const tx = t ? t.x : cmd.x, ty = t ? t.y : cmd.y;
        const d = Math.hypot(tx - u.x, ty - u.y) - (t ? t.radius : 0);
        if (d <= cmd.range) {
          u.cmd = { type: 'idle' }; u.path = null;
          castAbility(this, u, cmd.slot, { x: tx, y: ty, id: cmd.targetId }, true);
        } else if (cc.canMove) {
          if (!u.path || this.time - u.pathAt > 0.3) this.setPath(u, tx, ty);
          this.followPath(u, dt);
        }
        break;
      }
      case 'idle':
      default: {
        if (!u.player.isBot && this.time - u.lastCmdAt > 0.4 && u.windup === null) {
          const t = this.findAutoTarget(u, u.st.range + 40, true);
          if (t && !this.cc(u).stealth) this.tryAttack(u, t);
        }
      }
    }
  }

  findAutoTarget(u, r, inRangeOnly = false) {
    let best = null, bestD = Infinity;
    this.spatial.query(u.x, u.y, r + 300, (o) => {
      if (!o.alive || o.team === u.team || !this.targetable(o) || !this.canSee(u.team, o)) return;
      if (o.kind === 'monster' && inRangeOnly && !o.aggroTarget) return; // não puxa monstros sozinho
      if ((o.kind === 'nexus' || o.kind === 'inhib' || o.kind === 'tower') && this.isProtected(o)) return;
      const d = Math.hypot(o.x - u.x, o.y - u.y) - o.radius;
      const limit = inRangeOnly ? u.st.range + u.radius : r;
      if (d <= limit) {
        // prioridade: campeões > tropas > estruturas
        const pri = o.kind === 'champion' ? 0 : (o.kind === 'minion' || o.kind === 'monster') ? 500 : 900;
        if (d + pri < bestD) { bestD = d + pri; best = o; }
      }
    });
    return best;
  }

  inAttackRange(u, t) {
    return Math.hypot(t.x - u.x, t.y - u.y) <= u.st.range + u.radius + t.radius;
  }

  chaseAndAttack(u, t, dt, cc) {
    if (this.inAttackRange(u, t)) {
      u.path = null;
      this.tryAttack(u, t);
    } else if (cc.canMove && u.windup === null) {
      if (!u.path || this.time - u.pathAt > 0.25) this.setPath(u, t.x, t.y);
      this.followPath(u, dt);
    }
  }

  tryAttack(u, t) {
    if (u.windup !== null || u.atkCd > 0) { this.face(u, t.x, t.y); return false; }
    if (t.kind === 'champion' || u.kind === 'champion') {
      if ((t.kind === 'tower' || t.kind === 'inhib' || t.kind === 'nexus') && this.isProtected(t)) return false;
    }
    const period = 1 / Math.max(0.1, u.st.as);
    u.windup = Math.max(0.08, period * (u.kind === 'champion' ? 0.25 : 0.3));
    u.windupTarget = t.id;
    u.atkCd = period;
    this.face(u, t.x, t.y);
    this.emit({ e: 'atk', id: u.id, tid: t.id, w: +u.windup.toFixed(2) }, this.visFor(u));
    // atacar quebra invisibilidade
    if (u.buffs.some(b => b.stealth)) u.buffs = u.buffs.filter(b => !b.stealth);
    return true;
  }

  updateWindup(u, dt) {
    if (u.windup === null) return;
    const t = this.units.get(u.windupTarget);
    if (!t || !t.alive) { u.windup = null; u.atkCd = 0; return; }
    u.windup -= dt;
    if (u.windup <= 0) {
      u.windup = null;
      this.fireAttack(u, t);
    }
  }

  fireAttack(u, t) {
    const ranged = u.st.range > 250 || u.kind === 'tower' || u.kind === 'fountain';
    if (ranged) {
      let speed = u.projSpeed || (u.champ && u.champ.base.projSpeed) || 1500;
      if (u.kind === 'tower') speed = 1300;
      if (u.kind === 'fountain') speed = 3000;
      const p = { id: this.newId(), kind: 'atk', owner: u.id, team: u.team, x: u.x, y: u.y, targetId: t.id, speed };
      this.projectiles.push(p);
      let style = u.kind === 'champion' ? u.champId : u.kind === 'minion' ? `minion_${u.mtype}` : u.kind === 'monster' ? `monster_${u.mtype}` : u.kind;
      this.emit({ e: 'proj', id: p.id, x: Math.round(u.x), y: Math.round(u.y), tid: t.id, sp: speed, st: style, tm: u.team }, -1);
    } else {
      this.attackHit(u, t);
    }
  }

  attackHit(src, t) {
    if (!t.alive || !src) return;
    let dmg = src.st.ad;
    let type = 'phys';
    let crit = false;
    if (src.kind === 'tower') {
      if (t.kind === 'minion') { dmg = t.maxHp * (TOWER_VS_MINION[t.mtype] || 0.3); type = 'true'; }
      else if (t.kind === 'champion') {
        if (this.time > src.warmUntil) src.warm = 0;
        dmg = (src.st.ad + TOWER_DMG_GROWTH * this.time / 60) * (1 + src.warm);
        src.warm = Math.min(C.TOWER_WARMUP_MAX, src.warm + C.TOWER_WARMUP_PER_HIT);
        src.warmUntil = this.time + 3;
      } else dmg = src.st.ad + TOWER_DMG_GROWTH * this.time / 60;
    } else if (src.kind === 'fountain') {
      dmg = 800; type = 'true';
    } else if (src.kind === 'champion') {
      if (Math.random() * 100 < src.st.crit) { dmg *= 1.75; crit = true; }
      const extra = onAttackHitPassives(this, src, t, { crit });
      dmg += extra.physBonus || 0;
      if (extra.crit) crit = true;
      if (extra.magicBonus) this.dealDamage(src, t, extra.magicBonus, 'magic', { isOnHit: true });
      if (extra.trueBonus) this.dealDamage(src, t, extra.trueBonus, 'true', { isOnHit: true });
      if (extra.mult) dmg *= extra.mult;
    }
    if (!t.alive) return;
    this.dealDamage(src, t, dmg, type, { isAttack: true, crit });
  }

  face(u, x, y) {
    const dx = x - u.x, dy = y - u.y;
    if (dx * dx + dy * dy > 1) u.facing = Math.atan2(dy, dx);
  }

  // Segue o caminho; retorna false quando chega
  followPath(u, dt) {
    if (!u.path || !u.path.length) return false;
    let step = u.st.ms * dt;
    while (step > 0 && u.path.length) {
      const [tx, ty] = u.path[0];
      const dx = tx - u.x, dy = ty - u.y;
      const d = Math.hypot(dx, dy);
      if (d <= step) {
        this.moveTo(u, tx, ty);
        step -= d;
        u.path.shift();
      } else {
        this.moveTo(u, u.x + dx / d * step, u.y + dy / d * step);
        u.facing = Math.atan2(dy, dx);
        step = 0;
      }
    }
    if (!u.path.length) { u.path = null; return false; }
    return true;
  }

  moveTo(u, x, y) {
    if (this.nav.walkable(x, y)) { u.x = x; u.y = y; return true; }
    // deslizar pelas paredes
    if (this.nav.walkable(x, u.y)) { u.x = x; return true; }
    if (this.nav.walkable(u.x, y)) { u.y = y; return true; }
    // pode estar preso em célula bloqueada por estrutura: permite sair
    if (!this.nav.walkable(u.x, u.y) && this.nav.staticWalkable(x, y)) { u.x = x; u.y = y; return true; }
    return false;
  }

  teleport(u, x, y) {
    [x, y] = this.nav.nearestWalkable(x, y);
    u.x = x; u.y = y; u.path = null;
  }

  updateForced(u, dt) {
    const f = u.forced;
    const dx = f.tx - u.x, dy = f.ty - u.y;
    const d = Math.hypot(dx, dy);
    const step = f.speed * dt;
    if (f.followId) {
      const t = this.units.get(f.followId);
      if (t && t.alive) { f.tx = t.x - Math.cos(Math.atan2(t.y - u.y, t.x - u.x)) * (t.radius + u.radius); f.ty = t.y - Math.sin(Math.atan2(t.y - u.y, t.x - u.x)) * (t.radius + u.radius); }
    }
    let done = false;
    if (d <= step) {
      if (!this.moveTo(u, f.tx, f.ty) && !f.ignoreWalls) done = true;
      else if (f.ignoreWalls) { u.x = f.tx; u.y = f.ty; }
      done = true;
    } else {
      const nx = u.x + dx / d * step, ny = u.y + dy / d * step;
      if (f.ignoreWalls) { u.x = nx; u.y = ny; }
      else if (!this.nav.walkable(nx, ny)) done = true;
      else { u.x = nx; u.y = ny; }
      if (!f.noFace) u.facing = Math.atan2(dy, dx);
    }
    if (!done && f.onStep && f.onStep(u)) done = true;
    if (this.time > f.until) done = true;
    if (done) {
      u.forced = null;
      if (!this.nav.walkable(u.x, u.y)) this.teleport(u, u.x, u.y);
      if (f.onEnd) f.onEnd(u);
    }
  }

  applyForced(u, tx, ty, speed, opts = {}) {
    if (u.kind === 'tower' || u.kind === 'inhib' || u.kind === 'nexus' || (u.kind === 'monster' && MONSTERS[u.mtype].epic)) return;
    const d = Math.hypot(tx - u.x, ty - u.y);
    u.forced = { tx, ty, speed, until: this.time + d / speed + 0.5, ...opts };
    u.path = null;
    u.windup = null;
    if (u.recall) this.cancelRecall(u);
  }

  resolveCollisions() {
    for (const u of this.units.values()) {
      if (!u.alive || u.forced) continue;
      if (u.kind !== 'minion' && u.kind !== 'monster' && u.kind !== 'champion') continue;
      const ox = u.x, oy = u.y;
      this.spatial.query(u.x, u.y, 400, (o) => {
        if (o === u || !o.alive) return;
        const isStruct = o.kind === 'tower' || o.kind === 'inhib' || o.kind === 'nexus';
        if (!isStruct) {
          if (u.kind === 'champion') return;               // campeões não são empurrados por unidades
          if (o.kind === 'ward' || o.kind === 'fountain') return;
        }
        const min = u.radius + o.radius;
        let dx = u.x - o.x, dy = u.y - o.y;
        let d = Math.hypot(dx, dy);
        if (d >= min) return;
        if (d < 0.01) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d = Math.hypot(dx, dy); }
        const nx = dx / d, ny = dy / d;
        const push = isStruct ? (min - d) : (min - d) * (o.kind === 'champion' ? 0.6 : 0.35);
        u.x += nx * push; u.y += ny * push;
        if (isStruct && u.path && u.path.length) {
          // desliza tangencialmente para contornar a estrutura
          const [tx, ty] = u.path[0];
          let tgx = -ny, tgy = nx;
          if ((tx - u.x) * tgx + (ty - u.y) * tgy < 0) { tgx = -tgx; tgy = -tgy; }
          u.x += tgx * 6; u.y += tgy * 6;
        }
      });
      if (!this.nav.staticWalkable(u.x, u.y)) { u.x = ox; u.y = oy; }
    }
  }

  // ---------------------------------------------------------- dano e cura
  visFor(u) { return u.kind === 'champion' || u.kind === 'minion' || u.kind === 'monster' ? { unit: u.id } : -1; }

  dealDamage(src, t, amount, type = 'phys', opts = {}) {
    if (!t || !t.alive || amount <= 0) return 0;
    if (t.untargetable) return 0;
    if ((t.kind === 'tower' || t.kind === 'inhib' || t.kind === 'nexus') && this.isProtected(t)) return 0;
    let dmg = amount;
    if (src) {
      if (type === 'phys') dmg *= resistMult(t.st.armor * (1 - (src.st.apen || 0)));
      else if (type === 'magic') dmg *= resistMult(t.st.mr * (1 - (src.st.mpen || 0)));
      if (src.kind === 'minion') {
        if (t.kind === 'champion') dmg *= MINION_VS_CHAMP;
        if (t.kind === 'tower' || t.kind === 'inhib' || t.kind === 'nexus') dmg *= MINION_VS_STRUCT;
        if (this.minionEmpowered(src)) dmg *= 1.5;
      }
      if (src.kind === 'champion') {
        const stacks = this.teams[src.team].draco;
        if (stacks) dmg *= 1 + C.DRACO_STACK_BONUS * stacks;
        if ((t.kind === 'tower' || t.kind === 'inhib' || t.kind === 'nexus') && !this.enemyMinionsNear(t, 1000)) dmg *= (1 - C.BACKDOOR_REDUCTION);
      }
    } else if (type === 'phys') dmg *= resistMult(t.st.armor);
    else if (type === 'magic') dmg *= resistMult(t.st.mr);
    if (t.kind === 'minion' && this.minionEmpowered(t)) dmg *= 0.5;
    if (src && t.kind === 'monster' && src.kind === 'champion' && src.spells.includes('punir')) dmg *= HUNTER_DMG_VS_MONSTER;
    if (src && src.kind === 'monster' && t.kind === 'champion' && t.spells.includes('punir')) dmg *= HUNTER_DMG_TAKEN_FROM_MONSTER;
    if (t.kind === 'champion' && t.champId === 'torvak') dmg *= 0.92;

    // escudos
    let absorbed = 0;
    if (t.shields.length) {
      for (const s of t.shields) {
        const take = Math.min(s.amt, dmg - absorbed);
        s.amt -= take; absorbed += take;
        if (absorbed >= dmg) break;
      }
      t.shields = t.shields.filter(s => s.amt > 0.5);
    }
    const real = dmg - absorbed;
    t.hp -= real;
    const now = this.time;
    t.combatUntil = now + C.COMBAT_TIMEOUT;
    t.lastHitBy = src ? src.id : null;
    if (src) {
      src.combatUntil = now + C.COMBAT_TIMEOUT;
      src.revealedUntil[t.team === 0 ? 0 : 1] = Math.max(src.revealedUntil[t.team === 0 ? 0 : 1], now + (src.kind === 'champion' ? 1.2 : 0.5));
      if (t.kind === 'champion' && src.kind === 'champion') {
        t.damagers.set(src.id, now);
        src.dmgToChamps += dmg;
        if (src.passiveState.vesperMark && t.buffs.some(b => b.id === 'vesper_r' && b.srcId === src.id)) {
          const mark = t.buffs.find(b => b.id === 'vesper_r' && b.srcId === src.id);
          mark.stored = (mark.stored || 0) + dmg;
        }
      }
      if (t.kind === 'champion' && src.kind === 'champion') t.lastChampHit = { id: src.id, at: now };
      if (t.kind === 'champion' && (src.kind === 'champion')) this.callForHelp(src, t);
      // roubo de vida / ômnivampirismo
      if (src.kind === 'champion' && src.alive) {
        let heal = 0;
        if (opts.isAttack && src.st.lifesteal) heal += dmg * src.st.lifesteal;
        if (src.champId === 'ravok') heal += dmg * (opts.isAttack || t.kind === 'champion' ? 0.1 : 0.04);
        if (heal > 0) this.heal(src, heal, null, true);
      }
      if (t.kind === 'monster') this.monsterAggro(t, src);
    }
    if (t.recall) this.cancelRecall(t);
    if (t.kind === 'tower' && this.time < C.PLATING_END && t.tier === 1) this.checkPlates(t, src);
    if (t.kind === 'champion') onDamagedPassives(this, t);
    const k = opts.crit ? 4 : type === 'phys' ? 0 : type === 'magic' ? 1 : 2;
    if (!opts.silent) this.emit({ e: 'dmg', id: t.id, a: Math.round(dmg), k, s: src && src.kind === 'champion' ? src.id : 0 }, { unit: t.id });
    if (t.hp <= 0) this.kill(t, src);
    return dmg;
  }

  heal(t, amount, src = null, silent = false) {
    if (!t || !t.alive || amount <= 0) return 0;
    const before = t.hp;
    t.hp = Math.min(t.maxHp, t.hp + amount);
    const h = t.hp - before;
    if (!silent && h >= 1) this.emit({ e: 'dmg', id: t.id, a: Math.round(h), k: 3 }, { unit: t.id });
    return h;
  }

  addShield(t, amount, dur) {
    if (!t.alive) return;
    t.shields.push({ amt: amount, until: this.time + dur, max: amount });
  }

  addBuff(t, buff) {
    if (!t.alive) return null;
    // imunidades de estruturas/épicos
    if ((t.kind === 'tower' || t.kind === 'inhib' || t.kind === 'nexus') && (buff.stun || buff.root || buff.slow || buff.airborne || buff.silence)) return null;
    if (t.kind === 'monster' && MONSTERS[t.mtype].epic && (buff.stun || buff.root || buff.airborne)) return null;
    const key = buff.key || buff.id;
    const ex = t.buffs.find(b => (b.key || b.id) === key);
    buff.until = this.time + buff.dur;
    if (ex && (buff.stun || buff.root || buff.airborne || buff.silence)) buff.until = Math.max(buff.until, ex.until);
    if (ex) Object.assign(ex, buff);
    else t.buffs.push(buff);
    if ((buff.stun || buff.airborne) ) {
      t.windup = null;
      if (t.recall) this.cancelRecall(t);
    }
    if (buff.stun || buff.airborne || buff.root) this.emit({ e: 'cc', id: t.id, k: buff.airborne ? 'air' : buff.stun ? 'stun' : 'root', d: buff.dur }, { unit: t.id });
    return ex || buff;
  }

  monsterAggro(m, src) {
    if (src.team === m.team) return;
    m.lastDamagedAt = this.time;
    const camp = this.camps.find(c => c.id === m.campId);
    const members = camp ? camp.members.map(id => this.units.get(id)).filter(x => x && x.alive) : [m];
    for (const mm of members) {
      if (mm.resetting) continue;
      const cur = mm.aggroTarget ? this.units.get(mm.aggroTarget) : null;
      if (!cur || !cur.alive) mm.aggroTarget = src.id;
      mm.lastDamagedAt = this.time;
    }
  }

  callForHelp(attacker, victimChamp) {
    // torres próximas e tropas priorizam quem ataca campeões aliados
    this.spatial.query(victimChamp.x, victimChamp.y, C.TOWER_CALL_FOR_HELP, (o) => {
      if (!o.alive || o.team !== victimChamp.team) return;
      if (o.kind === 'tower' && Math.hypot(o.x - victimChamp.x, o.y - victimChamp.y) <= C.TOWER_CALL_FOR_HELP) {
        if (Math.hypot(o.x - attacker.x, o.y - attacker.y) <= C.TOWER_RANGE + attacker.radius) o.helpTarget = { id: attacker.id, until: this.time + 2 };
      } else if (o.kind === 'minion' && Math.hypot(o.x - victimChamp.x, o.y - victimChamp.y) <= 900) {
        o.helpTarget = { id: attacker.id, until: this.time + 2 };
      }
    });
  }

  minionEmpowered(m) {
    const t = this.teams[m.team];
    if (this.time > t.colossoUntil) return false;
    for (const p of this.players.values()) {
      const c = this.units.get(p.unitId);
      if (c && c.alive && c.team === m.team && c.buffs.some(b => b.id === 'colosso') && Math.hypot(c.x - m.x, c.y - m.y) < 900) return true;
    }
    return false;
  }

  enemyMinionsNear(struct, r) {
    let found = false;
    this.spatial.query(struct.x, struct.y, r, (o) => {
      if (!found && o.alive && o.kind === 'minion' && o.team !== struct.team && Math.hypot(o.x - struct.x, o.y - struct.y) <= r) found = true;
    });
    return found;
  }

  checkPlates(t, src) {
    const lost = Math.floor((1 - t.hp / t.maxHp) * 5);
    while (t.platesLost < Math.min(4, lost)) {
      t.platesLost++;
      const near = this.championsNear(t.x, t.y, 1200, 1 - t.team);
      if (near.length) for (const c of near) this.giveGold(c, C.PLATE_GOLD / near.length);
      t.st.armor += 10; t.st.mr += 10;
      this.emit({ e: 'plate', id: t.id });
    }
  }

  championsNear(x, y, r, team) {
    const out = [];
    for (const p of this.players.values()) {
      const c = this.units.get(p.unitId);
      if (c && c.alive && c.team === team && Math.hypot(c.x - x, c.y - y) <= r) out.push(c);
    }
    return out;
  }
  champions(team = null) {
    const out = [];
    for (const p of this.players.values()) {
      const c = this.units.get(p.unitId);
      if (c && (team === null || c.team === team)) out.push(c);
    }
    return out;
  }

  // ---------------------------------------------------------- mortes e recompensas
  kill(t, src) {
    if (!t.alive) return;
    t.alive = false;
    t.hp = 0;
    t.windup = null;
    t.forced = null;
    t.path = null;
    this.emit({ e: 'death', id: t.id }, -1);
    const killerChamp = this.resolveKiller(t, src);
    switch (t.kind) {
      case 'champion': this.onChampionDeath(t, src, killerChamp); break;
      case 'minion': this.onMinionDeath(t, src, killerChamp); t.removeAt = this.time + 1.5; break;
      case 'monster': this.onMonsterDeath(t, src, killerChamp); t.removeAt = this.time + 2; break;
      case 'tower': case 'inhib': case 'nexus': this.onStructureDeath(t, src, killerChamp); break;
    }
  }

  resolveKiller(t, src) {
    if (src && src.kind === 'champion') return src;
    if (t.kind === 'champion' && t.lastChampHit && this.time - t.lastChampHit.at <= C.ASSIST_WINDOW) {
      return this.units.get(t.lastChampHit.id) || null;
    }
    return null;
  }

  giveGold(c, amount, earned = true) {
    c.gold += amount;
    if (earned) c.goldEarned += amount;
    else c.goldEarned += amount;
  }

  giveXp(c, amount) {
    if (!c || c.kind !== 'champion' || c.level >= C.MAX_LEVEL) return;
    c.xp += amount;
    while (c.level < C.MAX_LEVEL && c.xp >= C.xpForLevel(c.level + 1)) {
      c.level++;
      c.points++;
      this.emit({ e: 'lvl', id: c.id, l: c.level }, { unit: c.id });
    }
  }

  shareXp(x, y, team, amount) {
    const near = this.championsNear(x, y, C.XP_SHARE_RANGE, team);
    if (!near.length) return;
    const each = amount * (1 + 0.16 * (near.length - 1)) / near.length;
    for (const c of near) this.giveXp(c, each);
  }

  onMinionDeath(m, src, killer) {
    const def = MINIONS[m.mtype];
    this.shareXp(m.x, m.y, 1 - m.team, def.xp);
    if (src && src.kind === 'champion') {
      const g = def.gold + def.goldGrow * Math.floor(this.time / 90);
      this.giveGold(src, g);
      src.cs++;
      this.emit({ e: 'gold', id: m.id, a: Math.round(g) }, { player: src.id });
    }
  }

  onMonsterDeath(m, src, killer) {
    const def = MONSTERS[m.mtype];
    const camp = this.camps.find(c => c.id === m.campId);
    if (killer) {
      if (def.epic) {
        const team = killer.team;
        for (const c of this.champions(team)) {
          if (c.alive && Math.hypot(c.x - m.x, c.y - m.y) <= 2500) this.giveXp(c, def.xp);
          this.giveGold(c, def.teamGold);
        }
        this.giveGold(killer, def.gold);
        if (m.mtype === 'draco') {
          const t = this.teams[team];
          t.draco = Math.min(C.DRACO_MAX_STACKS, t.draco + 1);
          this.announce(`${C.TEAM_NAMES[team]} abateu o Draco das Marés! (+${t.draco * 5}% de dano)`, -1, team === 0 ? 'ally0' : 'ally1');
        } else {
          this.teams[team].colossoUntil = this.time + C.COLOSSO_BUFF_DURATION;
          for (const c of this.champions(team)) {
            if (c.alive) this.addBuff(c, { id: 'colosso', name: 'Bênção do Colosso', dur: C.COLOSSO_BUFF_DURATION });
          }
          this.announce(`${C.TEAM_NAMES[team]} abateu o Colosso do Vórtice!`, -1, team === 0 ? 'ally0' : 'ally1');
        }
      } else {
        this.giveXp(killer, def.xp);
        this.giveGold(killer, def.gold);
        killer.cs += 1;
        this.emit({ e: 'gold', id: m.id, a: def.gold }, { player: killer.id });
        if (def.buff) {
          const jb = JUNGLE_BUFFS[def.buff];
          this.addBuff(killer, { id: def.buff, name: jb.name, dur: jb.dur });
        }
      }
    }
    if (camp) {
      camp.members = camp.members.filter(id => id !== m.id && this.units.get(id)?.alive);
      if (!camp.members.length) {
        camp.alive = false;
        const resp = camp.type === 'draco' ? C.DRACO_RESPAWN : camp.type === 'colosso' ? C.COLOSSO_RESPAWN : camp.def.respawn;
        camp.respawnAt = this.time + resp;
      }
    }
  }

  onChampionDeath(v, src, killer) {
    v.deaths++;
    const victimStreak = v.streak || 0;
    v.streak = 0;
    v.deathStreak++;
    v.recall = null;
    v.buffs = [];
    v.shields = [];
    const lvl = v.level;
    let timer = C.RESPAWN_BY_LEVEL[lvl - 1];
    if (this.time > 900) timer *= 1 + Math.min(0.5, (this.time - 900) / 60 * 0.02);
    v.respawnAt = this.time + timer;
    // assistências
    const assisters = [];
    for (const [id, at] of v.damagers) {
      if (this.time - at <= C.ASSIST_WINDOW && (!killer || id !== killer.id)) {
        const a = this.units.get(id);
        if (a && a.team !== v.team) assisters.push(a);
      }
    }
    v.damagers.clear();
    if (killer && killer.team !== v.team) {
      let bounty = C.KILL_GOLD;
      if (victimStreak >= 2) bounty += Math.min(700, (victimStreak - 1) * 100);
      if (v.deathStreak >= 3) bounty = Math.max(100, bounty - 50 * (v.deathStreak - 2));
      if (!this.firstBlood) { bounty += C.FIRST_BLOOD_BONUS; this.firstBlood = true; this.announce(`Primeiro Abate! ${killer.name} abateu ${v.name}`, -1, 'kill'); }
      this.giveGold(killer, bounty);
      this.emit({ e: 'gold', id: v.id, a: Math.round(bounty) }, { player: killer.id });
      killer.kills++;
      killer.streak = (killer.streak || 0) + 1;
      killer.deathStreak = 0;
      killer.multi = (this.time <= killer.multiUntil ? killer.multi : 0) + 1;
      killer.multiUntil = this.time + 10;
      this.teams[killer.team].kills++;
      const share = assisters.length ? (bounty * 0.5) / assisters.length : 0;
      for (const a of assisters) { a.assists++; this.giveGold(a, share); }
      // XP
      const xp = C.CHAMP_KILL_XP[lvl - 1];
      const group = [killer, ...assisters.filter(a => Math.hypot(a.x - v.x, a.y - v.y) <= C.XP_SHARE_RANGE * 1.5)];
      for (const c of group) this.giveXp(c, xp * (1 + 0.15 * (group.length - 1)) / group.length);
      const multiNames = { 2: 'Abate Duplo!', 3: 'Abate Triplo!', 4: 'Abate Quádruplo!', 5: 'PENTA-ABATE!' };
      if (multiNames[killer.multi]) this.announce(`${killer.name}: ${multiNames[killer.multi]}`, -1, 'multi');
      // reseta Execução do Ravok
      if (killer.champId === 'ravok' && killer.passiveState.lastR && this.time - killer.passiveState.lastR < 1.5) killer.cds.R = 0;
    }
    this.emit({ e: 'kill', k: killer ? killer.id : 0, kn: killer ? killer.name : (src ? (src.name || 'Torre') : 'Vórtice'), kc: killer ? killer.champId : (src ? src.kind : ''), v: v.id, vn: v.name, vc: v.champId, a: assisters.map(a => a.champId), t: killer ? killer.team : (src ? src.team : 2) }, -1);
    // ace
    const alive = this.champions(v.team).filter(c => c.alive);
    if (!alive.length) this.announce(`MASSACRE! O time ${C.TEAM_NAMES[v.team]} foi eliminado!`, -1, 'kill');
  }

  onStructureDeath(s, src, killer) {
    this.blockCells(s, false);
    const enemyTeam = 1 - s.team;
    if (s.kind === 'tower') {
      this.teams[enemyTeam].towers++;
      for (const c of this.champions(enemyTeam)) this.giveGold(c, 100);
      if (killer) this.giveGold(killer, 150);
      this.announce(`${C.TEAM_NAMES[enemyTeam]} destruiu uma torre!`, -1, enemyTeam === 0 ? 'ally0' : 'ally1');
    } else if (s.kind === 'inhib') {
      for (const c of this.champions(enemyTeam)) this.giveGold(c, 50);
      this.teams[s.team].inhibDown[s.lane] = true;
      s.respawnAt = this.time + C.INHIB_RESPAWN;
      this.announce(`${C.TEAM_NAMES[enemyTeam]} destruiu um Selo Arcano! Super tropas a caminho.`, -1, enemyTeam === 0 ? 'ally0' : 'ally1');
    } else if (s.kind === 'nexus') {
      this.endGame(enemyTeam);
    }
    this.emit({ e: 'struct', id: s.id, key: s.key }, -1);
  }

  updateInhibs() {
    if (this.tick % 15) return;
    for (const s of this.structByKey.values()) {
      if (s.kind === 'inhib' && !s.alive && s.respawnAt && this.time >= s.respawnAt) {
        s.alive = true; s.hp = s.maxHp; s.respawnAt = 0;
        this.teams[s.team].inhibDown[s.lane] = false;
        this.blockCells(s, true);
        this.announce(`O Selo Arcano do time ${C.TEAM_NAMES[s.team]} renasceu.`, -1);
        this.emit({ e: 'respawnStruct', id: s.id }, -1);
      }
    }
  }

  respawn(u) {
    u.alive = true;
    u.st = computeChampionStats(u, this);
    u.maxHp = u.st.maxHp; u.hp = u.maxHp;
    u.maxMp = u.st.maxMp; u.mp = u.maxMp;
    const [fx, fy] = FOUNTAINS[u.team];
    u.x = fx + (Math.random() - 0.5) * 300; u.y = fy + (Math.random() - 0.5) * 300;
    u.cmd = { type: 'idle' }; u.path = null; u.forced = null; u.windup = null;
    u.buffs = []; u.shields = [];
    this.emit({ e: 'respawn', id: u.id }, -1);
  }

  endGame(winner) {
    if (this.over) return;
    this.over = true;
    this.winner = winner;
    this.announce(`VITÓRIA do time ${C.TEAM_NAMES[winner]}!`, -1, 'end');
    if (this.onEnd) this.onEnd(this.summary());
  }

  summary() {
    return {
      winner: this.winner,
      duration: Math.round(this.time),
      teams: this.teams.map(t => ({ kills: t.kills, towers: t.towers, draco: t.draco })),
      players: [...this.players.values()].map(p => {
        const u = this.units.get(p.unitId);
        return {
          playerId: p.id, userId: p.userId, name: p.name, isBot: p.isBot, team: p.team,
          champId: u.champId, level: u.level, kills: u.kills, deaths: u.deaths, assists: u.assists,
          cs: u.cs, gold: Math.round(u.goldEarned), damage: Math.round(u.dmgToChamps),
          items: u.items.filter(Boolean).map(s => s.id), win: p.team === this.winner,
        };
      }),
    };
  }

  // ---------------------------------------------------------- tropas
  updateSpawns(dt) {
    if (this.time >= this.nextWave) {
      this.nextWave += C.WAVE_INTERVAL;
      const wave = this.waveCount++;
      const minutes = this.time / 60;
      let siegeEvery = minutes >= 25 ? 1 : minutes >= 15 ? 2 : 3;
      const hasSiege = wave % siegeEvery === siegeEvery - 1;
      for (const team of [0, 1]) {
        const enemy = this.teams[1 - team];
        const allDown = enemy.inhibDown.top && enemy.inhibDown.mid && enemy.inhibDown.bot;
        for (const lane of ['top', 'mid', 'bot']) {
          const list = [];
          if (enemy.inhibDown[lane]) { list.push('super'); if (allDown) list.push('super'); }
          list.push('melee', 'melee', 'melee');
          if (hasSiege && !enemy.inhibDown[lane]) list.push('siege');
          list.push('caster', 'caster', 'caster');
          list.forEach((mtype, i) => this.spawnQueue.push({ at: this.time + i * C.MINION_SPAWN_GAP, team, lane, mtype }));
        }
      }
    }
    if (this.spawnQueue.length) {
      const keep = [];
      for (const s of this.spawnQueue) {
        if (s.at <= this.time) this.spawnMinion(s.team, s.lane, s.mtype);
        else keep.push(s);
      }
      this.spawnQueue = keep;
    }
  }

  spawnMinion(team, lane, mtype) {
    const def = MINIONS[mtype];
    const path = team === 0 ? LANES[lane] : [...LANES[lane]].reverse();
    const start = pointAtDistance(path, 550);
    const k = Math.floor(this.time / 90);
    const hp = def.hp + def.hpGrow * k;
    const u = this.addUnit({
      kind: 'minion', team, mtype, lane, name: def.name,
      x: start[0] + (Math.random() - 0.5) * 60, y: start[1] + (Math.random() - 0.5) * 60,
      radius: def.radius, hp, maxHp: hp, mp: 0, maxMp: 0, projSpeed: def.projSpeed,
      st: { ad: def.ad + def.adGrow * k, armor: def.armor + (mtype === 'melee' ? k * 1.5 : 0), mr: def.mr, as: def.as, range: def.range, ms: def.ms, baseMs: def.ms },
      lanePath: path, wp: 1, aggroRange: def.aggro,
    });
    // avança o waypoint inicial
    const L = pathLength(path);
    let acc = 0;
    for (let i = 1; i < path.length; i++) {
      acc += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
      if (acc > 600) { u.wp = i; break; }
    }
    void L;
    return u;
  }

  // ---------------------------------------------------------- selva
  updateCamps() {
    if (this.tick % 10) return;
    for (const camp of this.camps) {
      if (camp.alive || this.time < camp.respawnAt) continue;
      this.spawnCamp(camp);
    }
  }

  spawnCamp(camp) {
    camp.alive = true;
    camp.spawns++;
    camp.members = [];
    const minutes = this.time / 60;
    const scale = 1 + 0.035 * minutes;
    for (const [mtype, ox, oy] of camp.def.members) {
      const def = MONSTERS[mtype];
      const hp = def.epic ? def.hp + (mtype === 'draco' ? 120 : 180) * Math.max(0, minutes - 5) : def.hp * scale;
      const u = this.addUnit({
        kind: 'monster', team: C.TEAM_NEUTRAL, mtype, name: def.name, campId: camp.id,
        x: camp.pos[0] + ox, y: camp.pos[1] + oy, home: [camp.pos[0] + ox, camp.pos[1] + oy],
        radius: def.radius, hp, maxHp: hp, mp: 0, maxMp: 0,
        st: { ad: def.ad * (def.epic ? 1 + 0.03 * minutes : scale), armor: def.armor, mr: def.mr, as: def.as, range: def.range, ms: 380, baseMs: 380 },
        projSpeed: 1100, aggroTarget: null, resetting: false,
      });
      u.facing = Math.random() * Math.PI * 2;
      camp.members.push(u.id);
    }
    if (camp.def.epic) this.announce(`${camp.def.name} apareceu no rio!`, -1, 'epic');
  }

  // ---------------------------------------------------------- habilidades / loja
  levelAbility(u, slot) {
    if (!C.SPELL_KEYS.includes(slot) || u.points <= 0) return;
    const r = u.abil[slot];
    if (slot === 'R') {
      const allowed = C.ULT_LEVELS.filter(l => u.level >= l).length;
      if (r >= allowed) return;
    } else {
      if (r >= 5) return;
      if (r >= Math.ceil(u.level / 2)) return;
    }
    u.abil[slot]++;
    u.points--;
  }

  inShop(u) {
    return !u.alive || Math.hypot(u.x - FOUNTAINS[u.team][0], u.y - FOUNTAINS[u.team][1]) <= C.SHOP_RADIUS;
  }

  buyItem(u, itemId) {
    const item = ITEMS[itemId];
    if (!item || !this.inShop(u)) return false;
    if (item.consumable) {
      const slotIdx = u.items.findIndex(s => s && s.id === itemId && s.count < item.maxStack);
      if (u.gold < item.cost) return false;
      if (slotIdx >= 0) { u.items[slotIdx].count++; }
      else {
        const free = u.items.findIndex(s => !s);
        if (free < 0) return false;
        u.items[free] = { id: itemId, count: 1 };
      }
      u.gold -= item.cost;
      return true;
    }
    if (item.group === 'boots') {
      const has = u.items.find(s => s && ITEMS[s.id].group === 'boots');
      if (has && !(item.from || []).includes(has.id)) return false;
    }
    const plan = purchasePlan(itemId, u.items);
    if (u.gold < plan.cost) return false;
    const inv = u.items.slice();
    for (const idx of plan.consume) inv[idx] = null;
    const free = inv.findIndex(s => !s);
    if (free < 0) return false;
    inv[free] = { id: itemId, count: 1 };
    u.items = inv;
    u.gold -= plan.cost;
    this.emit({ e: 'buy', id: u.id, item: itemId }, { player: u.id });
    return true;
  }

  sellItem(u, slot) {
    const s = u.items[slot];
    if (!s || !this.inShop(u)) return;
    const item = ITEMS[s.id];
    u.gold += Math.floor(item.cost * C.SELL_RATIO) * (s.count || 1);
    u.items[slot] = null;
  }

  useItem(u, slot) {
    const s = u.items[slot];
    if (!s || !u.alive) return;
    if (s.id === 'pocao') {
      if (u.buffs.some(b => b.id === 'pocao')) return;
      this.addBuff(u, { id: 'pocao', name: 'Poção de Cura', dur: 5, dot: { hps: 24, srcId: u.id } });
      s.count--;
      if (s.count <= 0) u.items[slot] = null;
    }
  }

  startRecall(u) {
    if (!u.alive || u.recall || u.forced) return;
    const dur = u.buffs.some(b => b.id === 'colosso') ? C.RECALL_TIME_COLOSSO : C.RECALL_TIME;
    u.recall = { until: this.time + dur, dur };
    u.cmd = { type: 'idle' }; u.path = null; u.windup = null;
    this.emit({ e: 'recall', id: u.id, d: dur }, this.visFor(u));
  }
  cancelRecall(u) {
    if (!u.recall) return;
    u.recall = null;
    this.emit({ e: 'recallEnd', id: u.id }, this.visFor(u));
  }

  placeWard(u, x, y) {
    if (!u.alive || u.wardCharges <= 0) return;
    if (!isFinite(x) || !isFinite(y)) return;
    const d = Math.hypot(x - u.x, y - u.y);
    if (d > C.WARD_RANGE) { x = u.x + (x - u.x) / d * C.WARD_RANGE; y = u.y + (y - u.y) / d * C.WARD_RANGE; }
    if (!this.nav.staticWalkable(x, y)) [x, y] = this.nav.nearestWalkable(x, y);
    const mine = [...this.units.values()].filter(w => w.kind === 'ward' && w.alive && w.ownerId === u.id).sort((a, b) => a.expires - b.expires);
    if (mine.length >= C.MAX_WARDS) this.removeUnit(mine[0]);
    this.addUnit({ kind: 'ward', team: u.team, x, y, radius: 30, hp: 1, maxHp: 1, mp: 0, maxMp: 0, ownerId: u.id, expires: this.time + C.WARD_DURATION, name: 'Totem de Visão', st: { armor: 0, mr: 0, ms: 0 }, untargetable: true });
    u.wardCharges--;
    if (u.wardCd <= 0) u.wardCd = C.WARD_RECHARGE;
  }
}


export { dist, rankVal, cooldownWithHaste, applyEffects, onAbilityCastPassives };
