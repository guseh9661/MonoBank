import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import type { DiceEngine, Die, RollResult } from './engine';
import { ease } from './tween';
import { josa } from '@/lib/josa';
import {
  makeBlackHole, makeBolt, makeBowlingBall, makeCat, makeDuck, makeHammer, makeMirror,
  makePillar, makeSnail, makeTornado, makeUfo,
} from './models';

export interface DiceEvent {
  id: string;
  setup?: (e: DiceEngine) => void;
  during?: (e: DiceEngine) => Promise<void>;
  after?: (e: DiceEngine) => Promise<void>;
  narrate: (e: DiceEngine, r: RollResult) => string;
}

const UP = new THREE.Vector3(0, 1, 0);
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const randAng = (s: number) => V(rnd(-s, s), rnd(-s, s), rnd(-s, s));
const face = (e: DiceEngine, d: Die) => e.readFace(d).face;
const sumFaces = (e: DiceEngine) => e.liveDice().reduce((s, d) => s + face(e, d) * d.mult, 0);
const centroid = (dice: Die[]) => {
  const c = V();
  dice.forEach((d) => c.add(d.mesh.position));
  return c.multiplyScalar(1 / Math.max(1, dice.length)).setY(0);
};
const M = <T,>(e: DiceEngine, k: string) => e.mem[k] as T;

/** 캐릭터를 목표 지점까지 뒤뚱뒤뚱 걷게 한다 (모델은 +x 를 바라봄) */
async function walk(e: DiceEngine, obj: THREE.Object3D, to: THREE.Vector3, speed = 2.6, opts: { step?: string; bob?: number; waddle?: number } = {}) {
  const from = obj.position.clone();
  const dist = from.distanceTo(to);
  if (dist < 0.01) return;
  const dir = to.clone().sub(from).normalize();
  obj.rotation.order = 'YXZ';
  obj.rotation.y = Math.atan2(-dir.z, dir.x);
  const ms = (dist / speed) * 1000;
  let lastStep = 0;
  const legs = (obj.userData.legs as THREE.Object3D[] | undefined) ?? [];
  await e.tween(ms, (t) => {
    obj.position.lerpVectors(from, to, t);
    const ph = (t * ms) / 1000 * 10;
    obj.rotation.x = Math.sin(ph) * (opts.waddle ?? 0.14);
    obj.position.y = Math.abs(Math.sin(ph)) * (opts.bob ?? 0.06);
    legs.forEach((l, i) => { l.rotation.z = Math.sin(ph + (i % 2) * Math.PI) * 0.5; });
    if (opts.step && Math.floor(ph / Math.PI) !== lastStep) { lastStep = Math.floor(ph / Math.PI); e.sound.play(opts.step); }
  }, ease.linear);
  obj.rotation.x = 0;
  obj.position.y = 0;
}

function faceTo(obj: THREE.Object3D, dir: THREE.Vector3) {
  obj.rotation.order = 'YXZ';
  obj.rotation.y = Math.atan2(-dir.z, dir.x);
}

const label = (e: DiceEngine, text: string, pos: THREE.Vector3, opts: { color?: string; bg?: string; size?: number; ms?: number } = {}) =>
  e.popLabel(text, pos.clone().setY(pos.y + 1.4), opts);

// ======================================================================
export const EVENTS: Record<string, DiceEvent> = {
  // ----------------------------------------------------------- 던지는 순간
  split: {
    id: 'split',
    during: async (e) => {
      await e.wait(380);
      const d = e.pickDie();
      if (!d) return;
      const p = d.mesh.position.clone();
      const s = Math.random() < 0.5 ? -1 : 1;
      const n = e.spawnDie({ pos: p.clone().add(V(0.7 * s, 0.2, 0)) });
      n.mesh.quaternion.copy(e.randomQuat());
      const v = d.body.velocity;
      e.release(n, V(v.x + rnd(2.5, 4.5) * s, Math.max(3, v.y + 2), v.z), randAng(25));
      d.body.velocity.x -= 2.5 * s;
      e.fx.puff(p, '#FFFFFF', 12, 0.8);
      e.fx.sparkle(p, '#3182F6', 16, 5);
      e.sound.play('pop');
      label(e, '분열!', p, { color: '#3182F6' });
    },
    narrate: () => pick([
      '자, 여러분! 주사위가 셋으로 늘었습니다! 이게 바로 원 플러스 원 플러스 원 행사입니다!',
      '아니, 주사위가 분신술을 써요?! 셋이서 굴러갑니다! 이거 반칙 아닙니까?!',
    ]),
  },

  vanish: {
    id: 'vanish',
    during: async (e) => {
      await e.wait(520);
      const d = e.pickDie();
      if (!d || e.liveDice().length < 2) return;
      const p = d.mesh.position.clone();
      e.fx.puff(p, '#ADB5BD', 24, 1.5);
      e.sound.play('poof');
      e.removeDie(d, false);
      label(e, '펑!', p, { color: '#4E5968' });
    },
    narrate: () => pick([
      '어어?! 주사위 하나가 사라졌어요! 인사도 없이 퇴근했습니다!',
      '펑! 주사위 하나가 잠수를 탔습니다! 연락 두절입니다, 여러분!',
    ]),
  },

  giant: {
    id: 'giant',
    setup: (e) => {
      const g = e.replaceDie(e.dice[1], { size: 2 });
      g.mult = 2;
      e.mem.giant = g;
      e.sound.play('boom');
    },
    during: async (e) => {
      const g = M<Die>(e, 'giant');
      for (let i = 0; i < 120; i++) {
        await e.frame();
        if (g.body.position.y < 1.4 && g.body.velocity.y < -1) break;
      }
      e.shake(0.7, 700);
      e.fx.ring(g.mesh.position, '#FFFFFF', 6);
      e.fx.dust(g.mesh.position, 14);
      e.sound.play('boom');
    },
    after: async (e) => {
      const g = M<Die>(e, 'giant');
      e.setTag(g, '×2', { bg: '#3182F6', color: '#FFFFFF' });
    },
    narrate: (e) => {
      const f = face(e, M<Die>(e, 'giant'));
      return `쿵! 거대 주사위 등장! ${josa(f, '이/가')} 두 배, 무려 ${josa(f * 2, '이에요/예요')}! 역시 크기가 깡패입니다!`;
    },
  },

  // ----------------------------------------------------------- 굴러가는 중
  tornado: {
    id: 'tornado',
    during: async (e) => {
      await e.wait(600);
      const dice = e.liveDice();
      if (!dice.length) return;
      const c = e.clampToArena(centroid(dice), 2.5);
      const tor = e.addTemp(makeTornado());
      tor.position.copy(c);
      tor.scale.setScalar(0.01);
      const rings = tor.userData.rings as THREE.Mesh[];
      e.onUpdate((dt) => { rings.forEach((r, i) => { r.rotation.z += dt * (6 + i); }); tor.rotation.y += dt * 2; });
      e.sound.play('whoosh');
      await e.tween(350, (t) => tor.scale.setScalar(Math.max(0.01, t)), ease.outBack);
      dice.forEach((d) => e.freeze(d));
      const st = dice.map((d, i) => ({ a: i * Math.PI + rnd(0, 1), p: d.mesh.position.clone(), q: d.mesh.quaternion.clone() }));
      const spin = new THREE.Quaternion();
      await e.tween(1700, (t) => dice.forEach((d, i) => {
        const a = st[i].a + t * 14;
        const r = 1.0 + t * 1.0;
        const target = V(c.x + Math.cos(a) * r, 0.6 + t * 3.6, c.z + Math.sin(a) * r);
        d.mesh.position.lerpVectors(st[i].p, target, Math.min(1, t * 3));
        spin.setFromEuler(new THREE.Euler(t * 20, t * 14, t * 9));
        d.mesh.quaternion.copy(spin.clone().multiply(st[i].q));
      }), ease.linear);
      e.sound.play('whoosh');
      dice.forEach((d) => {
        const out = d.mesh.position.clone().sub(c).setY(0).normalize().multiplyScalar(rnd(4, 7));
        e.release(d, V(out.x, -2, out.z), randAng(20));
      });
      await e.tween(400, (t) => tor.scale.setScalar(Math.max(0.01, 1 - t)));
      e.removeTemp(tor);
    },
    narrate: () => pick([
      '회오리 출동! 주사위가 하늘 여행 다녀왔습니다! 결과는 처음부터 다시!',
      '바람 한번 제대로 불었습니다! 빙글빙글 돌고 돌아, 다시 굴렀어요!',
    ]),
  },

  // ----------------------------------------------------------- 멈춘 뒤
  lightning: {
    id: 'lightning',
    after: async (e) => {
      const d = e.pickDie();
      if (!d) return;
      e.mem.f = face(e, d);
      e.flash('rgba(25,31,40,.55)', 350);
      await e.wait(260);
      const top = d.mesh.position.clone().setY(d.size);
      const bolt = e.addTemp(makeBolt(V(top.x + rnd(-1.5, 1.5), 16, top.z - 3), top));
      const light = e.addTemp(new THREE.PointLight('#FFE066', 40, 8));
      light.position.copy(top).setY(1.5);
      e.flash('rgba(255,255,255,.95)', 250);
      e.sound.play('thunder');
      e.shake(0.4, 500);
      e.fx.sparkle(top, '#FFE066', 34, 9);
      await e.wait(220);
      e.removeTemp(bolt);
      await e.tween(500, (t) => { light.intensity = 40 * (1 - t); });
      e.removeTemp(light);
      d.mult = 2;
      e.setTag(d, '×2', { bg: '#FFD43B' });
    },
    narrate: (e) => {
      const f = M<number>(e, 'f');
      return `번쩍! 번개 맞은 ${josa(f, '이/가')} 풀충전! ${josa(f * 2, '으로/로')} 두 배 뻥튀기입니다!`;
    },
  },

  bowling: {
    id: 'bowling',
    after: async (e) => {
      e.mem.before = sumFaces(e);
      const live = e.liveDice();
      const c = centroid(live);
      const side = c.x > 0 ? -1 : 1;
      const start = V(side < 0 ? e.arena.minX + 0.3 : e.arena.maxX - 0.3, 0.7, THREE.MathUtils.clamp(c.z + rnd(-0.3, 0.3), e.arena.minZ + 1, e.arena.maxZ - 1));
      const ball = e.addTemp(makeBowlingBall());
      const body = new CANNON.Body({ mass: 10, shape: new CANNON.Sphere(0.7), linearDamping: 0.05 });
      body.position.set(start.x, start.y, start.z);
      const dir = c.clone().setY(0.7).sub(start).normalize();
      body.velocity.set(dir.x * 20, 0, dir.z * 20);
      let hit = false;
      body.addEventListener('collide', () => { if (!hit) { hit = true; e.sound.play('strike'); e.shake(0.35, 400); e.fx.sparkle(body.position as unknown as THREE.Vector3, '#FFFFFF', 12, 5); } });
      e.addTempBody(body);
      live.forEach((d) => e.release(d));
      e.sound.noise(1.0, 'lowpass', 300, 150, 0.25);
      const off = e.onUpdate(() => {
        ball.position.set(body.position.x, body.position.y, body.position.z);
        const q = body.quaternion; ball.quaternion.set(q.x, q.y, q.z, q.w);
      });
      label(e, '🎳', start, { bg: 'transparent', size: 1.6 });
      await e.wait(1100);
      off();
      e.removeTempBody(body);
      await e.fadeOutTemp(ball, 300);
      await e.settle();
    },
    narrate: (e) => {
      const b = M<number>(e, 'before'), a = sumFaces(e);
      return `스트라이크! 난데없는 볼링공이 판을 엎었습니다! ${b}에서 ${josa(a, '으로/로')}! ${a > b ? '이득 봤습니다!' : a < b ? '억울하면 볼링공한테 따지세요!' : '굴러온 보람이 없네요!'}`;
    },
  },

  earthquake: {
    id: 'earthquake',
    after: async (e) => {
      e.mem.before = sumFaces(e);
      const live = e.liveDice();
      e.sound.play('rumble');
      e.shake(0.9, 1400);
      label(e, '지진!', centroid(live), { color: '#F04452' });
      for (let k = 0; k < 3; k++) {
        live.forEach((d) => e.release(d, V(rnd(-2.5, 2.5), rnd(5, 8), rnd(-2.5, 2.5)), randAng(16)));
        e.fx.dust(centroid(live), 10);
        await e.wait(380);
      }
      await e.settle();
    },
    narrate: (e) => {
      const b = M<number>(e, 'before'), a = sumFaces(e);
      return `흔들흔들 지진 발생! 합계가 ${b}에서 ${josa(a, '으로/로')} 바뀌었습니다! ${a > b ? '땅이 도와줬네요!' : a < b ? '땅이 원망스럽습니다!' : '흔들기만 하고 끝!'}`;
    },
  },

  duck: {
    id: 'duck',
    after: async (e) => {
      const d = e.pickDie();
      if (!d) return;
      e.mem.before = face(e, d);
      e.mem.die = d;
      const p = d.mesh.position.clone();
      const dir = p.x < 0 ? 1 : -1;
      const duck = e.addTemp(makeDuck());
      duck.position.set(dir > 0 ? e.arena.minX - 2 : e.arena.maxX + 2, 0, p.z);
      await walk(e, duck, V(p.x - dir * (d.size / 2 + 0.75), 0, p.z), 2.8, { step: 'step' });
      e.sound.play('quack');
      label(e, '꽥!', duck.position.clone().setY(0.6), { color: '#E67700' });
      await e.wait(350);
      const pushTo = duck.position.clone().add(V(dir * d.size, 0, 0));
      await Promise.all([e.rollDie(d, V(dir, 0, 0), 560), walk(e, duck, pushTo, (d.size / 0.56), { waddle: 0.05 })]);
      await e.wait(250);
      e.sound.play('quack');
      await walk(e, duck, V(duck.position.x + dir * 0.6, 0, e.arena.minZ - 3), 3.2, { step: 'step' });
      e.removeTemp(duck);
    },
    narrate: (e) => {
      const b = M<number>(e, 'before'), a = face(e, M<Die>(e, 'die'));
      return pick([
        `꽥꽥! 지나가던 오리가 ${josa(b, '을/를')} ${josa(a, '으로/로')} 밀어 버렸습니다! 사과도 없이 쿨하게 퇴장!`,
        `오리 난입! ${josa(b, '을/를')} 툭 밀어서 ${josa(a, '으로/로')}! 오리 씨, 지금 뭐 하시는 거예요?!`,
      ]);
    },
  },

  cat: {
    id: 'cat',
    after: async (e) => {
      const d = e.pickDie();
      if (!d) return;
      const f = face(e, d);
      e.mem.f = f;
      const p = d.mesh.position.clone();
      const knock = p.x >= 0 ? 1 : -1;
      const cat = e.addTemp(makeCat());
      cat.position.set(knock > 0 ? e.arena.minX - 2.5 : e.arena.maxX + 2.5, 0, p.z + 0.3);
      await walk(e, cat, V(p.x - knock * 1.75, 0, p.z - 0.3), 2.4, { waddle: 0.05, bob: 0.04 });
      e.sound.play('meow');
      label(e, '냥?', cat.position.clone().setY(0.9), { color: '#C46A2B' });
      const paw = cat.userData.paw as THREE.Group;
      e.freeze(d);
      for (let k = 0; k < 2; k++) {
        await e.tween(220, (t) => { paw.rotation.z = 0.7 * (1 - t) - 0.15 * t; });
        const q0 = d.mesh.quaternion.clone();
        e.sound.play('tick');
        await e.tween(220, (t) => {
          d.mesh.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(UP, Math.sin(t * Math.PI) * 0.25).multiply(q0));
          paw.rotation.z = -0.15 + 0.85 * t;
        });
        await e.wait(220);
      }
      // 마지막 한 방
      await e.tween(140, (t) => { paw.rotation.z = 0.7 - 1.1 * t; }, ease.inCubic);
      e.sound.play('whoosh');
      const from = d.mesh.position.clone();
      const edge = knock > 0 ? e.arena.maxX + 3.5 : e.arena.minX - 3.5;
      const q0 = d.mesh.quaternion.clone();
      await e.tween(900, (t) => {
        d.mesh.position.set(from.x + (edge - from.x) * t, from.y + Math.sin(Math.min(1, t * 1.6) * Math.PI) * 1.2 - (t > 0.6 ? (t - 0.6) * 14 : 0), from.z);
        d.mesh.quaternion.copy(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -knock * t * 8)).multiply(q0));
      }, ease.linear);
      d.lastFace = f;
      e.removeDie(d, false);
      d.active = true;
      d.zero = true;
      paw.rotation.z = 0;
      await e.wait(300);
      label(e, '😼', cat.position.clone().setY(1.1), { bg: 'transparent', size: 1.5 });
      e.sound.play('meow');
      await e.wait(500);
      await walk(e, cat, V(cat.position.x, 0, e.arena.maxZ + 3), 2.6, { waddle: 0.05 });
      e.removeTemp(cat);
    },
    narrate: (e) => pick([
      `냥냥 펀치! 고양이가 ${josa(M<number>(e, 'f'), '을/를')} 바닥으로 떨궜습니다! 그 주사위는 0점! 근데 귀여우니까 봐줍니다!`,
      `고양이 난입! 툭, 툭, 툭, 결국 떨어뜨렸어요! 집사 여러분은 이 기분 아시죠?!`,
    ]),
  },

  hammer: {
    id: 'hammer',
    after: async (e) => {
      const d = e.pickDie();
      if (!d) return;
      e.mem.before = face(e, d);
      e.mem.die = d;
      const p = d.mesh.position.clone();
      const side = p.x > 0 ? -1 : 1;
      const h = e.addTemp(makeHammer());
      h.position.set(p.x + side * 3.3, d.size + 0.45, p.z);
      h.rotation.z = 0;
      h.scale.setScalar(0.01);
      await e.tween(300, (t) => h.scale.setScalar(Math.max(0.01, t)), ease.outBack);
      await e.tween(300, (t) => { h.rotation.z = -side * 0.5 * t; });
      await e.tween(230, (t) => { h.rotation.z = -side * 0.5 + side * (Math.PI / 2 + 0.5) * t; }, ease.inCubic);
      e.sound.play('bonk');
      e.shake(0.55, 450);
      e.fx.sparkle(p.clone().setY(d.size), '#FFD43B', 20, 6);
      label(e, '쾅!', p, { color: '#F04452' });
      e.freeze(d);
      await e.tween(120, (t) => d.mesh.scale.set(1 + 0.25 * t, 1 - 0.45 * t, 1 + 0.25 * t), ease.outQuad);
      d.mesh.position.y = d.size / 2;
      const back = e.tween(500, (t) => { h.rotation.z = side * Math.PI / 2 * (1 - t); h.position.y = d.size + 0.45 + t * 3; });
      await e.tween(140, (t) => d.mesh.scale.set(1.25 - 0.25 * t, 0.55 + 0.45 * t, 1.25 - 0.25 * t), ease.outBack);
      d.mesh.scale.set(1, 1, 1);
      await e.flipDie(d, 650, 2.2);
      await back;
      await e.fadeOutTemp(h, 300);
    },
    narrate: (e) => `쾅! 하늘에서 망치가 떨어졌습니다! ${josa(M<number>(e, 'before'), '을/를')} 한 방에 뒤집어서 ${josa(face(e, M<Die>(e, 'die')), '으로/로')}! 이것이 바로 참교육!`,
  },

  shy: {
    id: 'shy',
    after: async (e) => {
      const d = e.pickDie();
      if (!d) return;
      e.mem.before = face(e, d);
      e.mem.die = d;
      label(e, '///', d.mesh.position, { color: '#FF6B9A', bg: 'transparent', size: 1.2 });
      e.sound.play('aww');
      e.freeze(d);
      const q0 = d.mesh.quaternion.clone();
      await e.tween(700, (t) => d.mesh.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(UP, Math.sin(t * Math.PI * 3) * 0.18).multiply(q0)), ease.linear);
      await e.flipDie(d, 700, 1.0);
      label(e, '(〃ω〃)', d.mesh.position, { color: '#FF6B9A', bg: 'transparent', size: 0.9 });
    },
    narrate: (e) => `어머머, 다들 쳐다보니까 ${josa(M<number>(e, 'before'), '이/가')} 부끄러워서 홱 돌아누웠어요! 그래서 ${josa(face(e, M<Die>(e, 'die')), '이에요/예요')}! 낯가림 심한 친구네요!`,
  },

  sneeze: {
    id: 'sneeze',
    after: async (e) => {
      const d = e.pickDie();
      if (!d) return;
      e.mem.before = face(e, d);
      e.mem.die = d;
      e.freeze(d);
      for (const txt of ['에…', '에…에…']) {
        label(e, txt, d.mesh.position, { size: 0.8, ms: 700 });
        await e.tween(380, (t) => d.mesh.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.16), ease.linear);
      }
      e.sound.play('achoo');
      await e.wait(380);
      label(e, '에취!', d.mesh.position, { color: '#F04452', size: 1.2 });
      e.fx.puff(d.mesh.position.clone(), '#FFFFFF', 8, 0.5);
      const dirs = [V(1, 0, 0), V(-1, 0, 0), V(0, 0, 1), V(0, 0, -1)].filter((v) => {
        const q = d.mesh.position.clone().addScaledVector(v, d.size * 1.2);
        return q.x > e.arena.minX && q.x < e.arena.maxX && q.z > e.arena.minZ && q.z < e.arena.maxZ;
      });
      await e.rollDie(d, pick(dirs.length ? dirs : [V(1, 0, 0)]), 380);
    },
    narrate: (e) => `에취! ${josa(M<number>(e, 'before'), '이/가')} 재채기하다가 ${josa(face(e, M<Die>(e, 'die')), '으로/로')} 굴러갔습니다! 여러분, 환절기 감기 조심하세요!`,
  },

  magnet: {
    id: 'magnet',
    after: async (e) => {
      const live = e.liveDice();
      if (live.length < 2) return;
      const [a, b] = live;
      const fa = face(e, a);
      e.mem.f = fa;
      const mid = a.mesh.position.clone().add(b.mesh.position).multiplyScalar(0.5);
      label(e, '🧲', mid, { bg: 'transparent', size: 2, ms: 1600 });
      const dir = b.mesh.position.clone().sub(a.mesh.position).setY(0).normalize();
      const ta = mid.clone().addScaledVector(dir, -0.56).setY(a.size / 2);
      const tb = mid.clone().addScaledVector(dir, 0.56).setY(b.size / 2);
      await e.wait(300);
      await Promise.all([e.moveDie(a, ta, 550, ease.inCubic), e.moveDie(b, tb, 550, ease.inCubic)]);
      e.sound.play('clank');
      e.shake(0.2, 250);
      e.fx.sparkle(mid.clone().setY(0.6), '#ADB5BD', 18, 5);
      await e.wait(250);
      await e.setFace(b, fa, 520, 0.8);
      e.sound.play('ding');
    },
    narrate: (e) => `철컥! 자석처럼 딱 붙었습니다! 둘 다 ${josa(M<number>(e, 'f'), '으로/로')} 맞춰서 더블! 이 정도면 천생연분 아닙니까?!`,
  },

  rewind: {
    id: 'rewind',
    after: async (e) => {
      e.mem.before = sumFaces(e);
      const dice = e.liveDice();
      await e.wait(300);
      e.gray(true);
      e.hint('⏪ 되감는 중…');
      e.sound.play('reverse');
      dice.forEach((d) => e.freeze(d));
      const st = dice.map((d) => ({ p: d.mesh.position.clone(), q: d.mesh.quaternion.clone(), qt: e.randomQuat() }));
      await e.tween(1000, (t) => dice.forEach((d, i) => {
        const pos = st[i].p.clone().lerp(d.start, t);
        pos.y += Math.sin(t * Math.PI) * 1.5;
        d.mesh.position.copy(pos);
        d.mesh.quaternion.slerpQuaternions(st[i].q, st[i].qt, t);
      }), ease.inOutCubic);
      e.gray(false);
      e.hint(null);
      await e.wait(200);
      e.throwDice(dice, null);
      e.sound.play('throw');
      await e.settle();
    },
    narrate: (e) => `잠깐! 방금 건 없던 걸로 하겠습니다! 되감기 찬스! ${M<number>(e, 'before')} 말고 ${josa(sumFaces(e), '이에요/예요')}!`,
  },

  blackhole: {
    id: 'blackhole',
    after: async (e) => {
      e.mem.before = sumFaces(e);
      const dice = e.liveDice();
      const c = e.clampToArena(centroid(dice), 2);
      const hole = e.addTemp(makeBlackHole());
      hole.position.copy(c).setY(1.4);
      hole.scale.setScalar(0.01);
      const disks = hole.userData.disks as THREE.Mesh[];
      e.onUpdate((dt) => { disks[0].rotation.z += dt * 3; disks[1].rotation.z -= dt * 5; });
      await e.tween(450, (t) => hole.scale.setScalar(Math.max(0.01, t)), ease.outBack);
      e.sound.play('swallow');
      dice.forEach((d) => e.freeze(d));
      const st = dice.map((d) => ({ p: d.mesh.position.clone(), q: d.mesh.quaternion.clone(), a0: Math.atan2(d.mesh.position.z - c.z, d.mesh.position.x - c.x), r0: d.mesh.position.distanceTo(c) }));
      await e.tween(1300, (t) => dice.forEach((d, i) => {
        const a = st[i].a0 + t * 9;
        const r = st[i].r0 * (1 - t);
        d.mesh.position.set(c.x + Math.cos(a) * r, st[i].p.y + (1.4 - st[i].p.y) * t, c.z + Math.sin(a) * r);
        d.mesh.scale.setScalar(Math.max(0.02, 1 - t));
        d.mesh.quaternion.copy(new THREE.Quaternion().setFromEuler(new THREE.Euler(t * 12, t * 8, 0)).multiply(st[i].q));
      }), ease.inQuad);
      dice.forEach((d) => { d.mesh.visible = false; });
      await e.tween(700, (t) => hole.scale.setScalar(1 + Math.sin(t * Math.PI * 4) * 0.15), ease.linear);
      e.sound.play('spit');
      e.shake(0.3, 300);
      dice.forEach((d) => {
        d.mesh.visible = true;
        d.mesh.scale.setScalar(1);
        d.mesh.position.copy(c).setY(1.6);
        d.mesh.quaternion.copy(e.randomQuat());
        const a = rnd(0, Math.PI * 2);
        e.release(d, V(Math.cos(a) * rnd(5, 8), rnd(4, 7), Math.sin(a) * rnd(5, 8)), randAng(25));
      });
      await e.tween(500, (t) => hole.scale.setScalar(Math.max(0.01, 1 - t)), ease.inCubic);
      e.removeTemp(hole);
      await e.settle();
    },
    narrate: (e) => `블랙홀이 꿀꺽! 하더니 퉤! 뱉었습니다! ${josa(M<number>(e, 'before'), '은/는')} 우주로 날아가고 ${josa(sumFaces(e), '이/가')} 돌아왔어요! 스케일 실화입니까?!`,
  },

  ghost: {
    id: 'ghost',
    after: async (e) => {
      const f = 1 + Math.floor(Math.random() * 6);
      const sign: 1 | -1 = Math.random() < 0.55 ? 1 : -1;
      e.mem.f = f; e.mem.sign = sign;
      const c = centroid(e.liveDice());
      const pos = e.clampToArena(c.clone().add(V(rnd(-1.5, 1.5), 0, -1.8)), 1);
      const g = e.spawnDie({ ghost: true, pos: pos.clone().setY(3.5) });
      await e.setFace(g, f, 0, 0);
      g.mesh.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, rnd(0, 6)));
      g.sign = sign;
      const mats = g.mesh.material as THREE.MeshStandardMaterial[];
      e.sound.tone(520, 300, 1.0, 'sine', 0.2);
      e.sound.tone(780, 450, 1.0, 'triangle', 0.08, 0.1);
      await e.tween(1000, (t) => {
        g.mesh.position.set(pos.x, 3.5 - 2.5 * t, pos.z);
        mats.forEach((m) => { m.opacity = 0.5 * t; });
      }, ease.outCubic);
      e.setTag(g, sign > 0 ? `+${f}` : `−${f}`, { bg: sign > 0 ? '#E8F3FF' : '#FFEEEE', color: sign > 0 ? '#1B64DA' : '#F04452' });
      e.onUpdate((_, now) => { g.mesh.position.y = 1.0 + Math.sin(now / 320) * 0.15; g.mesh.rotation.y += 0.004; });
      label(e, '👻', g.mesh.position, { bg: 'transparent', size: 1.4 });
    },
    narrate: (e) => {
      const f = M<number>(e, 'f');
      return M<number>(e, 'sign') > 0
        ? `으스스, 유령 주사위 ${josa(f, '이/가')} 몰래 합계에 붙었습니다! 공짜는 좋은데 소름은 덤입니다!`
        : `으악! 유령 주사위가 합계에서 ${josa(f, '을/를')} 쏙 빼 갔어요! 이건 귀신이 곡할 노릇입니다!`;
    },
  },

  ufo: {
    id: 'ufo',
    after: async (e) => {
      const d = e.pickDie();
      if (!d) return;
      const f = face(e, d);
      let nf = 1 + Math.floor(Math.random() * 6);
      if (nf === f) nf = (nf % 6) + 1;
      e.mem.f = f; e.mem.nf = nf;
      const p = d.mesh.position.clone();
      const ufo = e.addTemp(makeUfo());
      const lights = ufo.userData.lights as THREE.Mesh[];
      const beam = ufo.userData.beam as THREE.Mesh;
      const bm = beam.material as THREE.MeshBasicMaterial;
      e.onUpdate((dt, now) => { ufo.rotation.y += dt * 1.5; lights.forEach((l, i) => { l.visible = Math.floor(now / 150 + i) % 2 === 0; }); });
      const from = V(p.x - 9, 8, p.z - 4), hover = V(p.x, 3.8, p.z);
      ufo.position.copy(from);
      e.sound.play('wobble');
      await e.tween(1100, (t) => ufo.position.lerpVectors(from, hover, t), ease.outCubic);
      beam.scale.y = 3.3; beam.position.y = -3.3 / 2;
      await e.tween(300, (t) => { bm.opacity = 0.45 * t; });
      e.freeze(d);
      const q0 = d.mesh.quaternion.clone();
      await e.tween(900, (t) => {
        d.mesh.position.set(p.x, d.size / 2 + t * 2.8, p.z);
        d.mesh.scale.setScalar(1 - 0.6 * t);
        d.mesh.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(UP, t * 8).multiply(q0));
      }, ease.inQuad);
      d.mesh.visible = false;
      e.sound.play('wobble');
      await e.tween(500, (t) => { ufo.position.x = hover.x + Math.sin(t * Math.PI * 2) * 0.4; });
      await e.setFace(d, nf, 0, 0);
      d.mesh.position.set(p.x, d.size / 2 + 2.8, p.z);
      d.mesh.visible = true;
      await e.tween(900, (t) => {
        d.mesh.position.y = d.size / 2 + 2.8 * (1 - t);
        d.mesh.scale.setScalar(0.4 + 0.6 * t);
      }, ease.outQuad);
      d.mesh.scale.setScalar(1);
      await e.tween(250, (t) => { bm.opacity = 0.45 * (1 - t); });
      const away = V(p.x + 10, 9, p.z - 5);
      await e.tween(800, (t) => ufo.position.lerpVectors(hover, away, t), ease.inCubic);
      e.removeTemp(ufo);
    },
    narrate: (e) => {
      const f = M<number>(e, 'f'), nf = M<number>(e, 'nf');
      return `UFO 출현! 외계인이 ${josa(f, '을/를')} 납치하고 ${josa(nf, '을/를')} 두고 갔습니다! ${nf > f ? '외계인 형님, 감사합니다!' : nf < f ? '이건 완전 사기 거래예요!' : '똑같은 걸로 바꿔 갔어요, 왜 오신 거예요?!'}`;
    },
  },

  mirror: {
    id: 'mirror',
    after: async (e) => {
      const live = e.liveDice();
      if (live.length < 2) return;
      const [a, b] = live;
      const fa = face(e, a);
      e.mem.f = fa;
      const mid = a.mesh.position.clone().add(b.mesh.position).multiplyScalar(0.5);
      const dir = b.mesh.position.clone().sub(a.mesh.position).setY(0).normalize();
      const m = e.addTemp(makeMirror());
      faceTo(m, dir);
      m.position.set(mid.x, 9, mid.z);
      e.sound.play('shimmer');
      await e.tween(700, (t) => { m.position.y = 9 - 7.7 * t; }, ease.outBounce);
      e.fx.sparkle(mid.clone().setY(1.5), '#B2D7FF', 20, 4);
      e.flash('rgba(232,243,255,.6)', 250);
      await e.setFace(b, fa, 560, 0.6);
      e.sound.play('ding');
      await e.wait(250);
      await e.tween(500, (t) => { m.position.y = 1.3 + t * 9; }, ease.inCubic);
      e.removeTemp(m);
    },
    narrate: (e) => `거울아 거울아! ${josa(M<number>(e, 'f'), '을/를')} 비추니까 하나 더 생겼습니다! 똑같이 ${M<number>(e, 'f')}, 더블입니다!`,
  },

  battle: {
    id: 'battle',
    after: async (e) => {
      const live = e.liveDice();
      if (live.length < 2) return;
      const [a, b] = live;
      const fa = face(e, a), fb = face(e, b);
      const win = fa > fb ? a : fb > fa ? b : pick([a, b]);
      const lose = win === a ? b : a;
      e.mem.fw = face(e, win);
      const mid = e.clampToArena(a.mesh.position.clone().add(b.mesh.position).multiplyScalar(0.5), 2);
      label(e, 'VS', mid, { color: '#F04452', size: 1.6, ms: 1400 });
      const dir = b.mesh.position.clone().sub(a.mesh.position).setY(0).normalize();
      if (dir.lengthSq() < 0.5) dir.set(1, 0, 0);
      const pa = mid.clone().addScaledVector(dir, -1.4).setY(0.5), pb = mid.clone().addScaledVector(dir, 1.4).setY(0.5);
      await Promise.all([e.moveDie(a, pa, 450), e.moveDie(b, pb, 450)]);
      for (let k = 0; k < 3; k++) {
        await Promise.all([
          e.moveDie(a, mid.clone().addScaledVector(dir, -0.52).setY(0.5), 170, ease.inQuad),
          e.moveDie(b, mid.clone().addScaledVector(dir, 0.52).setY(0.5), 170, ease.inQuad),
        ]);
        e.sound.play('clash');
        e.shake(0.28, 220);
        e.fx.sparkle(mid.clone().setY(0.7), k === 2 ? '#FF6B6B' : '#FFD43B', 16, 6);
        await Promise.all([e.moveDie(a, pa, 240, ease.outQuad), e.moveDie(b, pb, 240, ease.outQuad)]);
      }
      // 승부
      const lp = lose.mesh.position.clone();
      const away = (lose === a ? dir.clone().negate() : dir.clone());
      const toW = (lose === a ? pb : pa);
      await e.moveDie(win, mid.clone().addScaledVector(away, -0.52).setY(0.5), 160, ease.inQuad);
      e.sound.play('bonk');
      e.shake(0.5, 400);
      const q0 = lose.mesh.quaternion.clone();
      await e.tween(800, (t) => {
        lose.mesh.position.set(lp.x + away.x * t * 12, 0.5 + Math.sin(t * Math.PI) * 4, lp.z + away.z * t * 12);
        lose.mesh.quaternion.copy(new THREE.Quaternion().setFromEuler(new THREE.Euler(t * 15, t * 9, t * 6)).multiply(q0));
      }, ease.outQuad);
      e.removeDie(lose, false);
      void toW;
      win.mult = 2;
      e.setTag(win, '👑 ×2', { bg: '#FFF6DE', color: '#8A6100' });
      e.sound.play('ding');
    },
    narrate: (e) => `주사위 배틀 결과 발표! ${josa(M<number>(e, 'fw'), '이/가')} 이겼습니다! 승자는 두 배, 패자는 장외로 퇴장! 살벌합니다!`,
  },

  snail: {
    id: 'snail',
    after: async (e) => {
      const d = e.pickDie();
      if (!d) return;
      const p = d.mesh.position.clone();
      const dir = p.x < 0 ? 1 : -1;
      const snail = e.addTemp(makeSnail());
      const startX = dir > 0 ? e.arena.minX - 0.5 : e.arena.maxX + 0.5;
      snail.position.set(startX, 0, p.z);
      faceTo(snail, V(dir, 0, 0));
      const target = V(p.x - dir * (d.size / 2 + 0.85), 0, p.z);
      const dist = Math.abs(target.x - startX);
      const ms = THREE.MathUtils.clamp(dist / 1.4, 2.8, 5.5) * 1000;
      e.mem.sec = Math.round(ms / 1000);
      e.hint('🐌 달팽이가 오고 있어요…');
      const from = snail.position.clone();
      const base = snail.scale.x;
      await e.tween(ms, (t) => {
        snail.position.lerpVectors(from, target, t);
        snail.scale.set(base * (1 + Math.sin(t * 40) * 0.06), base, base);
      }, ease.linear);
      e.hint(null);
      await e.moveDie(d, p.clone().add(V(dir * 0.35, 0, 0)), 500, ease.outQuad);
      e.bonus += 1;
      label(e, '+1', d.mesh.position, { bg: '#E5F8EF', color: '#03B26C', size: 1.2, ms: 1600 });
      e.fx.sparkle(d.mesh.position.clone().setY(1), '#03B26C', 16, 4);
      e.sound.play('ding');
    },
    narrate: (e) => `드디어 달팽이 도착! 무려 ${M<number>(e, 'sec')}초 걸렸습니다! 기다린 보람 있네요, 보너스 플러스 1!`,
  },

  slot: {
    id: 'slot',
    after: async (e) => {
      const dice = e.liveDice();
      dice.forEach((d) => e.freeze(d));
      const y0 = dice.map((d) => d.mesh.position.y);
      await e.tween(300, (t) => dice.forEach((d, i) => { d.mesh.position.y = y0[i] + t * 0.9; }), ease.outBack);
      e.hint('🎰 화면을 터치해서 멈추세요!');
      e.sound.play('magic');
      const axes = dice.map(() => new THREE.Vector3(1, 0, rnd(-0.3, 0.3)).normalize());
      let last = 0;
      const off = e.onUpdate((dt, now) => {
        dice.forEach((d, i) => d.mesh.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axes[i], dt * 18)));
        if (now - last > 90) { last = now; e.sound.play('tick'); }
      });
      await new Promise<void>((res) => {
        let done = false;
        const finish = () => { if (!done) { done = true; res(); } };
        e.onTap(finish);
        e.wait(7000).then(finish);
      });
      e.onTap(null);
      off();
      e.hint(null);
      await Promise.all(dice.map((d) => e.setFace(d, 1 + Math.floor(Math.random() * 6), 320, 0.2)));
      e.sound.play('ding');
      dice.forEach((d) => e.fx.sparkle(d.mesh.position.clone().setY(1), '#FFC342', 14, 5));
    },
    narrate: (_e, r) => `잭팟 머신 스톱! 결과는 ${josa(r.sum, '이에요/예요')}! 운도 실력이라고요, 여러분!`,
  },

  // ----------------------------------------------------------- 전설
  golden: {
    id: 'golden',
    setup: (e) => {
      e.dice.forEach((d) => e.setSkin(d, 'gold'));
      e.flash('rgba(255,212,59,.55)', 500);
      e.sound.play('magic');
      const pillar = e.addTemp(makePillar('#FFD43B'));
      const pm = pillar.material as THREE.MeshBasicMaterial;
      e.tween(2200, (t) => { pm.opacity = t < 0.2 ? t / 0.2 * 0.3 : 0.3 * (1 - (t - 0.2) / 0.8); }, ease.linear).then(() => e.removeTemp(pillar));
    },
    after: async (e) => {
      const dice = e.liveDice();
      await Promise.all(dice.map((d) => e.setFace(d, 6, 750, 1.4)));
      e.sound.play('fanfare');
      e.shake(0.3, 400);
      dice.forEach((d) => e.fx.sparkle(d.mesh.position.clone().setY(1.2), '#FFD43B', 40, 8));
      e.fx.confetti(e.arena, 160, ['#FFD43B', '#FFC342', '#FFE066', '#FFFFFF', '#E0A800']);
    },
    narrate: () => '전설의 황금 주사위 강림! 6, 6! 오늘의 주인공 탄생입니다! 다들 박수!',
  },

  rain: {
    id: 'rain',
    during: async (e) => {
      await e.wait(250);
      e.sound.play('whoosh');
      e.hint('🌧️ 주사위 비가 내려요!');
      for (let i = 0; i < 18; i++) {
        const d = e.spawnDie({
          size: 0.75,
          pos: V(rnd(e.arena.minX + 1, e.arena.maxX - 1), rnd(8, 15), rnd(e.arena.minZ + 1, e.arena.maxZ - 1)),
        });
        d.mesh.quaternion.copy(e.randomQuat());
        e.release(d, V(rnd(-1, 1), -rnd(2, 6), rnd(-1, 1)), randAng(15));
        if (i % 3 === 0) await e.wait(60);
      }
      await e.wait(300);
      e.hint(null);
    },
    after: async (e) => {
      const live = e.liveDice();
      const chosen = live.slice().sort(() => Math.random() - 0.5).slice(0, 2);
      await e.wait(400);
      for (const d of live) {
        if (chosen.includes(d)) continue;
        e.removeDie(d, true);
        e.sound.play('pop');
        await e.wait(45);
      }
      chosen.forEach((d) => { e.fx.ring(d.mesh.position, '#3182F6', 2.5); e.fx.sparkle(d.mesh.position.clone().setY(1), '#3182F6', 20, 5); });
      e.sound.play('ding');
      e.mem.faces = chosen.map((d) => face(e, d));
    },
    narrate: (e) => {
      const [a, b] = M<number[]>(e, 'faces') ?? [1, 1];
      return `주사위 비가 쏟아집니다! 수많은 경쟁을 뚫고 선택받은 건 ${josa(a, '과/와')} ${josa(b ?? a, '이에요/예요')}! 데뷔조 확정, 축하합니다!`;
    },
  },

  timestop: {
    id: 'timestop',
    after: async (e) => {
      await e.wait(250);
      e.gray(true);
      e.sound.play('freeze');
      const busy = new Set<Die>();
      e.onTap((d) => {
        if (!d || d.ghost || busy.has(d)) return;
        busy.add(d);
        e.sound.play('tick');
        e.setFace(d, (face(e, d) % 6) + 1, 160, 0.35).then(() => busy.delete(d));
      });
      for (let s = 5; s >= 1; s--) {
        e.hint(`⏸️ 시간이 멈췄어요! 주사위를 터치해 눈을 바꾸세요 · ${s}`);
        await e.wait(1000);
      }
      e.onTap(null);
      while (busy.size) await e.frame();
      e.hint(null);
      e.gray(false);
      e.sound.play('unfreeze');
    },
    narrate: () => '시간이 멈춘 사이 누군가 주사위를 슬쩍 돌렸습니다! 저는 아무것도 못 봤습니다, 진짜예요!',
  },

  festival: {
    id: 'festival',
    after: async (e) => {
      const dice = e.liveDice();
      e.sound.play('jingle');
      e.fx.confetti(e.arena, 170);
      dice.forEach((d) => e.freeze(d));
      for (let k = 0; k < 6; k++) {
        await Promise.all(dice.map((d, i) => {
          const q0 = d.mesh.quaternion.clone();
          const y0 = d.size / 2;
          const dirn = (i + k) % 2 ? 1 : -1;
          return e.tween(300, (t) => {
            d.mesh.position.y = y0 + Math.sin(Math.PI * t) * (0.8 + (i % 2) * 0.4);
            d.mesh.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(UP, dirn * Math.PI * 2 * t).multiply(q0));
          }, ease.inOutQuad);
        }));
      }
      e.fx.confetti(e.arena, 80);
    },
    narrate: () => '아무 일도 없었지만! 그냥 축하합니다! 오늘 판 분위기 최고예요! 🎉',
  },
};
