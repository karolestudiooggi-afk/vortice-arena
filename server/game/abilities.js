// =============================================================
//  Habilidades, projéteis, zonas, feitiços e passivas
// =============================================================
import { rankVal } from '../../shared/champions.js';
import { SPELLS, smiteDamage, igniteTotal, healAmount, barrierAmount } from '../../shared/spells.js';
import { cooldownWithHaste } from './stats.js';
import { distToSegment } from '../../shared/map.js';
import { MONSTERS } from '../../shared/units.js';

const STRUCT = new Set(['tower', 'inhib', 'nexus', 'fountain', 'ward']);

function norm(dx, dy) {
  const d = Math.hypot(dx, dy);
  return d > 0.001 ? [dx / d, dy / d, d] : [1, 0, 0];
}

// Alvo inimigo válido para habilidades (exclui estruturas)
export function hittable(game, src, o, onlyChampions = false) {
  if (!o.alive || o.team === src.team || STRUCT.has(o.kind) || o.untargetable) return false;
  if (onlyChampions && o.kind !== 'champion') return false;
  return true;
}

export function castAbility(game, u, slot, msg = {}, fromCastMove = false) {
  if (!['Q', 'W', 'E', 'R'].includes(slot) || !u.alive || u.kind !== 'champion') return false;
  const ab = u.champ.abilities[slot];
  const rank = u.abil[slot];
  if (!ab || rank <= 0 || u.cds[slot] > 0.001 || u.forced) return false;
  const cost = rankVal(ab.cost, rank);
  if (u.mp < cost) return false;
  const cc = game.cc(u);
  if (!cc.canCast) return false;
  if ((ab.type === 'dash' || ab.type === 'blink' || ab.type === 'leap') && !cc.canMove) return false;

  let tx = Number(msg.x), ty = Number(msg.y);
  if (!isFinite(tx) || !isFinite(ty)) { tx = u.x + Math.cos(u.facing) * 200; ty = u.y + Math.sin(u.facing) * 200; }
  let target = msg.id ? game.units.get(msg.id) : null;

  if (ab.type === 'targeted' || ab.type === 'leap') {
    target = resolveTarget(game, u, ab, target, tx, ty);
    if (!target) return false;
    const d = Math.hypot(target.x - u.x, target.y - u.y) - target.radius - u.radius;
    if (d > ab.range) {
      if (fromCastMove) return false;
      u.cmd = { type: 'castmove', slot, targetId: target.id, range: ab.range + u.radius };
      u.path = null;
      return false;
    }
  }

  // paga custos
  u.mp -= cost;
  u.cds[slot] = cooldownWithHaste(rankVal(ab.cd, rank), u.st.haste);
  u.cdMax[slot] = u.cds[slot];
  u.windup = null;
  u.castLock = game.time + 0.12;
  if (ab.type !== 'buff' || slot !== 'W' || u.champId !== 'vesper') u.buffs = u.buffs.filter(b => !b.stealth);
  if (target) game.face(u, target.x, target.y); else game.face(u, tx, ty);
  if (u.cmd.type === 'castmove') u.cmd = { type: 'idle' };
  const ctx = { slot, ab, rank, champId: u.champId };
  const style = `${u.champId}_${slot}`;
  game.emit({ e: 'cast', id: u.id, s: slot, x: Math.round(tx), y: Math.round(ty), tid: target ? target.id : 0 }, game.visFor(u));

  if (ab.selfEffects) applyEffects(game, u, u, ab.selfEffects, rank, { ...ctx, ally: true });

  switch (ab.type) {
    case 'skillshot': {
      const [dx, dy] = norm(tx - u.x, ty - u.y);
      const p = {
        id: game.newId(), kind: 'skill', owner: u.id, ownerRef: u, team: u.team, x: u.x, y: u.y, dx, dy,
        speed: ab.speed, range: ab.range, traveled: 0, width: ab.width, pierce: !!ab.pierce,
        onlyChampions: !!ab.onlyChampions, hits: new Set(), effects: ab.effects, rank, ctx,
      };
      game.projectiles.push(p);
      game.emit({ e: 'proj', id: p.id, x: Math.round(u.x), y: Math.round(u.y), dx: +dx.toFixed(3), dy: +dy.toFixed(3), sp: ab.speed, r: ab.range, w: ab.width, st: style, tm: u.team }, -1);
      break;
    }
    case 'line': {
      const [dx, dy] = norm(tx - u.x, ty - u.y);
      const x0 = u.x, y0 = u.y, x1 = u.x + dx * ab.range, y1 = u.y + dy * ab.range;
      game.emit({ e: 'line', x0: Math.round(x0), y0: Math.round(y0), x1: Math.round(x1), y1: Math.round(y1), w: ab.width, d: ab.delay || 0, st: style, tm: u.team }, -1);
      game.after(ab.delay || 0, () => {
        const hits = game.query((x0 + x1) / 2, (y0 + y1) / 2, ab.range / 2 + ab.width, o => hittable(game, u, o));
        for (const o of hits) {
          if (distToSegment(o.x, o.y, x0, y0, x1, y1) <= ab.width / 2 + o.radius) hitTarget(game, u, o, ab.effects, rank, { ...ctx, center: [u.x, u.y] });
        }
      });
      break;
    }
    case 'cone': {
      const ang = Math.atan2(ty - u.y, tx - u.x);
      const half = (ab.angle * Math.PI / 180) / 2;
      game.emit({ e: 'cone', x: Math.round(u.x), y: Math.round(u.y), a: +ang.toFixed(3), r: ab.range, ang: ab.angle, st: style, tm: u.team }, -1);
      const hits = game.query(u.x, u.y, ab.range, o => hittable(game, u, o));
      for (const o of hits) {
        let da = Math.atan2(o.y - u.y, o.x - u.x) - ang;
        while (da > Math.PI) da -= 2 * Math.PI;
        while (da < -Math.PI) da += 2 * Math.PI;
        if (Math.abs(da) <= half + 0.1) hitTarget(game, u, o, ab.effects, rank, { ...ctx, center: [u.x, u.y] });
      }
      break;
    }
    case 'ground': {
      let [dx, dy, d] = norm(tx - u.x, ty - u.y);
      d = Math.min(d, ab.range);
      const px = u.x + dx * d, py = u.y + dy * d;
      game.emit({ e: 'area', x: Math.round(px), y: Math.round(py), r: ab.radius, d: ab.delay || 0, dur: ab.zone ? ab.zone.duration : 0, st: style, tm: u.team }, -1);
      game.after(ab.delay || 0, () => {
        areaHit(game, u, px, py, ab.radius, ab, rank, ctx);
        if (ab.zone) game.zones.push({ x: px, y: py, radius: ab.radius, owner: u, team: u.team, until: game.time + ab.zone.duration, tick: ab.zone.tick, next: game.time, effects: ab.zone.effects, rank, ctx });
      });
      break;
    }
    case 'self': {
      game.emit({ e: 'area', x: Math.round(u.x), y: Math.round(u.y), r: ab.radius, d: ab.delay || 0, follow: u.id, st: style, tm: u.team }, -1);
      game.after(ab.delay || 0, () => { if (u.alive) areaHit(game, u, u.x, u.y, ab.radius, ab, rank, ctx); });
      break;
    }
    case 'targeted': {
      game.emit({ e: 'tgt', id: u.id, tid: target.id, st: style, tm: u.team }, -1);
      if (target.team === u.team) applyEffects(game, u, target, ab.effects, rank, { ...ctx, ally: true });
      else hitTarget(game, u, target, ab.effects, rank, { ...ctx, center: [u.x, u.y] });
      break;
    }
    case 'dash': {
      let [dx, dy, d] = norm(tx - u.x, ty - u.y);
      d = Math.min(ab.range, Math.max(ab.range * 0.45, d));
      const ex = u.x + dx * d, ey = u.y + dy * d;
      game.emit({ e: 'dash', id: u.id, x: Math.round(ex), y: Math.round(ey), st: style }, game.visFor(u));
      let hitOne = false;
      const endHit = (unit) => {
        if (ab.endRadius && ab.effects) areaHit(game, u, unit.x, unit.y, ab.endRadius, { effects: ab.effects }, rank, ctx);
      };
      game.applyForced(u, ex, ey, ab.speed, {
        onStep: ab.stopAtEnemy ? (unit) => {
          const hits = game.query(unit.x, unit.y, unit.radius + 40, o => hittable(game, unit, o));
          if (hits.length) {
            hitOne = true;
            const first = hits.sort((a, b) => (a.kind === 'champion' ? 0 : 1) - (b.kind === 'champion' ? 0 : 1))[0];
            if (ab.endRadius) {
              game.emit({ e: 'area', x: Math.round(unit.x), y: Math.round(unit.y), r: ab.endRadius, d: 0, st: style, tm: u.team }, -1);
              areaHit(game, u, unit.x, unit.y, ab.endRadius, { effects: ab.effects }, rank, ctx);
            } else hitTarget(game, u, first, ab.effects, rank, { ...ctx, center: [unit.x, unit.y] });
            return true;
          }
          return false;
        } : null,
        onEnd: (unit) => {
          if (!ab.stopAtEnemy && ab.endRadius) {
            game.emit({ e: 'area', x: Math.round(unit.x), y: Math.round(unit.y), r: ab.endRadius, d: 0, st: style, tm: u.team }, -1);
            endHit(unit);
          }
          void hitOne;
        },
      });
      break;
    }
    case 'blink': {
      let [dx, dy, d] = norm(tx - u.x, ty - u.y);
      d = Math.min(d, ab.range);
      let ex = u.x + dx * d, ey = u.y + dy * d;
      if (!game.nav.walkable(ex, ey)) [ex, ey] = game.nav.nearestWalkable(ex, ey);
      game.emit({ e: 'blink', id: u.id, x0: Math.round(u.x), y0: Math.round(u.y), x: Math.round(ex), y: Math.round(ey), st: style }, -1);
      u.x = ex; u.y = ey; u.path = null;
      break;
    }
    case 'leap': {
      game.emit({ e: 'leap', id: u.id, tid: target.id, st: style }, -1);
      if (slot === 'R') u.passiveState.lastR = game.time;
      game.applyForced(u, target.x, target.y, 2400, {
        followId: target.id, ignoreWalls: true,
        onEnd: () => {
          if (!target.alive) return;
          if (target.team !== u.team && ab.effects) hitTarget(game, u, target, ab.effects, rank, { ...ctx, center: [u.x, u.y] });
          if (u.cmd.type === 'idle' && target.team !== u.team) u.cmd = { type: 'attack', targetId: target.id };
        },
      });
      break;
    }
    case 'buff':
      game.emit({ e: 'buffcast', id: u.id, st: style }, game.visFor(u));
      break;
    case 'global': {
      game.emit({ e: 'global', id: u.id, st: style, tm: u.team }, -1);
      const allies = game.champions(u.team).filter(c => c.alive);
      const hitSet = new Set();
      for (const a of allies) {
        if (ab.allyEffects) applyEffects(game, u, a, ab.allyEffects, rank, { ...ctx, ally: true });
        game.emit({ e: 'area', x: Math.round(a.x), y: Math.round(a.y), r: ab.aroundAllyRadius || 300, d: 0, follow: a.id, st: style, tm: u.team }, -1);
        if (ab.effects) {
          for (const o of game.query(a.x, a.y, ab.aroundAllyRadius || 300, o => hittable(game, u, o))) {
            if (hitSet.has(o.id)) continue;
            hitSet.add(o.id);
            hitTarget(game, u, o, ab.effects, rank, { ...ctx, center: [a.x, a.y] });
          }
        }
      }
      break;
    }
  }
  onAbilityCastPassives(game, u, slot);
  return true;
}

function resolveTarget(game, u, ab, target, tx, ty) {
  const ok = (o) => {
    if (!o || !o.alive || !game.targetable(o)) return false;
    if (STRUCT.has(o.kind)) return false;
    if (!game.canSee(u.team, o)) return false;
    if (ab.target === 'enemy' && o.team === u.team) return false;
    if (ab.target === 'ally' && (o.team !== u.team || o.kind !== 'champion')) return false;
    if (ab.target === 'any' && o === u) return false;
    if (ab.champOnly && o.kind !== 'champion') return false;
    return true;
  };
  if (ok(target)) return target;
  // procura a unidade válida mais próxima do cursor
  let best = null, bestD = 260;
  game.spatial.query(tx, ty, 500, (o) => {
    if (!ok(o)) return;
    const d = Math.hypot(o.x - tx, o.y - ty) - o.radius;
    if (d < bestD) { bestD = d; best = o; }
  });
  if (best) return best;
  if (ab.target === 'ally' && ab.allowSelf) return u;
  return null;
}

function areaHit(game, src, x, y, radius, ab, rank, ctx) {
  if (ab.effects) {
    for (const o of game.query(x, y, radius, o => hittable(game, src, o))) hitTarget(game, src, o, ab.effects, rank, { ...ctx, center: [x, y] });
  }
  if (ab.allyEffects) {
    for (const o of game.query(x, y, radius, o => o.alive && o.team === src.team && o.kind === 'champion')) applyEffects(game, src, o, ab.allyEffects, rank, { ...ctx, ally: true });
  }
}

function hitTarget(game, src, target, effects, rank, ctx) {
  if (!target.alive) return;
  applyEffects(game, src, target, effects, rank, ctx);
  onAbilityHitPassives(game, src, target, ctx);
}

export function applyEffects(game, src, target, effects, rank, ctx = {}) {
  if (!effects) return;
  for (const ef of effects) {
    if (!target.alive) return;
    switch (ef.t) {
      case 'dmg': {
        let amt = rankVal(ef.base, rank)
          + (ef.ad || 0) * src.st.ad
          + (ef.bonusAd || 0) * (src.st.bonusAd || 0)
          + (ef.ap || 0) * (src.st.ap || 0)
          + (ef.maxHp || 0) * target.maxHp
          + (ef.missingHp || 0) * (target.maxHp - target.hp)
          + (ef.selfHp || 0) * src.maxHp;
        if (ctx.falloff) amt *= ctx.falloff;
        game.dealDamage(src, target, amt, ef.type, { isAbility: true });
        break;
      }
      case 'slow':
        game.addBuff(target, { id: 'slow', key: `slow_${src.id}_${ctx.slot || ''}`, slow: rankVal(ef.pct, rank), dur: rankVal(ef.dur, rank) });
        break;
      case 'stun': game.addBuff(target, { id: 'stun', key: 'stun', stun: true, dur: rankVal(ef.dur, rank) }); break;
      case 'root': game.addBuff(target, { id: 'root', key: 'root', root: true, dur: rankVal(ef.dur, rank) }); break;
      case 'silence': game.addBuff(target, { id: 'silence', key: 'silence', silence: true, dur: rankVal(ef.dur, rank) }); break;
      case 'knockup': {
        const b = game.addBuff(target, { id: 'air', key: 'air', airborne: true, dur: rankVal(ef.dur, rank) });
        if (b) target.path = null;
        break;
      }
      case 'knockback': {
        const [cx, cy] = ctx.center || [src.x, src.y];
        const [dx, dy] = norm(target.x - cx, target.y - cy);
        const dist = rankVal(ef.dist, rank);
        game.applyForced(target, target.x + dx * dist, target.y + dy * dist, 1600, { noFace: true });
        game.addBuff(target, { id: 'stun', key: 'stun', stun: true, dur: 0.3 });
        break;
      }
      case 'pull': {
        const [dx, dy] = norm(target.x - src.x, target.y - src.y);
        const stop = src.radius + target.radius + 40;
        game.applyForced(target, src.x + dx * stop, src.y + dy * stop, 1800, { noFace: true });
        break;
      }
      case 'heal': {
        const amt = rankVal(ef.base, rank) + (ef.ap || 0) * (src.st.ap || 0) + (ef.selfHp || 0) * src.maxHp;
        game.heal(target, amt, src);
        onSupportPassive(game, src, target);
        break;
      }
      case 'shield': {
        const amt = rankVal(ef.base, rank) + (ef.ap || 0) * (src.st.ap || 0) + (ef.selfHp || 0) * src.maxHp;
        game.addShield(target, amt, rankVal(ef.dur, rank));
        if (target !== src || ctx.ally) onSupportPassive(game, src, target);
        break;
      }
      case 'buff': {
        const b = { id: ef.id, key: ef.id === 'empower' ? 'empower' : `${ef.id}`, dur: rankVal(ef.dur, rank), srcId: src.id };
        if (ef.as) b.as = rankVal(ef.as, rank);
        if (ef.msPct) b.msPct = rankVal(ef.msPct, rank);
        if (ef.armor) b.armor = rankVal(ef.armor, rank);
        if (ef.mr) b.mr = rankVal(ef.mr, rank);
        if (ef.ad) b.ad = rankVal(ef.ad, rank);
        if (ef.ap) b.ap = rankVal(ef.ap, rank);
        if (ef.stealth) b.stealth = true;
        if (ef.empower) {
          const e = ef.empower;
          b.empower = { type: e.type, base: rankVal(e.base, rank), ad: e.ad || 0, bonusAd: e.bonusAd || 0, ap: e.ap || 0, slow: e.slow || 0 };
        }
        game.addBuff(target, b);
        break;
      }
      case 'mark': {
        if (ef.id === 'vesper_r') {
          src.passiveState.vesperMark = true;
          const base = rankVal(ef.base, rank);
          game.addBuff(target, {
            id: 'vesper_r', key: `vesper_r_${src.id}`, srcId: src.id, dur: ef.dur, stored: 0,
            onExpire: (b) => {
              if (!target.alive || !src) return;
              const dmg = base + (ef.bonusAd || 0) * (src.st.bonusAd || 0) + (b.stored || 0) * ef.stored;
              game.emit({ e: 'area', x: Math.round(target.x), y: Math.round(target.y), r: 220, d: 0, st: 'vesper_R2', tm: src.team }, -1);
              game.dealDamage(src, target, dmg, 'phys', { isAbility: true });
            },
          });
        }
        break;
      }
    }
  }
}

// ---------------------------------------------------------------- projéteis
export function updateProjectiles(game, dt) {
  const keep = [];
  for (const p of game.projectiles) {
    let alive = true;
    if (p.kind === 'atk') {
      const t = game.units.get(p.targetId);
      if (!t || !t.alive) { alive = false; }
      else {
        const dx = t.x - p.x, dy = t.y - p.y;
        const d = Math.hypot(dx, dy);
        const step = p.speed * dt;
        if (d <= step + t.radius * 0.5) {
          const src = game.units.get(p.owner);
          if (src) game.attackHit(src, t);
          alive = false;
        } else { p.x += dx / d * step; p.y += dy / d * step; }
      }
    } else {
      const step = p.speed * dt;
      const x0 = p.x, y0 = p.y;
      const len = Math.min(step, p.range - p.traveled);
      p.x += p.dx * len; p.y += p.dy * len;
      p.traveled += len;
      const src = p.ownerRef;
      const cands = game.query((x0 + p.x) / 2, (y0 + p.y) / 2, len / 2 + p.width / 2 + 10, o => hittable(game, src, o, p.onlyChampions) && !p.hits.has(o.id));
      cands.sort((a, b) => Math.hypot(a.x - x0, a.y - y0) - Math.hypot(b.x - x0, b.y - y0));
      for (const o of cands) {
        if (distToSegment(o.x, o.y, x0, y0, p.x, p.y) <= p.width / 2 + o.radius) {
          const falloff = p.pierce ? Math.max(0.6, 1 - 0.1 * p.hits.size) : 1;
          p.hits.add(o.id);
          hitTarget(game, src, o, p.effects, p.rank, { ...p.ctx, center: [p.x, p.y], falloff });
          if (!p.pierce) { alive = false; break; }
        }
      }
      if (p.traveled >= p.range - 0.5) alive = false;
    }
    if (alive) keep.push(p);
    else game.emit({ e: 'projEnd', id: p.id, x: Math.round(p.x), y: Math.round(p.y) }, -1);
  }
  game.projectiles = keep;
}

export function updateZones(game) {
  if (!game.zones.length) return;
  const keep = [];
  for (const z of game.zones) {
    if (game.time >= z.next && game.time <= z.until + 0.01) {
      z.next += z.tick;
      for (const o of game.query(z.x, z.y, z.radius, o => hittable(game, z.owner, o))) {
        applyEffects(game, z.owner, o, z.effects, z.rank, { ...z.ctx, center: [z.x, z.y] });
      }
    }
    if (game.time <= z.until) keep.push(z);
  }
  game.zones = keep;
}

// ---------------------------------------------------------------- passivas
export function onAttackHitPassives(game, src, t, info) {
  const out = { physBonus: 0, magicBonus: 0, trueBonus: 0, mult: 1, crit: false };
  const lvl = src.level;
  // ataque fortalecido genérico
  const emp = src.buffs.find(b => b.empower);
  if (emp) {
    const e = emp.empower;
    const amt = e.base + e.ad * src.st.ad + e.bonusAd * (src.st.bonusAd || 0) + e.ap * (src.st.ap || 0);
    if (e.type === 'magic') out.magicBonus += amt; else out.physBonus += amt;
    if (e.slow) game.addBuff(t, { id: 'slow', key: `slow_emp_${src.id}`, slow: e.slow, dur: 1 });
    src.buffs = src.buffs.filter(b => b !== emp);
  }
  switch (src.champId) {
    case 'nara': {
      src.passiveState.count = (src.passiveState.count || 0) + 1;
      if (src.passiveState.count % 4 === 0) { out.mult = 1.6; out.crit = true; }
      break;
    }
    case 'boreal':
      game.addBuff(t, { id: 'slow', key: `slow_boreal_${src.id}`, slow: 0.2, dur: 1 });
      break;
    case 'vesper': {
      const blade = src.buffs.find(b => b.id === 'vesper_blade');
      if (blade) { out.physBonus += 20 + 4 * lvl + 0.35 * (src.st.bonusAd || 0); src.buffs = src.buffs.filter(b => b !== blade); }
      break;
    }
    case 'kairo':
      if (src.passiveState.charges > 0) { src.passiveState.charges--; out.magicBonus += 10 + 3 * lvl + 0.25 * src.st.ap; }
      break;
    case 'lumen': {
      const mark = t.buffs.find(b => b.id === 'lumen_mark' && b.srcId === src.id);
      if (mark) { out.magicBonus += 20 + 8 * lvl + 0.2 * src.st.ap; t.buffs = t.buffs.filter(b => b !== mark); }
      break;
    }
  }
  // Fúria Rubra (buff da selva)
  if (src.buffs.some(b => b.id === 'rubro') && t.alive) {
    game.addBuff(t, { id: 'rubro_burn', key: `rubro_burn_${src.id}`, dur: 3, slow: 0.1, dot: { dps: 6 + 2 * lvl, type: 'true', srcId: src.id } });
  }
  return out;
}

export function onAbilityCastPassives(game, u) {
  if (u.champId === 'vesper') game.addBuff(u, { id: 'vesper_blade', dur: 4 });
  if (u.champId === 'kairo') u.passiveState.charges = 2;
}

function onAbilityHitPassives(game, src, target, ctx) {
  if (!src || src.kind !== 'champion' || target.team === src.team) return;
  switch (src.champId) {
    case 'brasa':
      game.addBuff(target, { id: 'brasa_burn', key: `brasa_burn_${src.id}`, dur: 3, dot: { dps: 5 + 2 * src.level + 0.06 * src.st.ap, type: 'magic', srcId: src.id } });
      break;
    case 'ventania':
      if (target.kind === 'champion') game.addBuff(src, { id: 'vent_p', dur: 2, msPct: 0.2 });
      break;
    case 'lumen':
      game.addBuff(target, { id: 'lumen_mark', key: `lumen_mark_${src.id}`, srcId: src.id, dur: 4 });
      break;
  }
  void ctx;
}

function onSupportPassive(game, src, target) {
  if (src && src.champId === 'iara' && target.kind === 'champion') game.addBuff(target, { id: 'iara_p', dur: 2, msPct: 0.2 });
}

export function onDamagedPassives(game, t) {
  if (t.champId === 'torvak' && t.alive && t.hp < t.maxHp * 0.3) {
    const ps = t.passiveState;
    if (!ps.shieldCd || game.time >= ps.shieldCd) {
      ps.shieldCd = game.time + 60;
      game.addShield(t, t.maxHp * 0.12, 4);
      game.emit({ e: 'buffcast', id: t.id, st: 'torvak_P' }, game.visFor(t));
    }
  }
}

// ---------------------------------------------------------------- feitiços
export function castSpell(game, u, idx, msg = {}) {
  if (!u.alive || idx < 0 || idx > 1) return false;
  const id = u.spells[idx];
  const def = SPELLS[id];
  if (!def || u.spellCds[idx] > 0) return false;
  const cc = game.cc(u);
  if (id !== 'purificar' && !cc.canAct) return false;
  if (id === 'purificar' && cc.air) return false;
  let tx = Number(msg.x), ty = Number(msg.y);
  if (!isFinite(tx) || !isFinite(ty)) { tx = u.x + Math.cos(u.facing) * 300; ty = u.y + Math.sin(u.facing) * 300; }
  let ok = true;
  switch (id) {
    case 'lampejo': {
      if (u.forced) return false;
      let [dx, dy, d] = norm(tx - u.x, ty - u.y);
      d = Math.min(d, def.range);
      let ex = u.x + dx * d, ey = u.y + dy * d;
      if (!game.nav.walkable(ex, ey)) [ex, ey] = game.nav.nearestWalkable(ex, ey);
      game.emit({ e: 'blink', id: u.id, x0: Math.round(u.x), y0: Math.round(u.y), x: Math.round(ex), y: Math.round(ey), st: 'lampejo' }, -1);
      u.x = ex; u.y = ey; u.path = null; u.windup = null;
      if (u.cmd.type === 'move') u.cmd = { type: 'idle' };
      if (u.recall) game.cancelRecall(u);
      break;
    }
    case 'curar': {
      const amt = healAmount(u.level);
      game.heal(u, amt, u);
      game.addBuff(u, { id: 'curar_ms', dur: 1, msPct: 0.3 });
      const allies = game.championsNear(u.x, u.y, 850, u.team).filter(a => a !== u).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
      if (allies[0]) { game.heal(allies[0], amt, u); game.addBuff(allies[0], { id: 'curar_ms', dur: 1, msPct: 0.3 }); }
      game.emit({ e: 'spellfx', id: u.id, st: 'curar' }, game.visFor(u));
      break;
    }
    case 'impeto':
      game.addBuff(u, { id: 'impeto', dur: 8, msPct: 0.35 });
      game.emit({ e: 'spellfx', id: u.id, st: 'impeto' }, game.visFor(u));
      break;
    case 'barreira':
      game.addShield(u, barrierAmount(u.level), 2.5);
      game.emit({ e: 'spellfx', id: u.id, st: 'barreira' }, game.visFor(u));
      break;
    case 'purificar':
      u.buffs = u.buffs.filter(b => !(b.stun || b.root || b.slow || b.silence));
      game.emit({ e: 'spellfx', id: u.id, st: 'purificar' }, game.visFor(u));
      break;
    case 'incendiar': {
      const t = pickSpellTarget(game, u, msg, def.range, o => o.kind === 'champion' && o.team !== u.team);
      if (!t) { ok = false; break; }
      game.addBuff(t, { id: 'incendiar', key: `ign_${u.id}`, dur: 5, dot: { dps: igniteTotal(u.level) / 5, type: 'true', srcId: u.id } });
      game.emit({ e: 'tgt', id: u.id, tid: t.id, st: 'incendiar', tm: u.team }, -1);
      break;
    }
    case 'punir': {
      const t = pickSpellTarget(game, u, msg, def.range, o => (o.kind === 'monster' || (o.kind === 'minion' && o.team !== u.team)));
      if (!t) { ok = false; break; }
      game.emit({ e: 'tgt', id: u.id, tid: t.id, st: 'punir', tm: u.team }, -1);
      game.dealDamage(u, t, smiteDamage(u.level), 'true', {});
      if (t.kind === 'monster' && !MONSTERS[t.mtype].epic) game.heal(u, 60 + 5 * u.level, u);
      break;
    }
    default: ok = false;
  }
  if (ok) {
    u.spellCds[idx] = def.cd;
    u.spellCdMax[idx] = def.cd;
  }
  return ok;
}

function pickSpellTarget(game, u, msg, range, filter) {
  const valid = (o) => o && o.alive && game.canSee(u.team, o) && filter(o) && Math.hypot(o.x - u.x, o.y - u.y) - o.radius <= range + u.radius;
  const t = msg.id ? game.units.get(msg.id) : null;
  if (valid(t)) return t;
  let best = null, bestD = Infinity;
  const tx = Number(msg.x), ty = Number(msg.y);
  const hasCursor = isFinite(tx) && isFinite(ty);
  game.spatial.query(u.x, u.y, range + 300, (o) => {
    if (!valid(o)) return;
    const d = hasCursor ? Math.hypot(o.x - tx, o.y - ty) : Math.hypot(o.x - u.x, o.y - u.y);
    // prioriza monstros épicos / grandes para o Punir
    const bonus = o.kind === 'monster' ? (MONSTERS[o.mtype].epic ? -2000 : -o.maxHp / 10) : 0;
    if (d + bonus < bestD) { bestD = d + bonus; best = o; }
  });
  return best;
}
