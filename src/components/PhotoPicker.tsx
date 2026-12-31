import React, { useEffect, useRef, useState } from 'react';
import { Camera, Image as ImageIcon, Link2, RefreshCw, Smile, Trash2 } from 'lucide-react';
import { compressImageFile, compressVideoFrame } from '../lib/imageUtils';
import { MiiAvatarCreator, parseMiiConfig } from './MiiAvatarCreator';
import { Modal } from './Modal';

interface PhotoPickerProps {
  value: string;
  onChange: (nextValue: string) => void;
  label?: string;
  facingMode?: 'user' | 'environment';
  shape?: 'square' | 'wide';
  allowMii?: boolean;
  initialMiiConfig?: string;
  onMiiConfigChange?: (serializedConfig: string) => void;
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function PhotoPicker({
  value,
  onChange,
  label = 'Fotografía (opcional)',
  facingMode: defaultFacing = 'environment',
  shape = 'wide',
  allowMii = false,
  initialMiiConfig,
  onMiiConfigChange,
  onNotify,
}: PhotoPickerProps) {
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [miiOpen, setMiiOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(defaultFacing);
  const [processing, setProcessing] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!cameraOpen) {
      stopCameraStream();
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      setCameraStarting(true);
      stopCameraStream();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch {
        if (!cancelled) {
          setCameraOpen(false);
          onNotify?.(
            'Abriendo la cámara nativa del dispositivo...',
            'info'
          );
          nativeCameraInputRef.current?.click();
        }
      } finally {
        if (!cancelled) setCameraStarting(false);
      }
    };

    startCamera();
    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [cameraOpen, facingMode, onNotify]);

  const ALLOWED_IMAGE_MIMES = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif',
  ]);
  const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_IMAGE_MIMES.has(file.type.toLowerCase())) {
      onNotify?.('Formato no permitido. Usa una foto JPG, PNG, WebP o AVIF.', 'error');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      onNotify?.('La imagen supera el límite de 10 MB.', 'error');
      return;
    }
    setProcessing(true);
    try {
      const compressed = await compressImageFile(file);
      onChange(compressed);
    } catch {
      onNotify?.('No se pudo procesar la fotografía', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleOpenCamera = () => {
    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      'getUserMedia' in navigator.mediaDevices
    ) {
      setFacingMode(defaultFacing);
      setCameraOpen(true);
    } else {
      nativeCameraInputRef.current?.click();
    }
  };

  const handleCapturePhoto = () => {
    if (!videoRef.current) return;
    try {
      const dataUrl = compressVideoFrame(videoRef.current);
      onChange(dataUrl);
      setCameraOpen(false);
    } catch {
      onNotify?.('Error al capturar la fotografía', 'error');
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-slate-600">{label}</label>
        <button
          type="button"
          onClick={() => setShowUrlInput((prev) => !prev)}
          className="text-[11px] font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer"
        >
          <Link2 className="w-3 h-3" />
          <span>{showUrlInput ? 'Ocultar enlace' : 'O usar URL'}</span>
        </button>
      </div>

      {/* Hidden inputs for gallery & native mobile camera */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        onChange={handleFileSelected}
        className="hidden"
      />
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        capture={facingMode}
        onChange={handleFileSelected}
        className="hidden"
      />

      {value ? (
        <div className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50">
          <img
            src={value}
            alt="Vista previa"
            className={`object-cover rounded-lg border border-slate-200 shrink-0 bg-white ${
              shape === 'square' ? 'w-14 h-14' : 'w-20 h-14'
            }`}
          />
          <div className="flex-1 min-w-0 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={processing}
              onClick={() => galleryInputRef.current?.click()}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Galería</span>
            </button>
            <button
              type="button"
              disabled={processing}
              onClick={handleOpenCamera}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Cámara</span>
            </button>
            {allowMii && (
              <button
                type="button"
                onClick={() => setMiiOpen(true)}
                className="px-2.5 py-1.5 rounded-lg bg-blue-50 border border-blue-200 hover:bg-blue-100 text-xs font-semibold text-[#2563EB] inline-flex items-center gap-1 cursor-pointer"
              >
                <Smile className="w-3.5 h-3.5" />
                <span>Avatar Mii</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onChange('')}
              className="px-2 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
              aria-label="Quitar foto"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className={`grid gap-2 ${allowMii ? 'grid-cols-3' : 'grid-cols-2'}`}>
          <button
            type="button"
            disabled={processing}
            onClick={() => galleryInputRef.current?.click()}
            className="py-2.5 px-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <ImageIcon className="w-4 h-4 text-[#2563EB] shrink-0" />
            <span className="truncate">{processing ? 'Cargando...' : 'Galería'}</span>
          </button>

          <button
            type="button"
            disabled={processing}
            onClick={handleOpenCamera}
            className="py-2.5 px-2.5 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-[#2563EB] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span className="truncate">Hacer foto</span>
          </button>

          {allowMii && (
            <button
              type="button"
              onClick={() => setMiiOpen(true)}
              className="py-2.5 px-2.5 rounded-xl border border-indigo-200 bg-indigo-50/80 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Smile className="w-4 h-4 shrink-0" />
              <span className="truncate">Avatar Mii</span>
            </button>
          )}
        </div>
      )}

      {showUrlInput && (
        <input
          type="url"
          maxLength={500}
          value={value.startsWith('data:') ? '' : value}
          onChange={(e) => {
            const raw = e.target.value.trim();
            if (!raw || /^https?:\/\//i.test(raw)) {
              onChange(raw);
            } else if (!/^[a-z]+:/i.test(raw)) {
              onChange(raw);
            } else {
              onNotify?.('Solo se permiten enlaces seguros http:// o https://', 'error');
            }
          }}
          placeholder="https://..."
          className="w-full min-h-[42px] rounded-[12px] border border-[var(--border-subtle)] px-3 py-2 text-xs"
        />
      )}

      {/* Live Camera Capture Modal */}
      <Modal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        title="Hacer fotografía"
        maxWidthClass="max-w-sm"
      >
        <div className="p-4 space-y-3">
          <div className="relative rounded-xl overflow-hidden bg-slate-900 aspect-[4/3] flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            {cameraStarting && (
              <div className="absolute inset-0 bg-slate-900/70 flex items-center justify-center text-white text-xs font-medium">
                Iniciando cámara...
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'))
              }
              className="px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              title="Cambiar cámara"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Girar</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCameraOpen(false);
                nativeCameraInputRef.current?.click();
              }}
              className="px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Nativa
            </button>

            <button
              type="button"
              disabled={cameraStarting}
              onClick={handleCapturePhoto}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>Capturar foto</span>
            </button>
          </div>
        </div>
      </Modal>

      {allowMii && (
        <MiiAvatarCreator
          isOpen={miiOpen}
          initialConfig={parseMiiConfig(initialMiiConfig)}
          onClose={() => setMiiOpen(false)}
          onSave={(pngDataUrl, serialized) => {
            onChange(pngDataUrl);
            onMiiConfigChange?.(serialized);
          }}
        />
      )}
    </div>
  );
}
