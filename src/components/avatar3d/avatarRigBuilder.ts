import * as THREE from 'three';
import type { AvatarConfig, AvatarGestureId, AvatarHeadType } from '../../types/unilife';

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
  pupilL: THREE.Mesh;
  pupilR: THREE.Mesh;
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

function makeHairGradientTexture(
  topHex: string,
  tipHex: string,
  trackTexture: (t: THREE.Texture) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, topHex);
    grad.addColorStop(0.55, topHex);
    grad.addColorStop(1, tipHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 128);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let x = 4; x < 64; x += 7) {
      ctx.fillRect(x, 0, 2, 128);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  trackTexture(tex);
  return tex;
}

function createIrisTexture(
  irisHex: string,
  trackTexture: (t: THREE.Texture) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = adjustColorHex(irisHex, 0.55);
    ctx.fillRect(0, 0, 128, 128);

    const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 60);
    grad.addColorStop(0, '#09090B');
    grad.addColorStop(0.32, '#09090B');
    grad.addColorStop(0.36, adjustColorHex(irisHex, 1.25));
    grad.addColorStop(0.75, irisHex);
    grad.addColorStop(0.95, adjustColorHex(irisHex, 0.45));
    grad.addColorStop(1, '#09090B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  trackTexture(tex);
  return tex;
}

function createVolumetricBeamTexture(
  colorHex: string,
  trackTexture: (t: THREE.Texture) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, `${colorHex}00`);
    grad.addColorStop(0.25, `${colorHex}33`);
    grad.addColorStop(0.75, `${colorHex}24`);
    grad.addColorStop(1, `${colorHex}00`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  trackTexture(tex);
  return tex;
}

export function createDiscoFloorTexture(
  primaryRingHex: string,
  secondaryRingHex: string,
  trackTexture?: (t: THREE.Texture) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bgGrad = ctx.createRadialGradient(256, 256, 20, 256, 256, 256);
    bgGrad.addColorStop(0, '#322263');
    bgGrad.addColorStop(0.38, '#1B153A');
    bgGrad.addColorStop(0.75, '#110D24');
    bgGrad.addColorStop(1, '#0A0817');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = primaryRingHex;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(256, 256, 136, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = secondaryRingHex;
    ctx.globalAlpha = 0.3;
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

    // Subtle fabric shading
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(255,255,255,0.06)');
    grad.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Open center revealing white graphic tee
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(102, 0, 52, 256);

    // Subtle retro campus graphic on inner white tee
    ctx.fillStyle = '#6366F1';
    ctx.globalAlpha = 0.25;
    ctx.fillRect(110, 62, 36, 12);
    ctx.fillStyle = '#EC4899';
    ctx.fillRect(112, 82, 32, 8);
    ctx.fillStyle = '#334155';
    ctx.fillRect(114, 98, 28, 8);
    ctx.globalAlpha = 1;

    // Jacket front trim & snaps on both edges
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(96, 0, 7, 256);
    ctx.fillRect(153, 0, 7, 256);

    // Left-chest Varsity Crest ("U" / "C")
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.roundRect(166, 62, 38, 42, 9);
    ctx.fill();
    ctx.fillStyle = jacketColor === '#F8FAFC' ? '#1E293B' : jacketColor;
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('C', 185, 94);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  trackTexture(tex);
  return tex;
}

/**
 * Sculpts a Pixar/Disney toy head silhouette from a high-res sphere:
 * rounded cranium, fuller cheeks, softer jaw/chin taper, smooth face plane.
 */
function createSculptedHeadGeometry(
  headType: AvatarHeadType,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): THREE.BufferGeometry {
  const geo = trackGeo(new THREE.SphereGeometry(0.325, 44, 34));
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ny = y / 0.325; // -1..1

    // Taper lower jaw & chin into cute vinyl toy silhouette
    if (ny < 0) {
      const jawFactor = Math.abs(ny);
      let taperX = 1 - jawFactor * 0.24;
      let taperZ = 1 - jawFactor * 0.12;
      if (headType === 'round') {
        taperX = 1 - jawFactor * 0.14;
        taperZ = 1 - jawFactor * 0.08;
      } else if (headType === 'square') {
        taperX = 1 - jawFactor * 0.12;
        y *= 0.98;
      } else if (headType === 'chubby') {
        taperX = 1.04 - jawFactor * 0.1;
        taperZ = 1.02 - jawFactor * 0.06;
      }
      x *= taperX;
      z *= taperZ;
      // Gentle rounded chin extension forward
      if (z > 0.05 && ny < -0.35) {
        z += 0.015 * jawFactor;
      }
    } else {
      // Slightly fuller upper cranium for youthful Pixar ratio
      const topScale = 1 + Math.sin(ny * Math.PI * 0.5) * 0.04;
      x *= topScale;
      z *= topScale;
    }

    // Subtle cheek plumpness right under eyes
    if (ny > -0.35 && ny < 0.05 && z > 0.1) {
      x *= headType === 'chubby' ? 1.07 : 1.035;
      z += 0.014;
    }

    // Slightly flatten front eye/forehead plane so eyes nest cleanly
    if (z > 0.22 && ny > 0.02 && ny < 0.55) {
      z -= (z - 0.22) * 0.12;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an organic tapered hair lock along a 3D spline so hairstyles look sculpted
 * like smooth stylized vinyl toy locks rather than geometric cones.
 */
function createTaperedHairLock(
  points: [number, number, number][],
  baseRadius: number,
  tipRadius: number,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  tubularSegments = 16,
  radialSegments = 10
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
    // Swell gently near root (t=0.25) then taper cleanly to tip (t=1)
    const swell = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.8);
    const radius = THREE.MathUtils.lerp(baseRadius, tipRadius, Math.pow(t, 1.15)) + swell * baseRadius * 0.22;

    for (let j = 0; j < vertsPerRing; j++) {
      const idx = i * vertsPerRing + j;
      const vx = pos.getX(idx) - center.x;
      const vy = pos.getY(idx) - center.y;
      const vz = pos.getZ(idx) - center.z;
      pos.setXYZ(idx, center.x + vx * radius, center.y + vy * radius, center.z + vz * radius);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildAvatarRig(
  config: AvatarConfig,
  options?: { includeStage?: boolean }
): AvatarRig {
  const includeStage = options?.includeStage ?? true;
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

  // Soft Pixar / Toy PBR Materials
  const skinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: config.pielColor,
      roughness: 0.42,
      metalness: 0.01,
      clearcoat: 0.12,
      clearcoatRoughness: 0.7,
      sheen: 0.3,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color('#FFD2C2'),
    })
  );
  const skinShadowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: adjustColorHex(config.pielColor, 0.87),
      roughness: 0.48,
      metalness: 0.02,
    })
  );
  const blushMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#F472B6',
      roughness: 0.78,
      transparent: true,
      opacity: 0.2,
    })
  );
  const lipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: blendHex(config.pielColor, '#C45B56', 0.55),
      roughness: 0.42,
      metalness: 0.02,
    })
  );

  const hairTex = makeHairGradientTexture(
    config.peloColor,
    config.peloDegradadoColor || config.peloColor,
    trackTex
  );
  const hairMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: hairTex,
      roughness: 0.36,
      metalness: 0.04,
      clearcoat: 0.22,
      clearcoatRoughness: 0.42,
    })
  );
  const browMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: adjustColorHex(config.peloColor, 0.72),
      roughness: 0.48,
      metalness: 0.04,
    })
  );

  const isVarsity = config.ropaId === 'varsity_uca';
  const clothMat = trackMat(
    isVarsity
      ? new THREE.MeshStandardMaterial({
          map: createVarsityChestTexture(config.ropaColor, trackTex),
          roughness: 0.56,
          metalness: 0.04,
        })
      : new THREE.MeshStandardMaterial({
          color: config.ropaColor,
          roughness: 0.62,
          metalness: 0.03,
        })
  );
  const sleeveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isVarsity
        ? '#F3EFE6'
        : config.ropaId === 'camisa_fiesta'
        ? adjustColorHex(config.ropaColor, 0.92)
        : config.ropaColor,
      roughness: 0.58,
      metalness: 0.03,
    })
  );
  const accentClothMat = trackMat(
    new THREE.MeshStandardMaterial({
      color:
        config.ropaId === 'camisa_fiesta'
          ? '#F8FAFC'
          : isVarsity
          ? adjustColorHex(config.ropaColor, 0.88)
          : adjustColorHex(config.ropaColor, 0.78),
      roughness: 0.56,
      metalness: 0.04,
    })
  );
  const creamStripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      roughness: 0.5,
      metalness: 0.03,
    })
  );

  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.pantalonColor,
      roughness: 0.72,
      metalness: 0.04,
    })
  );
  const shoeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: config.zapatillasColor,
      roughness: 0.36,
      metalness: 0.05,
      clearcoat: 0.22,
      clearcoatRoughness: 0.38,
    })
  );
  const shoeAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: adjustColorHex(config.zapatillasColor, 0.8),
      roughness: 0.42,
      metalness: 0.05,
    })
  );
  const soleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.zapatillasId === 'neon_runner' ? '#22D3EE' : '#F8FAFC',
      emissive: config.zapatillasId === 'neon_runner' ? '#06B6D4' : '#000000',
      emissiveIntensity: config.zapatillasId === 'neon_runner' ? 0.85 : 0,
      roughness: 0.32,
      metalness: 0.08,
    })
  );

  // Stage / Illuminated Neon Pedestal + Soft Overhead Volumetric Beams
  const primaryRingHex =
    config.fondoEscena === 'vip_gold'
      ? '#F59E0B'
      : config.fondoEscena === 'campus_sunset'
      ? '#3B82F6'
      : '#C084FC';
  const secondaryRingHex =
    config.fondoEscena === 'vip_gold'
      ? '#EC4899'
      : config.fondoEscena === 'campus_sunset'
      ? '#22D3EE'
      : '#38BDF8';

  const floorTex = createDiscoFloorTexture(primaryRingHex, secondaryRingHex, trackTex);
  const floorGridMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.35,
      metalness: 0.3,
    })
  );
  const pedestalRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: primaryRingHex,
      emissive: primaryRingHex,
      emissiveIntensity: 1.85,
      roughness: 0.2,
      metalness: 0.3,
    })
  );
  const pedestalInnerRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: secondaryRingHex,
      emissive: secondaryRingHex,
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.3,
    })
  );

  if (includeStage) {
    const floorDisc = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(2.8, 2.8, 0.05, 56)),
      floorGridMat
    );
    floorDisc.position.y = -0.025;
    floorDisc.receiveShadow = true;
    root.add(floorDisc);

    const pedestalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1A1434',
        roughness: 0.28,
        metalness: 0.58,
      })
    );
    const pedestal = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.72, 0.84, 0.1, 48)),
      pedestalMat
    );
    pedestal.position.y = 0.045;
    pedestal.receiveShadow = true;
    root.add(pedestal);

    const pedestalTopGlass = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.68, 0.7, 0.014, 48)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: '#251D4A',
          roughness: 0.18,
          metalness: 0.7,
        })
      )
    );
    pedestalTopGlass.position.y = 0.095;
    pedestalTopGlass.receiveShadow = true;
    root.add(pedestalTopGlass);

    const pedestalRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.74, 0.02, 16, 60)),
      pedestalRingMat
    );
    pedestalRing.rotation.x = Math.PI / 2;
    pedestalRing.position.y = 0.096;
    root.add(pedestalRing);

    const pedestalInnerRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.62, 0.011, 12, 56)),
      pedestalInnerRingMat
    );
    pedestalInnerRing.rotation.x = Math.PI / 2;
    pedestalInnerRing.position.y = 0.102;
    root.add(pedestalInnerRing);

    // Subtle soft volumetric light cones behind avatar
    const beamLeftMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: createVolumetricBeamTexture(secondaryRingHex, trackTex),
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const beamLeft = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.24, 0.95, 3.6, 28, 1, true)),
      beamLeftMat
    );
    beamLeft.position.set(-0.68, 1.85, -0.35);
    beamLeft.rotation.z = -0.3;
    root.add(beamLeft);

    const beamRightMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: createVolumetricBeamTexture(primaryRingHex, trackTex),
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const beamRight = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.24, 0.95, 3.6, 28, 1, true)),
      beamRightMat
    );
    beamRight.position.set(0.68, 1.85, -0.35);
    beamRight.rotation.z = 0.3;
    root.add(beamRight);
  }

  // Youthful Pixar/Toy Body Proportions (grounded neatly onto pedestal y=0.10)
  const shoulderHalf =
    config.genero === 'chico' ? 0.24 : config.genero === 'chica' ? 0.2 : 0.22;
  const torsoTopR =
    config.genero === 'chico' ? 0.21 : config.genero === 'chica' ? 0.174 : 0.194;
  const torsoBotR =
    config.genero === 'chico' ? 0.185 : config.genero === 'chica' ? 0.178 : 0.184;
  const hipOffsetX = config.genero === 'chica' ? 0.104 : 0.1;

  // Pelvis / Legs + Sleek Court/Skate Toy Sneakers
  const legGeo = trackGeo(new THREE.CapsuleGeometry(0.075, 0.31, 10, 16));
  const calfGeo = trackGeo(new THREE.CapsuleGeometry(0.068, 0.29, 10, 16));

  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * hipOffsetX, 0.92, 0);
    bodyGroup.add(hip);

    const thigh = new THREE.Mesh(legGeo, pantsMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    hip.add(thigh);

    if (config.pantalonId === 'cargo') {
      const pocket = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.042, 0.115, 0.092)),
        pantsMat
      );
      pocket.position.set(side * 0.072, -0.22, 0.012);
      hip.add(pocket);
    } else if (config.pantalonId === 'chandal') {
      const stripe = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.018, 0.31, 0.024)),
        creamStripeMat
      );
      stripe.position.set(side * 0.074, -0.18, 0);
      hip.add(stripe);
    }

    const knee = new THREE.Group();
    knee.position.set(0, -0.365, 0);
    hip.add(knee);

    const shinMat = config.pantalonId === 'falda' ? skinMat : pantsMat;
    const shin = new THREE.Mesh(calfGeo, shinMat);
    shin.position.y = -0.175;
    shin.castShadow = true;
    knee.add(shin);

    // Subtle cuffed jeans hem above sneakers
    if (config.pantalonId !== 'falda') {
      const cuff = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.075, 0.077, 0.04, 18)),
        pantsMat
      );
      cuff.position.y = -0.325;
      knee.add(cuff);
    }

    // Sleek Stylized Skate / Court Toy Sneaker (grounded cleanly at pedestal y=0.10)
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.395, 0.052);
    knee.add(shoeGroup);

    // Clean white midsole + rounded toe sole
    const outsole = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.155, 0.044, 0.255)),
      soleMat
    );
    outsole.position.y = -0.022;
    outsole.castShadow = true;
    shoeGroup.add(outsole);

    const soleFront = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.077, 0.077, 0.044, 20)),
      soleMat
    );
    soleFront.position.set(0, -0.022, 0.115);
    shoeGroup.add(soleFront);

    // Upper body
    const upperHeight = config.zapatillasId === 'retro_high' ? 0.125 : 0.082;
    const upper = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.145, upperHeight, 0.215)),
      shoeMat
    );
    upper.position.set(0, upperHeight / 2 - 0.002, -0.01);
    upper.castShadow = true;
    shoeGroup.add(upper);

    // Rounded toy toe cap (white on skate_black/urban_white, tinted otherwise)
    const toeMat = config.zapatillasId === 'skate_black' ? creamStripeMat : shoeMat;
    const toeCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.074, 18, 14)),
      toeMat
    );
    toeCap.scale.set(0.98, 0.62, 1.08);
    toeCap.position.set(0, 0.018, 0.105);
    toeCap.castShadow = true;
    shoeGroup.add(toeCap);

    // Tongue + white laces
    const tongue = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.036, 0.05, 6, 10)),
      shoeAccentMat
    );
    tongue.position.set(0, upperHeight - 0.008, 0.055);
    tongue.rotation.x = -0.35;
    shoeGroup.add(tongue);

    for (let l = 0; l < 2; l++) {
      const lace = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.09, 0.012, 0.018)),
        creamStripeMat
      );
      lace.position.set(0, 0.068 - l * 0.02, 0.072 + l * 0.028);
      shoeGroup.add(lace);
    }

    // Side sneaker accent stripe
    const sideStripe = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.15, 0.022, 0.105)),
      config.zapatillasId === 'neon_runner' ? soleMat : creamStripeMat
    );
    sideStripe.position.set(0, 0.034, 0.005);
    shoeGroup.add(sideStripe);

    return { hip, knee };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Pelvis / Skirt
  if (config.pantalonId === 'falda') {
    const skirt = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(torsoBotR * 1.02, 0.275, 0.34, 28)),
      pantsMat
    );
    skirt.position.y = 0.85;
    skirt.castShadow = true;
    bodyGroup.add(skirt);
  } else {
    const pelvis = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(torsoBotR, torsoBotR * 0.96, 0.16, 24)),
      pantsMat
    );
    pelvis.position.y = 0.95;
    pelvis.castShadow = true;
    bodyGroup.add(pelvis);
  }

  // Torso Group
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 1.01;
  bodyGroup.add(torsoGroup);

  const chestMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(torsoTopR, torsoBotR, 0.48, 28)),
    clothMat
  );
  chestMesh.position.y = 0.24;
  chestMesh.castShadow = true;
  torsoGroup.add(chestMesh);

  if (config.ropaId === 'camisa_fiesta') {
    const innerTee = new THREE.Mesh(
      trackGeo(
        new THREE.CylinderGeometry(torsoTopR * 0.95, torsoBotR * 0.91, 0.45, 20, 1, false, -0.45, 0.9)
      ),
      accentClothMat
    );
    innerTee.position.set(0, 0.24, 0.016);
    torsoGroup.add(innerTee);
  } else if (config.ropaId === 'sudadera_campus') {
    const hood = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.148, 0.052, 12, 26)),
      accentClothMat
    );
    hood.rotation.x = Math.PI / 2 - 0.18;
    hood.position.set(0, 0.48, -0.03);
    torsoGroup.add(hood);

    const pocket = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.23, 0.125, 0.055)),
      accentClothMat
    );
    pocket.position.set(0, 0.12, torsoBotR * 0.85);
    torsoGroup.add(pocket);

    const dsL = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.008, 0.1, 4, 8)), creamStripeMat);
    dsL.position.set(-0.045, 0.38, torsoTopR * 0.95);
    const dsR = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.008, 0.1, 4, 8)), creamStripeMat);
    dsR.position.set(0.045, 0.38, torsoTopR * 0.95);
    torsoGroup.add(dsL, dsR);
  } else if (isVarsity) {
    // Striped varsity collar
    const collar = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.125, 0.028, 10, 24)),
      accentClothMat
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.485, 0);
    torsoGroup.add(collar);

    const collarStripe = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.132, 0.009, 8, 24)),
      creamStripeMat
    );
    collarStripe.rotation.x = Math.PI / 2;
    collarStripe.position.set(0, 0.49, 0);
    torsoGroup.add(collarStripe);

    // Striped ribbed waist hem
    const hemBand = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(torsoBotR * 1.03, torsoBotR * 1.03, 0.048, 24)),
      accentClothMat
    );
    hemBand.position.y = 0.025;
    torsoGroup.add(hemBand);

    const hemStripe = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(torsoBotR * 1.04, torsoBotR * 1.04, 0.012, 24)),
      creamStripeMat
    );
    hemStripe.position.y = 0.025;
    torsoGroup.add(hemStripe);
  } else if (config.ropaId === 'crop_top') {
    const waistSkin = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(torsoBotR * 0.96, torsoBotR * 0.97, 0.11, 22)),
      skinMat
    );
    waistSkin.position.y = 0.055;
    torsoGroup.add(waistSkin);
  }

  // Neck
  const neck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.068, 0.082, 0.14, 18)),
    skinShadowMat
  );
  neck.position.y = 0.54;
  torsoGroup.add(neck);

  // Arms + Articulated 5-Finger Stylized Toy Hands
  const upperArmGeo = trackGeo(new THREE.CapsuleGeometry(0.058, 0.2, 10, 14));
  const forearmGeo = trackGeo(new THREE.CapsuleGeometry(0.05, 0.19, 10, 14));
  const fingerGeo = trackGeo(new THREE.CapsuleGeometry(0.011, 0.042, 6, 10));
  const hasWristband = config.accesoriosIds.includes('pulsera_fiesta');
  const hasNeonWristband = config.accesoriosIds.includes('pulsera_neon');

  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * shoulderHalf, 0.43, 0);
    torsoGroup.add(shoulder);

    const shoulderSphere = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.068, 16, 14)),
      sleeveMat
    );
    shoulderSphere.castShadow = true;
    shoulder.add(shoulderSphere);

    const upperArm = new THREE.Mesh(upperArmGeo, sleeveMat);
    upperArm.position.y = -0.13;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    // Varsity sleeve patch on left shoulder
    if (side === -1 && isVarsity) {
      const sleevePatch = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.012, 16)),
        accentClothMat
      );
      sleevePatch.rotation.z = Math.PI / 2;
      sleevePatch.position.set(-0.056, -0.09, 0.01);
      shoulder.add(sleevePatch);
    }

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.26, 0);
    shoulder.add(elbow);

    const lowerArmMat =
      isVarsity || config.ropaId === 'sudadera_campus' ? sleeveMat : skinMat;
    const forearm = new THREE.Mesh(forearmGeo, lowerArmMat);
    forearm.position.y = -0.12;
    forearm.castShadow = true;
    elbow.add(forearm);

    if (isVarsity || config.ropaId === 'sudadera_campus') {
      const cuff = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.056, 0.051, 0.042, 16)),
        accentClothMat
      );
      cuff.position.y = -0.205;
      elbow.add(cuff);

      if (isVarsity) {
        const cuffStripe = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.057, 0.054, 0.01, 16)),
          creamStripeMat
        );
        cuffStripe.position.y = -0.205;
        elbow.add(cuffStripe);
      }
    }

    if (side === 1 && (hasWristband || hasNeonWristband)) {
      const bandMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: hasNeonWristband ? '#22D3EE' : '#EC4899',
          emissive: hasNeonWristband ? '#06B6D4' : '#BE185D',
          emissiveIntensity: hasNeonWristband ? 1.5 : 0.5,
          roughness: 0.25,
        })
      );
      const band = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.056, 0.056, 0.03, 16)),
        bandMat
      );
      band.position.y = -0.228;
      elbow.add(band);
    }

    // Stylized Toy Hand (palm + 4 articulated fingers + thumb)
    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.265, 0);
    elbow.add(handGroup);

    const palm = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.044, 16, 14)),
      skinMat
    );
    palm.scale.set(0.95, 1.0, 0.68);
    palm.castShadow = true;
    handGroup.add(palm);

    const makeFinger = (ox: number, oy: number, oz: number, scaleY = 1) => {
      const fg = new THREE.Group();
      fg.position.set(ox, oy, oz);
      const mesh = new THREE.Mesh(fingerGeo, skinMat);
      mesh.position.y = -0.025 * scaleY;
      mesh.scale.y = scaleY;
      fg.add(mesh);
      handGroup.add(fg);
      return fg;
    };

    const index = makeFinger(side * 0.024, -0.032, 0.012, 1.0);
    const middle = makeFinger(side * 0.006, -0.036, 0.014, 1.08);
    const ring = makeFinger(-side * 0.012, -0.034, 0.01, 0.96);
    const pinky = makeFinger(-side * 0.028, -0.028, 0.004, 0.82);

    const thumb = new THREE.Group();
    thumb.position.set(-side * 0.038, -0.008, 0.018);
    const thumbMesh = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.013, 0.028, 6, 10)),
      skinMat
    );
    thumbMesh.position.y = -0.016;
    thumb.add(thumbMesh);
    thumb.rotation.z = -side * 0.45;
    handGroup.add(thumb);

    return {
      shoulder,
      elbow,
      fingers: { index, middle, ring, pinky, thumb },
    };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Prop: Glowing Cocktail Glass
  const propGlass = new THREE.Group();
  propGlass.position.set(0, -0.31, 0.075);
  propGlass.visible = false;
  rightArm.elbow.add(propGlass);
  const glassStem = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.009, 0.012, 0.09, 10)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.15, metalness: 0.7 }))
  );
  const glassCup = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.068, 0.1, 18, 1, true)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FDE047',
        emissive: '#F59E0B',
        emissiveIntensity: 0.75,
        roughness: 0.15,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      })
    )
  );
  glassCup.rotation.x = Math.PI;
  glassCup.position.y = 0.085;
  propGlass.add(glassStem, glassCup);

  // Prop: Selfie Smartphone + Flash
  const propPhone = new THREE.Group();
  propPhone.position.set(0, -0.32, 0.06);
  propPhone.visible = false;
  rightArm.elbow.add(propPhone);
  const phoneBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.088, 0.16, 0.015)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.25, metalness: 0.75 }))
  );
  const phoneScreen = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.076, 0.144)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#38BDF8',
        emissive: '#0EA5E9',
        emissiveIntensity: 0.9,
      })
    )
  );
  phoneScreen.position.z = 0.008;
  const propFlash = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.025, 12, 10)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        emissive: '#FFFFFF',
        emissiveIntensity: 2.5,
        transparent: true,
        opacity: 0,
      })
    )
  );
  propFlash.position.set(0.022, 0.052, -0.015);
  propPhone.add(phoneBody, phoneScreen, propFlash);

  // Sculpted Pixar / Disney Vinyl-Toy Head
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.905;
  torsoGroup.add(headGroup);

  const headMesh = new THREE.Mesh(
    createSculptedHeadGeometry(config.cabezaTipo, trackGeo),
    skinMat
  );
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Soft cheek blush
  const cheekL = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.05, 12, 10)), blushMat);
  cheekL.scale.set(1.25, 0.75, 0.35);
  cheekL.position.set(-0.175, -0.055, 0.255);
  const cheekR = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.05, 12, 10)), blushMat);
  cheekR.scale.set(1.25, 0.75, 0.35);
  cheekR.position.set(0.175, -0.055, 0.255);
  headGroup.add(cheekL, cheekR);

  // Cupped Ears + Inner Concha + Earrings
  const earGeo = trackGeo(new THREE.SphereGeometry(0.062, 16, 14));
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.scale.set(0.5, 1.08, 0.72);
  earL.position.set(-0.325, -0.025, -0.01);
  const earR = new THREE.Mesh(earGeo, skinMat);
  earR.scale.set(0.5, 1.08, 0.72);
  earR.position.set(0.325, -0.025, -0.01);
  headGroup.add(earL, earR);

  const earInnerL = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 10, 10)), skinShadowMat);
  earInnerL.scale.set(0.35, 0.85, 0.55);
  earInnerL.position.set(-0.338, -0.025, 0.0);
  const earInnerR = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.032, 10, 10)), skinShadowMat);
  earInnerR.scale.set(0.35, 0.85, 0.55);
  earInnerR.position.set(0.338, -0.025, 0.0);
  headGroup.add(earInnerL, earInnerR);

  if (config.accesoriosIds.includes('pendientes_aro')) {
    const hoopMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.92, roughness: 0.16 })
    );
    const hoopGeo = trackGeo(new THREE.TorusGeometry(0.026, 0.005, 8, 18));
    const hL = new THREE.Mesh(hoopGeo, hoopMat);
    hL.rotation.y = Math.PI / 2;
    hL.position.set(-0.334, -0.088, 0.0);
    const hR = new THREE.Mesh(hoopGeo, hoopMat);
    hR.rotation.y = Math.PI / 2;
    hR.position.set(0.334, -0.088, 0.0);
    headGroup.add(hL, hR);
  }
  if (config.accesoriosIds.includes('pendientes_estrella')) {
    const starMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FBBF24',
        emissive: '#F59E0B',
        emissiveIntensity: 0.55,
        metalness: 0.85,
        roughness: 0.18,
      })
    );
    const starMesh = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.022)), starMat);
    starMesh.position.set(-0.334, -0.088, 0.004);
    headGroup.add(starMesh);
  }

  // Sculpted Pixar Button Nose (bridge + rounded soft tip)
  const noseBridge = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.02, 0.038, 8, 12)),
    skinMat
  );
  noseBridge.position.set(0, -0.015, 0.312);
  noseBridge.rotation.x = -0.35;
  const noseTip = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.032, 16, 14)),
    skinShadowMat
  );
  noseTip.scale.set(1.15, 0.78, 0.95);
  noseTip.position.set(0, -0.042, 0.328);
  headGroup.add(noseBridge, noseTip);

  // Expressive Pixar Eyes + Curved Upper Eyelash Rim + Radial Iris Texture
  const scleraMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      roughness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    })
  );
  const irisTex = createIrisTexture(config.ojosColor, trackTex);
  const irisMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: irisTex,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    })
  );
  const lashMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: adjustColorHex(config.peloColor, 0.45),
      roughness: 0.45,
    })
  );
  const catchlightMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#FFFFFF' })
  );

  const lowerLidGeom = trackGeo(
    new THREE.SphereGeometry(0.0555, 18, 12, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52)
  );
  const eyeOpenLidRot =
    config.ojosTipo === 'sparkle'
      ? -Math.PI * 0.52
      : config.ojosTipo === 'chill'
      ? -Math.PI * 0.14
      : config.ojosTipo === 'cool'
      ? -Math.PI * 0.22
      : config.ojosTipo === 'almond'
      ? -Math.PI * 0.36
      : -Math.PI * 0.44;

  const buildEye = (side: -1 | 1) => {
    const eyeRoot = new THREE.Group();
    eyeRoot.position.set(side * 0.108, 0.026, 0.278);
    eyeRoot.rotation.y = side * 0.12;

    if (config.ojosTipo === 'sparkle') {
      eyeRoot.scale.set(1.16, 1.28, 1.05);
    } else if (config.ojosTipo === 'happy') {
      eyeRoot.scale.set(1.08, 0.96, 1.0);
      eyeRoot.rotation.z = side * 0.08;
    } else if (config.ojosTipo === 'almond') {
      eyeRoot.scale.set(1.24, 0.80, 1.0);
      eyeRoot.rotation.z = side * 0.22;
    } else if (config.ojosTipo === 'chill') {
      eyeRoot.scale.set(1.06, 0.90, 1.0);
      eyeRoot.rotation.z = -side * 0.06;
    } else if (config.ojosTipo === 'cool') {
      eyeRoot.scale.set(1.14, 0.72, 1.0);
      eyeRoot.rotation.z = side * 0.10;
    }

    headGroup.add(eyeRoot);

    const sclera = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.05, 22, 18)),
      scleraMat
    );
    if (config.ojosTipo === 'sparkle') {
      sclera.scale.set(1.04, 1.12, 0.58);
    } else if (config.ojosTipo === 'happy') {
      sclera.scale.set(1.05, 0.94, 0.56);
    } else if (config.ojosTipo === 'almond') {
      sclera.scale.set(1.12, 0.88, 0.56);
    } else if (config.ojosTipo === 'chill') {
      sclera.scale.set(1.04, 0.96, 0.56);
    } else if (config.ojosTipo === 'cool') {
      sclera.scale.set(1.06, 0.88, 0.56);
    } else {
      sclera.scale.set(1.0, 1.05, 0.56);
    }
    eyeRoot.add(sclera);

    const pupilGroup = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(0.032, 24)),
      irisMat
    );
    pupilGroup.position.set(0, 0, 0.0295);
    if (config.ojosTipo === 'sparkle') {
      pupilGroup.scale.set(1.18, 1.18, 1.0);
    } else if (config.ojosTipo === 'happy') {
      pupilGroup.scale.set(1.04, 1.04, 1.0);
      pupilGroup.position.y = 0.004;
    } else if (config.ojosTipo === 'almond') {
      pupilGroup.scale.set(0.88, 1.02, 1.0);
    } else if (config.ojosTipo === 'chill') {
      pupilGroup.scale.set(0.98, 0.98, 1.0);
      pupilGroup.position.y = -0.003;
    } else if (config.ojosTipo === 'cool') {
      pupilGroup.scale.set(0.90, 0.90, 1.0);
    }
    eyeRoot.add(pupilGroup);

    const glintMain = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(config.ojosTipo === 'sparkle' ? 0.01 : 0.0085, 10, 10)),
      catchlightMat
    );
    glintMain.scale.z = 0.45;
    glintMain.position.set(0.011, 0.012, 0.004);
    pupilGroup.add(glintMain);

    const glintSub = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.0045, 8, 8)),
      catchlightMat
    );
    glintSub.scale.z = 0.45;
    glintSub.position.set(-0.009, -0.009, 0.004);
    pupilGroup.add(glintSub);

    if (config.ojosTipo === 'sparkle') {
      const glintStar = new THREE.Mesh(
        trackGeo(new THREE.OctahedronGeometry(0.0072, 0)),
        catchlightMat
      );
      glintStar.scale.set(1.1, 1.1, 0.35);
      glintStar.position.set(-0.011, 0.013, 0.0045);
      pupilGroup.add(glintStar);
    }

    // Dark curved upper eyelash arch shaped per eye type
    const lashPts: [number, number, number][] =
      config.ojosTipo === 'chill'
        ? [
            [-0.052, 0.014, 0.014],
            [-0.018, 0.025, 0.028],
            [0.018, 0.025, 0.028],
            [0.052, 0.014, 0.014],
          ]
        : config.ojosTipo === 'almond'
        ? [
            [-side * 0.048, 0.012, 0.012],
            [-side * 0.018, 0.036, 0.024],
            [side * 0.024, 0.038, 0.022],
            [side * 0.06, 0.022, 0.006],
          ]
        : [
            [-0.048, 0.014, 0.01],
            [-0.022, 0.042, 0.022],
            [0.022, 0.042, 0.022],
            [0.048, 0.014, 0.01],
          ];
    const lashBaseR = config.ojosTipo === 'almond' || config.ojosTipo === 'chill' ? 0.0065 : 0.0055;
    const lashRim = new THREE.Mesh(
      createTaperedHairLock(lashPts, lashBaseR, 0.0045, trackGeo, 12, 8),
      lashMat
    );
    eyeRoot.add(lashRim);

    const eyelid = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.054, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52)),
      skinMat
    );
    eyelid.scale.set(1.06, 1.06, 0.63);
    eyelid.rotation.x = eyeOpenLidRot;
    eyeRoot.add(eyelid);

    if (config.ojosTipo === 'happy' || config.ojosTipo === 'cool') {
      const lowerLid = new THREE.Mesh(lowerLidGeom, skinMat);
      lowerLid.scale.set(1.06, 0.95, 0.64);
      lowerLid.rotation.x = config.ojosTipo === 'happy' ? Math.PI * 0.30 : Math.PI * 0.25;
      eyeRoot.add(lowerLid);
    }

    return { pupil: pupilGroup, eyelid };
  };

  const eyeL = buildEye(-1);
  const eyeR = buildEye(1);

  // Curved Tapered Pixar Eyebrows
  const browThickness = config.cejasTipo === 'thick' ? 0.0155 : config.cejasTipo === 'relaxed' ? 0.0095 : 0.0125;
  const browArchY = config.cejasTipo === 'arched' ? 0.024 : config.cejasTipo === 'relaxed' ? 0.008 : 0.016;
  const buildCurvedBrow = (side: -1 | 1) => {
    const geo = createTaperedHairLock(
      [
        [-side * 0.048, 0.0, 0.01],
        [0, browArchY, 0.022],
        [side * 0.046, -0.006, 0.004],
      ],
      browThickness,
      browThickness * 0.55,
      trackGeo,
      12,
      8
    );
    const mesh = new THREE.Mesh(geo, browMat);
    mesh.position.set(side * 0.108, 0.108, 0.285);
    mesh.rotation.y = side * 0.14;
    return mesh;
  };
  const browL = buildCurvedBrow(-1);
  const browR = buildCurvedBrow(1);
  headGroup.add(browL, browR);

  // Warm Natural Smile / Lips
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.128, 0.292);
  headGroup.add(mouthGroup);

  if (config.bocaTipo === 'grin') {
    const cavityMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6E1D24', roughness: 0.45 }));
    const upperSmile = new THREE.Mesh(
      createTaperedHairLock(
        [
          [-0.056, 0.008, -0.006],
          [0, -0.018, 0.014],
          [0.056, 0.008, -0.006],
        ],
        0.01,
        0.006,
        trackGeo,
        12,
        8
      ),
      lipMat
    );
    const teeth = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.072, 0.02, 0.014)),
      scleraMat
    );
    teeth.position.set(0, -0.004, 0.005);
    const cavity = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.078, 0.024, 0.01)),
      cavityMat
    );
    cavity.position.set(0, -0.008, 0.0);
    mouthGroup.add(cavity, teeth, upperSmile);
  } else if (config.bocaTipo === 'neutral') {
    const line = new THREE.Mesh(
      createTaperedHairLock(
        [
          [-0.042, 0, 0],
          [0, 0.002, 0.008],
          [0.042, 0, 0],
        ],
        0.008,
        0.006,
        trackGeo,
        10,
        8
      ),
      lipMat
    );
    mouthGroup.add(line);
  } else {
    const curveDrop = config.bocaTipo === 'smirk' ? -0.004 : -0.015;
    const rightCornerY = config.bocaTipo === 'smirk' ? 0.016 : 0.01;
    const smileCurve = new THREE.Mesh(
      createTaperedHairLock(
        [
          [-0.052, 0.009, -0.008],
          [0, curveDrop, 0.014],
          [0.052, rightCornerY, -0.008],
        ],
        0.0095,
        0.006,
        trackGeo,
        14,
        8
      ),
      lipMat
    );
    mouthGroup.add(smileCurve);
  }

  // Facial Hair
  if (config.barbaTipo !== 'none') {
    const beardMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: adjustColorHex(config.peloColor, 0.8),
        roughness: 0.72,
        transparent: config.barbaTipo === 'stubble',
        opacity: config.barbaTipo === 'stubble' ? 0.42 : 0.95,
      })
    );
    if (config.barbaTipo === 'goatee') {
      const goatee = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.082, 16, 12)),
        beardMat
      );
      goatee.scale.set(0.95, 1.05, 0.65);
      goatee.position.set(0, -0.225, 0.225);
      headGroup.add(goatee);
    } else {
      const jawBeard = new THREE.Mesh(
        trackGeo(
          new THREE.SphereGeometry(0.312, 26, 18, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44)
        ),
        beardMat
      );
      jawBeard.scale.set(0.96, 1.02, 0.97);
      jawBeard.position.y = -0.018;
      headGroup.add(jawBeard);
    }
  }

  // Sculpted Organic 3D Toy Hairstyles (hairline clearly above eyebrows & glasses)
  let ponytailGroup: THREE.Group | null = null;
  if (config.peloId !== 'bald') {
    if (config.peloId === 'buzz') {
      const cap = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.333, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.43)),
        hairMat
      );
      cap.rotation.x = -0.22;
      cap.position.set(0, 0.048, -0.02);
      headGroup.add(cap);
    } else if (config.peloId === 'curly') {
      const crown = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.338, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.43)),
        hairMat
      );
      crown.rotation.x = -0.22;
      crown.position.set(0, 0.048, -0.02);
      headGroup.add(crown);
      const puffPositions: [number, number, number, number][] = [
        [0, 0.36, 0.03, 0.142],
        [-0.185, 0.318, 0.085, 0.132],
        [0.185, 0.318, 0.085, 0.132],
        [-0.288, 0.195, -0.025, 0.122],
        [0.288, 0.195, -0.025, 0.122],
        [-0.15, 0.275, -0.21, 0.145],
        [0.15, 0.275, -0.21, 0.145],
        [0, 0.225, -0.29, 0.155],
      ];
      for (const [x, y, z, r] of puffPositions) {
        const puff = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(r, 16, 14)), hairMat);
        puff.position.set(x, y, z);
        puff.castShadow = true;
        headGroup.add(puff);
      }
    } else {
      // Sculpted base hair cap sitting high above eyebrows (front edge >= y 0.19)
      const scalp = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.34, 30, 22, 0, Math.PI * 2, 0, Math.PI * 0.44)),
        hairMat
      );
      scalp.rotation.x = -0.24;
      scalp.position.set(0, 0.052, -0.026);
      scalp.castShadow = true;
      headGroup.add(scalp);

      // Subtle sideburns framing ears cleanly (kept behind temples)
      const sideburnL = new THREE.Mesh(
        createTaperedHairLock(
          [
            [-0.312, 0.175, 0.035],
            [-0.324, 0.085, 0.055],
            [-0.312, 0.0, 0.045],
          ],
          0.032,
          0.012,
          trackGeo
        ),
        hairMat
      );
      const sideburnR = new THREE.Mesh(
        createTaperedHairLock(
          [
            [0.312, 0.175, 0.035],
            [0.324, 0.085, 0.055],
            [0.312, 0.0, 0.045],
          ],
          0.032,
          0.012,
          trackGeo
        ),
        hairMat
      );
      headGroup.add(sideburnL, sideburnR);

      if (config.peloId === 'spiky' || config.peloId === 'short') {
        // Textured Pixar quiff / swoop locks sweeping upward cleanly above forehead
        const quiffLocks: Array<{ pts: [number, number, number][]; r0: number; r1: number }> = [
          {
            pts: [
              [-0.08, 0.28, -0.06],
              [-0.04, 0.42, 0.10],
              [0.08, 0.37, 0.25],
              [0.18, 0.25, 0.25],
            ],
            r0: 0.092,
            r1: 0.024,
          },
          {
            pts: [
              [0.02, 0.31, -0.04],
              [0.05, 0.46, 0.07],
              [0.01, 0.41, 0.22],
              [-0.07, 0.27, 0.27],
            ],
            r0: 0.085,
            r1: 0.02,
          },
          {
            pts: [
              [-0.16, 0.26, 0.01],
              [-0.19, 0.38, 0.11],
              [-0.17, 0.31, 0.22],
              [-0.22, 0.21, 0.18],
            ],
            r0: 0.076,
            r1: 0.02,
          },
          {
            pts: [
              [0.14, 0.26, 0.01],
              [0.20, 0.38, 0.10],
              [0.24, 0.29, 0.20],
              [0.27, 0.19, 0.14],
            ],
            r0: 0.074,
            r1: 0.02,
          },
          {
            pts: [
              [-0.04, 0.32, -0.14],
              [0.0, 0.43, -0.02],
              [0.06, 0.41, 0.12],
            ],
            r0: 0.088,
            r1: 0.032,
          },
        ];
        const count = config.peloId === 'short' ? 3 : quiffLocks.length;
        for (let i = 0; i < count; i++) {
          const lock = quiffLocks[i];
          const mesh = new THREE.Mesh(
            createTaperedHairLock(lock.pts, lock.r0, lock.r1, trackGeo),
            hairMat
          );
          mesh.castShadow = true;
          headGroup.add(mesh);
        }
      } else if (config.peloId === 'side' || config.peloId === 'parted' || config.peloId === 'wolfcut') {
        const lockL = new THREE.Mesh(
          createTaperedHairLock(
            [
              [-0.03, 0.36, 0.03],
              [-0.17, 0.31, 0.18],
              [-0.26, 0.19, 0.17],
            ],
            0.082,
            0.024,
            trackGeo
          ),
          hairMat
        );
        const lockR = new THREE.Mesh(
          createTaperedHairLock(
            [
              [0.03, 0.36, 0.03],
              [0.17, 0.31, 0.18],
              [0.26, 0.19, 0.17],
            ],
            0.082,
            0.024,
            trackGeo
          ),
          hairMat
        );
        headGroup.add(lockL, lockR);

        if (config.peloId === 'side') {
          const swoop = new THREE.Mesh(
            createTaperedHairLock(
              [
                [-0.12, 0.35, 0.08],
                [0.03, 0.31, 0.22],
                [0.20, 0.22, 0.20],
              ],
              0.072,
              0.02,
              trackGeo
            ),
            hairMat
          );
          headGroup.add(swoop);
        }

        if (config.peloId === 'wolfcut') {
          const backLayer = new THREE.Mesh(
            trackGeo(
              new THREE.CylinderGeometry(0.34, 0.39, 0.36, 24, 1, false, Math.PI * 0.55, Math.PI * 0.9)
            ),
            hairMat
          );
          backLayer.position.set(0, -0.09, -0.04);
          headGroup.add(backLayer);
        }
      } else if (config.peloId === 'bob' || config.peloId === 'long') {
        const hairLength = config.peloId === 'long' ? 0.56 : 0.34;
        const backCurtain = new THREE.Mesh(
          trackGeo(
            new THREE.CylinderGeometry(0.35, 0.38, hairLength, 26, 1, false, Math.PI * 0.45, Math.PI * 1.1)
          ),
          hairMat
        );
        backCurtain.position.set(0, 0.06 - hairLength / 2, -0.02);
        backCurtain.castShadow = true;
        headGroup.add(backCurtain);
      } else if (config.peloId === 'ponytail') {
        ponytailGroup = new THREE.Group();
        ponytailGroup.position.set(0, 0.19, -0.34);
        headGroup.add(ponytailGroup);
        const band = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(0.068, 0.018, 10, 20)),
          trackMat(new THREE.MeshStandardMaterial({ color: '#EC4899', roughness: 0.35 }))
        );
        const tail = new THREE.Mesh(
          createTaperedHairLock(
            [
              [0, 0, 0],
              [0, -0.1, -0.14],
              [0, -0.32, -0.1],
            ],
            0.095,
            0.024,
            trackGeo
          ),
          hairMat
        );
        tail.castShadow = true;
        ponytailGroup.add(band, tail);
      } else if (config.peloId === 'bun') {
        const bunMesh = new THREE.Mesh(
          trackGeo(new THREE.SphereGeometry(0.148, 20, 16)),
          hairMat
        );
        bunMesh.position.set(0, 0.39, -0.13);
        bunMesh.castShadow = true;
        headGroup.add(bunMesh);
      }
    }
  }

  // Head Accessories (Caps)
  if (config.accesoriosIds.includes('gorra_uca')) {
    const capMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#2563EB', roughness: 0.55 })
    );
    const dome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.356, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.46)),
      capMat
    );
    dome.position.y = 0.06;
    dome.rotation.x = -0.14;
    const brim = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.33, 0.33, 0.024, 22, 1, false, -0.7, 1.4)),
      capMat
    );
    brim.position.set(0, 0.145, 0.145);
    brim.rotation.x = 0.14;
    headGroup.add(dome, brim);
  } else if (config.accesoriosIds.includes('gorro_pescador')) {
    const bucketMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#18181B', roughness: 0.7 })
    );
    const crown = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.32, 0.355, 0.18, 26)),
      bucketMat
    );
    crown.position.y = 0.245;
    const brim = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.35, 0.46, 0.08, 26, 1, true)),
      bucketMat
    );
    brim.position.y = 0.14;
    headGroup.add(crown, brim);
  }

  // Glasses Accessories (Rounded Dark / Metal Toy Frames sitting cleanly over eyes)
  const hasSun = config.accesoriosIds.includes('gafas_sol');
  const hasRoundGlasses = config.accesoriosIds.includes('gafas_redondas');
  if (hasSun || hasRoundGlasses) {
    const frameMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: hasSun ? '#18181B' : '#27272A',
        metalness: hasSun ? 0.3 : 0.25,
        roughness: 0.22,
        clearcoat: 0.85,
      })
    );
    const lensMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: hasSun ? '#09090B' : '#E0F2FE',
        roughness: 0.08,
        metalness: hasSun ? 0.55 : 0.08,
        clearcoat: 1.0,
        transparent: true,
        opacity: hasSun ? 0.9 : 0.1,
      })
    );
    const glassesGroup = new THREE.Group();
    glassesGroup.position.set(0, 0.028, 0.325);
    headGroup.add(glassesGroup);

    if (hasSun) {
      const lLens = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.118, 0.076, 0.018)), lensMat);
      lLens.position.x = -0.108;
      const rLens = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.118, 0.076, 0.018)), lensMat);
      rLens.position.x = 0.108;
      const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.095, 0.016, 0.016)), frameMat);
      bridge.position.y = 0.016;
      glassesGroup.add(lLens, rLens, bridge);
    } else {
      const ringGeo = trackGeo(new THREE.TorusGeometry(0.062, 0.0085, 10, 26));
      const lRim = new THREE.Mesh(ringGeo, frameMat);
      lRim.position.x = -0.108;
      lRim.rotation.y = -0.12;
      const rRim = new THREE.Mesh(ringGeo, frameMat);
      rRim.position.x = 0.108;
      rRim.rotation.y = 0.12;
      const lensDiskGeo = trackGeo(new THREE.CircleGeometry(0.056, 22));
      const lDisk = new THREE.Mesh(lensDiskGeo, lensMat);
      lDisk.position.x = -0.108;
      lDisk.rotation.y = -0.12;
      const rDisk = new THREE.Mesh(lensDiskGeo, lensMat);
      rDisk.position.x = 0.108;
      rDisk.rotation.y = 0.12;
      const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.092, 0.012, 0.012)), frameMat);
      bridge.position.set(0, 0.012, 0.008);
      glassesGroup.add(lRim, rRim, lDisk, rDisk, bridge);
    }
  }

  // Prop: DJ Headphones
  const propHeadphones = new THREE.Group();
  propHeadphones.visible = false;
  headGroup.add(propHeadphones);
  const hpBandMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.32, metalness: 0.55 })
  );
  const hpGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#22D3EE',
      emissive: '#06B6D4',
      emissiveIntensity: 1.6,
      roughness: 0.2,
    })
  );
  const hpBand = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.365, 0.025, 10, 28, Math.PI)),
    hpBandMat
  );
  hpBand.position.y = 0.03;
  const cupGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.055, 18));
  const cupL = new THREE.Mesh(cupGeo, hpBandMat);
  cupL.rotation.z = Math.PI / 2;
  cupL.position.set(-0.365, 0.01, 0);
  const cupLGlow = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.078, 0.011, 8, 20)),
    hpGlowMat
  );
  cupLGlow.rotation.y = Math.PI / 2;
  cupLGlow.position.set(-0.395, 0.01, 0);

  const cupR = new THREE.Mesh(cupGeo, hpBandMat);
  cupR.rotation.z = Math.PI / 2;
  cupR.position.set(0.365, 0.01, 0);
  const cupRGlow = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.078, 0.011, 8, 20)),
    hpGlowMat
  );
  cupRGlow.rotation.y = Math.PI / 2;
  cupRGlow.position.set(0.395, 0.01, 0);
  propHeadphones.add(hpBand, cupL, cupLGlow, cupR, cupRGlow);

  // Prop: 3D Confetti Particles
  const confettiGroup = new THREE.Group();
  confettiGroup.visible = false;
  root.add(confettiGroup);
  const confettiColors = ['#FB7185', '#F59E0B', '#34D399', '#3B82F6', '#A855F7', '#22D3EE'];
  const confettiGeo = trackGeo(new THREE.PlaneGeometry(0.068, 0.042));
  const confettiMats = confettiColors.map((c) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: c,
        emissive: c,
        emissiveIntensity: 0.55,
        roughness: 0.3,
        side: THREE.DoubleSide,
      })
    )
  );
  const confettiPieces: ConfettiPieceState[] = [];
  for (let i = 0; i < 40; i++) {
    const mesh = new THREE.Mesh(confettiGeo, confettiMats[i % confettiMats.length]);
    const angle = (i / 40) * Math.PI * 2;
    const radius = 0.25 + (i % 5) * 0.15;
    const piece: ConfettiPieceState = {
      mesh,
      x: Math.cos(angle) * radius,
      y: 0.7 + ((i * 37) % 180) / 100,
      z: Math.sin(angle) * radius,
      vx: Math.cos(angle) * 0.18,
      vy: -(0.55 + (i % 4) * 0.14),
      vz: Math.sin(angle) * 0.18,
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
    pupilL: eyeL.pupil,
    pupilR: eyeR.pupil,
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
  for (const g of rig.disposables.geometries) {
    g.dispose();
  }
  for (const m of rig.disposables.materials) {
    m.dispose();
  }
  for (const t of rig.disposables.textures) {
    t.dispose();
  }
}

export interface AnimationRuntimeState {
  elapsed: number;
  blinkTimer: number;
  nextBlinkAt: number;
  blinkAmount: number;
  glanceTimer: number;
  nextGlanceAt: number;
  glanceX: number;
  approvalTimer: number;
  lastReactionNonce: number;
}

export function createAnimationRuntimeState(): AnimationRuntimeState {
  return {
    elapsed: 0,
    blinkTimer: 0,
    nextBlinkAt: 2.4 + Math.random() * 2.2,
    blinkAmount: 0,
    glanceTimer: 0,
    nextGlanceAt: 2.0 + Math.random() * 2.5,
    glanceX: 0,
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
  celebrateBurst: boolean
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

  // Random natural blinking every 3–5 seconds
  state.blinkTimer += dt;
  let targetBlink = 0;
  if (state.blinkTimer >= state.nextBlinkAt) {
    const over = state.blinkTimer - state.nextBlinkAt;
    if (over < 0.14) {
      targetBlink = Math.sin((over / 0.14) * Math.PI);
    } else {
      state.blinkTimer = 0;
      state.nextBlinkAt = 3.0 + Math.random() * 2.1;
    }
  }
  state.blinkAmount = THREE.MathUtils.damp(state.blinkAmount, targetBlink, 28, dt);
  const lidClosedRot = Math.PI * 0.12;
  const lidOpenRot = rig.eyeOpenLidRot;
  const lidRot = THREE.MathUtils.lerp(lidOpenRot, lidClosedRot, state.blinkAmount);
  rig.eyelidL.rotation.x = lidRot;
  rig.eyelidR.rotation.x = lidRot;

  // Natural subtle eye glance
  state.glanceTimer += dt;
  if (state.glanceTimer >= state.nextGlanceAt) {
    state.glanceTimer = 0;
    state.nextGlanceAt = 2.2 + Math.random() * 2.8;
    const choices = [-0.006, 0, 0, 0.006];
    state.glanceX = choices[Math.floor(Math.random() * choices.length)];
  }
  rig.pupilL.position.x = THREE.MathUtils.damp(rig.pupilL.position.x, state.glanceX, 8, dt);
  rig.pupilR.position.x = THREE.MathUtils.damp(rig.pupilR.position.x, state.glanceX, 8, dt);

  rig.pedestalInnerRingMat.emissiveIntensity = 1.3 + Math.sin(t * 2.2) * 0.22;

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

  let bodyY = 0;
  let bodyRotY = Math.sin(t * 0.85) * 0.03;
  let torsoRotX = 0.02 + Math.sin(t * 2.0) * 0.012;
  let torsoRotZ = Math.sin(t * 1.0) * 0.02;
  let headRotX = Math.sin(t * 1.3) * 0.025;
  let headRotY = Math.sin(t * 0.75) * 0.05;
  let headRotZ = Math.sin(t * 1.0) * 0.025;

  let lShX = 0.06;
  let lShZ = -0.18 - Math.sin(t * 2.0) * 0.015;
  let lElX = -0.22;
  let rShX = 0.06;
  let rShZ = 0.18 + Math.sin(t * 2.0) * 0.015;
  let rElX = -0.22;
  let rElZ = 0;

  let lHipX = 0;
  let lKneeX = 0;
  let rHipX = 0;
  let rKneeX = 0;
  let smileScale = 1 + Math.max(0, Math.sin(t * 0.55)) * 0.06;

  // Finger curl targets (0 = open straight, 1.3 = curled fist)
  let rIdxCurl = 0.35;
  let rMidCurl = 0.35;
  let rRingCurl = 0.4;
  let rPinkyCurl = 0.45;
  let rIdxSpread = 0;
  let rMidSpread = 0;

  if (gesture === 'saludar') {
    rShX = -0.35;
    rShZ = 2.35 + Math.sin(t * 6.2) * 0.22;
    rElX = -0.35;
    rElZ = Math.sin(t * 6.2) * 0.2;
    lShZ = -0.22;
    headRotZ = -0.07;
    smileScale = 1.12;
    rIdxCurl = 0.05;
    rMidCurl = 0.05;
    rRingCurl = 0.08;
    rPinkyCurl = 0.1;
  } else if (gesture === 'victoria') {
    // Classic cool campus Victory pose matching the reference character!
    rShX = -0.68;
    rShZ = 1.92 + Math.sin(t * 2.4) * 0.05;
    rElX = -0.82;
    lShX = 0.16;
    lShZ = -0.42;
    lElX = -0.95;
    bodyY = Math.sin(t * 2.4) * 0.015;
    headRotZ = 0.06;
    smileScale = 1.1;
    // Crisp Peace/Victory V fingers!
    rIdxCurl = 0.02;
    rMidCurl = 0.02;
    rRingCurl = 1.35;
    rPinkyCurl = 1.4;
    rIdxSpread = 0.22;
    rMidSpread = -0.22;
  } else if (gesture === 'brazos_cruzados') {
    lShX = -0.82;
    lShZ = 0.36;
    lElX = -1.45;
    rShX = -0.88;
    rShZ = -0.36;
    rElX = -1.42;
    torsoRotX = -0.04;
    headRotY = -0.1 + Math.sin(t * 0.8) * 0.04;
  } else if (gesture === 'brindis') {
    rShX = -1.15 + Math.sin(t * 2.6) * 0.08;
    rShZ = 0.45;
    rElX = -0.75 + Math.sin(t * 2.6) * 0.1;
    lShZ = -0.28;
    lElX = -0.35;
    torsoRotZ = Math.sin(t * 2.0) * 0.04;
    smileScale = 1.12;
    rIdxCurl = 1.1;
    rMidCurl = 1.15;
    rRingCurl = 1.2;
    rPinkyCurl = 1.25;
  } else if (gesture === 'selfie') {
    rShX = -1.48;
    rShZ = 0.35;
    rElX = -0.45;
    lShX = 0.08;
    lShZ = -0.48;
    lElX = -1.0;
    headRotY = 0.14;
    headRotZ = -0.1;
    bodyRotY = 0.12;
    smileScale = 1.14;
    rIdxCurl = 1.0;
    rMidCurl = 1.1;
    rRingCurl = 1.15;
    rPinkyCurl = 1.2;
    const flashPhase = t % 2.8;
    const flashMat = rig.propFlash.material as THREE.MeshStandardMaterial;
    flashMat.opacity = flashPhase < 0.16 ? Math.sin((flashPhase / 0.16) * Math.PI) : 0;
  } else if (gesture === 'perreo') {
    const beat = t * 6.8;
    bodyY = -0.05 + Math.abs(Math.sin(beat)) * 0.07;
    bodyRotY = Math.sin(beat * 0.5) * 0.3;
    torsoRotX = 0.15 + Math.sin(beat) * 0.07;
    torsoRotZ = Math.sin(beat * 0.5) * 0.15;
    lHipX = -0.22 - Math.sin(beat) * 0.11;
    lKneeX = 0.32 + Math.sin(beat) * 0.16;
    rHipX = -0.22 - Math.sin(beat) * 0.11;
    rKneeX = 0.32 + Math.sin(beat) * 0.16;
    lShX = -0.55 + Math.sin(beat) * 0.24;
    lShZ = -0.48;
    lElX = -0.95;
    rShX = -0.55 - Math.sin(beat) * 0.24;
    rShZ = 0.48;
    rElX = -0.95;
    headRotX = -0.09 + Math.sin(beat) * 0.07;
  } else if (gesture === 'dj_drop') {
    const dropBeat = t * 7.2;
    bodyY = Math.abs(Math.sin(dropBeat)) * 0.04;
    torsoRotX = 0.08 + Math.sin(dropBeat) * 0.05;
    lShX = -0.7;
    lShZ = -1.35;
    lElX = -1.85;
    rShX = -0.95 + Math.sin(dropBeat) * 0.25;
    rShZ = 1.65 + Math.sin(dropBeat) * 0.28;
    rElX = -0.65;
    headRotX = 0.06 + Math.sin(dropBeat) * 0.12;
    headRotY = -0.12;
    rig.pedestalRingMat.emissiveIntensity = 1.5 + Math.abs(Math.sin(dropBeat)) * 1.25;
  } else if (gesture === 'confeti') {
    const partyBeat = t * 5.2;
    bodyY = Math.max(0, Math.sin(partyBeat)) * 0.12;
    bodyRotY = Math.sin(t * 1.5) * 0.22;
    lShX = -0.45;
    lShZ = -2.3 + Math.sin(partyBeat) * 0.22;
    lElX = -0.35;
    rShX = -0.45;
    rShZ = 2.3 - Math.sin(partyBeat) * 0.22;
    rElX = -0.35;
    headRotX = -0.1;
    smileScale = 1.2;
    rIdxCurl = 0.05;
    rMidCurl = 0.05;
    rRingCurl = 0.05;
    rPinkyCurl = 0.05;
  }

  if (state.approvalTimer > 0) {
    const pulse = Math.sin((1 - state.approvalTimer / 1.05) * Math.PI * 2);
    headRotX += pulse * 0.12;
    bodyY += Math.max(0, pulse) * 0.035;
    smileScale = 1.18;
  }

  const k = 10;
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
    rig.ponytailGroup.rotation.z = Math.sin(t * 2.5) * 0.08 - torsoRotZ * 0.6;
  }
}
