// IA de tropas, torres e monstros
import { CAMP_LEASH, MONSTERS } from '../../shared/units.js';
import { distToPath } from '../../shared/map.js';

// ---------------------------------------------------------------- tropas
export function updateMinion(game, m, dt) {
  const cc = game.cc(m);
  if (m.forced) { game.updateForced(m, dt); return; }
  m.st.ms = m.st.baseMs * (1 - slowOf(m));
  if (!cc.canAct) return;

  let t = m.targetId ? game.units.get(m.targetId) : null;
  if (t && (!t.alive || !game.canSee(m.team, t) || game.isProtected(t) && isStruct(t) || Math.hypot(t.x - m.x, t.y - m.y) > m.aggroRange + 450)) t = null;

  // chamado de ajuda (inimigo atacando campeão aliado)
  if (m.helpTarget && game.time < m.helpTarget.until) {
    const h = game.units.get(m.helpTarget.id);
    if (h && h.alive && game.canSee(m.team, h) && Math.hypot(h.x - m.x, h.y - m.y) <= m.aggroRange && (!t || t.kind !== 'champion')) t = h;
  }

  if (!t || game.time >= (m.retargetAt || 0)) {
    if (!t || t.kind !== 'champion' || !m.helpTarget || game.time >= m.helpTarget.until) {
      const nt = acquireMinionTarget(game, m);
      if (nt && (!t || nt !== t && priority(nt) < priority(t))) t = nt;
      else if (!t) t = nt;
    }
    m.retargetAt = game.time + 0.5;
  }
  m.targetId = t ? t.id : null;

  if (t) {
    if (game.inAttackRange(m, t)) {
      game.tryAttack(m, t);
      m.stuck = 0;
      return;
    }
    if (m.windup !== null) return;
    // longe demais da rota? desiste
    if (distToPath(m.x, m.y, m.lanePath) > 1000) { m.targetId = null; t = null; }
    else { steer(game, m, t.x, t.y, dt); return; }
  }
  if (m.windup !== null) return;
  // segue a rota
  const path = m.lanePath;
  if (m.wp < path.length) {
    let [wx, wy] = path[m.wp];
    if (Math.hypot(wx - m.x, wy - m.y) < 140) { m.wp++; if (m.wp < path.length) [wx, wy] = path[m.wp]; }
    steer(game, m, wx, wy, dt);
  }
}

function slowOf(u) {
  let s = 0;
  for (const b of u.buffs) if (b.slow && b.slow > s) s = b.slow;
  return Math.min(0.9, s);
}

function isStruct(u) { return u.kind === 'tower' || u.kind === 'inhib' || u.kind === 'nexus'; }

function priority(u) {
  if (u.kind === 'minion') return 1;
  if (u.kind === 'champion') return 2;
  if (u.kind === 'monster') return 3;
  return 4; // estruturas
}

function acquireMinionTarget(game, m) {
  let best = null, bestScore = Infinity;
  game.spatial.query(m.x, m.y, m.aggroRange + 300, (o) => {
    if (!o.alive || o.team === m.team || o.team === 2 || !game.targetable(o)) return;
    if (!game.canSee(m.team, o)) return;
    if (isStruct(o) && game.isProtected(o)) return;
    const d = Math.hypot(o.x - m.x, o.y - m.y) - o.radius;
    if (d > m.aggroRange) return;
    const score = priority(o) * 10000 + d;
    if (score < bestScore) { bestScore = score; best = o; }
  });
  return best;
}

function steer(game, m, tx, ty, dt) {
  const dx = tx - m.x, dy = ty - m.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return;
  // se estiver preso, usa A*
  if (m.path && m.path.length) {
    if (!game.followPath(m, dt)) m.path = null;
    return;
  }
  const step = Math.min(d, m.st.ms * dt);
  const ox = m.x, oy = m.y;
  game.moveTo(m, m.x + dx / d * step, m.y + dy / d * step);
  m.facing = Math.atan2(dy, dx);
  const moved = Math.hypot(m.x - ox, m.y - oy);
  if (moved < step * 0.3) {
    m.stuck = (m.stuck || 0) + dt;
    if (m.stuck > 0.6) { game.setPath(m, tx, ty); m.stuck = 0; }
  } else m.stuck = 0;
}

// ---------------------------------------------------------------- torres e fonte
export function updateTower(game, tw) {
  if (!tw.alive) return;
  const range = tw.st.range;
  let t = tw.targetId ? game.units.get(tw.targetId) : null;
  const valid = (o) => o && o.alive && o.team !== tw.team && o.team !== 2 && game.targetable(o) && game.canSee(tw.team, o)
    && Math.hypot(o.x - tw.x, o.y - tw.y) <= range + o.radius && !(o.kind === 'tower' || o.kind === 'inhib' || o.kind === 'nexus');
  if (!valid(t)) t = null;
  if (tw.kind === 'fountain' && t && t.kind !== 'champion') t = null;
  if (tw.helpTarget && game.time < tw.helpTarget.until) {
    const h = game.units.get(tw.helpTarget.id);
    if (valid(h) && t !== h) { t = h; tw.windup = null; }
  }
  if (!t) {
    let best = null, bestScore = Infinity;
    game.spatial.query(tw.x, tw.y, range + 300, (o) => {
      if (!valid(o)) return;
      if (tw.kind === 'fountain' && o.kind !== 'champion') return;
      const d = Math.hypot(o.x - tw.x, o.y - tw.y);
      const score = (o.kind === 'minion' ? 0 : 10000) + d;
      if (score < bestScore) { bestScore = score; best = o; }
    });
    t = best;
  }
  tw.targetId = t ? t.id : null;
  if (t) game.tryAttack(tw, t);
}

// ---------------------------------------------------------------- monstros
export function updateMonster(game, m, dt) {
  if (m.forced) { game.updateForced(m, dt); return; }
  const cc = game.cc(m);
  const def = MONSTERS[m.mtype];
  const [hx, hy] = m.home;
  const distHome = Math.hypot(m.x - hx, m.y - hy);
  if (m.resetting) {
    m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.15 * dt);
    const step = 650 * dt;
    if (distHome <= step) { m.x = hx; m.y = hy; m.resetting = false; m.hp = m.maxHp; m.aggroTarget = null; }
    else { m.x += (hx - m.x) / distHome * step; m.y += (hy - m.y) / distHome * step; m.facing = Math.atan2(hy - m.y, hx - m.x); }
    return;
  }
  if (!cc.canAct) return;
  const leash = def.epic ? CAMP_LEASH + 500 : CAMP_LEASH;
  let t = m.aggroTarget ? game.units.get(m.aggroTarget) : null;
  if (t && (!t.alive || Math.hypot(t.x - hx, t.y - hy) > leash + 350 || distHome > leash)) {
    // tenta outro atacante próximo antes de resetar
    const alt = game.query(hx, hy, leash * 0.8, o => o.alive && o.kind === 'champion' && game.time - (m.lastDamagedAt || 0) < 3 && o !== t)[0];
    if (alt && distHome <= leash) { m.aggroTarget = alt.id; t = alt; }
    else { m.aggroTarget = null; t = null; m.resetting = true; m.windup = null; return; }
  }
  if (!t) {
    // ociosos regeneram
    if (m.hp < m.maxHp && game.time - (m.lastDamagedAt || 0) > 4) m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.1 * dt);
    if (distHome > 20) { m.resetting = true; }
    return;
  }
  if (game.time - (m.lastDamagedAt || 0) > 6 && !game.inAttackRange(m, t)) { m.resetting = true; m.aggroTarget = null; return; }
  if (game.inAttackRange(m, t)) game.tryAttack(m, t);
  else if (m.windup === null) {
    const dx = t.x - m.x, dy = t.y - m.y, d = Math.hypot(dx, dy);
    const step = Math.min(d, m.st.ms * dt);
    game.moveTo(m, m.x + dx / d * step, m.y + dy / d * step);
    m.facing = Math.atan2(dy, dx);
  }
}
