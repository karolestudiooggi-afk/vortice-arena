// =============================================================
//  Construção do mapa 3D (terreno, rio, árvores, moitas, bases)
// =============================================================
import * as THREE from 'three';
import { NavGrid, LANES, LANE_HALF_WIDTH, BASE_CENTERS, BASE_RADIUS, RIVER, PITS, PIT_RADIUS, BRUSHES, CAMPS, FOUNTAINS, distToPath } from '@shared/map.js';
import { GRID, CELL, MAP_SIZE, TEAM_COLORS } from '@shared/constants.js';
import { patchFog } from './fog.js';

const S = 0.01; // escala jogo -> mundo
export const WORLD = MAP_SIZE * S; // 140

function rand(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function buildWorld(scene, fogTex) {
  const nav = new NavGrid();
  const n = GRID;
  const R = rand(1337);

  // ---------- campos suavizados ----------
  const wall = new Float32Array(n * n);
  const water = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) { wall[i] = nav.baseWalk[i] ? 0 : 1; water[i] = nav.river[i] && nav.baseWalk[i] ? 1 : 0; }
  const blur = (src, passes) => {
    let a = src;
    for (let p = 0; p < passes; p++) {
      const b = new Float32Array(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        let s = 0, c = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const ii = Math.min(n - 1, Math.max(0, i + di)), jj = Math.min(n - 1, Math.max(0, j + dj));
          s += a[jj * n + ii]; c++;
        }
        b[j * n + i] = s / c;
      }
      a = b;
    }
    return a;
  };
  const wallS = blur(wall, 1);
  const waterS = blur(water, 2);
  const sample = (f, wx, wz) => {
    const gx = wx - 0.5, gz = wz - 0.5;
    const i0 = Math.max(0, Math.min(n - 1, Math.floor(gx))), j0 = Math.max(0, Math.min(n - 1, Math.floor(gz)));
    const i1 = Math.min(n - 1, i0 + 1), j1 = Math.min(n - 1, j0 + 1);
    const tx = Math.max(0, Math.min(1, gx - i0)), tz = Math.max(0, Math.min(1, gz - j0));
    const a = f[j0 * n + i0] * (1 - tx) + f[j0 * n + i1] * tx;
    const b = f[j1 * n + i0] * (1 - tx) + f[j1 * n + i1] * tx;
    return a * (1 - tz) + b * tz;
  };
  const noise = (x, z) => Math.sin(x * 0.9 + z * 0.3) * 0.5 + Math.sin(z * 1.3 - x * 0.7) * 0.35 + Math.sin((x + z) * 2.1) * 0.15;

  const heightAt = (wx, wz) => {
    const w = sample(wallS, wx, wz);
    const r = sample(waterS, wx, wz);
    let h = w * (1.9 + noise(wx, wz) * 0.35 * w) - r * 0.55;
    return h;
  };

  // ---------- terreno ----------
  const seg = 280;
  const geo = new THREE.PlaneGeometry(WORLD, WORLD, seg, seg);
  geo.rotateX(-Math.PI / 2);
  geo.translate(WORLD / 2, 0, WORLD / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cGrass = new THREE.Color('#3f7a3a'), cGrass2 = new THREE.Color('#4d8a3f'), cJungle = new THREE.Color('#2e5a2c');
  const cDirt = new THREE.Color('#a8865a'), cDirt2 = new THREE.Color('#94744b');
  const cWallTop = new THREE.Color('#24381f'), cRock = new THREE.Color('#5b5348');
  const cRiver = new THREE.Color('#2a5a63');
  const cBase = [new THREE.Color('#566383'), new THREE.Color('#7a5560')];
  const tmp = new THREE.Color();
  for (let k = 0; k < pos.count; k++) {
    const wx = pos.getX(k), wz = pos.getZ(k);
    const h = heightAt(wx, wz);
    pos.setY(k, h);
    const gx = wx / S, gz = wz / S;
    const w = sample(wallS, wx, wz);
    const r = sample(waterS, wx, wz);
    // cor base: grama com variação
    tmp.copy(cGrass).lerp(cGrass2, (noise(wx * 2, wz * 2) + 1) / 2);
    // selva mais escura (fora das rotas)
    let laneD = Infinity;
    for (const l of Object.values(LANES)) laneD = Math.min(laneD, distToPath(gx, gz, l));
    if (laneD > LANE_HALF_WIDTH + 150) tmp.lerp(cJungle, 0.55);
    // terra das rotas
    if (laneD < LANE_HALF_WIDTH - 60) tmp.lerp((noise(wx * 3, wz * 3) > 0 ? cDirt : cDirt2), Math.min(1, (LANE_HALF_WIDTH - 60 - laneD) / 140) * 0.9);
    // bases
    for (let t = 0; t < 2; t++) {
      const d = Math.hypot(gx - BASE_CENTERS[t][0], gz - BASE_CENTERS[t][1]);
      if (d < BASE_RADIUS - 100) tmp.lerp(cBase[t], Math.min(1, (BASE_RADIUS - 100 - d) / 300) * 0.8);
    }
    // rio
    if (r > 0.05) tmp.lerp(cRiver, Math.min(1, r * 1.4));
    // paredes
    if (w > 0.15) {
      const top = Math.min(1, (w - 0.15) / 0.6);
      tmp.lerp(cRock, Math.min(1, (1 - Math.abs(top - 0.45) * 2.2)) * 0.8);
      tmp.lerp(cWallTop, top * top);
    }
    colors[k * 3] = tmp.r; colors[k * 3 + 1] = tmp.g; colors[k * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true });
  patchFog(groundMat, fogTex);
  const ground = new THREE.Mesh(geo, groundMat);
  ground.receiveShadow = true;
  ground.name = 'ground';
  scene.add(ground);

  // ---------- chão além das bordas (continua a floresta) ----------
  const outer = new THREE.Shape();
  outer.moveTo(-200, -200); outer.lineTo(WORLD + 200, -200); outer.lineTo(WORLD + 200, WORLD + 200); outer.lineTo(-200, WORLD + 200); outer.lineTo(-200, -200);
  const hole = new THREE.Path();
  hole.moveTo(0.5, 0.5); hole.lineTo(0.5, WORLD - 0.5); hole.lineTo(WORLD - 0.5, WORLD - 0.5); hole.lineTo(WORLD - 0.5, 0.5); hole.lineTo(0.5, 0.5);
  outer.holes.push(hole);
  const outerGeo = new THREE.ShapeGeometry(outer);
  outerGeo.rotateX(Math.PI / 2);
  const outerMat = new THREE.MeshStandardMaterial({ color: '#1f3a1d', roughness: 1, side: THREE.DoubleSide });
  patchFog(outerMat, fogTex);
  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  outerMesh.position.y = 1.75;
  outerMesh.receiveShadow = true;
  scene.add(outerMesh);

  // ---------- água ----------
  const waterGeo = new THREE.PlaneGeometry((RIVER.halfWidth * 2 + 260) * S, (RIVER.y1 - RIVER.y0 + 300) * S, 8, 60);
  waterGeo.rotateX(-Math.PI / 2);
  waterGeo.translate(RIVER.x * S, -0.28, (RIVER.y0 + RIVER.y1) / 2 * S);
  const waterMat = new THREE.MeshStandardMaterial({ color: '#2f97b8', transparent: true, opacity: 0.7, roughness: 0.15, metalness: 0.2, emissive: '#0b3b4a', emissiveIntensity: 0.5 });
  patchFog(waterMat, fogTex);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  scene.add(waterMesh);
  // covis (pits) com água rasa
  for (const [key, p] of Object.entries(PITS)) {
    const g = new THREE.CircleGeometry(PIT_RADIUS * S + 0.6, 48);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, waterMat);
    m.position.set(p[0] * S, -0.27, p[1] * S);
    scene.add(m);
    // anel rúnico do covil
    const ring = new THREE.Mesh(new THREE.RingGeometry(PIT_RADIUS * S - 0.6, PIT_RADIUS * S - 0.35, 64), new THREE.MeshBasicMaterial({ color: key === 'draco' ? '#2ad1c9' : '#9b4dff', transparent: true, opacity: 0.45 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(p[0] * S, -0.2, p[1] * S);
    scene.add(ring);
  }

  // ---------- árvores e rochas ----------
  // distância (em células) até a área caminhável mais próxima
  const dist = new Int16Array(n * n).fill(999);
  const q = [];
  for (let i = 0; i < n * n; i++) if (nav.baseWalk[i]) { dist[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const c = q[h], ci = c % n, cj = (c / n) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = ci + di, jj = cj + dj;
      if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
      const k = jj * n + ii;
      if (dist[k] > dist[c] + 1) { dist[k] = dist[c] + 1; q.push(k); }
    }
  }
  const pines = [], rounds = [], rocks = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const d = dist[j * n + i];
    if (d === 0) continue;
    const p = d === 1 ? 0.55 : d <= 3 ? 0.8 : 0.35;
    if (R() > p) continue;
    const x = (i + 0.2 + R() * 0.6), z = (j + 0.2 + R() * 0.6);
    const scale = (d === 1 ? 0.7 : 0.9) + R() * 0.5;
    const item = { x, z, y: heightAt(x, z), s: scale, r: R() * Math.PI * 2, c: R() };
    if (d === 1 && R() < 0.3) rocks.push(item);
    else if (R() < 0.55) pines.push(item); else rounds.push(item);
  }
  // floresta além das bordas do mapa
  for (let k = 0; k < 900; k++) {
    const side = Math.floor(R() * 4);
    const t = R() * (WORLD + 24) - 12, o = -1 - R() * 11;
    let x, z;
    if (side === 0) { x = t; z = o; } else if (side === 1) { x = t; z = WORLD - o; } else if (side === 2) { x = o; z = t; } else { x = WORLD - o; z = t; }
    const item = { x, z, y: 1.75, s: 0.9 + R() * 0.6, r: R() * 6, c: R() };
    if (R() < 0.6) pines.push(item); else rounds.push(item);
  }
  // rochas espalhadas no rio e selva
  for (let k = 0; k < 90; k++) {
    const x = R() * WORLD, z = R() * WORLD;
    if (!nav.staticWalkable(x / S, z / S)) continue;
    let near = false;
    for (const l of Object.values(LANES)) if (distToPath(x / S, z / S, l) < LANE_HALF_WIDTH + 60) near = true;
    for (const b of BASE_CENTERS) if (Math.hypot(x / S - b[0], z / S - b[1]) < BASE_RADIUS + 200) near = true;
    if (near) continue;
    rocks.push({ x, z, y: heightAt(x, z), s: 0.25 + R() * 0.3, r: R() * 6, c: R() });
  }
  const mkInst = (geom, mat, list, place, castShadow = true) => {
    const mesh = new THREE.InstancedMesh(geom, mat, list.length);
    const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    const col = new THREE.Color();
    list.forEach((it, idx) => {
      place(it, p, qq, sc, col);
      m4.compose(p, qq, sc);
      mesh.setMatrixAt(idx, m4);
      mesh.setColorAt(idx, col);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const up = new THREE.Vector3(0, 1, 0);
  const pineGeo = new THREE.ConeGeometry(0.75, 2.4, 7);
  pineGeo.translate(0, 2.0, 0);
  const pineGeo2 = new THREE.ConeGeometry(0.55, 1.6, 7);
  pineGeo2.translate(0, 3.0, 0);
  const pineMerged = mergeGeoms([pineGeo, pineGeo2]);
  const foliageMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true });
  patchFog(foliageMat, fogTex);
  const trunkGeo = new THREE.CylinderGeometry(0.12, 0.18, 1.0, 6);
  trunkGeo.translate(0, 0.5, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5a3d26', roughness: 1, flatShading: true });
  patchFog(trunkMat, fogTex);
  const trees = [...pines, ...rounds];
  mkInst(trunkGeo, trunkMat, trees, (it, p, qq, sc, col) => { p.set(it.x, it.y - 0.1, it.z); qq.setFromAxisAngle(up, it.r); sc.setScalar(it.s); col.set('#ffffff'); }, false);
  const pineColors = ['#1f4d2b', '#24582f', '#2d6a35', '#1b4426'];
  mkInst(pineMerged, foliageMat, pines, (it, p, qq, sc, col) => { p.set(it.x, it.y - 0.1, it.z); qq.setFromAxisAngle(up, it.r); sc.set(it.s, it.s * (0.85 + it.c * 0.3), it.s); col.set(pineColors[Math.floor(it.c * 4)]); });
  const roundGeo = new THREE.IcosahedronGeometry(0.95, 0);
  roundGeo.translate(0, 1.8, 0);
  const roundColors = ['#2f6b2f', '#3b7a34', '#4a8a3a', '#6b8f2f', '#8a6f2a'];
  mkInst(roundGeo, foliageMat, rounds, (it, p, qq, sc, col) => { p.set(it.x, it.y - 0.1, it.z); qq.setFromAxisAngle(up, it.r); sc.setScalar(it.s); col.set(roundColors[Math.floor(it.c * 5)]); });
  const rockGeo = new THREE.DodecahedronGeometry(0.6, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true });
  patchFog(rockMat, fogTex);
  mkInst(rockGeo, rockMat, rocks, (it, p, qq, sc, col) => { p.set(it.x, it.y + 0.1 * it.s, it.z); qq.setFromEuler(new THREE.Euler(it.r, it.r * 2, it.c)); sc.set(it.s * 1.2, it.s * 0.8, it.s); col.set(it.c > 0.5 ? '#6f675c' : '#857b6c'); });

  // ---------- moitas ----------
  const tufts = [];
  BRUSHES.forEach((b) => {
    const count = Math.round(b.r * b.r / 1400);
    for (let k = 0; k < count; k++) {
      const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * b.r * 0.95;
      const x = (b.pos[0] + Math.cos(a) * rr) * S, z = (b.pos[1] + Math.sin(a) * rr) * S;
      tufts.push({ x, z, y: heightAt(x, z), s: 0.7 + R() * 0.5, r: R() * 6, c: R() });
    }
  });
  const tuftGeo = new THREE.ConeGeometry(0.22, 1.1, 4);
  tuftGeo.translate(0, 0.5, 0);
  const brushMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, flatShading: true, transparent: true, opacity: 1 });
  patchFog(brushMat, fogTex);
  const brushColors = ['#3e8f3a', '#4aa043', '#2f7a33', '#58a84a'];
  const brushMesh = mkInst(tuftGeo, brushMat, tufts, (it, p, qq, sc, col) => { p.set(it.x, it.y, it.z); qq.setFromEuler(new THREE.Euler((it.c - 0.5) * 0.4, it.r, (it.r % 1 - 0.5) * 0.4)); sc.set(it.s, it.s * (0.9 + it.c * 0.5), it.s); col.set(brushColors[Math.floor(it.c * 4)]); }, false);

  // ---------- bases: plataformas e fontes ----------
  for (let t = 0; t < 2; t++) {
    const [fx, fz] = FOUNTAINS[t];
    const color = new THREE.Color(TEAM_COLORS[t]);
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.6, 0.35, 40), new THREE.MeshStandardMaterial({ color: t === 0 ? '#5d6b8f' : '#8f5d66', roughness: 0.7, metalness: 0.2, flatShading: true }));
    plat.position.set(fx * S, -0.12, fz * S);
    plat.receiveShadow = true;
    scene.add(plat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.12, 8, 64), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.6 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(fx * S, 0.08, fz * S);
    scene.add(ring);
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2;
      const pillar = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.2, flatShading: true }));
      pillar.scale.set(0.7, 2.2, 0.7);
      pillar.position.set(fx * S + Math.cos(a) * 5.0, 1.4, fz * S + Math.sin(a) * 5.0);
      pillar.userData.spin = 0.6 + k * 0.1;
      scene.add(pillar);
    }
  }

  // ---------- Olho do Vórtice (centro do mapa) ----------
  const vortex = new THREE.Group();
  const vmat = new THREE.MeshStandardMaterial({ color: '#b57bff', emissive: '#7a3cff', emissiveIntensity: 1.1, transparent: true, opacity: 0.4 });
  for (let k = 0; k < 3; k++) {
    const tor = new THREE.Mesh(new THREE.TorusGeometry(1.4 + k * 0.7, 0.06, 6, 48), vmat);
    tor.rotation.x = Math.PI / 2;
    tor.position.y = 0.15 + k * 0.05;
    tor.userData.spin = (k % 2 ? -1 : 1) * (0.5 + k * 0.3);
    vortex.add(tor);
  }
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffd36b', emissiveIntensity: 2 }));
  core.position.y = 1.2;
  core.userData.bob = true;
  vortex.add(core);
  vortex.position.set(70, 0, 70);
  scene.add(vortex);

  // marcadores dos acampamentos
  for (const c of CAMPS) {
    if (c.side === 2) continue;
    const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 24), new THREE.MeshBasicMaterial({ color: '#e8c547', transparent: true, opacity: 0.25 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(c.pos[0] * S, heightAt(c.pos[0] * S, c.pos[1] * S) + 0.03, c.pos[1] * S);
    scene.add(m);
  }

  // cogumelos brilhantes na selva
  const shroomGeo = new THREE.SphereGeometry(0.16, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  const shroomList = [];
  for (let k = 0; k < 160; k++) {
    const x = R() * WORLD, z = R() * WORLD;
    const gx = x / S, gz = z / S;
    if (!nav.staticWalkable(gx, gz)) continue;
    let ok = true;
    for (const l of Object.values(LANES)) if (distToPath(gx, gz, l) < LANE_HALF_WIDTH + 80) ok = false;
    for (const b of BASE_CENTERS) if (Math.hypot(gx - b[0], gz - b[1]) < BASE_RADIUS) ok = false;
    if (!ok) continue;
    shroomList.push({ x, z, y: heightAt(x, z), s: 0.6 + R() * 0.8, r: 0, c: R() });
  }
  const shroomMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#7ad7ff', emissiveIntensity: 0.8 });
  patchFog(shroomMat, fogTex);
  mkInst(shroomGeo, shroomMat, shroomList, (it, p, qq, sc, col) => { p.set(it.x, it.y, it.z); qq.identity(); sc.setScalar(it.s); col.set(it.c > 0.5 ? '#9be7ff' : '#d9a8ff'); }, false);

  return { nav, heightAt, ground, brushMat, brushMesh, waterMat, vortex };
}

function mergeGeoms(list) {
  const out = new THREE.BufferGeometry();
  let total = 0;
  const parts = list.map(g => g.index ? g.toNonIndexed() : g);
  for (const g of parts) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
  let o = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
  }
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}
