// Grade espacial simples para consultas rápidas por raio
export class SpatialHash {
  constructor(cell = 500) {
    this.cell = cell;
    this.map = new Map();
  }
  clear() { this.map.clear(); }
  key(i, j) { return i * 1000 + j; }
  insert(u) {
    const i = Math.floor(u.x / this.cell), j = Math.floor(u.y / this.cell);
    const k = this.key(i, j);
    let arr = this.map.get(k);
    if (!arr) { arr = []; this.map.set(k, arr); }
    arr.push(u);
  }
  query(x, y, r, fn) {
    const c = this.cell;
    const i0 = Math.floor((x - r) / c), i1 = Math.floor((x + r) / c);
    const j0 = Math.floor((y - r) / c), j1 = Math.floor((y + r) / c);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const arr = this.map.get(this.key(i, j));
        if (!arr) continue;
        for (const u of arr) fn(u);
      }
    }
  }
}
