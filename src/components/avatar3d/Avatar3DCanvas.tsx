import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ZoomIn, ZoomOut } from 'lucide-react';
import type { AvatarConfig, AvatarGestureId, AvatarSceneTheme } from '../../types/unilife';
import { AvatarPortraitSvg } from './AvatarPortraitSvg';
import {
  buildAvatarRig,
  createAnimationRuntimeState,
  disposeAvatarRig,
  updateAvatarRigAnimation,
  type AvatarPointerTarget,
  type AvatarRig,
} from './avatarRigBuilder';

interface Avatar3DCanvasProps {
  config: AvatarConfig;
  activeGesture?: AvatarGestureId;
  reactionNonce?: number;
  celebrateBurst?: boolean;
  heightClass?: string;
  autoFitMargin?: number;
  showControls?: boolean;
  onRandomize?: () => void;
  compact?: boolean;
  roundedClass?: string;
  isDark?: boolean;
}

const _fitBox = new THREE.Box3();
const _fitSize = new THREE.Vector3();
const _fitCenter = new THREE.Vector3();
const _fitPedestalMin = new THREE.Vector3(-0.74, 0.0, -0.74);
const _fitPedestalMax = new THREE.Vector3(0.74, 0.11, 0.74);
const _fitHeadTop = new THREE.Vector3(0, 2.16, 0);
const _zoomDir = new THREE.Vector3();

function detectDocumentDark(): boolean {
  if (typeof document === 'undefined') return true;
  const root = document.documentElement;
  if (root.classList.contains('dark')) return true;
  if (root.getAttribute('data-theme') === 'dark') return true;
  return false;
}

function applyAutoFitCamera(
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
  rig: AvatarRig,
  aspect: number,
  margin: number
): void {
  rig.root.updateMatrixWorld(true);
  _fitBox.setFromObject(rig.bodyGroup);
  _fitBox.expandByPoint(_fitPedestalMin);
  _fitBox.expandByPoint(_fitPedestalMax);
  _fitBox.expandByPoint(_fitHeadTop);

  _fitBox.getSize(_fitSize);
  _fitBox.getCenter(_fitCenter);

  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const safeAspect = Math.max(0.38, aspect || 1);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * safeAspect);

  const distV = (_fitSize.y * margin) / (2 * Math.tan(vFov / 2));
  const distH = (_fitSize.x * margin) / (2 * Math.tan(hFov / 2));
  const dist = Math.max(distV, distH, 2.85) + _fitSize.z * 0.22;

  controls.target.set(_fitCenter.x, _fitCenter.y + 0.02, _fitCenter.z);
  camera.position.set(
    _fitCenter.x + dist * 0.06,
    _fitCenter.y + _fitSize.y * 0.09,
    _fitCenter.z + dist
  );
  controls.maxDistance = Math.max(6.2, dist * 1.55);
  controls.update();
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

function createStudioBackground(
  sceneTheme: AvatarSceneTheme,
  isDark: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const verticalGrad = ctx.createLinearGradient(0, 0, 0, 512);
    if (isDark) {
      verticalGrad.addColorStop(0, '#0E1220');
      verticalGrad.addColorStop(0.52, '#1A1F35');
      verticalGrad.addColorStop(1, '#0C0F1A');
    } else {
      verticalGrad.addColorStop(0, '#F1F5F9');
      verticalGrad.addColorStop(0.54, '#E8EEF6');
      verticalGrad.addColorStop(1, '#CBD5E1');
    }
    ctx.fillStyle = verticalGrad;
    ctx.fillRect(0, 0, 256, 512);

    const glowColor =
      sceneTheme === 'vip_gold'
        ? isDark
          ? 'rgba(245, 158, 11, 0.16)'
          : 'rgba(245, 158, 11, 0.13)'
        : sceneTheme === 'campus_sunset'
        ? isDark
          ? 'rgba(59, 130, 246, 0.18)'
          : 'rgba(37, 99, 235, 0.12)'
        : isDark
        ? 'rgba(139, 92, 246, 0.18)'
        : 'rgba(124, 58, 237, 0.11)';

    const glow = ctx.createRadialGradient(128, 215, 12, 128, 215, 185);
    glow.addColorStop(0, glowColor);
    glow.addColorStop(0.6, 'rgba(148, 163, 184, 0.04)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 256, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function Avatar3DCanvas({
  config,
  activeGesture,
  reactionNonce = 0,
  celebrateBurst = false,
  heightClass = 'h-[320px] sm:h-[380px]',
  autoFitMargin,
  showControls = true,
  onRandomize,
  compact = false,
  roundedClass = 'rounded-2xl',
  isDark: isDarkProp,
}: Avatar3DCanvasProps) {
  const effectiveMargin = autoFitMargin ?? (compact ? 1.15 : 1.1);
  const marginRef = useRef<number>(effectiveMargin);
  marginRef.current = effectiveMargin;

  const [docDark, setDocDark] = useState<boolean>(() => detectDocumentDark());
  const effectiveDark = isDarkProp ?? docDark;
  const darkRef = useRef<boolean>(effectiveDark);
  darkRef.current = effectiveDark;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<AvatarRig | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const bgTexRef = useRef<THREE.CanvasTexture | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const userInteractedRef = useRef<boolean>(false);
  const gestureRef = useRef<AvatarGestureId>(activeGesture || config.gestoEquipadoId);
  const reactionRef = useRef<number>(reactionNonce);
  const celebrateRef = useRef<boolean>(celebrateBurst);
  const pointerRef = useRef<AvatarPointerTarget>({ x: 0, y: 0, active: false });

  const [autoRotate, setAutoRotate] = useState(false);
  const autoRotateRef = useRef(false);
  const [webglFailed, setWebglFailed] = useState(false);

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
    gestureRef.current = activeGesture || config.gestoEquipadoId;
  }, [activeGesture, config.gestoEquipadoId]);

  useEffect(() => {
    reactionRef.current = reactionNonce;
  }, [reactionNonce]);

  useEffect(() => {
    celebrateRef.current = celebrateBurst;
  }, [celebrateBurst]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const gl = renderer.getContext();
    const softwareGl = isSoftwareGl(gl);
    const width = Math.max(240, container.clientWidth || 360);
    const height = Math.max(220, container.clientHeight || 340);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(softwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !softwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initDark = darkRef.current;
    const bgTex = createStudioBackground(config.fondoEscena, initDark);
    scene.background = bgTex;
    bgTexRef.current = bgTex;
    scene.fog = new THREE.FogExp2(initDark ? '#121628' : '#E2E8F0', 0.048);
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !softwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 1.5;
    controls.maxDistance = 6.8;
    controls.minPolarAngle = 0.38;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 2.0;
    controlsRef.current = controls;

    const onControlsStart = () => {
      userInteractedRef.current = true;
    };
    controls.addEventListener('start', onControlsStart);

    // Subtle cursor/pointer tracking for head & eye gaze
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      pointerRef.current.x = THREE.MathUtils.clamp(nx, -1, 1);
      pointerRef.current.y = THREE.MathUtils.clamp(ny, -1, 1);
      pointerRef.current.active = true;
    };
    const handlePointerLeave = () => {
      pointerRef.current.active = false;
    };
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

    // Balanced 3-point portrait studio lighting (warm key / cool sky hemi / soft fill / crisp rim)
    const hemiLight = new THREE.HemisphereLight(
      initDark ? '#DCE6FF' : '#F8FAFC',
      initDark ? '#1B1D34' : '#CBD5E1',
      initDark ? 0.85 : 1.05
    );
    scene.add(hemiLight);
    hemiLightRef.current = hemiLight;

    const keyLight = new THREE.DirectionalLight('#FFF5E8', initDark ? 2.15 : 1.85);
    keyLight.position.set(2.0, 3.6, 3.2);
    if (!softwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 11;
      keyLight.shadow.camera.left = -1.6;
      keyLight.shadow.camera.right = 1.6;
      keyLight.shadow.camera.top = 2.6;
      keyLight.shadow.camera.bottom = -0.6;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);
    keyLightRef.current = keyLight;

    const fillLight = new THREE.DirectionalLight(initDark ? '#BAE6FD' : '#E0F2FE', 0.72);
    fillLight.position.set(-2.6, 1.8, 2.2);
    scene.add(fillLight);
    fillLightRef.current = fillLight;

    const rimColor =
      config.fondoEscena === 'vip_gold'
        ? '#FCD34D'
        : config.fondoEscena === 'campus_sunset'
        ? '#93C5FD'
        : '#DDD6FE';
    const rimLight = new THREE.DirectionalLight(rimColor, initDark ? 1.35 : 0.95);
    rimLight.position.set(-1.4, 2.8, -2.6);
    scene.add(rimLight);
    rimLightRef.current = rimLight;

    const initialRig = buildAvatarRig(config, { includeStage: true, isDark: initDark });
    scene.add(initialRig.root);
    rigRef.current = initialRig;
    applyAutoFitCamera(camera, controls, initialRig, width / height, marginRef.current);

    if (!softwareGl) {
      renderer.compile(scene, camera);
    }

    const animState = createAnimationRuntimeState();
    let rafId = 0;
    let disposed = false;
    let lastTime = performance.now();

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
      if (disposed || !entries[0]) return;
      const cr = entries[0].contentRect;
      const nextW = Math.max(180, Math.round(cr.width));
      const nextH = Math.max(180, Math.round(cr.height));
      const nextAspect = nextW / nextH;
      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH, false);
      if (rigRef.current && !userInteractedRef.current) {
        applyAutoFitCamera(camera, controls, rigRef.current, nextAspect, marginRef.current);
      }
    });
    resizeObserver.observe(container);

    const afterDraw = (fn: () => void) => {
      if (softwareGl) {
        setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(fn);
        }, 0);
      } else {
        rafId = requestAnimationFrame(fn);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (rigRef.current) {
        updateAvatarRigAnimation(
          rigRef.current,
          animState,
          gestureRef.current,
          dt,
          reactionRef.current,
          celebrateRef.current,
          pointerRef.current
        );
      }
      controls.update();
      renderer.render(scene, camera);
      afterDraw(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlsStart);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      if (rigRef.current) {
        scene.remove(rigRef.current.root);
        disposeAvatarRig(rigRef.current);
        rigRef.current = null;
      }
      if (bgTexRef.current) {
        bgTexRef.current.dispose();
        bgTexRef.current = null;
      }
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      hemiLightRef.current = null;
      keyLightRef.current = null;
      fillLightRef.current = null;
      rimLightRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild avatar & update studio backdrop/lighting whenever config or theme changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      disposeAvatarRig(rigRef.current);
    }
    const nextRig = buildAvatarRig(config, { includeStage: true, isDark: effectiveDark });
    scene.add(nextRig.root);
    rigRef.current = nextRig;

    if (bgTexRef.current) {
      bgTexRef.current.dispose();
    }
    const nextBg = createStudioBackground(config.fondoEscena, effectiveDark);
    scene.background = nextBg;
    bgTexRef.current = nextBg;
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.set(effectiveDark ? '#121628' : '#E2E8F0');
    }

    if (hemiLightRef.current) {
      hemiLightRef.current.color.set(effectiveDark ? '#DCE6FF' : '#F8FAFC');
      hemiLightRef.current.groundColor.set(effectiveDark ? '#1B1D34' : '#CBD5E1');
      hemiLightRef.current.intensity = effectiveDark ? 0.85 : 1.05;
    }
    if (keyLightRef.current) {
      keyLightRef.current.intensity = effectiveDark ? 2.15 : 1.85;
    }
    if (fillLightRef.current) {
      fillLightRef.current.color.set(effectiveDark ? '#BAE6FD' : '#E0F2FE');
    }
    if (rimLightRef.current) {
      const nextRimColor =
        config.fondoEscena === 'vip_gold'
          ? '#FCD34D'
          : config.fondoEscena === 'campus_sunset'
          ? '#93C5FD'
          : '#DDD6FE';
      rimLightRef.current.color.set(nextRimColor);
      rimLightRef.current.intensity = effectiveDark ? 1.35 : 0.95;
    }

    if (cameraRef.current && controlsRef.current && !userInteractedRef.current) {
      applyAutoFitCamera(
        cameraRef.current,
        controlsRef.current,
        nextRig,
        cameraRef.current.aspect,
        marginRef.current
      );
    }
  }, [config, effectiveDark]);

  const handleToggleSpin = () => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const rig = rigRef.current;
    userInteractedRef.current = false;
    if (camera && controls && rig) {
      applyAutoFitCamera(camera, controls, rig, camera.aspect, marginRef.current);
    }
    setAutoRotate((prev) => !prev);
  };

  const handleZoom = (delta: number) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    userInteractedRef.current = true;
    _zoomDir.subVectors(camera.position, controls.target);
    const len = _zoomDir.length();
    const nextLen = THREE.MathUtils.clamp(len + delta, 1.5, controls.maxDistance || 6.8);
    _zoomDir.setLength(nextLen);
    camera.position.copy(controls.target).add(_zoomDir);
    controls.update();
  };

  const btnSurfaceClass = effectiveDark
    ? 'bg-slate-900/90 hover:bg-slate-800 text-slate-100 border-white/15'
    : 'bg-white/95 hover:bg-slate-100 text-slate-800 border-slate-300/80';

  if (webglFailed) {
    return (
      <div
        className={`relative w-full min-h-[220px] ${heightClass} ${roundedClass} overflow-hidden ${
          effectiveDark
            ? 'bg-gradient-to-b from-[#0E1220] to-[#1A1F35] border border-white/10'
            : 'bg-gradient-to-b from-slate-100 to-slate-200 border border-slate-200'
        } flex flex-col items-center justify-center p-4`}
      >
        <div className="w-40 h-40">
          <AvatarPortraitSvg config={config} gestureId={activeGesture || config.gestoEquipadoId} />
        </div>
        <p className={`text-xs mt-2 text-center ${effectiveDark ? 'text-slate-300' : 'text-slate-600'}`}>
          Vista 2D optimizada (WebGL no disponible en este navegador)
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full min-h-[220px] ${heightClass} ${roundedClass} overflow-hidden ${
        effectiveDark ? 'bg-[#0E1220]' : 'bg-slate-100'
      } select-none`}
    >
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {showControls && (
        <>
          <button
            type="button"
            onClick={handleToggleSpin}
            className={`absolute top-3 right-3 h-9 px-3.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1 border transition-colors cursor-pointer shadow-md ${
              autoRotate
                ? 'bg-[#2563EB] text-white border-blue-400'
                : btnSurfaceClass
            }`}
            title="Activar / pausar rotación 360°"
          >
            <span>↺ 360°</span>
          </button>

          <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleZoom(-0.42)}
              className={`w-8 h-8 rounded-full border inline-flex items-center justify-center cursor-pointer shadow ${btnSurfaceClass}`}
              aria-label="Acercar cámara"
              title="Acercar"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleZoom(0.42)}
              className={`w-8 h-8 rounded-full border inline-flex items-center justify-center cursor-pointer shadow ${btnSurfaceClass}`}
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
              className={`absolute bottom-3 right-3 h-9 px-3.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-md transition-colors ${btnSurfaceClass}`}
            >
              <span>Aleatorio 🎲</span>
            </button>
          )}
        </>
      )}
    </div>
  );
}
