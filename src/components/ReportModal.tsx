import React, { useState } from 'react';
import { Flag } from 'lucide-react';
import { submitReport } from '../services/firestoreService';
import type { ReportTargetCollection } from '../types/unilife';
import { Modal } from './Modal';

interface ReportModalProps {
  target: {
    collection: ReportTargetCollection;
    id: string;
    title: string;
  } | null;
  userId: string;
  reporterName: string;
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const REPORT_REASONS = [
  'Contenido falso o spam',
  'Información ofensiva o inapropiada',
  'Datos de contacto erróneos o estafa',
  'Asignatura o categoría equivocada',
  'Otro motivo',
];

export function ReportModal({
  target,
  userId,
  reporterName,
  onClose,
  onNotify,
}: ReportModalProps) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await submitReport({
        targetCollection: target.collection,
        targetId: target.id,
        targetTitle: target.title,
        reason,
        details,
        userId,
        reporterName,
      });
      onNotify('Reporte enviado al moderador');
      onClose();
    } catch {
      onNotify('No se pudo enviar el reporte', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(target)}
      onClose={onClose}
      maxWidthClass="max-w-sm"
      title={
        <span className="inline-flex items-center gap-2">
          <Flag className="w-4 h-4 text-rose-600" />
          <span>Reportar contenido</span>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3">
          <p className="text-xs text-slate-500 truncate">
            Elemento: <strong className="text-slate-800">{target.title}</strong>
          </p>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Motivo</label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Detalles adicionales (opcional)
            </label>
            <textarea
              rows={3}
              maxLength={500}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Explica brevemente qué ocurre..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-semibold"
            >
              {busy ? 'Enviando...' : 'Enviar reporte'}
            </button>
          </div>
      </form>
    </Modal>
  );
}
