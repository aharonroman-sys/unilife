import * as THREE from 'three';
import { DEFAULT_AVATAR_CONFIG, normalizeAvatarConfig } from '../../data/avatarCatalog';
import type { AvatarConfig } from '../../types/unilife';
import { buildAvatarRig, disposeAvatarRig } from './avatarRigBuilder';

export type ThumbCategory =
  | 'hair'
  | 'top'
  | 'pants'
  | 'shoes'
  | 'accessory'
  | 'head'
  | 'eyes'
  | 'brows'
  | 'mouth'
  | 'beard'
  | 'body';

export interface ThumbRenderRequest {
  key: string;
  category: ThumbCategory;
  patch: Partial<AvatarConfig>;
}

const thumbCache = new Map<string, string>();
const MAX_CACHE_SIZE = 240;

interface SharedOffscreenRenderer {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  keyLight: THREE.DirectionalLight;
  rimLight: THREE.PointLight;
}

let sharedCtx: SharedOffscreenRenderer | null = null;
let webglUnavailable = false;

function getOffscreenRenderer(): SharedOffscreenRenderer | null {
  if (webglUnavailable || typeof document === 'undefined') return null;
  if (sharedCtx) return sharedCtx;

  try {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(128, 128, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight('#F8FAFC', '#1E1638', 1.25);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF7ED', 2.05);
    keyLight.position.set(1.8, 2.8, 3.0);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight('#A855F7', 3.2, 8, 1.5);
    rimLight.position.set(-1.5, 2.2, -1.3);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight('#38BDF8', 2.2, 8, 1.5);
    fillLight.position.set(1.4, 1.2, 1.5);
    scene.add(fillLight);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 20);
    sharedCtx = { renderer, scene, camera, keyLight, rimLight };
    return sharedCtx;
  } catch {
    webglUnavailable = true;
    return null;
  }
}

export function renderAvatarThumb(req: ThumbRenderRequest): string | null {
  const cached = thumbCache.get(req.key);
  if (cached) return cached;

  const ctx = getOffscreenRenderer();
  if (!ctx) return null;

  // Clean mannequin styling matching reference white/neutral mannequin previews
  const mannequinBase: AvatarConfig = normalizeAvatarConfig({
    ...DEFAULT_AVATAR_CONFIG,
    genero: 'neutro',
    cabezaTipo: 'oval',
    pielColor:
      req.category === 'hair' || req.category === 'accessory'
        ? '#EAE8F2'
        : req.patch.pielColor || '#F6CAA8',
    peloId: 'bald',
    peloColor: '#2B1E18',
    peloDegradadoColor: '#2B1E18',
    ojosTipo: 'classic',
    ojosColor: '#3B82F6',
    cejasTipo: 'normal',
    barbaTipo: 'none',
    bocaTipo: 'smile',
    ropaId: 'camiseta_uca',
    ropaColor: '#3B3460',
    pantalonId: 'jeans',
    pantalonColor: '#2B2447',
    zapatillasId: 'urban_white',
    zapatillasColor: '#483F70',
    accesoriosIds: [],
    ...req.patch,
  });

  if (req.category === 'hair' || req.category === 'accessory') {
    mannequinBase.pielColor = '#EAE8F2';
  }

  const rig = buildAvatarRig(mannequinBase, { includeStage: false });
  ctx.scene.add(rig.root);

  try {
    const { camera } = ctx;
    switch (req.category) {
      case 'hair':
        camera.position.set(0.28, 2.04, 1.46);
        camera.lookAt(0, 1.97, 0.02);
        break;
      case 'head':
        camera.position.set(0.14, 1.93, 1.28);
        camera.lookAt(0, 1.9, 0.05);
        break;
      case 'eyes':
        camera.position.set(0.0, 1.94, 0.72);
        camera.lookAt(0, 1.942, 0.27);
        break;
      case 'brows':
        camera.position.set(0.0, 2.02, 0.92);
        camera.lookAt(0, 2.01, 0.25);
        break;
      case 'mouth':
        camera.position.set(0.0, 1.78, 0.88);
        camera.lookAt(0, 1.78, 0.25);
        break;
      case 'beard':
        camera.position.set(0.12, 1.84, 1.15);
        camera.lookAt(0, 1.82, 0.1);
        break;
      case 'top':
        camera.position.set(0.22, 1.28, 1.25);
        camera.lookAt(0, 1.22, 0);
        break;
      case 'pants':
        camera.position.set(0.24, 0.65, 1.42);
        camera.lookAt(0, 0.6, 0);
        break;
      case 'shoes':
        camera.position.set(0.52, 0.32, 0.7);
        camera.lookAt(0.1, 0.15, 0.06);
        break;
      case 'accessory': {
        const acc = req.patch.accesoriosIds?.[0];
        if (acc === 'pulsera_fiesta' || acc === 'pulsera_neon') {
          camera.position.set(0.46, 0.96, 0.72);
          camera.lookAt(0.22, 0.92, 0);
        } else if (acc === 'pendientes_aro' || acc === 'pendientes_estrella') {
          camera.position.set(-0.82, 1.86, 0.76);
          camera.lookAt(-0.28, 1.83, 0);
        } else {
          camera.position.set(0.22, 1.97, 1.38);
          camera.lookAt(0, 1.95, 0.05);
        }
        break;
      }
      case 'body':
        camera.position.set(0.26, 1.25, 2.25);
        camera.lookAt(0, 1.12, 0);
        break;
    }

    ctx.renderer.render(ctx.scene, camera);
    const dataUrl = ctx.renderer.domElement.toDataURL('image/png');
    if (thumbCache.size >= MAX_CACHE_SIZE) {
      const oldestKey = thumbCache.keys().next().value;
      if (oldestKey) thumbCache.delete(oldestKey);
    }
    thumbCache.set(req.key, dataUrl);
    return dataUrl;
  } catch {
    return null;
  } finally {
    ctx.scene.remove(rig.root);
    disposeAvatarRig(rig);
  }
}
