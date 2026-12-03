// =============================================================
//  Modelos 3D procedurais (feitos só com código, sem arquivos externos)
//  Cada modelo devolve { root, parts, height } — "parts" é usado na animação.
// =============================================================
import * as THREE from 'three';
import { TEAM_COLORS } from '@shared/constants.js';

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = `${color}|${opts.emissive || ''}|${opts.ei || 0}|${opts.opacity ?? 1}|${opts.metal || 0}|${opts.rough ?? 0.7}`;
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({
    color, flatShading: true, roughness: opts.rough ?? 0.7, metalness: opts.metal || 0,
    emissive: opts.emissive || '#000000', emissiveIntensity: opts.ei || 0,
    transparent: (opts.opacity ?? 1) < 1, opacity: opts.opacity ?? 1,
  });
  m.userData.cached = true;
  matCache.set(key, m);
  return m;
}

// marca as partes para poder clonar o modelo e reencontrá-las
function tagParts(model) {
  for (const [k, v] of Object.entries(model.parts)) if (v && v.isObject3D) v.userData.part = k;
  return model;
}
export function cloneModel(proto) {
  const root = proto.root.clone(true);
  const parts = {};
  root.traverse(o => { if (o.userData.part) parts[o.userData.part] = o; });
  return { root, parts, height: proto.height, float: proto.float, shared: true };
}
const protoCache = new Map();
function cached(key, build) {
  if (!protoCache.has(key)) protoCache.set(key, tagParts(build()));
  return cloneModel(protoCache.get(key));
}
const glow = (c, ei = 1.5) => mat(c, { emissive: c, ei });

function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
// membro com pivô no topo (ombro/quadril)
function limb(len, r0, r1, material, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const m = mesh(new THREE.CylinderGeometry(r0, r1, len, 6), material, 0, -len / 2, 0);
  g.add(m);
  g.userData.len = len;
  return g;
}
function addTo(parent, ...children) { for (const c of children) parent.add(c); return parent; }

// ---------------------------------------------------------------- campeões
const CHAMP_BUILDERS = {
  brasa() {
    const root = new THREE.Group(), body = new THREE.Group();
    root.add(body);
    const robe = mat('#b8361f'), robe2 = mat('#ff7a2a'), skin = mat('#e9b48a'), gold = mat('#ffcf6b', { metal: 0.5 });
    addTo(body,
      mesh(new THREE.ConeGeometry(0.62, 1.3, 8), robe, 0, 0.65, 0),
      mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.5, 8), robe2, 0, 1.35, 0),
      mesh(new THREE.TorusGeometry(0.33, 0.06, 6, 12), gold, 0, 1.12, 0).rotateX(Math.PI / 2),
    );
    const head = new THREE.Group(); head.position.set(0, 1.78, 0);
    addTo(head, mesh(new THREE.SphereGeometry(0.24, 10, 8), skin));
    for (let i = 0; i < 6; i++) {
      const f = mesh(new THREE.ConeGeometry(0.09, 0.45, 5), glow(i % 2 ? '#ff5a1f' : '#ffb347', 2), Math.cos(i) * 0.13, 0.22, Math.sin(i * 1.7) * 0.1 - 0.05);
      f.rotation.z = (i - 2.5) * 0.25;
      head.add(f);
    }
    body.add(head);
    const armL = limb(0.6, 0.08, 0.07, robe2, -0.38, 1.5, 0), armR = limb(0.6, 0.08, 0.07, robe2, 0.38, 1.5, 0);
    body.add(armL, armR);
    const orb = mesh(new THREE.IcosahedronGeometry(0.18, 1), glow('#ff8c2a', 2.4), 0, -0.72, 0.12);
    armR.add(orb);
    return { root, parts: { body, head, armL, armR, weapon: orb }, height: 2.1, float: false };
  },

  nara() {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const tunic = mat('#2f8f4e'), leather = mat('#6b4a2b'), skin = mat('#c98f62'), hair = mat('#2a1a10');
    addTo(body,
      mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.7, 8), tunic, 0, 1.25, 0),
      mesh(new THREE.CylinderGeometry(0.33, 0.3, 0.18, 8), leather, 0, 0.88, 0),
      mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.7, 6), leather, 0.0, 1.35, -0.3).rotateZ(0.35),
    );
    const head = new THREE.Group(); head.position.set(0, 1.83, 0);
    addTo(head, mesh(new THREE.SphereGeometry(0.21, 10, 8), skin), mesh(new THREE.ConeGeometry(0.27, 0.45, 8), mat('#1f6b38'), 0, 0.12, -0.04));
    head.add(mesh(new THREE.CylinderGeometry(0.05, 0.02, 0.6, 5), hair, 0, -0.15, -0.2).rotateX(0.4));
    body.add(head);
    const legL = limb(0.85, 0.09, 0.07, leather, -0.13, 0.88, 0), legR = limb(0.85, 0.09, 0.07, leather, 0.13, 0.88, 0);
    const armL = limb(0.6, 0.07, 0.06, tunic, -0.33, 1.55, 0), armR = limb(0.6, 0.07, 0.06, tunic, 0.33, 1.55, 0);
    body.add(legL, legR, armL, armR);
    const bow = mesh(new THREE.TorusGeometry(0.5, 0.035, 5, 16, Math.PI * 1.1), mat('#8a5a2b', { rough: 0.5 }), 0, -0.6, 0.15);
    bow.rotation.set(0, Math.PI / 2, -Math.PI * 0.55);
    armL.add(bow);
    const string = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.95, 3), glow('#e7ffd9', 1), 0, -0.6, 0.05);
    armL.add(string);
    return { root, parts: { body, head, armL, armR, legL, legR, weapon: bow }, height: 2.1 };
  },

  torvak() {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const rock = mat('#7d7264', { rough: 1 }), rock2 = mat('#5f574c', { rough: 1 }), lava = glow('#ff8a2a', 2.2);
    const torso = mesh(new THREE.DodecahedronGeometry(0.75, 0), rock, 0, 1.45, 0); torso.scale.set(1.15, 1, 0.9);
    body.add(torso);
    for (let i = 0; i < 5; i++) body.add(mesh(new THREE.BoxGeometry(0.06, 0.35, 0.06), lava, Math.cos(i * 1.3) * 0.45, 1.3 + Math.sin(i) * 0.25, 0.62).rotateZ(i));
    const head = new THREE.Group(); head.position.set(0, 2.25, 0.1);
    addTo(head, mesh(new THREE.BoxGeometry(0.42, 0.34, 0.4), rock2), mesh(new THREE.BoxGeometry(0.28, 0.06, 0.05), lava, 0, 0.02, 0.21));
    body.add(head);
    const armL = limb(0.95, 0.17, 0.15, rock2, -0.88, 1.85, 0), armR = limb(0.95, 0.17, 0.15, rock2, 0.88, 1.85, 0);
    armL.add(mesh(new THREE.DodecahedronGeometry(0.32, 0), rock, 0, -1.0, 0));
    armR.add(mesh(new THREE.DodecahedronGeometry(0.32, 0), rock, 0, -1.0, 0));
    const legL = limb(0.75, 0.2, 0.18, rock2, -0.35, 0.8, 0), legR = limb(0.75, 0.2, 0.18, rock2, 0.35, 0.8, 0);
    body.add(armL, armR, legL, legR);
    return { root, parts: { body, head, armL, armR, legL, legR }, height: 2.6 };
  },

  vesper() {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const cloth = mat('#2a1a4a'), cloth2 = mat('#4a2a7a'), skin = mat('#b9a3c9'), edge = glow('#b38cff', 2);
    addTo(body,
      mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.7, 7), cloth2, 0, 1.25, 0),
      mesh(new THREE.ConeGeometry(0.38, 0.6, 7), cloth, 0, 0.8, 0).rotateX(Math.PI),
    );
    const scarf = mesh(new THREE.BoxGeometry(0.14, 0.6, 0.03), mat('#8d5cff'), 0.1, 1.35, -0.28); scarf.rotation.x = 0.4; body.add(scarf);
    const head = new THREE.Group(); head.position.set(0, 1.8, 0);
    addTo(head, mesh(new THREE.SphereGeometry(0.2, 10, 8), skin), mesh(new THREE.ConeGeometry(0.28, 0.55, 7), cloth, 0, 0.12, -0.05));
    head.add(mesh(new THREE.BoxGeometry(0.06, 0.03, 0.02), edge, -0.07, 0.02, 0.19), mesh(new THREE.BoxGeometry(0.06, 0.03, 0.02), edge, 0.07, 0.02, 0.19));
    body.add(head);
    const legL = limb(0.8, 0.08, 0.06, cloth, -0.12, 0.85, 0), legR = limb(0.8, 0.08, 0.06, cloth, 0.12, 0.85, 0);
    const armL = limb(0.58, 0.06, 0.05, cloth2, -0.3, 1.55, 0), armR = limb(0.58, 0.06, 0.05, cloth2, 0.3, 1.55, 0);
    body.add(legL, legR, armL, armR);
    for (const arm of [armL, armR]) {
      const blade = mesh(new THREE.BoxGeometry(0.05, 0.75, 0.12), mat('#d8d0ff', { metal: 0.8, rough: 0.2 }), 0, -0.85, 0.12);
      blade.add(mesh(new THREE.BoxGeometry(0.02, 0.7, 0.02), edge, 0, 0, 0.07));
      arm.add(blade);
    }
    return { root, parts: { body, head, armL, armR, legL, legR }, height: 2.0 };
  },

  iara() {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const dress = mat('#1f9fb0'), dress2 = mat('#33c7d6'), skin = mat('#a57a5a'), hair = mat('#14202a'), water = mat('#9ff3ff', { emissive: '#33c7d6', ei: 1.2, opacity: 0.7 });
    const pts = [];
    for (let i = 0; i <= 8; i++) pts.push(new THREE.Vector2(0.55 - i * 0.04 + Math.sin(i * 0.9) * 0.05, i * 0.17));
    addTo(body, mesh(new THREE.LatheGeometry(pts, 10), dress, 0, 0, 0), mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.45, 8), dress2, 0, 1.5, 0));
    const head = new THREE.Group(); head.position.set(0, 1.92, 0);
    addTo(head, mesh(new THREE.SphereGeometry(0.21, 10, 8), skin), mesh(new THREE.SphereGeometry(0.24, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), hair, 0, 0.02, -0.03));
    head.add(mesh(new THREE.CylinderGeometry(0.12, 0.05, 1.0, 6), hair, 0, -0.45, -0.18));
    const crown = mesh(new THREE.ConeGeometry(0.06, 0.2, 5), glow('#ffd9f2', 1.2), 0, 0.27, 0); head.add(crown);
    body.add(head);
    const armL = limb(0.6, 0.06, 0.05, skin, -0.28, 1.68, 0), armR = limb(0.6, 0.06, 0.05, skin, 0.28, 1.68, 0);
    body.add(armL, armR);
    const staff = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.7, 5), mat('#e7d7b0'), 0, -0.55, 0.1);
    staff.add(mesh(new THREE.IcosahedronGeometry(0.15, 1), water, 0, 0.9, 0));
    armR.add(staff);
    const orbit = new THREE.Group(); orbit.position.y = 1.2;
    for (let i = 0; i < 3; i++) orbit.add(mesh(new THREE.SphereGeometry(0.1, 8, 6), water, Math.cos(i * 2.09) * 0.7, Math.sin(i * 3) * 0.15, Math.sin(i * 2.09) * 0.7));
    body.add(orbit);
    return { root, parts: { body, head, armL, armR, orbit }, height: 2.2 };
  },

  ravok() {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const armor = mat('#8f2f26', { metal: 0.4 }), dark = mat('#3a2a22'), skin = mat('#c48a6a'), steel = mat('#c9c9d1', { metal: 0.8, rough: 0.3 }), fur = mat('#d8c2a0');
    addTo(body,
      mesh(new THREE.BoxGeometry(0.75, 0.75, 0.45), armor, 0, 1.35, 0),
      mesh(new THREE.BoxGeometry(0.8, 0.2, 0.5), fur, 0, 1.75, 0),
      mesh(new THREE.BoxGeometry(0.6, 0.25, 0.4), dark, 0, 0.92, 0),
    );
    const cape = mesh(new THREE.BoxGeometry(0.7, 1.1, 0.04), mat('#5a1a16'), 0, 1.2, -0.27); cape.rotation.x = 0.12; body.add(cape);
    const head = new THREE.Group(); head.position.set(0, 2.05, 0.03);
    addTo(head, mesh(new THREE.SphereGeometry(0.22, 8, 6), skin), mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 8), steel, 0, 0.1, 0));
    const hornL = mesh(new THREE.ConeGeometry(0.06, 0.35, 5), mat('#efe4c8'), -0.25, 0.2, 0); hornL.rotation.z = 0.9;
    const hornR = mesh(new THREE.ConeGeometry(0.06, 0.35, 5), mat('#efe4c8'), 0.25, 0.2, 0); hornR.rotation.z = -0.9;
    head.add(hornL, hornR);
    body.add(head);
    const legL = limb(0.85, 0.12, 0.1, dark, -0.2, 0.85, 0), legR = limb(0.85, 0.12, 0.1, dark, 0.2, 0.85, 0);
    const armL = limb(0.7, 0.11, 0.09, skin, -0.5, 1.65, 0), armR = limb(0.7, 0.11, 0.09, skin, 0.5, 1.65, 0);
    body.add(legL, legR, armL, armR);
    const axe = new THREE.Group(); axe.position.set(0, -0.7, 0.1);
    axe.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 5), mat('#5a3d26'), 0, 0.3, 0));
    const blade = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 10, 1, false, 0, Math.PI), steel, 0, 0.8, 0.0); blade.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    axe.add(blade);
    axe.rotation.x = -0.5;
    armR.add(axe);
    return { root, parts: { body, head, armL, armR, legL, legR, weapon: axe }, height: 2.4 };
  },

  ventania() {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const robe = mat('#cfe9ff'), robe2 = mat('#7fb8e6'), skin = mat('#f0d6c4'), wind = mat('#ffffff', { emissive: '#9fd4ff', ei: 1.5, opacity: 0.6 });
    addTo(body, mesh(new THREE.ConeGeometry(0.5, 1.2, 9), robe, 0, 0.95, 0), mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.5, 8), robe2, 0, 1.6, 0));
    const head = new THREE.Group(); head.position.set(0, 2.03, 0);
    addTo(head, mesh(new THREE.SphereGeometry(0.21, 10, 8), skin));
    for (let i = 0; i < 4; i++) {
      const strand = mesh(new THREE.CylinderGeometry(0.05, 0.01, 0.8, 4), mat('#ffffff'), -0.15 + i * 0.1, -0.05, -0.25);
      strand.rotation.x = 0.9 + i * 0.05;
      head.add(strand);
    }
    body.add(head);
    const armL = limb(0.6, 0.06, 0.05, robe2, -0.3, 1.78, 0), armR = limb(0.6, 0.06, 0.05, robe2, 0.3, 1.78, 0);
    body.add(armL, armR);
    const orbit = new THREE.Group(); orbit.position.y = 0.9;
    for (let i = 0; i < 2; i++) { const t = mesh(new THREE.TorusGeometry(0.75 + i * 0.25, 0.025, 4, 24), wind); t.rotation.x = Math.PI / 2 + (i ? 0.3 : -0.2); orbit.add(t); }
    body.add(orbit);
    return { root, parts: { body, head, armL, armR, orbit }, height: 2.3, float: true };
  },

  kairo() {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const coat = mat('#c9a227'), dark = mat('#2b2d42'), skin = mat('#8a5a3c'), plasma = glow('#ffe14d', 2.2);
    addTo(body,
      mesh(new THREE.BoxGeometry(0.55, 0.75, 0.35), coat, 0, 1.3, 0),
      mesh(new THREE.BoxGeometry(0.6, 0.45, 0.38), coat, 0, 0.85, 0),
      mesh(new THREE.BoxGeometry(0.58, 0.08, 0.38), dark, 0, 1.0, 0),
    );
    const head = new THREE.Group(); head.position.set(0, 1.9, 0);
    addTo(head, mesh(new THREE.SphereGeometry(0.2, 10, 8), skin), mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 12), dark, 0, 0.12, 0), mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.22, 10), dark, 0, 0.24, 0));
    head.add(mesh(new THREE.BoxGeometry(0.3, 0.06, 0.05), plasma, 0, 0.02, 0.18));
    body.add(head);
    const legL = limb(0.75, 0.09, 0.08, dark, -0.15, 0.75, 0), legR = limb(0.75, 0.09, 0.08, dark, 0.15, 0.75, 0);
    const armL = limb(0.58, 0.07, 0.06, coat, -0.36, 1.6, 0), armR = limb(0.58, 0.07, 0.06, coat, 0.36, 1.6, 0);
    body.add(legL, legR, armL, armR);
    for (const arm of [armL, armR]) {
      const gun = mesh(new THREE.BoxGeometry(0.1, 0.14, 0.42), dark, 0, -0.62, 0.15);
      gun.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 6), plasma, 0, 0, 0.23).rotateX(Math.PI / 2));
      arm.add(gun);
    }
    return { root, parts: { body, head, armL, armR, legL, legR }, height: 2.1 };
  },

  boreal() {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const ice = mat('#a9e4ff', { emissive: '#3a9fd6', ei: 0.4, rough: 0.3 }), crystal = mat('#e8f8ff', { emissive: '#7fd6ff', ei: 1, opacity: 0.85, rough: 0.1 }), fur = mat('#eef3f7'), dark = mat('#35506a');
    const torso = mesh(new THREE.BoxGeometry(1.0, 0.9, 0.65), ice, 0, 1.45, 0); body.add(torso);
    body.add(mesh(new THREE.BoxGeometry(1.1, 0.3, 0.7), fur, 0, 1.95, 0));
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const c = mesh(new THREE.ConeGeometry(0.09, 0.55 - i * 0.1, 5), crystal, s * (0.45 + i * 0.12), 2.2 + i * 0.05, -0.1 + i * 0.08);
      c.rotation.z = -s * (0.3 + i * 0.2);
      body.add(c);
    }
    const head = new THREE.Group(); head.position.set(0, 2.25, 0.18);
    addTo(head, mesh(new THREE.BoxGeometry(0.38, 0.32, 0.36), dark), mesh(new THREE.BoxGeometry(0.26, 0.05, 0.04), glow('#bff0ff', 2), 0, 0.03, 0.19));
    body.add(head);
    const armL = limb(1.0, 0.18, 0.15, ice, -0.68, 1.85, 0), armR = limb(1.0, 0.18, 0.15, ice, 0.68, 1.85, 0);
    armL.add(mesh(new THREE.OctahedronGeometry(0.3, 0), crystal, 0, -1.05, 0));
    armR.add(mesh(new THREE.OctahedronGeometry(0.3, 0), crystal, 0, -1.05, 0));
    const legL = limb(0.8, 0.2, 0.18, dark, -0.3, 0.95, 0), legR = limb(0.8, 0.2, 0.18, dark, 0.3, 0.95, 0);
    body.add(armL, armR, legL, legR);
    return { root, parts: { body, head, armL, armR, legL, legR }, height: 2.6 };
  },

  lumen() {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const robe = mat('#e8b93a'), robe2 = mat('#fff1c2'), skin = mat('#d8a27a'), sun = glow('#ffe680', 2.4);
    addTo(body, mesh(new THREE.ConeGeometry(0.55, 1.3, 9), robe, 0, 0.75, 0), mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.55, 8), robe2, 0, 1.55, 0));
    const sash = mesh(new THREE.BoxGeometry(0.1, 0.9, 0.05), mat('#c2541a'), 0.12, 1.45, 0.26); sash.rotation.z = 0.5; body.add(sash);
    const head = new THREE.Group(); head.position.set(0, 2.0, 0);
    addTo(head, mesh(new THREE.SphereGeometry(0.22, 10, 8), skin));
    const halo = mesh(new THREE.TorusGeometry(0.28, 0.035, 6, 24), sun, 0, 0.35, -0.05); halo.rotation.x = Math.PI / 2 - 0.3; head.add(halo);
    body.add(head);
    const armL = limb(0.62, 0.08, 0.06, robe2, -0.36, 1.75, 0), armR = limb(0.62, 0.08, 0.06, robe2, 0.36, 1.75, 0);
    body.add(armL, armR);
    const staff = mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.0, 5), mat('#8a6a3a'), 0, -0.5, 0.1);
    const disk = mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.04, 12), sun, 0, 1.05, 0); disk.rotation.x = Math.PI / 2;
    staff.add(disk);
    armR.add(staff);
    return { root, parts: { body, head, armL, armR, weapon: disk, halo }, height: 2.3 };
  },
};

export function buildChampion(champId, team) {
  const b = CHAMP_BUILDERS[champId] || CHAMP_BUILDERS.brasa;
  const m = b();
  m.root.add(teamRing(team, 0.75));
  m.root.scale.setScalar(0.95);
  return m;
}

export function teamRing(team, r) {
  const c = new THREE.Color(TEAM_COLORS[team] ?? 0xe8c547);
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.82, r, 28), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.75, depthWrite: false }));
  ring.material.userData.cached = true;
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  ring.name = 'teamRing';
  return ring;
}

// ---------------------------------------------------------------- tropas
export function buildMinion(mtype, team) { return cached(`m_${mtype}_${team}`, () => buildMinionRaw(mtype, team)); }
function buildMinionRaw(mtype, team) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const tc = team === 0 ? '#3d7bff' : '#ff4d5e';
  const tc2 = team === 0 ? '#9fc4ff' : '#ffb0b8';
  const armor = mat(team === 0 ? '#5d6f9a' : '#8a5560', { metal: 0.5 });
  const accent = mat(tc), dark = mat('#2a2a33');
  const parts = { body };
  if (mtype === 'siege') {
    addTo(body, mesh(new THREE.BoxGeometry(0.9, 0.45, 1.1), mat('#6b4a2b'), 0, 0.45, 0));
    for (const [x, z] of [[-0.5, 0.35], [0.5, 0.35], [-0.5, -0.35], [0.5, -0.35]]) body.add(mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.1, 10), dark, x, 0.25, z).rotateZ(Math.PI / 2));
    const cannon = mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.9, 8), armor, 0, 0.85, 0.15); cannon.rotation.x = Math.PI / 2 - 0.35;
    body.add(cannon, mesh(new THREE.SphereGeometry(0.12, 6, 5), glow(tc, 1.5), 0, 0.95, 0.6));
    return { root, parts, height: 1.3 };
  }
  const scale = mtype === 'super' ? 1.7 : 1;
  const head = new THREE.Group();
  if (mtype === 'caster') {
    addTo(body, mesh(new THREE.ConeGeometry(0.3, 0.75, 7), mat(team === 0 ? '#3b4f8a' : '#7a3346'), 0, 0.4, 0));
    head.position.set(0, 0.88, 0);
    addTo(head, mesh(new THREE.SphereGeometry(0.17, 8, 6), mat('#d8c0a8')), mesh(new THREE.ConeGeometry(0.2, 0.3, 6), accent, 0, 0.15, 0));
    const armR = limb(0.35, 0.05, 0.04, armor, 0.25, 0.7, 0);
    armR.add(mesh(new THREE.SphereGeometry(0.09, 6, 5), glow(tc2, 2), 0, -0.4, 0.08));
    body.add(head, armR);
    parts.armR = armR;
  } else {
    addTo(body, mesh(new THREE.BoxGeometry(0.42, 0.45, 0.3), armor, 0, 0.62, 0), mesh(new THREE.BoxGeometry(0.46, 0.08, 0.34), accent, 0, 0.8, 0));
    head.position.set(0, 1.0, 0);
    addTo(head, mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), armor), mesh(new THREE.BoxGeometry(0.2, 0.04, 0.02), glow(tc2, 1.8), 0, 0, 0.14));
    if (mtype === 'super') head.add(mesh(new THREE.ConeGeometry(0.06, 0.3, 4), accent, -0.15, 0.2, 0), mesh(new THREE.ConeGeometry(0.06, 0.3, 4), accent, 0.15, 0.2, 0));
    const legL = limb(0.42, 0.06, 0.05, dark, -0.1, 0.42, 0), legR = limb(0.42, 0.06, 0.05, dark, 0.1, 0.42, 0);
    const armL = limb(0.36, 0.05, 0.05, armor, -0.27, 0.78, 0), armR = limb(0.36, 0.05, 0.05, armor, 0.27, 0.78, 0);
    armR.add(mesh(new THREE.BoxGeometry(0.05, 0.5, 0.08), mat('#d0d4dc', { metal: 0.8 }), 0, -0.55, 0.06));
    armL.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 8), accent, 0, -0.35, 0.05).rotateX(Math.PI / 2));
    body.add(head, legL, legR, armL, armR);
    Object.assign(parts, { legL, legR, armL, armR });
  }
  parts.head = head;
  root.scale.setScalar(scale);
  return { root, parts, height: 1.2 * scale };
}

// ---------------------------------------------------------------- monstros
export function buildMonster(mtype) { return cached(`x_${mtype}`, () => buildMonsterRaw(mtype)); }
function buildMonsterRaw(mtype) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const parts = { body };
  let height = 1.4;
  switch (mtype) {
    case 'arcana': {
      const stone = mat('#5a6a8a', { rough: 1 }), cry = glow('#4aa8ff', 1.8);
      body.add(mesh(new THREE.DodecahedronGeometry(0.7, 0), stone, 0, 1.2, 0));
      body.add(mesh(new THREE.OctahedronGeometry(0.35, 0), cry, 0, 2.2, 0));
      for (const s of [-1, 1]) { const a = limb(0.9, 0.16, 0.12, stone, s * 0.8, 1.5, 0); a.add(mesh(new THREE.DodecahedronGeometry(0.25, 0), stone, 0, -0.95, 0)); body.add(a); parts[s < 0 ? 'armL' : 'armR'] = a; }
      height = 2.6; break;
    }
    case 'rubro': {
      const hide = mat('#a8322a'), horn = mat('#f2e6c8');
      const b = mesh(new THREE.SphereGeometry(0.8, 10, 8), hide, 0, 1.0, 0); b.scale.set(1.1, 0.9, 1.3); body.add(b);
      const head = new THREE.Group(); head.position.set(0, 1.2, 0.95); head.add(mesh(new THREE.BoxGeometry(0.6, 0.5, 0.5), hide));
      head.add(mesh(new THREE.ConeGeometry(0.08, 0.5, 5), horn, -0.3, 0.3, 0.1).rotateZ(0.6), mesh(new THREE.ConeGeometry(0.08, 0.5, 5), horn, 0.3, 0.3, 0.1).rotateZ(-0.6));
      head.add(mesh(new THREE.BoxGeometry(0.4, 0.06, 0.04), glow('#ffcc33', 2), 0, 0.05, 0.26));
      body.add(head); parts.head = head;
      for (const [x, z] of [[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]]) body.add(limb(0.55, 0.14, 0.12, hide, x, 0.55, z));
      height = 2.2; break;
    }
    case 'sapo': {
      const skin = mat('#5fae6a');
      const b = mesh(new THREE.SphereGeometry(0.75, 10, 8), skin, 0, 0.6, 0); b.scale.set(1.2, 0.75, 1.1); body.add(b);
      body.add(mesh(new THREE.SphereGeometry(0.18, 8, 6), mat('#ffef8a', { emissive: '#ffcc33', ei: 0.6 }), -0.35, 1.05, 0.5), mesh(new THREE.SphereGeometry(0.18, 8, 6), mat('#ffef8a', { emissive: '#ffcc33', ei: 0.6 }), 0.35, 1.05, 0.5));
      body.add(mesh(new THREE.SphereGeometry(0.09, 6, 5), mat('#111'), -0.35, 1.08, 0.66), mesh(new THREE.SphereGeometry(0.09, 6, 5), mat('#111'), 0.35, 1.08, 0.66));
      height = 1.6; break;
    }
    case 'lobo_alfa': case 'lobo': case 'javali_lider': case 'javali': {
      const isBoar = mtype.startsWith('javali');
      const fur = mat(isBoar ? '#7a5032' : '#4a4e6a'), s = mtype.endsWith('alfa') || mtype.endsWith('lider') ? 1.25 : 0.8;
      const b = mesh(new THREE.BoxGeometry(0.45, 0.45, 0.95), fur, 0, 0.6, 0); body.add(b);
      const head = new THREE.Group(); head.position.set(0, 0.75, 0.55);
      head.add(mesh(new THREE.BoxGeometry(0.35, 0.33, 0.35), fur), mesh(new THREE.ConeGeometry(0.12, 0.35, 5), fur, 0, -0.05, 0.3).rotateX(Math.PI / 2));
      head.add(mesh(new THREE.BoxGeometry(0.06, 0.04, 0.02), glow(isBoar ? '#ff8844' : '#9fd4ff', 2), -0.1, 0.06, 0.18), mesh(new THREE.BoxGeometry(0.06, 0.04, 0.02), glow(isBoar ? '#ff8844' : '#9fd4ff', 2), 0.1, 0.06, 0.18));
      if (isBoar) head.add(mesh(new THREE.ConeGeometry(0.03, 0.2, 4), mat('#fff'), -0.12, -0.12, 0.25).rotateX(-0.8), mesh(new THREE.ConeGeometry(0.03, 0.2, 4), mat('#fff'), 0.12, -0.12, 0.25).rotateX(-0.8));
      else head.add(mesh(new THREE.ConeGeometry(0.06, 0.18, 4), fur, -0.1, 0.22, -0.05), mesh(new THREE.ConeGeometry(0.06, 0.18, 4), fur, 0.1, 0.22, -0.05));
      body.add(head); parts.head = head;
      const legs = [];
      for (const [x, z] of [[-0.16, 0.35], [0.16, 0.35], [-0.16, -0.35], [0.16, -0.35]]) { const l = limb(0.4, 0.05, 0.04, fur, x, 0.42, z); body.add(l); legs.push(l); }
      parts.legL = legs[0]; parts.legR = legs[1];
      root.scale.setScalar(s);
      height = 1.2 * s; break;
    }
    case 'corvo_rei': case 'corvo': case 'morcego_rei': case 'morcego': {
      const bat = mtype.startsWith('morcego');
      const s = mtype.endsWith('rei') ? 1.4 : 0.85;
      const c = mat(bat ? '#4a2f5a' : '#6a6a6a');
      body.add(mesh(new THREE.SphereGeometry(0.35, 8, 6), c, 0, 1.2, 0));
      body.add(mesh(new THREE.ConeGeometry(0.08, 0.3, 4), mat(bat ? '#2a1a33' : '#e0a030'), 0, 1.2, 0.42).rotateX(Math.PI / 2));
      body.add(mesh(new THREE.SphereGeometry(0.05, 5, 4), glow(bat ? '#ff4dd2' : '#ffcc33', 2), -0.12, 1.3, 0.3), mesh(new THREE.SphereGeometry(0.05, 5, 4), glow(bat ? '#ff4dd2' : '#ffcc33', 2), 0.12, 1.3, 0.3));
      const wl = new THREE.Group(); wl.position.set(-0.3, 1.25, 0); wl.add(mesh(new THREE.BoxGeometry(0.7, 0.03, 0.4), c, -0.35, 0, 0));
      const wr = new THREE.Group(); wr.position.set(0.3, 1.25, 0); wr.add(mesh(new THREE.BoxGeometry(0.7, 0.03, 0.4), c, 0.35, 0, 0));
      body.add(wl, wr); parts.wingL = wl; parts.wingR = wr;
      root.scale.setScalar(s);
      height = 1.7 * s; break;
    }
    case 'golem': {
      const st = mat('#8a7a6a', { rough: 1 });
      body.add(mesh(new THREE.DodecahedronGeometry(0.55, 0), st, 0, 0.8, 0), mesh(new THREE.DodecahedronGeometry(0.3, 0), st, 0, 1.45, 0.15));
      body.add(mesh(new THREE.BoxGeometry(0.2, 0.05, 0.05), glow('#9fffb0', 1.8), 0, 1.5, 0.42));
      for (const s of [-1, 1]) { const a = limb(0.6, 0.13, 0.1, st, s * 0.6, 1.1, 0); a.add(mesh(new THREE.DodecahedronGeometry(0.2, 0), st, 0, -0.65, 0)); body.add(a); parts[s < 0 ? 'armL' : 'armR'] = a; }
      height = 1.9; break;
    }
    case 'draco': {
      const scale = mat('#1f9c96', { metal: 0.3 }), belly = mat('#bdf5e8'), fin = mat('#2ad1c9', { emissive: '#0d6b66', ei: 0.8 });
      for (let i = 0; i < 6; i++) {
        const seg = mesh(new THREE.SphereGeometry(0.7 - i * 0.08, 10, 8), i % 2 ? scale : belly, 0, 1.2 + Math.sin(i * 0.8) * 0.2, -i * 0.75);
        seg.scale.set(1, 0.85, 1.1);
        body.add(seg);
        if (i < 5) body.add(mesh(new THREE.ConeGeometry(0.15, 0.6, 4), fin, 0, 1.8 + Math.sin(i * 0.8) * 0.2 - i * 0.05, -i * 0.75));
      }
      const head = new THREE.Group(); head.position.set(0, 1.7, 0.9);
      head.add(mesh(new THREE.BoxGeometry(0.7, 0.5, 0.9), scale), mesh(new THREE.BoxGeometry(0.6, 0.18, 0.6), belly, 0, -0.3, 0.2));
      head.add(mesh(new THREE.ConeGeometry(0.08, 0.6, 5), mat('#e8fff8'), -0.25, 0.4, -0.2).rotateX(-0.7), mesh(new THREE.ConeGeometry(0.08, 0.6, 5), mat('#e8fff8'), 0.25, 0.4, -0.2).rotateX(-0.7));
      head.add(mesh(new THREE.SphereGeometry(0.08, 6, 5), glow('#aaffee', 2.5), -0.25, 0.1, 0.42), mesh(new THREE.SphereGeometry(0.08, 6, 5), glow('#aaffee', 2.5), 0.25, 0.1, 0.42));
      body.add(head); parts.head = head;
      const wl = new THREE.Group(); wl.position.set(-0.6, 1.6, -0.4); wl.add(mesh(new THREE.BoxGeometry(1.6, 0.04, 1.0), fin, -0.8, 0, 0));
      const wr = new THREE.Group(); wr.position.set(0.6, 1.6, -0.4); wr.add(mesh(new THREE.BoxGeometry(1.6, 0.04, 1.0), fin, 0.8, 0, 0));
      body.add(wl, wr); parts.wingL = wl; parts.wingR = wr;
      root.scale.setScalar(1.35);
      height = 3.4; break;
    }
    case 'colosso': {
      const voidm = mat('#3a1f5c', { rough: 0.6 }), cry = glow('#b57bff', 2.2), dark = mat('#1a0f2a');
      const torso = mesh(new THREE.DodecahedronGeometry(1.2, 0), voidm, 0, 2.2, 0); torso.scale.set(1.2, 1.1, 0.9); body.add(torso);
      for (let i = 0; i < 6; i++) body.add(mesh(new THREE.OctahedronGeometry(0.25, 0), cry, Math.cos(i) * 1.1, 2.6 + Math.sin(i * 2) * 0.4, Math.sin(i) * 0.6 + 0.3));
      const head = new THREE.Group(); head.position.set(0, 3.6, 0.3);
      head.add(mesh(new THREE.BoxGeometry(0.9, 0.7, 0.7), dark));
      head.add(mesh(new THREE.SphereGeometry(0.12, 6, 5), glow('#ff66ff', 3), -0.22, 0.05, 0.36), mesh(new THREE.SphereGeometry(0.12, 6, 5), glow('#ff66ff', 3), 0.22, 0.05, 0.36));
      head.add(mesh(new THREE.ConeGeometry(0.12, 0.8, 5), cry, -0.4, 0.5, 0).rotateZ(0.4), mesh(new THREE.ConeGeometry(0.12, 0.8, 5), cry, 0.4, 0.5, 0).rotateZ(-0.4));
      body.add(head); parts.head = head;
      for (const s of [-1, 1]) { const a = limb(1.8, 0.3, 0.2, voidm, s * 1.4, 2.9, 0); a.add(mesh(new THREE.DodecahedronGeometry(0.45, 0), dark, 0, -1.9, 0)); body.add(a); parts[s < 0 ? 'armL' : 'armR'] = a; }
      for (const s of [-1, 1]) body.add(limb(1.2, 0.35, 0.3, dark, s * 0.6, 1.3, 0));
      root.scale.setScalar(1.25);
      height = 5.2; break;
    }
    default:
      body.add(mesh(new THREE.SphereGeometry(0.5, 8, 6), mat('#888'), 0, 0.6, 0));
  }
  return { root, parts, height };
}

// ---------------------------------------------------------------- estruturas
export function buildStructure(kind, team, tier) {
  const root = new THREE.Group();
  const tc = new THREE.Color(TEAM_COLORS[team]);
  const stone = mat(team === 0 ? '#c9d2e3' : '#4a3a44', { rough: 0.8 });
  const stone2 = mat(team === 0 ? '#8e9bb8' : '#2e2228', { rough: 0.9 });
  const crystal = mat(tc.getStyle(), { emissive: tc.getStyle(), ei: 1.8, rough: 0.2 });
  const parts = {};
  if (kind === 'tower') {
    const base = new THREE.Group(), top = new THREE.Group();
    base.add(mesh(new THREE.CylinderGeometry(1.0, 1.25, 0.6, 8), stone2, 0, 0.3, 0));
    base.add(mesh(new THREE.CylinderGeometry(0.75, 0.95, 2.8, 8), stone, 0, 2.0, 0));
    top.add(mesh(new THREE.CylinderGeometry(1.0, 0.8, 0.5, 8), stone2, 0, 3.6, 0));
    for (let i = 0; i < 8; i++) top.add(mesh(new THREE.BoxGeometry(0.22, 0.35, 0.22), stone, Math.cos(i * Math.PI / 4) * 0.9, 4.0, Math.sin(i * Math.PI / 4) * 0.9));
    const gem = mesh(new THREE.OctahedronGeometry(0.5, 0), crystal, 0, 4.7, 0); gem.scale.y = 1.6;
    top.add(gem);
    const ringG = mesh(new THREE.TorusGeometry(0.75, 0.04, 6, 24), crystal, 0, 4.7, 0); ringG.rotation.x = Math.PI / 2; top.add(ringG);
    root.add(base, top);
    Object.assign(parts, { top, gem, ring: ringG });
    if (tier === 4) root.scale.setScalar(0.9);
    return { root, parts, height: 5.6 };
  }
  if (kind === 'inhib') {
    root.add(mesh(new THREE.CylinderGeometry(1.4, 1.7, 0.5, 10), stone2, 0, 0.25, 0));
    root.add(mesh(new THREE.TorusGeometry(1.25, 0.08, 6, 30), crystal, 0, 0.55, 0).rotateX(Math.PI / 2));
    const gem = mesh(new THREE.OctahedronGeometry(0.85, 0), crystal, 0, 2.0, 0); gem.scale.y = 1.4;
    root.add(gem);
    parts.gem = gem;
    return { root, parts, height: 3.4 };
  }
  if (kind === 'nexus') {
    root.add(mesh(new THREE.CylinderGeometry(2.6, 3.0, 0.7, 12), stone2, 0, 0.35, 0));
    root.add(mesh(new THREE.CylinderGeometry(1.8, 2.3, 0.8, 12), stone, 0, 1.0, 0));
    const gem = mesh(new THREE.IcosahedronGeometry(1.3, 0), crystal, 0, 3.2, 0); gem.scale.y = 1.5;
    root.add(gem);
    const rings = new THREE.Group(); rings.position.y = 3.2;
    for (let i = 0; i < 3; i++) { const r = mesh(new THREE.TorusGeometry(2.0 + i * 0.35, 0.06, 6, 40), crystal); r.rotation.x = Math.PI / 2 + i * 0.4; rings.add(r); }
    root.add(rings);
    Object.assign(parts, { gem, rings });
    return { root, parts, height: 5.6 };
  }
  if (kind === 'ward') {
    root.add(mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.8, 5), mat('#5a3d26'), 0, 0.4, 0));
    const eye = mesh(new THREE.OctahedronGeometry(0.18, 0), mat(tc.getStyle(), { emissive: '#ffe680', ei: 2 }), 0, 0.95, 0);
    root.add(eye);
    parts.gem = eye;
    return { root, parts, height: 1.2 };
  }
  return { root, parts, height: 1 };
}

// Ruína de estrutura destruída
export function buildRubble(kind, team) {
  const root = new THREE.Group();
  const stone2 = mat(team === 0 ? '#8e9bb8' : '#2e2228', { rough: 0.9 });
  const n = kind === 'nexus' ? 9 : 6, r = kind === 'nexus' ? 2.2 : 1.0;
  for (let i = 0; i < n; i++) {
    const m = mesh(new THREE.DodecahedronGeometry(0.25 + Math.random() * 0.3, 0), stone2, Math.cos(i * 2.4) * r * Math.random(), 0.2, Math.sin(i * 2.4) * r * Math.random());
    m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    root.add(m);
  }
  root.add(mesh(new THREE.CylinderGeometry(r, r * 1.2, 0.35, 8), stone2, 0, 0.17, 0));
  return root;
}
