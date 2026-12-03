// =============================================================
//  Partida no cliente: cena 3D, câmera, controles e rede
// =============================================================
import * as THREE from 'three';
import { buildWorld } from './world.js';
import { FogOfWar } from './fog.js';
import { EntityManager, K } from './entities.js';
import { Vfx } from './vfx.js';
import { Hud } from '../ui/hud.js';
import { Sound } from './sound.js';
import { CHAMPIONS } from '@shared/champions.js';
import { SPELLS } from '@shared/spells.js';
import { MAP_SIZE, VISION } from '@shared/constants.js';
import { FOUNTAINS } from '@shared/map.js';

const S = 0.01;
const SETTINGS_KEY = 'vortice.settings';

export class GameClient {
  constructor({ net, start, playerId, onExit }) {
    this.net = net;
    this.myTeam = start.team;
    this.myId = start.unitId;
    this.playerId = playerId;
    this.players = start.players;
    this.myChampId = start.players.find(p => p.unitId === start.unitId)?.champId || 'brasa';
    this.onExit = onExit;
    this.settings = { smartCast: false, edgePan: true, shadows: true, showFps: false, sound: true, ...loadSettings() };
    this.sound = new Sound();
    this.sound.enabled = this.settings.sound;
    this.keys = new Set();
    this.mouse = { x: innerWidth / 2, y: innerHeight / 2, inside: true };
    this.camTarget = new THREE.Vector3(FOUNTAINS[this.myTeam][0] * S, 0, FOUNTAINS[this.myTeam][1] * S);
    this.camLocked = true;
    this.zoom = 0.82;
    this.aiming = null;
    this.attackMove = false;
    this.pingMode = false;
    this.pings = [];
    this.hoverId = 0;
    this.selectedId = 0;
    this.time = 0;
    this.me = null;
    this.lastFrame = performance.now();
    this.alive = true;
    this.fpsAcc = { n: 0, t: 0, fps: 0 };
    this.init();
  }

  // ------------------------------------------------------------ inicialização
  init() {
    const root = document.getElementById('game-root');
    root.classList.remove('hidden');
    const host = document.getElementById('three-host');
    host.innerHTML = '';
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = this.settings.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    host.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b1220');
    this.scene = scene;
    const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 1, 300);
    this.camera = camera;

    scene.add(new THREE.HemisphereLight('#cfe3ff', '#3a2a1a', 1.1));
    const sun = new THREE.DirectionalLight('#fff1d6', 2.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 120;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);
    this.sun = sun;
    const rim = new THREE.DirectionalLight('#9fb8ff', 0.5);
    rim.position.set(-40, 30, -40);
    scene.add(rim);

    this.fog = new FogOfWar();
    this.world = buildWorld(scene, this.fog.texture);
    this.ents = new EntityManager(scene, this.world, this.myTeam, this.myId);
    this.vfx = new Vfx(scene, this.world, this.ents, this.myTeam);
    this.hud = new Hud(document.getElementById('hud'), this);
    this.buildIndicators();

    this.overlay = document.getElementById('overlay');
    this.octx = this.overlay.getContext('2d');
    this.resize();

    this.bind();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
    setTimeout(() => { const h = document.getElementById('hint'); if (h) h.classList.add('fade'); }, 40000);
    this.hud.systemChat('Bem-vindo ao Vale do Vórtice! Destrua o Núcleo inimigo para vencer. Pressione P para abrir a loja.');
  }

  setSetting(k, v) {
    this.settings[k] = v;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch { /* */ }
    if (k === 'sound') this.sound.enabled = v;
    if (k === 'shadows') { this.renderer.shadowMap.enabled = v; this.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
  }

  buildIndicators() {
    const mk = (geo, color, opacity) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      m.renderOrder = 5;
      this.scene.add(m);
      return m;
    };
    this.ind = {
      range: mk(new THREE.RingGeometry(0.97, 1, 64), '#9fd8ff', 0.55),
      aoe: mk(new THREE.RingGeometry(0.9, 1, 48), '#9fd8ff', 0.85),
      aoeFill: mk(new THREE.CircleGeometry(1, 48), '#9fd8ff', 0.18),
      rect: null,
      cone: null,
      atk: mk(new THREE.RingGeometry(0.97, 1, 64), '#ffffff', 0.25),
    };
    const pg = new THREE.PlaneGeometry(1, 1);
    pg.translate(0, 0.5, 0);
    const rect = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: '#9fd8ff', transparent: true, opacity: 0.32, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
    rect.visible = false; rect.renderOrder = 5;
    this.scene.add(rect);
    this.ind.rect = rect;
  }

  // ------------------------------------------------------------ rede
  cmd(c) { this.net.send({ t: 'cmd', c }); }

  onMessage(m) {
    if (m.t === 's') {
      this.time = m.tm;
      this.ents.applySnapshot(m);
      if (m.me) this.me = m.me;
      if (m.ev) for (const ev of m.ev) this.onEvent(ev);
      if (m.sb) this.hud.setScoreboard(m.sb);
    } else if (m.t === 'end') {
      this.ended = true;
      this.hud.showEnd(m.summary);
    }
  }

  onEvent(ev) {
    const snd = this.sound;
    switch (ev.e) {
      case 'atk': this.ents.onAttack(ev.id); if (ev.id === this.myId) snd.play('swing'); break;
      case 'cast': this.ents.onCast(ev.id); if (ev.id === this.myId) snd.play(ev.s === 'R' ? 'ult' : 'cast'); break;
      case 'death': this.vfx.handle(ev); this.ents.onDeath(ev.id); if (ev.id === this.myId) snd.play('death'); break;
      case 'kill':
        this.hud.killFeed(ev);
        if (ev.v === this.myId) this.hud.announce('Você foi abatido!', 'bad');
        else if (ev.k === this.myId) { this.hud.announce(`Você abateu ${ev.vn}!`, 'good'); snd.play('kill'); }
        else snd.play('kill2');
        break;
      case 'ann': this.hud.announce(ev.text, ev.kind); this.hud.systemChat(ev.text); snd.play('ann'); break;
      case 'chat': this.hud.chat(ev); break;
      case 'ping': this.pings.push({ x: ev.x, y: ev.y, at: performance.now(), color: '#ffd36b' }); this.vfx.pingMarker(ev.x, ev.y); this.hud.systemChat(`${ev.from} sinalizou o mapa.`); snd.play('ping'); break;
      case 'lvl': this.vfx.handle(ev); if (ev.id === this.myId) snd.play('lvl'); break;
      case 'struct': snd.play('struct'); break;
      case 'buy': snd.play('buy'); break;
      case 'recall': if (ev.id === this.myId) snd.play('recall'); this.vfx.handle(ev); break;
      case 'gold': snd.play('gold'); this.vfx.handle(ev); break;
      case 'dmg': if (ev.s === this.myId && ev.k !== 3) snd.play('hit'); this.vfx.handle(ev); break;
      case 'blink': if (ev.id === this.myId) snd.play('blink'); this.vfx.handle(ev); break;
      default: this.vfx.handle(ev);
    }
  }

  ping(x, y) { this.cmd({ t: 'ping', x, y }); this.pingMode = false; }
  lookAt(x, y) { this.camLocked = false; this.camTarget.set(x * S, 0, y * S); }

  leave(fromEnd = false) {
    if (!fromEnd && !this.ended) this.net.send({ t: 'leaveRoom' });
    this.destroy();
    this.onExit(fromEnd || this.ended);
  }

  // ------------------------------------------------------------ entrada
  bind() {
    const c = this.renderer.domElement;
    this.handlers = {
      resize: () => this.resize(),
      mousemove: (e) => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; },
      mousedown: (e) => this.onMouseDown(e),
      mouseup: (e) => { if (e.button === 2) this.rmbHeld = false; },
      wheel: (e) => { if (e.target.closest && e.target.closest('.panel, .chat')) return; this.zoom = Math.max(0.5, Math.min(1.2, this.zoom + Math.sign(e.deltaY) * 0.06)); },
      keydown: (e) => this.onKeyDown(e),
      keyup: (e) => this.onKeyUp(e),
      contextmenu: (e) => e.preventDefault(),
      blur: () => { this.keys.clear(); this.rmbHeld = false; },
      mouseleave: () => { this.mouse.inside = false; },
      mouseenter: () => { this.mouse.inside = true; },
    };
    window.addEventListener('resize', this.handlers.resize);
    window.addEventListener('mousemove', this.handlers.mousemove);
    c.addEventListener('mousedown', this.handlers.mousedown);
    document.getElementById('overlay').addEventListener('mousedown', this.handlers.mousedown);
    window.addEventListener('mouseup', this.handlers.mouseup);
    window.addEventListener('wheel', this.handlers.wheel, { passive: true });
    window.addEventListener('keydown', this.handlers.keydown);
    window.addEventListener('keyup', this.handlers.keyup);
    window.addEventListener('contextmenu', this.handlers.contextmenu);
    window.addEventListener('blur', this.handlers.blur);
    document.addEventListener('mouseleave', this.handlers.mouseleave);
    document.addEventListener('mouseenter', this.handlers.mouseenter);
  }

  unbind() {
    const c = this.renderer.domElement;
    window.removeEventListener('resize', this.handlers.resize);
    window.removeEventListener('mousemove', this.handlers.mousemove);
    c.removeEventListener('mousedown', this.handlers.mousedown);
    document.getElementById('overlay').removeEventListener('mousedown', this.handlers.mousedown);
    window.removeEventListener('mouseup', this.handlers.mouseup);
    window.removeEventListener('wheel', this.handlers.wheel);
    window.removeEventListener('keydown', this.handlers.keydown);
    window.removeEventListener('keyup', this.handlers.keyup);
    window.removeEventListener('contextmenu', this.handlers.contextmenu);
    window.removeEventListener('blur', this.handlers.blur);
    document.removeEventListener('mouseleave', this.handlers.mouseleave);
    document.removeEventListener('mouseenter', this.handlers.mouseenter);
  }

  groundPoint(sx = this.mouse.x, sy = this.mouse.y) {
    const ndc = new THREE.Vector2(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const t = -ray.ray.origin.y / ray.ray.direction.y;
    const p = ray.ray.origin.clone().addScaledVector(ray.ray.direction, t);
    return [Math.max(0, Math.min(MAP_SIZE, p.x / S)), Math.max(0, Math.min(MAP_SIZE, p.z / S))];
  }

  hovered(filter) {
    return this.ents.pick(this.mouse.x, this.mouse.y, this.camera, innerWidth, innerHeight, filter);
  }

  myEnt() { return this.ents.ents.get(this.myId); }

  onMouseDown(e) {
    this.sound.ensure();
    if (this.ended) return;
    const [gx, gy] = this.groundPoint(e.clientX, e.clientY);
    if (e.button === 0) {
      if (this.pingMode || e.altKey) { this.ping(gx, gy); return; }
      if (this.aiming) { this.castAim(this.aiming); return; }
      if (this.attackMove) {
        this.attackMove = false;
        const t = this.hovered(en => en.team !== this.myTeam);
        if (t) this.cmd({ t: 'attack', id: t.id }); else this.cmd({ t: 'amove', x: gx, y: gy });
        this.vfx.clickMarker(gx, gy, true);
        return;
      }
      const t = this.hovered();
      this.selectedId = t ? t.id : 0;
    } else if (e.button === 2) {
      if (this.aiming) { this.aiming = null; return; }
      this.attackMove = false;
      const t = this.hovered(en => en.team !== this.myTeam && en.kind !== K.WARD && !((en.flags & 512) && en.hp <= 0));
      if (t) { this.cmd({ t: 'attack', id: t.id }); this.vfx.clickMarker(t.x, t.y, true); }
      else { this.cmd({ t: 'move', x: gx, y: gy }); this.vfx.clickMarker(gx, gy); this.rmbHeld = true; this.lastRmb = performance.now(); }
    }
  }

  onKeyDown(e) {
    if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
    this.sound.ensure();
    const k = e.key.toLowerCase();
    if (e.repeat && k !== ' ') return;
    this.keys.add(k);
    const slot = { q: 'Q', w: 'W', e: 'E', r: 'R' }[k];
    if (slot) {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) { this.cmd({ t: 'lvl', slot }); return; }
      const ab = CHAMPIONS[this.myChampId].abilities[slot];
      if (['buff', 'global', 'self'].includes(ab.type) || this.settings.smartCast) { this.castAim(slot, true); return; }
      this.aiming = slot;
      return;
    }
    switch (k) {
      case 'd': this.castSpell(0); break;
      case 'f': this.castSpell(1); break;
      case 'b': this.cmd({ t: 'recall' }); break;
      case 'p': this.hud.toggleShop(); break;
      case 's': this.cmd({ t: 'stop' }); break;
      case 'a': this.attackMove = true; break;
      case 'g': this.pingMode = true; break;
      case 'y': this.camLocked = !this.camLocked; break;
      case 'tab': e.preventDefault(); this.hud.showScoreboard(true); break;
      case '4': { const [x, y] = this.groundPoint(); this.cmd({ t: 'ward', x, y }); break; }
      case '1': case '2': case '3': case '5': case '6': { const idx = k === '5' ? 4 : k === '6' ? 5 : Number(k) - 1; this.cmd({ t: 'use', slot: idx }); break; }
      case 'enter': e.preventDefault(); this.hud.focusChat(); break;
      case 'escape':
        if (this.aiming) { this.aiming = null; break; }
        if (this.hud.shopOpen) { this.hud.toggleShop(false); break; }
        this.hud.toggleMenu();
        break;
      case 'c': this.hud.el('#stats').classList.toggle('expanded'); break;
    }
  }

  onKeyUp(e) {
    const k = e.key.toLowerCase();
    this.keys.delete(k);
    const slot = { q: 'Q', w: 'W', e: 'E', r: 'R' }[k];
    if (slot && this.aiming === slot) this.castAim(slot);
    if (k === 'tab') this.hud.showScoreboard(false);
  }

  castAim(slot) {
    this.aiming = null;
    const ab = CHAMPIONS[this.myChampId].abilities[slot];
    const [x, y] = this.groundPoint();
    let id = 0;
    if (ab.type === 'targeted' || ab.type === 'leap') {
      const want = ab.target === 'ally' ? (en) => en.team === this.myTeam && en.kind === K.CHAMP : ab.target === 'enemy' ? (en) => en.team !== this.myTeam : (en) => en.id !== this.myId;
      const t = this.hovered((en) => want(en) && en.kind !== K.TOWER && en.kind !== K.INHIB && en.kind !== K.NEXUS && en.kind !== K.WARD);
      if (t) id = t.id;
    }
    this.cmd({ t: 'cast', slot, x: Math.round(x), y: Math.round(y), id });
  }

  castSpell(idx) {
    if (!this.me) return;
    const sp = this.me.sp[idx];
    const [x, y] = this.groundPoint();
    let id = 0;
    if (sp === 'punir' || sp === 'incendiar') {
      const t = this.hovered(en => en.team !== this.myTeam && (sp === 'incendiar' ? en.kind === K.CHAMP : (en.kind === K.MONSTER || en.kind === K.MINION)));
      if (t) id = t.id;
    }
    this.cmd({ t: 'spell', idx, x: Math.round(x), y: Math.round(y), id });
  }

  // ------------------------------------------------------------ quadro
  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const dpr = Math.min(window.devicePixelRatio, 2);
    this.overlay.width = w * dpr; this.overlay.height = h * dpr;
    this.overlay.style.width = `${w}px`; this.overlay.style.height = `${h}px`;
    this.octx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  updateCamera(dt) {
    const me = this.myEnt();
    if ((this.camLocked || this.keys.has(' ')) && me) {
      const tx = me.x * S, tz = me.y * S;
      this.camTarget.x += (tx - this.camTarget.x) * Math.min(1, dt * 10);
      this.camTarget.z += (tz - this.camTarget.z) * Math.min(1, dt * 10);
    } else if (this.settings.edgePan && this.mouse.inside && document.hasFocus()) {
      const m = 14, sp = 45 * dt * this.zoom;
      if (this.mouse.x <= m) this.camTarget.x -= sp;
      if (this.mouse.x >= innerWidth - m) this.camTarget.x += sp;
      if (this.mouse.y <= m) this.camTarget.z -= sp;
      if (this.mouse.y >= innerHeight - m) this.camTarget.z += sp;
    }
    // setas também movem a câmera
    const sp2 = 45 * dt * this.zoom;
    if (this.keys.has('arrowleft')) { this.camTarget.x -= sp2; this.camLocked = false; }
    if (this.keys.has('arrowright')) { this.camTarget.x += sp2; this.camLocked = false; }
    if (this.keys.has('arrowup')) { this.camTarget.z -= sp2; this.camLocked = false; }
    if (this.keys.has('arrowdown')) { this.camTarget.z += sp2; this.camLocked = false; }
    this.camTarget.x = Math.max(4, Math.min(136, this.camTarget.x));
    this.camTarget.z = Math.max(4, Math.min(138, this.camTarget.z));
    const z = this.zoom;
    this.camera.position.set(this.camTarget.x, 30 * z, this.camTarget.z + 19 * z);
    this.camera.lookAt(this.camTarget.x, 0, this.camTarget.z);
    this.sun.position.set(this.camTarget.x + 22, 45, this.camTarget.z + 12);
    this.sun.target.position.set(this.camTarget.x, 0, this.camTarget.z - 4);
  }

  frustumOnGround() {
    return [[0, 0], [innerWidth, 0], [innerWidth, innerHeight], [0, innerHeight]].map(([x, y]) => this.groundPoint(x, y));
  }

  updateIndicators() {
    const ind = this.ind;
    for (const m of Object.values(ind)) if (m) m.visible = false;
    const me = this.myEnt();
    if (!me || (this.me && this.me.dead)) return;
    const h = Math.max(0, this.world.heightAt(me.x * S, me.y * S)) + 0.1;
    const champ = CHAMPIONS[this.myChampId];
    if (this.attackMove || this.keys.has('a')) {
      const r = ((this.me ? this.me.st.rg : 500) + 65) * S;
      ind.atk.visible = true; ind.atk.position.set(me.x * S, h, me.y * S); ind.atk.scale.setScalar(r);
    }
    if (!this.aiming) return;
    const ab = champ.abilities[this.aiming];
    const [gx, gy] = this.groundPoint();
    const range = ab.range || ab.radius || 0;
    if (range) { ind.range.visible = true; ind.range.position.set(me.x * S, h, me.y * S); ind.range.scale.setScalar(range * S); }
    const dx = gx - me.x, dy = gy - me.y, d = Math.hypot(dx, dy) || 1;
    if (ab.type === 'skillshot' || ab.type === 'line' || ab.type === 'cone') {
      const len = (ab.type === 'cone' ? ab.range : ab.range) * S;
      const w = (ab.type === 'cone' ? Math.tan(ab.angle * Math.PI / 360) * ab.range * 2 : ab.width) * S;
      ind.rect.visible = true;
      ind.rect.position.set(me.x * S, h + 0.02, me.y * S);
      ind.rect.rotation.set(-Math.PI / 2, 0, Math.atan2(-dx, -dy));
      ind.rect.scale.set(Math.max(0.3, w), len, 1);
    } else if (ab.type === 'ground') {
      const dd = Math.min(d, ab.range);
      const px = me.x + dx / d * dd, py = me.y + dy / d * dd;
      ind.aoe.visible = ind.aoeFill.visible = true;
      ind.aoe.position.set(px * S, h + 0.03, py * S); ind.aoe.scale.setScalar(ab.radius * S);
      ind.aoeFill.position.set(px * S, h + 0.02, py * S); ind.aoeFill.scale.setScalar(ab.radius * S);
    } else if (ab.type === 'dash' || ab.type === 'blink') {
      const dd = ab.type === 'dash' ? Math.min(ab.range, Math.max(ab.range * 0.45, d)) : Math.min(d, ab.range);
      const px = me.x + dx / d * dd, py = me.y + dy / d * dd;
      ind.aoe.visible = true; ind.aoe.position.set(px * S, h + 0.03, py * S); ind.aoe.scale.setScalar(0.6);
      ind.rect.visible = true; ind.rect.position.set(me.x * S, h + 0.02, me.y * S);
      ind.rect.rotation.set(-Math.PI / 2, 0, Math.atan2(-dx, -dy));
      ind.rect.scale.set(0.5, dd * S, 1);
    }
  }

  updateFog() {
    const src = [];
    for (const e of this.ents.ents.values()) {
      if (e.team !== this.myTeam || e.dying) continue;
      if ((e.flags & 512) && e.hp <= 0) continue;
      const r = e.kind === K.CHAMP ? VISION.champion : e.kind === K.MINION ? VISION.minion : e.kind === K.TOWER ? VISION.tower : e.kind === K.WARD ? VISION.ward : e.kind === K.NEXUS ? VISION.nexus : e.kind === K.INHIB ? VISION.inhib : 0;
      if (r) src.push({ x: e.x, y: e.y, r });
    }
    src.push({ x: FOUNTAINS[this.myTeam][0], y: FOUNTAINS[this.myTeam][1], r: VISION.fountain });
    this.fog.update(src);
  }

  loop() {
    if (!this.alive) return;
    requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    const t = now / 1000;

    // segurar botão direito: continua movendo
    if (this.rmbHeld && now - this.lastRmb > 160) {
      this.lastRmb = now;
      const [gx, gy] = this.groundPoint();
      this.cmd({ t: 'move', x: gx, y: gy });
    }
    this.ents.update(dt, t);
    this.updateCamera(dt);
    this.vfx.update(dt, t);
    if (!this._fogT || now - this._fogT > 100) { this._fogT = now; this.updateFog(); }
    this.updateIndicators();

    // animações do cenário
    const vortex = this.world.vortex;
    vortex.children.forEach(c => { if (c.userData.spin) c.rotation.z += dt * c.userData.spin; if (c.userData.bob) c.position.y = 1.2 + Math.sin(t * 2) * 0.15; });
    this.world.waterMat.emissiveIntensity = 0.45 + Math.sin(t * 1.5) * 0.08;
    // dentro da moita: deixa a grama translúcida
    const me = this.myEnt();
    const inBrush = me && (me.flags & 2048);
    this.world.brushMat.opacity = inBrush ? 0.45 : 1;

    // seleção
    const hov = this.hovered();
    this.hoverId = hov ? hov.id : 0;
    document.body.classList.toggle('cursor-attack', !!(hov && hov.team !== this.myTeam && hov.kind !== K.WARD));
    document.body.classList.toggle('cursor-aim', !!(this.aiming || this.attackMove || this.pingMode));

    this.renderer.render(this.scene, this.camera);

    // sobreposição 2D
    const ctx = this.octx;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    this.ents.drawBars(ctx, this.camera, innerWidth, innerHeight, this.hoverId, this.selectedId);
    this.vfx.drawTexts(ctx, this.camera, innerWidth, innerHeight);

    // HUD
    if (me) this.lastMe = me;
    const hudEnt = me || (this.lastMe ? { hp: 0, maxHp: this.lastMe.maxHp, mp: 0, maxMp: this.lastMe.maxMp, sh: 0 } : null);
    this.hud.update(this.ents.renderTime() + 0.1, this.me, hudEnt);
    this.hud.showTarget(this.selectedId ? this.ents.ents.get(this.selectedId) : null);
    if (!this._mmT || now - this._mmT > 66) { this._mmT = now; this.pings = this.pings.filter(p => now - p.at < 3000); this.hud.drawMinimap(this.ents.ents, this.frustumOnGround(), this.pings); }
    document.getElementById('game-root').classList.toggle('dead', !!(this.me && this.me.dead));

    // FPS
    this.fpsAcc.n++; this.fpsAcc.t += dt;
    if (this.fpsAcc.t > 0.5) { this.fpsAcc.fps = Math.round(this.fpsAcc.n / this.fpsAcc.t); this.fpsAcc.n = 0; this.fpsAcc.t = 0; }
    this.hud.set('#fps', 'text', this.settings.showFps ? `${this.fpsAcc.fps} FPS` : '');
  }

  destroy() {
    this.alive = false;
    this.unbind();
    this.hud.destroy();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    document.getElementById('game-root').classList.add('hidden');
    document.body.classList.remove('cursor-attack', 'cursor-aim');
  }
}

function loadSettings() {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch { return {}; }
}

export { SPELLS };
