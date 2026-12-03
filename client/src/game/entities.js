// =============================================================
//  Entidades no cliente: interpolação, animação e barras de vida
// =============================================================
import * as THREE from 'three';
import { buildChampion, buildMinion, buildMonster, buildStructure, buildRubble, mat } from './models.js';
import { CHAMPIONS } from '@shared/champions.js';

export const K = { CHAMP: 1, MINION: 2, TOWER: 3, INHIB: 4, NEXUS: 5, MONSTER: 6, WARD: 7 };
const S = 0.01;
const INTERP = 0.1;

export class EntityManager {
  constructor(scene, world, myTeam, myId) {
    this.scene = scene;
    this.world = world;
    this.myTeam = myTeam;
    this.myId = myId;
    this.ents = new Map();
    this.serverTime = 0;
    this.recvAt = 0;
    this.clockOffset = null;
    this.tmpV = new THREE.Vector3();
  }

  // ------------------------------------------------------------ rede
  applySnapshot(snap) {
    const now = performance.now() / 1000;
    const off = now - snap.tm;
    // estimativa suave do relógio do servidor
    if (this.clockOffset === null || Math.abs(off - this.clockOffset) > 0.5) this.clockOffset = off;
    else this.clockOffset = this.clockOffset * 0.95 + off * 0.05;
    this.serverTime = snap.tm;
    if (snap.m) for (const m of snap.m) this.applyMeta(m);
    for (const s of snap.u) {
      const e = this.ents.get(s[0]);
      if (!e) continue;
      const st = { t: snap.tm, x: s[1], y: s[2], hp: s[3], mp: s[4], sh: s[5], f: s[6] / 255 * Math.PI * 2, flags: s[7] };
      if (!e.buf.length || e.removed) { e.x = st.x; e.y = st.y; e.facing = st.f; e.removed = false; e.model.root.visible = true; }
      // teleporte (lampejo, retorno): sem interpolação
      const last = e.buf[e.buf.length - 1];
      if (last && Math.hypot(last.x - st.x, last.y - st.y) > 700) e.buf.length = 0;
      e.buf.push(st);
      if (e.buf.length > 12) e.buf.shift();
      e.hp = st.hp; e.mp = st.mp; e.sh = st.sh; e.flags = st.flags;
      e.lastSeen = now;
    }
    if (snap.r) for (const id of snap.r) this.remove(id);
  }

  applyMeta([id, kind, team, typeKey, name, maxHp, maxMp, level, radius, extra]) {
    let e = this.ents.get(id);
    if (e && (e.kind !== kind || e.typeKey !== typeKey)) { this.dispose(e); e = null; }
    if (!e) {
      e = { id, kind, team, typeKey, name, buf: [], x: 0, y: 0, hp: maxHp, mp: maxMp, sh: 0, flags: 0, facing: 0, anim: { walk: 0, atk: 0, cast: 0, hit: 0 }, extra };
      e.model = this.buildModel(e);
      this.scene.add(e.model.root);
      this.ents.set(id, e);
    }
    const lvlUp = e.level && level > e.level;
    Object.assign(e, { team, name, maxHp, maxMp, level, radius });
    return lvlUp;
  }

  buildModel(e) {
    let m;
    switch (e.kind) {
      case K.CHAMP: m = buildChampion(e.typeKey, e.team); break;
      case K.MINION: m = buildMinion(e.typeKey, e.team); break;
      case K.MONSTER: m = buildMonster(e.typeKey); break;
      case K.TOWER: m = buildStructure('tower', e.team, Number(e.typeKey.slice(1))); break;
      case K.INHIB: m = buildStructure('inhib', e.team); break;
      case K.NEXUS: m = buildStructure('nexus', e.team); break;
      case K.WARD: m = buildStructure('ward', e.team); break;
      default: m = buildMonster('x');
    }
    m.root.traverse(o => { if (o.isMesh) o.userData.entId = e.id; });
    return m;
  }

  remove(id) {
    const e = this.ents.get(id);
    if (!e) return;
    if (e.dying) return; // animação de morte em andamento
    this.dispose(e);
  }

  dispose(e) {
    this.scene.remove(e.model.root);
    if (!e.model.shared) {
      e.model.root.traverse(o => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        if (!o.material.userData.cached) o.material.dispose();
      });
    } else if (e.ownMats) {
      e.model.root.traverse(o => { if (o.isMesh && !o.material.userData.cached) o.material.dispose(); });
    }
    if (e.rubble) this.scene.remove(e.rubble);
    if (e.fx) for (const f of Object.values(e.fx)) this.scene.remove(f);
    this.ents.delete(e.id);
  }

  onDeath(id) {
    const e = this.ents.get(id);
    if (!e) return;
    if (e.kind === K.TOWER || e.kind === K.INHIB || e.kind === K.NEXUS) return;
    e.dying = performance.now() / 1000;
  }

  onAttack(id) { const e = this.ents.get(id); if (e) e.anim.atk = 0.35; }
  onCast(id) { const e = this.ents.get(id); if (e) e.anim.cast = 0.45; }

  // ------------------------------------------------------------ quadro
  renderTime() {
    if (this.clockOffset === null) return 0;
    return performance.now() / 1000 - this.clockOffset - INTERP;
  }

  update(dt, time) {
    const rt = this.renderTime();
    const now = performance.now() / 1000;
    for (const e of [...this.ents.values()]) {
      // interpolação
      const b = e.buf;
      if (b.length) {
        let a = b[0], c = b[b.length - 1];
        if (rt <= a.t) { e.x = a.x; e.y = a.y; }
        else if (rt >= c.t) { e.x = c.x; e.y = c.y; }
        else {
          for (let i = 0; i < b.length - 1; i++) if (b[i].t <= rt && b[i + 1].t >= rt) { a = b[i]; c = b[i + 1]; break; }
          const k = (rt - a.t) / Math.max(0.001, c.t - a.t);
          e.x = a.x + (c.x - a.x) * k; e.y = a.y + (c.y - a.y) * k;
        }
        const targetF = c.f;
        let df = targetF - e.facing;
        while (df > Math.PI) df -= Math.PI * 2;
        while (df < -Math.PI) df += Math.PI * 2;
        e.facing += df * Math.min(1, dt * 14);
      }
      // velocidade aparente
      const vx = (e.x - (e.px ?? e.x)), vy = (e.y - (e.py ?? e.y));
      e.speed = Math.hypot(vx, vy) / Math.max(dt, 0.001);
      e.px = e.x; e.py = e.y;
      this.animate(e, dt, time, now);
    }
  }

  animate(e, dt, time, now) {
    const m = e.model;
    const root = m.root;
    const wx = e.x * S, wz = e.y * S;
    let gy = this.world.heightAt(wx, wz);
    if (gy < -0.2) gy = -0.2;
    root.position.set(wx, gy, wz);
    const p = m.parts;
    const isStruct = e.kind === K.TOWER || e.kind === K.INHIB || e.kind === K.NEXUS;
    if (isStruct) {
      const dead = (e.flags & 512) && e.hp <= 0;
      if (dead && !e.rubble) {
        e.rubble = buildRubble(e.kind === K.NEXUS ? 'nexus' : 'tower', e.team);
        e.rubble.position.copy(root.position);
        this.scene.add(e.rubble);
      }
      if (e.rubble) e.rubble.visible = dead;
      root.visible = !dead;
      if (p.gem) { p.gem.rotation.y += dt * 0.8; p.gem.position.y += Math.sin(time * 2 + e.id) * 0.002; }
      if (p.rings) { p.rings.rotation.y += dt * 0.4; p.rings.rotation.z = Math.sin(time * 0.5) * 0.2; }
      if (p.ring) p.ring.rotation.z += dt;
      return;
    }
    if (e.kind === K.WARD) { if (p.gem) p.gem.rotation.y += dt * 2; return; }
    root.rotation.y = Math.PI / 2 - e.facing;

    // morte
    if (e.dying) {
      const t = now - e.dying;
      if (p.body) { p.body.rotation.x = Math.min(Math.PI / 2, t * 4) * 0.9; p.body.position.y = -t * 0.6; }
      if (t > 1.3) { e.dying = 0; this.dispose(e); }
      return;
    }

    const moving = e.speed > 40;
    const a = e.anim;
    a.atk = Math.max(0, a.atk - dt);
    a.cast = Math.max(0, a.cast - dt);
    if (moving) a.walk += dt * (e.kind === K.MINION ? 11 : 9);
    const sw = moving ? Math.sin(a.walk) : 0;
    const air = e.flags & 32;
    let lift = air ? 0.9 + Math.sin(time * 10) * 0.08 : 0;
    if (m.float) lift += 0.25 + Math.sin(time * 2.2 + e.id) * 0.1;
    if (p.body) {
      p.body.position.y = lift + (moving ? Math.abs(sw) * 0.06 : Math.sin(time * 2 + e.id) * 0.02);
      p.body.rotation.x = moving ? 0.08 : 0;
    }
    if (p.legL) { p.legL.rotation.x = sw * 0.7; }
    if (p.legR) { p.legR.rotation.x = -sw * 0.7; }
    let armL = moving ? -sw * 0.5 : Math.sin(time * 1.5 + e.id) * 0.05;
    let armR = moving ? sw * 0.5 : -Math.sin(time * 1.5 + e.id) * 0.05;
    if (a.atk > 0) {
      const k = a.atk / 0.35;
      armR = -2.2 * Math.sin(k * Math.PI);
      if (p.body) p.body.rotation.x = 0.25 * Math.sin(k * Math.PI);
    }
    if (a.cast > 0) {
      const k = Math.sin((a.cast / 0.45) * Math.PI);
      armL = -2.6 * k; armR = -2.6 * k;
    }
    if (p.armL) p.armL.rotation.x = armL;
    if (p.armR) p.armR.rotation.x = armR;
    if (p.wingL) { const w = Math.sin(time * 12 + e.id) * 0.6; p.wingL.rotation.z = w; p.wingR.rotation.z = -w; }
    if (p.orbit) p.orbit.rotation.y += dt * 1.5;
    if (p.halo) p.halo.rotation.z += dt;
    if (p.head && e.kind === K.MONSTER) p.head.rotation.y = Math.sin(time + e.id) * 0.15;

    // invisibilidade (só aliados veem um vulto)
    const stealth = !!(e.flags & 8);
    if (stealth !== !!e.stealthed) {
      e.stealthed = stealth;
      if (!e.ownMats) {
        e.ownMats = true;
        root.traverse(o => { if (o.isMesh) { const b = o.material; o.material = b.clone(); o.material.userData = { baseOpacity: b.opacity, wasTransparent: b.transparent }; } });
      }
      root.traverse(o => { if (o.isMesh) { o.material.transparent = stealth || o.material.userData.wasTransparent; o.material.opacity = stealth ? 0.35 : (o.material.userData.baseOpacity ?? 1); } });
    }
  }

  // ------------------------------------------------------------ seleção por tela
  screenPos(e, camera, w, h, heightFrac = 0.5) {
    const hgt = (e.model.height || 1.5) * heightFrac;
    this.tmpV.set(e.x * S, this.world.heightAt(e.x * S, e.y * S) + hgt, e.y * S);
    this.tmpV.project(camera);
    return [(this.tmpV.x + 1) / 2 * w, (1 - this.tmpV.y) / 2 * h, this.tmpV.z];
  }

  pick(sx, sy, camera, w, h, filter) {
    let best = null, bestD = Infinity;
    for (const e of this.ents.values()) {
      if (e.dying || e.removed) continue;
      if (!e.model.root.visible && !(e.kind === K.TOWER || e.kind === K.INHIB || e.kind === K.NEXUS)) continue;
      if ((e.flags & 512) && e.hp <= 0) continue;
      if (e.kind === K.WARD) continue;
      if (filter && !filter(e)) continue;
      const [x, y, z] = this.screenPos(e, camera, w, h, 0.45);
      if (z > 1) continue;
      const scale = h / 900;
      const r = Math.max(22, (e.radius || 60) * 0.45 * scale + (e.kind === K.CHAMP ? 22 : 10));
      const d = Math.hypot(x - sx, y - sy);
      const score = d - (e.kind === K.CHAMP ? 12 : 0);
      if (d < r && score < bestD) { bestD = score; best = e; }
    }
    return best;
  }

  // ------------------------------------------------------------ barras de vida
  drawBars(ctx, camera, w, h, hoverId, selectedId) {
    const scale = Math.max(0.75, Math.min(1.15, h / 950));
    const list = [...this.ents.values()].filter(e => !e.dying && e.model.root.visible && e.kind !== K.WARD && !(e.flags & 512 && e.hp <= 0));
    list.sort((a, b) => a.kind - b.kind);
    for (const e of list) {
      const [x, y, z] = this.screenPos(e, camera, w, h, 1.0);
      if (z > 1 || x < -100 || y < -100 || x > w + 100 || y > h + 100) continue;
      const ally = e.team === this.myTeam;
      const mine = e.id === this.myId;
      const neutral = e.team === 2;
      const hpPct = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
      const shPct = Math.min(1 - hpPct, e.sh / Math.max(1, e.maxHp));
      let bw, bh, yOff;
      if (e.kind === K.CHAMP) { bw = 104 * scale; bh = 11 * scale; yOff = 26 * scale; }
      else if (e.kind === K.MINION) { bw = 42 * scale; bh = 4 * scale; yOff = 10; }
      else if (e.kind === K.MONSTER) { bw = (e.maxHp > 4000 ? 140 : 62) * scale; bh = (e.maxHp > 4000 ? 9 : 5) * scale; yOff = 12; }
      else { bw = 110 * scale; bh = 8 * scale; yOff = 16; }
      const bx = x - bw / 2, by = y - yOff;
      // fundo
      ctx.fillStyle = 'rgba(8,10,16,0.85)';
      ctx.fillRect(bx - 1.5, by - 1.5, bw + 3, bh + 3 + (e.kind === K.CHAMP && e.maxMp ? 5 * scale : 0));
      let col = mine ? '#5bd94f' : neutral ? '#e8c547' : ally ? '#3d9bff' : '#e8414f';
      if ((e.kind === K.TOWER || e.kind === K.INHIB || e.kind === K.NEXUS) && (e.flags & 64)) col = ally ? '#5a7fb0' : '#9a5a62';
      ctx.fillStyle = col;
      ctx.fillRect(bx, by, bw * hpPct, bh);
      if (shPct > 0) { ctx.fillStyle = '#f2f2f2'; ctx.fillRect(bx + bw * hpPct, by, bw * shPct, bh); }
      if (e.kind === K.CHAMP) {
        // marcações a cada 100 de vida
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        const step = e.maxHp > 2500 ? 1000 : 100;
        for (let v = step; v < e.maxHp; v += step) { const tx = bx + bw * v / e.maxHp; ctx.fillRect(tx, by, step === 1000 ? 1.5 : 1, step === 1000 ? bh : bh * 0.5); }
        if (e.maxMp) {
          ctx.fillStyle = '#2f7bff';
          ctx.fillRect(bx, by + bh + 1.5 * scale, bw * Math.max(0, Math.min(1, e.mp / e.maxMp)), 3 * scale);
        }
        // nível
        const lw = 18 * scale;
        ctx.fillStyle = 'rgba(8,10,16,0.95)';
        ctx.fillRect(bx - lw - 2, by - 1.5, lw, bh + 3 + (e.maxMp ? 5 * scale : 0));
        ctx.fillStyle = '#f5e6b8';
        ctx.font = `700 ${11 * scale}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(e.level), bx - lw / 2 - 2, by + bh / 2 + 2);
        // nome
        ctx.font = `600 ${11.5 * scale}px Inter, sans-serif`;
        ctx.fillStyle = mine ? '#c9ffbf' : ally ? '#cfe4ff' : '#ffd0d4';
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.lineWidth = 3;
        ctx.strokeText(e.name, x, by - 9 * scale);
        ctx.fillText(e.name, x, by - 9 * scale);
        // estados
        let ccText = '';
        if (e.flags & 32) ccText = 'ARREMESSADO';
        else if (e.flags & 1) ccText = 'ATORDOADO';
        else if (e.flags & 2) ccText = 'ENRAIZADO';
        if (ccText) {
          ctx.font = `800 ${10 * scale}px Inter, sans-serif`;
          ctx.fillStyle = '#ffd36b';
          ctx.strokeText(ccText, x, by + bh + 16 * scale);
          ctx.fillText(ccText, x, by + bh + 16 * scale);
        }
      } else if (e.kind === K.MONSTER && e.maxHp > 4000) {
        ctx.font = `700 ${11 * scale}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f5e6b8';
        ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 3;
        ctx.strokeText(e.name, x, by - 8);
        ctx.fillText(e.name, x, by - 8);
      }
      if ((e.kind === K.TOWER || e.kind === K.INHIB || e.kind === K.NEXUS) && (e.flags & 64) && !ally) {
        ctx.font = `${12 * scale}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('🛡️', bx - 10, by + 4);
      }
      if (e.id === hoverId || e.id === selectedId) {
        ctx.strokeStyle = e.id === selectedId ? '#ffd36b' : 'rgba(255,255,255,0.7)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx - 3, by - 3, bw + 6, bh + 6);
      }
    }
  }

  champColor(e) { return CHAMPIONS[e.typeKey]?.color || '#fff'; }
}

export function cloneMat(color) { return mat(color); }
