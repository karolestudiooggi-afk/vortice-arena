// =============================================================
//  Bots — controlam campeões sem jogador humano
//  Funções: top / mid / bot (atirador) / sup (suporte) / jg (selva)
// =============================================================
import * as C from '../../shared/constants.js';
import { LANES, FOUNTAINS, laneProgress, pathLength, pointAtDistance, distToPath, PITS } from '../../shared/map.js';
import { ITEMS, purchasePlan, missingParts } from '../../shared/items.js';
import { rankVal } from '../../shared/champions.js';
import { MONSTERS } from '../../shared/units.js';
import { smiteDamage, igniteTotal } from '../../shared/spells.js';
import { resistMult } from './stats.js';

const DIFF = {
  facil:   { reaction: 0.55, aim: 0.2, abil: 0.45, aggro: 0.8, lastHit: 0.6 },
  normal:  { reaction: 0.3,  aim: 0.7, abil: 0.8,  aggro: 1.0, lastHit: 0.85 },
  dificil: { reaction: 0.17, aim: 1.0, abil: 1.0,  aggro: 1.15, lastHit: 1.0 },
};

const hyp = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function defaultRole(champ) {
  const l = champ.lanes[0];
  return l;
}

export class BotBrain {
  constructor(game, u, role, difficulty = 'normal') {
    this.g = game;
    this.u = u;
    this.role = role || defaultRole(u.champ);
    this.lane = this.role === 'jg' ? 'mid' : (this.role === 'sup' || this.role === 'bot') ? 'bot' : this.role;
    this.d = DIFF[difficulty] || DIFF.normal;
    this.timer = Math.random() * 0.4;
    this.done = new Set();
    this.boughtStart = false;
    this.lastGoal = null;
    this.seen = new Map();
    this.nextFarmCast = 0;
    this.campId = null;
    this.gank = null;
    this.objective = null;
    this.waitUntil = 0;
  }

  update(dt) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = this.d.reaction * (0.8 + Math.random() * 0.4);
    try { this.decide(); } catch (e) { console.error('[bot]', e); }
  }

  // ------------------------------------------------------------ utilidades
  path() { return this.u.team === 0 ? LANES[this.lane] : this.revPath || (this.revPath = [...LANES[this.lane]].reverse()); }
  enemyChamps(r, from = this.u) {
    return this.g.champions(1 - this.u.team).filter(e => e.alive && this.g.canSee(this.u.team, e) && hyp(e, from) <= r);
  }
  allyChamps(r, from = this.u) {
    return this.g.champions(this.u.team).filter(a => a.alive && a !== this.u && hyp(a, from) <= r);
  }
  enemyMinions(r, from = this.u) {
    return this.g.query(from.x, from.y, r, o => o.kind === 'minion' && o.team !== this.u.team && this.g.canSee(this.u.team, o));
  }
  allyMinions(r, from = this.u) {
    return this.g.query(from.x, from.y, r, o => o.kind === 'minion' && o.team === this.u.team);
  }
  moveTo(x, y) {
    const u = this.u;
    if (this.lastGoal && Math.hypot(this.lastGoal[0] - x, this.lastGoal[1] - y) < 140 && u.cmd.type === 'move' && u.path) return;
    this.lastGoal = [x, y];
    this.g.issue(u, { t: 'move', x, y });
  }
  attack(t) {
    const u = this.u;
    this.lastGoal = null;
    if (u.cmd.type === 'attack' && u.cmd.targetId === t.id) return;
    this.g.issue(u, { t: 'attack', id: t.id });
  }
  velocityOf(t) {
    if (t.path && t.path.length && !t.forced) {
      const [px, py] = t.path[0];
      const d = Math.hypot(px - t.x, py - t.y) || 1;
      return [(px - t.x) / d * t.st.ms, (py - t.y) / d * t.st.ms];
    }
    return [0, 0];
  }
  predict(t, lead) {
    const [vx, vy] = this.velocityOf(t);
    const a = this.d.aim;
    return [t.x + vx * lead * a, t.y + vy * lead * a];
  }
  attackDamageVs(t) {
    const u = this.u;
    let dmg = u.st.ad * resistMult(t.st.armor * (1 - (u.st.apen || 0)));
    return dmg;
  }
  enemyStructures() {
    const g = this.g, team = 1 - this.u.team;
    const keys = [`t1_${this.lane}_${team}`, `t2_${this.lane}_${team}`, `t3_${this.lane}_${team}`, `inhib_${this.lane}_${team}`, `t4_0_${team}`, `t4_1_${team}`, `nexus_${team}`];
    return keys.map(k => g.structByKey.get(k)).filter(s => s && s.alive);
  }
  inEnemyTowerRange(x, y, pad = 0) {
    for (const s of this.g.structByKey.values()) {
      if (!s.alive || s.kind !== 'tower' || s.team === this.u.team) continue;
      if (Math.hypot(s.x - x, s.y - y) <= C.TOWER_RANGE + pad) return s;
    }
    return null;
  }
  minionsTanking(tower) {
    return this.g.query(tower.x, tower.y, C.TOWER_RANGE - 50, o => o.kind === 'minion' && o.team === this.u.team).length > 0;
  }

  // ------------------------------------------------------------ decisão principal
  decide() {
    const g = this.g, u = this.u;
    this.levelUp();
    if (!u.alive) { this.shop(); this.objective = null; return; }
    if (g.inShop(u)) this.shop();
    const hpPct = u.hp / u.maxHp;
    const mpPct = u.maxMp ? u.mp / u.maxMp : 1;
    const enemies = this.enemyChamps(1500);
    const near = enemies.filter(e => hyp(e, u) < 900);

    if (u.recall) {
      if (near.length) this.moveTo(FOUNTAINS[u.team][0], FOUNTAINS[u.team][1]);
      return;
    }
    if (u.forced || g.cc(u).stun) { this.emergency(hpPct, near); return; }

    // poção
    if (hpPct < 0.55 && !g.inShop(u) && !u.buffs.some(b => b.id === 'pocao')) {
      const idx = u.items.findIndex(s => s && s.id === 'pocao');
      if (idx >= 0) g.issue(u, { t: 'use', slot: idx });
    }

    // descansando na base
    if (g.inShop(u) && (hpPct < 0.9 || mpPct < 0.6) && !near.length) {
      if (u.cmd.type !== 'idle') g.issue(u, { t: 'stop' });
      return;
    }

    this.emergency(hpPct, near);
    if (this.supportCast()) return;

    // perigo
    const myPower = this.power(u, 900);
    const theirPower = enemies.filter(e => hyp(e, u) < 1100).reduce((s, e) => s + this.power(e, 0), 0);
    const towerThreat = this.inEnemyTowerRange(u.x, u.y);
    if (towerThreat && towerThreat.targetId === u.id && !(near.length && near[0].hp / near[0].maxHp < 0.15)) {
      this.retreat(near, true);
      return;
    }
    if (hpPct < 0.25 || (hpPct < 0.45 && theirPower > myPower * 1.3 * this.d.aggro)) {
      this.retreat(near);
      return;
    }

    // voltar para comprar
    if (!g.inShop(u) && !near.length && this.enemyChamps(1300).length === 0) {
      const nextCost = this.nextItemCost();
      if (hpPct < 0.4 || (mpPct < 0.15 && u.maxMp > 0) || (u.gold >= nextCost && u.gold > 1100 && hpPct < 0.85) || u.gold > 2800) {
        if (this.role !== 'jg' || !this.campBusy()) { g.issue(u, { t: 'recall' }); return; }
      }
    }

    // luta
    const target = this.pickFightTarget(enemies, myPower, theirPower);
    if (target) { this.fight(target); return; }

    if (this.objectiveLogic()) return;

    if (this.role === 'jg') this.jungle();
    else if (this.role === 'sup') this.supportLane();
    else this.laneBehavior();
  }

  power(c, allyRadius) {
    let p = c.hp * (1 + c.level * 0.08) * (c.st.ad + c.st.ap * 0.8 + 40) / 100;
    if (allyRadius) for (const a of this.allyChamps(allyRadius, c)) p += a.hp * (1 + a.level * 0.08) * (a.st.ad + a.st.ap * 0.8 + 40) / 100 * 0.8;
    return p;
  }

  pickFightTarget(enemies, myPower, theirPower) {
    const u = this.u;
    const engage = Math.max(u.st.range + 350, 750);
    let best = null, bestScore = Infinity;
    for (const e of enemies) {
      const d = hyp(e, u);
      if (d > engage) continue;
      const tower = this.inEnemyTowerRange(e.x, e.y, 100);
      const ePct = e.hp / e.maxHp;
      if (tower && !(ePct < 0.2 && u.hp / u.maxHp > 0.6 && this.minionsTanking(tower))) continue;
      const score = e.hp * resistMult(e.st.armor) + d * 0.5;
      if (score < bestScore) { bestScore = score; best = e; }
    }
    if (!best) return null;
    const myPct = u.hp / u.maxHp, tPct = best.hp / best.maxHp;
    const favorable = myPower * this.d.aggro >= theirPower * 0.85;
    const executable = tPct < 0.35 && myPct > tPct;
    const attacked = best.cmd && best.cmd.type === 'attack' && best.cmd.targetId === u.id;
    if (favorable && myPct > 0.35) return best;
    if (executable) return best;
    if (attacked && hyp(best, u) < 400 && myPct > 0.3) return best;
    return null;
  }

  fight(t) {
    if (this.useAbilities(t)) return;
    this.attack(t);
  }

  // ------------------------------------------------------------ habilidades
  ready(slot) {
    const u = this.u;
    const ab = u.champ.abilities[slot];
    const rank = u.abil[slot];
    return rank > 0 && u.cds[slot] <= 0 && u.mp >= rankVal(ab.cost, rank) ? ab : null;
  }

  useAbilities(t, onlyFarm = false) {
    const g = this.g, u = this.u;
    if (Math.random() > this.d.abil) return false;
    const d = hyp(t, u);
    const isChamp = t.kind === 'champion';
    const tPct = t.hp / t.maxHp;
    const order = ['R', 'Q', 'E', 'W'];
    for (const slot of order) {
      const ab = this.ready(slot);
      if (!ab) continue;
      if (slot === 'R') {
        if (!isChamp || onlyFarm) continue;
        const cluster = g.query(t.x, t.y, 450, o => o.kind === 'champion' && o.team !== u.team).length;
        const lowAlly = this.allyChamps(2000).some(a => a.hp / a.maxHp < 0.3) || u.hp / u.maxHp < 0.3;
        if (ab.type === 'global') { if (!lowAlly) continue; }
        else if (u.champId === 'iara') { if (!(lowAlly || cluster >= 2)) continue; }
        else if (!(tPct < 0.55 || cluster >= 2)) continue;
      }
      if (onlyFarm && (ab.type === 'dash' || ab.type === 'blink' || ab.type === 'leap' || ab.type === 'buff' || ab.target === 'ally')) continue;
      let cast = null;
      switch (ab.type) {
        case 'skillshot': {
          if (d > ab.range * 0.92) break;
          const [px, py] = this.predict(t, d / ab.speed + 0.05);
          cast = { x: px, y: py };
          break;
        }
        case 'line': if (d <= ab.range * 0.92) { const [px, py] = this.predict(t, (ab.delay || 0) + 0.1); cast = { x: px, y: py }; } break;
        case 'cone': if (d <= ab.range * 0.85) cast = { x: t.x, y: t.y }; break;
        case 'ground': if (d <= ab.range + ab.radius * 0.4) { const [px, py] = this.predict(t, (ab.delay || 0) + 0.15); cast = { x: px, y: py }; } break;
        case 'self':
          if (ab.allyEffects && !ab.effects) break;
          if (d <= ab.radius * 0.85 + t.radius) cast = { x: u.x, y: u.y };
          break;
        case 'targeted':
          if (ab.target === 'enemy' && d <= ab.range + t.radius + u.radius) cast = { x: t.x, y: t.y, id: t.id };
          else if (ab.target === 'ally' && u.hp / u.maxHp < 0.6) cast = { x: u.x, y: u.y, id: u.id };
          break;
        case 'dash':
          if (u.st.range < 300 && d > u.st.range + 120 && d < ab.range + 120) cast = { x: t.x, y: t.y };
          else if (ab.stopAtEnemy && d < ab.range) cast = { x: t.x, y: t.y };
          break;
        case 'leap':
          if (ab.target !== 'ally' && d <= ab.range + t.radius + u.radius) {
            if (slot === 'R' && u.champId === 'ravok' && tPct > 0.45) break;
            if (ab.champOnly && !isChamp) break;
            cast = { x: t.x, y: t.y, id: t.id };
          }
          break;
        case 'buff':
          if (d <= u.st.range + 250) {
            if ((u.champId === 'torvak' || u.champId === 'boreal') && u.hp / u.maxHp > 0.8) break;
            if (u.champId === 'vesper' && d < 300) break;
            cast = { x: u.x, y: u.y };
          }
          break;
        case 'global': cast = { x: u.x, y: u.y }; break;
        case 'blink': break;
      }
      if (cast) {
        const ok = g.issue(u, { t: 'cast', slot, ...cast });
        void ok;
        if (u.cds[slot] > 0) return true;
      }
    }
    // feitiço Incendiar
    if (isChamp) {
      const idx = u.spells.indexOf('incendiar');
      if (idx >= 0 && u.spellCds[idx] <= 0 && d < 600 && t.hp < igniteTotal(u.level) * 1.4) g.issue(u, { t: 'spell', idx, id: t.id });
    }
    return false;
  }

  supportCast() {
    // curas e escudos em aliados
    const g = this.g, u = this.u;
    for (const slot of ['W', 'E']) {
      const ab = this.ready(slot);
      if (!ab || ab.type !== 'targeted' || ab.target !== 'ally') continue;
      const cands = [u, ...this.allyChamps(ab.range + 100)].filter(a => a.alive);
      const isHeal = ab.effects.some(e => e.t === 'heal');
      let best = null, bestPct = isHeal ? 0.65 : 0.75;
      for (const a of cands) {
        const pct = a.hp / a.maxHp;
        const inCombat = g.time < a.combatUntil;
        if (pct < bestPct && (isHeal || inCombat)) { bestPct = pct; best = a; }
      }
      if (best) { g.issue(u, { t: 'cast', slot, x: best.x, y: best.y, id: best.id }); if (u.cds[slot] > 0) return true; }
    }
    return false;
  }

  emergency(hpPct, near) {
    const g = this.g, u = this.u;
    const threatened = near.length > 0 || g.time < u.combatUntil;
    for (let idx = 0; idx < 2; idx++) {
      const id = u.spells[idx];
      if (u.spellCds[idx] > 0) continue;
      if (id === 'curar' && hpPct < 0.25 && threatened) g.issue(u, { t: 'spell', idx });
      else if (id === 'barreira' && hpPct < 0.25 && threatened) g.issue(u, { t: 'spell', idx });
      else if (id === 'purificar' && g.cc(u).stun && near.length) g.issue(u, { t: 'spell', idx });
      else if (id === 'lampejo' && hpPct < 0.15 && near.some(e => hyp(e, u) < 400)) {
        const [fx, fy] = FOUNTAINS[u.team];
        g.issue(u, { t: 'spell', idx, x: fx, y: fy });
      } else if (id === 'impeto' && hpPct < 0.3 && near.length) g.issue(u, { t: 'spell', idx });
    }
  }

  retreat(near, towerOnly = false) {
    const g = this.g, u = this.u;
    const [fx, fy] = FOUNTAINS[u.team];
    // fugas
    if (near.length && !towerOnly) {
      for (const slot of ['E', 'W', 'Q']) {
        const ab = this.ready(slot);
        if (!ab) continue;
        if (ab.type === 'dash' && !ab.stopAtEnemy) { g.issue(u, { t: 'cast', slot, x: fx, y: fy }); if (u.cds[slot] > 0) break; }
        if (ab.type === 'blink') { g.issue(u, { t: 'cast', slot, x: fx, y: fy }); if (u.cds[slot] > 0) break; }
        if (ab.type === 'buff' && (u.champId === 'vesper' || u.champId === 'nara' || u.champId === 'torvak' || u.champId === 'boreal')) { g.issue(u, { t: 'cast', slot }); if (u.cds[slot] > 0) break; }
        if (ab.type === 'skillshot' && ab.effects.some(e => e.t === 'root' || e.t === 'slow' || e.t === 'stun')) {
          const e = near[0];
          if (hyp(e, u) < ab.range * 0.8) { g.issue(u, { t: 'cast', slot, x: e.x, y: e.y }); if (u.cds[slot] > 0) break; }
        }
      }
    }
    if (!near.length && !this.inEnemyTowerRange(u.x, u.y, 200) && this.enemyChamps(1200).length === 0 && u.hp / u.maxHp < 0.5) {
      g.issue(u, { t: 'recall' });
      return;
    }
    if (towerOnly) {
      // sai do alcance da torre andando para trás na rota
      const path = this.path();
      const prog = laneProgress(u.x, u.y, path);
      const [bx, by] = pointAtDistance(path, Math.max(0, prog - 700));
      this.moveTo(bx, by);
      return;
    }
    this.moveTo(fx, fy);
  }

  // ------------------------------------------------------------ rota
  laneBehavior() {
    const g = this.g, u = this.u;
    const path = this.path();
    const L = pathLength(path);
    const ranged = u.st.range > 300;
    // tropas aliadas na rota
    let front = -1;
    for (const m of g.query(u.x, u.y, 4000, o => o.kind === 'minion' && o.team === u.team && o.lane === this.lane)) {
      const p = laneProgress(m.x, m.y, path);
      if (p > front) front = p;
    }
    const structs = this.enemyStructures();
    const firstStruct = structs[0];
    const structProg = firstStruct ? laneProgress(firstStruct.x, firstStruct.y, path) : L;
    // tropas inimigas ao alcance
    const minions = this.enemyMinions(u.st.range + 350);
    const myDmg = (m) => this.attackDamageVs(m);
    // último golpe
    if (minions.length && this.role !== 'sup') {
      let lh = null;
      for (const m of minions) {
        if (this.inEnemyTowerRange(m.x, m.y) && !this.minionsTanking(this.inEnemyTowerRange(m.x, m.y))) continue;
        if (m.hp <= myDmg(m) * (0.95 + 0.1 * this.d.lastHit) && Math.random() < this.d.lastHit + 0.1) { if (!lh || m.hp < lh.hp) lh = m; }
      }
      if (lh) { this.attack(lh); return; }
    }
    // provocar campeão inimigo
    const foes = this.enemyChamps(u.st.range + 150);
    if (foes.length && !this.inEnemyTowerRange(foes[0].x, foes[0].y, 50) && u.hp / u.maxHp > foes[0].hp / foes[0].maxHp - 0.1 && Math.random() < 0.35 * this.d.aggro) {
      if (this.useAbilities(foes[0])) return;
      this.attack(foes[0]);
      return;
    }
    // limpar a onda
    if (minions.length && this.role !== 'sup') {
      const safe = minions.filter(m => { const tw = this.inEnemyTowerRange(m.x, m.y); return !tw || this.minionsTanking(tw); });
      if (safe.length) {
        if (g.time >= this.nextFarmCast && u.mp / Math.max(1, u.maxMp) > 0.55) {
          const center = safe[0];
          const cluster = safe.filter(m => hyp(m, center) < 350).length;
          if (cluster >= 3 && this.useAbilities(center, true)) { this.nextFarmCast = g.time + 5; return; }
        }
        const noChamps = this.enemyChamps(1200).length === 0;
        // espera tropas quase mortas
        const target = safe.sort((a, b) => a.hp - b.hp)[0];
        if (noChamps || target.hp > myDmg(target) * 2.5 || g.time > 840) { this.attack(target); return; }
      }
    }
    // atacar estrutura
    if (firstStruct && !g.isProtected(firstStruct) && hyp(firstStruct, u) < u.st.range + firstStruct.radius + 600) {
      const tanking = firstStruct.kind !== 'tower' || this.minionsTanking(firstStruct);
      if (tanking && (firstStruct.kind !== 'tower' || firstStruct.targetId !== u.id)) { this.attack(firstStruct); return; }
    }
    // posicionamento
    let desired;
    if (front >= 0) desired = front - (ranged ? 380 : 180);
    else {
      // espera na torre aliada mais avançada
      const own = this.ownOuterProgress(path);
      desired = Math.max(500, own - 250);
    }
    const safeLimit = firstStruct && firstStruct.kind === 'tower' && !this.minionsTanking(firstStruct) ? structProg - C.TOWER_RANGE - 200 : structProg - 200;
    desired = Math.max(300, Math.min(desired, safeLimit));
    const [dx, dy] = pointAtDistance(path, desired);
    const jitter = (this.u.id % 5 - 2) * 70;
    if (Math.hypot(u.x - dx, u.y - dy) > 160) this.moveTo(dx + jitter, dy - jitter);
    else if (u.cmd.type === 'move' && !u.path) g.issue(u, { t: 'stop' });
  }

  ownOuterProgress(path) {
    const team = this.u.team;
    for (const tier of [1, 2, 3]) {
      const s = this.g.structByKey.get(`t${tier}_${this.lane}_${team}`);
      if (s && s.alive) return laneProgress(s.x, s.y, path);
    }
    return 800;
  }

  supportLane() {
    const g = this.g, u = this.u;
    const adc = g.champions(u.team).find(c => c !== u && c.alive && c.player.brain && c.player.brain.role === 'bot')
      || g.champions(u.team).find(c => c !== u && c.alive && c.player && !c.player.isBot && distToPath(c.x, c.y, LANES.bot) < 1200);
    if (!adc || adc.recall || g.inShop(adc) || distToPath(adc.x, adc.y, LANES.bot) > 1500) { this.laneBehavior(); return; }
    // fica um pouco atrás do atirador
    const [fx, fy] = FOUNTAINS[u.team];
    const d = Math.hypot(fx - adc.x, fy - adc.y) || 1;
    const px = adc.x + (fx - adc.x) / d * 220 + (u.id % 3 - 1) * 120;
    const py = adc.y + (fy - adc.y) / d * 220;
    const foes = this.enemyChamps(u.st.range + 200);
    if (foes.length && !this.inEnemyTowerRange(foes[0].x, foes[0].y, 50)) {
      if (this.useAbilities(foes[0])) return;
      if (Math.random() < 0.4) { this.attack(foes[0]); return; }
    }
    if (Math.hypot(u.x - px, u.y - py) > 200) this.moveTo(px, py);
  }

  // ------------------------------------------------------------ selva
  campBusy() {
    if (!this.campId) return false;
    const camp = this.g.camps.find(c => c.id === this.campId);
    return camp && camp.alive && hyp(this.u, { x: camp.pos[0], y: camp.pos[1] }) < 700;
  }

  jungle() {
    const g = this.g, u = this.u;
    // ganks
    if (this.gank && (g.time > this.gank.until || !this.gank.t.alive || !g.canSee(u.team, this.gank.t))) this.gank = null;
    if (!this.gank && u.level >= 3 && g.time > (this.nextGankCheck || 0)) {
      this.nextGankCheck = g.time + 6;
      const prey = this.enemyChamps(3800).filter(e => e.hp / e.maxHp < 0.6 && !this.inEnemyTowerRange(e.x, e.y, 200) && this.allyChamps(1500, e).length >= 1);
      if (prey.length) this.gank = { t: prey[0], until: g.time + 14 };
    }
    if (this.gank) {
      const t = this.gank.t;
      if (hyp(t, u) < 800) { this.fight(t); return; }
      this.moveTo(t.x, t.y);
      return;
    }
    if (g.time < C.CAMP_FIRST_SPAWN - 3) {
      const first = g.camps.find(c => c.side === u.team && c.type === (u.team === 0 ? 'arcana' : 'arcana'));
      this.moveTo(first.pos[0], first.pos[1] + 250);
      return;
    }
    let camp = this.campId ? g.camps.find(c => c.id === this.campId) : null;
    if (!camp || !camp.alive) {
      const options = g.camps.filter(c => c.alive && c.side === u.team);
      options.sort((a, b) => Math.hypot(a.pos[0] - u.x, a.pos[1] - u.y) - Math.hypot(b.pos[0] - u.x, b.pos[1] - u.y));
      camp = options[0];
      this.campId = camp ? camp.id : null;
    }
    if (!camp) {
      // nada para fazer: ajuda a rota central
      this.lane = 'mid';
      this.revPath = null;
      this.laneBehavior();
      return;
    }
    this.clearCamp(camp);
  }

  clearCamp(camp) {
    const g = this.g, u = this.u;
    const dcamp = Math.hypot(camp.pos[0] - u.x, camp.pos[1] - u.y);
    if (dcamp > 650) { this.moveTo(camp.pos[0], camp.pos[1]); return; }
    const members = camp.members.map(id => g.units.get(id)).filter(m => m && m.alive);
    if (!members.length) { this.campId = null; return; }
    // ataca primeiro o monstro com aggro em mim, senão o maior
    let t = members.find(m => m.aggroTarget === u.id && m.maxHp < 1000) || members.sort((a, b) => b.maxHp - a.maxHp)[0];
    // Punir
    const idx = u.spells.indexOf('punir');
    if (idx >= 0 && u.spellCds[idx] <= 0) {
      const big = members.find(m => (MONSTERS[m.mtype].buff || MONSTERS[m.mtype].epic || m.maxHp >= 1300) && m.hp <= smiteDamage(u.level));
      if (big) { g.issue(u, { t: 'spell', idx, id: big.id }); }
    }
    if (u.mp / Math.max(1, u.maxMp) > 0.3) this.useAbilities(t, true);
    this.attack(t);
  }

  // ------------------------------------------------------------ objetivos (Draco / Colosso)
  objectiveLogic() {
    const g = this.g, u = this.u;
    if (this.objective && (g.time > this.objective.until)) this.objective = null;
    if (!this.objective && g.time > (this.nextObjCheck || 0)) {
      this.nextObjCheck = g.time + 5;
      const allies = g.champions(u.team).filter(c => c.alive);
      const enemiesAlive = g.champions(1 - u.team).filter(c => c.alive).length;
      const draco = g.camps.find(c => c.type === 'draco');
      const colosso = g.camps.find(c => c.type === 'colosso');
      const avgLvl = allies.reduce((s, c) => s + c.level, 0) / Math.max(1, allies.length);
      const want = [];
      if (draco.alive && avgLvl >= 6 && ['jg', 'bot', 'sup'].includes(this.role)) want.push(draco);
      if (colosso.alive && avgLvl >= 11 && allies.length >= enemiesAlive + (g.time > 1500 ? 0 : 1)) want.push(colosso);
      if (want.length) {
        const camp = want[want.length - 1];
        const enemiesNear = this.enemyChamps(2200, { x: camp.pos[0], y: camp.pos[1] }).length;
        if (!enemiesNear && u.hp / u.maxHp > 0.6) this.objective = { camp, until: g.time + 45 };
      }
    }
    if (!this.objective) return false;
    const camp = this.objective.camp;
    if (!camp.alive) { this.objective = null; return false; }
    // espera aliados chegarem antes de começar
    const allyNear = this.allyChamps(1600, { x: camp.pos[0], y: camp.pos[1] }).length;
    const need = camp.type === 'colosso' ? 2 : 1;
    const dcamp = Math.hypot(camp.pos[0] - u.x, camp.pos[1] - u.y);
    const members = camp.members.map(id => g.units.get(id)).filter(m => m && m.alive);
    const engaged = members.some(m => m.aggroTarget);
    if (dcamp > 900 || (!engaged && allyNear < need && this.role !== 'jg')) {
      const side = u.team === 0 ? -1 : 1;
      this.moveTo(camp.pos[0] + side * 700, camp.pos[1]);
      return true;
    }
    if (!engaged && allyNear < need) { this.moveTo(camp.pos[0] + (u.team === 0 ? -600 : 600), camp.pos[1]); return true; }
    this.clearCamp(camp);
    return true;
  }

  // ------------------------------------------------------------ loja e níveis
  owns(id) { return this.u.items.some(s => s && s.id === id); }
  ownsBoots() { return this.u.items.some(s => s && ITEMS[s.id].group === 'boots'); }
  nextBuildItem() {
    for (const id of this.u.champ.build) {
      if (this.done.has(id)) continue;
      if (this.owns(id) && ITEMS[id].tier >= 2) { this.done.add(id); continue; }
      if (id === 'botas' && this.ownsBoots()) { this.done.add(id); continue; }
      return id;
    }
    return null;
  }
  nextItemCost() {
    const id = this.nextBuildItem();
    if (!id) return 99999;
    const plan = purchasePlan(id, this.u.items);
    return plan ? plan.cost : 99999;
  }

  shop() {
    const g = this.g, u = this.u;
    if (!g.inShop(u)) return;
    if (!this.boughtStart) {
      this.boughtStart = true;
      const first = u.champ.build[0];
      if (g.buyItem(u, first)) this.done.add(first);
      while (u.gold >= 50 && (u.items.find(s => s && s.id === 'pocao')?.count || 0) < 3) if (!g.buyItem(u, 'pocao')) break;
      return;
    }
    for (let k = 0; k < 6; k++) {
      const next = this.nextBuildItem();
      if (!next) break;
      const plan = purchasePlan(next, u.items);
      const free = u.items.filter(s => !s).length + plan.consume.length;
      if (free <= 0) {
        const pot = u.items.findIndex(s => s && s.id === 'pocao');
        if (pot >= 0) { g.sellItem(u, pot); continue; }
        // vende o componente mais barato que não é da build
        break;
      }
      if (u.gold >= plan.cost) {
        if (g.buyItem(u, next)) { this.done.add(next); continue; }
        break;
      }
      // compra o componente mais caro que couber no bolso (em qualquer nível da árvore)
      const parts = missingParts(next, u.items);
      let bought = false;
      for (const comp of parts) {
        const cp = purchasePlan(comp, u.items);
        const hasSlot = u.items.some(s => !s) || cp.consume.length > 0;
        if (cp.cost <= u.gold && hasSlot && g.buyItem(u, comp)) { bought = true; break; }
      }
      if (bought) continue;
      break;
    }
  }

  levelUp() {
    const g = this.g, u = this.u;
    let guard = 0;
    while (u.points > 0 && guard++ < 6) {
      const before = u.points;
      g.levelAbility(u, 'R');
      if (u.points < before) continue;
      const order = u.champ.skillOrder;
      let leveled = false;
      // garante um ponto em cada habilidade básica nos níveis 1-3
      for (const s of order) { if (u.abil[s] === 0) { g.levelAbility(u, s); if (u.points < before) { leveled = true; break; } } }
      if (leveled) continue;
      for (const s of order) { g.levelAbility(u, s); if (u.points < before) { leveled = true; break; } }
      if (!leveled) break;
    }
  }
}
