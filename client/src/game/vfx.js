// =============================================================
//  Efeitos visuais: projéteis, áreas, raios, partículas e números
// =============================================================
import * as THREE from 'three';
import { CHAMPIONS } from '@shared/champions.js';
import { MONSTERS } from '@shared/units.js';
import { TEAM_CSS } from '@shared/constants.js';
import { K } from './entities.js';

const S = 0.01;

function spriteTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.7)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}

class Particles {
  constructor(scene, max = 4000) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.base = new Float32Array(max * 3);
    this.grav = new Float32Array(max);
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.geo = g;
    const m = new THREE.PointsMaterial({ size: 0.42, map: spriteTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    scene.add(this.points);
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -999;
  }
  emit(x, y, z, color, n = 10, speed = 3, life = 0.7, gravity = 0, spread = 1) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (this.next + 1) % this.max;
      this.pos[i * 3] = x + (Math.random() - 0.5) * 0.2 * spread;
      this.pos[i * 3 + 1] = y + (Math.random() - 0.5) * 0.2 * spread;
      this.pos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.2 * spread;
      const a = Math.random() * Math.PI * 2, b = (Math.random() - 0.3) * Math.PI;
      const s = speed * (0.4 + Math.random() * 0.6);
      this.vel[i * 3] = Math.cos(a) * Math.cos(b) * s;
      this.vel[i * 3 + 1] = Math.abs(Math.sin(b)) * s * 0.8 + 0.5;
      this.vel[i * 3 + 2] = Math.sin(a) * Math.cos(b) * s;
      this.life[i] = this.maxLife[i] = life * (0.6 + Math.random() * 0.6);
      this.base[i * 3] = c.r; this.base[i * 3 + 1] = c.g; this.base[i * 3 + 2] = c.b;
      this.grav[i] = gravity;
    }
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -999; continue; }
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const k = this.life[i] / this.maxLife[i];
      this.col[i * 3] = this.base[i * 3] * k;
      this.col[i * 3 + 1] = this.base[i * 3 + 1] * k;
      this.col[i * 3 + 2] = this.base[i * 3 + 2] * k;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
}

function styleColor(st, team) {
  if (!st) return TEAM_CSS[team] || '#fff';
  const [who] = st.split('_');
  if (CHAMPIONS[who]) return CHAMPIONS[who].color;
  if (st.startsWith('minion')) return team === 0 ? '#7fb6ff' : '#ff8a94';
  if (st.startsWith('monster')) { const k = st.slice(8); return MONSTERS[k]?.color || '#e8c547'; }
  if (st === 'tower') return team === 0 ? '#8fd0ff' : '#ff7a8a';
  if (st === 'fountain') return '#ffffff';
  const map = { lampejo: '#fff6b0', curar: '#7dff8a', impeto: '#9fd4ff', barreira: '#fff1a8', incendiar: '#ff6a2a', punir: '#ffd36b', purificar: '#ffffff' };
  return map[st] || '#ffffff';
}

export class Vfx {
  constructor(scene, world, entities, myTeam) {
    this.scene = scene;
    this.world = world;
    this.ents = entities;
    this.myTeam = myTeam;
    this.particles = new Particles(scene);
    this.items = [];
    this.projs = new Map();
    this.texts = [];
    this.attached = new Map();
    this.sphereGeo = new THREE.SphereGeometry(1, 10, 8);
    this.ringGeo = new THREE.RingGeometry(0.92, 1, 48);
    this.discGeo = new THREE.CircleGeometry(1, 48);
    this.planeGeo = new THREE.PlaneGeometry(1, 1);
    this.planeGeo.rotateX(-Math.PI / 2);
    this.planeGeo.translate(0, 0, 0.5);
  }

  h(x, y) { return Math.max(-0.2, this.world.heightAt(x * S, y * S)); }
  basicMat(color, opacity = 0.5, additive = false) {
    return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  }
  add(obj, life, update) {
    this.scene.add(obj);
    this.items.push({ obj, life, t: 0, update });
  }
  entPos(id) {
    const e = this.ents.ents.get(id);
    return e ? [e.x, e.y, e] : null;
  }

  // ------------------------------------------------------------ eventos do servidor
  handle(ev) {
    switch (ev.e) {
      case 'proj': this.spawnProjectile(ev); break;
      case 'projEnd': this.endProjectile(ev); break;
      case 'area': this.area(ev); break;
      case 'line': this.line(ev); break;
      case 'cone': this.cone(ev); break;
      case 'tgt': this.beam(ev); break;
      case 'blink': {
        const c = styleColor(ev.st, this.myTeam);
        this.particles.emit(ev.x0 * S, this.h(ev.x0, ev.y0) + 1, ev.y0 * S, c, 24, 3, 0.6);
        this.particles.emit(ev.x * S, this.h(ev.x, ev.y) + 1, ev.y * S, c, 24, 3, 0.6);
        break;
      }
      case 'dash': case 'leap': {
        const p = this.entPos(ev.id);
        if (p) this.particles.emit(p[0] * S, this.h(p[0], p[1]) + 0.8, p[1] * S, styleColor(ev.st, this.myTeam), 16, 2.5, 0.5);
        break;
      }
      case 'buffcast': case 'spellfx': {
        const p = this.entPos(ev.id);
        if (p) {
          const c = styleColor(ev.st, p[2].team);
          this.particles.emit(p[0] * S, this.h(p[0], p[1]) + 1, p[1] * S, c, 26, 2.2, 0.8, -1.5);
          this.ringBurst(p[0], p[1], 120, c, 0.5);
        }
        break;
      }
      case 'global': {
        const p = this.entPos(ev.id);
        if (p) this.particles.emit(p[0] * S, this.h(p[0], p[1]) + 1.5, p[1] * S, styleColor(ev.st, 0), 60, 5, 1.2, -2);
        break;
      }
      case 'lvl': {
        const p = this.entPos(ev.id);
        if (p) { this.ringBurst(p[0], p[1], 160, '#ffd36b', 0.9, true); this.particles.emit(p[0] * S, this.h(p[0], p[1]) + 0.3, p[1] * S, '#ffd36b', 30, 2, 1.0, -3); }
        break;
      }
      case 'death': {
        const p = this.entPos(ev.id);
        if (p) {
          const e = p[2];
          const big = e.kind === K.TOWER || e.kind === K.INHIB || e.kind === K.NEXUS;
          this.particles.emit(p[0] * S, this.h(p[0], p[1]) + (big ? 3 : 1), p[1] * S, big ? TEAM_CSS[e.team] : '#ffffff', big ? 120 : 14, big ? 6 : 2, big ? 1.6 : 0.6, 4, big ? 6 : 1);
        }
        break;
      }
      case 'dmg': this.damageNumber(ev); break;
      case 'gold': {
        const p = this.entPos(ev.id);
        if (p) this.texts.push({ x: p[0], y: p[1], z: 1.4, text: `+${ev.a}`, color: '#ffd36b', size: 15, t: 0, life: 1.1, icon: '🪙' });
        break;
      }
      case 'plate': {
        const p = this.entPos(ev.id);
        if (p) this.particles.emit(p[0] * S, this.h(p[0], p[1]) + 2, p[1] * S, '#ffd36b', 30, 3, 1, 5, 3);
        break;
      }
      case 'cc': break;
    }
  }

  spawnProjectile(ev) {
    const color = styleColor(ev.st, ev.tm);
    const isSkill = ev.dx !== undefined;
    let size = 0.16;
    if (isSkill) size = Math.max(0.2, Math.min(0.9, (ev.w || 60) / 160));
    if (ev.st === 'tower') size = 0.35;
    if (ev.st && ev.st.startsWith('minion')) size = 0.11;
    if (ev.st === 'monster_draco' || ev.st === 'monster_colosso') size = 0.45;
    const m = new THREE.Mesh(this.sphereGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.scale.setScalar(size);
    if (isSkill && ev.st === 'nara_R') m.scale.set(size * 0.6, size * 0.6, size * 2.4);
    if (isSkill && (ev.st === 'nara_Q' || ev.st === 'ravok_E')) m.scale.set(size * 0.5, size * 0.5, size * 2.2);
    if (isSkill && ev.st === 'ventania_Q') m.scale.set(size * 1.4, size * 0.18, size * 0.6);
    const src = this.ents.ents.get(ev.id) ? null : null;
    void src;
    const start = { x: ev.x, y: ev.y };
    const sh = isSkill ? 1.0 : (ev.st === 'tower' ? 4.6 : 1.1);
    m.position.set(ev.x * S, this.h(ev.x, ev.y) + sh, ev.y * S);
    if (isSkill) m.lookAt(m.position.x + ev.dx, m.position.y, m.position.z + ev.dy);
    this.scene.add(m);
    this.projs.set(ev.id, { m, ev, start, t: 0, color, isSkill, sh, traveled: 0, cx: ev.x, cy: ev.y });
  }

  endProjectile(ev) {
    const p = this.projs.get(ev.id);
    if (!p) return;
    this.particles.emit(p.m.position.x, p.m.position.y, p.m.position.z, p.color, p.isSkill ? 18 : 5, p.isSkill ? 3 : 1.5, 0.45);
    this.scene.remove(p.m);
    p.m.material.dispose();
    this.projs.delete(ev.id);
  }

  updateProjectiles(dt) {
    for (const [id, p] of this.projs) {
      p.t += dt;
      const ev = p.ev;
      if (p.isSkill) {
        const d = Math.min(ev.r, ev.sp * p.t);
        p.cx = ev.x + ev.dx * d; p.cy = ev.y + ev.dy * d;
        p.m.position.set(p.cx * S, this.h(p.cx, p.cy) + p.sh, p.cy * S);
        if (Math.random() < 0.9) this.particles.emit(p.m.position.x, p.m.position.y, p.m.position.z, p.color, 1, 0.4, 0.35);
        if (d >= ev.r || p.t > 5) { this.scene.remove(p.m); p.m.material.dispose(); this.projs.delete(id); }
      } else {
        const tgt = this.ents.ents.get(ev.tid);
        if (!tgt) { this.scene.remove(p.m); p.m.material.dispose(); this.projs.delete(id); continue; }
        const dx = tgt.x - p.cx, dy = tgt.y - p.cy, d = Math.hypot(dx, dy);
        const step = ev.sp * dt;
        if (d <= step) { this.scene.remove(p.m); p.m.material.dispose(); this.projs.delete(id); this.particles.emit(tgt.x * S, this.h(tgt.x, tgt.y) + 1, tgt.y * S, p.color, 4, 1.2, 0.3); continue; }
        p.cx += dx / d * step; p.cy += dy / d * step;
        const th = (tgt.model.height || 1.5) * 0.55;
        const y = this.h(p.cx, p.cy) + th + (p.sh - th) * Math.min(1, d / 600);
        p.m.position.set(p.cx * S, y, p.cy * S);
        if (ev.st === 'tower' || (ev.st && ev.st.startsWith('monster_'))) this.particles.emit(p.m.position.x, p.m.position.y, p.m.position.z, p.color, 1, 0.3, 0.3);
      }
    }
  }

  ringBurst(x, y, r, color, life = 0.5, rise = false) {
    const m = new THREE.Mesh(this.ringGeo, this.basicMat(color, 0.9, true));
    m.rotation.x = -Math.PI / 2;
    const base = this.h(x, y) + 0.06;
    m.position.set(x * S, base, y * S);
    this.add(m, life, (it, k) => {
      const s = r * S * (0.4 + k * 1.2);
      m.scale.setScalar(s);
      m.material.opacity = 0.9 * (1 - k);
      if (rise) m.position.y = base + k * 1.5;
    });
  }

  area(ev) {
    const color = styleColor(ev.st, ev.tm);
    const enemy = ev.tm !== this.myTeam;
    const warnColor = enemy ? '#ff4d5e' : color;
    const r = ev.r * S;
    const follow = ev.follow;
    const posOf = () => {
      if (follow) { const p = this.entPos(follow); if (p) return [p[0], p[1]]; }
      return [ev.x, ev.y];
    };
    const delay = ev.d || 0;
    if (delay > 0.05) {
      const ring = new THREE.Mesh(this.ringGeo, this.basicMat(warnColor, 0.8));
      ring.rotation.x = -Math.PI / 2;
      const disc = new THREE.Mesh(this.discGeo, this.basicMat(warnColor, 0.15));
      disc.rotation.x = -Math.PI / 2;
      const g = new THREE.Group(); g.add(ring, disc);
      this.add(g, delay, (it, k) => {
        const [x, y] = posOf();
        g.position.set(x * S, this.h(x, y) + 0.08, y * S);
        ring.scale.setScalar(r);
        disc.scale.setScalar(r * k);
        disc.material.opacity = 0.12 + 0.2 * k;
      });
    }
    setTimeout(() => {
      const [x, y] = posOf();
      const flash = new THREE.Mesh(this.discGeo, this.basicMat(color, 0.6, true));
      flash.rotation.x = -Math.PI / 2;
      flash.position.set(x * S, this.h(x, y) + 0.1, y * S);
      this.add(flash, 0.45, (it, k) => { flash.scale.setScalar(r * (0.6 + 0.5 * k)); flash.material.opacity = 0.6 * (1 - k); });
      const n = Math.min(70, 14 + ev.r / 8);
      for (let i = 0; i < 3; i++) this.particles.emit(x * S, this.h(x, y) + 0.3, y * S, color, n / 3, 2 + r * 1.2, 0.7, 3, r * 4);
      // pilar de luz para meteoros/estrelas
      if (ev.st === 'brasa_R' || ev.st === 'lumen_E' || ev.st === 'boreal_R') {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.4, r * 0.7, 8, 16, 1, true), this.basicMat(color, 0.5, true));
        pillar.position.set(x * S, this.h(x, y) + 4, y * S);
        this.add(pillar, 0.5, (it, k) => { pillar.material.opacity = 0.5 * (1 - k); pillar.scale.x = pillar.scale.z = 1 - k * 0.7; });
      }
      if (ev.dur) {
        const zone = new THREE.Mesh(this.discGeo, this.basicMat(color, 0.25, true));
        zone.rotation.x = -Math.PI / 2;
        zone.position.set(x * S, this.h(x, y) + 0.07, y * S);
        zone.scale.setScalar(r);
        const zr = new THREE.Mesh(this.ringGeo, this.basicMat(color, 0.7, true));
        zr.rotation.x = -Math.PI / 2;
        zr.position.copy(zone.position);
        zr.scale.setScalar(r);
        this.add(zone, ev.dur, (it, k) => {
          zone.material.opacity = 0.2 + Math.sin(it.t * 8) * 0.06;
          zr.rotation.z += 0.03;
          if (Math.random() < 0.6) {
            const a = Math.random() * Math.PI * 2, rr = Math.random() * r;
            this.particles.emit(x * S + Math.cos(a) * rr, this.h(x, y) + 0.2, y * S + Math.sin(a) * rr, color, 1, 1.2, 0.6, -1);
          }
        });
        this.scene.add(zr);
        setTimeout(() => { this.scene.remove(zr); this.free(zr); }, ev.dur * 1000);
      }
    }, delay * 1000);
  }

  line(ev) {
    const color = styleColor(ev.st, ev.tm);
    const enemy = ev.tm !== this.myTeam;
    const dx = ev.x1 - ev.x0, dy = ev.y1 - ev.y0;
    const len = Math.hypot(dx, dy) * S, w = ev.w * S;
    const ang = Math.atan2(dx, dy);
    const mk = (c, o, add) => {
      const m = new THREE.Mesh(this.planeGeo, this.basicMat(c, o, add));
      m.position.set(ev.x0 * S, this.h(ev.x0, ev.y0) + 0.12, ev.y0 * S);
      m.rotation.y = ang;
      m.scale.set(w, 1, len);
      return m;
    };
    const d = ev.d || 0;
    if (d > 0.05) {
      const warn = mk(enemy ? '#ff4d5e' : color, 0.18, false);
      this.add(warn, d, (it, k) => { warn.material.opacity = 0.12 + 0.22 * k; });
    }
    setTimeout(() => {
      const beam = mk(color, 0.95, true);
      beam.position.y += 0.9;
      const core = mk('#ffffff', 0.9, true);
      core.position.y += 0.92;
      core.scale.x = w * 0.35;
      this.add(beam, 0.35, (it, k) => { beam.material.opacity = 0.95 * (1 - k); beam.scale.x = w * (1 + k); });
      this.add(core, 0.25, (it, k) => { core.material.opacity = 0.9 * (1 - k); });
      const steps = Math.min(30, len * 2);
      for (let i = 0; i < steps; i++) {
        const t = i / steps;
        this.particles.emit((ev.x0 + dx * t) * S, this.h(ev.x0 + dx * t, ev.y0 + dy * t) + 0.9, (ev.y0 + dy * t) * S, color, 2, 1.5, 0.5);
      }
    }, d * 1000);
  }

  cone(ev) {
    const color = styleColor(ev.st, ev.tm);
    const half = ev.ang * Math.PI / 180 / 2;
    const geo = new THREE.CircleGeometry(ev.r * S, 24, -half, half * 2);
    const m = new THREE.Mesh(geo, this.basicMat(color, 0.6, true));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -ev.a;
    m.position.set(ev.x * S, this.h(ev.x, ev.y) + 0.5, ev.y * S);
    this.add(m, 0.3, (it, k) => { m.material.opacity = 0.6 * (1 - k); });
    for (let i = 0; i < 25; i++) {
      const a = ev.a + (Math.random() - 0.5) * half * 2, rr = Math.random() * ev.r;
      const x = ev.x + Math.cos(a) * rr, y = ev.y + Math.sin(a) * rr;
      this.particles.emit(x * S, this.h(x, y) + 0.8, y * S, color, 1, 2, 0.4);
    }
  }

  beam(ev) {
    const a = this.entPos(ev.id), b = this.entPos(ev.tid);
    if (!a || !b) return;
    const color = styleColor(ev.st, ev.tm);
    const p0 = new THREE.Vector3(a[0] * S, this.h(a[0], a[1]) + 1.2, a[1] * S);
    const p1 = new THREE.Vector3(b[0] * S, this.h(b[0], b[1]) + 1.0, b[1] * S);
    const len = p0.distanceTo(p1);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6, 1, true), this.basicMat(color, 0.9, true));
    m.position.copy(p0).lerp(p1, 0.5);
    m.scale.set(1, len, 1);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
    this.add(m, 0.25, (it, k) => { m.material.opacity = 0.9 * (1 - k); });
    this.particles.emit(p1.x, p1.y, p1.z, color, 18, 2.5, 0.5);
  }

  damageNumber(ev) {
    const p = this.entPos(ev.id);
    if (!p) return;
    const e = p[2];
    const myId = this.ents.myId;
    const byMe = ev.s === myId;
    const onMe = ev.id === myId;
    const heal = ev.k === 3;
    if (heal && ev.a < 5) return;
    if (!byMe && !onMe && !heal && e.kind !== K.CHAMP) return;
    // cores: físico (laranja claro), mágico (roxo), verdadeiro (branco), cura (verde), crítico (laranja forte)
    const colors = ['#ffcf8a', '#d6aaff', '#ffffff', '#6dff7f', '#ff7b2a'];
    let color = colors[ev.k] || '#fff';
    let size, alpha = 1, life = 1.15;
    if (heal) size = onMe ? 22 : 18;
    else if (onMe) { size = 22; color = '#ff4d4d'; }
    else if (byMe) size = e.kind === K.CHAMP ? 26 : 18;
    else { size = 16; alpha = 0.7; }
    if (ev.k === 4) { size += 10; life = 1.3; }
    const text = heal ? `+${ev.a}` : ev.k === 4 ? `${ev.a}!` : `${ev.a}`;
    this.texts.push({
      x: p[0] + (Math.random() - 0.5) * 70, y: p[1], z: (e.model.height || 1.5) + 0.35,
      vx: (Math.random() - 0.5) * 0.8, text, color, size, alpha, t: 0, life, crit: ev.k === 4,
    });
    if (this.texts.length > 90) this.texts.shift();
  }

  clickMarker(x, y, attack = false) {
    const c = attack ? '#ff3b4b' : '#4dff7a';
    if (!this.chevronGeo) {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.lineTo(0.6, 0.42); sh.lineTo(0.42, 0); sh.lineTo(0.6, -0.42); sh.lineTo(0, 0);
      this.chevronGeo = new THREE.ShapeGeometry(sh);
      this.markerRingGeo = new THREE.RingGeometry(0.5, 0.74, 40);
    }
    const mk = (geo) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 1, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
      m.renderOrder = 10;
      return m;
    };
    const g = new THREE.Group();
    const flat = new THREE.Group();
    flat.rotation.x = -Math.PI / 2;
    g.add(flat);
    const ring = mk(this.markerRingGeo);
    flat.add(ring);
    const arrows = [];
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const ar = mk(this.chevronGeo);
      ar.rotation.z = a;
      ar.userData.a = a;
      flat.add(ar);
      arrows.push(ar);
    }
    g.position.set(x * S, this.h(x, y) + 0.1, y * S);
    this.scene.add(g);
    this.items.push({
      obj: g, life: 0.6, t: 0,
      update: (it, k) => {
        const e = 1 - Math.pow(1 - k, 2);
        ring.scale.setScalar(1.35 - e * 0.75);
        const r = 1.7 - e * 1.05;
        for (const ar of arrows) ar.position.set(Math.cos(ar.userData.a) * r, Math.sin(ar.userData.a) * r, 0);
        const o = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
        ring.material.opacity = o; for (const ar of arrows) ar.material.opacity = o;
      },
    });
  }

  pingMarker(x, y, color = '#ffd36b') {
    for (let i = 0; i < 3; i++) {
      setTimeout(() => this.ringBurst(x, y, 260, color, 0.8, false), i * 220);
    }
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 6, 8, 1, true), this.basicMat(color, 0.7, true));
    pillar.position.set(x * S, this.h(x, y) + 3, y * S);
    this.add(pillar, 1.6, (it, k) => { pillar.material.opacity = 0.7 * (1 - k); });
  }

  // ------------------------------------------------------------ efeitos presos às unidades
  updateAttached(dt, time) {
    for (const e of this.ents.ents.values()) {
      const want = {
        recall: !!(e.flags & 16),
        stun: !!(e.flags & 1) && !(e.flags & 32),
        root: !!(e.flags & 2),
        colosso: !!(e.flags & 1024),
      };
      let fx = this.attached.get(e.id);
      for (const [k, on] of Object.entries(want)) {
        const has = fx && fx[k];
        if (on && !has) {
          fx = fx || {};
          fx[k] = this.makeAttached(k, e);
          this.scene.add(fx[k]);
          this.attached.set(e.id, fx);
        } else if (!on && has) {
          this.scene.remove(fx[k]);
          this.free(fx[k]);
          delete fx[k];
        }
      }
      if (fx) {
        const visible = e.model.root.visible && !e.dying;
        const x = e.x * S, z = e.y * S, y = this.h(e.x, e.y);
        for (const [k, o] of Object.entries(fx)) {
          o.visible = visible;
          o.position.set(x, y, z);
          if (k === 'stun') { o.position.y = y + (e.model.height || 2) + 0.35; o.rotation.y += dt * 4; }
          if (k === 'recall') {
            o.children[0].material.opacity = 0.25 + Math.sin(time * 6) * 0.1;
            if (Math.random() < 0.5) this.particles.emit(x + (Math.random() - 0.5), y + 0.2, z + (Math.random() - 0.5), '#7fc8ff', 1, 1.2, 1.0, -2);
          }
          if (k === 'colosso') o.rotation.z += dt;
        }
      }
      // rastro durante avanços
      if (e.flags & 8192 && Math.random() < 0.8) {
        const c = e.kind === K.CHAMP ? (CHAMPIONS[e.typeKey]?.color || '#fff') : '#fff';
        this.particles.emit(e.x * S, this.h(e.x, e.y) + 0.8, e.y * S, c, 2, 0.6, 0.4);
      }
    }
    for (const [id, fx] of this.attached) {
      if (!this.ents.ents.has(id)) { for (const o of Object.values(fx)) { this.scene.remove(o); this.free(o); } this.attached.delete(id); }
    }
  }

  makeAttached(kind, e) {
    const g = new THREE.Group();
    if (kind === 'recall') {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 4, 20, 1, true), this.basicMat('#7fc8ff', 0.3, true));
      col.position.y = 2;
      const ring = new THREE.Mesh(this.ringGeo, this.basicMat('#9fd8ff', 0.8, true));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; ring.scale.setScalar(1);
      g.add(col, ring);
    } else if (kind === 'stun') {
      for (let i = 0; i < 3; i++) {
        const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), new THREE.MeshBasicMaterial({ color: '#ffe066' }));
        s.position.set(Math.cos(i * 2.09) * 0.35, 0, Math.sin(i * 2.09) * 0.35);
        g.add(s);
      }
    } else if (kind === 'root') {
      const r = new THREE.Mesh(this.ringGeo, this.basicMat('#5fe07a', 0.8, true));
      r.rotation.x = -Math.PI / 2; r.position.y = 0.1; r.scale.setScalar(0.7);
      g.add(r);
    } else if (kind === 'colosso') {
      const r = new THREE.Mesh(this.ringGeo, this.basicMat('#b57bff', 0.6, true));
      r.rotation.x = -Math.PI / 2; r.position.y = 0.06; r.scale.setScalar(0.95);
      g.add(r);
    }
    return g;
  }

  free(obj) {
    const shared = new Set([this.sphereGeo, this.ringGeo, this.discGeo, this.planeGeo, this.chevronGeo, this.markerRingGeo]);
    obj.traverse(o => {
      if (!o.isMesh) return;
      if (!shared.has(o.geometry)) o.geometry.dispose();
      if (o.material && !o.material.userData.cached) o.material.dispose();
    });
  }

  // ------------------------------------------------------------ quadro
  update(dt, time) {
    this.updateProjectiles(dt);
    this.updateAttached(dt, time);
    this.particles.update(dt);
    const keep = [];
    for (const it of this.items) {
      it.t += dt;
      const k = Math.min(1, it.t / it.life);
      if (it.update) it.update(it, k);
      if (it.t >= it.life) { this.scene.remove(it.obj); this.free(it.obj); }
      else keep.push(it);
    }
    this.items = keep;
    for (const t of this.texts) t.t += dt;
    this.texts = this.texts.filter(t => t.t < t.life);
  }

  drawTexts(ctx, camera, w, h) {
    const v = new THREE.Vector3();
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const t of this.texts) {
      const k = t.t / t.life;
      const rise = (1 - Math.pow(1 - k, 2)) * 1.3;
      v.set((t.x + (t.vx || 0) * k * 100) * S, this.h(t.x, t.y) + t.z + rise, t.y * S);
      v.project(camera);
      if (v.z > 1) continue;
      const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h;
      // "pula" ao aparecer e encolhe um pouco no fim
      const pop = k < 0.1 ? 1.55 - k * 5.5 : k > 0.75 ? 1 - (k - 0.75) * 0.6 : 1;
      const size = Math.round(t.size * pop * (t.crit ? 1 : 1));
      ctx.globalAlpha = (k > 0.7 ? (1 - k) / 0.3 : 1) * (t.alpha ?? 1);
      ctx.font = `900 ${size}px Inter, "Arial Black", sans-serif`;
      ctx.lineWidth = Math.max(3, size * 0.22);
      ctx.strokeStyle = 'rgba(0,0,0,0.92)';
      ctx.strokeText(t.text, x, y);
      if (t.crit) { ctx.shadowColor = 'rgba(255,120,40,0.9)'; ctx.shadowBlur = 12; }
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, x, y);
      ctx.shadowBlur = 0;
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}
