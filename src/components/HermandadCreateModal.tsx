import React, { useState } from 'react';
import { CheckCircle2, Info, ShieldPlus } from 'lucide-react';
import {
  HERMANDAD_COLOR_PRESETS,
  HERMANDAD_SELECTION_PROCESSES,
  normalizeHermandadNameSlug,
} from '../lib/hermandadUtils';
import { uploadPhotoSmart } from '../lib/imageUtils';
import {
  checkHermandadNameAvailable,
  createHermandadRequest,
} from '../services/hermandadesService';
import type { HermandadSelectionProcess } from '../types/unilife';
import { HermandadCrest, SquareLogoUploader } from './HermandadLogoAvatar';
import { Modal } from './Modal';
import { Button, InputField, SelectField, TextareaField } from './ui';

interface HermandadCreateModalProps {
  isOpen: boolean;
  creatorUid: string;
  creatorName: string;
  creatorPoints: number;
  minPointsRequired: number;
  onClose: () => void;
  onCreated: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function HermandadCreateModal({
  isOpen,
  creatorUid,
  creatorName,
  creatorPoints,
  minPointsRequired,
  onClose,
  onCreated,
  onNotify,
}: HermandadCreateModalProps) {
  const [name, setName] = useState('');
  const [logo, setLogo] = useState('');
  const [motto, setMotto] = useState('');
  const [primaryColor, setPrimaryColor] = useState(HERMANDAD_COLOR_PRESETS[0].primary);
  const [secondaryColor, setSecondaryColor] = useState(HERMANDAD_COLOR_PRESETS[0].secondary);
  const [description, setDescription] = useState('');
  const [rules, setRules] = useState('');
  const [selectionProcess, setSelectionProcess] =
    useState<HermandadSelectionProcess>('abierta');
  const [selectionDetails, setSelectionDetails] = useState('');
  const [acceptingRequests, setAcceptingRequests] = useState(true);
  const [nameStatus, setNameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleCheckName = async () => {
    const slug = normalizeHermandadNameSlug(name);
    if (slug.length < 3) {
      setNameStatus('idle');
      return;
    }
    setNameStatus('checking');
    try {
      const res = await checkHermandadNameAvailable(name);
      setNameStatus(res.available ? 'available' : 'taken');
    } catch {
      setNameStatus('idle');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (creatorPoints < minPointsRequired) {
      onNotify(
        `Necesitas al menos ${minPointsRequired} puntos Unilife (tienes ${creatorPoints}).`,
        'error'
      );
      return;
    }

    setSubmitting(true);
    try {
      let uploadedLogo = logo;
      if (logo && logo.startsWith('data:image/')) {
        uploadedLogo = await uploadPhotoSmart('hermandades', creatorUid, logo);
      }

      await createHermandadRequest({
        name,
        logo: uploadedLogo,
        motto,
        primaryColor,
        secondaryColor,
        description,
        rules,
        selectionProcess,
        selectionDetails,
        acceptingRequests,
        creatorUid,
        creatorName,
        creatorPoints,
        minPointsRequired,
      });

      onNotify(
        '¡Solicitud enviada! Tu hermandad está pendiente de aprobación por moderación.',
        'success'
      );
      onCreated();
      onClose();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudo enviar la solicitud de hermandad.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      title={
        <span className="inline-flex items-center gap-2">
          <ShieldPlus className="w-5 h-5 text-[var(--accent)]" aria-hidden="true" />
          <span>Crea tu hermandad</span>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
        <div className="rounded-[12px] border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3 flex items-start gap-2.5 text-xs text-[var(--text-primary)]">
          <Info className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            <strong>Crear una hermandad es gratis:</strong> se exige tener al menos{' '}
            <strong className="tabular-nums">{minPointsRequired} puntos Unilife</strong> (tienes{' '}
            <strong className="tabular-nums">{creatorPoints}</strong>), pero{' '}
            <strong>nunca se gastan ni se restan</strong>. Al aprobarla moderación, pasarás a ser
            presidente automáticamente.
          </span>
        </div>

        {/* Live Crest & Banner Preview */}
        <div className="rounded-[12px] border border-[var(--border-subtle)] overflow-hidden bg-[var(--bg-card)]">
          <div
            className="h-3 w-full"
            style={{
              background: `linear-gradient(90deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
            }}
          />
          <div className="p-3.5 flex items-center gap-3">
            <HermandadCrest
              name={name || 'Tu Hermandad'}
              logo={logo}
              primaryColor={primaryColor}
              secondaryColor={secondaryColor}
              sizeClass="w-12 h-12"
            />
            <div className="min-w-0">
              <p className="font-display font-extrabold text-base text-[var(--text-primary)] truncate">
                {name.trim() || 'Nombre de tu hermandad'}
              </p>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {motto.trim() || 'Tu lema universitario aparecerá aquí'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <InputField
              label="Nombre de la hermandad (único)"
              required
              minLength={3}
              maxLength={60}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setNameStatus('idle');
              }}
              onBlur={handleCheckName}
              placeholder="Ej. Hermandad del Estrecho"
              error={
                nameStatus === 'taken'
                  ? 'Ya existe una hermandad con ese nombre. Elige otro.'
                  : null
              }
              helperText={
                nameStatus === 'available'
                  ? 'Nombre disponible.'
                  : nameStatus === 'checking'
                  ? 'Comprobando disponibilidad...'
                  : 'Mínimo 3 caracteres, sin duplicados.'
              }
            />
          </div>

          <InputField
            label="Lema"
            required
            minLength={3}
            maxLength={120}
            value={motto}
            onChange={(e) => setMotto(e.target.value)}
            placeholder="Ej. Unidos entre clases y tardeos"
          />
        </div>

        <SquareLogoUploader
          value={logo}
          name={name}
          primaryColor={primaryColor}
          secondaryColor={secondaryColor}
          onChange={setLogo}
          onNotify={onNotify}
        />

        {/* Hermandad Colors */}
        <div className="space-y-2">
          <span className="block text-xs font-bold text-[var(--text-secondary)]">
            Colores de la hermandad
          </span>
          <div className="flex flex-wrap gap-2">
            {HERMANDAD_COLOR_PRESETS.map((preset) => {
              const active =
                primaryColor.toUpperCase() === preset.primary &&
                secondaryColor.toUpperCase() === preset.secondary;
              return (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    setPrimaryColor(preset.primary);
                    setSecondaryColor(preset.secondary);
                  }}
                  className={`min-h-[40px] px-3 py-1.5 rounded-[999px] border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="w-4 h-4 rounded-full border border-white/60 shadow-xs"
                    style={{
                      background: `linear-gradient(135deg, ${preset.primary} 50%, ${preset.secondary} 50%)`,
                    }}
                  />
                  <span>{preset.name}</span>
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-primary)]">
              <span>Color principal</span>
              <input
                type="color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value.toUpperCase())}
                className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
            <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-primary)]">
              <span>Color secundario</span>
              <input
                type="color"
                value={secondaryColor}
                onChange={(e) => setSecondaryColor(e.target.value.toUpperCase())}
                className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
          </div>
        </div>

        <TextareaField
          label="Descripción"
          required
          minLength={10}
          maxLength={800}
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Explica qué hace especial a vuestra hermandad, qué planes organizáis y qué ambiente buscáis..."
        />

        <TextareaField
          label="Normas de la hermandad"
          required
          minLength={5}
          maxLength={1200}
          rows={3}
          value={rules}
          onChange={(e) => setRules(e.target.value)}
          placeholder="Ej. Respeto entre facultades, participación en quedadas, buen rollo en el chat..."
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <SelectField
            label="Proceso de selección"
            value={selectionProcess}
            onChange={(e) => setSelectionProcess(e.target.value as HermandadSelectionProcess)}
          >
            {HERMANDAD_SELECTION_PROCESSES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </SelectField>

          <div className="flex flex-col justify-end">
            <label className="min-h-[44px] px-3.5 py-2.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                Acepta solicitudes de ingreso
              </span>
              <input
                type="checkbox"
                checked={acceptingRequests}
                onChange={(e) => setAcceptingRequests(e.target.checked)}
                className="w-5 h-5 accent-[var(--accent-fill)] cursor-pointer"
              />
            </label>
          </div>
        </div>

        <TextareaField
          label="Preguntas o detalles del proceso de entrada (opcional)"
          maxLength={500}
          rows={2}
          value={selectionDetails}
          onChange={(e) => setSelectionDetails(e.target.value)}
          placeholder="Ej. ¿Qué carrera estudias? ¿Qué te gustaría aportar a la hermandad?"
        />

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            loadingLabel="Enviando solicitud..."
            disabled={nameStatus === 'taken'}
            leftIcon={<CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
          >
            Enviar a aprobación
          </Button>
        </div>
      </form>
    </Modal>
  );
}
