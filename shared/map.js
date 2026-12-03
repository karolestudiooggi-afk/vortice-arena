// =============================================================
//  Vale do Vórtice — o mapa do jogo
//  Bases a OESTE (Aurora) e LESTE (Crepúsculo). Três rotas:
//  Rota Norte (topo, em arco), Rota Central (reta) e Rota Sul (base, em arco).
//  Um rio corta o mapa de norte a sul; no rio ficam os dois covis épicos:
//  Covil do Colosso (norte) e Covil do Draco (sul).
//  O mapa é simétrico (espelho leste/oeste e norte/sul).
// =============================================================
import { MAP_SIZE, CELL, GRID } from './constants.js';

const H = MAP_SIZE;
const MID = H / 2;

export const mirrorX = ([x, y]) => [H - x, y];
export const mirrorY = ([x, y]) => [x, H - y];

// ---------- Bases ----------
export const FOUNTAINS = [[600, MID], [H - 600, MID]];
export const NEXUS_POS = [[1750, MID], [H - 1750, MID]];
export const BASE_CENTERS = [[1700, MID], [H - 1700, MID]];
export const BASE_RADIUS = 1850;
export const NEXUS_TOWERS = [
  [[2250, MID - 380], [2250, MID + 380]],
  [[H - 2250, MID - 380], [H - 2250, MID + 380]],
];

// ---------- Rotas (do Núcleo da Aurora até o Núcleo do Crepúsculo) ----------
const TOP_HALF = [[1750, MID], [2250, 5650], [2850, 3700], [4200, 2300], [5600, 1750], [MID, 1600]];
function fullLane(half) {
  const back = half.slice(0, -1).reverse().map(mirrorX);
  return half.concat(back);
}
export const LANES = {
  top: fullLane(TOP_HALF),
  mid: [[1750, MID], [4000, MID], [MID, MID], [H - 4000, MID], [H - 1750, MID]],
  bot: fullLane(TOP_HALF.map(mirrorY)),
};
export const LANE_NAMES = { top: 'Rota Norte', mid: 'Rota Central', bot: 'Rota Sul' };
export const LANE_HALF_WIDTH = 380;

export function pathLength(path) {
  let L = 0;
  for (let i = 1; i < path.length; i++) L += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  return L;
}
export function pointAtDistance(path, d) {
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i];
    const seg = Math.hypot(bx - ax, by - ay);
    if (d <= seg) {
      const t = d / seg;
      return [ax + (bx - ax) * t, ay + (by - ay) * t];
    }
    d -= seg;
  }
  return [...path[path.length - 1]];
}
// Distância de um ponto a um segmento
export function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
export function distToPath(px, py, path) {
  let best = Infinity;
  for (let i = 1; i < path.length; i++) {
    const d = distToSegment(px, py, path[i - 1][0], path[i - 1][1], path[i][0], path[i][1]);
    if (d < best) best = d;
  }
  return best;
}
// Progresso (distância ao longo da rota) do ponto projetado mais próximo
export function laneProgress(px, py, path) {
  let best = Infinity, bestProg = 0, acc = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i];
    const dx = bx - ax, dy = by - ay;
    const seg = Math.hypot(dx, dy);
    let t = ((px - ax) * dx + (py - ay) * dy) / (seg * seg);
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
    if (d < best) { best = d; bestProg = acc + seg * t; }
    acc += seg;
  }
  return bestProg;
}

// ---------- Estruturas por rota ----------
// distância ao longo da rota, a partir do Núcleo da Aurora
const STRUCT_DIST = {
  mid: { inhib: 1250, t3: 1800, t2: 2900, t1: 4000 },
  top: { inhib: 1250, t3: 1900, t2: 4300, t1: 6500 },
  bot: { inhib: 1250, t3: 1900, t2: 4300, t1: 6500 },
};

function buildStructures() {
  const list = [];
  for (const lane of ['top', 'mid', 'bot']) {
    const path = LANES[lane];
    const L = pathLength(path);
    const d = STRUCT_DIST[lane];
    for (const team of [0, 1]) {
      const at = (dist) => pointAtDistance(path, team === 0 ? dist : L - dist);
      list.push({ kind: 'tower', tier: 1, lane, team, pos: at(d.t1), key: `t1_${lane}_${team}` });
      list.push({ kind: 'tower', tier: 2, lane, team, pos: at(d.t2), key: `t2_${lane}_${team}` });
      list.push({ kind: 'tower', tier: 3, lane, team, pos: at(d.t3), key: `t3_${lane}_${team}` });
      list.push({ kind: 'inhib', lane, team, pos: at(d.inhib), key: `inhib_${lane}_${team}` });
    }
  }
  for (const team of [0, 1]) {
    NEXUS_TOWERS[team].forEach((pos, i) => list.push({ kind: 'tower', tier: 4, lane: null, team, pos, key: `t4_${i}_${team}` }));
    list.push({ kind: 'nexus', team, pos: NEXUS_POS[team], key: `nexus_${team}` });
  }
  return list;
}
export const STRUCTURES = buildStructures();

// ---------- Rio e covis ----------
export const RIVER = { x: MID, halfWidth: 450, y0: 1150, y1: H - 1150 };
export const PIT_RADIUS = 850;
export const PITS = {
  colosso: [MID, 4300],
  draco: [MID, H - 4300],
};

// ---------- Selva ----------
// Acampamentos do lado da Aurora (oeste). O lado leste é espelhado.
const CAMPS_WEST = [
  { type: 'arcana', pos: [4100, 4700] },   // Sentinela Arcana (buff azul)
  { type: 'sapo', pos: [3400, 5500] },     // Sapo das Brumas
  { type: 'lobos', pos: [5300, 5700] },    // Lobos Sombrios
  { type: 'corvos', pos: [5500, 3400] },   // Corvos de Cinza
  { type: 'rubro', pos: [4100, H - 4700] },  // Brutamontes Rubro (buff vermelho)
  { type: 'golens', pos: [3400, H - 5500] }, // Golens de Pedra
  { type: 'javalis', pos: [5300, H - 5700] },// Javalis Selvagens
  { type: 'morcegos', pos: [5500, H - 3400] },// Morcegos do Pântano
];
function buildCamps() {
  const camps = [];
  CAMPS_WEST.forEach((c, i) => {
    camps.push({ id: `c${i}_0`, type: c.type, pos: c.pos, side: 0 });
    camps.push({ id: `c${i}_1`, type: c.type, pos: mirrorX(c.pos), side: 1 });
  });
  camps.push({ id: 'draco', type: 'draco', pos: PITS.draco, side: 2 });
  camps.push({ id: 'colosso', type: 'colosso', pos: PITS.colosso, side: 2 });
  return camps;
}
export const CAMPS = buildCamps();

// Trilhas da selva (segmentos) — lado noroeste; espelhadas para os outros 3 quadrantes
const PATHS_NW = [
  [[3000, 6150], [3400, 5500]],
  [[3400, 5500], [4100, 4700]],
  [[4100, 4700], [5500, 3400]],
  [[4100, 4700], [5300, 5700]],
  [[5300, 5700], [5650, 6700]],
  [[5300, 5700], [6650, 5500]],
  [[5500, 3400], [6650, 3050]],
  [[5500, 3400], [5000, 2250]],
  [[4100, 4700], [3300, 3550]],
  [[6650, 5500], [6600, 4500]],
];
const JUNGLE_PATH_HALF = 250;
const CAMP_RADIUS = 520;

function quad(list) {
  const out = [];
  for (const seg of list) {
    out.push(seg);
    out.push(seg.map(mirrorX));
    out.push(seg.map(mirrorY));
    out.push(seg.map(p => mirrorX(mirrorY(p))));
  }
  return out;
}
export const JUNGLE_PATHS = quad(PATHS_NW);

// ---------- Moitas (arbustos que escondem unidades) ----------
const BRUSH_NW = [
  { pos: [6050, 6420], r: 240 },   // lateral da rota central
  { pos: [6250, 1250], r: 260 },   // rota norte, perto do rio
  { pos: [3250, 3000], r: 260 },   // curva da rota norte
  { pos: [4800, 4050], r: 220 },   // entre Arcana e Corvos
  { pos: [4700, 5250], r: 200 },   // entre Arcana e Lobos
  { pos: [6700, 2700], r: 240 },   // rio norte
  { pos: [6750, 5950], r: 230 },   // rio perto da central
];
function buildBrushes() {
  const list = [];
  const seen = new Set();
  for (const b of BRUSH_NW) {
    for (const p of [b.pos, mirrorX(b.pos), mirrorY(b.pos), mirrorX(mirrorY(b.pos))]) {
      const k = `${Math.round(p[0])},${Math.round(p[1])}`;
      if (seen.has(k)) continue;
      seen.add(k);
      list.push({ pos: p, r: b.r });
    }
  }
  return list;
}
export const BRUSHES = buildBrushes();

// =============================================================
//  Grade de navegação
// =============================================================
const MARGIN = 250;

function isWalkablePoint(x, y) {
  if (x < MARGIN || y < MARGIN || x > H - MARGIN || y > H - MARGIN) return false;
  for (const [bx, by] of BASE_CENTERS) if (Math.hypot(x - bx, y - by) <= BASE_RADIUS) return true;
  for (const lane of Object.values(LANES)) if (distToPath(x, y, lane) <= LANE_HALF_WIDTH) return true;
  if (Math.abs(x - RIVER.x) <= RIVER.halfWidth && y >= RIVER.y0 && y <= RIVER.y1) return true;
  for (const p of Object.values(PITS)) if (Math.hypot(x - p[0], y - p[1]) <= PIT_RADIUS) return true;
  for (const c of CAMPS) if (c.side !== 2 && Math.hypot(x - c.pos[0], y - c.pos[1]) <= CAMP_RADIUS) return true;
  for (const [a, b] of JUNGLE_PATHS) if (distToSegment(x, y, a[0], a[1], b[0], b[1]) <= JUNGLE_PATH_HALF) return true;
  for (const b of BRUSHES) if (Math.hypot(x - b.pos[0], y - b.pos[1]) <= b.r) return true;
  return false;
}

export function buildNavGrid() {
  const walk = new Uint8Array(GRID * GRID);
  const brush = new Int16Array(GRID * GRID).fill(-1);
  const river = new Uint8Array(GRID * GRID);
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const x = (i + 0.5) * CELL, y = (j + 0.5) * CELL;
      const idx = j * GRID + i;
      walk[idx] = isWalkablePoint(x, y) ? 1 : 0;
      for (let b = 0; b < BRUSHES.length; b++) {
        const br = BRUSHES[b];
        if (Math.hypot(x - br.pos[0], y - br.pos[1]) <= br.r) { brush[idx] = b; break; }
      }
      if (Math.abs(x - RIVER.x) <= RIVER.halfWidth + 50 && y >= RIVER.y0 && y <= RIVER.y1) river[idx] = 1;
      for (const p of Object.values(PITS)) if (Math.hypot(x - p[0], y - p[1]) <= PIT_RADIUS - 100) river[idx] = 1;
    }
  }
  return { walk, brush, river, size: GRID, cell: CELL };
}

// ---------- Utilidades de grade (compartilhadas por cliente e servidor) ----------
export class NavGrid {
  constructor() {
    const g = buildNavGrid();
    this.walk = g.walk;
    this.baseWalk = g.walk.slice();
    this.brush = g.brush;
    this.river = g.river;
    this.n = GRID;
  }
  cellOf(x, y) {
    const i = Math.floor(x / CELL), j = Math.floor(y / CELL);
    return [i, j];
  }
  inBounds(i, j) { return i >= 0 && j >= 0 && i < this.n && j < this.n; }
  walkableCell(i, j) { return this.inBounds(i, j) && this.walk[j * this.n + i] === 1; }
  walkable(x, y) { const [i, j] = this.cellOf(x, y); return this.walkableCell(i, j); }
  staticWalkable(x, y) {
    const [i, j] = this.cellOf(x, y);
    return this.inBounds(i, j) && this.baseWalk[j * this.n + i] === 1;
  }
  brushAt(x, y) {
    const [i, j] = this.cellOf(x, y);
    if (!this.inBounds(i, j)) return -1;
    return this.brush[j * this.n + i];
  }
  // Linha de visão/caminho entre dois pontos (DDA por células)
  lineClear(x0, y0, x1, y1, grid = this.walk) {
    let i = Math.floor(x0 / CELL), j = Math.floor(y0 / CELL);
    const iEnd = Math.floor(x1 / CELL), jEnd = Math.floor(y1 / CELL);
    const dx = x1 - x0, dy = y1 - y0;
    const stepI = dx > 0 ? 1 : -1, stepJ = dy > 0 ? 1 : -1;
    const tDeltaX = dx !== 0 ? Math.abs(CELL / dx) : Infinity;
    const tDeltaY = dy !== 0 ? Math.abs(CELL / dy) : Infinity;
    let tMaxX = dx !== 0 ? ((stepI > 0 ? (i + 1) * CELL - x0 : x0 - i * CELL) / Math.abs(dx)) : Infinity;
    let tMaxY = dy !== 0 ? ((stepJ > 0 ? (j + 1) * CELL - y0 : y0 - j * CELL) / Math.abs(dy)) : Infinity;
    let guard = 0;
    while (guard++ < 400) {
      if (!this.inBounds(i, j) || grid[j * this.n + i] !== 1) return false;
      if (i === iEnd && j === jEnd) return true;
      if (tMaxX < tMaxY) { tMaxX += tDeltaX; i += stepI; }
      else { tMaxY += tDeltaY; j += stepJ; }
      if (tMaxX > 1 && tMaxY > 1 && !(i === iEnd && j === jEnd)) {
        // passou do destino por arredondamento
        return this.inBounds(iEnd, jEnd) && grid[jEnd * this.n + iEnd] === 1;
      }
    }
    return true;
  }
  // Ponto caminhável mais próximo (busca em espiral)
  nearestWalkable(x, y, maxR = 30) {
    const [ci, cj] = this.cellOf(x, y);
    if (this.walkableCell(ci, cj)) return [x, y];
    for (let r = 1; r <= maxR; r++) {
      let best = null, bestD = Infinity;
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (Math.abs(di) !== r && Math.abs(dj) !== r) continue;
          const i = ci + di, j = cj + dj;
          if (!this.walkableCell(i, j)) continue;
          const px = (i + 0.5) * CELL, py = (j + 0.5) * CELL;
          const d = (px - x) ** 2 + (py - y) ** 2;
          if (d < bestD) { bestD = d; best = [px, py]; }
        }
      }
      if (best) return best;
    }
    return [x, y];
  }
  // A* com 8 vizinhos; retorna lista de pontos suavizada
  findPath(sx, sy, tx, ty) {
    const n = this.n;
    [tx, ty] = this.nearestWalkable(tx, ty);
    if (!this.walkable(sx, sy)) [sx, sy] = this.nearestWalkable(sx, sy);
    if (this.lineClear(sx, sy, tx, ty)) return [[tx, ty]];
    const [si, sj] = this.cellOf(sx, sy);
    const [ti, tj] = this.cellOf(tx, ty);
    const start = sj * n + si, goal = tj * n + ti;
    const g = this._g || (this._g = new Float32Array(n * n));
    const came = this._came || (this._came = new Int32Array(n * n));
    const stamp = this._stamp || (this._stamp = new Uint32Array(n * n));
    const closed = this._closed || (this._closed = new Uint32Array(n * n));
    this._iter = (this._iter || 0) + 1;
    const it = this._iter;
    const heap = new MinHeap();
    const h = (idx) => {
      const i = idx % n, j = (idx / n) | 0;
      const dx = Math.abs(i - ti), dy = Math.abs(j - tj);
      return (dx + dy) + (Math.SQRT2 - 2) * Math.min(dx, dy);
    };
    stamp[start] = it; g[start] = 0; came[start] = -1;
    heap.push(start, h(start));
    let found = false, expanded = 0;
    const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
    while (heap.size) {
      const cur = heap.pop();
      if (closed[cur] === it) continue;
      closed[cur] = it;
      if (cur === goal) { found = true; break; }
      if (++expanded > 12000) break;
      const ci = cur % n, cj = (cur / n) | 0;
      for (const [di, dj, cost] of NB) {
        const ni = ci + di, nj = cj + dj;
        if (!this.walkableCell(ni, nj)) continue;
        if (di && dj && (!this.walkableCell(ci + di, cj) || !this.walkableCell(ci, cj + dj))) continue;
        const ni2 = nj * n + ni;
        if (closed[ni2] === it) continue;
        const ng = g[cur] + cost;
        if (stamp[ni2] !== it || ng < g[ni2]) {
          stamp[ni2] = it; g[ni2] = ng; came[ni2] = cur;
          heap.push(ni2, ng + h(ni2));
        }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let c = goal; c !== -1; c = came[c]) cells.push(c);
    cells.reverse();
    const pts = cells.map(c => [((c % n) + 0.5) * CELL, (((c / n) | 0) + 0.5) * CELL]);
    pts[pts.length - 1] = [tx, ty];
    // suavização por linha de visão (string pulling)
    const out = [];
    let anchor = [sx, sy];
    let k = 0;
    while (k < pts.length) {
      let far = k;
      for (let m = pts.length - 1; m > k; m--) {
        if (this.lineClear(anchor[0], anchor[1], pts[m][0], pts[m][1])) { far = m; break; }
      }
      out.push(pts[far]);
      anchor = pts[far];
      k = far + 1;
    }
    return out;
  }
}

class MinHeap {
  constructor() { this.items = []; this.prios = []; }
  get size() { return this.items.length; }
  push(item, prio) {
    const a = this.items, p = this.prios;
    a.push(item); p.push(prio);
    let i = a.length - 1;
    while (i > 0) {
      const par = (i - 1) >> 1;
      if (p[par] <= p[i]) break;
      [a[par], a[i]] = [a[i], a[par]];
      [p[par], p[i]] = [p[i], p[par]];
      i = par;
    }
  }
  pop() {
    const a = this.items, p = this.prios;
    const top = a[0];
    const lastI = a.pop(), lastP = p.pop();
    if (a.length) {
      a[0] = lastI; p[0] = lastP;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && p[l] < p[m]) m = l;
        if (r < a.length && p[r] < p[m]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        [p[m], p[i]] = [p[i], p[m]];
        i = m;
      }
    }
    return top;
  }
}
