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
        camera.position.set(0.22, 2.02, 0.94);
        camera.lookAt(0, 1.94, 0.01);
        break;
      case 'head':
        camera.position.set(0.12, 1.92, 0.84);
        camera.lookAt(0, 1.89, 0.02);
        break;
      case 'eyes':
        camera.position.set(0.0, 1.91, 0.44);
        camera.lookAt(0, 1.905, 0.14);
        break;
      case 'brows':
        camera.position.set(0.0, 1.96, 0.52);
        camera.lookAt(0, 1.945, 0.14);
        break;
      case 'mouth':
        camera.position.set(0.0, 1.815, 0.48);
        camera.lookAt(0, 1.812, 0.14);
        break;
      case 'beard':
        camera.position.set(0.1, 1.83, 0.72);
        camera.lookAt(0, 1.82, 0.04);
        break;
      case 'top':
        camera.position.set(0.22, 1.38, 1.12);
        camera.lookAt(0, 1.33, 0);
        break;
      case 'pants':
        camera.position.set(0.24, 0.68, 1.36);
        camera.lookAt(0, 0.64, 0);
        break;
      case 'shoes':
        camera.position.set(0.46, 0.28, 0.62);
        camera.lookAt(0.09, 0.15, 0.04);
        break;
      case 'accessory': {
        const acc = req.patch.accesoriosIds?.[0];
        if (acc === 'pulsera_fiesta' || acc === 'pulsera_neon') {
          camera.position.set(0.42, 1.08, 0.62);
          camera.lookAt(0.21, 1.04, 0);
        } else if (acc === 'pendientes_aro' || acc === 'pendientes_estrella') {
          camera.position.set(-0.56, 1.85, 0.46);
          camera.lookAt(-0.14, 1.83, 0);
        } else {
          camera.position.set(0.18, 1.96, 0.88);
          camera.lookAt(0, 1.92, 0.02);
        }
        break;
      }
      case 'body':
        camera.position.set(0.26, 1.24, 2.2);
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
