import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  MapPin,
  MousePointerClick,
  PartyPopper,
  Send,
  Sparkles,
  Ticket,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  createFiestaStripeCheckoutSession,
  createFiestaUniversitaria,
  deleteFiestaUniversitaria,
  getSafeExternalHref,
} from '../services/firestoreService';
import type {
  FiestaUniversitaria,
  PublicationFeesConfig,
  UserProfile,
} from '../types/unilife';
import { PhotoPicker } from './PhotoPicker';

interface FiestasBusinessSectionProps {
  user: User | null;
  userProfile: UserProfile | null;
  fiestas: FiestaUniversitaria[];
  publicationFees: PublicationFeesConfig;
  verifyingCheckout?: boolean;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info' | 'penalty') => void;
}

function formatFiestaDateDisplay(raw: string): string {
  if (!raw) return 'Fecha por confirmar';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleString('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function FiestasBusinessSection({
  user,
  userProfile,
  fiestas,
  publicationFees,
  verifyingCheckout = false,
  onNotify,
}: FiestasBusinessSectionProps) {
  const [titulo, setTitulo] = useState('');
  const [discoteca, setDiscoteca] = useState('');
  const [fecha, setFecha] = useState('');
  const [imagenUrl, setImagenUrl] = useState('');
  const [ticketUrl, setTicketUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [payingFiestaId, setPayingFiestaId] = useState<string | null>(null);
  const [testFallbackFiestaId, setTestFallbackFiestaId] = useState<string | null>(null);
  const [paymentErrorById, setPaymentErrorById] = useState<Record<string, string>>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const baseFee = Number(publicationFees?.precio_publicacion_fiesta ?? 19.99);

  const myFiestas = useMemo(() => {
    if (!user) return [];
    return fiestas.filter((f) => f.creadorId === user.uid);
  }, [fiestas, user]);

  const handleSubmitFiesta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onNotify('Inicia sesión con tu cuenta de empresario para enviar una fiesta.', 'error');
      return;
    }
    if (userProfile?.isBanned) {
      onNotify('Tu cuenta está suspendida actualmente.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await createFiestaUniversitaria({
        titulo,
        discoteca,
        fecha,
        imagenUrl,
        ticketUrl,
        creadorId: user.uid,
        creadorNombre:
          userProfile?.businessName || userProfile?.name || user.displayName || 'Promotor Local',
        creadorRol: 'empresario',
        tasaAplicada: baseFee,
      });
      setTitulo('');
      setDiscoteca('');
      setFecha('');
      setImagenUrl('');
      setTicketUrl('');
      onNotify(
        'Solicitud enviada. Un moderador la revisará para habilitar el pago y su publicación.',
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudo enviar la solicitud de fiesta.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartStripeCheckout = async (fiesta: FiestaUniversitaria, simulateTest = false) => {
    if (!user) return;
    setPayingFiestaId(fiesta.id);
    setPaymentErrorById((prev) => {
      const next = { ...prev };
      delete next[fiesta.id];
      return next;
    });
    try {
      const res = await createFiestaStripeCheckoutSession({
        fiestaId: fiesta.id,
        simulateTestCheckout: simulateTest,
      });

      if (res.stripeNotConfigured) {
        if (res.canSimulateTest) {
          setTestFallbackFiestaId(fiesta.id);
          onNotify(
            'Stripe no tiene clave secreta configurada. Puedes completar una simulación en modo TEST.',
            'info'
          );
        } else {
          const msg = res.error || 'Stripe no está configurado en el servidor.';
          setPaymentErrorById((prev) => ({ ...prev, [fiesta.id]: msg }));
          onNotify(msg, 'error');
        }
        return;
      }

      if (res.freeTariff || res.alreadyPublished || res.simulatedTest) {
        setTestFallbackFiestaId(null);
        onNotify(
          res.simulatedTest
            ? 'Pago simulado en modo TEST completado. ¡Tu fiesta ya está publicada en Inicio!'
            : '¡Tu fiesta ya está publicada en Inicio!',
          'success'
        );
        return;
      }

      if (res.url) {
        window.location.href = res.url;
        return;
      }

      throw new Error('Stripe Checkout no devolvió una URL de pago válida.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo iniciar el pago con Stripe.';
      setPaymentErrorById((prev) => ({ ...prev, [fiesta.id]: msg }));
      onNotify(msg, 'error');
    } finally {
      setPayingFiestaId(null);
    }
  };

  return (
    <section aria-label="Promocionar Fiesta Universitaria" className="space-y-6">
      {/* Commercial Promo Banner */}
      <div className="theme-card rounded-2xl border p-5 sm:p-6 bg-gradient-to-br from-amber-500/10 via-pink-500/8 to-violet-600/10 border-amber-300/70 dark:border-amber-500/35">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-pink-600 dark:text-amber-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Escaparate Oficial del Campus · Fiestas Universitarias</span>
            </span>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 leading-tight">
              Promociona tu fiesta con nosotros y llega directo a todos los estudiantes del campus
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Publica tu cartel y enlace directo de venta (Fourvenues, Enterticket o tu web oficial)
              en la portada principal de UniLife Algeciras. Podrás seguir en tiempo real cuántas
              visitas recibe tu enlace de entradas.
            </p>
          </div>

          <div className="shrink-0 rounded-2xl border border-amber-300/70 bg-white/85 dark:bg-slate-900/60 px-4 py-3 text-left lg:text-right">
            <p className="text-[11px] font-semibold text-slate-500">
              Tarifa estándar de promoción
            </p>
            <p className="font-display text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">
              {baseFee.toFixed(2)} €{' '}
              <span className="text-xs font-semibold text-slate-500">IVA incl.</span>
            </p>
            <p className="text-[11px] text-emerald-600 font-semibold mt-0.5">
              Pago único tras aprobación · Sin comisiones por entrada
            </p>
          </div>
        </div>
      </div>

      {verifyingCheckout && (
        <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3.5 flex items-center gap-3 text-xs sm:text-sm font-semibold text-blue-900">
          <Clock className="w-4 h-4 text-[#2563EB] shrink-0 animate-spin" />
          <span>Verificando tu pago con Stripe y activando tu fiesta en Inicio...</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Submission Form */}
        <form
          onSubmit={(e) => void handleSubmitFiesta(e)}
          className="lg:col-span-5 theme-card rounded-2xl border p-5 space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-pink-600 text-white flex items-center justify-center shrink-0">
              <PartyPopper className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base sm:text-lg text-slate-900">
                Solicitar promoción de fiesta
              </h2>
              <p className="text-xs text-slate-500">
                Revisaremos el evento antes de habilitar el pago con Stripe.
              </p>
            </div>
          </div>

          <div>
            <label
              htmlFor="fiesta-titulo"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Nombre del evento o fiesta
            </label>
            <input
              id="fiesta-titulo"
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ej. Noche Universitaria Halloween · Algeciras"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-pink-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="fiesta-discoteca"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Discoteca o local
              </label>
              <input
                id="fiesta-discoteca"
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={discoteca}
                onChange={(e) => setDiscoteca(e.target.value)}
                placeholder="Ej. Sala Mamba / Botavara"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-pink-500"
              />
            </div>

            <div>
              <label
                htmlFor="fiesta-fecha"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Fecha y hora
              </label>
              <input
                id="fiesta-fecha"
                type="datetime-local"
                required
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-pink-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="fiesta-ticket-url"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Enlace de compra de entradas (Fourvenues, Enterticket, web...)
            </label>
            <input
              id="fiesta-ticket-url"
              type="url"
              required
              maxLength={600}
              value={ticketUrl}
              onChange={(e) => setTicketUrl(e.target.value)}
              placeholder="https://www.fourvenues.com/..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-pink-500"
            />
          </div>

          <PhotoPicker
            value={imagenUrl}
            onChange={setImagenUrl}
            label="Cartel promocional de la fiesta (obligatorio)"
            shape="wide"
            onNotify={onNotify}
          />

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600 leading-relaxed">
            <strong>Flujo de publicación:</strong> 1) Envías el evento gratis a revisión · 2)
            Moderación confirma la tasa ({baseFee.toFixed(2)} € base) · 3) Pagas con Stripe y tu
            cartel se publica al instante en Inicio.
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 via-pink-500 to-violet-600 hover:brightness-105 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Enviando solicitud...' : 'Enviar solicitud a revisión'}</span>
          </button>
        </form>

        {/* My Fiestas & Payment Status */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base sm:text-lg text-slate-900">
                Mis Fiestas y Estado de Pago
              </h2>
              <p className="text-xs text-slate-500">
                Gestiona tus solicitudes aprobadas, completa el pago con Stripe y consulta tus clics.
              </p>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 tabular-nums">
              {myFiestas.length} {myFiestas.length === 1 ? 'evento' : 'eventos'}
            </span>
          </div>

          {myFiestas.length === 0 ? (
            <div className="theme-card rounded-2xl border p-8 text-center space-y-2">
              <Ticket className="w-9 h-9 text-pink-500 mx-auto" />
              <p className="font-bold text-slate-900 text-sm sm:text-base">
                Todavía no has enviado ninguna fiesta
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Rellena el formulario con el cartel y tu enlace de Fourvenues o Enterticket para
                promocionar tu próximo evento universitario en UniLife Algeciras.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {myFiestas.map((fiesta) => {
                const safeHref = getSafeExternalHref(fiesta.ticketUrl);
                const feeEur = Number(fiesta.tasaAplicada ?? baseFee);
                const clicks = Math.max(0, Math.round(Number(fiesta.contadorClics) || 0));
                const isPaying = payingFiestaId === fiesta.id;
                const paymentErr = paymentErrorById[fiesta.id];

                return (
                  <article
                    key={fiesta.id}
                    className="theme-card rounded-2xl border p-4 sm:p-5 space-y-3.5"
                  >
                    <div className="flex flex-col sm:flex-row gap-4">
                      <div className="w-full sm:w-28 h-40 sm:h-32 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 flex items-center justify-center">
                        {fiesta.imagenUrl ? (
                          <img
                            src={fiesta.imagenUrl}
                            alt={fiesta.titulo}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <PartyPopper className="w-8 h-8 text-pink-500" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {fiesta.estado === 'pendiente_revision' && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                              <Clock className="w-3.5 h-3.5" />
                              <span>Pendiente de revisión por moderación</span>
                            </span>
                          )}
                          {fiesta.estado === 'aprobada_pendiente_pago' && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-[#2563EB] text-xs font-bold">
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>Aprobada · Pendiente de pago ({feeEur.toFixed(2)} €)</span>
                            </span>
                          )}
                          {fiesta.estado === 'publicada' && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                Publicada ·{' '}
                                {feeEur > 0 ? `Tasa pagada (${feeEur.toFixed(2)} €)` : 'Promoción gratuita'}
                              </span>
                            </span>
                          )}
                          {fiesta.estado === 'rechazada' && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Rechazada / Oculta</span>
                            </span>
                          )}

                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-violet-50 border border-violet-200 text-violet-700 text-xs font-bold tabular-nums">
                            <MousePointerClick className="w-3.5 h-3.5" />
                            <span>
                              {clicks} {clicks === 1 ? 'visita' : 'visitas'} al enlace de entradas
                            </span>
                          </span>
                        </div>

                        <h3 className="font-display font-bold text-base sm:text-lg text-slate-900 leading-snug">
                          {fiesta.titulo}
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1 font-semibold text-pink-600 dark:text-amber-300">
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            {fiesta.discoteca}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                            {formatFiestaDateDisplay(fiesta.fecha)}
                          </span>
                          {safeHref && (
                            <a
                              href={safeHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#2563EB] font-semibold hover:underline"
                            >
                              <span>Ver enlace tickets</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>

                        {fiesta.estado === 'rechazada' && fiesta.motivoRechazo && (
                          <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                            <strong>Motivo:</strong> {fiesta.motivoRechazo}
                          </p>
                        )}
                      </div>
                    </div>

                    {fiesta.estado === 'aprobada_pendiente_pago' && (
                      <div className="pt-3 border-t border-slate-200 space-y-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <p className="text-xs text-slate-600">
                            Tu fiesta ha sido aprobada. Abona la tasa única de{' '}
                            <strong className="text-slate-900 tabular-nums">
                              {feeEur.toFixed(2)} € (IVA incl.)
                            </strong>{' '}
                            para publicarla automáticamente en Inicio.
                          </p>
                          <button
                            type="button"
                            disabled={isPaying}
                            onClick={() => void handleStartStripeCheckout(fiesta, false)}
                            className="shrink-0 min-h-[42px] px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                          >
                            <CreditCard className="w-4 h-4" />
                            <span>
                              {isPaying
                                ? 'Conectando con Stripe...'
                                : feeEur === 0
                                  ? 'Activar publicación gratuita (0,00 €)'
                                  : `Pagar Tasa con Stripe (${feeEur.toFixed(2)} €) para Publicar`}
                            </span>
                          </button>
                        </div>

                        {testFallbackFiestaId === fiesta.id && (
                          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <p className="text-xs text-amber-900">
                              <strong>Entorno de Pruebas (TEST):</strong> No hay clave{' '}
                              <code className="font-mono">STRIPE_SECRET_KEY</code> activa en el
                              servidor. Puedes simular el pago para probar la publicación automática.
                            </p>
                            <button
                              type="button"
                              disabled={isPaying}
                              onClick={() => void handleStartStripeCheckout(fiesta, true)}
                              className="shrink-0 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                            >
                              Simular pago Stripe (Modo TEST)
                            </button>
                          </div>
                        )}

                        {paymentErr && (
                          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            <span>{paymentErr}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {fiesta.estado !== 'publicada' && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={deletingId === fiesta.id}
                          onClick={async () => {
                            setDeletingId(fiesta.id);
                            try {
                              await deleteFiestaUniversitaria(fiesta.id);
                              onNotify('Solicitud eliminada', 'info');
                            } catch {
                              onNotify('No se pudo eliminar la solicitud', 'error');
                            } finally {
                              setDeletingId(null);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Retirar solicitud</span>
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
