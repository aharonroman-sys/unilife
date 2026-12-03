import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Lock,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { Modal } from './Modal';
import { processPublicationGooglePay } from '../services/firestoreService';
import type { PaidPublicationSection } from '../types/unilife';

interface GooglePayPaymentsClient {
  isReadyToPay(request: Record<string, unknown>): Promise<{ result: boolean }>;
  createButton(options: {
    onClick: () => void;
    buttonColor?: 'default' | 'black' | 'white';
    buttonType?: 'buy' | 'pay' | 'plain' | 'checkout' | 'short';
    buttonSizeMode?: 'static' | 'fill';
    buttonLocale?: string;
  }): HTMLElement;
  loadPaymentData(request: Record<string, unknown>): Promise<unknown>;
}

declare global {
  interface Window {
    google?: {
      payments?: {
        api?: {
          PaymentsClient: new (options: {
            environment: 'TEST' | 'PRODUCTION';
          }) => GooglePayPaymentsClient;
        };
      };
    };
  }
}

const GOOGLE_PAY_SCRIPT_SRC = 'https://pay.google.com/gp/p/js/pay.js';
let googlePayScriptPromise: Promise<void> | null = null;

function loadGooglePayScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Entorno sin navegador'));
  }
  if (window.google?.payments?.api?.PaymentsClient) {
    return Promise.resolve();
  }
  if (googlePayScriptPromise) {
    return googlePayScriptPromise;
  }
  googlePayScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GOOGLE_PAY_SCRIPT_SRC}"]`
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('No se pudo cargar Google Pay SDK')),
        { once: true }
      );
      return;
    }
    const script = document.createElement('script');
    script.src = GOOGLE_PAY_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      googlePayScriptPromise = null;
      reject(new Error('No se pudo cargar Google Pay SDK'));
    };
    document.head.appendChild(script);
  });
  return googlePayScriptPromise;
}

export function formatEur(amount: number): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

interface GooglePayCheckoutModalProps {
  isOpen: boolean;
  section: PaidPublicationSection;
  listingId: string;
  listingTitle: string;
  amountEur: number;
  onClose: () => void;
  onSuccess: (result: {
    transactionId: string;
    listingId: string;
    amountEur: number;
  }) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function GooglePayCheckoutModal({
  isOpen,
  section,
  listingId,
  listingTitle,
  amountEur,
  onClose,
  onSuccess,
  onNotify,
}: GooglePayCheckoutModalProps) {
  const buttonContainerRef = useRef<HTMLDivElement | null>(null);
  const clientRef = useRef<GooglePayPaymentsClient | null>(null);

  const clientEnv: 'TEST' | 'PRODUCTION' =
    import.meta.env.VITE_GOOGLE_PAY_ENVIRONMENT === 'PRODUCTION' ? 'PRODUCTION' : 'TEST';

  const [serverEnv, setServerEnv] = useState<'TEST' | 'PRODUCTION'>(clientEnv);
  const [sdkState, setSdkState] = useState<'loading' | 'ready' | 'unsupported'>('loading');
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showFallbackForm, setShowFallbackForm] = useState(false);
  const [fallbackDigits, setFallbackDigits] = useState('4242');

  const conceptLabel =
    section === 'pisos' ? 'Publicación en Pisos' : 'Publicación en Guía Estudiantil';
  const isFreeTariff = amountEur <= 0;

  const basePaymentRequest = useMemo(() => {
    const allowedAuthMethods = ['PAN_ONLY', 'CRYPTOGRAM_3DS'];
    const allowedCardNetworks = ['MASTERCARD', 'VISA'];
    const stripePublishableKey = (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || '').trim();
    const merchantId = (import.meta.env.VITE_GOOGLE_PAY_MERCHANT_ID || '').trim();
    const gatewayName = (import.meta.env.VITE_GOOGLE_PAY_GATEWAY || 'stripe').trim();

    const tokenizationSpecification = stripePublishableKey
      ? {
          type: 'PAYMENT_GATEWAY',
          parameters: {
            gateway: gatewayName,
            'stripe:version': '2020-08-27',
            'stripe:publishableKey': stripePublishableKey,
          },
        }
      : {
          type: 'PAYMENT_GATEWAY',
          parameters: {
            gateway: 'example',
            gatewayMerchantId: merchantId || 'exampleGatewayMerchantId',
          },
        };

    return {
      apiVersion: 2,
      apiVersionMinor: 0,
      allowedPaymentMethods: [
        {
          type: 'CARD',
          parameters: {
            allowedAuthMethods,
            allowedCardNetworks,
          },
          tokenizationSpecification,
        },
      ],
      merchantInfo: {
        ...(merchantId ? { merchantId } : {}),
        merchantName: 'UniLife Algeciras',
      },
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setErrorMsg(null);
      setProcessing(false);
      setShowFallbackForm(false);
      return;
    }

    let cancelled = false;

    fetch('/api/payments/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: { environment?: string } | null) => {
        if (!cancelled && cfg?.environment === 'PRODUCTION') {
          setServerEnv('PRODUCTION');
        } else if (!cancelled && cfg?.environment === 'TEST') {
          setServerEnv('TEST');
        }
      })
      .catch(() => undefined);

    if (isFreeTariff) {
      setSdkState('ready');
      return;
    }

    setSdkState('loading');
    loadGooglePayScript()
      .then(async () => {
        if (cancelled) return;
        const PaymentsClient = window.google?.payments?.api?.PaymentsClient;
        if (!PaymentsClient) {
          setSdkState('unsupported');
          return;
        }
        const client = new PaymentsClient({ environment: serverEnv });
        clientRef.current = client;

        const isReadyRes = await client.isReadyToPay({
          apiVersion: 2,
          apiVersionMinor: 0,
          allowedPaymentMethods: [
            {
              type: 'CARD',
              parameters: {
                allowedAuthMethods: ['PAN_ONLY', 'CRYPTOGRAM_3DS'],
                allowedCardNetworks: ['MASTERCARD', 'VISA'],
              },
            },
          ],
        });

        if (cancelled) return;
        if (isReadyRes.result) {
          setSdkState('ready');
        } else {
          setSdkState('unsupported');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSdkState('unsupported');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, isFreeTariff, serverEnv]);

  const handleGooglePayClick = useCallback(async () => {
    if (!clientRef.current || processing || !listingId) return;
    setErrorMsg(null);

    const paymentDataRequest = {
      ...basePaymentRequest,
      transactionInfo: {
        totalPriceStatus: 'FINAL',
        totalPriceLabel: conceptLabel,
        totalPrice: amountEur.toFixed(2),
        currencyCode: 'EUR',
        countryCode: 'ES',
      },
    };

    try {
      const paymentData = await clientRef.current.loadPaymentData(paymentDataRequest);
      setProcessing(true);
      const result = await processPublicationGooglePay({
        section,
        listingId,
        paymentMethod: 'google_pay',
        paymentData,
      });
      onNotify(
        `Pago confirmado (${formatEur(result.amountEur)}). Tu anuncio ya está publicado.`
      );
      onSuccess({
        transactionId: result.transactionId,
        listingId: result.listingId,
        amountEur: result.amountEur,
      });
    } catch (err: unknown) {
      const gpayErr = err as { statusCode?: string; statusMessage?: string; message?: string };
      if (gpayErr?.statusCode === 'CANCELED') {
        const cancelMsg =
          'Has cerrado la ventana de Google Pay. Todos los datos y fotos de tu anuncio siguen guardados.';
        setErrorMsg(cancelMsg);
        onNotify(cancelMsg, 'info');
        return;
      }
      const msg =
        gpayErr?.message ||
        gpayErr?.statusMessage ||
        'No se pudo completar el pago con Google Pay. Tus datos siguen guardados para reintentarlo.';
      setErrorMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setProcessing(false);
    }
  }, [
    amountEur,
    basePaymentRequest,
    conceptLabel,
    listingId,
    onNotify,
    onSuccess,
    processing,
    section,
  ]);

  useEffect(() => {
    const container = buttonContainerRef.current;
    if (!isOpen || isFreeTariff || sdkState !== 'ready' || !container || !clientRef.current) {
      return;
    }
    container.innerHTML = '';
    const gpayBtn = clientRef.current.createButton({
      onClick: () => {
        void handleGooglePayClick();
      },
      buttonColor: 'black',
      buttonType: 'pay',
      buttonSizeMode: 'fill',
      buttonLocale: 'es',
    });
    container.appendChild(gpayBtn);

    return () => {
      container.innerHTML = '';
    };
  }, [isOpen, isFreeTariff, sdkState, handleGooglePayClick]);

  const handleFreeConfirm = async () => {
    if (processing || !listingId) return;
    setErrorMsg(null);
    setProcessing(true);
    try {
      const result = await processPublicationGooglePay({
        section,
        listingId,
        paymentMethod: 'google_pay',
      });
      onNotify('Publicación activada sin coste (tarifa actual: 0,00 €).');
      onSuccess({
        transactionId: result.transactionId,
        listingId: result.listingId,
        amountEur: result.amountEur,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo activar la publicación.';
      setErrorMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleFallbackCardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processing || !listingId) return;
    const cleanDigits = fallbackDigits.replace(/\D/g, '').slice(-4);
    if (cleanDigits.length !== 4) {
      setErrorMsg('Introduce los 4 dígitos de la tarjeta de prueba (ej. 4242).');
      return;
    }
    setErrorMsg(null);
    setProcessing(true);
    try {
      const result = await processPublicationGooglePay({
        section,
        listingId,
        paymentMethod: 'card_fallback',
        fallbackCardLast4: cleanDigits,
      });
      onNotify(
        `Pago confirmado (${formatEur(result.amountEur)}). Tu anuncio ya está publicado.`
      );
      onSuccess({
        transactionId: result.transactionId,
        listingId: result.listingId,
        amountEur: result.amountEur,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error procesando el pago de prueba.';
      setErrorMsg(msg);
      onNotify(msg, 'error');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!processing) onClose();
      }}
      dismissible={!processing}
      maxWidthClass="max-w-md"
      title={
        <span className="inline-flex items-center gap-2">
          <Wallet className="w-4 h-4 text-[#2563EB]" />
          <span>Pago de publicación</span>
        </span>
      }
    >
      <div className="p-4 sm:p-5 space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#2563EB]">{conceptLabel}</span>
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                serverEnv === 'PRODUCTION'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {serverEnv === 'PRODUCTION' ? 'Google Pay Live' : 'Google Pay · Modo Pruebas (TEST)'}
            </span>
          </div>

          <div>
            <p className="text-xs text-slate-500">Anuncio guardado como borrador pendiente de pago</p>
            <p className="text-sm font-bold text-slate-900 mt-0.5 line-clamp-2">{listingTitle}</p>
          </div>

          <div className="pt-2.5 border-t border-slate-200/80 flex items-baseline justify-between gap-3">
            <span className="text-xs font-semibold text-slate-600">Total a pagar (EUR)</span>
            <span className="font-display text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatEur(amountEur)}
            </span>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {isFreeTariff ? (
          <button
            type="button"
            disabled={processing}
            onClick={handleFreeConfirm}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{processing ? 'Activando publicación...' : 'Activar publicación gratuita'}</span>
          </button>
        ) : sdkState === 'loading' ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 py-4 px-3 text-center text-xs text-slate-600">
            Cargando pasarela oficial de Google Pay / Google Wallet...
          </div>
        ) : sdkState === 'ready' ? (
          <div className="space-y-3">
            <div
              ref={buttonContainerRef}
              className={`w-full min-h-[46px] flex items-center justify-center ${
                processing ? 'opacity-60 pointer-events-none' : ''
              }`}
            />
            {processing && (
              <p className="text-center text-xs font-semibold text-[#2563EB]">
                Verificando pago con el servidor y activando tu anuncio...
              </p>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2.5 text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Google Pay no está disponible en este navegador o dispositivo</p>
                <p className="text-amber-800 mt-0.5 leading-relaxed">
                  Para pagar con Google Wallet usa Google Chrome o un dispositivo Android compatible con
                  sesión iniciada en Google. Tu borrador se conserva intacto.
                </p>
              </div>
            </div>

            {serverEnv === 'TEST' && !showFallbackForm && (
              <button
                type="button"
                onClick={() => setShowFallbackForm(true)}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white hover:bg-amber-100/70 border border-amber-300 text-amber-900 font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Usar método alternativo de pruebas (Tarjeta TEST)</span>
              </button>
            )}
          </div>
        )}

        {serverEnv === 'TEST' && showFallbackForm && sdkState === 'unsupported' && !isFreeTariff && (
          <form
            onSubmit={handleFallbackCardSubmit}
            className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Tarjeta de prueba (solo entorno TEST)</span>
              </span>
              <span className="text-[11px] font-semibold text-slate-500">4242 · TEST</span>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Últimos 4 dígitos de tarjeta de prueba
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                required
                value={fallbackDigits}
                onChange={(e) => setFallbackDigits(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4242"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono font-bold"
              />
            </div>
            <button
              type="submit"
              disabled={processing}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              {processing ? 'Procesando pago...' : `Pagar ${formatEur(amountEur)} (Prueba)`}
            </button>
          </form>
        )}

        <div className="flex items-start gap-2 text-[11px] text-slate-500 pt-1">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>
            El importe se verifica directamente en el servidor antes de activar el anuncio. Si cancelas
            o falla el cobro, no perderás ningún dato ni fotografía.
          </span>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
            <Lock className="w-3 h-3" />
            Pago cifrado · EUR (ES)
          </span>
          <button
            type="button"
            disabled={processing}
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            Cancelar y guardar borrador
          </button>
        </div>
      </div>
    </Modal>
  );
}
