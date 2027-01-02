import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { Crown, Hand, Lock, RotateCw, Sparkles, ZoomIn, ZoomOut } from 'lucide-react';
import {
  DEFAULT_AVATAR_CHARACTER_ID,
  getAvatarCharacterById,
} from '../../data/avatarCatalog';
import type { AvatarCharacterId, AvatarConfig, AvatarGestureId } from '../../types/unilife';

interface Avatar3DCanvasProps {
  config: AvatarConfig;
  characterId?: AvatarCharacterId;
  goldenEdition?: boolean;
  lockedPreview?: boolean;
  lockedLabel?: string;
  activeGesture?: AvatarGestureId;
  reactionNonce?: number;
  celebrateBurst?: boolean;
  heightClass?: string;
  autoFitMargin?: number;
  showControls?: boolean;
  showTapHint?: boolean;
  onRandomize?: () => void;
  compact?: boolean;
  roundedClass?: string;
  isDark?: boolean;
}

const PEDESTAL_TOP_Y = 0.14;
const TARGET_MODEL_HEIGHT = 1.56;
const _zoomDir = new THREE.Vector3();

function detectDocumentDark(): boolean {
  if (typeof document === 'undefined') return true;
  const root = document.documentElement;
  if (root.classList.contains('dark')) return true;
  if (root.getAttribute('data-theme') === 'dark') return true;
  return false;
}

function isSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|Softpipe|Mesa OffScreen/i.test(rendererStr);
  } catch {
    return false;
  }
}

function detectLowPowerDevice(softwareGl: boolean): boolean {
  if (softwareGl) return true;
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 8;
  const memory = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 8;
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent || '');
  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return reducedMotion || (isMobileUa && (cores <= 4 || memory <= 4)) || cores <= 2 || memory <= 2;
}

function createStudioBackground(isDark: boolean, isGolden: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const verticalGrad = ctx.createLinearGradient(0, 0, 0, 512);
    if (isDark) {
      verticalGrad.addColorStop(0, '#0C0A1D');
      verticalGrad.addColorStop(0.5, isGolden ? '#1F172E' : '#181232');
      verticalGrad.addColorStop(1, '#090714');
    } else {
      verticalGrad.addColorStop(0, '#F8FAFC');
      verticalGrad.addColorStop(0.52, isGolden ? '#FEF3C7' : '#F3E8FF');
      verticalGrad.addColorStop(1, '#E2E8F0');
    }
    ctx.fillStyle = verticalGrad;
    ctx.fillRect(0, 0, 256, 512);

    // Soft Unilife pink/purple (or golden) central aura behind the avatar
    const halo = ctx.createRadialGradient(128, 225, 16, 128, 225, 196);
    if (isGolden) {
      halo.addColorStop(0, isDark ? 'rgba(251, 191, 36, 0.28)' : 'rgba(245, 158, 11, 0.24)');
      halo.addColorStop(0.5, isDark ? 'rgba(236, 72, 153, 0.12)' : 'rgba(168, 85, 247, 0.09)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      halo.addColorStop(0, isDark ? 'rgba(168, 85, 247, 0.26)' : 'rgba(168, 85, 247, 0.16)');
      halo.addColorStop(0.45, isDark ? 'rgba(236, 72, 153, 0.15)' : 'rgba(236, 72, 153, 0.10)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 256, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0, 'rgba(9, 7, 20, 0.56)');
    grad.addColorStop(0.45, 'rgba(9, 7, 20, 0.28)');
    grad.addColorStop(0.8, 'rgba(9, 7, 20, 0.06)');
    grad.addColorStop(1, 'rgba(9, 7, 20, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createParticleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.4, 'rgba(255, 255, 255, 0.55)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => disposeMaterial(m));
    } else if (mat) {
      disposeMaterial(mat);
    }
  });
}

function disposeMaterial(mat: THREE.Material): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (std.map) std.map.dispose();
  if (std.emissiveMap) std.emissiveMap.dispose();
  if (std.normalMap) std.normalMap.dispose();
  if (std.roughnessMap) std.roughnessMap.dispose();
  if (std.metalnessMap) std.metalnessMap.dispose();
  if (std.alphaMap) std.alphaMap.dispose();
  mat.dispose();
}

interface PedestalRig {
  group: THREE.Group;
  outerRingMat: THREE.MeshStandardMaterial;
  innerRingMat: THREE.MeshStandardMaterial;
  haloMesh: THREE.Mesh;
  baseMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
}

function buildNeonPedestal(isDark: boolean, isGolden: boolean): PedestalRig {
  const group = new THREE.Group();

  const baseMat = new THREE.MeshStandardMaterial({
    color: isGolden ? '#784E0B' : isDark ? '#181430' : '#E2E8F0',
    roughness: isGolden ? 0.24 : 0.42,
    metalness: isGolden ? 0.88 : 0.35,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: isGolden ? '#FBBF24' : isDark ? '#2B2252' : '#CBD5E1',
    roughness: isGolden ? 0.18 : 0.35,
    metalness: isGolden ? 0.94 : 0.5,
  });

  // Lower beveled disk
  const lowerCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.84, 0.08, 48), baseMat);
  lowerCyl.position.y = 0.04;
  lowerCyl.receiveShadow = true;
  group.add(lowerCyl);

  // Upper polished stage disk
  const upperCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.72, 0.06, 48), trimMat);
  upperCyl.position.y = 0.11;
  upperCyl.receiveShadow = true;
  group.add(upperCyl);

  // Top inset pad
  const topPadMat = new THREE.MeshStandardMaterial({
    color: isGolden ? '#5C3A06' : isDark ? '#131026' : '#F8FAFC',
    roughness: isGolden ? 0.3 : 0.55,
    metalness: isGolden ? 0.72 : 0.15,
  });
  const topPad = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.008, 48), topPadMat);
  topPad.position.y = PEDESTAL_TOP_Y + 0.001;
  topPad.receiveShadow = true;
  group.add(topPad);

  // Outer glowing neon ring (pink/purple or radiant gold)
  const outerRingMat = new THREE.MeshStandardMaterial({
    color: isGolden ? '#FDE047' : '#EC4899',
    emissive: isGolden ? '#F59E0B' : '#EC4899',
    emissiveIntensity: isGolden ? 2.1 : 1.75,
    roughness: 0.2,
    metalness: 0.3,
  });
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.018, 16, 64), outerRingMat);
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = 0.082;
  group.add(outerRing);

  // Inner glowing neon ring (purple or bright gold)
  const innerRingMat = new THREE.MeshStandardMaterial({
    color: isGolden ? '#FEF08A' : '#A855F7',
    emissive: isGolden ? '#FBBF24' : '#A855F7',
    emissiveIntensity: isGolden ? 1.85 : 1.55,
    roughness: 0.2,
    metalness: 0.3,
  });
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.635, 0.012, 14, 64), innerRingMat);
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.y = PEDESTAL_TOP_Y + 0.004;
  group.add(innerRing);

  // Floating subtle outer halo ring
  const haloMat = new THREE.MeshBasicMaterial({
    color: isGolden ? '#FBBF24' : '#C084FC',
    transparent: true,
    opacity: isGolden ? 0.42 : 0.28,
  });
  const haloMesh = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.006, 10, 64), haloMat);
  haloMesh.rotation.x = Math.PI / 2;
  haloMesh.position.y = 0.03;
  group.add(haloMesh);

  // Soft contact shadow right under the avatar's feet (looks great even on low-end mobile!)
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: createSoftShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: isDark ? 0.72 : 0.55,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), contactShadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = PEDESTAL_TOP_Y + 0.007;
  group.add(contactShadow);

  return { group, outerRingMat, innerRingMat, haloMesh, baseMat, trimMat };
}

function updatePedestalStyle(pedestal: PedestalRig, isDark: boolean, isGolden: boolean): void {
  pedestal.baseMat.color.set(isGolden ? '#784E0B' : isDark ? '#181430' : '#E2E8F0');
  pedestal.baseMat.roughness = isGolden ? 0.24 : 0.42;
  pedestal.baseMat.metalness = isGolden ? 0.88 : 0.35;

  pedestal.trimMat.color.set(isGolden ? '#FBBF24' : isDark ? '#2B2252' : '#CBD5E1');
  pedestal.trimMat.roughness = isGolden ? 0.18 : 0.35;
  pedestal.trimMat.metalness = isGolden ? 0.94 : 0.5;

  pedestal.outerRingMat.color.set(isGolden ? '#FDE047' : '#EC4899');
  pedestal.outerRingMat.emissive.set(isGolden ? '#F59E0B' : '#EC4899');
  pedestal.outerRingMat.emissiveIntensity = isGolden ? 2.1 : 1.75;

  pedestal.innerRingMat.color.set(isGolden ? '#FEF08A' : '#A855F7');
  pedestal.innerRingMat.emissive.set(isGolden ? '#FBBF24' : '#A855F7');
  pedestal.innerRingMat.emissiveIntensity = isGolden ? 1.85 : 1.55;

  const haloMat = pedestal.haloMesh.material as THREE.MeshBasicMaterial;
  haloMat.color.set(isGolden ? '#FBBF24' : '#C084FC');
  haloMat.opacity = isGolden ? 0.42 : 0.28;
}

function buildGoldenCrown3D(): THREE.Group {
  const crown = new THREE.Group();
  crown.name = 'unilife-golden-crown';

  const goldMat = new THREE.MeshStandardMaterial({
    color: '#FBBF24',
    emissive: '#B45309',
    emissiveIntensity: 0.25,
    metalness: 0.92,
    roughness: 0.16,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: '#FEF08A',
    emissive: '#F59E0B',
    emissiveIntensity: 0.35,
    metalness: 0.95,
    roughness: 0.12,
  });

  const gemPinkMat = new THREE.MeshStandardMaterial({
    color: '#EC4899',
    emissive: '#EC4899',
    emissiveIntensity: 0.75,
    metalness: 0.2,
    roughness: 0.15,
  });

  const gemPurpleMat = new THREE.MeshStandardMaterial({
    color: '#A855F7',
    emissive: '#A855F7',
    emissiveIntensity: 0.75,
    metalness: 0.2,
    roughness: 0.15,
  });

  // Base circular band
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.102, 0.055, 20, 1, false), goldMat);
  band.position.y = 0.028;
  crown.add(band);

  // Lower trim ring
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.104, 0.011, 10, 24), rimMat);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.008;
  crown.add(trim);

  // 5 Royal spikes with golden orbs and alternating gems
  const spikes = 5;
  for (let i = 0; i < spikes; i++) {
    const angle = (i / spikes) * Math.PI * 2;
    const isFront = i === 0;
    const spikeHeight = isFront ? 0.092 : 0.072;
    const r = 0.104;

    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.028, spikeHeight, 4), goldMat);
    spike.position.set(Math.sin(angle) * r, 0.052 + spikeHeight * 0.45, Math.cos(angle) * r);
    spike.rotation.y = angle;
    crown.add(spike);

    const orb = new THREE.Mesh(new THREE.SphereGeometry(isFront ? 0.016 : 0.012, 10, 10), rimMat);
    orb.position.set(Math.sin(angle) * r, 0.052 + spikeHeight * 0.94, Math.cos(angle) * r);
    crown.add(orb);

    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(isFront ? 0.016 : 0.012, 0),
      i % 2 === 0 ? gemPinkMat : gemPurpleMat
    );
    gem.position.set(Math.sin(angle) * 0.115, 0.03, Math.cos(angle) * 0.115);
    crown.add(gem);
  }

  return crown;
}

interface FloatingParticlesRig {
  points: THREE.Points;
  basePositions: Float32Array;
  phases: Float32Array;
  speeds: Float32Array;
  material: THREE.PointsMaterial;
}

function buildFloatingParticles(count: number, isGolden: boolean): FloatingParticlesRig {
  const positions = new Float32Array(count * 3);
  const basePositions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  const palette = isGolden
    ? [new THREE.Color('#FDE047'), new THREE.Color('#F59E0B'), new THREE.Color('#FEF9C3')]
    : [new THREE.Color('#EC4899'), new THREE.Color('#A855F7'), new THREE.Color('#E9D5FF')];

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
    const radius = 0.55 + Math.random() * 0.85;
    const y = 0.25 + Math.random() * 1.7;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    basePositions[i * 3] = x;
    basePositions[i * 3 + 1] = y;
    basePositions[i * 3 + 2] = z;

    phases[i] = Math.random() * Math.PI * 2;
    speeds[i] = 0.35 + Math.random() * 0.55;

    const c = palette[i % palette.length];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size: isGolden ? 0.07 : 0.058,
    map: createParticleTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, material);
  return { points, basePositions, phases, speeds, material };
}

function recolorParticles(rig: FloatingParticlesRig, isGolden: boolean): void {
  const colorAttr = rig.points.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!colorAttr) return;
  const palette = isGolden
    ? [new THREE.Color('#FDE047'), new THREE.Color('#F59E0B'), new THREE.Color('#FEF9C3')]
    : [new THREE.Color('#EC4899'), new THREE.Color('#A855F7'), new THREE.Color('#E9D5FF')];
  for (let i = 0; i < colorAttr.count; i++) {
    const c = palette[i % palette.length];
    colorAttr.setXYZ(i, c.r, c.g, c.b);
  }
  colorAttr.needsUpdate = true;
  rig.material.size = isGolden ? 0.07 : 0.058;
}

const TAP_EMOTE_ORDER = ['emote-yes', 'jump', 'interact-right'] as const;

export function Avatar3DCanvas({
  config,
  characterId: characterIdProp,
  goldenEdition,
  lockedPreview = false,
  lockedLabel,
  reactionNonce = 0,
  heightClass = 'h-[320px] sm:h-[380px]',
  showControls = true,
  showTapHint = true,
  onRandomize,
  compact = false,
  roundedClass = 'rounded-2xl',
  isDark: isDarkProp,
}: Avatar3DCanvasProps) {
  const resolvedCharacterId: AvatarCharacterId =
    characterIdProp || config.characterId || DEFAULT_AVATAR_CHARACTER_ID;
  const characterMeta = getAvatarCharacterById(resolvedCharacterId);
  const isGolden = Boolean(
    typeof goldenEdition === 'boolean'
      ? goldenEdition
      : config.coronaDorada || config.peanaDorada
  );

  const [docDark, setDocDark] = useState<boolean>(() => detectDocumentDark());
  const effectiveDark = isDarkProp ?? docDark;
  const darkRef = useRef<boolean>(effectiveDark);
  darkRef.current = effectiveDark;

  const goldenRef = useRef<boolean>(isGolden);
  goldenRef.current = isGolden;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const bgTexRef = useRef<THREE.CanvasTexture | null>(null);
  const pedestalRef = useRef<PedestalRig | null>(null);
  const particlesRef = useRef<FloatingParticlesRig | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const rimPinkRef = useRef<THREE.DirectionalLight | null>(null);
  const rimPurpleRef = useRef<THREE.DirectionalLight | null>(null);

  const modelRootRef = useRef<THREE.Group | null>(null);
  const crownRef = useRef<THREE.Group | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const clipsRef = useRef<THREE.AnimationClip[]>([]);
  const idleActionRef = useRef<THREE.AnimationAction | null>(null);
  const activeEmoteActionRef = useRef<THREE.AnimationAction | null>(null);
  const tapEmoteIndexRef = useRef<number>(0);
  const ringPulseRef = useRef<number>(0);
  const loadSeqRef = useRef<number>(0);
  const loaderRef = useRef<GLTFLoader | null>(null);
  const lowPowerRef = useRef<boolean>(false);

  const [autoRotate, setAutoRotate] = useState(false);
  const autoRotateRef = useRef(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [loadingModel, setLoadingModel] = useState(true);
  const [loadProgress, setLoadProgress] = useState(15);
  const [loadError, setLoadError] = useState(false);
  const [hasTappedOnce, setHasTappedOnce] = useState(false);
  const [ecoModeActive, setEcoModeActive] = useState(false);

  // Sync light/dark mode automatically from <html> when caller doesn't pass explicit prop
  useEffect(() => {
    if (typeof isDarkProp === 'boolean' || typeof document === 'undefined') return;
    const sync = () => setDocDark(detectDocumentDark());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });
    return () => observer.disconnect();
  }, [isDarkProp]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  const triggerGreetingAnimation = useCallback(() => {
    const mixer = mixerRef.current;
    const clips = clipsRef.current;
    const idleAction = idleActionRef.current;
    if (!mixer || clips.length === 0) return;

    // Pick next greeting / playful hop clip included in the GLB
    const preferredName = TAP_EMOTE_ORDER[tapEmoteIndexRef.current % TAP_EMOTE_ORDER.length];
    tapEmoteIndexRef.current += 1;

    const clip =
      clips.find((c) => c.name === preferredName) ||
      clips.find((c) => c.name === 'emote-yes') ||
      clips.find((c) => c.name === 'jump') ||
      clips.find((c) => c.name === 'interact-right');

    if (!clip) return;

    const nextAction = mixer.clipAction(clip);
    nextAction.reset();
    nextAction.setLoop(THREE.LoopOnce, 1);
    nextAction.clampWhenFinished = false;
    nextAction.timeScale = clip.name === 'jump' ? 0.95 : 1.05;

    const prevAction = activeEmoteActionRef.current || idleAction;
    if (prevAction && prevAction !== nextAction) {
      nextAction.play();
      prevAction.crossFadeTo(nextAction, 0.2, false);
    } else {
      nextAction.play();
    }

    activeEmoteActionRef.current = nextAction;
    ringPulseRef.current = 1.0;
    setHasTappedOnce(true);
  }, []);

  // Trigger subtle celebration emote when reactionNonce bumps
  useEffect(() => {
    if (reactionNonce > 0) {
      triggerGreetingAnimation();
    }
  }, [reactionNonce, triggerGreetingAnimation]);

  const attachOrToggleCrown = useCallback((modelGroup: THREE.Group | null, showCrown: boolean) => {
    if (crownRef.current) {
      crownRef.current.parent?.remove(crownRef.current);
      disposeObjectTree(crownRef.current);
      crownRef.current = null;
    }
    if (!modelGroup || !showCrown) return;

    const crown = buildGoldenCrown3D();
    const headNode = modelGroup.getObjectByName('head');
    if (headNode) {
      // Measure head-mesh bounds inside head local space so crown rests cleanly on top
      const headMesh = modelGroup.getObjectByName('head-mesh');
      let localTopY = 0.28;
      if (headMesh && headMesh instanceof THREE.Mesh && headMesh.geometry) {
        headMesh.geometry.computeBoundingBox();
        const bb = headMesh.geometry.boundingBox;
        if (bb) {
          // Convert mesh max Y from model space into headNode local height
          const worldHeadPos = new THREE.Vector3();
          headNode.updateWorldMatrix(true, false);
          headNode.getWorldPosition(worldHeadPos);
          const meshWorldBox = new THREE.Box3().setFromObject(headMesh);
          const modelScale = modelGroup.scale.y || 1;
          const deltaY = (meshWorldBox.max.y - worldHeadPos.y) / modelScale;
          if (Number.isFinite(deltaY) && deltaY > 0.12 && deltaY < 0.75) {
            localTopY = deltaY - 0.015;
          }
        }
      }
      crown.position.set(0, localTopY, 0);
      crown.scale.setScalar(1.08);
      headNode.add(crown);
    } else {
      const box = new THREE.Box3().setFromObject(modelGroup);
      crown.position.set(0, box.max.y + 0.02, 0);
      crown.scale.setScalar(1.9);
      modelGroup.parent?.add(crown);
    }
    crownRef.current = crown;
  }, []);

  // Main Three.js scene initialization (once per mount)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      // Probe low-end before final options; antialias enabled unless clearly weak mobile
      const initialMobileWeak = detectLowPowerDevice(false);
      renderer = new THREE.WebGLRenderer({
        antialias: !initialMobileWeak,
        alpha: false,
        powerPreference: initialMobileWeak ? 'low-power' : 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const gl = renderer.getContext();
    const softwareGl = isSoftwareGl(gl);
    const lowPower = detectLowPowerDevice(softwareGl);
    lowPowerRef.current = lowPower;
    setEcoModeActive(lowPower);

    const width = Math.max(220, container.clientWidth || 340);
    const height = Math.max(210, container.clientHeight || 320);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(lowPower ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = !lowPower;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    rendererRef.current = renderer;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initDark = darkRef.current;
    const initGolden = goldenRef.current;
    const bgTex = createStudioBackground(initDark, initGolden);
    scene.background = bgTex;
    bgTexRef.current = bgTex;
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);
    camera.position.set(0.16, 1.48, 3.85);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.94, 0);
    controls.enableDamping = !softwareGl;
    controls.dampingFactor = 0.065;
    controls.rotateSpeed = 0.85;
    controls.zoomSpeed = 0.85;
    controls.enablePan = false;
    controls.minDistance = 2.05;
    controls.maxDistance = 5.8;
    controls.minPolarAngle = 0.42;
    controls.maxPolarAngle = Math.PI * 0.505;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 1.9;
    controls.update();
    controlsRef.current = controls;

    // Balanced studio lighting preserving rich Kenney colormap saturation + pink/purple Unilife contour rim
    const hemiLight = new THREE.HemisphereLight(
      initDark ? '#EDE9FE' : '#FFFFFF',
      initDark ? '#251D47' : '#94A3B8',
      initDark ? 0.82 : 0.92
    );
    scene.add(hemiLight);
    hemiLightRef.current = hemiLight;

    const keyLight = new THREE.DirectionalLight('#FFF6EA', initDark ? 1.55 : 1.42);
    keyLight.position.set(2.2, 3.8, 3.2);
    if (!lowPower) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 10;
      keyLight.shadow.camera.left = -1.5;
      keyLight.shadow.camera.right = 1.5;
      keyLight.shadow.camera.top = 2.5;
      keyLight.shadow.camera.bottom = -0.5;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);
    keyLightRef.current = keyLight;

    const fillLight = new THREE.DirectionalLight('#DDD6FE', 0.42);
    fillLight.position.set(-2.4, 1.6, 2.0);
    scene.add(fillLight);

    // Unilife pink contour rim light (back-left)
    const rimPink = new THREE.DirectionalLight(
      initGolden ? '#FBBF24' : '#EC4899',
      initDark ? 1.75 : 1.05
    );
    rimPink.position.set(-2.1, 2.4, -2.2);
    scene.add(rimPink);
    rimPinkRef.current = rimPink;

    // Unilife purple contour rim light (back-right)
    const rimPurple = new THREE.DirectionalLight(
      initGolden ? '#FDE047' : '#A855F7',
      initDark ? 1.55 : 0.9
    );
    rimPurple.position.set(2.0, 2.2, -2.4);
    scene.add(rimPurple);
    rimPurpleRef.current = rimPurple;

    // Neon pedestal + soft contact shadow
    const pedestal = buildNeonPedestal(initDark, initGolden);
    scene.add(pedestal.group);
    pedestalRef.current = pedestal;

    // Discreet floating ambient particles
    const particles = buildFloatingParticles(lowPower ? 12 : 30, initGolden);
    scene.add(particles.points);
    particlesRef.current = particles;

    loaderRef.current = new GLTFLoader();

    // Tap vs drag detector for playful greeting animation
    let downX = 0;
    let downY = 0;
    let downTime = 0;
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      downTime = performance.now();
    };
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      const elapsed = performance.now() - downTime;
      if (dist < 8 && elapsed < 340) {
        triggerGreetingAnimation();
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    const handleContextRestored = () => {
      setWebglFailed(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const resizeObserver = new ResizeObserver((entries) => {
      if (!entries[0]) return;
      const cr = entries[0].contentRect;
      const nextW = Math.max(180, Math.round(cr.width));
      const nextH = Math.max(180, Math.round(cr.height));
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH, false);
    });
    resizeObserver.observe(container);

    // Pause render loop when offscreen or tab hidden to save mobile battery
    let isVisible = true;
    let isPageVisible = typeof document === 'undefined' ? true : document.visibilityState === 'visible';
    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsedTotal = 0;
    let slowFramesCount = 0;

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = Boolean(entries[0]?.isIntersecting);
            },
            { threshold: 0 }
          )
        : null;
    intersectionObserver?.observe(container);

    const onVisibilityChange = () => {
      isPageVisible = document.visibilityState === 'visible';
      if (isPageVisible) {
        lastTime = performance.now();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const tick = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(tick);

      if (!isVisible || !isPageVisible) {
        lastTime = performance.now();
        return;
      }

      const now = performance.now();
      const rawDtMs = now - lastTime;
      lastTime = now;

      // Dynamic mobile eco-mode downgrade if sustained slow frames detected
      if (!lowPowerRef.current && rawDtMs > 42 && rawDtMs < 500) {
        slowFramesCount += 1;
        if (slowFramesCount >= 35) {
          lowPowerRef.current = true;
          renderer.setPixelRatio(1);
          renderer.shadowMap.enabled = false;
          keyLight.castShadow = false;
          setEcoModeActive(true);
        }
      } else {
        slowFramesCount = Math.max(0, slowFramesCount - 1);
      }

      const dt = Math.min(0.05, Math.max(0.001, rawDtMs / 1000));
      elapsedTotal += dt;

      if (mixerRef.current) {
        mixerRef.current.update(dt);
      }

      // Pedestal neon breathing + tap pulse
      if (pedestalRef.current) {
        ringPulseRef.current = Math.max(0, ringPulseRef.current - dt * 2.2);
        const breathe = 0.14 * Math.sin(elapsedTotal * 2.2);
        const boost = ringPulseRef.current * 1.4;
        const baseOuter = goldenRef.current ? 2.1 : 1.75;
        const baseInner = goldenRef.current ? 1.85 : 1.55;
        pedestalRef.current.outerRingMat.emissiveIntensity = baseOuter + breathe + boost;
        pedestalRef.current.innerRingMat.emissiveIntensity = baseInner - breathe * 0.7 + boost * 0.8;
        pedestalRef.current.haloMesh.rotation.z = elapsedTotal * 0.25;
        pedestalRef.current.haloMesh.position.y = 0.035 + Math.sin(elapsedTotal * 1.6) * 0.012;
      }

      // Gentle floating particles drift
      if (particlesRef.current) {
        const posAttr = particlesRef.current.points.geometry.getAttribute(
          'position'
        ) as THREE.BufferAttribute;
        const base = particlesRef.current.basePositions;
        const phases = particlesRef.current.phases;
        const speeds = particlesRef.current.speeds;
        for (let i = 0; i < posAttr.count; i++) {
          const t = elapsedTotal * speeds[i] + phases[i];
          const bx = base[i * 3];
          const by = base[i * 3 + 1];
          const bz = base[i * 3 + 2];
          posAttr.setXYZ(
            i,
            bx + Math.sin(t * 0.9) * 0.06,
            ((by + elapsedTotal * 0.08 * speeds[i] - 0.2) % 1.85) + 0.2,
            bz + Math.cos(t * 0.8) * 0.06
          );
        }
        posAttr.needsUpdate = true;
      }

      controls.update();
      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      intersectionObserver?.disconnect();
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();

      if (mixerRef.current) {
        mixerRef.current.stopAllAction();
        mixerRef.current = null;
      }
      if (modelRootRef.current) {
        scene.remove(modelRootRef.current);
        disposeObjectTree(modelRootRef.current);
        modelRootRef.current = null;
      }
      if (pedestalRef.current) {
        scene.remove(pedestalRef.current.group);
        disposeObjectTree(pedestalRef.current.group);
        pedestalRef.current = null;
      }
      if (particlesRef.current) {
        scene.remove(particlesRef.current.points);
        particlesRef.current.points.geometry.dispose();
        particlesRef.current.material.map?.dispose();
        particlesRef.current.material.dispose();
        particlesRef.current = null;
      }
      if (bgTexRef.current) {
        bgTexRef.current.dispose();
        bgTexRef.current = null;
      }
      renderer.dispose();

      sceneRef.current = null;
      rendererRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      crownRef.current = null;
    };
  }, [triggerGreetingAnimation]);

  // Update day/night backdrop, lighting, pedestal, particles & golden crown whenever theme or goldenEdition changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (bgTexRef.current) {
      bgTexRef.current.dispose();
    }
    const nextBg = createStudioBackground(effectiveDark, isGolden);
    scene.background = nextBg;
    bgTexRef.current = nextBg;

    if (hemiLightRef.current) {
      hemiLightRef.current.color.set(effectiveDark ? '#EDE9FE' : '#FFFFFF');
      hemiLightRef.current.groundColor.set(effectiveDark ? '#251D47' : '#94A3B8');
      hemiLightRef.current.intensity = effectiveDark ? 0.82 : 0.92;
    }
    if (keyLightRef.current) {
      keyLightRef.current.intensity = effectiveDark ? 1.55 : 1.42;
    }
    if (rimPinkRef.current) {
      rimPinkRef.current.color.set(isGolden ? '#FBBF24' : '#EC4899');
      rimPinkRef.current.intensity = effectiveDark ? 1.75 : 1.05;
    }
    if (rimPurpleRef.current) {
      rimPurpleRef.current.color.set(isGolden ? '#FDE047' : '#A855F7');
      rimPurpleRef.current.intensity = effectiveDark ? 1.55 : 0.9;
    }
    if (pedestalRef.current) {
      updatePedestalStyle(pedestalRef.current, effectiveDark, isGolden);
    }
    if (particlesRef.current) {
      recolorParticles(particlesRef.current, isGolden);
    }
    if (modelRootRef.current) {
      attachOrToggleCrown(modelRootRef.current, isGolden);
    }
  }, [effectiveDark, isGolden, attachOrToggleCrown]);

  // Load ONLY the currently viewed GLB model on demand
  useEffect(() => {
    const scene = sceneRef.current;
    const loader = loaderRef.current;
    if (!scene || !loader || webglFailed) return;

    const seq = ++loadSeqRef.current;
    setLoadingModel(true);
    setLoadProgress(18);
    setLoadError(false);

    loader.load(
      characterMeta.modelUrl,
      (gltf: GLTF) => {
        if (seq !== loadSeqRef.current || !sceneRef.current) {
          disposeObjectTree(gltf.scene);
          return;
        }

        // Dispose previous character cleanly so only 1 GLB resides in GPU memory
        if (mixerRef.current) {
          mixerRef.current.stopAllAction();
          mixerRef.current = null;
        }
        if (modelRootRef.current) {
          sceneRef.current.remove(modelRootRef.current);
          disposeObjectTree(modelRootRef.current);
          modelRootRef.current = null;
        }
        crownRef.current = null;
        idleActionRef.current = null;
        activeEmoteActionRef.current = null;

        const model = gltf.scene;

        // Normalize materials, prevent SkinnedMesh frustum-culling pops, and prevent palette atlas mipmap bleed
        model.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.frustumCulled = false;
            obj.castShadow = !lowPowerRef.current;
            obj.receiveShadow = !lowPowerRef.current;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (m instanceof THREE.MeshStandardMaterial) {
                if (m.map) {
                  m.map.colorSpace = THREE.SRGBColorSpace;
                  m.map.generateMipmaps = false;
                  m.map.minFilter = THREE.LinearFilter;
                  m.map.magFilter = THREE.LinearFilter;
                  m.map.anisotropy = 1;
                  m.map.needsUpdate = true;
                }
                m.roughness = 0.72;
                m.metalness = 0.04;
                if (lockedPreview) {
                  m.color.set('#7A7A86');
                }
                m.needsUpdate = true;
              }
            }
          }
        });

        // Compute normalized scale from geometry bounds and keep character centered on pedestal (X/Z = 0)
        model.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(model);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);
        const rawHeight = Math.max(0.25, rawSize.y);
        const scale = TARGET_MODEL_HEIGHT / rawHeight;
        model.scale.setScalar(scale);

        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        model.position.set(0, PEDESTAL_TOP_Y - scaledBox.min.y, 0);

        sceneRef.current.add(model);
        modelRootRef.current = model;

        // Attach 3D Golden Crown to head bone if Mito de Algeciras (10.000 pts)
        attachOrToggleCrown(model, goldenRef.current && !lockedPreview);

        // Bind AnimationMixer with idle loop + tap emote return-to-idle listener
        const clips = gltf.animations || [];
        clipsRef.current = clips;
        if (clips.length > 0) {
          const mixer = new THREE.AnimationMixer(model);
          mixerRef.current = mixer;

          const idleClip =
            clips.find((c) => c.name === 'idle') ||
            clips.find((c) => c.name === 'static') ||
            clips[0];

          const idleAction = mixer.clipAction(idleClip);
          idleAction.setLoop(THREE.LoopRepeat, Infinity);
          idleAction.play();
          mixer.update(0);
          idleActionRef.current = idleAction;

          mixer.addEventListener('finished', (e) => {
            if (e.action === activeEmoteActionRef.current && idleActionRef.current) {
              idleActionRef.current.reset().play();
              e.action.crossFadeTo(idleActionRef.current, 0.25, false);
              activeEmoteActionRef.current = null;
            }
          });
        }

        // Frame camera front-facing with generous headroom for tall helmets/antennas and Golden Crown
        if (cameraRef.current && controlsRef.current) {
          const hasGold = goldenRef.current && !lockedPreview;
          const fitY = PEDESTAL_TOP_Y + TARGET_MODEL_HEIGHT * (hasGold ? 0.56 : 0.5);
          controlsRef.current.target.set(0, fitY, 0);
          cameraRef.current.position.set(0.16, hasGold ? 1.62 : 1.48, hasGold ? 4.18 : 3.85);
          controlsRef.current.update();
        }
        if (rendererRef.current && sceneRef.current && cameraRef.current) {
          rendererRef.current.render(sceneRef.current, cameraRef.current);
        }

        setLoadProgress(100);
        setLoadingModel(false);
      },
      (xhr) => {
        if (seq !== loadSeqRef.current) return;
        if (xhr.lengthComputable && xhr.total > 0) {
          setLoadProgress(Math.min(95, Math.max(20, Math.round((xhr.loaded / xhr.total) * 100))));
        }
      },
      () => {
        if (seq !== loadSeqRef.current) return;
        setLoadError(true);
        setLoadingModel(false);
      }
    );
  }, [characterMeta.modelUrl, lockedPreview, webglFailed, attachOrToggleCrown]);

  const handleZoom = (delta: number) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    _zoomDir.subVectors(camera.position, controls.target);
    const len = _zoomDir.length();
    const nextLen = THREE.MathUtils.clamp(len + delta, controls.minDistance, controls.maxDistance);
    _zoomDir.setLength(nextLen);
    camera.position.copy(controls.target).add(_zoomDir);
    controls.update();
  };

  const btnSurfaceClass = effectiveDark
    ? 'bg-slate-900/85 hover:bg-slate-800 text-slate-100 border-white/15'
    : 'bg-white/90 hover:bg-slate-100 text-slate-800 border-slate-300/80';

  if (webglFailed || loadError) {
    return (
      <div
        className={`relative w-full min-h-[220px] ${heightClass} ${roundedClass} overflow-hidden ${
          effectiveDark
            ? 'bg-gradient-to-b from-[#0C0A1D] via-[#181232] to-[#090714] border border-white/10'
            : 'bg-gradient-to-b from-slate-100 via-purple-50 to-slate-200 border border-slate-200'
        } flex flex-col items-center justify-center p-4 gap-2`}
      >
        <div className="relative w-28 h-28 rounded-full bg-gradient-to-br from-pink-500/20 to-purple-500/25 border border-purple-400/35 flex items-center justify-center p-3">
          {isGolden && (
            <Crown className="w-6 h-6 text-amber-400 absolute -top-2.5 drop-shadow" />
          )}
          <img
            src={characterMeta.previewUrl}
            alt={characterMeta.name}
            className={`w-full h-full object-contain ${lockedPreview ? 'grayscale opacity-65' : ''}`}
          />
        </div>
        <p className={`text-xs font-semibold text-center ${effectiveDark ? 'text-slate-300' : 'text-slate-600'}`}>
          {characterMeta.name} · Vista optimizada
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full min-h-[220px] ${heightClass} ${roundedClass} overflow-hidden ${
        effectiveDark ? 'bg-[#0C0A1D]' : 'bg-slate-100'
      } select-none`}
    >
      <div
        ref={containerRef}
        className={`w-full h-full cursor-grab active:cursor-grabbing transition-opacity duration-300 ${
          loadingModel ? 'opacity-25' : 'opacity-100'
        }`}
      />

      {/* Elegant GLB loading overlay */}
      {loadingModel && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 pointer-events-none bg-gradient-to-b from-[#0C0A1D]/75 via-[#181232]/80 to-[#090714]/85 backdrop-blur-xs px-4">
          <div className="relative w-20 h-20 rounded-2xl bg-white/10 border border-purple-400/35 flex items-center justify-center p-2.5 shadow-[0_0_24px_rgba(168,85,247,0.35)]">
            <img
              src={characterMeta.previewUrl}
              alt={characterMeta.name}
              className="w-full h-full object-contain animate-pulse"
            />
            <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-gradient-to-r from-pink-500 to-purple-500 text-white flex items-center justify-center shadow">
              <Sparkles className="w-3.5 h-3.5 animate-spin" />
            </span>
          </div>
          <div className="text-center space-y-1.5 w-44">
            <p className="text-xs font-bold text-white truncate">
              Cargando {characterMeta.name}...
            </p>
            <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-pink-500 via-purple-500 to-indigo-400 transition-all duration-200"
                style={{ width: `${loadProgress}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Locked overlay banner when previewing an unreached character */}
      {lockedPreview && !loadingModel && (
        <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/85 border border-slate-500/50 text-slate-200 text-[11px] font-bold shadow">
          <Lock className="w-3.5 h-3.5 text-slate-300 shrink-0" />
          <span>{lockedLabel || `Se desbloquea en el nivel ${characterMeta.requiredLevelName}`}</span>
        </div>
      )}

      {/* Golden Mito de Algeciras badge */}
      {isGolden && !lockedPreview && !loadingModel && (
        <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[11px] font-extrabold shadow backdrop-blur-xs">
          <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>Mito de Algeciras</span>
        </div>
      )}

      {/* Subtle tap hint */}
      {showTapHint && !hasTappedOnce && !loadingModel && !lockedPreview && (
        <button
          type="button"
          onClick={triggerGreetingAnimation}
          className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 px-3 py-1 rounded-full bg-slate-950/75 hover:bg-slate-900/90 border border-pink-400/35 text-pink-100 text-[11px] font-semibold inline-flex items-center gap-1.5 backdrop-blur-xs cursor-pointer transition-colors whitespace-nowrap"
        >
          <Hand className="w-3 h-3 text-pink-400" />
          <span>Toca para saludar</span>
        </button>
      )}

      {showControls && (
        <>
          <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
            {!compact && (
              <button
                type="button"
                onClick={triggerGreetingAnimation}
                className={`h-8 px-2.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 border transition-colors cursor-pointer shadow-sm backdrop-blur-xs ${btnSurfaceClass}`}
                title="Hacer saludo / animación"
              >
                <Hand className="w-3.5 h-3.5 text-pink-500" />
                <span className="hidden sm:inline">Saludar</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setAutoRotate((prev) => !prev)}
              className={`h-8 px-3 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 border transition-colors cursor-pointer shadow-sm backdrop-blur-xs ${
                autoRotate
                  ? 'bg-gradient-to-r from-pink-500 to-purple-600 text-white border-pink-400/60'
                  : btnSurfaceClass
              }`}
              title="Activar / pausar giro 360°"
            >
              <RotateCw className={`w-3 h-3 ${autoRotate ? 'animate-spin' : ''}`} />
              <span>360°</span>
            </button>
          </div>

          <div className="absolute bottom-3 left-3 z-10 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleZoom(-0.42)}
              className={`w-8 h-8 rounded-full border inline-flex items-center justify-center cursor-pointer shadow-sm backdrop-blur-xs ${btnSurfaceClass}`}
              aria-label="Acercar cámara"
              title="Acercar"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleZoom(0.42)}
              className={`w-8 h-8 rounded-full border inline-flex items-center justify-center cursor-pointer shadow-sm backdrop-blur-xs ${btnSurfaceClass}`}
              aria-label="Alejar cámara"
              title="Alejar"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
          </div>

          {onRandomize && (
            <button
              type="button"
              onClick={onRandomize}
              className={`absolute bottom-3 right-3 z-10 h-8 px-3 rounded-full border text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-sm backdrop-blur-xs transition-colors ${btnSurfaceClass}`}
              title="Elegir personaje desbloqueado al azar"
            >
              <span>Aleatorio 🎲</span>
            </button>
          )}
        </>
      )}

      {ecoModeActive && !compact && !loadingModel && (
        <span
          className="sr-only"
          data-eco-mode="true"
        >
          Modo de ahorro energético móvil activo
        </span>
      )}
    </div>
  );
}
