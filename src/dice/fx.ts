import * as THREE from 'three';

interface P {
  obj: THREE.Object3D; mat: THREE.Material & { opacity: number };
  vel: THREE.Vector3; spin: THREE.Vector3; life: number; max: number;
  grav: number; s0: number; s1: number; fade: boolean; drag: number; base: number;
}

const PALETTE = ['#3182F6', '#F04452', '#03B26C', '#FFC342', '#8B5CF6', '#FF8A3D', '#FFFFFF'];

export class Fx {
  private list: P[] = [];
  private sphere = new THREE.SphereGeometry(1, 10, 8);
  private box = new THREE.BoxGeometry(1, 1, 1);
  private plane = new THREE.PlaneGeometry(1, 1);
  constructor(private scene: THREE.Scene) {}

  private add(geo: THREE.BufferGeometry, color: string, pos: THREE.Vector3, o: Partial<P> & { basic?: boolean; additive?: boolean; opacity?: number }) {
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: o.opacity ?? 1, depthWrite: false,
      blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(pos);
    m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    const s0 = o.s0 ?? 0.1;
    m.scale.setScalar(s0);
    this.scene.add(m);
    this.list.push({
      obj: m, mat, vel: o.vel ?? new THREE.Vector3(), spin: o.spin ?? new THREE.Vector3(),
      life: 0, max: o.max ?? 1, grav: o.grav ?? 0, s0, s1: o.s1 ?? s0, fade: o.fade ?? true, drag: o.drag ?? 0, base: o.opacity ?? 1,
    });
  }

  puff(pos: THREE.Vector3, color = '#E5E8EB', n = 14, size = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = new THREE.Vector3(Math.cos(a) * (1 + Math.random() * 2), 0.5 + Math.random() * 1.5, Math.sin(a) * (1 + Math.random() * 2)).multiplyScalar(size);
      this.add(this.sphere, color, pos.clone().add(new THREE.Vector3((Math.random() - .5) * .5, Math.random() * .3, (Math.random() - .5) * .5)),
        { vel: v, s0: 0.25 * size, s1: (0.6 + Math.random() * 0.5) * size, max: 0.6 + Math.random() * 0.4, drag: 2.5, opacity: 0.85 });
    }
  }

  sparkle(pos: THREE.Vector3, color = '#FFC342', n = 22, speed = 6) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.5 + Math.random()));
      this.add(this.box, color, pos.clone(), { vel: v, spin: new THREE.Vector3(8, 8, 8), s0: 0.13, s1: 0.02, grav: 14, max: 0.8 + Math.random() * 0.5, additive: true });
    }
  }

  dust(pos: THREE.Vector3, n = 6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this.add(this.sphere, '#D1D6DB', pos.clone().setY(0.1), {
        vel: new THREE.Vector3(Math.cos(a) * 2, 0.4, Math.sin(a) * 2), s0: 0.1, s1: 0.35, max: 0.45, drag: 4, opacity: 0.6,
      });
    }
  }

  confetti(area: { minX: number; maxX: number; minZ: number; maxZ: number }, n = 120, colors = PALETTE) {
    for (let i = 0; i < n; i++) {
      const pos = new THREE.Vector3(
        area.minX + Math.random() * (area.maxX - area.minX), 9 + Math.random() * 5,
        area.minZ + Math.random() * (area.maxZ - area.minZ));
      const c = colors[Math.floor(Math.random() * colors.length)];
      this.add(this.plane, c, pos, {
        vel: new THREE.Vector3((Math.random() - 0.5) * 2, -2 - Math.random() * 3, (Math.random() - 0.5) * 2),
        spin: new THREE.Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10),
        s0: 0.28, s1: 0.28, max: 3 + Math.random() * 1.5, grav: 1.2, drag: 0.4,
      });
    }
  }

  ring(pos: THREE.Vector3, color = '#FFFFFF', size = 4) {
    const geo = new THREE.RingGeometry(0.8, 1, 48);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.copy(pos).setY(0.05);
    m.scale.setScalar(0.3);
    this.scene.add(m);
    this.list.push({ obj: m, mat, vel: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0, max: 0.6, grav: 0, s0: 0.3, s1: size, fade: true, drag: 0, base: 0.8 });
  }

  tick(dt: number) {
    const keep: P[] = [];
    for (const p of this.list) {
      p.life += dt;
      const t = Math.min(1, p.life / p.max);
      p.vel.y -= p.grav * dt;
      if (p.drag) p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.obj.position.addScaledVector(p.vel, dt);
      p.obj.rotation.x += p.spin.x * dt; p.obj.rotation.y += p.spin.y * dt; p.obj.rotation.z += p.spin.z * dt;
      const s = p.s0 + (p.s1 - p.s0) * t;
      if (p.obj instanceof THREE.Mesh && (p.obj.geometry as THREE.BufferGeometry).type === 'RingGeometry') p.obj.scale.set(s, s, s);
      else p.obj.scale.setScalar(s);
      if (p.fade) p.mat.opacity = p.base * (t < 0.5 ? 1 : Math.max(0, 1 - (t - 0.5) / 0.5));
      if (t >= 1) { this.scene.remove(p.obj); p.mat.dispose(); } else keep.push(p);
    }
    this.list = keep;
  }

  clear() { for (const p of this.list) { this.scene.remove(p.obj); p.mat.dispose(); } this.list = []; }
}
