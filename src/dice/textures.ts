import * as THREE from 'three';

// BoxGeometry 재질 순서: +x, -x, +y, -y, +z, -z  →  눈: 1, 6, 2, 5, 3, 4 (마주보는 면 합 7)
export const FACE_ORDER = [1, 6, 2, 5, 3, 4];
export const FACE_AXIS: Record<number, THREE.Vector3> = {
  1: new THREE.Vector3(1, 0, 0), 6: new THREE.Vector3(-1, 0, 0),
  2: new THREE.Vector3(0, 1, 0), 5: new THREE.Vector3(0, -1, 0),
  3: new THREE.Vector3(0, 0, 1), 4: new THREE.Vector3(0, 0, -1),
};

const PIPS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
  6: [[0.27, 0.25], [0.73, 0.25], [0.27, 0.5], [0.73, 0.5], [0.27, 0.75], [0.73, 0.75]],
};

export type Skin = 'white' | 'gold' | 'ghost';

function faceCanvas(v: number, skin: Skin): HTMLCanvasElement {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  if (skin === 'gold') {
    const grd = g.createLinearGradient(0, 0, S, S);
    grd.addColorStop(0, '#FFE58A'); grd.addColorStop(0.5, '#FFC53D'); grd.addColorStop(1, '#D99A00');
    g.fillStyle = grd;
  } else {
    g.fillStyle = skin === 'ghost' ? '#EEF4FF' : '#FFFFFF';
  }
  g.fillRect(0, 0, S, S);
  const r = v === 1 ? S * 0.12 : S * 0.085;
  for (const [x, y] of PIPS[v]) {
    g.beginPath();
    g.arc(x * S, y * S, r, 0, Math.PI * 2);
    g.fillStyle = skin === 'gold' ? '#5C3D00' : v === 1 ? '#F04452' : skin === 'ghost' ? '#6B7BA6' : '#191F28';
    g.fill();
    // 오목한 느낌의 하이라이트
    g.beginPath();
    g.arc(x * S - r * 0.25, y * S - r * 0.25, r * 0.35, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fill();
  }
  return c;
}

const cache = new Map<string, THREE.Material[]>();
export function diceMaterials(skin: Skin): THREE.Material[] {
  const hit = cache.get(skin);
  if (hit) return hit;
  const mats = FACE_ORDER.map((v) => {
    const tex = new THREE.CanvasTexture(faceCanvas(v, skin));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    if (skin === 'gold') return new THREE.MeshStandardMaterial({ map: tex, metalness: 0.55, roughness: 0.28, emissive: new THREE.Color('#5a3c00'), emissiveIntensity: 0.25 });
    if (skin === 'ghost') return new THREE.MeshStandardMaterial({ map: tex, transparent: true, opacity: 0.5, roughness: 0.5, depthWrite: false, emissive: new THREE.Color('#9db4ff'), emissiveIntensity: 0.35 });
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38, metalness: 0 });
  });
  cache.set(skin, mats);
  return mats;
}

/** 말풍선/라벨용 텍스트 스프라이트 */
export function textSprite(text: string, opts: { color?: string; bg?: string; size?: number } = {}): THREE.Sprite {
  const { color = '#191F28', bg = '#FFFFFF', size = 1 } = opts;
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const font = '800 96px "Pretendard Variable", Pretendard, system-ui, sans-serif';
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 90;
  c.width = w; c.height = 150;
  g.font = font;
  if (bg !== 'transparent') {
    g.fillStyle = bg;
    const r = 70;
    g.beginPath();
    g.roundRect(4, 4, w - 8, 142, r);
    g.fill();
  }
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, 80);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  const s = new THREE.Sprite(m);
  const h = 0.9 * size;
  s.scale.set((w / 150) * h, h, 1);
  s.renderOrder = 999;
  return s;
}
