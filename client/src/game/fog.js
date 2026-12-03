// Névoa de guerra visual: uma textura com as áreas que o seu time enxerga
import * as THREE from 'three';
import { MAP_SIZE } from '@shared/constants.js';

const RES = 256;

export class FogOfWar {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = RES;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.fillStyle = '#fff';
    this.ctx.fillRect(0, 0, RES, RES);
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.flipY = false;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = THREE.NoColorSpace;
    this.enabled = true;
  }
  // sources: [{x, y, r}] em unidades de jogo
  update(sources) {
    const ctx = this.ctx;
    const k = RES / MAP_SIZE;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = this.enabled ? '#000' : '#fff';
    ctx.fillRect(0, 0, RES, RES);
    if (this.enabled) {
      ctx.globalCompositeOperation = 'lighter';
      for (const s of sources) {
        const x = s.x * k, y = s.y * k, r = s.r * k;
        const g = ctx.createRadialGradient(x, y, r * 0.7, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    this.texture.needsUpdate = true;
  }
  // consulta usada para esconder enfeites/efeitos na névoa
  visibleAt(x, y) {
    if (!this.enabled) return true;
    const k = RES / MAP_SIZE;
    const d = this.ctx.getImageData(Math.floor(x * k), Math.floor(y * k), 1, 1).data;
    return d[0] > 100;
  }
}

export function patchFog(mat, fogTex) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFogTex = { value: fogTex };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFogUv;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        vec4 fogWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fogWp = instanceMatrix * fogWp;
        #endif
        fogWp = modelMatrix * fogWp;
        vFogUv = fogWp.xz / ${(MAP_SIZE / 100).toFixed(1)};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uFogTex;\nvarying vec2 vFogUv;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float fogV = texture2D(uFogTex, vFogUv).r;
        gl_FragColor.rgb *= mix(0.36, 1.0, fogV);`);
  };
  mat.customProgramCacheKey = () => 'fog-' + mat.type;
}
