import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from '@stripe/react-stripe-js';
import { loadStripe, type Stripe as StripeJs } from '@stripe/stripe-js';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Lock,
  Receipt,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { Modal } from './Modal';
import {
  confirmStripePublicationPayment,
  createStripePublicationIntent,
  fetchStripeTaxPreview,
  PaymentApiError,
  processPublicationGooglePay,
  type StripeBillingDetails,
  type StripeTaxBreakdown,
} from '../services/firestoreService';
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
let cachedStripeJsPromise: Promise<StripeJs | null> | null = null;
let cachedStripePubKey = '';

function getStripeJsPromise(): Promise<StripeJs | null> | null {
  const pubKey = (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || '').trim();
  if (!/^pk_(test|live)_[a-zA-Z0-9]+$/.test(pubKey)) return null;
  if (cachedStripeJsPromise && cachedStripePubKey === pubKey) {
    return cachedStripeJsPromise;
  }
  cachedStripePubKey = pubKey;
  cachedStripeJsPromise = loadStripe(pubKey);
  return cachedStripeJsPromise;
}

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

function formatGooglePayTotalPrice(amountEur: number): string {
  const cents = Math.max(0, Math.round(Number(amountEur) * 100));
  return (cents / 100).toFixed(2).replace(',', '.');
}

function computeLocalInclusiveFallback(amountEur: number): StripeTaxBreakdown {
  const total = Math.max(0, Math.round(amountEur * 100) / 100);
  if (total === 0) {
    return {
      currency: 'EUR',
      amountEur: 0,
      subtotalEur: 0,
      taxAmountEur: 0,
      taxRatePercent: 0,
      taxBehavior: 'inclusive',
      taxCountry: 'ES',
      stripeCalculationId: null,
      taxSource: 'zero_fee',
    };
  }
  const subtotal = Math.round((total / 1.21) * 100) / 100;
  const tax = Math.round((total - subtotal) * 100) / 100;
  return {
    currency: 'EUR',
    amountEur: total,
    subtotalEur: subtotal,
    taxAmountEur: tax,
    taxRatePercent: 21,
    taxBehavior: 'inclusive',
    taxCountry: 'ES',
    stripeCalculationId: null,
    taxSource: 'es_iva_inclusive',
  };
}

function formatExactPaymentError(err: unknown): { userMsg: string; technical: string } {
  if (err instanceof PaymentApiError) {
    const technical = err.technicalDetail || err.message;
    const userMsg = err.message.startsWith('No se pudo procesar el pago:')
      ? err.message
      : `No se pudo procesar el pago: [${technical}]`;
    return { userMsg, technical };
  }
  if (err instanceof Error) {
    const technical = err.message || err.name || 'Error desconocido';
    const userMsg = technical.startsWith('No se pudo procesar el pago:')
      ? technical
      : `No se pudo procesar el pago: [${technical}]`;
    return { userMsg, technical };
  }
  let serialized = '';
  try {
    serialized = JSON.stringify(err);
  } catch {
    serialized = String(err);
  }
  const technical = serialized || 'Error desconocido';
  return {
    userMsg: `No se pudo procesar el pago: [${technical}]`,
    technical,
  };
}

function translateStripeErrorToSpanish(error: {
  code?: string;
  decline_code?: string;
  message?: string;
}): string {
  const code = error.decline_code || error.code || '';
  switch (code) {
    case 'card_declined':
      return 'Tu tarjeta ha sido rechazada. Prueba con otra tarjeta o verifica los datos.';
    case 'insufficient_funds':
      return 'Fondos insuficientes en la tarjeta.';
    case 'expired_card':
      return 'La tarjeta ha caducado. Usa una fecha de caducidad futura.';
    case 'incorrect_cvc':
      return 'El código de seguridad (CVC) no es correcto.';
    case 'incorrect_number':
    case 'invalid_number':
      return 'El número de tarjeta no es válido.';
    case 'incomplete_number':
      return 'Introduce el número de tarjeta completo.';
    case 'incomplete_expiry':
      return 'Introduce la fecha de caducidad completa.';
    case 'incomplete_cvc':
      return 'Introduce el código CVC completo.';
    case 'processing_error':
      return 'Error temporal al procesar la tarjeta. Inténtalo de nuevo.';
    default:
      return error.message || 'No se pudo confirmar el pago con Stripe.';
  }
}

interface StripePaymentFormProps {
  section: PaidPublicationSection;
  listingId: string;
  paymentIntentId: string;
  amountEur: number;
  processing: boolean;
  setProcessing: (value: boolean) => void;
  setErrorState: (msg: string | null, technicalDetail?: string | null) => void;
  onSuccess: (result: {
    transactionId: string;
    listingId: string;
    amountEur: number;
  }) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

function StripePaymentForm({
  section,
  listingId,
  paymentIntentId,
  amountEur,
  processing,
  setProcessing,
  setErrorState,
  onSuccess,
  onNotify,
}: StripePaymentFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [elementReady, setElementReady] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements || processing || !listingId) return;

    setErrorState(null, null);
    setProcessing(true);

    try {
      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        redirect: 'if_required',
        confirmParams: {
          return_url: window.location.href,
        },
      });

      if (error) {
        console.error('[Stripe PaymentElement] Error confirmPayment:', error);
        const spanishMsg = translateStripeErrorToSpanish(error);
        const detail = `${error.decline_code || error.code || error.type || 'stripe_error'}: ${
          error.message || JSON.stringify(error)
        }`;
        setErrorState(spanishMsg, `Origen: Stripe PaymentElement · ${detail}`);
        onNotify(spanishMsg, 'error');
        return;
      }

      const resolvedIntentId = paymentIntent?.id || paymentIntentId;
      if (paymentIntent?.status === 'processing') {
        const processingMsg =
          'Tu pago se está procesando. El anuncio no se publicará hasta que Stripe confirme el cobro.';
        setErrorState(processingMsg, 'Origen: Stripe PaymentIntent status=processing');
        onNotify(processingMsg, 'info');
        return;
      }

      if (paymentIntent && paymentIntent.status !== 'succeeded') {
        const detail = `Stripe PaymentIntent status=${paymentIntent.status}`;
        const msg = 'El pago no se ha completado. El anuncio no ha sido publicado.';
        setErrorState(msg, `Origen: ${detail}`);
        onNotify(msg, 'info');
        return;
      }

      const confirmed = await confirmStripePublicationPayment({
        section,
        listingId,
        paymentIntentId: resolvedIntentId,
      });

      onNotify(
        `Pago confirmado (${formatEur(confirmed.amountEur)}, IVA incl.). Tu anuncio ya está publicado.`
      );
      onSuccess({
        transactionId: confirmed.transactionId || resolvedIntentId,
        listingId: confirmed.listingId,
        amountEur: confirmed.amountEur,
      });
    } catch (err) {
      console.error('[Stripe PaymentElement] Error en activación en servidor:', err);
      const { userMsg, technical } = formatExactPaymentError(err);
      setErrorState(userMsg, `Origen: Validación en Servidor · ${technical}`);
      onNotify(userMsg, 'error');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
        <PaymentElement
          onReady={() => setElementReady(true)}
          options={{
            layout: 'tabs',
          }}
        />
      </div>
      <button
        type="submit"
        disabled={!stripe || !elements || !elementReady || processing}
        className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
      >
        <Lock className="w-4 h-4" />
        <span>
          {processing
            ? 'Verificando pago y activando anuncio...'
            : `Pagar ${formatEur(amountEur)} (IVA incluido)`}
        </span>
      </button>
    </form>
  );
}

interface GooglePayCheckoutModalProps {
  isOpen: boolean;
  section: PaidPublicationSection;
  listingId: string;
  listingTitle: string;
  amountEur: number;
  requireStripeElements?: boolean;
  isDraftSaved?: boolean;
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
  requireStripeElements = false,
  isDraftSaved = true,
  onClose,
  onSuccess,
  onNotify,
}: GooglePayCheckoutModalProps) {
  const buttonContainerRef = useRef<HTMLDivElement | null>(null);
  const clientRef = useRef<GooglePayPaymentsClient | null>(null);

  const clientEnv: 'TEST' | 'PRODUCTION' =
    import.meta.env.VITE_GOOGLE_PAY_ENVIRONMENT === 'PRODUCTION' ? 'PRODUCTION' : 'TEST';

  const [serverEnv, setServerEnv] = useState<'TEST' | 'PRODUCTION'>(clientEnv);
  const [serverStripeConfigured, setServerStripeConfigured] = useState(false);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [authoritativeFeeEur, setAuthoritativeFeeEur] = useState<number>(amountEur);
  const [stripeElementsReady, setStripeElementsReady] = useState(false);
  const [stripeClientSecret, setStripeClientSecret] = useState<string | null>(null);
  const [stripePaymentIntentId, setStripePaymentIntentId] = useState<string>('');
  const [loadingStripeIntent, setLoadingStripeIntent] = useState(false);

  const [sdkState, setSdkState] = useState<'loading' | 'ready' | 'unsupported'>('loading');
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [technicalErrorDetail, setTechnicalErrorDetail] = useState<string | null>(null);
  const [showFallbackForm, setShowFallbackForm] = useState(false);
  const [fallbackDigits, setFallbackDigits] = useState('4242');

  const [showBillingForm, setShowBillingForm] = useState(false);
  const [billingDetails, setBillingDetails] = useState<StripeBillingDetails>({
    country: 'ES',
    postalCode: '11201',
    city: 'Algeciras',
    line1: '',
    taxId: '',
  });
  const [taxBreakdown, setTaxBreakdown] = useState<StripeTaxBreakdown>(() =>
    computeLocalInclusiveFallback(amountEur)
  );
  const [updatingTax, setUpdatingTax] = useState(false);

  const billingDetailsRef = useRef(billingDetails);
  billingDetailsRef.current = billingDetails;

  const isDarkMode =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

  const stripePromise = useMemo(() => getStripeJsPromise(), []);

  const conceptLabel =
    section === 'pisos' ? 'Publicación en Pisos' : 'Publicación en Guía Estudiantil';
  const effectiveAmountEur = taxBreakdown.amountEur;
  const isFreeTariff = authoritativeFeeEur <= 0 && effectiveAmountEur <= 0;

  const setErrorState = useCallback((msg: string | null, technicalDetail: string | null = null) => {
    setErrorMsg(msg);
    setTechnicalErrorDetail(technicalDetail);
  }, []);

  const basePaymentRequest = useMemo(() => {
    const allowedAuthMethods = ['PAN_ONLY', 'CRYPTOGRAM_3DS'];
    const allowedCardNetworks = ['MASTERCARD', 'VISA'];
    const stripePublishableKey = (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || '').trim();
    const hasValidStripePubKey = /^pk_(test|live)_[a-zA-Z0-9]+$/.test(stripePublishableKey);
    const merchantId = (import.meta.env.VITE_GOOGLE_PAY_MERCHANT_ID || '').trim();
    const configuredGateway = (import.meta.env.VITE_GOOGLE_PAY_GATEWAY || 'stripe').trim();

    const useStripeGateway =
      configuredGateway === 'stripe' &&
      hasValidStripePubKey &&
      (serverEnv === 'PRODUCTION' || serverStripeConfigured);

    const tokenizationSpecification = useStripeGateway
      ? {
          type: 'PAYMENT_GATEWAY',
          parameters: {
            gateway: 'stripe',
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
        ...(serverEnv === 'PRODUCTION' && merchantId ? { merchantId } : {}),
        merchantName: 'UniLife Algeciras',
      },
    };
  }, [serverEnv, serverStripeConfigured]);

  const initStripePaymentSession = useCallback(
    async (billing: StripeBillingDetails, expectedFeeEur?: number) => {
      const targetFee = typeof expectedFeeEur === 'number' ? expectedFeeEur : authoritativeFeeEur;
      if (!listingId || targetFee <= 0) return;
      setLoadingStripeIntent(true);
      setErrorState(null, null);
      try {
        const attemptId = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        const res = await createStripePublicationIntent({
          section,
          listingId,
          billingDetails: billing,
          attemptId,
        });
        setTaxBreakdown({
          currency: 'EUR',
          amountEur: res.amountEur,
          subtotalEur: res.subtotalEur,
          taxAmountEur: res.taxAmountEur,
          taxRatePercent: res.taxRatePercent,
          taxBehavior: res.taxBehavior,
          taxCountry: res.taxCountry,
          stripeCalculationId: res.stripeCalculationId,
          taxSource: res.taxSource,
        });
        if (!res.freeTariff && res.clientSecret && res.paymentIntentId) {
          setStripeClientSecret(res.clientSecret);
          setStripePaymentIntentId(res.paymentIntentId);
        } else {
          setStripeClientSecret(null);
          setStripePaymentIntentId('');
        }
      } catch (err) {
        console.error('[Stripe Init] Error creando PaymentIntent:', err);
        setStripeClientSecret(null);
        setStripePaymentIntentId('');
        const { userMsg, technical } = formatExactPaymentError(err);
        setErrorState(
          userMsg,
          `Origen: Inicialización Stripe (/api/payments/stripe/create-payment-intent) · ${technical}`
        );
      } finally {
        setLoadingStripeIntent(false);
      }
    },
    [authoritativeFeeEur, listingId, section, setErrorState]
  );

  useEffect(() => {
    setAuthoritativeFeeEur(amountEur);
    setTaxBreakdown(computeLocalInclusiveFallback(amountEur));
  }, [amountEur]);

  useEffect(() => {
    if (!isOpen) {
      setErrorState(null, null);
      setConfigError(null);
      setConfigLoaded(false);
      setProcessing(false);
      setShowFallbackForm(false);
      setStripeClientSecret(null);
      setStripePaymentIntentId('');
      setLoadingStripeIntent(false);
      return;
    }

    let cancelled = false;
    setConfigLoaded(false);
    setConfigError(null);

    const initGooglePay = (resolvedEnv: 'TEST' | 'PRODUCTION', feeToCharge: number) => {
      if (requireStripeElements || feeToCharge <= 0) {
        setSdkState('unsupported');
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
          const client = new PaymentsClient({ environment: resolvedEnv });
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
          setSdkState(isReadyRes.result ? 'ready' : 'unsupported');
        })
        .catch((sdkErr) => {
          console.error('[GooglePay SDK] Error comprobando isReadyToPay:', sdkErr);
          if (!cancelled) {
            setSdkState('unsupported');
          }
        });
    };

    fetch('/api/payments/config')
      .then(async (r) => {
        const contentType = r.headers.get('content-type') || '';
        const text = await r.text();
        if (!contentType.includes('application/json') && /^\s*</.test(text)) {
          console.error(
            '[Payment Config] /api/payments/config devolvió HTML en lugar de JSON:',
            r.status,
            text.slice(0, 120)
          );
          if (!cancelled) {
            setConfigError(
              'No se pudo cargar la configuración de pagos del servidor. El anuncio no ha sido publicado.'
            );
            setErrorState(
              'No se pudo consultar /api/payments/config. Por seguridad, el anuncio no se ha publicado.',
              `HTTP ${r.status} HTML en /api/payments/config.`
            );
          }
          return null;
        }
        return JSON.parse(text) as {
          environment?: string;
          stripeConfigured?: boolean;
          stripePublishableConfigured?: boolean;
          stripeElementsReady?: boolean;
          fees?: {
            precio_publicacion_pisos?: number;
            precio_publicacion_guia?: number;
          };
        };
      })
      .then((cfg) => {
        if (cancelled) return;
        setConfigLoaded(true);
        if (!cfg) {
          setStripeElementsReady(false);
          setSdkState('unsupported');
          return;
        }

        const resolvedEnv: 'TEST' | 'PRODUCTION' =
          cfg.environment === 'PRODUCTION' ? 'PRODUCTION' : 'TEST';
        setServerEnv(resolvedEnv);
        setServerStripeConfigured(Boolean(cfg.stripeConfigured));

        const serverFee =
          section === 'pisos'
            ? cfg.fees?.precio_publicacion_pisos
            : cfg.fees?.precio_publicacion_guia;
        const resolvedFee =
          typeof serverFee === 'number' && Number.isFinite(serverFee) && serverFee >= 0
            ? Math.round(serverFee * 100) / 100
            : amountEur;
        setAuthoritativeFeeEur(resolvedFee);
        setTaxBreakdown(computeLocalInclusiveFallback(resolvedFee));

        const canUseStripeElements = Boolean(cfg.stripeElementsReady && stripePromise);
        setStripeElementsReady(canUseStripeElements);

        if (resolvedFee <= 0) {
          setSdkState('ready');
          return;
        }

        if (!canUseStripeElements && requireStripeElements) {
          setConfigError(
            !cfg.stripeElementsReady
              ? 'Stripe no está completamente configurado en el servidor. El anuncio no se publicará de forma gratuita.'
              : 'Falta la clave pública de Stripe (VITE_STRIPE_PUBLISHABLE_KEY) en el cliente. El anuncio no se publicará de forma gratuita.'
          );
          setSdkState('unsupported');
          return;
        }

        const currentBilling = billingDetailsRef.current;
        if (canUseStripeElements && listingId && resolvedFee > 0) {
          void initStripePaymentSession(currentBilling, resolvedFee);
        } else if (resolvedFee > 0) {
          void fetchStripeTaxPreview({
            section,
            billingDetails: currentBilling,
          })
            .then((preview) => {
              if (!cancelled) setTaxBreakdown(preview);
            })
            .catch(() => undefined);
        }

        initGooglePay(resolvedEnv, resolvedFee);
      })
      .catch((cfgErr) => {
        console.error('[Payment Config] Error consultando /api/payments/config:', cfgErr);
        if (!cancelled) {
          setConfigLoaded(true);
          setStripeElementsReady(false);
          setConfigError(
            'Error conectando con la pasarela de pago. Por seguridad, el anuncio no se ha publicado.'
          );
          setSdkState('unsupported');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    amountEur,
    listingId,
    section,
    stripePromise,
    requireStripeElements,
    initStripePaymentSession,
    setErrorState,
  ]);

  const handleRecalculateTax = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processing || updatingTax) return;
    setUpdatingTax(true);
    setErrorState(null, null);
    try {
      if (stripeElementsReady && stripePromise && !isFreeTariff) {
        await initStripePaymentSession(billingDetails);
      } else {
        const preview = await fetchStripeTaxPreview({
          section,
          billingDetails,
        });
        setTaxBreakdown(preview);
      }
      onNotify('Desglose fiscal actualizado.', 'info');
    } catch (err) {
      console.error('[Stripe Tax] Error recalculando IVA:', err);
      const { userMsg, technical } = formatExactPaymentError(err);
      setErrorState(userMsg, `Origen: Cálculo fiscal en Servidor · ${technical}`);
    } finally {
      setUpdatingTax(false);
    }
  };

  const runSimulatedTestGooglePay = useCallback(
    async (reason: string) => {
      if (processing || !listingId) return;
      const expectedAmountCents = Math.max(0, Math.round(effectiveAmountEur * 100));
      const amount = Number((expectedAmountCents / 100).toFixed(2));
      const totalPrice = formatGooglePayTotalPrice(effectiveAmountEur);
      console.warn(
        '[GooglePay TEST] Ejecutando simulación limpia de pago en modo TEST contra /api/payments/google-pay:',
        { reason, listingId, section, amount, totalPrice, mode: serverEnv }
      );
      setErrorState(null, null);
      setProcessing(true);
      try {
        const result = await processPublicationGooglePay({
          section,
          listingId,
          amount,
          totalPrice,
          mode: serverEnv,
          paymentMethod: 'google_pay',
          simulatedTest: true,
          googlePaySdkError: reason,
          paymentData: {
            testSimulation: true,
            environment: serverEnv,
            reason,
            paymentMethodData: {
              type: 'CARD',
              description: 'Visa •••• 4242 (Simulación TEST)',
              tokenizationData: {
                type: 'PAYMENT_GATEWAY',
                token: 'examplePaymentMethodToken',
              },
            },
          },
          expectedAmountCents,
          expectedAmountEur: amount,
          billingDetails,
        });
        onNotify(
          `Pago TEST completado (${formatEur(result.amountEur)}, IVA incl.). Tu anuncio ya está publicado.`
        );
        onSuccess({
          transactionId: result.transactionId || result.gatewayTransactionId,
          listingId: result.listingId,
          amountEur: result.amountEur,
        });
      } catch (serverErr: unknown) {
        console.error('[GooglePay TEST Simulation] Error en el servidor:', serverErr);
        const { userMsg, technical } = formatExactPaymentError(serverErr);
        setErrorState(userMsg, `Origen: Simulación TEST en Servidor (/api/payments/google-pay) · ${technical}`);
        onNotify(userMsg, 'error');
      } finally {
        setProcessing(false);
      }
    },
    [billingDetails, effectiveAmountEur, listingId, onNotify, onSuccess, processing, section, setErrorState]
  );

  const handleGooglePayClick = useCallback(async () => {
    if (!clientRef.current || processing || !listingId) return;
    setErrorState(null, null);

    const formattedTotal = formatGooglePayTotalPrice(effectiveAmountEur);
    const expectedAmountCents = Math.max(0, Math.round(effectiveAmountEur * 100));
    const expectedAmountEur = Number((expectedAmountCents / 100).toFixed(2));

    const paymentDataRequest = {
      ...basePaymentRequest,
      transactionInfo: {
        totalPriceStatus: 'FINAL',
        totalPriceLabel: `${conceptLabel} (IVA incl.)`,
        totalPrice: formattedTotal,
        currencyCode: 'EUR',
        countryCode: 'ES',
      },
    };

    let paymentData: unknown;
    try {
      paymentData = await clientRef.current.loadPaymentData(paymentDataRequest);
    } catch (sdkErr: unknown) {
      console.error('[GooglePay] Error en paymentsClient.loadPaymentData():', sdkErr, {
        environment: serverEnv,
        transactionInfo: paymentDataRequest.transactionInfo,
        gateway: basePaymentRequest.allowedPaymentMethods[0]?.tokenizationSpecification,
      });

      const gpayErr = sdkErr as { statusCode?: string; statusMessage?: string; message?: string };
      const sdkDetail = [
        gpayErr?.statusCode ? `statusCode=${gpayErr.statusCode}` : null,
        gpayErr?.statusMessage || gpayErr?.message || null,
      ]
        .filter(Boolean)
        .join(' · ') || JSON.stringify(sdkErr);

      if (gpayErr?.statusCode === 'CANCELED') {
        const cancelMsg =
          'Has cerrado la ventana de Google Pay. Todos los datos y fotos de tu anuncio siguen guardados.';
        setErrorState(
          cancelMsg,
          'Origen: Google Pay SDK (loadPaymentData) · statusCode: CANCELED (cerrado por el usuario).'
        );
        onNotify(cancelMsg, 'info');
        return;
      }

      if (serverEnv === 'TEST') {
        console.warn(
          `[GooglePay TEST] loadPaymentData() falló (${sdkDetail}); completando flujo de simulación TEST en servidor.`
        );
        await runSimulatedTestGooglePay(sdkDetail);
        return;
      }

      const exactMsg = `No se pudo procesar el pago: [Google Pay SDK (${serverEnv}): ${sdkDetail}]`;
      setErrorState(exactMsg, `Origen: SDK de Google Pay (${serverEnv}) · ${sdkDetail}`);
      onNotify(exactMsg, 'error');
      return;
    }

    try {
      setProcessing(true);
      const result = await processPublicationGooglePay({
        section,
        listingId,
        amount: expectedAmountEur,
        totalPrice: formattedTotal,
        mode: serverEnv,
        paymentMethod: 'google_pay',
        paymentData,
        expectedAmountCents,
        expectedAmountEur,
        billingDetails,
      });
      onNotify(
        `Pago confirmado (${formatEur(result.amountEur)}, IVA incl.). Tu anuncio ya está publicado.`
      );
      onSuccess({
        transactionId: result.transactionId || result.gatewayTransactionId,
        listingId: result.listingId,
        amountEur: result.amountEur,
      });
    } catch (serverErr: unknown) {
      console.error('[GooglePay] Error en validación/activación del servidor:', serverErr);
      const { userMsg, technical } = formatExactPaymentError(serverErr);
      setErrorState(userMsg, `Origen: Validación en Servidor (/api/payments/google-pay) · ${technical}`);
      onNotify(userMsg, 'error');
    } finally {
      setProcessing(false);
    }
  }, [
    basePaymentRequest,
    billingDetails,
    conceptLabel,
    effectiveAmountEur,
    listingId,
    onNotify,
    onSuccess,
    processing,
    runSimulatedTestGooglePay,
    section,
    serverEnv,
    setErrorState,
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
    setErrorState(null, null);
    setProcessing(true);
    try {
      const result = await processPublicationGooglePay({
        section,
        listingId,
        amount: 0,
        totalPrice: '0.00',
        mode: serverEnv,
        paymentMethod: 'google_pay',
        expectedAmountCents: 0,
        expectedAmountEur: 0,
        billingDetails,
      });
      onNotify('Publicación activada sin coste (tarifa actual: 0,00 €).');
      onSuccess({
        transactionId: result.transactionId || result.gatewayTransactionId,
        listingId: result.listingId,
        amountEur: result.amountEur,
      });
    } catch (err) {
      console.error('[FreeTariff] Error activando publicación gratuita:', err);
      const { userMsg, technical } = formatExactPaymentError(err);
      setErrorState(userMsg, `Origen: Validación en Servidor (/api/payments/google-pay) · ${technical}`);
      onNotify(userMsg, 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleFallbackCardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processing || !listingId) return;
    const cleanDigits = fallbackDigits.replace(/\D/g, '').slice(-4);
    if (cleanDigits.length !== 4) {
      setErrorState('Introduce los 4 dígitos de la tarjeta de prueba (ej. 4242).');
      return;
    }
    setErrorState(null, null);
    setProcessing(true);
    try {
      const expectedAmountCents = Math.max(0, Math.round(effectiveAmountEur * 100));
      const amount = Number((expectedAmountCents / 100).toFixed(2));
      const result = await processPublicationGooglePay({
        section,
        listingId,
        amount,
        totalPrice: formatGooglePayTotalPrice(effectiveAmountEur),
        mode: serverEnv,
        paymentMethod: 'card_fallback',
        fallbackCardLast4: cleanDigits,
        expectedAmountCents,
        expectedAmountEur: amount,
        billingDetails,
      });
      onNotify(
        `Pago confirmado (${formatEur(result.amountEur)}, IVA incl.). Tu anuncio ya está publicado.`
      );
      onSuccess({
        transactionId: result.transactionId || result.gatewayTransactionId,
        listingId: result.listingId,
        amountEur: result.amountEur,
      });
    } catch (err) {
      console.error('[FallbackCard TEST] Error procesando pago de prueba:', err);
      const { userMsg, technical } = formatExactPaymentError(err);
      setErrorState(userMsg, `Origen: Validación en Servidor (/api/payments/google-pay) · ${technical}`);
      onNotify(userMsg, 'error');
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
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/70 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#2563EB] dark:text-blue-400">{conceptLabel}</span>
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                serverEnv === 'PRODUCTION'
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/35'
                  : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/35'
              }`}
            >
              {serverEnv === 'PRODUCTION'
                ? 'Stripe Live'
                : 'Modo TEST (pruebas)'}
            </span>
          </div>

          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isDraftSaved
                ? 'Anuncio guardado como borrador pendiente de pago'
                : 'El anuncio no se publicará hasta confirmar el pago'}
            </p>
            <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 line-clamp-2">
              {listingTitle}
            </p>
          </div>

          {!isFreeTariff && (
            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center justify-between">
                <span>Base imponible</span>
                <span className="tabular-nums font-medium">
                  {formatEur(taxBreakdown.subtotalEur)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>
                  IVA ({taxBreakdown.taxRatePercent}% {taxBreakdown.taxCountry})
                </span>
                <span className="tabular-nums font-medium">
                  {formatEur(taxBreakdown.taxAmountEur)}
                </span>
              </div>
            </div>
          )}

          <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-700 flex items-baseline justify-between gap-3">
            <div>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                Tarifa de publicación: {formatEur(effectiveAmountEur)}
              </span>
              {!isFreeTariff && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  IVA incluido · {taxBreakdown.taxSource === 'stripe_tax' ? 'Stripe Tax' : 'España (ES)'}
                </span>
              )}
            </div>
            <span className="font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {formatEur(effectiveAmountEur)}
            </span>
          </div>
        </div>

        {!isFreeTariff && (
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <button
              type="button"
              disabled={processing}
              onClick={() => setShowBillingForm((prev) => !prev)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Datos fiscales / NIF-CIF (opcional)</span>
              </span>
              {showBillingForm ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </button>

            {showBillingForm && (
              <form
                onSubmit={handleRecalculateTax}
                className="px-3.5 pb-3.5 pt-1 border-t border-slate-100 space-y-2.5 bg-slate-50/50"
              >
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      País fiscal
                    </label>
                    <input
                      type="text"
                      maxLength={2}
                      value={billingDetails.country}
                      onChange={(e) =>
                        setBillingDetails((prev) => ({
                          ...prev,
                          country: e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2),
                        }))
                      }
                      placeholder="ES"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Código postal
                    </label>
                    <input
                      type="text"
                      maxLength={12}
                      value={billingDetails.postalCode || ''}
                      onChange={(e) =>
                        setBillingDetails((prev) => ({ ...prev, postalCode: e.target.value }))
                      }
                      placeholder="11201"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Ciudad
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={billingDetails.city || ''}
                      onChange={(e) =>
                        setBillingDetails((prev) => ({ ...prev, city: e.target.value }))
                      }
                      placeholder="Algeciras"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      NIF / CIF / VAT EU
                    </label>
                    <input
                      type="text"
                      maxLength={20}
                      value={billingDetails.taxId || ''}
                      onChange={(e) =>
                        setBillingDetails((prev) => ({
                          ...prev,
                          taxId: e.target.value.toUpperCase(),
                        }))
                      }
                      placeholder="ESB12345678"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs uppercase"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={updatingTax || processing}
                  className="w-full min-h-[34px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {updatingTax ? 'Actualizando IVA...' : 'Aplicar datos fiscales'}
                </button>
              </form>
            )}
          </div>
        )}

        {(errorMsg || (serverEnv === 'TEST' && technicalErrorDetail)) && (
          <div className="space-y-1.5">
            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span className="break-words min-w-0 flex-1">{errorMsg}</span>
              </div>
            )}
            {serverEnv === 'TEST' && technicalErrorDetail && (
              <div className="rounded-lg border border-rose-200/80 bg-rose-50/60 px-3 py-2 text-[11px] font-mono text-rose-800 break-words leading-relaxed">
                <span className="font-bold">Diagnóstico TEST:</span> {technicalErrorDetail}
              </div>
            )}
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
        ) : (
          <div className="space-y-3">
            {!requireStripeElements && sdkState === 'loading' && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 py-3 px-3 text-center text-xs text-slate-600 dark:text-slate-300">
                Cargando botón oficial de Google Pay / Google Wallet...
              </div>
            )}

            {!requireStripeElements && sdkState === 'ready' && (
              <div className="space-y-2">
                <div
                  ref={buttonContainerRef}
                  className={`w-full min-h-[46px] flex items-center justify-center ${
                    processing ? 'opacity-60 pointer-events-none' : ''
                  }`}
                />
                {serverEnv === 'TEST' && !serverStripeConfigured && !processing && (
                  <button
                    type="button"
                    onClick={() =>
                      void runSimulatedTestGooglePay('Simulación directa en Modo TEST sin pasarela Stripe')
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>Simular pago Google Pay (Modo TEST)</span>
                  </button>
                )}
                {processing && (
                  <p className="text-center text-xs font-semibold text-[#2563EB]">
                    Verificando pago con el servidor y activando tu anuncio...
                  </p>
                )}
              </div>
            )}

            {!configLoaded ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 py-4 px-3 text-center text-xs text-slate-600 dark:text-slate-300">
                Comprobando configuración de Stripe...
              </div>
            ) : stripeElementsReady && stripePromise ? (
              loadingStripeIntent ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 py-4 px-3 text-center text-xs text-slate-600 dark:text-slate-300">
                  Preparando pago seguro con Stripe...
                </div>
              ) : stripeClientSecret ? (
                <div className="space-y-2">
                  {!requireStripeElements && sdkState === 'ready' && (
                    <div className="flex items-center gap-2 text-[11px] text-slate-400">
                      <span className="flex-1 h-px bg-slate-200 dark:bg-slate-700" />
                      <span>o paga con tarjeta</span>
                      <span className="flex-1 h-px bg-slate-200 dark:bg-slate-700" />
                    </div>
                  )}
                  <Elements
                    stripe={stripePromise}
                    options={{
                      clientSecret: stripeClientSecret,
                      locale: 'es',
                      appearance: {
                        theme: isDarkMode ? 'night' : 'stripe',
                        variables: {
                          colorPrimary: '#2563EB',
                          borderRadius: '12px',
                        },
                      },
                    }}
                  >
                    <StripePaymentForm
                      section={section}
                      listingId={listingId}
                      paymentIntentId={stripePaymentIntentId}
                      amountEur={effectiveAmountEur}
                      processing={processing}
                      setProcessing={setProcessing}
                      setErrorState={setErrorState}
                      onSuccess={onSuccess}
                      onNotify={onNotify}
                    />
                  </Elements>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void initStripePaymentSession(billingDetails, authoritativeFeeEur)}
                  className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                >
                  Reintentar cargar pasarela de pago
                </button>
              )
            ) : requireStripeElements ? (
              <div className="rounded-xl border border-amber-200 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Stripe Elements no está disponible</p>
                  <p className="mt-0.5 leading-relaxed">
                    {configError ||
                      'La pasarela de pago con tarjeta no está configurada correctamente en este entorno. Por seguridad, el anuncio no se ha publicado de forma gratuita.'}
                  </p>
                </div>
              </div>
            ) : (
              sdkState === 'unsupported' && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2.5 text-xs text-amber-900">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Google Pay no está disponible en este navegador</p>
                      <p className="text-amber-800 mt-0.5 leading-relaxed">
                        Para pagar con Google Wallet usa Google Chrome o un dispositivo compatible.
                        Tu borrador se conserva intacto.
                      </p>
                    </div>
                  </div>

                  {serverEnv === 'TEST' && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={processing}
                        onClick={() =>
                          void runSimulatedTestGooglePay('Google Pay no compatible en navegador móvil (TEST)')
                        }
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>
                          {processing
                            ? 'Simulando pago TEST...'
                            : `Simular pago Google Pay (${formatEur(effectiveAmountEur)} · TEST)`}
                        </span>
                      </button>

                      {!showFallbackForm && (
                        <button
                          type="button"
                          onClick={() => setShowFallbackForm(true)}
                          className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-white hover:bg-amber-100/70 border border-amber-300 text-amber-900 font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>O usar tarjeta de prueba 4242 (TEST)</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        )}

        {!requireStripeElements &&
          !stripeElementsReady &&
          serverEnv === 'TEST' &&
          showFallbackForm &&
          sdkState === 'unsupported' &&
          !isFreeTariff && (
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
                {processing
                  ? 'Procesando pago...'
                  : `Pagar ${formatEur(effectiveAmountEur)} (Prueba · IVA incl.)`}
              </button>
            </form>
          )}

        <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <span>
            El importe (IVA incluido) se verifica directamente en el servidor antes de activar el
            anuncio. Si cancelas o falla el cobro, no perderás ningún dato ni fotografía.
          </span>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-700">
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
            <Lock className="w-3 h-3" />
            Pago cifrado · EUR (IVA incl.)
          </span>
          <button
            type="button"
            disabled={processing}
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
          >
            {isDraftSaved ? 'Cancelar y guardar borrador' : 'Volver al formulario'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
