// Minimap : terrain pré-rendu, ressources, unités, bâtiments, fog, rectangle caméra.
// Clic / glisser = centrer la caméra.

import { BIOME } from '../core/mapgen.js';

const BIOME_MINIMAP = {
  [BIOME.WATER]: '#2e4a6a',
  [BIOME.SAND]: '#c8b48a',
  [BIOME.GRASS]: '#5a7a42',
  [BIOME.FOREST]: '#3a5a2e',
  [BIOME.HILL]: '#7a6a4e',
  [BIOME.ROCK]: '#6e6e74',
  [BIOME.SNOW]: '#d8e0e8',
};

export class Minimap {
  constructor(game, canvas, onCenter, onOrder) {
    this.game = game;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onCenter = onCenter;
    this.onOrder = onOrder; // (x, z, queue) — clic droit = ordre de déplacement
    this.size = canvas.width; // 220
    this.map = game.map;
    this.timer = 0;
    this.dragging = false;

    this._renderBase();
    this._bind();
  }

  _renderBase() {
    const m = this.map;
    const off = document.createElement('canvas');
    off.width = m.w;
    off.height = m.h;
    const ctx = off.getContext('2d');
    const img = ctx.createImageData(m.w, m.h);
    for (let i = 0; i < m.w * m.h; i++) {
      const b = m.biome[i];
      const col = BIOME_MINIMAP[b] || '#5a7a42';
      const rgb = hexToRgb(col);
      // ombrage par altitude
      const alt = m.altitude[i];
      const shade = Math.max(0.55, Math.min(1.25, 0.85 + alt * 0.02));
      img.data[i * 4] = Math.min(255, rgb[0] * shade);
      img.data[i * 4 + 1] = Math.min(255, rgb[1] * shade);
      img.data[i * 4 + 2] = Math.min(255, rgb[2] * shade);
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    this.baseCanvas = off;

    // canvas de fog (mis à jour périodiquement)
    this.fogCanvas = document.createElement('canvas');
    this.fogCanvas.width = m.w;
    this.fogCanvas.height = m.h;
  }

  _bind() {
    this.listeners=new AbortController();
    const options={signal:this.listeners.signal};
    const toMap = (ev) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = (ev.clientX - rect.left) / rect.width * this.map.w * this.map.tileSize;
      const z = (ev.clientY - rect.top) / rect.height * this.map.h * this.map.tileSize;
      return { x, z };
    };
    this.canvas.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const p = toMap(ev);
      if (ev.button === 2) {
        // clic droit : ordre de déplacement pour la sélection courante
        if (this.onOrder) this.onOrder(p.x, p.z, ev.shiftKey);
        return;
      }
      this.dragging = true;
      this.onCenter(p.x, p.z);
    },options);
    window.addEventListener('mousemove', (ev) => {
      if (!this.dragging) return;
      const p = toMap(ev);
      this.onCenter(p.x, p.z);
    },options);
    window.addEventListener('mouseup', () => { this.dragging = false; },options);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault(),options);
  }

  update(dt, camera) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.2; // 5 Hz suffit
    const g = this.game;
    const m = this.map;
    const ctx = this.ctx;
    const S = this.size;
    const sx = S / m.w, sz = S / m.h;

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(this.baseCanvas, 0, 0, S, S);

    // ressources
    for (const n of g.resources) {
      if (n.amount <= 0 || !g.fog.visible[Math.floor(n.z/m.tileSize)*m.w+Math.floor(n.x/m.tileSize)]) continue;
      const x = n.x / (m.w * m.tileSize) * S;
      const z = n.z / (m.h * m.tileSize) * S;
      ctx.fillStyle = n.resType === 'wood' ? '#2e4a1e'
        : n.resType === 'ironOre' ? '#9a8a7a'
        : n.resType === 'goldOre' ? '#e6c35c'
        : n.resType === 'food' ? (n.inWater ? '#7ab8d8' : '#c9b04a')
        : '#888';
      const s = n.kind === 'tree' ? 1.5 : 2.5;
      ctx.fillRect(x - s / 2, z - s / 2, s, s);
    }

    // bâtiments
    for (const e of g.entities.values()) {
      if (e.dead || e.type !== 'building') continue;
      if (e.owner !== 1 && !g.fog.visible[Math.floor(e.z/m.tileSize)*m.w + Math.floor(e.x/m.tileSize)]) continue;
      const x = e.x / (m.w * m.tileSize) * S;
      const z = e.z / (m.h * m.tileSize) * S;
      const w = Math.max(3, e.wM / (m.w * m.tileSize) * S);
      const h = Math.max(3, e.hM / (m.h * m.tileSize) * S);
      const faction = g.factions[e.factionId];
      ctx.fillStyle = e.owner === 1 ? (faction ? faction.color : '#3a6ea5') : (faction ? faction.color : '#b03a2e');
      ctx.globalAlpha = e.built < 1 ? 0.5 : 1;
      ctx.fillRect(x - w / 2, z - h / 2, w, h);
      ctx.globalAlpha = 1;
      if (e.defId === g.factions[e.factionId].anchor) {
        ctx.strokeStyle = '#e6c35c';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x - w / 2 - 1, z - h / 2 - 1, w + 2, h + 2);
      }
    }

    // unités
    for (const e of g.entities.values()) {
      if (e.dead || e.type !== 'unit') continue;
      if (e.owner !== 1) {
        // ennemis : seulement si visibles
        const tx = Math.floor(e.x / m.tileSize), tz = Math.floor(e.z / m.tileSize);
        if (tx < 0 || tz < 0 || tx >= m.w || tz >= m.h || !g.fog.visible[tz * m.w + tx]) continue;
        if (e.stealthActive) continue;
      }
      const x = e.x / (m.w * m.tileSize) * S;
      const z = e.z / (m.h * m.tileSize) * S;
      const faction = g.factions[e.factionId];
      ctx.fillStyle = e.owner === 1 ? '#7ec8ff' : '#ff8a7a';
      ctx.fillRect(x - 1.5, z - 1.5, 3, 3);
    }

    // fog
    const fctx = this.fogCanvas.getContext('2d');
    const img = fctx.createImageData(m.w, m.h);
    for (let i = 0; i < m.w * m.h; i++) {
      const vis = g.fog.visible[i], exp = g.fog.explored[i];
      img.data[i * 4] = 4; img.data[i * 4 + 1] = 6; img.data[i * 4 + 2] = 10;
      img.data[i * 4 + 3] = vis ? 0 : (exp ? 110 : 235);
    }
    fctx.putImageData(img, 0, 0);
    ctx.drawImage(this.fogCanvas, 0, 0, S, S);
    // Public objectives remain readable on unexplored terrain.
    for(const s of g.convergence?.steles||[]){
      const x=s.x/(m.w*m.tileSize)*S,z=s.z/(m.h*m.tileSize)*S;
      ctx.beginPath();ctx.moveTo(x,z-5);ctx.lineTo(x+5,z);ctx.lineTo(x,z+5);ctx.lineTo(x-5,z);ctx.closePath();
      ctx.fillStyle=s.contested||s.neutralizing?'#ffd27e':s.owner===1?'#82dddf':s.owner===2?'#ff9477':'#101720';
      ctx.fill();ctx.strokeStyle='#ffedc8';ctx.lineWidth=1.5;ctx.stroke();
    }

    // rectangle caméra (approximation)
    if (camera) {
      const cx = camera.target.x / (m.w * m.tileSize) * S;
      const cz = camera.target.z / (m.h * m.tileSize) * S;
      const rw = Math.max(10, camera.distance * 1.1 / (m.w * m.tileSize) * S);
      const rh = Math.max(10, camera.distance * 0.8 / (m.h * m.tileSize) * S);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - rw / 2, cz - rh / 2, rw, rh);
    }
  }
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
