import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Link2,
  Lock,
  LogIn,
  Mail,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import {
  clearPendingHermandadInvite,
  getHermandadRoleMeta,
  getPendingHermandadInvite,
  pickPresidencySuccessor,
  savePendingHermandadInvite,
} from '../lib/hermandadUtils';
import {
  fetchHermandadWithMembers,
  getHermandadInviteByToken,
  joinHermandadByInvite,
  leaveHermandad,
  type ResolvedHermandadInviteResult,
} from '../services/hermandadesService';
import type {
  Hermandad,
  HermandadMember,
  HermandadMembership,
  UserProfile,
} from '../types/unilife';
import { HermandadCrest } from './HermandadLogoAvatar';
import { Modal } from './Modal';
import { Button } from './ui';

interface HermandadInvitePageProps {
  token: string;
  user: User | null;
  userProfile: UserProfile | null;
  isModerator: boolean;
  isBusinessUser: boolean;
  myMembership: HermandadMembership | null;
  membershipLoaded: boolean;
  onRequireAuth: () => void;
  onJoinedHermandad: (hermandadId: string) => void;
  onExitInvite: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function HermandadInvitePage({
  token,
  user,
  userProfile,
  isModerator,
  isBusinessUser,
  myMembership,
  membershipLoaded,
  onRequireAuth,
  onJoinedHermandad,
  onExitInvite,
  onNotify,
}: HermandadInvitePageProps) {
  const [loading, setLoading] = useState(true);
  const [resolved, setResolved] = useState<ResolvedHermandadInviteResult | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [joining, setJoining] = useState(false);
  const [switchModalOpen, setSwitchModalOpen] = useState(false);
  const [switchLoadingCurrent, setSwitchLoadingCurrent] = useState(false);
  const [currentHermandadInfo, setCurrentHermandadInfo] = useState<{
    hermandad: Hermandad;
    members: HermandadMember[];
  } | null>(null);

  const autoJoinHandledRef = useRef<string | null>(null);

  useEffect(() => {
    savePendingHermandadInvite(token, getPendingHermandadInvite()?.token === token
      ? Boolean(getPendingHermandadInvite()?.autoJoin)
      : false);
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    void getHermandadInviteByToken(token)
      .then((res) => {
        if (!cancelled) {
          setResolved(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError('No pudimos comprobar el enlace de invitación. Inténtalo de nuevo.');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const isVerifiedStudent = Boolean(
    user && !isBusinessUser && !userProfile?.isBanned && (user.emailVerified || isModerator)
  );

  const executeDirectJoin = useCallback(
    async (targetHermandad: Hermandad) => {
      if (!user) return;
      setJoining(true);
      try {
        await joinHermandadByInvite({
          token,
          hermandad: targetHermandad,
          userId: user.uid,
          userName: userProfile?.name || user.displayName || 'Estudiante UCA',
          userFaculty: userProfile?.faculty || 'ETSIA (Ingeniería)',
          userPhoto: userProfile?.photo,
        });
        clearPendingHermandadInvite();
        onNotify(`¡Bienvenido/a a ${targetHermandad.name}! Ya eres integrante.`, 'success');
        onJoinedHermandad(targetHermandad.id);
      } catch (err) {
        const raw = err instanceof Error ? err.message : '';
        if (raw === 'ALREADY_IN_OTHER_HERMANDAD') {
          setSwitchModalOpen(true);
        } else if (raw.toLowerCase().includes('permission')) {
          onNotify(
            'No se pudo completar la unión. Verifica tu correo @alum.uca.es y comprueba que el enlace siga activo.',
            'error'
          );
        } else {
          onNotify(raw || 'No se pudo completar la unión por invitación.', 'error');
        }
      } finally {
        setJoining(false);
      }
    },
    [token, user, userProfile, onJoinedHermandad, onNotify]
  );

  const openSwitchConfirmation = useCallback(async () => {
    if (!myMembership) return;
    setSwitchModalOpen(true);
    setSwitchLoadingCurrent(true);
    try {
      const info = await fetchHermandadWithMembers(myMembership.hermandadId);
      setCurrentHermandadInfo(info);
    } finally {
      setSwitchLoadingCurrent(false);
    }
  }, [myMembership]);

  const handleJoinClick = useCallback(async () => {
    if (!resolved || resolved.status !== 'valid') return;

    if (!user) {
      savePendingHermandadInvite(token, true);
      onNotify(
        'Inicia sesión con tu cuenta universitaria para completar tu unión sin perder la invitación.',
        'info'
      );
      onRequireAuth();
      return;
    }

    if (isBusinessUser) {
      clearPendingHermandadInvite();
      onNotify('Las hermandades son exclusivas para estudiantes verificados de la UCA.', 'error');
      return;
    }

    if (userProfile?.isBanned) {
      onNotify('Tu cuenta está suspendida y no puede unirse a hermandades.', 'error');
      return;
    }

    if (!isVerifiedStudent) {
      onNotify(
        'Debes verificar tu correo universitario @alum.uca.es antes de entrar en una hermandad.',
        'info'
      );
      return;
    }

    if (myMembership?.status === 'pending_creation') {
      onNotify(
        `Tienes una solicitud de creación pendiente («${myMembership.hermandadName}»). Espera a que moderación la resuelva antes de unirte a otra.`,
        'info'
      );
      return;
    }

    if (myMembership?.status === 'active') {
      if (myMembership.hermandadId === resolved.hermandad.id) {
        clearPendingHermandadInvite();
        onJoinedHermandad(resolved.hermandad.id);
        return;
      }
      await openSwitchConfirmation();
      return;
    }

    await executeDirectJoin(resolved.hermandad);
  }, [
    resolved,
    user,
    token,
    isBusinessUser,
    userProfile?.isBanned,
    isVerifiedStudent,
    myMembership,
    onRequireAuth,
    onNotify,
    onJoinedHermandad,
    openSwitchConfirmation,
    executeDirectJoin,
  ]);

  // Complete invite join automatically after signing in (without losing the invitation)
  useEffect(() => {
    if (loading || !resolved || resolved.status !== 'valid') return;
    if (!user || !membershipLoaded) return;
    const pending = getPendingHermandadInvite();
    if (!pending || pending.token !== token || !pending.autoJoin) return;
    // Wait until profile onboarding finishes if a brand new user is completing setup
    if (
      userProfile &&
      !isModerator &&
      !userProfile.onboardingCompleted &&
      !(
        userProfile.role !== 'business' &&
        (userProfile.careerStartAcademicYear ||
          (userProfile.degree && userProfile.degree.trim().length > 0))
      )
    ) {
      return;
    }

    const handleKey = `${token}:${user.uid}`;
    if (autoJoinHandledRef.current === handleKey) return;
    autoJoinHandledRef.current = handleKey;

    savePendingHermandadInvite(token, false);

    if (isBusinessUser || userProfile?.isBanned || !isVerifiedStudent) {
      return;
    }

    if (myMembership?.status === 'active') {
      if (myMembership.hermandadId === resolved.hermandad.id) {
        clearPendingHermandadInvite();
        onJoinedHermandad(resolved.hermandad.id);
      } else {
        void openSwitchConfirmation();
      }
      return;
    }

    if (myMembership?.status === 'pending_creation') {
      return;
    }

    void executeDirectJoin(resolved.hermandad);
  }, [
    loading,
    resolved,
    user,
    userProfile,
    isModerator,
    isBusinessUser,
    isVerifiedStudent,
    membershipLoaded,
    myMembership,
    token,
    onJoinedHermandad,
    openSwitchConfirmation,
    executeDirectJoin,
  ]);

  const handleConfirmSwitchAndJoin = async () => {
    if (!user || !resolved || resolved.status !== 'valid' || !myMembership) return;
    setJoining(true);
    try {
      const currentInfo =
        currentHermandadInfo || (await fetchHermandadWithMembers(myMembership.hermandadId));
      if (!currentInfo) {
        throw new Error('No se pudo cargar tu hermandad actual para confirmar la salida.');
      }
      await leaveHermandad(currentInfo.hermandad, currentInfo.members, user.uid);
      await joinHermandadByInvite({
        token,
        hermandad: resolved.hermandad,
        userId: user.uid,
        userName: userProfile?.name || user.displayName || 'Estudiante UCA',
        userFaculty: userProfile?.faculty || 'ETSIA (Ingeniería)',
        userPhoto: userProfile?.photo,
      });
      setSwitchModalOpen(false);
      clearPendingHermandadInvite();
      onNotify(
        `Has salido de ${currentInfo.hermandad.name} y te has unido a ${resolved.hermandad.name}.`,
        'success'
      );
      onJoinedHermandad(resolved.hermandad.id);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'No se pudo completar el cambio de hermandad.',
        'error'
      );
    } finally {
      setJoining(false);
    }
  };

  const handleBackToDirectory = () => {
    clearPendingHermandadInvite();
    onExitInvite();
  };

  const isPresidentOfCurrent = Boolean(
    user && currentHermandadInfo && currentHermandadInfo.hermandad.presidentUid === user.uid
  );
  const currentSuccessor =
    isPresidentOfCurrent && user && currentHermandadInfo
      ? pickPresidencySuccessor(currentHermandadInfo.members, user.uid)
      : null;

  return (
    <section
      aria-label="Invitación a hermandad"
      className="max-w-lg mx-auto py-4 sm:py-8 space-y-4"
    >
      <button
        type="button"
        onClick={handleBackToDirectory}
        className="min-h-[44px] px-2 -ml-2 rounded-[10px] inline-flex items-center gap-2 text-sm font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Ver todas las Hermandades</span>
      </button>

      {loading ? (
        <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 space-y-4 text-center">
          <div className="w-20 h-20 rounded-[16px] ds-skeleton mx-auto" />
          <div className="h-6 w-48 rounded ds-skeleton mx-auto" />
          <div className="h-4 w-64 rounded ds-skeleton mx-auto" />
          <div className="h-11 w-full rounded-[12px] ds-skeleton" />
        </div>
      ) : loadError ? (
        <div className="rounded-[16px] border border-[var(--color-error-border)] bg-[var(--color-error-soft)] p-6 text-center space-y-3">
          <ShieldAlert className="w-10 h-10 text-[var(--color-error)] mx-auto" aria-hidden="true" />
          <h1 className="font-display text-xl font-extrabold text-[var(--text-primary)]">
            No pudimos abrir la invitación
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">{loadError}</p>
          <Button variant="secondary" onClick={handleBackToDirectory}>
            Ir a Hermandades
          </Button>
        </div>
      ) : !resolved || resolved.status === 'not_found' ? (
        <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 sm:p-8 text-center space-y-4 shadow-[var(--shadow-card)]">
          <div className="w-14 h-14 rounded-2xl bg-[var(--bg-subtle)] text-[var(--text-secondary)] flex items-center justify-center mx-auto">
            <Link2 className="w-7 h-7" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[var(--text-primary)]">
            Enlace de invitación no válido
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Este enlace no existe o está incompleto. Pide a un miembro de la hermandad que te envíe
            el enlace actualizado.
          </p>
          <Button variant="primary" onClick={handleBackToDirectory}>
            Explorar Hermandades
          </Button>
        </div>
      ) : resolved.status === 'disabled' || resolved.status === 'unavailable' ? (
        <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden shadow-[var(--shadow-card)]">
          <div
            className="h-3 w-full"
            style={{
              background: `linear-gradient(90deg, ${resolved.invite.primaryColor} 0%, ${resolved.invite.secondaryColor} 100%)`,
            }}
          />
          <div className="p-6 sm:p-8 text-center space-y-4">
            <div className="flex justify-center">
              <HermandadCrest
                name={resolved.invite.hermandadName}
                logo={resolved.invite.hermandadLogo}
                primaryColor={resolved.invite.primaryColor}
                secondaryColor={resolved.invite.secondaryColor}
                sizeClass="w-20 h-20"
                roundedClass="rounded-[16px]"
              />
            </div>
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-extrabold text-[var(--text-primary)]">
                {resolved.invite.hermandadName}
              </h1>
              <p className="text-sm font-semibold text-[var(--text-secondary)]">
                «{resolved.invite.hermandadMotto}»
              </p>
            </div>
            <div className="rounded-[12px] border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs sm:text-sm font-semibold text-amber-800 dark:text-amber-300">
              {resolved.status === 'disabled'
                ? 'Este enlace de invitación ha sido desactivado o revocado por la hermandad.'
                : 'Esta hermandad no está activa en este momento (suspendida o disuelta) y no admite nuevos ingresos.'}
            </div>
            <Button variant="secondary" onClick={handleBackToDirectory}>
              Explorar Hermandades
            </Button>
          </div>
        </div>
      ) : (
        /* VALID ACTIVE INVITE — STRICTLY LOGO, NAME, MOTTO & JOIN BUTTON (NO CHAT / NO WALL) */
        <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] overflow-hidden shadow-[var(--shadow-card)]">
          <div
            className="h-4 w-full"
            style={{
              background: `linear-gradient(90deg, ${resolved.hermandad.primaryColor} 0%, ${resolved.hermandad.secondaryColor} 100%)`,
            }}
          />

          <div className="p-6 sm:p-8 text-center space-y-5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[999px] bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-extrabold">
              <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Invitación directa a la hermandad</span>
            </span>

            <div className="flex justify-center">
              <HermandadCrest
                name={resolved.hermandad.name}
                logo={resolved.hermandad.logo}
                primaryColor={resolved.hermandad.primaryColor}
                secondaryColor={resolved.hermandad.secondaryColor}
                sizeClass="w-24 h-24"
                roundedClass="rounded-[18px]"
              />
            </div>

            <div className="space-y-1.5">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] leading-tight">
                {resolved.hermandad.name}
              </h1>
              <p className="text-sm sm:text-base font-semibold text-[var(--text-secondary)]">
                «{resolved.hermandad.motto}»
              </p>
            </div>

            <p className="text-xs text-[var(--text-secondary)] inline-flex items-center justify-center gap-1.5 bg-[var(--bg-subtle)] rounded-[10px] px-3 py-2">
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>El chat privado y el muro solo se desbloquean al unirte.</span>
            </p>

            {/* Conditional Status / Action */}
            {user &&
            myMembership?.status === 'active' &&
            myMembership.hermandadId === resolved.hermandad.id ? (
              <div className="space-y-3 pt-1">
                <div className="rounded-[12px] border border-[var(--color-success-border)] bg-[var(--color-success-soft)] p-3 text-xs sm:text-sm font-bold text-[var(--color-success)] inline-flex items-center justify-center gap-2 w-full">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Ya formas parte de {resolved.hermandad.name}</span>
                </div>
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  onClick={() => {
                    clearPendingHermandadInvite();
                    onJoinedHermandad(resolved.hermandad.id);
                  }}
                >
                  Entrar en mi hermandad
                </Button>
              </div>
            ) : user && isBusinessUser ? (
              <div className="rounded-[12px] border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs sm:text-sm font-semibold text-amber-800 dark:text-amber-300">
                Las hermandades son exclusivas para estudiantes verificados de la UCA (las cuentas
                empresario no pueden unirse).
              </div>
            ) : user && !isVerifiedStudent ? (
              <div className="rounded-[12px] border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs sm:text-sm text-amber-800 dark:text-amber-300 space-y-1.5">
                <p className="font-bold inline-flex items-center gap-1.5">
                  <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Verifica tu correo @alum.uca.es</span>
                </p>
                <p className="text-xs">
                  Para entrar directamente con esta invitación necesitas tener tu correo
                  universitario verificado. No perderás esta invitación.
                </p>
              </div>
            ) : user && myMembership?.status === 'pending_creation' ? (
              <div className="rounded-[12px] border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs sm:text-sm text-amber-800 dark:text-amber-300">
                Tienes una solicitud de creación de hermandad pendiente («
                <strong>{myMembership.hermandadName}</strong>»). Cuando moderación la resuelva
                podrás unirte a otra.
              </div>
            ) : (
              <div className="space-y-2.5 pt-1">
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  loading={joining}
                  loadingLabel="Uniéndote a la hermandad..."
                  leftIcon={
                    user ? (
                      <UserPlus className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      <LogIn className="w-5 h-5" aria-hidden="true" />
                    )
                  }
                  onClick={handleJoinClick}
                >
                  Unirme a la hermandad
                </Button>
                <p className="text-xs text-[var(--text-secondary)]">
                  {user
                    ? myMembership?.status === 'active'
                      ? `Actualmente estás en «${myMembership.hermandadName}». Te pediremos confirmar tu salida antes de cambiar.`
                      : 'Acceso directo inmediato como estudiante verificado, sin preguntas ni espera.'
                    : 'Si aún no has iniciado sesión, entrarás primero con tu cuenta UCA y completaremos tu unión automáticamente.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL: MUST LEAVE CURRENT HERMANDAD FIRST */}
      <Modal
        isOpen={switchModalOpen}
        onClose={() => !joining && setSwitchModalOpen(false)}
        title={
          <span className="inline-flex items-center gap-2 text-amber-700 dark:text-amber-300">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            <span>Ya perteneces a otra hermandad</span>
          </span>
        }
        maxWidthClass="max-w-md"
      >
        {resolved?.status === 'valid' && myMembership && (
          <div className="p-4 sm:p-5 space-y-4">
            <p className="text-sm text-[var(--text-primary)] leading-relaxed">
              Actualmente formas parte de <strong>{myMembership.hermandadName}</strong>. Solo puedes
              pertenecer a una hermandad a la vez.
            </p>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              ¿Confirmas que quieres <strong>salir de {myMembership.hermandadName}</strong> y unirte
              directamente a <strong>{resolved.hermandad.name}</strong>?
            </p>

            {switchLoadingCurrent ? (
              <div className="h-12 rounded-[10px] ds-skeleton" />
            ) : (
              isPresidentOfCurrent && (
                <div className="rounded-[10px] border border-amber-500/35 bg-amber-500/12 p-3 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  {currentSuccessor
                    ? `Eres presidente de ${myMembership.hermandadName}. Al salir, la presidencia pasará automáticamente a ${currentSuccessor.name} (${getHermandadRoleMeta(currentSuccessor.role).label}).`
                    : `Eres el último integrante de ${myMembership.hermandadName}. Al salir, quedará disuelta.`}
                </div>
              )
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                disabled={joining}
                onClick={() => setSwitchModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                variant="danger"
                loading={joining}
                disabled={switchLoadingCurrent}
                loadingLabel="Cambiando de hermandad..."
                onClick={handleConfirmSwitchAndJoin}
              >
                Salir y unirme a {resolved.hermandad.name}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
