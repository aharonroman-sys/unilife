import * as THREE from 'three';
import type {
  AvatarBodyBase,
  AvatarConfig,
  AvatarGestureId,
  AvatarHeadType,
} from '../../types/unilife';

export interface ConfettiPieceState {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
}

export interface FingerCluster {
  index: THREE.Group;
  middle: THREE.Group;
  ring: THREE.Group;
  pinky: THREE.Group;
  thumb: THREE.Group;
}

export interface AvatarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  torsoGroup: THREE.Group;
  chestBreathingGroup: THREE.Group;
  headGroup: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  rightFingers: FingerCluster;
  leftFingers: FingerCluster;
  eyelidL: THREE.Mesh;
  eyelidR: THREE.Mesh;
  eyeOpenLidRot: number;
  pupilL: THREE.Group;
  pupilR: THREE.Group;
  browL: THREE.Mesh;
  browR: THREE.Mesh;
  mouthGroup: THREE.Group;
  ponytailGroup: THREE.Group | null;
  propGlass: THREE.Group;
  propPhone: THREE.Group;
  propFlash: THREE.Mesh;
  propHeadphones: THREE.Group;
  confettiGroup: THREE.Group;
  confettiPieces: ConfettiPieceState[];
  pedestalRingMat: THREE.MeshStandardMaterial;
  pedestalInnerRingMat: THREE.MeshStandardMaterial;
  floorGridMat: THREE.MeshStandardMaterial;
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
}

export interface AvatarPointerTarget {
  x: number; // -1..1
  y: number; // -1..1
  active: boolean;
}

// Anatomical head base radii (stylized-realistic young adult ~1:5.4–5.6 ratio)
const HEAD_RX = 0.142;
const HEAD_RY = 0.184;
const HEAD_RZ = 0.162;

function adjustColorHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return '#334155';
  const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((num & 255) * factor)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function blendHex(hexA: string, hexB: string, ratio: number): string {
  const parse = (h: string) => {
    const n = parseInt(h.replace('#', ''), 16);
    if (Number.isNaN(n)) return [128, 128, 128];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const a = parse(hexA);
  const b = parse(hexB);
  const r = Math.round(a[0] + (b[0] - a[0]) * ratio);
  const g = Math.round(a[1] + (b[1] - a[1]) * ratio);
  const bl = Math.round(a[2] + (b[2] - a[2]) * ratio);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

function createSkinTexture(
  skinHex: string,
  trackTexture: (t: THREE.Texture) => void
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = skinHex;
    ctx.fillRect(0, 0, size, size);

    // Subtle warm vertical subsurface tinting
    const vGrad = ctx.createLinearGradient(0, 0, 0, size);
    vGrad.addColorStop(0, 'rgba(255, 224, 200, 0.08)');
    vGrad.addColorStop(0.5, 'rgba(218, 120, 100, 0.06)');
    vGrad.addColorStop(1, 'rgba(120, 62, 48, 0.1)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, size, size);

    // Fine organic skin grain so surface never reads as flat vinyl
    for (let i = 0; i < 650; i++) {
      const px = (i * 73) % size;
      const py = (i * 137) % size;
      const bright = i % 2 === 0;
      ctx.fillStyle = bright ? 'rgba(255,244,234,0.03)' : 'rgba(90,45,35,0.03)';
      ctx.fillRect(px, py, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  trackTexture(tex);
  return tex;
}

function createHairTexture(
  topHex: string,
  tipHex: string,
  trackTexture: (t: THREE.Texture) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, adjustColorHex(topHex, 0.8));
    grad.addColorStop(0.32, topHex);
    grad.addColorStop(0.75, blendHex(topHex, tipHex, 0.5));
    grad.addColorStop(1, tipHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    // Fine hair strand streaks for natural sheen variation
    for (let x = 0; x < 128; x += 2) {
      const phase = (x * 19) % 11;
      if (phase < 4) {
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(x, 0, 1, 128);
      } else if (phase > 7) {
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(x, 0, 1, 128);
      }
    }
    // Horizontal soft sheen band reminiscent of hair anisotropy
    const sheen = ctx.createLinearGradient(0, 32, 0, 62);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 32, 128, 30);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  trackTexture(tex);
  return tex;
}

function createFabricTexture(
  baseHex: string,
  weave: 'knit' | 'denim' | 'smooth',
  trackTexture: (t: THREE.Texture) => void
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    const step = weave === 'denim' ? 3 : 4;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const diag = (x + y) % (step * 2) === 0;
        if (weave === 'denim') {
          ctx.fillStyle = diag ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.07)';
          ctx.fillRect(x, y, step - 1, 2);
        } else if (weave === 'knit') {
          ctx.fillStyle = diag ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
          ctx.fillRect(x, y, 2, step - 1);
        } else {
          ctx.fillStyle = diag ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.025)';
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }
    const shade = ctx.createLinearGradient(0, 0, 0, size);
    shade.addColorStop(0, 'rgba(255,255,255,0.05)');
    shade.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  trackTexture(tex);
  return tex;
}

function createIrisTexture(
  irisHex: string,
  trackTexture: (t: THREE.Texture) => void
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    ctx.fillStyle = adjustColorHex(irisHex, 0.35);
    ctx.fillRect(0, 0, size, size);

    // Base iris gradient with dark limbal ring
    const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 60);
    grad.addColorStop(0, '#070709');
    grad.addColorStop(0.28, '#070709');
    grad.addColorStop(0.32, adjustColorHex(irisHex, 1.35));
    grad.addColorStop(0.46, blendHex(irisHex, '#FBBF24', 0.16));
    grad.addColorStop(0.76, irisHex);
    grad.addColorStop(0.92, adjustColorHex(irisHex, 0.38));
    grad.addColorStop(1, '#09090D');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Radial stromal iris fibers
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 64; i++) {
      const ang = (i / 64) * Math.PI * 2;
      ctx.rotate((Math.PI * 2) / 64);
      ctx.strokeStyle =
        i % 3 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.18)';
      ctx.lineWidth = i % 5 === 0 ? 1.6 : 1;
      ctx.beginPath();
      ctx.moveTo(19, 0);
      ctx.lineTo(50 + Math.sin(ang * 5) * 4, 0);
      ctx.stroke();
    }
    ctx.restore();

    // Soft upper-eyelid ambient shadow for depth
    const lidShade = ctx.createLinearGradient(0, 0, 0, size * 0.52);
    lidShade.addColorStop(0, 'rgba(0,0,0,0.42)');
    lidShade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lidShade;
    ctx.fillRect(0, 0, size, size * 0.52);

    // Crisp pupil core
    ctx.fillStyle = '#070709';
    ctx.beginPath();
    ctx.arc(cx, cy, 18.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  trackTexture(tex);
  return tex;
}

function createContactShadowTexture(
  trackTexture: (t: THREE.Texture) => void
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(10, 12, 22, 0.52)');
    grad.addColorStop(0.55, 'rgba(10, 12, 22, 0.22)');
    grad.addColorStop(1, 'rgba(10, 12, 22, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  trackTexture(tex);
  return tex;
}

export function createDiscoFloorTexture(
  primaryRingHex: string,
  secondaryRingHex: string,
  trackTexture?: (t: THREE.Texture) => void,
  isDark = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bgGrad = ctx.createRadialGradient(256, 256, 18, 256, 256, 256);
    if (isDark) {
      bgGrad.addColorStop(0, '#272448');
      bgGrad.addColorStop(0.42, '#17172E');
      bgGrad.addColorStop(0.78, '#101223');
      bgGrad.addColorStop(1, '#0B0D18');
    } else {
      bgGrad.addColorStop(0, '#FFFFFF');
      bgGrad.addColorStop(0.42, '#EEF2F7');
      bgGrad.addColorStop(0.78, '#E2E8F0');
      bgGrad.addColorStop(1, '#CBD5E1');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = primaryRingHex;
    ctx.globalAlpha = isDark ? 0.35 : 0.28;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(256, 256, 134, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = secondaryRingHex;
    ctx.globalAlpha = isDark ? 0.24 : 0.2;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(256, 256, 178, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  trackTexture?.(tex);
  return tex;
}

function createVarsityChestTexture(
  jacketColor: string,
  trackTexture: (t: THREE.Texture) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = jacketColor;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle wool fabric grain
    for (let y = 0; y < 256; y += 4) {
      for (let x = 0; x < 256; x += 4) {
        ctx.fillStyle = (x + y) % 8 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
        ctx.fillRect(x, y, 2, 2);
      }
    }

    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(255,255,255,0.06)');
    grad.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Open front revealing crisp inner cotton tee
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(104, 0, 48, 256);

    ctx.fillStyle = '#475569';
    ctx.globalAlpha = 0.2;
    ctx.fillRect(112, 68, 32, 8);
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(114, 84, 28, 6);
    ctx.globalAlpha = 1;

    // Trim plackets & metallic snaps
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(98, 0, 6, 256);
    ctx.fillRect(152, 0, 6, 256);
    ctx.fillStyle = '#94A3B8';
    for (let sy = 42; sy < 230; sy += 42) {
      ctx.beginPath();
      ctx.arc(101, sy, 2.2, 0, Math.PI * 2);
      ctx.arc(155, sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Varsity chest emblem
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.roundRect(166, 62, 34, 38, 8);
    ctx.fill();
    ctx.fillStyle = jacketColor === '#F8FAFC' ? '#1E293B' : jacketColor;
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('U', 183, 91);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  trackTexture(tex);
  return tex;
}

/**
 * Sculpts an anatomically balanced young-adult head with soft facial planes:
 * rounded cranium, subtle brow ridge, gentle eye sockets, zygomatic cheeks,
 * natural jaw taper, rounded chin, and mild lip muzzle convexity.
 */
function createSculptedHeadGeometry(
  headType: AvatarHeadType,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): THREE.BufferGeometry {
  const geo = trackGeo(new THREE.SphereGeometry(1, 36, 28));
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let nx = pos.getX(i);
    let ny = pos.getY(i);
    let nz = pos.getZ(i);

    let x = nx * HEAD_RX;
    let y = ny * HEAD_RY;
    let z = nz * HEAD_RZ;

    // Slight posterior cranium fullness
    if (nz < 0 && ny > -0.1) {
      z -= Math.sin(Math.max(0, ny + 0.1) * Math.PI * 0.55) * 0.016 * (-nz);
    }

    // Sculpt jaw & chin taper
    if (ny < 0) {
      const jawT = Math.abs(ny);
      let taperX = 1 - Math.pow(jawT, 1.35) * 0.34;
      let taperZ = 1 - Math.pow(jawT, 1.45) * 0.16;
      if (headType === 'round') {
        taperX = 1 - Math.pow(jawT, 1.55) * 0.24;
        taperZ = 1 - jawT * 0.1;
      } else if (headType === 'square') {
        taperX = 1 - Math.pow(jawT, 2.0) * 0.22;
        if (jawT > 0.4 && jawT < 0.78 && nz > -0.15) {
          x *= 1.045;
        }
      } else if (headType === 'chubby') {
        taperX = 1.03 - Math.pow(jawT, 1.5) * 0.22;
        taperZ = 1.02 - jawT * 0.08;
      }
      x *= taperX;
      z *= taperZ;

      // Subtle rounded chin forward projection
      if (nz > 0.25 && ny < -0.58) {
        const chin = Math.exp(-Math.pow((ny + 0.86) / 0.18, 2) - Math.pow(nx / 0.28, 2));
        z += chin * 0.016;
      }
    } else {
      // Gentle upper forehead / temple fullness
      const crown = Math.sin(ny * Math.PI * 0.5) * 0.025;
      x *= 1 + crown;
      z *= 1 + crown * 0.5;
    }

    // Subtle brow ridge & recessed eye sockets
    if (nz > 0.35) {
      const eyeMask =
        Math.exp(-Math.pow((Math.abs(nx) - 0.34) / 0.21, 2)) *
        Math.exp(-Math.pow((ny - 0.08) / 0.16, 2));
      z -= eyeMask * 0.014 * nz;

      const browMask =
        Math.exp(-Math.pow((ny - 0.29) / 0.09, 2)) *
        Math.exp(-Math.pow(nx / 0.65, 2));
      z += browMask * 0.011 * nz;

      // Soft cheekbones
      const cheekMask =
        Math.exp(-Math.pow((Math.abs(nx) - 0.52) / 0.24, 2)) *
        Math.exp(-Math.pow((ny + 0.16) / 0.18, 2));
      x += Math.sign(nx) * cheekMask * 0.008;
      z += cheekMask * 0.012 * nz;

      // Gentle lip / muzzle curve so mouth integrates smoothly
      const muzzleMask =
        Math.exp(-Math.pow(nx / 0.34, 2)) *
        Math.exp(-Math.pow((ny + 0.44) / 0.16, 2));
      z += muzzleMask * 0.012 * nz;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an oval-cross-section anatomical LatheGeometry along Y (0..height).
 */
function createOvalLathe(
  profile: Array<[number, number]>,
  scaleX: number,
  scaleZ: number,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  segments = 20,
  deform?: (v: THREE.Vector3) => void
): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  const geo = trackGeo(new THREE.LatheGeometry(pts, segments));
  const pos = geo.attributes.position;
  const tmp = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    tmp.set(pos.getX(i) * scaleX, pos.getY(i), pos.getZ(i) * scaleZ);
    deform?.(tmp);
    pos.setXYZ(i, tmp.x, tmp.y, tmp.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an organic tapered strand along a 3D CatmullRom spline for hair, brows, lips & lashes.
 */
function createTaperedStrand(
  points: [number, number, number][],
  baseRadius: number,
  tipRadius: number,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  tubularSegments = 14,
  radialSegments = 9,
  flattenZ = 1
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(p[0], p[1], p[2]))
  );
  const geo = trackGeo(
    new THREE.TubeGeometry(curve, tubularSegments, 1, radialSegments, false)
  );
  const pos = geo.attributes.position;
  const ringCount = tubularSegments + 1;
  const vertsPerRing = radialSegments + 1;

  for (let i = 0; i < ringCount; i++) {
    const t = i / tubularSegments;
    const center = curve.getPointAt(t);
    const swell = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.85);
    const radius =
      THREE.MathUtils.lerp(baseRadius, tipRadius, Math.pow(t, 1.15)) +
      swell * baseRadius * 0.16;

    for (let j = 0; j < vertsPerRing; j++) {
      const idx = i * vertsPerRing + j;
      const vx = pos.getX(idx) - center.x;
      const vy = pos.getY(idx) - center.y;
      const vz = pos.getZ(idx) - center.z;
      pos.setXYZ(
        idx,
        center.x + vx * radius,
        center.y + vy * radius,
        center.z + vz * radius * flattenZ
      );
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function createRoundedSoleGeometry(
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  thickness = 0.036
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Footprint in XY (rotated onto XZ later), centered around ankle with toe forward (+Y->+Z)
  shape.moveTo(-0.044, -0.068);
  shape.quadraticCurveTo(0, -0.082, 0.044, -0.068);
  shape.quadraticCurveTo(0.056, -0.02, 0.052, 0.052);
  shape.quadraticCurveTo(0.056, 0.125, 0.038, 0.165);
  shape.quadraticCurveTo(0, 0.188, -0.038, 0.165);
  shape.quadraticCurveTo(-0.056, 0.125, -0.052, 0.052);
  shape.quadraticCurveTo(-0.056, -0.02, -0.044, -0.068);

  const geo = trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.004,
      bevelSegments: 2,
      curveSegments: 10,
    })
  );
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function getTorsoProfile(genero: AvatarBodyBase): {
  profile: Array<[number, number]>;
  shoulderHalf: number;
  chestScaleZ: number;
  waistR: number;
  hipOffsetX: number;
  hipR: number;
} {
  if (genero === 'chica') {
    return {
      profile: [
        [0.125, -0.02],
        [0.118, 0.06],
        [0.108, 0.16],
        [0.132, 0.3],
        [0.146, 0.4],
        [0.138, 0.48],
        [0.064, 0.525],
      ],
      shoulderHalf: 0.196,
      chestScaleZ: 0.72,
      waistR: 0.116,
      hipOffsetX: 0.088,
      hipR: 0.132,
    };
  }
  if (genero === 'chico') {
    return {
      profile: [
        [0.132, -0.02],
        [0.128, 0.08],
        [0.132, 0.18],
        [0.162, 0.32],
        [0.178, 0.43],
        [0.164, 0.495],
        [0.072, 0.53],
      ],
      shoulderHalf: 0.236,
      chestScaleZ: 0.68,
      waistR: 0.132,
      hipOffsetX: 0.094,
      hipR: 0.134,
    };
  }
  return {
    profile: [
      [0.128, -0.02],
      [0.124, 0.07],
      [0.122, 0.18],
      [0.148, 0.31],
      [0.164, 0.42],
      [0.152, 0.488],
      [0.068, 0.528],
    ],
    shoulderHalf: 0.218,
    chestScaleZ: 0.7,
    waistR: 0.126,
    hipOffsetX: 0.091,
    hipR: 0.133,
  };
}

export function buildAvatarRig(
  config: AvatarConfig,
  options?: { includeStage?: boolean; isDark?: boolean }
): AvatarRig {
  const includeStage = options?.includeStage ?? true;
  const isDark = options?.isDark ?? true;

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = (t: THREE.Texture) => {
    textures.push(t);
  };

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Realistic PBR Materials (subtle sheen on skin, crisp matte weave on clothes, glossy cornea)
  const skinTex = createSkinTexture(config.pielColor, trackTex);
  const skinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: skinTex,
      roughness: 0.54,
      metalness: 0.0,
      clearcoat: 0.08,
      clearcoatRoughness: 0.72,
      sheen: 0.35,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color(blendHex(config.pielColor, '#F29C8A', 0.42)),
    })
  );
  const skinShadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: blendHex(adjustColorHex(config.pielColor, 0.85), '#B85D4E', 0.2),
      roughness: 0.58,
      metalness: 0.0,
    })
  );
  const blushMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: blendHex(config.pielColor, '#E07070', 0.48),
      roughness: 0.76,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    })
  );
  const lipMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: blendHex(config.pielColor, '#B85458', 0.58),
      roughness: 0.34,
      metalness: 0.0,
      clearcoat: 0.22,
      clearcoatRoughness: 0.35,
    })
  );

  const hairTex = createHairTexture(
    config.peloColor,
    config.peloDegradadoColor || config.peloColor,
    trackTex
  );
  const hairMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: hairTex,
      roughness: 0.46,
      metalness: 0.04,
      clearcoat: 0.16,
      clearcoatRoughness: 0.52,
      sheen: 0.28,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color(blendHex(config.peloColor, '#FFFFFF', 0.35)),
    })
  );
  const browMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: adjustColorHex(config.peloColor, 0.72),
      roughness: 0.62,
      metalness: 0.02,
    })
  );

  const isVarsity = config.ropaId === 'varsity_uca';
  const clothMat = trackMat(
    isVarsity
      ? new THREE.MeshStandardMaterial({
          map: createVarsityChestTexture(config.ropaColor, trackTex),
          roughness: 0.84,
          metalness: 0.01,
        })
      : new THREE.MeshStandardMaterial({
          map: createFabricTexture(
            config.ropaColor,
            config.ropaId === 'sudadera_campus' ? 'knit' : 'smooth',
            trackTex
          ),
          roughness: config.ropaId === 'sudadera_campus' ? 0.88 : 0.82,
          metalness: 0.01,
        })
  );
  const sleeveColor = isVarsity
    ? '#EFEAE0'
    : config.ropaId === 'camisa_fiesta'
    ? adjustColorHex(config.ropaColor, 0.94)
    : config.ropaColor;
  const sleeveMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: createFabricTexture(
        sleeveColor,
        config.ropaId === 'sudadera_campus' ? 'knit' : 'smooth',
        trackTex
      ),
      roughness: isVarsity ? 0.58 : 0.84,
      metalness: 0.02,
    })
  );
  const accentClothMat = trackMat(
    new THREE.MeshStandardMaterial({
      color:
        config.ropaId === 'camisa_fiesta'
          ? '#F8FAFC'
          : isVarsity
          ? adjustColorHex(config.ropaColor, 0.85)
          : adjustColorHex(config.ropaColor, 0.78),
      roughness: 0.86,
      metalness: 0.01,
    })
  );
  const creamStripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#F4F3EF',
      roughness: 0.68,
      metalness: 0.02,
    })
  );

  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: createFabricTexture(
        config.pantalonColor,
        config.pantalonId === 'jeans' ? 'denim' : 'knit',
        trackTex
      ),
      roughness: config.pantalonId === 'jeans' ? 0.88 : 0.82,
      metalness: 0.02,
    })
  );
  const shoeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: config.zapatillasColor,
      roughness: 0.42,
      metalness: 0.04,
      clearcoat: 0.24,
      clearcoatRoughness: 0.36,
    })
  );
  const shoeAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: adjustColorHex(config.zapatillasColor, 0.78),
      roughness: 0.55,
      metalness: 0.04,
    })
  );
  const soleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.zapatillasId === 'neon_runner' ? '#22D3EE' : '#F4F4F5',
      emissive: config.zapatillasId === 'neon_runner' ? '#06B6D4' : '#000000',
      emissiveIntensity: config.zapatillasId === 'neon_runner' ? 0.65 : 0,
      roughness: 0.45,
      metalness: 0.05,
    })
  );

  // Refined theme-aware studio pedestal
  const primaryRingHex =
    config.fondoEscena === 'vip_gold'
      ? '#D97706'
      : config.fondoEscena === 'campus_sunset'
      ? '#2563EB'
      : '#9333EA';
  const secondaryRingHex =
    config.fondoEscena === 'vip_gold'
      ? '#DB2777'
      : config.fondoEscena === 'campus_sunset'
      ? '#0EA5E9'
      : '#38BDF8';

  const floorTex = createDiscoFloorTexture(
    primaryRingHex,
    secondaryRingHex,
    trackTex,
    isDark
  );
  const floorGridMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: isDark ? 0.45 : 0.75,
      metalness: isDark ? 0.22 : 0.04,
    })
  );
  const pedestalRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: primaryRingHex,
      emissive: primaryRingHex,
      emissiveIntensity: isDark ? 1.15 : 0.28,
      roughness: 0.28,
      metalness: 0.35,
    })
  );
  const pedestalInnerRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: secondaryRingHex,
      emissive: secondaryRingHex,
      emissiveIntensity: isDark ? 0.85 : 0.2,
      roughness: 0.28,
      metalness: 0.35,
    })
  );

  if (includeStage) {
    const floorDisc = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(2.6, 2.6, 0.04, 48)),
      floorGridMat
    );
    floorDisc.position.y = -0.02;
    floorDisc.receiveShadow = true;
    root.add(floorDisc);

    const pedestalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isDark ? '#1A1E30' : '#E2E8F0',
        roughness: isDark ? 0.34 : 0.55,
        metalness: isDark ? 0.42 : 0.08,
      })
    );
    const pedestal = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.66, 0.74, 0.095, 44)),
      pedestalMat
    );
    pedestal.position.y = 0.0475;
    pedestal.receiveShadow = true;
    root.add(pedestal);

    const pedestalTop = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.62, 0.64, 0.01, 44)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: isDark ? '#252B42' : '#F8FAFC',
          roughness: isDark ? 0.24 : 0.48,
          metalness: isDark ? 0.52 : 0.06,
        })
      )
    );
    pedestalTop.position.y = 0.095;
    pedestalTop.receiveShadow = true;
    root.add(pedestalTop);

    const pedestalRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.67, 0.014, 12, 52)),
      pedestalRingMat
    );
    pedestalRing.rotation.x = Math.PI / 2;
    pedestalRing.position.y = 0.095;
    root.add(pedestalRing);

    const pedestalInnerRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.55, 0.008, 10, 48)),
      pedestalInnerRingMat
    );
    pedestalInnerRing.rotation.x = Math.PI / 2;
    pedestalInnerRing.position.y = 0.101;
    root.add(pedestalInnerRing);

    // Grounded radial contact shadow beneath feet
    const contactShadow = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.76, 0.52)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: createContactShadowTexture(trackTex),
          transparent: true,
          opacity: isDark ? 0.65 : 0.45,
          depthWrite: false,
        })
      )
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.103, 0.03);
    root.add(contactShadow);
  }

  // Anatomical Proportions (pedestal top = y 0.10; head center ≈ y 1.88)
  const torsoDims = getTorsoProfile(config.genero);
  const thighGeo = createOvalLathe(
    [
      [0.056, -0.44],
      [0.062, -0.34],
      [0.072, -0.2],
      [0.082, -0.06],
      [0.084, 0.02],
    ],
    0.94,
    1.04,
    trackGeo,
    18
  );
  const calfGeo = createOvalLathe(
    [
      [0.044, -0.405],
      [0.047, -0.32],
      [0.064, -0.18],
      [0.067, -0.1],
      [0.055, -0.01],
      [0.053, 0.03],
    ],
    0.92,
    1.06,
    trackGeo,
    18,
    (v) => {
      // Natural gastrocnemius calf fullness behind knee
      if (v.y < -0.08 && v.y > -0.28 && v.z < 0) {
        const bulge = Math.sin(((v.y + 0.28) / 0.2) * Math.PI);
        v.z -= bulge * 0.014;
      }
    }
  );
  const soleGeo = createRoundedSoleGeometry(trackGeo, 0.032);

  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * torsoDims.hipOffsetX, 1.03, 0);
    bodyGroup.add(hip);

    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.castShadow = true;
    thigh.receiveShadow = true;
    hip.add(thigh);

    if (config.pantalonId === 'cargo') {
      const pocket = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.034, 0.13, 0.095)),
        pantsMat
      );
      pocket.position.set(side * 0.068, -0.21, 0.006);
      hip.add(pocket);
    } else if (config.pantalonId === 'chandal') {
      const stripe = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.012, 0.42, 0.02)),
        creamStripeMat
      );
      stripe.position.set(side * 0.072, -0.21, 0);
      hip.add(stripe);
    }

    const knee = new THREE.Group();
    knee.position.set(0, -0.44, 0);
    hip.add(knee);

    const shinMat = config.pantalonId === 'falda' ? skinMat : pantsMat;
    const shin = new THREE.Mesh(calfGeo, shinMat);
    shin.castShadow = true;
    shin.receiveShadow = true;
    knee.add(shin);

    // Subtle knee cap contour
    const kneeCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.052, 14, 12)),
      shinMat
    );
    kneeCap.scale.set(0.95, 1.0, 0.85);
    kneeCap.position.set(0, 0.0, 0.008);
    knee.add(kneeCap);

    if (config.pantalonId !== 'falda') {
      const cuff = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.052, 0.01, 8, 18)),
        pantsMat
      );
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.375;
      knee.add(cuff);
    }

    // Sculpted Modern Court/Runner Sneaker (sole sits flush at pedestal y = 0.10)
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.453, 0.005);
    knee.add(shoeGroup);

    const sole = new THREE.Mesh(soleGeo, soleMat);
    sole.castShadow = true;
    sole.receiveShadow = true;
    shoeGroup.add(sole);

    // Sculpted upper dome
    const upperHeight = config.zapatillasId === 'retro_high' ? 0.11 : 0.076;
    const upper = new THREE.Mesh(
      createOvalLathe(
        [
          [0.05, 0.0],
          [0.053, upperHeight * 0.35],
          [0.048, upperHeight * 0.78],
          [0.041, upperHeight],
        ],
        0.96,
        1.75,
        trackGeo,
        18,
        (v) => {
          // Shift toe forward and flatten front instep slope
          v.z += 0.048;
          if (v.z > 0.06) {
            v.y *= Math.max(0.45, 1 - (v.z - 0.06) * 4.2);
          }
        }
      ),
      shoeMat
    );
    upper.castShadow = true;
    shoeGroup.add(upper);

    // Padded ankle collar
    const collar = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.046, 0.013, 10, 18)),
      shoeAccentMat
    );
    collar.rotation.x = Math.PI / 2 + 0.12;
    collar.scale.set(0.95, 1.15, 1);
    collar.position.set(0, upperHeight - 0.006, 0.004);
    shoeGroup.add(collar);

    // Sloped tongue + crisp laces
    const tongue = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.025, 0.036, 6, 10)),
      shoeAccentMat
    );
    tongue.position.set(0, upperHeight - 0.012, 0.048);
    tongue.rotation.x = -0.58;
    shoeGroup.add(tongue);

    const toeMat = config.zapatillasId === 'skate_black' ? creamStripeMat : shoeMat;
    const toeCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.048, 16, 12)),
      toeMat
    );
    toeCap.scale.set(0.94, 0.48, 1.12);
    toeCap.position.set(0, 0.008, 0.126);
    shoeGroup.add(toeCap);

    for (let l = 0; l < 3; l++) {
      const lace = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.058, 0.007, 0.011)),
        creamStripeMat
      );
      lace.position.set(0, 0.052 - l * 0.014, 0.062 + l * 0.021);
      lace.rotation.x = 0.42;
      shoeGroup.add(lace);
    }

    const sideAccent = new THREE.Mesh(
      createTaperedStrand(
        [
          [side * 0.049, 0.025, -0.02],
          [side * 0.052, 0.02, 0.045],
          [side * 0.046, 0.03, 0.092],
        ],
        0.008,
        0.004,
        trackGeo,
        8,
        6
      ),
      config.zapatillasId === 'neon_runner' ? soleMat : creamStripeMat
    );
    shoeGroup.add(sideAccent);

    return { hip, knee };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Pelvis / Skirt
  if (config.pantalonId === 'falda') {
    const skirt = new THREE.Mesh(
      createOvalLathe(
        [
          [0.225, -0.18],
          [0.19, -0.04],
          [0.15, 0.08],
          [torsoDims.waistR * 1.02, 0.16],
        ],
        1.04,
        0.86,
        trackGeo,
        28,
        (v) => {
          // Subtle soft pleats
          if (v.y < 0.06) {
            const ang = Math.atan2(v.z, v.x);
            const depth = ((0.06 - v.y) / 0.24) * 0.008;
            const wave = Math.sin(ang * 14) * depth;
            const r = Math.hypot(v.x, v.z);
            if (r > 0.01) {
              v.x += (v.x / r) * wave;
              v.z += (v.z / r) * wave;
            }
          }
        }
      ),
      pantsMat
    );
    skirt.position.y = 0.98;
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    bodyGroup.add(skirt);
  } else {
    const pelvis = new THREE.Mesh(
      createOvalLathe(
        [
          [0.118, -0.085],
          [torsoDims.hipR, -0.01],
          [torsoDims.hipR * 0.98, 0.07],
          [torsoDims.waistR * 1.02, 0.11],
        ],
        1.05,
        0.74,
        trackGeo,
        22
      ),
      pantsMat
    );
    pelvis.position.y = 1.04;
    pelvis.castShadow = true;
    pelvis.receiveShadow = true;
    bodyGroup.add(pelvis);
  }

  // Torso Group (pivot at waist for natural posture & breathing)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 1.1;
  bodyGroup.add(torsoGroup);

  const chestBreathingGroup = new THREE.Group();
  torsoGroup.add(chestBreathingGroup);

  const chestMesh = new THREE.Mesh(
    createOvalLathe(
      torsoDims.profile,
      1.06,
      torsoDims.chestScaleZ,
      trackGeo,
      24,
      (v) => {
        // Subtle anatomical chest / back posture contour
        if (v.y > 0.24 && v.y < 0.44 && v.z > 0) {
          const pec = Math.sin(((v.y - 0.24) / 0.2) * Math.PI);
          v.z += pec * (config.genero === 'chica' ? 0.026 : 0.016);
        }
        // Subtle scapulae/back curve
        if (v.y > 0.26 && v.y < 0.46 && v.z < 0) {
          v.z -= Math.sin(((v.y - 0.26) / 0.2) * Math.PI) * 0.012;
        }
      }
    ),
    clothMat
  );
  chestMesh.castShadow = true;
  chestMesh.receiveShadow = true;
  chestBreathingGroup.add(chestMesh);

  if (config.ropaId === 'camisa_fiesta') {
    const innerTee = new THREE.Mesh(
      trackGeo(
        new THREE.CylinderGeometry(
          0.145,
          0.125,
          0.46,
          16,
          1,
          false,
          -0.38,
          0.76
        )
      ),
      accentClothMat
    );
    innerTee.scale.set(1.0, 1.0, torsoDims.chestScaleZ + 0.08);
    innerTee.position.set(0, 0.26, 0.018);
    chestBreathingGroup.add(innerTee);
  } else if (config.ropaId === 'sudadera_campus') {
    const hood = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.118, 0.036, 10, 22)),
      accentClothMat
    );
    hood.rotation.x = Math.PI / 2 - 0.22;
    hood.scale.set(1.08, 0.9, 1);
    hood.position.set(0, 0.505, -0.022);
    chestBreathingGroup.add(hood);

    const pocket = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, 0.105, 0.035)),
      accentClothMat
    );
    pocket.position.set(0, 0.125, 0.095);
    chestBreathingGroup.add(pocket);

    const dsL = new THREE.Mesh(
      createTaperedStrand(
        [
          [-0.032, 0.48, 0.082],
          [-0.038, 0.39, 0.122],
          [-0.036, 0.31, 0.12],
        ],
        0.0055,
        0.005,
        trackGeo,
        8,
        6
      ),
      creamStripeMat
    );
    const dsR = new THREE.Mesh(
      createTaperedStrand(
        [
          [0.032, 0.48, 0.082],
          [0.038, 0.39, 0.122],
          [0.036, 0.31, 0.12],
        ],
        0.0055,
        0.005,
        trackGeo,
        8,
        6
      ),
      creamStripeMat
    );
    chestBreathingGroup.add(dsL, dsR);
  } else if (isVarsity) {
    const collar = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.095, 0.022, 10, 22)),
      accentClothMat
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.505, 0.0);
    chestBreathingGroup.add(collar);

    const collarStripe = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.1, 0.006, 8, 22)),
      creamStripeMat
    );
    collarStripe.rotation.x = Math.PI / 2;
    collarStripe.position.set(0, 0.512, 0.0);
    chestBreathingGroup.add(collarStripe);

    const hemBand = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(torsoDims.waistR * 1.07, torsoDims.waistR * 1.05, 0.044, 22)),
      accentClothMat
    );
    hemBand.scale.set(1.06, 1, torsoDims.chestScaleZ + 0.04);
    hemBand.position.y = 0.015;
    chestBreathingGroup.add(hemBand);
  } else if (config.ropaId === 'crop_top') {
    const waistSkin = new THREE.Mesh(
      createOvalLathe(
        [
          [torsoDims.waistR * 0.99, -0.01],
          [torsoDims.waistR * 0.92, 0.06],
          [torsoDims.waistR * 0.96, 0.125],
        ],
        1.05,
        torsoDims.chestScaleZ + 0.02,
        trackGeo,
        20
      ),
      skinMat
    );
    chestBreathingGroup.add(waistSkin);
  }

  // Sculpted slender neck with trapezius slope flowing into collarbones
  const neck = new THREE.Mesh(
    createOvalLathe(
      [
        [0.094, 0.485],
        [0.064, 0.535],
        [0.054, 0.59],
        [0.056, 0.655],
      ],
      1.04,
      0.94,
      trackGeo,
      18
    ),
    skinMat
  );
  neck.castShadow = true;
  torsoGroup.add(neck);

  // Subtle under-chin warm AO shadow ring
  const chinShade = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.06, 12, 8)),
    skinShadeMat
  );
  chinShade.scale.set(0.95, 0.35, 0.92);
  chinShade.position.set(0, 0.635, 0.008);
  torsoGroup.add(chinShade);

  // Sculpted Anatomical Arms + 5-Finger Articulated Hands
  const upperArmGeo = createOvalLathe(
    [
      [0.04, -0.27],
      [0.043, -0.2],
      [0.051, -0.11],
      [0.058, -0.03],
      [0.052, 0.03],
    ],
    0.94,
    1.0,
    trackGeo,
    14
  );
  const forearmGeo = createOvalLathe(
    [
      [0.031, -0.245],
      [0.034, -0.16],
      [0.044, -0.05],
      [0.04, 0.02],
    ],
    0.92,
    1.0,
    trackGeo,
    14
  );
  const fingerGeo = trackGeo(new THREE.CapsuleGeometry(0.0085, 0.034, 5, 8));
  const hasWristband = config.accesoriosIds.includes('pulsera_fiesta');
  const hasNeonWristband = config.accesoriosIds.includes('pulsera_neon');

  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * torsoDims.shoulderHalf, 0.445, -0.006);
    chestBreathingGroup.add(shoulder);

    // Rounded deltoid cap
    const deltoid = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.06, 14, 12)),
      sleeveMat
    );
    deltoid.scale.set(0.96, 1.06, 0.94);
    deltoid.castShadow = true;
    shoulder.add(deltoid);

    const upperArm = new THREE.Mesh(upperArmGeo, sleeveMat);
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    if (side === -1 && isVarsity) {
      const sleevePatch = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.01, 14)),
        accentClothMat
      );
      sleevePatch.rotation.z = Math.PI / 2;
      sleevePatch.position.set(-0.053, -0.09, 0.008);
      shoulder.add(sleevePatch);
    }

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.265, 0);
    shoulder.add(elbow);

    const elbowJoint = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.04, 10, 10)),
      isVarsity || config.ropaId === 'sudadera_campus' ? sleeveMat : skinMat
    );
    elbow.add(elbowJoint);

    const lowerArmMat =
      isVarsity || config.ropaId === 'sudadera_campus' ? sleeveMat : skinMat;
    const forearm = new THREE.Mesh(forearmGeo, lowerArmMat);
    forearm.castShadow = true;
    elbow.add(forearm);

    if (isVarsity || config.ropaId === 'sudadera_campus') {
      const cuff = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.039, 0.035, 0.036, 14)),
        accentClothMat
      );
      cuff.position.y = -0.225;
      elbow.add(cuff);
      if (isVarsity) {
        const cuffStripe = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.04, 0.037, 0.008, 14)),
          creamStripeMat
        );
        cuffStripe.position.y = -0.225;
        elbow.add(cuffStripe);
      }
    }

    if (side === 1 && (hasWristband || hasNeonWristband)) {
      const bandMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: hasNeonWristband ? '#22D3EE' : '#EC4899',
          emissive: hasNeonWristband ? '#06B6D4' : '#BE185D',
          emissiveIntensity: hasNeonWristband ? 1.25 : 0.45,
          roughness: 0.28,
        })
      );
      const band = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.038, 0.036, 0.022, 14)),
        bandMat
      );
      band.position.y = -0.232;
      elbow.add(band);
    }

    // Refined articulated hand
    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.258, 0);
    elbow.add(handGroup);

    const palm = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.035, 14, 12)),
      skinMat
    );
    palm.scale.set(0.88, 1.08, 0.52);
    palm.position.y = -0.02;
    palm.castShadow = true;
    handGroup.add(palm);

    const makeFinger = (ox: number, oy: number, oz: number, scaleY = 1) => {
      const fg = new THREE.Group();
      fg.position.set(ox, oy, oz);
      const mesh = new THREE.Mesh(fingerGeo, skinMat);
      mesh.position.y = -0.022 * scaleY;
      mesh.scale.y = scaleY;
      fg.add(mesh);
      handGroup.add(fg);
      return fg;
    };

    const index = makeFinger(side * 0.021, -0.052, 0.005, 1.0);
    const middle = makeFinger(side * 0.007, -0.056, 0.006, 1.08);
    const ring = makeFinger(-side * 0.007, -0.054, 0.004, 0.96);
    const pinky = makeFinger(-side * 0.02, -0.048, 0.001, 0.8);

    const thumb = new THREE.Group();
    thumb.position.set(-side * 0.029, -0.022, 0.011);
    const thumbMesh = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.01, 0.024, 5, 8)),
      skinMat
    );
    thumbMesh.position.y = -0.016;
    thumb.add(thumbMesh);
    thumb.rotation.z = -side * 0.52;
    handGroup.add(thumb);

    return {
      shoulder,
      elbow,
      fingers: { index, middle, ring, pinky, thumb },
    };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Prop: Cocktail Glass
  const propGlass = new THREE.Group();
  propGlass.position.set(0, -0.31, 0.065);
  propGlass.visible = false;
  rightArm.elbow.add(propGlass);
  const glassStem = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.007, 0.009, 0.08, 10)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.16, metalness: 0.85 }))
  );
  const glassCup = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.056, 0.085, 16, 1, true)),
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#FDE047',
        emissive: '#F59E0B',
        emissiveIntensity: 0.45,
        roughness: 0.12,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
      })
    )
  );
  glassCup.rotation.x = Math.PI;
  glassCup.position.y = 0.072;
  propGlass.add(glassStem, glassCup);

  // Prop: Selfie Smartphone + Flash
  const propPhone = new THREE.Group();
  propPhone.position.set(0, -0.31, 0.055);
  propPhone.visible = false;
  rightArm.elbow.add(propPhone);
  const phoneBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.074, 0.142, 0.012)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.22, metalness: 0.85 }))
  );
  const phoneScreen = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.066, 0.13)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#38BDF8',
        emissive: '#0EA5E9',
        emissiveIntensity: 0.75,
      })
    )
  );
  phoneScreen.position.z = 0.007;
  const propFlash = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.022, 10, 8)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        emissive: '#FFFFFF',
        emissiveIntensity: 2.2,
        transparent: true,
        opacity: 0,
      })
    )
  );
  propFlash.position.set(0.018, 0.045, -0.014);
  propPhone.add(phoneBody, phoneScreen, propFlash);

  // Sculpted Realistic Young-Adult Head (world center ≈ y 1.88)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.785, 0.006);
  torsoGroup.add(headGroup);

  const headMesh = new THREE.Mesh(
    createSculptedHeadGeometry(config.cabezaTipo, trackGeo),
    skinMat
  );
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  // Subtle cheekbone warmth (soft, translucent, non-sticker)
  const cheekGeo = trackGeo(new THREE.SphereGeometry(0.036, 12, 10));
  const cheekL = new THREE.Mesh(cheekGeo, blushMat);
  cheekL.scale.set(1.2, 0.72, 0.28);
  cheekL.position.set(-0.072, -0.032, 0.128);
  cheekL.rotation.y = -0.45;
  const cheekR = new THREE.Mesh(cheekGeo, blushMat);
  cheekR.scale.set(1.2, 0.72, 0.28);
  cheekR.position.set(0.072, -0.032, 0.128);
  cheekR.rotation.y = 0.45;
  headGroup.add(cheekL, cheekR);

  // Sculpted Ears + Concha + Earrings
  const earOuterGeo = trackGeo(new THREE.SphereGeometry(0.034, 14, 12));
  const earInnerGeo = trackGeo(new THREE.SphereGeometry(0.019, 10, 8));
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(earOuterGeo, skinMat);
    ear.scale.set(0.46, 1.15, 0.74);
    ear.position.set(side * (HEAD_RX - 0.002), -0.012, -0.012);
    ear.rotation.y = side * -0.18;
    ear.rotation.z = side * -0.08;
    headGroup.add(ear);

    const concha = new THREE.Mesh(earInnerGeo, skinShadeMat);
    concha.scale.set(0.32, 0.85, 0.56);
    concha.position.set(side * (HEAD_RX + 0.006), -0.012, -0.005);
    headGroup.add(concha);
  });

  if (config.accesoriosIds.includes('pendientes_aro')) {
    const hoopMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.94, roughness: 0.16 })
    );
    const hoopGeo = trackGeo(new THREE.TorusGeometry(0.015, 0.0028, 8, 18));
    [-1, 1].forEach((side) => {
      const hoop = new THREE.Mesh(hoopGeo, hoopMat);
      hoop.rotation.y = Math.PI / 2;
      hoop.position.set(side * (HEAD_RX + 0.004), -0.052, -0.004);
      headGroup.add(hoop);
    });
  }
  if (config.accesoriosIds.includes('pendientes_estrella')) {
    const starMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FBBF24',
        emissive: '#F59E0B',
        emissiveIntensity: 0.35,
        metalness: 0.9,
        roughness: 0.16,
      })
    );
    const starMesh = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.012)), starMat);
    starMesh.position.set(-(HEAD_RX + 0.006), -0.052, -0.002);
    headGroup.add(starMesh);
  }

  // Natural Sculpted Nose (slender bridge + soft tip + nostril alae)
  const noseBridge = new THREE.Mesh(
    createTaperedStrand(
      [
        [0, 0.036, 0.145],
        [0, 0.004, 0.164],
        [0, -0.025, 0.174],
      ],
      0.011,
      0.014,
      trackGeo,
      8,
      8
    ),
    skinMat
  );
  const noseTip = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.015, 14, 12)),
    skinMat
  );
  noseTip.scale.set(1.18, 0.78, 0.95);
  noseTip.position.set(0, -0.028, 0.172);
  const wingGeo = trackGeo(new THREE.SphereGeometry(0.01, 10, 8));
  const wingL = new THREE.Mesh(wingGeo, skinShadeMat);
  wingL.scale.set(1.1, 0.65, 0.9);
  wingL.position.set(-0.012, -0.033, 0.16);
  const wingR = new THREE.Mesh(wingGeo, skinShadeMat);
  wingR.scale.set(1.1, 0.65, 0.9);
  wingR.position.set(0.012, -0.033, 0.16);
  headGroup.add(noseBridge, noseTip, wingL, wingR);

  // Realistic Layered Glossy Eyes (recessed sclera + curved iris shell + cornea gloss dome)
  const scleraMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#F8F5F0',
      roughness: 0.22,
      clearcoat: 0.6,
      clearcoatRoughness: 0.12,
    })
  );
  const irisTex = createIrisTexture(config.ojosColor, trackTex);
  const irisMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: irisTex,
      roughness: 0.14,
      clearcoat: 0.85,
      clearcoatRoughness: 0.06,
    })
  );
  const corneaMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      roughness: 0.02,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    })
  );
  const lashMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: adjustColorHex(config.peloColor, 0.35),
      roughness: 0.55,
    })
  );
  const catchlightMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#FFFFFF' })
  );

  const eyeOpenLidRot =
    config.ojosTipo === 'sparkle'
      ? -Math.PI * 0.54
      : config.ojosTipo === 'chill'
      ? -Math.PI * 0.16
      : config.ojosTipo === 'cool'
      ? -Math.PI * 0.22
      : config.ojosTipo === 'almond'
      ? -Math.PI * 0.34
      : -Math.PI * 0.44;

  const lowerLidGeom = trackGeo(
    new THREE.SphereGeometry(0.0278, 16, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5)
  );

  const buildEye = (side: -1 | 1) => {
    const eyeRoot = new THREE.Group();
    eyeRoot.position.set(side * 0.049, 0.02, 0.132);
    eyeRoot.rotation.y = side * 0.22;

    if (config.ojosTipo === 'sparkle') {
      eyeRoot.scale.set(1.12, 1.18, 1.02);
    } else if (config.ojosTipo === 'happy') {
      eyeRoot.scale.set(1.06, 0.96, 1.0);
      eyeRoot.rotation.z = side * 0.06;
    } else if (config.ojosTipo === 'almond') {
      eyeRoot.scale.set(1.16, 0.84, 1.0);
      eyeRoot.rotation.z = side * 0.15;
    } else if (config.ojosTipo === 'chill') {
      eyeRoot.scale.set(1.05, 0.9, 1.0);
    } else if (config.ojosTipo === 'cool') {
      eyeRoot.scale.set(1.1, 0.8, 1.0);
      eyeRoot.rotation.z = side * 0.08;
    }
    headGroup.add(eyeRoot);

    const sclera = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.025, 20, 16)),
      scleraMat
    );
    eyeRoot.add(sclera);

    // Curved iris shell mounted onto a pivot group so gaze rotates realistically on eyeball
    const pupilPivot = new THREE.Group();
    eyeRoot.add(pupilPivot);

    const irisPatch = new THREE.Mesh(
      trackGeo(
        new THREE.SphereGeometry(
          0.0256,
          18,
          14,
          Math.PI * 0.5 - 0.54,
          1.08,
          Math.PI * 0.5 - 0.54,
          1.08
        )
      ),
      irisMat
    );
    pupilPivot.add(irisPatch);

    // Outer wet glossy cornea dome for sharp natural specular catchlights
    const cornea = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.0268, 18, 14)),
      corneaMat
    );
    cornea.scale.set(1.0, 1.0, 1.06);
    eyeRoot.add(cornea);

    // Primary + secondary catchlights tilted toward key light
    const glintMain = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.0038, 8, 8)),
      catchlightMat
    );
    glintMain.scale.z = 0.4;
    glintMain.position.set(0.0055, 0.006, 0.0258);
    pupilPivot.add(glintMain);

    const glintSub = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.0018, 8, 8)),
      catchlightMat
    );
    glintSub.scale.z = 0.4;
    glintSub.position.set(-0.0045, -0.0045, 0.0258);
    pupilPivot.add(glintSub);

    // Curved tapered upper eyelash rim framing the eye
    const lashRim = new THREE.Mesh(
      createTaperedStrand(
        [
          [-side * 0.024, 0.004, 0.011],
          [-side * 0.008, 0.019, 0.02],
          [side * 0.012, 0.02, 0.018],
          [side * 0.027, 0.007, 0.006],
        ],
        0.003,
        0.0022,
        trackGeo,
        10,
        6
      ),
      lashMat
    );
    eyeRoot.add(lashRim);

    // Smooth upper blinking eyelid shell
    const eyelid = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.0275, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54)),
      skinMat
    );
    eyelid.rotation.x = eyeOpenLidRot;
    eyeRoot.add(eyelid);

    // Subtle soft lower eyelid fold
    const lowerLid = new THREE.Mesh(lowerLidGeom, skinMat);
    lowerLid.rotation.x =
      config.ojosTipo === 'happy'
        ? Math.PI * 0.34
        : config.ojosTipo === 'cool'
        ? Math.PI * 0.3
        : Math.PI * 0.42;
    eyeRoot.add(lowerLid);

    return { pupilPivot, eyelid };
  };

  const eyeL = buildEye(-1);
  const eyeR = buildEye(1);

  // Sculpted natural eyebrows
  const browR0 =
    config.cejasTipo === 'thick'
      ? 0.0072
      : config.cejasTipo === 'relaxed'
      ? 0.0046
      : 0.0058;
  const browArch =
    config.cejasTipo === 'arched' ? 0.013 : config.cejasTipo === 'relaxed' ? 0.004 : 0.0085;
  const buildBrow = (side: -1 | 1) => {
    const mesh = new THREE.Mesh(
      createTaperedStrand(
        [
          [-side * 0.026, -0.001, 0.008],
          [side * 0.004, browArch, 0.014],
          [side * 0.028, -0.003, 0.0],
        ],
        browR0,
        browR0 * 0.42,
        trackGeo,
        10,
        7,
        0.6
      ),
      browMat
    );
    mesh.position.set(side * 0.052, 0.057, 0.142);
    mesh.rotation.y = side * 0.22;
    return mesh;
  };
  const browL = buildBrow(-1);
  const browR = buildBrow(1);
  headGroup.add(browL, browR);

  // Soft 3D sculpted lips (upper cupid's bow + fuller lower lip)
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.072, 0.144);
  headGroup.add(mouthGroup);

  if (config.bocaTipo === 'grin') {
    const cavityMat = trackMat(new THREE.MeshStandardMaterial({ color: '#5E1A22', roughness: 0.45 }));
    const cavity = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.013, 0.008)), cavityMat);
    cavity.position.set(0, -0.002, -0.004);
    const teeth = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.04, 0.008, 0.009)),
      scleraMat
    );
    teeth.position.set(0, 0.001, -0.002);
    const upperLip = new THREE.Mesh(
      createTaperedStrand(
        [
          [-0.027, 0.004, -0.008],
          [-0.008, 0.006, 0.006],
          [0, 0.004, 0.007],
          [0.008, 0.006, 0.006],
          [0.027, 0.004, -0.008],
        ],
        0.0046,
        0.0032,
        trackGeo,
        10,
        7
      ),
      lipMat
    );
    const lowerLip = new THREE.Mesh(
      createTaperedStrand(
        [
          [-0.025, 0.001, -0.008],
          [0, -0.011, 0.006],
          [0.025, 0.001, -0.008],
        ],
        0.0056,
        0.0036,
        trackGeo,
        10,
        7
      ),
      lipMat
    );
    mouthGroup.add(cavity, teeth, upperLip, lowerLip);
  } else {
    const smileLift = config.bocaTipo === 'neutral' ? 0.0 : config.bocaTipo === 'smirk' ? 0.007 : 0.005;
    const upperLip = new THREE.Mesh(
      createTaperedStrand(
        [
          [-0.026, smileLift * 0.6, -0.009],
          [-0.007, 0.0035, 0.006],
          [0, 0.0015, 0.007],
          [0.007, 0.0035, 0.006],
          [0.026, config.bocaTipo === 'smirk' ? 0.009 : smileLift * 0.6, -0.009],
        ],
        0.0048,
        0.0032,
        trackGeo,
        10,
        7
      ),
      lipMat
    );
    const lowerLip = new THREE.Mesh(
      createTaperedStrand(
        [
          [-0.024, smileLift * 0.3, -0.008],
          [0, -0.0065, 0.007],
          [0.024, config.bocaTipo === 'smirk' ? 0.006 : smileLift * 0.3, -0.008],
        ],
        0.0058,
        0.0036,
        trackGeo,
        10,
        7
      ),
      lipMat
    );
    mouthGroup.add(upperLip, lowerLip);
  }

  // Facial Hair
  if (config.barbaTipo !== 'none') {
    const beardMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: adjustColorHex(config.peloColor, 0.78),
        roughness: 0.78,
        transparent: config.barbaTipo === 'stubble',
        opacity: config.barbaTipo === 'stubble' ? 0.35 : 0.94,
      })
    );
    if (config.barbaTipo === 'goatee') {
      const goatee = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.04, 14, 10)),
        beardMat
      );
      goatee.scale.set(0.95, 1.05, 0.65);
      goatee.position.set(0, -0.118, 0.118);
      headGroup.add(goatee);
    } else {
      const jawBeard = new THREE.Mesh(
        trackGeo(
          new THREE.SphereGeometry(
            0.148,
            22,
            16,
            0,
            Math.PI * 2,
            Math.PI * 0.57,
            Math.PI * 0.43
          )
        ),
        beardMat
      );
      jawBeard.scale.set(0.9, 1.18, 0.98);
      jawBeard.position.set(0, -0.012, 0.006);
      headGroup.add(jawBeard);
    }
  }

  // Refined Layered Hairstyles fitted accurately to adult head proportions
  let ponytailGroup: THREE.Group | null = null;
  if (config.peloId !== 'bald') {
    const createHairCap = (scale = 1.04, arc = Math.PI * 0.49) => {
      const cap = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(1, 26, 18, 0, Math.PI * 2, 0, arc)),
        hairMat
      );
      cap.scale.set(HEAD_RX * scale, HEAD_RY * scale, HEAD_RZ * scale);
      cap.rotation.x = -0.32;
      cap.position.set(0, 0.016, -0.014);
      cap.castShadow = true;
      return cap;
    };

    if (config.peloId === 'buzz') {
      headGroup.add(createHairCap(1.025, Math.PI * 0.46));
    } else if (config.peloId === 'curly') {
      headGroup.add(createHairCap(1.06, Math.PI * 0.48));
      const puffPositions: [number, number, number, number][] = [
        [0, 0.185, 0.015, 0.068],
        [-0.088, 0.165, 0.042, 0.062],
        [0.088, 0.165, 0.042, 0.062],
        [-0.132, 0.1, -0.012, 0.058],
        [0.132, 0.1, -0.012, 0.058],
        [-0.072, 0.14, -0.105, 0.068],
        [0.072, 0.14, -0.105, 0.068],
        [0, 0.105, -0.142, 0.072],
      ];
      const puffGeo = trackGeo(new THREE.SphereGeometry(1, 14, 12));
      for (const [x, y, z, r] of puffPositions) {
        const puff = new THREE.Mesh(puffGeo, hairMat);
        puff.scale.setScalar(r);
        puff.position.set(x, y, z);
        puff.castShadow = true;
        headGroup.add(puff);
      }
    } else {
      headGroup.add(createHairCap(1.055, Math.PI * 0.49));

      // Natural subtle sideburns framing temples
      [-1, 1].forEach((side) => {
        const burn = new THREE.Mesh(
          createTaperedStrand(
            [
              [side * 0.136, 0.085, 0.02],
              [side * 0.141, 0.04, 0.028],
              [side * 0.135, -0.004, 0.024],
            ],
            0.016,
            0.006,
            trackGeo,
            8,
            7
          ),
          hairMat
        );
        headGroup.add(burn);
      });

      if (config.peloId === 'spiky' || config.peloId === 'short') {
        const locks: Array<{ pts: [number, number, number][]; r0: number; r1: number }> = [
          {
            pts: [
              [-0.035, 0.155, -0.03],
              [-0.02, 0.22, 0.045],
              [0.035, 0.195, 0.12],
              [0.082, 0.132, 0.125],
            ],
            r0: 0.046,
            r1: 0.012,
          },
          {
            pts: [
              [0.01, 0.165, -0.02],
              [0.025, 0.235, 0.035],
              [0.004, 0.208, 0.105],
              [-0.035, 0.138, 0.132],
            ],
            r0: 0.042,
            r1: 0.011,
          },
          {
            pts: [
              [-0.075, 0.14, 0.0],
              [-0.092, 0.198, 0.055],
              [-0.085, 0.162, 0.108],
              [-0.108, 0.112, 0.088],
            ],
            r0: 0.038,
            r1: 0.01,
          },
          {
            pts: [
              [0.068, 0.14, 0.0],
              [0.095, 0.195, 0.05],
              [0.115, 0.15, 0.098],
              [0.128, 0.1, 0.07],
            ],
            r0: 0.036,
            r1: 0.01,
          },
          {
            pts: [
              [-0.02, 0.172, -0.072],
              [0.0, 0.222, -0.01],
              [0.028, 0.21, 0.062],
            ],
            r0: 0.044,
            r1: 0.018,
          },
        ];
        const count = config.peloId === 'short' ? 3 : locks.length;
        for (let i = 0; i < count; i++) {
          const m = new THREE.Mesh(
            createTaperedStrand(locks[i].pts, locks[i].r0, locks[i].r1, trackGeo),
            hairMat
          );
          m.castShadow = true;
          headGroup.add(m);
        }
      } else if (
        config.peloId === 'side' ||
        config.peloId === 'parted' ||
        config.peloId === 'wolfcut'
      ) {
        [-1, 1].forEach((side) => {
          const lock = new THREE.Mesh(
            createTaperedStrand(
              [
                [side * 0.014, 0.188, 0.016],
                [side * 0.086, 0.156, 0.092],
                [side * 0.126, 0.082, 0.088],
              ],
              0.04,
              0.012,
              trackGeo
            ),
            hairMat
          );
          headGroup.add(lock);
        });
        if (config.peloId === 'side') {
          const swoop = new THREE.Mesh(
            createTaperedStrand(
              [
                [-0.055, 0.182, 0.04],
                [0.015, 0.16, 0.115],
                [0.098, 0.114, 0.105],
              ],
              0.036,
              0.011,
              trackGeo
            ),
            hairMat
          );
          headGroup.add(swoop);
        }
        if (config.peloId === 'wolfcut') {
          const backLayer = new THREE.Mesh(
            createOvalLathe(
              [
                [0.185, -0.22],
                [0.172, -0.06],
                [0.155, 0.05],
              ],
              1.02,
              1.08,
              trackGeo,
              18
            ),
            hairMat
          );
          backLayer.position.set(0, 0.01, -0.045);
          headGroup.add(backLayer);
        }
      } else if (config.peloId === 'bob' || config.peloId === 'long') {
        const len = config.peloId === 'long' ? 0.34 : 0.21;
        const backCurtain = new THREE.Mesh(
          createOvalLathe(
            [
              [0.168, -len],
              [0.165, -len * 0.45],
              [0.152, 0.04],
            ],
            1.02,
            1.06,
            trackGeo,
            22
          ),
          hairMat
        );
        backCurtain.position.set(0, 0.012, -0.042);
        backCurtain.castShadow = true;
        headGroup.add(backCurtain);

        // Soft front face-framing strands
        [-1, 1].forEach((side) => {
          const strand = new THREE.Mesh(
            createTaperedStrand(
              [
                [side * 0.03, 0.185, 0.02],
                [side * 0.125, 0.11, 0.085],
                [side * 0.145, -len * 0.65, 0.065],
              ],
              0.036,
              0.012,
              trackGeo
            ),
            hairMat
          );
          headGroup.add(strand);
        });
      } else if (config.peloId === 'ponytail') {
        ponytailGroup = new THREE.Group();
        ponytailGroup.position.set(0, 0.1, -0.168);
        headGroup.add(ponytailGroup);
        const band = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(0.034, 0.009, 8, 18)),
          trackMat(new THREE.MeshStandardMaterial({ color: '#EC4899', roughness: 0.42 }))
        );
        const tail = new THREE.Mesh(
          createTaperedStrand(
            [
              [0, 0, 0],
              [0, -0.06, -0.075],
              [0, -0.22, -0.055],
            ],
            0.046,
            0.012,
            trackGeo
          ),
          hairMat
        );
        tail.castShadow = true;
        ponytailGroup.add(band, tail);
      } else if (config.peloId === 'bun') {
        const bunMesh = new THREE.Mesh(
          trackGeo(new THREE.SphereGeometry(0.074, 18, 14)),
          hairMat
        );
        bunMesh.position.set(0, 0.2, -0.085);
        bunMesh.castShadow = true;
        headGroup.add(bunMesh);
      }
    }
  }

  // Head Accessories (scaled cleanly to adult head)
  if (config.accesoriosIds.includes('gorra_uca')) {
    const capMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#2563EB', roughness: 0.78 })
    );
    const dome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.46)),
      capMat
    );
    dome.scale.set(HEAD_RX * 1.1, HEAD_RY * 1.02, HEAD_RZ * 1.08);
    dome.position.set(0, 0.028, -0.006);
    dome.rotation.x = -0.18;
    const brim = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.165, 0.165, 0.014, 20, 1, false, -0.68, 1.36)),
      capMat
    );
    brim.position.set(0, 0.072, 0.082);
    brim.rotation.x = 0.14;
    headGroup.add(dome, brim);
  } else if (config.accesoriosIds.includes('gorro_pescador')) {
    const bucketMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#18181B', roughness: 0.85 })
    );
    const crown = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.145, 0.162, 0.095, 24)),
      bucketMat
    );
    crown.position.y = 0.135;
    const brim = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 0.042, 24, 1, true)),
      bucketMat
    );
    brim.position.y = 0.078;
    headGroup.add(crown, brim);
  }

  // Glasses Accessories (sleek metallic/acetate frames hugging face cleanly)
  const hasSun = config.accesoriosIds.includes('gafas_sol');
  const hasRoundGlasses = config.accesoriosIds.includes('gafas_redondas');
  if (hasSun || hasRoundGlasses) {
    const frameMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: hasSun ? '#18181B' : '#3F3F46',
        metalness: hasSun ? 0.35 : 0.78,
        roughness: 0.2,
        clearcoat: 0.85,
      })
    );
    const lensMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: hasSun ? '#09090B' : '#E0F2FE',
        roughness: 0.06,
        metalness: hasSun ? 0.65 : 0.08,
        clearcoat: 1.0,
        transparent: true,
        opacity: hasSun ? 0.88 : 0.12,
        depthWrite: false,
      })
    );
    const glassesGroup = new THREE.Group();
    glassesGroup.position.set(0, 0.02, 0.166);
    headGroup.add(glassesGroup);

    if (hasSun) {
      const lensGeo = trackGeo(new THREE.BoxGeometry(0.058, 0.036, 0.008));
      const lLens = new THREE.Mesh(lensGeo, lensMat);
      lLens.position.x = -0.05;
      lLens.rotation.y = -0.18;
      const rLens = new THREE.Mesh(lensGeo, lensMat);
      rLens.position.x = 0.05;
      rLens.rotation.y = 0.18;
      const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.008, 0.008)), frameMat);
      bridge.position.set(0, 0.008, 0.004);
      glassesGroup.add(lLens, rLens, bridge);
    } else {
      const ringGeo = trackGeo(new THREE.TorusGeometry(0.031, 0.0038, 8, 22));
      const diskGeo = trackGeo(new THREE.CircleGeometry(0.0285, 18));
      [-1, 1].forEach((side) => {
        const rim = new THREE.Mesh(ringGeo, frameMat);
        rim.position.x = side * 0.049;
        rim.rotation.y = side * 0.18;
        const disk = new THREE.Mesh(diskGeo, lensMat);
        disk.position.x = side * 0.049;
        disk.rotation.y = side * 0.18;
        glassesGroup.add(rim, disk);
      });
      const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.038, 0.005, 0.005)), frameMat);
      bridge.position.set(0, 0.006, 0.005);
      glassesGroup.add(bridge);
    }
  }

  // Prop: DJ Headphones
  const propHeadphones = new THREE.Group();
  propHeadphones.visible = false;
  headGroup.add(propHeadphones);
  const hpBandMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.3, metalness: 0.65 })
  );
  const hpGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#22D3EE',
      emissive: '#06B6D4',
      emissiveIntensity: 1.35,
      roughness: 0.2,
    })
  );
  const hpBand = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.172, 0.013, 10, 26, Math.PI)),
    hpBandMat
  );
  hpBand.position.y = 0.025;
  const cupGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.032, 16));
  const cupGlowGeo = trackGeo(new THREE.TorusGeometry(0.041, 0.006, 8, 18));
  [-1, 1].forEach((side) => {
    const cup = new THREE.Mesh(cupGeo, hpBandMat);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(side * 0.168, 0.0, -0.008);
    const glow = new THREE.Mesh(cupGlowGeo, hpGlowMat);
    glow.rotation.y = Math.PI / 2;
    glow.position.set(side * 0.186, 0.0, -0.008);
    propHeadphones.add(cup, glow);
  });
  propHeadphones.add(hpBand);

  // Prop: 3D Confetti Particles
  const confettiGroup = new THREE.Group();
  confettiGroup.visible = false;
  root.add(confettiGroup);
  const confettiColors = ['#FB7185', '#F59E0B', '#34D399', '#3B82F6', '#A855F7', '#22D3EE'];
  const confettiGeo = trackGeo(new THREE.PlaneGeometry(0.06, 0.038));
  const confettiMats = confettiColors.map((c) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: c,
        emissive: c,
        emissiveIntensity: 0.4,
        roughness: 0.3,
        side: THREE.DoubleSide,
      })
    )
  );
  const confettiPieces: ConfettiPieceState[] = [];
  for (let i = 0; i < 36; i++) {
    const mesh = new THREE.Mesh(confettiGeo, confettiMats[i % confettiMats.length]);
    const angle = (i / 36) * Math.PI * 2;
    const radius = 0.24 + (i % 5) * 0.14;
    const piece: ConfettiPieceState = {
      mesh,
      x: Math.cos(angle) * radius,
      y: 0.65 + ((i * 37) % 180) / 100,
      z: Math.sin(angle) * radius,
      vx: Math.cos(angle) * 0.16,
      vy: -(0.52 + (i % 4) * 0.14),
      vz: Math.sin(angle) * 0.16,
      rx: 2.2 + (i % 3),
      ry: 3.1 + (i % 4),
      rz: 1.8 + (i % 2),
    };
    mesh.position.set(piece.x, piece.y, piece.z);
    confettiGroup.add(mesh);
    confettiPieces.push(piece);
  }

  return {
    root,
    bodyGroup,
    torsoGroup,
    chestBreathingGroup,
    headGroup,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    rightFingers: rightArm.fingers,
    leftFingers: leftArm.fingers,
    eyelidL: eyeL.eyelid,
    eyelidR: eyeR.eyelid,
    eyeOpenLidRot,
    pupilL: eyeL.pupilPivot,
    pupilR: eyeR.pupilPivot,
    browL,
    browR,
    mouthGroup,
    ponytailGroup,
    propGlass,
    propPhone,
    propFlash,
    propHeadphones,
    confettiGroup,
    confettiPieces,
    pedestalRingMat,
    pedestalInnerRingMat,
    floorGridMat,
    disposables: {
      geometries,
      materials,
      textures,
    },
  };
}

export function disposeAvatarRig(rig: AvatarRig): void {
  for (const g of rig.disposables.geometries) g.dispose();
  for (const m of rig.disposables.materials) m.dispose();
  for (const t of rig.disposables.textures) t.dispose();
}

export interface AnimationRuntimeState {
  elapsed: number;
  blinkTimer: number;
  nextBlinkAt: number;
  doubleBlinkPending: boolean;
  blinkAmount: number;
  glanceTimer: number;
  nextGlanceAt: number;
  glanceX: number;
  glanceY: number;
  approvalTimer: number;
  lastReactionNonce: number;
}

export function createAnimationRuntimeState(): AnimationRuntimeState {
  return {
    elapsed: 0,
    blinkTimer: 0,
    nextBlinkAt: 2.6 + Math.random() * 2.2,
    doubleBlinkPending: false,
    blinkAmount: 0,
    glanceTimer: 0,
    nextGlanceAt: 2.2 + Math.random() * 2.8,
    glanceX: 0,
    glanceY: 0,
    approvalTimer: 0,
    lastReactionNonce: 0,
  };
}

export function updateAvatarRigAnimation(
  rig: AvatarRig,
  state: AnimationRuntimeState,
  gesture: AvatarGestureId,
  dt: number,
  reactionNonce: number,
  celebrateBurst: boolean,
  pointer?: AvatarPointerTarget
): void {
  state.elapsed += dt;
  const t = state.elapsed;

  if (reactionNonce !== state.lastReactionNonce) {
    state.lastReactionNonce = reactionNonce;
    state.approvalTimer = 1.05;
  }
  if (state.approvalTimer > 0) {
    state.approvalTimer = Math.max(0, state.approvalTimer - dt);
  }

  // Organic blinking with occasional natural double-blink
  state.blinkTimer += dt;
  let targetBlink = 0;
  if (state.blinkTimer >= state.nextBlinkAt) {
    const over = state.blinkTimer - state.nextBlinkAt;
    if (over < 0.145) {
      targetBlink = Math.sin((over / 0.145) * Math.PI);
    } else {
      state.blinkTimer = 0;
      if (!state.doubleBlinkPending && Math.random() < 0.22) {
        state.doubleBlinkPending = true;
        state.nextBlinkAt = 0.24;
      } else {
        state.doubleBlinkPending = false;
        state.nextBlinkAt = 2.9 + Math.random() * 2.6;
      }
    }
  }
  state.blinkAmount = THREE.MathUtils.damp(state.blinkAmount, targetBlink, 26, dt);
  const lidClosedRot = Math.PI * 0.14;
  const lidRot = THREE.MathUtils.lerp(rig.eyeOpenLidRot, lidClosedRot, state.blinkAmount);
  rig.eyelidL.rotation.x = lidRot;
  rig.eyelidR.rotation.x = lidRot;

  // Natural eye gaze: cursor tracking on hover or gentle autonomous saccades
  state.glanceTimer += dt;
  if (state.glanceTimer >= state.nextGlanceAt) {
    state.glanceTimer = 0;
    state.nextGlanceAt = 2.4 + Math.random() * 3.0;
    const xChoices = [-0.14, -0.05, 0, 0, 0.05, 0.14];
    const yChoices = [-0.05, 0, 0, 0.04];
    state.glanceX = xChoices[Math.floor(Math.random() * xChoices.length)];
    state.glanceY = yChoices[Math.floor(Math.random() * yChoices.length)];
  }
  const trackPointer = Boolean(pointer?.active && gesture !== 'perreo' && gesture !== 'dj_drop');
  const gazeYaw = trackPointer
    ? THREE.MathUtils.clamp((pointer?.x || 0) * 0.24, -0.24, 0.24)
    : state.glanceX;
  const gazePitch = trackPointer
    ? THREE.MathUtils.clamp(-(pointer?.y || 0) * 0.16, -0.16, 0.16)
    : state.glanceY;

  rig.pupilL.rotation.y = THREE.MathUtils.damp(rig.pupilL.rotation.y, gazeYaw, 10, dt);
  rig.pupilR.rotation.y = THREE.MathUtils.damp(rig.pupilR.rotation.y, gazeYaw, 10, dt);
  rig.pupilL.rotation.x = THREE.MathUtils.damp(rig.pupilL.rotation.x, gazePitch, 10, dt);
  rig.pupilR.rotation.x = THREE.MathUtils.damp(rig.pupilR.rotation.x, gazePitch, 10, dt);

  rig.pedestalInnerRingMat.emissiveIntensity =
    0.72 + Math.sin(t * 1.9) * 0.14;

  rig.propGlass.visible = gesture === 'brindis';
  rig.propPhone.visible = gesture === 'selfie';
  rig.propHeadphones.visible = gesture === 'dj_drop';
  const showConfetti = gesture === 'confeti' || celebrateBurst;
  rig.confettiGroup.visible = showConfetti;

  if (showConfetti) {
    for (const p of rig.confettiPieces) {
      p.y += p.vy * dt;
      p.x += Math.sin(t * 3 + p.rx) * 0.12 * dt;
      p.z += Math.cos(t * 2.5 + p.rz) * 0.12 * dt;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      p.mesh.rotation.z += p.rz * dt;
      if (p.y < 0.12) {
        p.y = 2.45;
      }
      p.mesh.position.set(p.x, p.y, p.z);
    }
  }

  // Calm natural breathing (~3.9s cycle)
  const breath = Math.sin(t * 1.6);
  const chestScaleX = 1 + breath * 0.014;
  const chestScaleZ = 1 + breath * 0.022;
  const chestScaleY = 1 + breath * 0.008;
  rig.chestBreathingGroup.scale.set(chestScaleX, chestScaleY, chestScaleZ);

  // Base subtle alive idle stance
  let bodyY = 0;
  let bodyRotY = Math.sin(t * 0.55) * 0.028;
  let torsoRotX = 0.015 + breath * 0.012;
  let torsoRotZ = Math.sin(t * 0.72) * 0.016;
  let headRotX = -breath * 0.012 + Math.sin(t * 0.9) * 0.02;
  let headRotY = Math.sin(t * 0.58) * 0.048;
  let headRotZ = Math.sin(t * 0.75) * 0.024;

  // Blend gentle cursor head tracking
  if (trackPointer && pointer) {
    headRotY += THREE.MathUtils.clamp(pointer.x * 0.18, -0.18, 0.18);
    headRotX += THREE.MathUtils.clamp(-pointer.y * 0.11, -0.11, 0.11);
  }

  let lShX = 0.04;
  let lShZ = -0.11 - breath * 0.016;
  let lElX = -0.18;
  let rShX = 0.04;
  let rShZ = 0.11 + breath * 0.016;
  let rElX = -0.18;
  let rElZ = 0;

  let lHipX = 0;
  let lKneeX = 0;
  let rHipX = 0;
  let rKneeX = 0;
  let smileScale = 1 + Math.max(0, Math.sin(t * 0.5)) * 0.045;

  let rIdxCurl = 0.35;
  let rMidCurl = 0.35;
  let rRingCurl = 0.4;
  let rPinkyCurl = 0.45;
  let rIdxSpread = 0;
  let rMidSpread = 0;

  if (gesture === 'saludar') {
    rShX = -0.35;
    rShZ = 2.25 + Math.sin(t * 6.0) * 0.2;
    rElX = -0.32;
    rElZ = Math.sin(t * 6.0) * 0.18;
    lShZ = -0.14;
    headRotZ -= 0.05;
    smileScale = 1.1;
    rIdxCurl = 0.05;
    rMidCurl = 0.05;
    rRingCurl = 0.08;
    rPinkyCurl = 0.1;
  } else if (gesture === 'victoria') {
    rShX = -0.62;
    rShZ = 1.78 + Math.sin(t * 2.1) * 0.04;
    rElX = -0.84;
    lShX = 0.12;
    lShZ = -0.32;
    lElX = -0.78;
    bodyY = Math.sin(t * 2.1) * 0.008;
    headRotZ += 0.04;
    smileScale = 1.07;
    rIdxCurl = 0.02;
    rMidCurl = 0.02;
    rRingCurl = 1.35;
    rPinkyCurl = 1.4;
    rIdxSpread = 0.22;
    rMidSpread = -0.22;
  } else if (gesture === 'brazos_cruzados') {
    lShX = -0.78;
    lShZ = 0.32;
    lElX = -1.42;
    rShX = -0.84;
    rShZ = -0.32;
    rElX = -1.38;
    torsoRotX = -0.025;
    headRotY -= 0.08;
  } else if (gesture === 'brindis') {
    rShX = -1.08 + Math.sin(t * 2.4) * 0.06;
    rShZ = 0.38;
    rElX = -0.72 + Math.sin(t * 2.4) * 0.08;
    lShZ = -0.18;
    lElX = -0.28;
    torsoRotZ += Math.sin(t * 1.8) * 0.03;
    smileScale = 1.1;
    rIdxCurl = 1.1;
    rMidCurl = 1.15;
    rRingCurl = 1.2;
    rPinkyCurl = 1.25;
  } else if (gesture === 'selfie') {
    rShX = -1.42;
    rShZ = 0.32;
    rElX = -0.45;
    lShX = 0.08;
    lShZ = -0.36;
    lElX = -0.9;
    headRotY += 0.12;
    headRotZ -= 0.08;
    bodyRotY = 0.1;
    smileScale = 1.12;
    rIdxCurl = 1.0;
    rMidCurl = 1.1;
    rRingCurl = 1.15;
    rPinkyCurl = 1.2;
    const flashPhase = t % 2.8;
    const flashMat = rig.propFlash.material as THREE.MeshStandardMaterial;
    flashMat.opacity = flashPhase < 0.16 ? Math.sin((flashPhase / 0.16) * Math.PI) : 0;
  } else if (gesture === 'perreo') {
    const beat = t * 6.5;
    bodyY = -0.04 + Math.abs(Math.sin(beat)) * 0.055;
    bodyRotY = Math.sin(beat * 0.5) * 0.24;
    torsoRotX = 0.12 + Math.sin(beat) * 0.06;
    torsoRotZ = Math.sin(beat * 0.5) * 0.12;
    lHipX = -0.18 - Math.sin(beat) * 0.09;
    lKneeX = 0.26 + Math.sin(beat) * 0.14;
    rHipX = -0.18 - Math.sin(beat) * 0.09;
    rKneeX = 0.26 + Math.sin(beat) * 0.14;
    lShX = -0.48 + Math.sin(beat) * 0.2;
    lShZ = -0.38;
    lElX = -0.88;
    rShX = -0.48 - Math.sin(beat) * 0.2;
    rShZ = 0.38;
    rElX = -0.88;
    headRotX = -0.07 + Math.sin(beat) * 0.05;
  } else if (gesture === 'dj_drop') {
    const dropBeat = t * 7.0;
    bodyY = Math.abs(Math.sin(dropBeat)) * 0.032;
    torsoRotX = 0.06 + Math.sin(dropBeat) * 0.04;
    lShX = -0.68;
    lShZ = -1.25;
    lElX = -1.78;
    rShX = -0.88 + Math.sin(dropBeat) * 0.2;
    rShZ = 1.55 + Math.sin(dropBeat) * 0.24;
    rElX = -0.62;
    headRotX = 0.05 + Math.sin(dropBeat) * 0.1;
    headRotY = -0.1;
    rig.pedestalRingMat.emissiveIntensity = 1.15 + Math.abs(Math.sin(dropBeat)) * 0.8;
  } else if (gesture === 'confeti') {
    const partyBeat = t * 5.0;
    bodyY = Math.max(0, Math.sin(partyBeat)) * 0.1;
    bodyRotY = Math.sin(t * 1.4) * 0.2;
    lShX = -0.4;
    lShZ = -2.2 + Math.sin(partyBeat) * 0.2;
    lElX = -0.3;
    rShX = -0.4;
    rShZ = 2.2 - Math.sin(partyBeat) * 0.2;
    rElX = -0.3;
    headRotX = -0.08;
    smileScale = 1.16;
    rIdxCurl = 0.05;
    rMidCurl = 0.05;
    rRingCurl = 0.05;
    rPinkyCurl = 0.05;
  }

  if (state.approvalTimer > 0) {
    const pulse = Math.sin((1 - state.approvalTimer / 1.05) * Math.PI * 2);
    headRotX += pulse * 0.1;
    bodyY += Math.max(0, pulse) * 0.028;
    smileScale = 1.14;
  }

  const k = 9;
  rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, bodyY, k, dt);
  rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, bodyRotY, k, dt);
  rig.torsoGroup.rotation.x = THREE.MathUtils.damp(rig.torsoGroup.rotation.x, torsoRotX, k, dt);
  rig.torsoGroup.rotation.z = THREE.MathUtils.damp(rig.torsoGroup.rotation.z, torsoRotZ, k, dt);
  rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, headRotX, k, dt);
  rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, headRotY, k, dt);
  rig.headGroup.rotation.z = THREE.MathUtils.damp(rig.headGroup.rotation.z, headRotZ, k, dt);

  rig.leftShoulder.rotation.x = THREE.MathUtils.damp(rig.leftShoulder.rotation.x, lShX, k, dt);
  rig.leftShoulder.rotation.z = THREE.MathUtils.damp(rig.leftShoulder.rotation.z, lShZ, k, dt);
  rig.leftElbow.rotation.x = THREE.MathUtils.damp(rig.leftElbow.rotation.x, lElX, k, dt);

  rig.rightShoulder.rotation.x = THREE.MathUtils.damp(rig.rightShoulder.rotation.x, rShX, k, dt);
  rig.rightShoulder.rotation.z = THREE.MathUtils.damp(rig.rightShoulder.rotation.z, rShZ, k, dt);
  rig.rightElbow.rotation.x = THREE.MathUtils.damp(rig.rightElbow.rotation.x, rElX, k, dt);
  rig.rightElbow.rotation.z = THREE.MathUtils.damp(rig.rightElbow.rotation.z, rElZ, k, dt);

  rig.rightFingers.index.rotation.x = THREE.MathUtils.damp(rig.rightFingers.index.rotation.x, -rIdxCurl, 14, dt);
  rig.rightFingers.index.rotation.z = THREE.MathUtils.damp(rig.rightFingers.index.rotation.z, rIdxSpread, 14, dt);
  rig.rightFingers.middle.rotation.x = THREE.MathUtils.damp(rig.rightFingers.middle.rotation.x, -rMidCurl, 14, dt);
  rig.rightFingers.middle.rotation.z = THREE.MathUtils.damp(rig.rightFingers.middle.rotation.z, rMidSpread, 14, dt);
  rig.rightFingers.ring.rotation.x = THREE.MathUtils.damp(rig.rightFingers.ring.rotation.x, -rRingCurl, 14, dt);
  rig.rightFingers.pinky.rotation.x = THREE.MathUtils.damp(rig.rightFingers.pinky.rotation.x, -rPinkyCurl, 14, dt);

  rig.leftHip.rotation.x = THREE.MathUtils.damp(rig.leftHip.rotation.x, lHipX, k, dt);
  rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, lKneeX, k, dt);
  rig.rightHip.rotation.x = THREE.MathUtils.damp(rig.rightHip.rotation.x, rHipX, k, dt);
  rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, rKneeX, k, dt);

  rig.mouthGroup.scale.x = THREE.MathUtils.damp(rig.mouthGroup.scale.x, smileScale, 8, dt);

  if (rig.ponytailGroup) {
    rig.ponytailGroup.rotation.z = Math.sin(t * 2.2) * 0.07 - torsoRotZ * 0.55;
  }
}
