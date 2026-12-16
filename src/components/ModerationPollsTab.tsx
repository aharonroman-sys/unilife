import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  createPoll,
  deletePoll,
  getPollTimestampMillis,
  isPollExpired,
  subscribePolls,
  togglePollActive,
} from '../services/firestoreService';
import type { Poll } from '../types/unilife';
import { Modal } from './Modal';

type PollDurationPreset = 'none' | '24h' | '48h' | '7d';

const DURATION_OPTIONS: { id: PollDurationPreset; label: string; hours: number | null }[] = [
  { id: 'none', label: 'Sin límite', hours: null },
  { id: '24h', label: '24 horas', hours: 24 },
  { id: '48h', label: '48 horas', hours: 48 },
  { id: '7d', label: '7 días', hours: 24 * 7 },
];

interface ModerationPollsTabProps {
  user: User | null;
  isModerator: boolean;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info' | 'penalty') => void;
}

function formatPollTimestamp(raw: unknown): string {
  const ms = getPollTimestampMillis(raw);
  if (!ms) return 'Reciente';
  return new Date(ms).toLocaleString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ModerationPollsTab({
  user,
  isModerator,
  onNotify,
}: ModerationPollsTabProps) {
  const [polls, setPolls] = useState<Poll[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  // Form state
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [duration, setDuration] = useState<PollDurationPreset>('none');
  const [submitting, setSubmitting] = useState(false);

  // Row action state
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [pollToDelete, setPollToDelete] = useState<Poll | null>(null);
  const [deletingPoll, setDeletingPoll] = useState(false);

  useEffect(() => {
    if (!user || !isModerator) {
      setPolls([]);
      setLoadingList(false);
      return;
    }

    setLoadingList(true);
    const unsubscribe = subscribePolls(
      (list) => {
        setPolls(list);
        setLoadingList(false);
      },
      () => {
        setLoadingList(false);
        onNotify('No se pudieron cargar las encuestas en tiempo real', 'error');
      }
    );

    return () => unsubscribe();
  }, [user, isModerator, onNotify]);

  if (!user || !isModerator) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        <p className="text-sm font-semibold text-slate-700">
          Acceso restringido únicamente a moderadores.
        </p>
      </div>
    );
  }

  const handleAddOption = () => {
    if (options.length >= 6) return;
    setOptions((prev) => [...prev, '']);
  };

  const handleRemoveOption = (index: number) => {
    if (options.length <= 2) return;
    setOptions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleOptionChange = (index: number, value: string) => {
    setOptions((prev) => prev.map((item, i) => (i === index ? value : item)));
  };

  const handlePublishPoll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isModerator) {
      onNotify('Solo un moderador puede publicar encuestas', 'error');
      return;
    }

    const cleanQuestion = question.trim();
    if (cleanQuestion.length < 3) {
      onNotify('Escribe una pregunta de al menos 3 caracteres', 'error');
      return;
    }

    const cleanOptions = options.map((o) => o.trim()).filter((o) => o.length > 0);
    if (cleanOptions.length < 2) {
      onNotify('Incluye al menos 2 opciones válidas para publicar la encuesta', 'error');
      return;
    }
    if (options.some((o) => o.trim().length === 0)) {
      onNotify('Completa o elimina las opciones vacías antes de publicar', 'error');
      return;
    }

    const uniqueNormalized = new Set(cleanOptions.map((o) => o.toLowerCase()));
    if (uniqueNormalized.size !== cleanOptions.length) {
      onNotify('Evita opciones duplicadas en la encuesta', 'error');
      return;
    }

    const selectedDuration = DURATION_OPTIONS.find((d) => d.id === duration);
    const expiresAt =
      selectedDuration?.hours != null
        ? new Date(Date.now() + selectedDuration.hours * 60 * 60 * 1000)
        : null;

    setSubmitting(true);
    try {
      await createPoll({
        question: cleanQuestion,
        options: cleanOptions,
        expiresAt,
        createdBy: user.uid,
      });
      setQuestion('');
      setOptions(['', '']);
      setDuration('none');
      onNotify('¡Encuesta publicada! Ya aparece en tiempo real en Inicio.', 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudo publicar la encuesta',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (poll: Poll) => {
    setTogglingId(poll.id);
    try {
      await togglePollActive(poll.id, !poll.isActive);
      onNotify(
        !poll.isActive ? 'Encuesta activada en Inicio' : 'Encuesta finalizada y ocultada de Inicio',
        'info'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudo actualizar el estado de la encuesta',
        'error'
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pollToDelete) return;
    setDeletingPoll(true);
    try {
      await deletePoll(pollToDelete.id);
      onNotify('Encuesta eliminada definitivamente', 'info');
      setPollToDelete(null);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudo eliminar la encuesta',
        'error'
      );
    } finally {
      setDeletingPoll(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Formulario de Creación */}
      <form
        onSubmit={handlePublishPoll}
        className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5 text-[#2563EB] dark:text-blue-400" />
          </div>
          <div>
            <h2 className="font-display font-bold text-base sm:text-lg text-slate-900">
              Nueva encuesta en vivo
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Publica preguntas rápidas para todo el campus. Los estudiantes verán las encuestas activas en la parte superior de Inicio con resultados en tiempo real.
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Pregunta de la encuesta
          </label>
          <input
            type="text"
            required
            minLength={3}
            maxLength={240}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ej. ¿Qué día prefieres para el próximo torneo universitario?"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-slate-700">
              Opciones ({options.length}/6)
            </label>
            {options.length < 6 && (
              <button
                type="button"
                onClick={handleAddOption}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 text-[#2563EB] dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Añadir opción</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <input
                  type="text"
                  required
                  minLength={1}
                  maxLength={120}
                  value={opt}
                  onChange={(e) => handleOptionChange(idx, e.target.value)}
                  placeholder={`Opción ${idx + 1}`}
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveOption(idx)}
                    aria-label={`Eliminar opción ${idx + 1}`}
                    className="p-2 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-500 border border-slate-200 transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1">
          <div className="w-full sm:w-64">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Duración opcional
            </label>
            <select
              value={duration}
              onChange={(e) => setDuration(e.target.value as PollDurationPreset)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              {DURATION_OPTIONS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Publicando...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Publicar Encuesta</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Lista de Gestión en Tiempo Real */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display font-bold text-sm sm:text-base text-slate-900">
            Encuestas registradas ({polls.length})
          </h3>
          <span className="text-[11px] font-medium text-slate-500">
            Sincronización en vivo con Firestore
          </span>
        </div>

        {loadingList ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500 inline-flex items-center justify-center gap-2 w-full">
            <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
            <span>Cargando encuestas...</span>
          </div>
        ) : polls.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
            <BarChart3 className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              Aún no hay encuestas creadas
            </p>
            <p className="text-xs text-slate-500">
              Publica la primera encuesta arriba para recoger la opinión del campus en tiempo real.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {polls.map((poll) => {
              const expired = isPollExpired(poll);
              const effectivelyActive = poll.isActive && !expired;
              const isBusy = togglingId === poll.id;

              return (
                <article
                  key={poll.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${
                            effectivelyActive
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/35'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {effectivelyActive ? 'Activa' : 'Finalizada'}
                        </span>

                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700 tabular-nums">
                          <Users className="w-3 h-3 text-[#2563EB]" />
                          {poll.totalVotes} {poll.totalVotes === 1 ? 'voto' : 'votos'}
                        </span>

                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <Clock className="w-3 h-3" />
                          <span>Creada: {formatPollTimestamp(poll.createdAt)}</span>
                        </span>

                        {poll.expiresAt ? (
                          <span className="text-[11px] text-slate-500">
                            · {expired ? 'Expiró' : 'Expira'}: {formatPollTimestamp(poll.expiresAt)}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-500">· Sin límite</span>
                        )}
                      </div>

                      <h4 className="font-display font-bold text-sm sm:text-base text-slate-900 leading-snug">
                        {poll.question}
                      </h4>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0 self-start">
                      {/* Interruptor Activa / Finalizada */}
                      <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                        <span className="text-[11px] font-semibold text-slate-600">
                          {poll.isActive ? 'Activa' : 'Cerrada'}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={poll.isActive}
                          aria-label={
                            poll.isActive ? 'Desactivar encuesta' : 'Activar encuesta'
                          }
                          disabled={isBusy}
                          onClick={() => handleToggleActive(poll)}
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                            poll.isActive
                              ? 'bg-emerald-500'
                              : 'bg-slate-300 dark:bg-slate-600'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                              poll.isActive ? 'translate-x-4.5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setPollToDelete(poll)}
                        className="px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/35 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Eliminar</span>
                      </button>
                    </div>
                  </div>

                  {/* Resultados en vivo */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {poll.options.map((opt) => {
                      const pct =
                        poll.totalVotes > 0
                          ? Math.round((opt.votes / poll.totalVotes) * 100)
                          : 0;

                      return (
                        <div
                          key={opt.id}
                          className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                        >
                          <div
                            className="absolute inset-y-0 left-0 bg-blue-500/12 dark:bg-blue-400/20 transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                          <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-slate-800 truncate">
                              {opt.text}
                            </span>
                            <span className="font-bold text-slate-700 tabular-nums shrink-0">
                              {pct}% ({opt.votes})
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal de Confirmación de Borrado */}
      <Modal
        isOpen={Boolean(pollToDelete)}
        onClose={() => {
          if (!deletingPoll) setPollToDelete(null);
        }}
        title={
          <span className="inline-flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-rose-600" />
            <span>Eliminar encuesta</span>
          </span>
        }
      >
        {pollToDelete && (
          <div className="p-4 sm:p-5 space-y-4">
            <p className="text-sm text-slate-700 leading-relaxed">
              ¿Eliminar esta encuesta de forma permanente? Se borrarán también sus votos registrados y dejará de mostrarse en Inicio.
            </p>

            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-3 space-y-1 text-xs">
              <p className="font-bold text-slate-900 text-sm">{pollToDelete.question}</p>
              <p className="text-slate-500">
                {pollToDelete.totalVotes} {pollToDelete.totalVotes === 1 ? 'voto registrado' : 'votos registrados'} · {pollToDelete.options.length} opciones
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingPoll}
                onClick={() => setPollToDelete(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingPoll}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletingPoll ? 'Eliminando...' : 'Eliminar definitivamente'}</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
