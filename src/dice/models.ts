import * as THREE from 'three';

// 이벤트용 캐릭터/소품. 모두 기본 도형으로 만든 로우폴리 모델이며 +x 방향을 바라본다.
const std = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra });

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, pos?: [number, number, number], scale?: [number, number, number]) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(...pos);
  if (scale) m.scale.set(...scale);
  m.castShadow = true;
  return m;
}

export function makeDuck() {
  const g = new THREE.Group();
  const yellow = std('#FFD43B'), orange = std('#FF922B'), black = std('#191F28', { roughness: 0.2 });
  const body = mesh(new THREE.SphereGeometry(0.5, 20, 16), yellow, [0, 0.55, 0], [1.25, 0.85, 0.95]);
  const head = mesh(new THREE.SphereGeometry(0.32, 20, 16), yellow, [0.48, 1.05, 0]);
  const beak = mesh(new THREE.ConeGeometry(0.11, 0.3, 12), orange, [0.84, 1.0, 0]);
  beak.rotation.z = -Math.PI / 2;
  const eyeL = mesh(new THREE.SphereGeometry(0.05, 8, 8), black, [0.68, 1.14, 0.17]);
  const eyeR = mesh(new THREE.SphereGeometry(0.05, 8, 8), black, [0.68, 1.14, -0.17]);
  const tail = mesh(new THREE.ConeGeometry(0.14, 0.3, 10), yellow, [-0.62, 0.72, 0]);
  tail.rotation.z = Math.PI / 2.6;
  const legL = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3), orange, [0.05, 0.15, 0.18]);
  const legR = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3), orange, [0.05, 0.15, -0.18]);
  const footL = mesh(new THREE.BoxGeometry(0.22, 0.04, 0.14), orange, [0.12, 0.02, 0.18]);
  const footR = mesh(new THREE.BoxGeometry(0.22, 0.04, 0.14), orange, [0.12, 0.02, -0.18]);
  const wing = mesh(new THREE.SphereGeometry(0.25, 12, 10), std('#FCC419'), [-0.05, 0.62, 0.42], [1.2, 0.6, 0.3]);
  const wing2 = wing.clone(); wing2.position.z = -0.42;
  g.add(body, head, beak, eyeL, eyeR, tail, legL, legR, footL, footR, wing, wing2);
  g.userData.legs = [legL, legR, footL, footR];
  return g;
}

export function makeCat() {
  const g = new THREE.Group();
  const fur = std('#F4A259'), dark = std('#C46A2B'), white = std('#FFF4E6'), black = std('#191F28', { roughness: 0.2 }), pink = std('#FF8FAB');
  const body = mesh(new THREE.SphereGeometry(0.5, 20, 16), fur, [0, 0.6, 0], [1.5, 0.85, 0.85]);
  const stripe1 = mesh(new THREE.TorusGeometry(0.42, 0.04, 6, 20), dark, [-0.2, 0.6, 0]); stripe1.rotation.y = Math.PI / 2;
  const stripe2 = stripe1.clone(); stripe2.position.x = 0.15;
  const head = mesh(new THREE.SphereGeometry(0.38, 20, 16), fur, [0.82, 1.0, 0]);
  const muzzle = mesh(new THREE.SphereGeometry(0.16, 12, 10), white, [1.1, 0.93, 0], [0.8, 0.7, 1.2]);
  const nose = mesh(new THREE.SphereGeometry(0.04, 8, 8), pink, [1.22, 0.98, 0]);
  const earL = mesh(new THREE.ConeGeometry(0.13, 0.28, 4), fur, [0.78, 1.38, 0.2]);
  const earR = mesh(new THREE.ConeGeometry(0.13, 0.28, 4), fur, [0.78, 1.38, -0.2]);
  earL.rotation.x = -0.3; earR.rotation.x = 0.3;
  const eyeL = mesh(new THREE.SphereGeometry(0.055, 8, 8), black, [1.1, 1.08, 0.15]);
  const eyeR = mesh(new THREE.SphereGeometry(0.055, 8, 8), black, [1.1, 1.08, -0.15]);
  const tail = mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.9), fur, [-0.85, 1.0, 0]);
  tail.rotation.z = 0.6;
  const legs: THREE.Mesh[] = [];
  for (const [x, z] of [[0.45, 0.22], [0.45, -0.22], [-0.45, 0.22], [-0.45, -0.22]]) {
    const l = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.4), fur, [x, 0.2, z]);
    legs.push(l); g.add(l);
  }
  // 휘두를 앞발 (피벗 그룹)
  const pawPivot = new THREE.Group();
  pawPivot.position.set(0.55, 0.55, 0.3);
  const paw = mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.55), fur, [0.25, 0, 0]);
  paw.rotation.z = Math.PI / 2;
  const pawTip = mesh(new THREE.SphereGeometry(0.11, 10, 8), white, [0.55, 0, 0]);
  pawPivot.add(paw, pawTip);
  g.add(body, stripe1, stripe2, head, muzzle, nose, earL, earR, eyeL, eyeR, tail, pawPivot);
  g.userData.paw = pawPivot;
  g.userData.tail = tail;
  g.userData.legs = legs;
  return g;
}

export function makeHammer() {
  const g = new THREE.Group(); // 피벗 = 손잡이 끝
  const handle = mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.2, 12), std('#A0663A'), [0, 1.6, 0]);
  const head = mesh(new THREE.BoxGeometry(1.4, 0.8, 0.8), std('#4E5968', { metalness: 0.6, roughness: 0.3 }), [0, 3.3, 0]);
  const band = mesh(new THREE.BoxGeometry(0.2, 0.85, 0.85), std('#F04452'), [0, 3.3, 0]);
  g.add(handle, head, band);
  return g;
}

export function makeUfo() {
  const g = new THREE.Group();
  const disc = mesh(new THREE.SphereGeometry(1.3, 32, 16), std('#C9D1DA', { metalness: 0.8, roughness: 0.25 }), [0, 0, 0], [1, 0.28, 1]);
  const dome = mesh(new THREE.SphereGeometry(0.6, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#8FD3FF', transparent: true, opacity: 0.7, roughness: 0.1, metalness: 0.2 }), [0, 0.2, 0]);
  const alien = mesh(new THREE.SphereGeometry(0.25, 12, 10), std('#69DB7C'), [0, 0.4, 0]);
  g.add(disc, dome, alien);
  const lights: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), new THREE.MeshBasicMaterial({ color: i % 2 ? '#FFD43B' : '#FF6B6B' }));
    l.position.set(Math.cos(a) * 1.15, -0.05, Math.sin(a) * 1.15);
    lights.push(l); g.add(l);
  }
  const beamMat = new THREE.MeshBasicMaterial({ color: '#B2F2BB', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.1, 1, 24, 1, true), beamMat);
  beam.position.y = -0.5;
  g.add(beam);
  g.userData.beam = beam;
  g.userData.lights = lights;
  return g;
}

export function makeSnail() {
  const g = new THREE.Group();
  const bodyMat = std('#E9D8A6');
  const body = mesh(new THREE.CapsuleGeometry(0.16, 0.9, 6, 12), bodyMat, [0.05, 0.16, 0]);
  body.rotation.z = Math.PI / 2;
  const shell = mesh(new THREE.TorusGeometry(0.3, 0.17, 12, 24), std('#B5651D'), [-0.1, 0.55, 0]);
  const shellCore = mesh(new THREE.SphereGeometry(0.2, 12, 10), std('#8B4513'), [-0.1, 0.55, 0]);
  const stalk1 = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.35), bodyMat, [0.55, 0.38, 0.08]);
  const stalk2 = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.35), bodyMat, [0.55, 0.38, -0.08]);
  stalk1.rotation.z = -0.4; stalk2.rotation.z = -0.4;
  const e1 = mesh(new THREE.SphereGeometry(0.05, 8, 8), std('#191F28'), [0.62, 0.55, 0.08]);
  const e2 = mesh(new THREE.SphereGeometry(0.05, 8, 8), std('#191F28'), [0.62, 0.55, -0.08]);
  g.add(body, shell, shellCore, stalk1, stalk2, e1, e2);
  g.scale.setScalar(1.2);
  return g;
}

export function makeMirror() {
  const g = new THREE.Group();
  const frame = mesh(new THREE.BoxGeometry(0.2, 2.6, 2.2), std('#D69E00', { metalness: 0.7, roughness: 0.3 }));
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.3, 1.9),
    new THREE.MeshStandardMaterial({ color: '#E8F3FF', metalness: 1, roughness: 0.05, emissive: '#9fc7ff', emissiveIntensity: 0.25 }));
  g.add(frame, glass);
  return g;
}

export function makeBowlingBall() {
  const g = new THREE.Group();
  const ball = mesh(new THREE.SphereGeometry(0.7, 28, 20), std('#1B64DA', { roughness: 0.15, metalness: 0.2 }));
  for (const [y, z] of [[0.25, 0.12], [0.25, -0.12], [0.05, 0]]) {
    const h = new THREE.Mesh(new THREE.CircleGeometry(0.08, 12), new THREE.MeshBasicMaterial({ color: '#0B1E3F' }));
    h.position.set(0.69, y + 0.2, z);
    h.rotation.y = Math.PI / 2;
    ball.add(h);
  }
  g.add(ball);
  return g;
}

export function makeBlackHole() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.7, 32, 24), new THREE.MeshBasicMaterial({ color: '#000000' }));
  const disk = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.9, 64),
    new THREE.MeshBasicMaterial({ color: '#B197FC', transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  disk.rotation.x = -Math.PI / 2.3;
  const disk2 = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.2, 64),
    new THREE.MeshBasicMaterial({ color: '#FFA94D', transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  disk2.rotation.x = -Math.PI / 2.3;
  g.add(core, disk, disk2);
  g.userData.disks = [disk, disk2];
  return g;
}

export function makeTornado() {
  const g = new THREE.Group();
  const rings: THREE.Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const r = 0.4 + i * 0.28;
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.06 + i * 0.01, 6, 28),
      new THREE.MeshBasicMaterial({ color: '#ADB5BD', transparent: true, opacity: 0.55 - i * 0.03, depthWrite: false }));
    m.rotation.x = Math.PI / 2;
    m.position.y = 0.3 + i * 0.55;
    rings.push(m); g.add(m);
  }
  g.userData.rings = rings;
  return g;
}

export function makePillar(color = '#FFD43B') {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 20, 32, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.position.y = 10;
  return m;
}

export function makeBolt(from: THREE.Vector3, to: THREE.Vector3) {
  const pts: THREE.Vector3[] = [];
  const n = 10;
  for (let i = 0; i <= n; i++) {
    const p = from.clone().lerp(to, i / n);
    if (i > 0 && i < n) p.add(new THREE.Vector3((Math.random() - 0.5) * 0.9, 0, (Math.random() - 0.5) * 0.9));
    pts.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.07, 6), new THREE.MeshBasicMaterial({ color: '#FFFFFF' })));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.22, 6),
    new THREE.MeshBasicMaterial({ color: '#FFE066', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })));
  return g;
}

export function disposeObject(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = (m as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) { /* 공유 재질(주사위)은 해제하지 않음 */ }
    else if (mat && !(mat as THREE.Material).userData?.shared) {
      const sm = mat as THREE.SpriteMaterial;
      if (sm.map && c instanceof THREE.Sprite) sm.map.dispose();
      mat.dispose();
    }
  });
}
