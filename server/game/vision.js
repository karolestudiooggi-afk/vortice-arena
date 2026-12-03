// Névoa de guerra: calcula o que cada time enxerga
import { VISION } from '../../shared/constants.js';
import { SpatialHash } from './spatial.js';

const ALWAYS = new Set(['tower', 'inhib', 'nexus']);
const NO_LOS = new Set(['tower', 'inhib', 'nexus', 'fountain']);

export function computeVision(game) {
  const now = game.time;
  const nav = game.nav;
  const hashes = [new SpatialHash(1300), new SpatialHash(1300)];
  for (const u of game.units.values()) {
    if (!u.alive || u.team > 1) continue;
    if (!VISION[u.kind]) continue;
    if (u.kind === 'champion' && !u.alive) continue;
    u._brush = nav.brushAt(u.x, u.y);
    hashes[u.team].insert(u);
  }
  for (const u of game.units.values()) {
    if (!u.alive) continue;
    u._brush = nav.brushAt(u.x, u.y);
    const stealth = u.buffs && u.buffs.some(b => b.stealth);
    for (let team = 0; team < 2; team++) {
      if (u.team === team) { u.visibleTo[team] = true; continue; }
      if (ALWAYS.has(u.kind)) { u.visibleTo[team] = true; continue; }
      if (u.kind === 'ward' || u.kind === 'fountain') { u.visibleTo[team] = false; continue; }
      if (!stealth && now < u.revealedUntil[team]) { u.visibleTo[team] = true; continue; }
      let vis = false;
      hashes[team].query(u.x, u.y, 1500, (s) => {
        if (vis) return;
        const r = VISION[s.kind];
        const d = Math.hypot(s.x - u.x, s.y - u.y);
        if (d > r) return;
        if (stealth && d > 260) return;
        if (u._brush >= 0 && s._brush !== u._brush && d > 120) return;
        if (!NO_LOS.has(s.kind) && !nav.lineClear(s.x, s.y, u.x, u.y, nav.baseWalk)) return;
        vis = true;
      });
      u.visibleTo[team] = vis;
    }
  }
}
