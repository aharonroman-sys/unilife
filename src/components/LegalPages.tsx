import React, { useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Mail,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { unsubscribeGraduatedAccount } from '../services/firestoreService';

export type LegalRoute = '/privacidad' | '/seguridad-infantil' | '/eliminar-cuenta' | null;

type ActiveLegalRoute = Exclude<LegalRoute, null>;

const SUPPORT_EMAIL = 'unilifealgeciras@gmail.com';

interface LegalHeaderProps {
  onGoHome: () => void;
  onNavigateLegal: (route: ActiveLegalRoute) => void;
  activeRoute: ActiveLegalRoute;
}

function LegalNavHeader({ onGoHome, onNavigateLegal, activeRoute }: LegalHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
      <button
        type="button"
        onClick={onGoHome}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 theme-card text-xs sm:text-sm font-semibold text-slate-700 hover:text-[#2563EB] hover:border-blue-300 transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Volver a UniLife Algeciras</span>
      </button>

      <div className="flex flex-wrap items-center gap-2">
        <a
          href="/privacidad"
          onClick={(e) => {
            e.preventDefault();
            onNavigateLegal('/privacidad');
          }}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
            activeRoute === '/privacidad'
              ? 'bg-[#2563EB] text-white border-[#2563EB]'
              : 'border-slate-200 text-slate-600 hover:border-blue-300'
          }`}
        >
          Política de Privacidad
        </a>
        <a
          href="/seguridad-infantil"
          onClick={(e) => {
            e.preventDefault();
            onNavigateLegal('/seguridad-infantil');
          }}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
            activeRoute === '/seguridad-infantil'
              ? 'bg-[#2563EB] text-white border-[#2563EB]'
              : 'border-slate-200 text-slate-600 hover:border-blue-300'
          }`}
        >
          Seguridad infantil
        </a>
        <a
          href="/eliminar-cuenta"
          onClick={(e) => {
            e.preventDefault();
            onNavigateLegal('/eliminar-cuenta');
          }}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
            activeRoute === '/eliminar-cuenta'
              ? 'bg-rose-600 text-white border-rose-600'
              : 'border-slate-200 text-slate-600 hover:border-rose-300'
          }`}
        >
          Eliminar cuenta
        </a>
      </div>
    </div>
  );
}

interface PrivacyPolicyPageProps {
  onGoHome: () => void;
  onNavigateLegal: (route: ActiveLegalRoute) => void;
}

export function PrivacyPolicyPage({ onGoHome, onNavigateLegal }: PrivacyPolicyPageProps) {
  return (
    <section className="max-w-3xl mx-auto py-2 sm:py-4 animate-fade-in">
      <LegalNavHeader
        onGoHome={onGoHome}
        onNavigateLegal={onNavigateLegal}
        activeRoute="/privacidad"
      />

      <article className="theme-card border rounded-2xl p-5 sm:p-8 space-y-6">
        <header className="space-y-2 border-b border-slate-200 pb-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-[#2563EB] dark:text-blue-300 text-xs font-bold">
            <ShieldCheck className="w-4 h-4" />
            <span>Cumplimiento RGPD · Google Play</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            Política de Privacidad de UniLife Algeciras
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Última actualización: diciembre de 2026 · Campus Bahía de Algeciras (UCA)
          </p>
        </header>

        <div className="space-y-5 text-sm text-slate-700 leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display text-lg font-bold text-slate-900">
              1. Responsable del tratamiento
            </h2>
            <p>
              El responsable del tratamiento de los datos recogidos a través de la aplicación web y
              móvil <strong>UniLife Algeciras</strong> es la administración de la plataforma
              comunitaria <strong>UniLife Algeciras</strong>. Para cualquier consulta, ejercicio de
              derechos o notificación relacionada con la privacidad puedes escribir directamente a{' '}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="font-semibold text-[#2563EB] dark:text-blue-400 underline"
              >
                {SUPPORT_EMAIL}
              </a>
              .
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg font-bold text-slate-900">
              2. Datos personales que recopilamos
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Datos de identificación y perfil universitario:</strong> nombre o alias,
                correo electrónico, edad aproximada, facultad, titulación o grado, año académico de
                inicio, barrio habitual, hábitos de convivencia y foto o avatar configurado por el
                usuario.
              </li>
              <li>
                <strong>Datos de cuentas de Empresario / Anunciante:</strong> nombre comercial o del
                propietario, correo profesional, teléfono o WhatsApp de contacto y categoría del
                anuncio (alquiler de pisos o local en Guía Estudiantil).
              </li>
              <li>
                <strong>Datos de contacto opcionales en publicaciones:</strong> teléfono/WhatsApp o
                usuario de Instagram proporcionados voluntariamente para coordinar habitaciones,
                clases particulares o trayectos en coche compartido.
              </li>
              <li>
                <strong>Contenidos aportados por la comunidad:</strong> anuncios de pisos, apuntes,
                valoraciones de asignaturas y profesores, quedadas, trayectos, locales, avisos
                académicos y reportes de moderación.
              </li>
              <li>
                <strong>Preferencias técnicas locales:</strong> ajustes de tema claro/oscuro y
                caché técnica del Service Worker para funcionamiento rápido y sin conexión. No
                utilizamos redes publicitarias ni vendemos tus datos a terceros.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg font-bold text-slate-900">
              3. Finalidad y base jurídica del tratamiento
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Prestación del servicio comunitario (art. 6.1.b RGPD):</strong> permitir el
                registro, acceso autenticado, publicación de contenidos universitarios, match de
                convivencia en pisos y personalización del calendario académico según la titulación.
              </li>
              <li>
                <strong>Consentimiento expreso (art. 6.1.a RGPD):</strong> publicación voluntaria de
                medios de contacto (WhatsApp o Instagram) en anuncios de pisos, tutorías o trayectos.
              </li>
              <li>
                <strong>Seguridad y moderación (art. 6.1.f RGPD):</strong> prevención de spam,
                revisión previa de anuncios comerciales y gestión de reportes para proteger a los
                estudiantes del campus.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg font-bold text-slate-900">
              4. Proveedores de infraestructura y encargados del tratamiento
            </h2>
            <p>
              Para operar de forma segura y en tiempo real, UniLife Algeciras utiliza únicamente los
              siguientes servicios tecnológicos de Google:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Google Firebase (Authentication y Cloud Firestore):</strong> autenticación de
                cuentas, almacenamiento seguro de perfiles y sincronización de anuncios bajo reglas de
                seguridad de acceso controlado.
              </li>
              <li>
                <strong>Google Maps Platform:</strong> visualización interactiva de ubicaciones del
                Campus Bahía de Algeciras, pisos y locales de interés estudiantil.
              </li>
              <li>
                <strong>Google Fonts:</strong> carga de tipografías de interfaz.
              </li>
            </ul>
            <p>
              Todas las comunicaciones entre tu dispositivo y nuestros servidores viajan cifradas en
              tránsito mediante protocolo <strong>HTTPS / TLS</strong>.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg font-bold text-slate-900">
              5. Plazo de conservación de los datos
            </h2>
            <p>
              Conservamos tus datos únicamente mientras mantengas tu cuenta activa o mientras sean
              necesarios para las publicaciones que hayas decidido mantener visibles. Puedes editar
              tu perfil o eliminar tu cuenta y datos asociados en cualquier momento.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg font-bold text-slate-900">
              6. Tus derechos y eliminación de cuenta
            </h2>
            <p>
              De acuerdo con el Reglamento General de Protección de Datos (RGPD), tienes derecho a
              solicitar el acceso, rectificación, supresión (“derecho al olvido”), limitación del
              tratamiento, oposición y portabilidad de tus datos escribiendo a{' '}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="font-semibold text-[#2563EB] dark:text-blue-400 underline"
              >
                {SUPPORT_EMAIL}
              </a>{' '}
              o mediante nuestra página específica de{' '}
              <a
                href="/eliminar-cuenta"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateLegal('/eliminar-cuenta');
                }}
                className="font-semibold text-rose-600 dark:text-rose-400 underline"
              >
                eliminación de cuenta y datos
              </a>
              . Asimismo, puedes presentar una reclamación ante la Agencia Española de Protección de
              Datos (AEPD).
            </p>
          </section>
        </div>
      </article>
    </section>
  );
}

interface ChildSafetyPageProps {
  onGoHome: () => void;
  onNavigateLegal: (route: ActiveLegalRoute) => void;
}

export function ChildSafetyPage({ onGoHome, onNavigateLegal }: ChildSafetyPageProps) {
  return (
    <section className="max-w-3xl mx-auto py-2 sm:py-4 animate-fade-in">
      <LegalNavHeader
        onGoHome={onGoHome}
        onNavigateLegal={onNavigateLegal}
        activeRoute="/seguridad-infantil"
      />

      <article className="theme-card border rounded-2xl p-5 sm:p-8 space-y-6">
        <header className="space-y-2 border-b border-slate-200 pb-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-[#2563EB] dark:text-blue-300 text-xs font-bold">
            <ShieldCheck className="w-4 h-4" />
            <span>Seguridad Infantil · Estándares EASI/CSAE</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            Estándares de seguridad infantil de Unilife
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Última actualización: diciembre de 2026 · UniLife Algeciras
          </p>
        </header>

        <div className="space-y-5 text-sm text-slate-700 leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display text-lg font-bold text-slate-900">
              1. Tolerancia cero frente al abuso y la explotación sexual infantil (EASI/CSAE)
            </h2>
            <p>
              En <strong>Unilife</strong> mantenemos una política estricta de{' '}
              <strong>tolerancia cero</strong> frente al abuso y la explotación sexual infantil
              (EASI/CSAE). Prohibimos de forma absoluta cualquier conducta, publicación, mensaje,
              enlace o interacción destinada a captar, explotar, acosar o poner en riesgo a menores
              de edad.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg font-bold text-slate-900">
              2. Prohibición de contenido sexual con menores
            </h2>
            <p>
              Queda terminantemente prohibida la creación, subida, publicación, difusión, solicitud o
              promoción de cualquier contenido sexual que involucre a menores de edad, incluidos
              materiales de abuso sexual infantil (CSAM), imágenes, vídeos, textos o enlaces de
              carácter sexual relacionados con menores.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg font-bold text-slate-900">
              3. Cómo denunciar dentro de la app y por correo electrónico
            </h2>
            <p>
              Cualquier persona puede informar sobre contenidos o comportamientos sospechosos o
              contrarios a estos estándares a través de dos vías directas:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Desde dentro de la aplicación:</strong> mediante las opciones de reporte o
                denuncia disponibles en las publicaciones y anuncios de la plataforma para alertar de
                inmediato al equipo de moderación.
              </li>
              <li>
                <strong>Por correo electrónico:</strong> escribiendo directamente a{' '}
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="font-semibold text-[#2563EB] dark:text-blue-400 underline"
                >
                  {SUPPORT_EMAIL}
                </a>{' '}
                e indicando, si es posible, el enlace, captura o detalle del contenido o cuenta
                implicada.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg font-bold text-slate-900">
              4. Revisión, retirada de contenido y suspensión de cuentas
            </h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Revisión y retirada inmediata:</strong> todas las denuncias relacionadas con
                seguridad infantil se revisan con máxima prioridad. El contenido que infrinja estas
                normas es retirado de inmediato de la plataforma.
              </li>
              <li>
                <strong>Bloqueo y suspensión de cuentas implicadas:</strong> las cuentas que
                publiquen, difundan, soliciten o faciliten contenido sexual con menores o conductas
                de EASI/CSAE son bloqueadas y suspendidas de forma inmediata y permanente.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg font-bold text-slate-900">
              5. Colaboración con las autoridades competentes
            </h2>
            <p>
              Cuando proceda, Unilife colaborará plenamente con las fuerzas y cuerpos de seguridad y
              con las autoridades judiciales o administrativas competentes, preservando y poniendo a
              su disposición la información necesaria conforme a la legislación aplicable para la
              protección de los menores y la investigación de posibles delitos.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-lg font-bold text-slate-900">
              6. Contacto designado de seguridad infantil
            </h2>
            <p>
              Para cualquier denuncia urgente, consulta o comunicación oficial relacionada con los
              estándares de seguridad infantil de Unilife, nuestro contacto designado es:{' '}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="font-semibold text-[#2563EB] dark:text-blue-400 underline"
              >
                {SUPPORT_EMAIL}
              </a>
              .
            </p>
          </section>
        </div>
      </article>
    </section>
  );
}

interface DeleteAccountPageProps {
  user: User | null;
  onGoHome: () => void;
  onNavigateLegal: (route: ActiveLegalRoute) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function DeleteAccountPage({
  user,
  onGoHome,
  onNavigateLegal,
  onNotify,
}: DeleteAccountPageProps) {
  const [confirmSelfDelete, setConfirmSelfDelete] = useState(false);
  const [deletingNow, setDeletingNow] = useState(false);
  const [selfDeletedDone, setSelfDeletedDone] = useState(false);
  const [selfDeleteError, setSelfDeleteError] = useState<string | null>(null);

  const [requestEmail, setRequestEmail] = useState(user?.email || '');
  const [requestDetails, setRequestDetails] = useState('');
  const [confirmPermanent, setConfirmPermanent] = useState(false);
  const [submittedRequest, setSubmittedRequest] = useState<{
    email: string;
    mailtoHref: string;
    summaryText: string;
  } | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const handleInstantDelete = async () => {
    if (!user) return;
    setDeletingNow(true);
    setSelfDeleteError(null);
    try {
      await unsubscribeGraduatedAccount(user);
      setSelfDeletedDone(true);
      setConfirmSelfDelete(false);
      onNotify('Tu cuenta y tus datos asociados se han eliminado correctamente.', 'info');
    } catch {
      setSelfDeleteError(
        'Por seguridad, Firebase requiere que hayas iniciado sesión recientemente para borrar la cuenta al instante. Puedes cerrar sesión, volver a entrar o enviar la solicitud en el formulario inferior.'
      );
    } finally {
      setDeletingNow(false);
    }
  };

  const handlePublicRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = requestEmail.trim();
    if (!cleanEmail || !cleanEmail.includes('@') || !confirmPermanent) {
      return;
    }

    const subject = `Solicitud de eliminación de cuenta - UniLife Algeciras (${cleanEmail})`;
    const bodyLines = [
      'Hola equipo de UniLife Algeciras,',
      '',
      'Solicito la eliminación completa y permanente de mi cuenta y de todos los datos personales asociados en UniLife Algeciras:',
      `- Correo de la cuenta: ${cleanEmail}`,
      requestDetails.trim() ? `- Comentarios adicionales: ${requestDetails.trim()}` : '',
      `- Fecha de solicitud: ${new Date().toLocaleDateString('es-ES')}`,
      '',
      'Confirmo que entiendo que esta eliminación es permanente e irreversible.',
    ]
      .filter(Boolean)
      .join('\n');

    const mailtoHref = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(bodyLines)}`;

    setSubmittedRequest({
      email: cleanEmail,
      mailtoHref,
      summaryText: `Destinatario: ${SUPPORT_EMAIL}\nAsunto: ${subject}\n\n${bodyLines}`,
    });
    setCopiedSummary(false);
    onNotify('Solicitud preparada. Pulsa "Enviar por correo" para completar el envío.', 'success');
  };

  const handleCopySummary = async () => {
    if (!submittedRequest) return;
    try {
      await navigator.clipboard.writeText(submittedRequest.summaryText);
      setCopiedSummary(true);
      onNotify('Texto de la solicitud copiado al portapapeles.');
    } catch {
      onNotify(`Copia manualmente y envía un correo a ${SUPPORT_EMAIL}`, 'info');
    }
  };

  return (
    <section className="max-w-3xl mx-auto py-2 sm:py-4 animate-fade-in">
      <LegalNavHeader
        onGoHome={onGoHome}
        onNavigateLegal={onNavigateLegal}
        activeRoute="/eliminar-cuenta"
      />

      <div className="theme-card border rounded-2xl p-5 sm:p-8 space-y-6">
        <header className="space-y-2 border-b border-slate-200 pb-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-50 text-rose-700 dark:text-rose-300 text-xs font-bold">
            <Trash2 className="w-4 h-4" />
            <span>Eliminación de Cuenta y Datos · UniLife Algeciras</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            Solicitar eliminación de cuenta y datos
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Puedes eliminar tu cuenta de <strong>UniLife Algeciras</strong> en cualquier momento,
            tanto desde dentro de la propia aplicación como a través de esta página pública aunque
            no tengas la app instalada.
          </p>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
            <h2 className="font-display font-bold text-slate-900 text-sm">
              Cómo eliminar tu cuenta paso a paso
            </h2>
            <ol className="list-decimal pl-4 space-y-1.5 text-slate-700">
              <li>
                <strong>Desde la app (instantáneo):</strong> inicia sesión, entra en{' '}
                <em>Mi Perfil</em> y pulsa en dar de baja tu cuenta, o usa el botón de eliminación
                inmediata que aparece abajo si ya has iniciado sesión.
              </li>
              <li>
                <strong>Sin la app o sin acceso:</strong> completa el formulario público de esta
                página o escribe a{' '}
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="font-semibold text-[#2563EB] dark:text-blue-400 underline"
                >
                  {SUPPORT_EMAIL}
                </a>{' '}
                indicando el correo registrado.
              </li>
            </ol>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
            <h2 className="font-display font-bold text-slate-900 text-sm">
              Datos que se eliminan
            </h2>
            <ul className="list-disc pl-4 space-y-1.5 text-slate-700">
              <li>Tu credencial de acceso en Firebase Authentication.</li>
              <li>
                Tu perfil público y datos privados de contacto (correo, WhatsApp, Instagram,
                titulación y hábitos).
              </li>
              <li>
                Tu historial de créditos, posición en el ranking, notificaciones personales,
                asignaturas matriculadas y eventos de calendario.
              </li>
              <li>
                Las solicitudes enviadas por correo se procesan de forma definitiva en un plazo
                máximo de <strong>7 días naturales</strong>.
              </li>
            </ul>
          </div>
        </div>

        {/* Immediate authenticated deletion */}
        {selfDeletedDone ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3 text-sm text-emerald-900 dark:text-emerald-200">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Cuenta eliminada correctamente</p>
              <p className="text-xs mt-1">
                Se ha dado de baja tu perfil, tus datos privados y tu acceso en UniLife Algeciras.
              </p>
            </div>
          </div>
        ) : user ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-rose-900 dark:text-rose-200 text-sm sm:text-base">
                  Sesión iniciada como {user.email || 'tu cuenta actual'}
                </h2>
                <p className="text-xs text-rose-700 mt-0.5">
                  Puedes borrar tu cuenta y todos tus datos asociados de forma inmediata.
                </p>
              </div>
              {!confirmSelfDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmSelfDelete(true)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer shrink-0"
                >
                  Eliminar mi cuenta ahora
                </button>
              )}
            </div>

            {confirmSelfDelete && (
              <div className="pt-2 border-t border-rose-200 space-y-3">
                <p className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                  Esta acción es permanente y no se puede deshacer. ¿Confirmas que deseas eliminar tu
                  cuenta ahora?
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={deletingNow}
                    onClick={handleInstantDelete}
                    className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    {deletingNow ? 'Eliminando cuenta...' : 'Sí, eliminar definitivamente'}
                  </button>
                  <button
                    type="button"
                    disabled={deletingNow}
                    onClick={() => setConfirmSelfDelete(false)}
                    className="px-4 py-2 rounded-xl border border-rose-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            {selfDeleteError && (
              <div className="text-xs text-rose-800 dark:text-rose-200 space-y-2 pt-1">
                <p>{selfDeleteError}</p>
                <button
                  type="button"
                  onClick={() => {
                    void signOut(auth);
                  }}
                  className="underline font-semibold cursor-pointer"
                >
                  Cerrar sesión para volver a autenticarte
                </button>
              </div>
            )}
          </div>
        ) : null}

        {/* Public form accessible without login */}
        <form
          onSubmit={handlePublicRequestSubmit}
          className="rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4"
        >
          <div>
            <h2 className="font-display font-bold text-slate-900 text-base">
              Formulario público de solicitud de eliminación
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Disponible sin iniciar sesión para usuarios web, Android, iOS o sin la app instalada.
            </p>
          </div>

          <div>
            <label
              htmlFor="delete-account-email"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Correo electrónico de tu cuenta en UniLife Algeciras
            </label>
            <input
              id="delete-account-email"
              type="email"
              required
              value={requestEmail}
              onChange={(e) => setRequestEmail(e.target.value)}
              placeholder="tu.correo@uca.es o tu@gmail.com"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          <div>
            <label
              htmlFor="delete-account-details"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Detalles adicionales (opcional)
            </label>
            <textarea
              id="delete-account-details"
              rows={3}
              value={requestDetails}
              onChange={(e) => setRequestDetails(e.target.value)}
              placeholder="Por ejemplo: nombre de usuario o si deseas eliminar también un anuncio concreto."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              required
              checked={confirmPermanent}
              onChange={(e) => setConfirmPermanent(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
            />
            <span>
              Entiendo que la eliminación de mi cuenta y de todos los datos asociados en UniLife
              Algeciras es permanente e irreversible.
            </span>
          </label>

          <button
            type="submit"
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Preparar solicitud de eliminación
          </button>

          {submittedRequest && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm text-emerald-950 dark:text-emerald-100">
                  <p className="font-bold">
                    Solicitud lista para {submittedRequest.email}
                  </p>
                  <p className="text-xs mt-0.5 opacity-90">
                    Envíala ahora con un toque a{' '}
                    <span className="font-semibold">{SUPPORT_EMAIL}</span> usando tu aplicación de
                    correo o copia el texto si usas correo web.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={submittedRequest.mailtoHref}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                >
                  <Mail className="w-4 h-4" />
                  <span>Enviar solicitud por correo</span>
                </a>
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedSummary ? 'Copiado' : 'Copiar texto'}</span>
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </section>
  );
}
