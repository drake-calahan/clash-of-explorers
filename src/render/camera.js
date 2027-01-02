// Caméra STR : panoramique (WASD/bords/souris milieu), zoom molette,
// rotation Q/E, inclinaison glisser-milieu. Suivi fluide d'une cible au sol.

import * as THREE from '../../vendor/three.module.js';

export class RTSCamera {
  constructor(camera, domElement, mapW, mapH) {
    this.camera = camera;
    this.dom = domElement;
    this.mapW = mapW;
    this.mapH = mapH;
    // cible au sol (mètres)
    this.target = new THREE.Vector3(mapW / 2, 0, mapH / 2);
    this.desiredTarget = this.target.clone();
    this.distance = 42;       // zoom
    this.desiredDistance = 42;
    this.yaw = Math.PI * 0.25; // rotation autour de la cible
    this.desiredYaw = this.yaw;
    this.pitch = 0.95;         // radians (~54°)
    this.desiredPitch = this.pitch;
    this.minDistance = 3.4;
    this.maxDistance = 150;
    this.minPitch = 0.14;
    this.maxPitch = 1.35;
    this.edgePan = true;
    this.keys = new Set();
    this._middleDrag = null;
    this._bind();
  }

  _bind() {
    const dom = this.dom;
    this.listeners=new AbortController();
    const listen=(target,type,fn,opts)=>target.addEventListener(type,fn,{...opts,signal:this.listeners.signal});
    listen(window,'keydown', (e) => {
      this.keys.add(e.code);
    });
    listen(window,'keyup', (e) => this.keys.delete(e.code));
    listen(window,'blur', () => this.keys.clear());

    listen(dom,'wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.12 : 0.89;
      this.desiredDistance = Math.max(this.minDistance, Math.min(this.maxDistance, this.desiredDistance * factor));
    }, { passive: false });

    listen(dom,'mousedown', (e) => {
      if (e.button === 1) {
        e.preventDefault();
        this._middleDrag = { x: e.clientX, y: e.clientY };
      }
    });
    listen(window,'mousemove', (e) => {
      if (!this._middleDrag) return;
      const dx = e.clientX - this._middleDrag.x;
      const dy = e.clientY - this._middleDrag.y;
      this._middleDrag = { x: e.clientX, y: e.clientY };
      this.desiredYaw -= dx * 0.005;
      this.desiredPitch = Math.max(this.minPitch, Math.min(this.maxPitch, this.desiredPitch + dy * 0.004));
    });
    listen(window,'mouseup', (e) => {
      if (e.button === 1) this._middleDrag = null;
    });
    listen(dom,'contextmenu', (e) => e.preventDefault());
  }

  pan(dx, dz) {
    this.desiredTarget.x += dx;
    this.desiredTarget.z += dz;
  }

  centerOn(x, z) {
    this.desiredTarget.set(x, 0, z);
  }

  update(dt) {
    // touches de panoramique (relatives au yaw)
    const k = this.keys;
    let mx = 0, mz = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) mz -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) mz += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
    if (k.has('KeyQ')) this.desiredYaw += dt * 1.6;
    if (k.has('KeyE')) this.desiredYaw -= dt * 1.6;

    // panoramique par bords d'écran
    if (this.edgePan && !this._middleDrag) {
      const m = this._mouse || { x: -1, y: -1 };
      const W = window.innerWidth, H = window.innerHeight;
      const edge = 14;
      if (m.x >= 0 && m.x < edge) mx -= 1;
      if (m.x > W - edge && m.x <= W) mx += 1;
      if (m.y >= 0 && m.y < edge) mz -= 1;
      if (m.y > H - edge && m.y <= H) mz += 1;
    }

    if (mx !== 0 || mz !== 0) {
      const speed = this.desiredDistance * 1.1 * dt;
      const sin = Math.sin(this.desiredYaw), cos = Math.cos(this.desiredYaw);
      // avant = direction opposée au yaw camera
      const fx = -sin, fz = -cos;
      const rx = cos, rz = -sin;
      this.desiredTarget.x += (fx * -mz + rx * mx) * speed;
      this.desiredTarget.z += (fz * -mz + rz * mx) * speed;
    }

    // bornage
    this.desiredTarget.x = Math.max(4, Math.min(this.mapW - 4, this.desiredTarget.x));
    this.desiredTarget.z = Math.max(4, Math.min(this.mapH - 4, this.desiredTarget.z));

    // lissage
    const lerp = 1 - Math.pow(0.001, dt);
    this.target.lerp(this.desiredTarget, lerp);
    this.distance += (this.desiredDistance - this.distance) * lerp;
    this.yaw += (this.desiredYaw - this.yaw) * lerp;
    this.pitch += (this.desiredPitch - this.pitch) * lerp;

    const horizontal = Math.cos(this.pitch) * this.distance;
    const height = Math.sin(this.pitch) * this.distance;
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * horizontal,
      this.target.y + height,
      this.target.z + Math.cos(this.yaw) * horizontal,
    );
    this.camera.lookAt(this.target.x, this.target.y, this.target.z);
  }

  setMouse(x, y) { this._mouse = { x, y }; }

  // Rayon souris -> point au sol (plan y=0 approximatif, puis affine par altitude)
  screenToGround(ndcX, ndcY, altitudeAt) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const origin = ray.ray.origin;
    const dir = ray.ray.direction;
    // intersection avec y=0 puis correction altitude (2 itérations)
    let t = -origin.y / dir.y;
    let x = origin.x + dir.x * t;
    let z = origin.z + dir.z * t;
    if (altitudeAt) {
      for (let i = 0; i < 2; i++) {
        const alt = altitudeAt(x, z);
        t = (alt - origin.y) / dir.y;
        x = origin.x + dir.x * t;
        z = origin.z + dir.z * t;
      }
    }
    return { x, z };
  }
}
