import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ZoomIn, ZoomOut } from 'lucide-react';
import type { AvatarConfig, AvatarGestureId } from '../../types/unilife';
import { AvatarPortraitSvg } from './AvatarPortraitSvg';
import {
  buildAvatarRig,
  createAnimationRuntimeState,
  disposeAvatarRig,
  updateAvatarRigAnimation,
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
}

const _fitBox = new THREE.Box3();
const _fitSize = new THREE.Vector3();
const _fitCenter = new THREE.Vector3();
const _fitPedestalMin = new THREE.Vector3(-0.84, 0.0, -0.84);
const _fitPedestalMax = new THREE.Vector3(0.84, 0.12, 0.84);
const _fitHeadTop = new THREE.Vector3(0, 2.48, 0);
const _zoomDir = new THREE.Vector3();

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
  const dist = Math.max(distV, distH, 3.25) + _fitSize.z * 0.25;

  controls.target.set(_fitCenter.x, _fitCenter.y, _fitCenter.z);
  camera.position.set(
    _fitCenter.x + dist * 0.055,
    _fitCenter.y + _fitSize.y * 0.08,
    _fitCenter.z + dist
  );
  controls.maxDistance = Math.max(6.5, dist * 1.5);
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

function createNightGradientBackground(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const verticalGrad = ctx.createLinearGradient(0, 0, 0, 512);
    verticalGrad.addColorStop(0, '#100D22');
    verticalGrad.addColorStop(0.5, '#191437');
    verticalGrad.addColorStop(1, '#0D0A1C');
    ctx.fillStyle = verticalGrad;
    ctx.fillRect(0, 0, 256, 512);

    const glow = ctx.createRadialGradient(128, 225, 10, 128, 225, 170);
    glow.addColorStop(0, 'rgba(139, 92, 246, 0.22)');
    glow.addColorStop(0.5, 'rgba(56, 189, 248, 0.08)');
    glow.addColorStop(1, 'rgba(16, 13, 34, 0)');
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
}: Avatar3DCanvasProps) {
  const effectiveMargin = autoFitMargin ?? (compact ? 1.16 : 1.12);
  const marginRef = useRef<number>(effectiveMargin);
  marginRef.current = effectiveMargin;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<AvatarRig | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rimLightRef = useRef<THREE.PointLight | null>(null);
  const userInteractedRef = useRef<boolean>(false);
  const gestureRef = useRef<AvatarGestureId>(activeGesture || config.gestoEquipadoId);
  const reactionRef = useRef<number>(reactionNonce);
  const celebrateRef = useRef<boolean>(celebrateBurst);

  const [autoRotate, setAutoRotate] = useState(false);
  const autoRotateRef = useRef(false);
  const [webglFailed, setWebglFailed] = useState(false);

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

    renderer.setPixelRatio(softwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !softwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgTex = createNightGradientBackground();
    scene.background = bgTex;
    scene.fog = new THREE.FogExp2('#100D22', 0.055);
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 30);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !softwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 1.9;
    controls.maxDistance = 7.5;
    controls.minPolarAngle = 0.42;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 2.4;
    controlsRef.current = controls;

    const onControlsStart = () => {
      userInteractedRef.current = true;
    };
    controls.addEventListener('start', onControlsStart);

    // Studio & volumetric neon lighting
    const hemiLight = new THREE.HemisphereLight('#F3E8FF', '#130F26', 0.92);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF7ED', 1.9);
    keyLight.position.set(2.2, 4.4, 3.3);
    if (!softwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 12;
      keyLight.shadow.camera.left = -2;
      keyLight.shadow.camera.right = 2;
      keyLight.shadow.camera.top = 3;
      keyLight.shadow.camera.bottom = -1;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.PointLight('#C084FC', 4.6, 9, 1.6);
    rimLight.position.set(-1.6, 2.3, -1.8);
    scene.add(rimLight);
    rimLightRef.current = rimLight;

    const fillLight = new THREE.PointLight('#38BDF8', 3.2, 8, 1.6);
    fillLight.position.set(1.7, 1.5, -1.2);
    scene.add(fillLight);

    const initialRig = buildAvatarRig(config, { includeStage: true });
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
          celebrateRef.current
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
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      if (rigRef.current) {
        scene.remove(rigRef.current.root);
        disposeAvatarRig(rigRef.current);
        rigRef.current = null;
      }
      bgTex.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      rimLightRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      disposeAvatarRig(rigRef.current);
    }
    const nextRig = buildAvatarRig(config, { includeStage: true });
    scene.add(nextRig.root);
    rigRef.current = nextRig;

    if (cameraRef.current && controlsRef.current && !userInteractedRef.current) {
      applyAutoFitCamera(
        cameraRef.current,
        controlsRef.current,
        nextRig,
        cameraRef.current.aspect,
        marginRef.current
      );
    }

    if (rimLightRef.current) {
      const nextRimColor =
        config.fondoEscena === 'vip_gold'
          ? '#F59E0B'
          : config.fondoEscena === 'campus_sunset'
          ? '#38BDF8'
          : '#C084FC';
      rimLightRef.current.color.set(nextRimColor);
    }
  }, [config]);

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
    const nextLen = THREE.MathUtils.clamp(len + delta, 1.9, controls.maxDistance || 7.5);
    _zoomDir.setLength(nextLen);
    camera.position.copy(controls.target).add(_zoomDir);
    controls.update();
  };

  if (webglFailed) {
    return (
      <div
        className={`relative w-full min-h-[220px] ${heightClass} ${roundedClass} overflow-hidden bg-gradient-to-b from-[#100D22] to-[#191437] border border-white/10 flex flex-col items-center justify-center p-4`}
      >
        <div className="w-40 h-40">
          <AvatarPortraitSvg config={config} gestureId={activeGesture || config.gestoEquipadoId} />
        </div>
        <p className="text-xs text-slate-300 mt-2 text-center">
          Vista 2D optimizada (WebGL no disponible en este navegador)
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full min-h-[220px] ${heightClass} ${roundedClass} overflow-hidden bg-[#100D22] select-none`}
    >
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {showControls && (
        <>
          {/* Top-right floating 360° pill matching reference */}
          <button
            type="button"
            onClick={handleToggleSpin}
            className={`absolute top-3 right-3 h-9 px-3.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1 border transition-colors cursor-pointer shadow-lg ${
              autoRotate
                ? 'bg-[#A855F7] text-white border-[#D8B4FE]'
                : 'bg-[#241E44] text-slate-100 border-white/20 hover:bg-[#31285C]'
            }`}
            title="Activar / pausar rotación 360°"
          >
            <span>↺ 360°</span>
          </button>

          {/* Bottom-left subtle zoom controls */}
          <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleZoom(-0.45)}
              className="w-8 h-8 rounded-full bg-[#241E44] hover:bg-[#31285C] text-slate-100 border border-white/15 inline-flex items-center justify-center cursor-pointer shadow"
              aria-label="Acercar cámara"
              title="Acercar"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleZoom(0.45)}
              className="w-8 h-8 rounded-full bg-[#241E44] hover:bg-[#31285C] text-slate-100 border border-white/15 inline-flex items-center justify-center cursor-pointer shadow"
              aria-label="Alejar cámara"
              title="Alejar"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Bottom-right floating Randomize pill matching reference */}
          {onRandomize && (
            <button
              type="button"
              onClick={onRandomize}
              className="absolute bottom-3 right-3 h-9 px-3.5 rounded-xl bg-[#241E44] hover:bg-[#31285C] text-white border border-white/20 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-lg transition-colors"
            >
              <span>Aleatorio 🎲</span>
            </button>
          )}
        </>
      )}
    </div>
  );
}
