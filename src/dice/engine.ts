import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Tweens, ease, type Ease } from './tween';
import { Sound } from './sound';
import { Fx } from './fx';
import { FACE_AXIS, diceMaterials, textSprite, type Skin } from './textures';
import { disposeObject } from './models';
import { EVENTS, type DiceEvent } from './events';
import { EVENT_CATALOG, type EventMeta } from './catalog';
import type { EventRate } from './settings';

export const UP = new THREE.Vector3(0, 1, 0);

export interface Die {
  id: number;
  mesh: THREE.Mesh;
  body: CANNON.Body;
  size: number;
  inWorld: boolean;
  manual: boolean;
  alive: boolean;
  active: boolean;
  zero: boolean;
  mult: number;
  ghost: boolean;
  sign: 1 | -1;
  lastFace: number;
  tag: THREE.Sprite | null;
  start: THREE.Vector3;
}

export interface DieResult { face: number; value: number; tag?: string; ghost?: boolean; zero?: boolean; gold?: boolean }
export interface RollResult {
  dice: DieResult[];
  sum: number;
  doubles: boolean;
  bonus: number;
  event: EventMeta | null;
  narration: string | null;
}

/** 태블릿을 가운데 두고 앉은 방향. S=화면 아래쪽, N=위쪽, W=왼쪽, E=오른쪽 */
export type Side = 'S' | 'E' | 'N' | 'W';
/** 던진 사람 기준 스와이프. dy<0 이 앞(상대 쪽), xn 은 0~1 사이 가로 위치 */
export interface LocalSwipe { dx: number; dy: number; dt: number; xn: number }

export interface EngineCallbacks {
  onRollStart: (side: Side) => void;
  onResult: (r: RollResult) => void;
  onHint: (text: string | null) => void;
  onFlash: (color: string, ms: number) => void;
  onGray: (on: boolean) => void;
}

export interface Swipe { dx: number; dy: number; dt: number; x: number; y: number }

/** 화면 스와이프(dx,dy)를 그 자리에 앉은 사람 기준으로 바꾼다 */
function toLocal(side: Side, dx: number, dy: number) {
  switch (side) {
    case 'N': return { dx: -dx, dy: -dy };
    case 'W': return { dx: dy, dy: -dx };
    case 'E': return { dx: -dy, dy: dx };
    default: return { dx, dy };
  }
}
type Updater = (dt: number, now: number) => boolean | void;

const geoCache = new Map<number, THREE.BufferGeometry>();
function dieGeo(size: number) {
  let g = geoCache.get(size);
  if (!g) { g = new RoundedBoxGeometry(size, size, size, 4, size * 0.13); geoCache.set(size, g); }
  return g;
}

export class DiceEngine {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);
  readonly renderer: THREE.WebGLRenderer;
  readonly world: CANNON.World;
  readonly fx: Fx;
  readonly tweens = new Tweens();
  readonly sound = new Sound();
  arena = { minX: -6, maxX: 6, minZ: -4.5, maxZ: 4.5 };
  dice: Die[] = [];
  bonus = 0;
  mem: Record<string, unknown> = {};
  rate: EventRate = 'normal';
  busy = false;
  timeScale = 1;

  private walls: CANNON.Body[] = [];
  private diceMat = new CANNON.Material('dice');
  private temps = new Set<THREE.Object3D>();
  private tempBodies = new Set<CANNON.Body>();
  private updaters = new Set<Updater>();
  private frameWaiters: (() => void)[] = [];
  private raf = 0;
  private last = performance.now();
  lastDt = 1 / 60;
  private camBase = new THREE.Vector3();
  private shakeAmp = 0;
  private shakeDecay = 0;
  private seq = 0;
  private forced: string | null = null;
  private cooldown = 0;
  private lastEvent: string | null = null;
  private tapHandler: ((d: Die | null) => void) | null = null;
  private down: { x: number; y: number; t: number } | null = null;
  /** 이번 굴림을 던진 자리와 던진 사람 기준 스와이프 */
  side: Side = 'S';
  private local: LocalSwipe | null = null;
  private ro: ResizeObserver;
  private raycaster = new THREE.Raycaster();
  private disposed = false;

  constructor(private container: HTMLElement, private cb: EngineCallbacks) {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.setClearColor(0x000000, 0);
    r.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;';
    container.appendChild(r.domElement);
    this.renderer = r;

    const hemi = new THREE.HemisphereLight(0xffffff, 0xdfe5ec, 1.25);
    const dir = new THREE.DirectionalLight(0xffffff, 1.6);
    dir.position.set(5, 16, 8);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    Object.assign(dir.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 50 });
    dir.shadow.bias = -0.0006;
    dir.shadow.radius = 4;
    this.scene.add(hemi, dir);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.13 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -34, 0) });
    this.world.allowSleep = false;
    const floorMat = new CANNON.Material('floor');
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.diceMat, floorMat, { friction: 0.32, restitution: 0.32 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.diceMat, this.diceMat, { friction: 0.2, restitution: 0.4 }));
    const floorBody = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane(), material: floorMat });
    floorBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(floorBody);

    this.fx = new Fx(this.scene);
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(container);
    this.layout();

    r.domElement.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('keydown', this.onKey);
    this.loop();
  }

  // ------------------------------------------------------------------ 레이아웃
  private layout() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    const cam = this.camera;
    cam.aspect = w / h;
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const dist = Math.max(10.5, 13 / cam.aspect) / (2 * tan);
    cam.position.set(0, dist * 0.93, dist * 0.37);
    cam.lookAt(0, 0, 0.3);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.camBase.copy(cam.position);

    const plane = new THREE.Plane(UP, -0.5);
    const hit = (x: number, y: number) => {
      this.raycaster.setFromCamera(new THREE.Vector2(x, y), cam);
      const p = new THREE.Vector3();
      return this.raycaster.ray.intersectPlane(plane, p) ? p : new THREE.Vector3(0, 0, 0);
    };
    const tl = hit(-1, 1), tr = hit(1, 1), bl = hit(-1, -1);
    const halfW = Math.min(Math.abs(tl.x), Math.abs(tr.x));
    const m = 0.7;
    this.arena = { minX: -halfW + m, maxX: halfW - m, minZ: tl.z + 2.4, maxZ: bl.z - m };

    for (const b of this.walls) this.world.removeBody(b);
    this.walls = [];
    const { minX, maxX, minZ, maxZ } = this.arena;
    const W = maxX - minX, D = maxZ - minZ;
    const add = (x: number, z: number, sx: number, sz: number) => {
      const b = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(sx / 2, 15, sz / 2)) });
      b.position.set(x, 15, z);
      this.world.addBody(b);
      this.walls.push(b);
    };
    add(minX - 0.5, (minZ + maxZ) / 2, 1, D + 4);
    add(maxX + 0.5, (minZ + maxZ) / 2, 1, D + 4);
    add((minX + maxX) / 2, minZ - 0.5, W + 4, 1);
    add((minX + maxX) / 2, maxZ + 0.5, W + 4, 1);
  }

  // ------------------------------------------------------------------ 루프
  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.lastDt = dt;
    this.world.step(1 / 90, dt * this.timeScale, 6);
    for (const d of this.dice) {
      if (!d.alive) continue;
      if (d.manual) {
        if (d.inWorld) {
          d.body.position.set(d.mesh.position.x, d.mesh.position.y, d.mesh.position.z);
          const q = d.mesh.quaternion;
          d.body.quaternion.set(q.x, q.y, q.z, q.w);
        }
      } else {
        d.mesh.position.set(d.body.position.x, d.body.position.y, d.body.position.z);
        const q = d.body.quaternion;
        d.mesh.quaternion.set(q.x, q.y, q.z, q.w);
      }
      if (d.tag) d.tag.position.set(d.mesh.position.x, d.mesh.position.y + d.size * 0.5 + 0.75, d.mesh.position.z);
    }
    this.tweens.tick(now);
    for (const u of this.updaters) if (u(dt, now) === false) this.updaters.delete(u);
    this.fx.tick(dt);
    if (this.shakeAmp > 0.001) {
      this.camera.position.set(
        this.camBase.x + (Math.random() - 0.5) * this.shakeAmp,
        this.camBase.y + (Math.random() - 0.5) * this.shakeAmp,
        this.camBase.z + (Math.random() - 0.5) * this.shakeAmp);
      this.shakeAmp = Math.max(0, this.shakeAmp - this.shakeDecay * dt);
    } else this.camera.position.copy(this.camBase);
    this.renderer.render(this.scene, this.camera);
    const w = this.frameWaiters; this.frameWaiters = [];
    for (const f of w) f();
  };

  frame() { return new Promise<void>((r) => this.frameWaiters.push(r)); }
  wait(ms: number) { return this.tweens.tween(ms, () => {}, ease.linear); }
  tween(ms: number, fn: (t: number) => void, e: Ease = ease.inOutCubic) { return this.tweens.tween(ms, fn, e); }
  onUpdate(fn: Updater) { this.updaters.add(fn); return () => this.updaters.delete(fn); }
  shake(amp: number, ms: number) { this.shakeAmp = Math.max(this.shakeAmp, amp); this.shakeDecay = amp / (ms / 1000); }
  flash(color: string, ms = 300) { this.cb.onFlash(color, ms); }
  hint(t: string | null) { this.cb.onHint(t); }
  gray(on: boolean) { this.cb.onGray(on); }
  onTap(fn: ((d: Die | null) => void) | null) { this.tapHandler = fn; }

  // ------------------------------------------------------------------ 임시 오브젝트
  addTemp<T extends THREE.Object3D>(o: T): T { this.scene.add(o); this.temps.add(o); return o; }
  removeTemp(o: THREE.Object3D) { this.scene.remove(o); this.temps.delete(o); disposeObject(o); }
  addTempBody(b: CANNON.Body) { this.world.addBody(b); this.tempBodies.add(b); return b; }
  removeTempBody(b: CANNON.Body) { this.world.removeBody(b); this.tempBodies.delete(b); }
  async fadeOutTemp(o: THREE.Object3D, ms = 400) {
    const mats: THREE.Material[] = [];
    o.traverse((c) => { const m = (c as THREE.Mesh).material; if (m && !Array.isArray(m)) { (m as THREE.Material).transparent = true; mats.push(m as THREE.Material); } });
    const base = mats.map((m) => (m as THREE.Material & { opacity: number }).opacity);
    await this.tween(ms, (t) => mats.forEach((m, i) => { (m as THREE.Material & { opacity: number }).opacity = base[i] * (1 - t); }));
    this.removeTemp(o);
  }
  popLabel(text: string, pos: THREE.Vector3, opts: { color?: string; bg?: string; size?: number; ms?: number } = {}) {
    const s = this.addTemp(textSprite(text, opts));
    s.position.copy(pos);
    const y0 = pos.y, w = s.scale.x, h = s.scale.y;
    const ms = opts.ms ?? 1200;
    this.tween(ms, (t) => {
      s.position.y = y0 + t * 1.2;
      (s.material as THREE.SpriteMaterial).opacity = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      const sc = t < 0.12 ? ease.outBack(t / 0.12) : 1;
      s.scale.set(w * sc, h * sc, 1);
    }, ease.linear).then(() => this.removeTemp(s));
  }
  setTag(d: Die, text: string | null, opts: { color?: string; bg?: string } = {}) {
    if (d.tag) { this.removeTemp(d.tag); d.tag = null; }
    if (text) { d.tag = this.addTemp(textSprite(text, { size: 0.8, ...opts })); }
  }

  // ------------------------------------------------------------------ 주사위
  spawnDie(opts: { pos?: THREE.Vector3; size?: number; skin?: Skin; ghost?: boolean; physics?: boolean } = {}): Die {
    const size = opts.size ?? 1;
    const skin: Skin = opts.ghost ? 'ghost' : opts.skin ?? 'white';
    const mesh = new THREE.Mesh(dieGeo(size), diceMaterials(skin));
    mesh.castShadow = !opts.ghost;
    mesh.receiveShadow = true;
    const pos = opts.pos ?? new THREE.Vector3(0, size / 2, 0);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    const body = new CANNON.Body({
      mass: size * size * size, shape: new CANNON.Box(new CANNON.Vec3(size / 2, size / 2, size / 2)),
      material: this.diceMat, linearDamping: 0.12, angularDamping: 0.12,
    });
    body.position.set(pos.x, pos.y, pos.z);
    const inWorld = opts.physics !== false && !opts.ghost;
    const d: Die = {
      id: ++this.seq, mesh, body, size, inWorld, manual: !inWorld, alive: true, active: true, zero: false,
      mult: 1, ghost: !!opts.ghost, sign: 1, lastFace: 1, tag: null, start: pos.clone(),
    };
    if (inWorld) {
      this.world.addBody(body);
      body.addEventListener('collide', (e: { contact: CANNON.ContactEquation }) => {
        const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
        this.sound.clack(v);
        if (v > 9) this.fx.dust(d.mesh.position, 4);
      });
    }
    this.dice.push(d);
    return d;
  }

  removeDie(d: Die, puff = true) {
    if (puff) this.fx.puff(d.mesh.position.clone(), '#E5E8EB', 16, d.size);
    d.alive = false;
    d.active = false;
    this.scene.remove(d.mesh);
    if (d.inWorld) this.world.removeBody(d.body);
    d.inWorld = false;
    if (d.tag) { this.removeTemp(d.tag); d.tag = null; }
  }

  replaceDie(d: Die, opts: { size?: number; skin?: Skin }): Die {
    const n = this.spawnDie({ pos: d.mesh.position.clone(), size: opts.size ?? d.size, skin: opts.skin });
    n.mesh.quaternion.copy(d.mesh.quaternion);
    const i = this.dice.indexOf(d);
    this.removeDie(d, false);
    this.dice.splice(this.dice.indexOf(n), 1);
    this.dice.splice(i, 1, n);
    return n;
  }

  setSkin(d: Die, skin: Skin) { d.mesh.material = diceMaterials(skin); }

  freeze(d: Die) {
    d.manual = true;
    d.body.type = CANNON.Body.KINEMATIC;
    d.body.velocity.setZero();
    d.body.angularVelocity.setZero();
  }

  release(d: Die, vel?: THREE.Vector3, ang?: THREE.Vector3) {
    if (!d.inWorld) return;
    d.manual = false;
    d.body.type = CANNON.Body.DYNAMIC;
    d.body.position.set(d.mesh.position.x, d.mesh.position.y, d.mesh.position.z);
    const q = d.mesh.quaternion;
    d.body.quaternion.set(q.x, q.y, q.z, q.w);
    d.body.velocity.set(vel?.x ?? 0, vel?.y ?? 0, vel?.z ?? 0);
    d.body.angularVelocity.set(ang?.x ?? 0, ang?.y ?? 0, ang?.z ?? 0);
    d.body.wakeUp();
  }

  readFace(d: Die): { face: number; dot: number } {
    let best = -2, face = 1;
    for (let v = 1; v <= 6; v++) {
      const y = FACE_AXIS[v].clone().applyQuaternion(d.mesh.quaternion).y;
      if (y > best) { best = y; face = v; }
    }
    return { face, dot: best };
  }

  liveDice(): Die[] { return this.dice.filter((d) => d.alive && d.active && !d.ghost); }
  pickDie(exclude?: Die): Die { const l = this.liveDice().filter((d) => d !== exclude); return l[Math.floor(Math.random() * l.length)]; }

  /** 특정 눈이 위를 향하도록 회전 (현재 방향에서 최단 회전) */
  async setFace(d: Die, v: number, ms = 500, hop = 0.8) {
    this.freeze(d);
    const q0 = d.mesh.quaternion.clone();
    const axis = FACE_AXIS[v].clone().applyQuaternion(q0);
    let qA: THREE.Quaternion;
    if (axis.dot(UP) < -0.999) qA = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
    else qA = new THREE.Quaternion().setFromUnitVectors(axis, UP);
    const qT = qA.multiply(q0);
    const p0 = d.mesh.position.clone();
    const yEnd = d.size / 2;
    await this.tween(ms, (t) => {
      d.mesh.quaternion.slerpQuaternions(q0, qT, t);
      d.mesh.position.y = p0.y + (yEnd - p0.y) * t + Math.sin(Math.PI * t) * hop;
    });
  }

  /** 모서리를 축으로 한 칸 굴리기 (dir: 수평 단위 벡터) */
  async rollDie(d: Die, dir: THREE.Vector3, ms = 450) {
    this.freeze(d);
    const s = d.size;
    d.mesh.position.y = s / 2;
    const axis = UP.clone().cross(dir).normalize();
    const pivot = d.mesh.position.clone().addScaledVector(dir, s / 2).addScaledVector(UP, -s / 2);
    const c0 = d.mesh.position.clone().sub(pivot);
    const q0 = d.mesh.quaternion.clone();
    await this.tween(ms, (t) => {
      const a = t * Math.PI / 2;
      d.mesh.position.copy(pivot).add(c0.clone().applyAxisAngle(axis, a));
      d.mesh.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(axis, a).multiply(q0));
    }, ease.inOutQuad);
    await this.setFace(d, this.readFace(d).face, 60, 0);
  }

  /** 제자리에서 뛰어오르며 반대 면으로 뒤집기 */
  async flipDie(d: Die, ms = 600, height = 1.6) {
    this.freeze(d);
    const q0 = d.mesh.quaternion.clone();
    const ang = Math.random() * Math.PI * 2;
    const axis = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
    const y0 = d.size / 2;
    await this.tween(ms, (t) => {
      d.mesh.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(axis, Math.PI * t).multiply(q0));
      d.mesh.position.y = y0 + Math.sin(Math.PI * t) * height;
    }, ease.inOutQuad);
    await this.setFace(d, this.readFace(d).face, 60, 0);
  }

  async moveDie(d: Die, to: THREE.Vector3, ms = 500, e: Ease = ease.inOutCubic) {
    this.freeze(d);
    const p0 = d.mesh.position.clone();
    await this.tween(ms, (t) => d.mesh.position.lerpVectors(p0, to, t), e);
  }

  clampToArena(p: THREE.Vector3, margin = 0.6) {
    p.x = THREE.MathUtils.clamp(p.x, this.arena.minX + margin, this.arena.maxX - margin);
    p.z = THREE.MathUtils.clamp(p.z, this.arena.minZ + margin, this.arena.maxZ - margin);
    return p;
  }

  randomQuat() {
    return new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6.3, Math.random() * 6.3, Math.random() * 6.3));
  }

  /**
   * 주사위를 던진다. 던지는 자리(this.side)의 가장자리에서 반대편을 향해 던지고,
   * this.local(던진 사람 기준 스와이프)이 있으면 방향과 세기를 따른다.
   * swipe 인자는 예전 호환용으로 무시하고 this.local 만 쓴다.
   */
  throwDice(list: Die[], _swipe?: Swipe | null, power = 1) {
    const side = this.side;
    const sw = this.local;
    const { minX, maxX, minZ, maxZ } = this.arena;
    const halfEdge = side === 'S' || side === 'N' ? (maxX - minX) / 2 : (maxZ - minZ) / 2;
    // 던진 사람 기준: lat = 오른쪽(+), fwd = 앞(+)
    let u = (Math.random() - 0.5) * 3;
    if (sw) u = (THREE.MathUtils.clamp(sw.xn, 0, 1) - 0.5) * 2 * (halfEdge - 1.2);
    let lat = (Math.random() - 0.5) * 0.5, fwd = 1;
    let strength = 1;
    if (sw && Math.hypot(sw.dx, sw.dy) > 25 && sw.dy < 0) {
      lat = sw.dx; fwd = -sw.dy;
      const speed = Math.hypot(sw.dx, sw.dy) / Math.max(40, sw.dt);
      strength = THREE.MathUtils.clamp(speed * 0.8, 0.75, 1.6);
    }
    const len = Math.hypot(lat, fwd) || 1;
    lat /= len; fwd /= len;
    if (fwd < 0.45) { fwd = 0.45; const l = Math.hypot(lat, fwd); lat /= l; fwd /= l; }
    // 자리별 좌표 변환 (위에서 내려다본 화면에서 -z 가 위쪽)
    const toWorld = (l: number, f: number) => {
      switch (side) {
        case 'N': return new THREE.Vector3(-l, 0, f);
        case 'W': return new THREE.Vector3(f, 0, l);
        case 'E': return new THREE.Vector3(-f, 0, -l);
        default: return new THREE.Vector3(l, 0, -f);
      }
    };
    const startAt = (l: number, inset: number) => {
      l = THREE.MathUtils.clamp(l, -halfEdge + 1, halfEdge - 1);
      switch (side) {
        case 'N': return new THREE.Vector3(-l, 0, minZ + inset);
        case 'W': return new THREE.Vector3(minX + inset, 0, l);
        case 'E': return new THREE.Vector3(maxX - inset, 0, -l);
        default: return new THREE.Vector3(l, 0, maxZ - inset);
      }
    };
    const dir = toWorld(lat, fwd);
    const n = list.length;
    list.forEach((d, i) => {
      const off = (i - (n - 1) / 2) * 1.4 * Math.max(1, d.size * 0.8);
      const p = startAt(u + off, 0.6 + d.size * 0.3);
      p.y = 1.6 + d.size * 0.6 + i * 0.25;
      d.start.copy(p);
      d.mesh.position.copy(p);
      d.mesh.quaternion.copy(this.randomQuat());
      const sp = (5 + Math.random() * 2) * strength * power;
      const v = dir.clone().multiplyScalar(sp)
        .add(toWorld((Math.random() - 0.5) * 2, 0))
        .add(new THREE.Vector3(0, 2.5 + Math.random() * 2.5, 0));
      const a = new THREE.Vector3((Math.random() - 0.5) * 36, (Math.random() - 0.5) * 36, (Math.random() - 0.5) * 36);
      this.release(d, v, a);
    });
  }

  /** 물리 주사위가 멈출 때까지 기다리고, 비스듬히 선 주사위를 바로잡는다 */
  async settle(timeout = 5500) {
    const t0 = performance.now();
    let still = 0;
    for (;;) {
      await this.frame();
      const dyn = this.dice.filter((d) => d.alive && !d.manual && d.inWorld);
      const moving = dyn.some((d) => d.body.velocity.lengthSquared() > 0.03 || d.body.angularVelocity.lengthSquared() > 0.06);
      still = moving ? 0 : still + this.lastDt;
      if (still > 0.3 || dyn.length === 0) break;
      if (performance.now() - t0 > timeout) break;
    }
    const dyn = this.dice.filter((d) => d.alive && !d.manual && d.inWorld);
    await Promise.all(dyn.map(async (d) => {
      const { face, dot } = this.readFace(d);
      const p = d.mesh.position;
      const stacked = p.y > d.size / 2 + 0.25;
      const outside = p.x < this.arena.minX - 0.5 || p.x > this.arena.maxX + 0.5 || p.z < this.arena.minZ - 0.5 || p.z > this.arena.maxZ + 0.5;
      if (stacked || outside) {
        const to = this.clampToArena(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.4, 0, (Math.random() - 0.5) * 2.4)));
        to.y = d.size / 2;
        await this.moveDie(d, to, 300);
      }
      if (dot < 0.985 || stacked || outside) await this.setFace(d, face, 220, 0.25);
      else this.freeze(d);
    }));
  }

  // ------------------------------------------------------------------ 굴리기
  force(id: string | null) { this.forced = id; }

  private pickEvent(): DiceEvent | null {
    if (this.forced) {
      const ev = EVENTS[this.forced];
      this.forced = null;
      if (ev) return ev;
    }
    if (this.rate === 'off') return null;
    if (this.cooldown > 0) { this.cooldown--; return null; }
    const m = this.rate === 'low' ? 0.5 : this.rate === 'high' ? 2 : 1;
    const r = Math.random();
    const tier = r < 0.005 * m ? 'legendary' : r < 0.04 * m ? 'rare' : r < 0.15 * m ? 'common' : null;
    if (!tier) return null;
    const pool = EVENT_CATALOG.filter((e) => e.tier === tier && e.id !== this.lastEvent && EVENTS[e.id]);
    const meta = pool[Math.floor(Math.random() * pool.length)];
    if (!meta) return null;
    this.cooldown = 2;
    this.lastEvent = meta.id;
    return EVENTS[meta.id];
  }

  private clearRound() {
    for (const d of this.dice) this.removeDie(d, false);
    this.dice = [];
    for (const o of [...this.temps]) this.removeTemp(o);
    for (const b of [...this.tempBodies]) this.removeTempBody(b);
    this.updaters.clear();
    this.fx.clear();
    this.bonus = 0;
    this.mem = {};
    this.timeScale = 1;
  }

  /** 원격(폰)에서 던지기. 굴리는 중이면 false */
  rollFrom(side: Side, local: LocalSwipe | null): boolean {
    if (this.busy || this.disposed) return false;
    this.side = side;
    this.local = local;
    void this.roll(null, true);
    return true;
  }

  /** 원격 터치 (참여형 이벤트). dieIndex 가 있으면 그 주사위를 누른 것으로 처리 */
  remoteTap(dieIndex?: number | null) {
    if (!this.tapHandler) return;
    const list = this.liveDice().filter((d) => !d.ghost);
    this.tapHandler(dieIndex == null ? null : list[dieIndex] ?? null);
  }

  get interactive() { return !!this.tapHandler; }

  async roll(swipe?: Swipe | null, keepSide = false) {
    if (this.busy || this.disposed) return;
    if (!keepSide) {
      this.side = 'S';
      this.local = null;
      if (swipe) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        const fx = (swipe.x - rect.left) / Math.max(1, rect.width);
        const fy = (swipe.y - rect.top) / Math.max(1, rect.height);
        // 가장 가까운 가장자리 쪽에 앉은 사람이 던졌다고 본다
        const dist: [Side, number][] = [['S', 1 - fy], ['N', fy], ['W', fx], ['E', 1 - fx]];
        this.side = dist.sort((p, q) => p[1] - q[1])[0][0];
        const l = toLocal(this.side, swipe.dx, swipe.dy);
        const xn = this.side === 'S' ? fx : this.side === 'N' ? 1 - fx : this.side === 'W' ? fy : 1 - fy;
        this.local = { dx: l.dx, dy: l.dy, dt: swipe.dt, xn };
      }
    }
    this.busy = true;
    this.sound.unlock();
    this.cb.onRollStart(this.side);
    this.clearRound();
    const ev = this.pickEvent();
    const meta = ev ? EVENT_CATALOG.find((e) => e.id === ev.id) ?? null : null;
    let result: RollResult;
    try {
      this.spawnDie();
      this.spawnDie();
      ev?.setup?.(this);
      this.throwDice(this.dice.filter((d) => d.alive && d.inWorld), swipe);
      this.sound.play('throw');
      const during = ev?.during ? ev.during(this) : null;
      await this.settle();
      if (during) { await during; await this.settle(); }
      if (ev?.after) await ev.after(this);
      await this.wait(120);
      result = this.compute(meta);
      result.narration = ev ? ev.narrate(this, result) : null;
      if (result.doubles) this.celebrate(result);
    } catch (e) {
      console.error('[dice]', e);
      result = this.compute(meta);
    } finally {
      this.timeScale = 1;
      this.tapHandler = null;
      this.cb.onHint(null);
      this.cb.onGray(false);
    }
    for (const d of this.dice) if (d.alive && d.inWorld && !d.manual) this.freeze(d);
    this.busy = false;
    this.cb.onResult(result);
  }

  compute(meta: EventMeta | null): RollResult {
    const shown = this.dice.filter((d) => (d.alive || d.zero) && d.active);
    const dice: DieResult[] = shown.map((d) => {
      const face = d.alive ? this.readFace(d).face : d.lastFace;
      if (d.ghost) return { face, value: d.sign * face, tag: d.sign > 0 ? '유령 +' : '유령 −', ghost: true };
      if (d.zero) return { face, value: 0, tag: '0', zero: true };
      return { face, value: face * d.mult, tag: d.mult > 1 ? `×${d.mult}` : undefined };
    });
    const real = dice.filter((x) => !x.ghost && !x.zero);
    const doubles = real.length === 2 && dice.filter((x) => !x.ghost).length === 2 && real[0].face === real[1].face;
    const raw = dice.reduce((s, x) => s + x.value, 0) + this.bonus;
    return { dice, sum: Math.max(1, raw), doubles, bonus: this.bonus, event: meta, narration: null };
  }

  private celebrate(r: RollResult) {
    this.sound.play('double');
    for (const d of this.liveDice()) this.fx.sparkle(d.mesh.position.clone().setY(1), '#FFC342', 26, 7);
    this.flash('rgba(255,214,102,.35)', 400);
    if (r.dice[0]?.face === 6) this.fx.confetti(this.arena, 140);
    else this.fx.confetti(this.arena, 50);
  }

  // ------------------------------------------------------------------ 입력
  private pointerToDie(e: PointerEvent): Die | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const meshes = this.dice.filter((d) => d.alive).map((d) => d.mesh);
    const hit = this.raycaster.intersectObjects(meshes, false)[0];
    return hit ? this.dice.find((d) => d.mesh === hit.object) ?? null : null;
  }

  private onDown = (e: PointerEvent) => {
    this.sound.unlock();
    if (this.tapHandler) { this.tapHandler(this.pointerToDie(e)); return; }
    if (this.busy) return;
    this.down = { x: e.clientX, y: e.clientY, t: performance.now() };
  };

  private onUp = (e: PointerEvent) => {
    if (!this.down) return;
    const d = this.down;
    this.down = null;
    if (this.busy) return;
    this.roll({ dx: e.clientX - d.x, dy: e.clientY - d.y, dt: performance.now() - d.t, x: d.x, y: d.y });
  };

  private onKey = (e: KeyboardEvent) => {
    if (e.code === 'Space' && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); if (this.tapHandler) this.tapHandler(null); else this.roll(null); }
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('keydown', this.onKey);
    this.tweens.clear();
    this.clearRound();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
