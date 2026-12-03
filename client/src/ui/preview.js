// Pré-visualização 3D de um campeão (tela de escolha e galeria)
import * as THREE from 'three';
import { buildChampion } from '../game/models.js';
import { CHAMPIONS } from '@shared/champions.js';

export class ChampionPreview {
  constructor(container) {
    this.container = container;
    const w = container.clientWidth || 320, h = container.clientHeight || 320;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, w / h, 0.1, 50);
    this.camera.position.set(0, 2.2, 6.2);
    this.camera.lookAt(0, 1.15, 0);
    this.scene.add(new THREE.HemisphereLight('#dfe9ff', '#2a1f18', 1.3));
    const key = new THREE.DirectionalLight('#fff1d6', 2.2);
    key.position.set(3, 5, 4);
    this.scene.add(key);
    this.rimLight = new THREE.PointLight('#ffffff', 18, 10);
    this.rimLight.position.set(-2.5, 2.5, -2);
    this.scene.add(this.rimLight);
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.55, 0.2, 40), new THREE.MeshStandardMaterial({ color: '#1d2233', metalness: 0.4, roughness: 0.5 }));
    plat.position.y = -0.1;
    this.scene.add(plat);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.03, 6, 64), new THREE.MeshBasicMaterial({ color: '#ffd36b' }));
    this.ring.rotation.x = Math.PI / 2;
    this.scene.add(this.ring);
    this.model = null;
    this.t = 0;
    this.alive = true;
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
  }
  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  show(champId) {
    if (this.model) this.scene.remove(this.model.root);
    this.model = buildChampion(champId, 2);
    this.model.root.children.forEach(c => { if (c.name === 'teamRing') c.visible = false; });
    this.model.root.scale.setScalar(1.1);
    this.scene.add(this.model.root);
    const c = new THREE.Color(CHAMPIONS[champId].color);
    this.ring.material.color = c;
    this.rimLight.color = c;
  }
  loop(now) {
    if (!this.alive) return;
    requestAnimationFrame(this.loop);
    const t = now / 1000;
    if (this.model) {
      this.model.root.rotation.y = t * 0.6;
      const p = this.model.parts;
      if (p.body) p.body.position.y = Math.sin(t * 2) * 0.04 + (this.model.float ? 0.25 : 0);
      if (p.armL) p.armL.rotation.x = Math.sin(t * 1.5) * 0.12;
      if (p.armR) p.armR.rotation.x = -Math.sin(t * 1.5) * 0.12;
      if (p.orbit) p.orbit.rotation.y = t * 1.5;
      if (p.halo) p.halo.rotation.z = t;
    }
    this.renderer.render(this.scene, this.camera);
  }
  destroy() {
    this.alive = false;
    this.ro.disconnect();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
