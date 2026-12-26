import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Calendar,
  ExternalLink,
  Eye,
  EyeOff,
  MapPin,
  PartyPopper,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import {
  createNightlifeEvent,
  deleteNightlifeEvent,
  getSafeExternalHref,
  importInitialNightlifeEvents,
  toggleNightlifeEventActive,
  updateNightlifeEvent,
} from '../services/firestoreService';
import type { NightlifeEvent } from '../types/unilife';
import { Modal } from './Modal';
import { PhotoPicker } from './PhotoPicker';

interface ModerationVenuesTabProps {
  user: User | null;
  isModerator: boolean;
  events: NightlifeEvent[];
  onNotify: (msg: string, type?: 'success' | 'error' | 'info' | 'penalty') => void;
}

export function ModerationVenuesTab({
  user,
  isModerator,
  events,
  onNotify,
}: ModerationVenuesTabProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [venue, setVenue] = useState('');
  const [title, setTitle] = useState('');
  const [zone, setZone] = useState('');
  const [priceLabel, setPriceLabel] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [statusTag, setStatusTag] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [ticketUrl, setTicketUrl] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [eventToDelete, setEventToDelete] = useState<NightlifeEvent | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [importing, setImporting] = useState(false);

  if (!user || !isModerator) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        <p className="text-sm font-semibold text-slate-700">
          Acceso restringido únicamente a moderadores.
        </p>
      </div>
    );
  }

  const resetForm = () => {
    setEditingId(null);
    setVenue('');
    setTitle('');
    setZone('');
    setPriceLabel('');
    setDateLabel('');
    setStatusTag('');
    setDescription('');
    setImageUrl('');
    setTicketUrl('');
    setIsActive(true);
    setFormError(null);
  };

  const handleStartEdit = (ev: NightlifeEvent) => {
    setEditingId(ev.id);
    setVenue(ev.venue || '');
    setTitle(ev.title || '');
    setZone(ev.zone || '');
    setPriceLabel(ev.priceLabel || '');
    setDateLabel(ev.dateLabel || '');
    setStatusTag(ev.statusTag || '');
    setDescription(ev.description || '');
    setImageUrl(ev.imageUrl || '');
    setTicketUrl(ev.ticketUrl || '');
    setIsActive(ev.isActive !== false);
    setFormError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (venue.trim().length < 2) {
      setFormError('Escribe el nombre del local, bar o discoteca (mínimo 2 caracteres).');
      return;
    }
    if (title.trim().length < 3) {
      setFormError('Escribe el título del evento o entrada (mínimo 3 caracteres).');
      return;
    }
    if (!priceLabel.trim()) {
      setFormError('Indica el precio (por ejemplo: «Anticipada 8€ + copa» o «Entrada libre»).');
      return;
    }
    if (dateLabel.trim().length < 2) {
      setFormError('Indica la fecha u horario (por ejemplo: «Jueves · 23:55h»).');
      return;
    }
    if (ticketUrl.trim() && !/^https?:\/\//i.test(ticketUrl.trim())) {
      setFormError('El enlace externo debe empezar por https:// o http://.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        venue,
        title,
        zone,
        priceLabel,
        dateLabel,
        statusTag,
        description,
        imageUrl,
        ticketUrl,
        isActive,
      };
      if (editingId) {
        await updateNightlifeEvent(editingId, payload, user.uid);
        onNotify('Entrada actualizada y sincronizada en Inicio.');
      } else {
        await createNightlifeEvent(payload, user.uid);
        onNotify(
          isActive
            ? 'Entrada publicada en tiempo real en Inicio.'
            : 'Entrada guardada como oculta (no visible aún en Inicio).'
        );
      }
      resetForm();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'No se pudo guardar la entrada en Firestore.';
      setFormError(msg);
      onNotify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (ev: NightlifeEvent) => {
    setTogglingId(ev.id);
    try {
      await toggleNightlifeEventActive(ev.id, !ev.isActive);
      onNotify(
        !ev.isActive
          ? `«${ev.title}» ahora es visible en Inicio.`
          : `«${ev.title}» ocultada de Inicio.`,
        'info'
      );
    } catch {
      onNotify('No se pudo cambiar la visibilidad de la entrada.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!eventToDelete) return;
    setDeleting(true);
    try {
      await deleteNightlifeEvent(eventToDelete.id);
      if (editingId === eventToDelete.id) {
        resetForm();
      }
      onNotify(`«${eventToDelete.title}» eliminada definitivamente.`, 'info');
      setEventToDelete(null);
    } catch {
      onNotify('No se pudo eliminar la entrada.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleImportInitial = async () => {
    setImporting(true);
    try {
      const count = await importInitialNightlifeEvents(user.uid);
      onNotify(`Se han guardado ${count} entradas iniciales en Firestore. Ya puedes editarlas o borrarlas.`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudieron importar las entradas iniciales.',
        'error'
      );
    } finally {
      setImporting(false);
    }
  };

  const visibleCount = events.filter((e) => e.isActive).length;
  const hiddenCount = events.length - visibleCount;

  return (
    <div className="space-y-6">
      {/* Header summary */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-pink-500/12 border border-pink-500/20 text-pink-600 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Ticket className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display font-bold text-base sm:text-lg text-slate-900">
              Entradas y Bares · Gestión en tiempo real
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 max-w-2xl">
              Todo lo que publiques, edites, ocultes o elimines aquí se refleja al instante en la
              sección de Inicio (Modo Party) desde Firestore.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold shrink-0">
          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 tabular-nums">
            Visibles: {visibleCount}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-600 tabular-nums">
            Ocultas: {hiddenCount}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form: Create / Edit */}
        <form
          noValidate
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-base text-slate-900 inline-flex items-center gap-2">
              {editingId ? (
                <>
                  <Pencil className="w-4 h-4 text-[#2563EB]" />
                  <span>Editar entrada / evento</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 text-[#2563EB]" />
                  <span>Publicar nueva entrada</span>
                </>
              )}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancelar</span>
              </button>
            )}
          </div>

          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {formError}
            </div>
          )}

          <div>
            <label htmlFor="nv-venue" className="block text-xs font-semibold text-slate-700 mb-1">
              Discoteca / Bar / Pub *
            </label>
            <input
              id="nv-venue"
              type="text"
              maxLength={120}
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Ej. Sala Trafalgar · Algeciras Centro"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="nv-title" className="block text-xs font-semibold text-slate-700 mb-1">
              Título del evento o entrada *
            </label>
            <input
              id="nv-title"
              type="text"
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Jueves Universitarios · Fiesta ETSIA & Derecho"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="nv-price" className="block text-xs font-semibold text-slate-700 mb-1">
                Precio *
              </label>
              <input
                id="nv-price"
                type="text"
                maxLength={80}
                value={priceLabel}
                onChange={(e) => setPriceLabel(e.target.value)}
                placeholder="Ej. Anticipada 8€ + copa"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="nv-date" className="block text-xs font-semibold text-slate-700 mb-1">
                Fecha / Horario *
              </label>
              <input
                id="nv-date"
                type="text"
                maxLength={80}
                value={dateLabel}
                onChange={(e) => setDateLabel(e.target.value)}
                placeholder="Ej. Jueves · 23:55h"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="nv-zone" className="block text-xs font-semibold text-slate-700 mb-1">
                Zona / Barrio (opcional)
              </label>
              <input
                id="nv-zone"
                type="text"
                maxLength={100}
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                placeholder="Ej. Zona Centro / Paseo Marítimo"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="nv-tag" className="block text-xs font-semibold text-slate-700 mb-1">
                Etiqueta destacada (opcional)
              </label>
              <input
                id="nv-tag"
                type="text"
                maxLength={40}
                value={statusTag}
                onChange={(e) => setStatusTag(e.target.value)}
                placeholder="Ej. Últimas entradas"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label htmlFor="nv-desc" className="block text-xs font-semibold text-slate-700 mb-1">
              Descripción breve (opcional)
            </label>
            <textarea
              id="nv-desc"
              rows={3}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ambiente, música, descuentos con carné UCA, previas..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 resize-y"
            />
          </div>

          <div>
            <label htmlFor="nv-url" className="block text-xs font-semibold text-slate-700 mb-1">
              Enlace externo de compra (opcional)
            </label>
            <input
              id="nv-url"
              type="url"
              maxLength={500}
              value={ticketUrl}
              onChange={(e) => setTicketUrl(e.target.value)}
              placeholder="https://www.fourvenues.com/..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900"
            />
          </div>

          <PhotoPicker
            value={imageUrl}
            onChange={setImageUrl}
            label="Imagen o cartel (opcional)"
            shape="wide"
            onNotify={onNotify}
          />

          <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 rounded accent-[#2563EB]"
            />
            <span>Mostrar inmediatamente en la sección de Inicio</span>
          </label>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {editingId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>
                {submitting
                  ? 'Guardando...'
                  : editingId
                  ? 'Guardar cambios'
                  : 'Publicar entrada en Inicio'}
              </span>
            </button>
            {editingId && (
              <button
                type="button"
                disabled={submitting}
                onClick={resetForm}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Cancelar
              </button>
            )}
          </div>
        </form>

        {/* List of current entries */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-base text-slate-900">
              Entradas y eventos guardados ({events.length})
            </h3>
          </div>

          {events.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4">
              <PartyPopper className="w-9 h-9 text-pink-500 mx-auto" />
              <div className="space-y-1">
                <p className="font-bold text-slate-900 text-sm">
                  No hay entradas ni eventos de bares o discotecas publicados
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Usa el formulario de la izquierda para crear la primera entrada. En Inicio se
                  muestra un estado vacío limpio hasta que publiques una.
                </p>
              </div>
              <button
                type="button"
                disabled={importing}
                onClick={() => void handleImportInitial()}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>
                  {importing
                    ? 'Guardando en Firestore...'
                    : 'Cargar las 3 entradas de ejemplo en Firestore'}
                </span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {events.map((ev) => {
                const safeHref = getSafeExternalHref(ev.ticketUrl || '');
                const isToggling = togglingId === ev.id;
                const isEditingThis = editingId === ev.id;

                return (
                  <article
                    key={ev.id}
                    className={`bg-white rounded-2xl border p-4 sm:p-5 transition-colors ${
                      isEditingThis
                        ? 'border-[#2563EB] ring-1 ring-[#2563EB]/30'
                        : ev.isActive
                        ? 'border-slate-200'
                        : 'border-slate-200/80 opacity-80'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row gap-4">
                      {ev.imageUrl ? (
                        <div className="w-full sm:w-28 h-32 sm:h-24 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                          <img
                            src={ev.imageUrl}
                            alt={ev.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="hidden sm:flex w-16 h-16 rounded-xl bg-pink-500/10 border border-pink-500/20 text-pink-600 dark:text-amber-300 items-center justify-center shrink-0">
                          <Ticket className="w-6 h-6" />
                        </div>
                      )}

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                          <span
                            className={`px-2 py-0.5 rounded-md border ${
                              ev.isActive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {ev.isActive ? 'Visible en Inicio' : 'Oculta'}
                          </span>
                          {ev.statusTag && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300">
                              {ev.statusTag}
                            </span>
                          )}
                          <span className="text-slate-500 inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {ev.dateLabel}
                          </span>
                        </div>

                        <h4 className="font-display font-bold text-base text-slate-900 leading-snug">
                          {ev.title}
                        </h4>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          <span className="font-semibold text-pink-600 dark:text-amber-300 inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            {ev.venue}
                          </span>
                          {ev.zone && <span className="text-slate-500">{ev.zone}</span>}
                          <span className="font-bold text-slate-900">{ev.priceLabel}</span>
                        </div>

                        {ev.description && (
                          <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                            {ev.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        {safeHref ? (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1"
                          >
                            <span>Enlace de entradas</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span className="text-[11px] text-slate-400">Sin enlace externo</span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(ev)}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>

                        <button
                          type="button"
                          disabled={isToggling}
                          onClick={() => void handleToggleActive(ev)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border disabled:opacity-60 ${
                            ev.isActive
                              ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {ev.isActive ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Ocultar</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>Mostrar</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setEventToDelete(ev)}
                          className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Eliminar</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Delete confirmation modal */}
      <Modal
        isOpen={Boolean(eventToDelete)}
        onClose={() => {
          if (!deleting) setEventToDelete(null);
        }}
        title={
          <span className="inline-flex items-center gap-2 text-rose-600">
            <Trash2 className="w-4 h-4" />
            <span>Eliminar entrada</span>
          </span>
        }
      >
        {eventToDelete && (
          <div className="p-4 sm:p-5 space-y-4">
            <p className="text-sm text-slate-700 leading-relaxed">
              ¿Seguro que quieres eliminar <strong>«{eventToDelete.title}»</strong> (
              {eventToDelete.venue})? Dejará de aparecer inmediatamente en Inicio.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setEventToDelete(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleting ? 'Eliminando...' : 'Sí, eliminar'}</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
