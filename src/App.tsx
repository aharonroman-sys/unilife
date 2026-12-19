import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { AvatarProvider } from './context/AvatarContext';
import { AcademiaSection } from './components/AcademiaSection';
import { AuthModal } from './components/AuthModal';
import { BiometricLockOverlay } from './components/BiometricLockOverlay';
import { ClasesSection } from './components/ClasesSection';
import { FiestasBusinessSection } from './components/FiestasBusinessSection';
import { GuiaSection } from './components/GuiaSection';
import { Header } from './components/Header';
import { IosInstallBanner } from './components/IosInstallBanner';
import {
  DeleteAccountPage,
  PrivacyPolicyPage,
  type LegalRoute,
} from './components/LegalPages';
import { MobileNav } from './components/MobileNav';
import { ModerationSection } from './components/ModerationSection';
import { PerfilSection } from './components/PerfilSection';
import { PisosSection } from './components/PisosSection';
import { PortadaSection } from './components/PortadaSection';
import { ProfileOnboardingModal } from './components/ProfileOnboardingModal';
import { QuedadasSection } from './components/QuedadasSection';
import { ReportModal } from './components/ReportModal';
import { ToastContainer } from './components/ToastContainer';
import { TrayectosSection } from './components/TrayectosSection';
import {
  SEED_ACADEMIC_ALERTS,
  SEED_CARPOOLS,
  SEED_HOUSING,
  SEED_MEETUPS,
  SEED_NOTES,
  SEED_REVIEWS,
  SEED_SPOTS,
  SEED_TUTORS,
} from './data/campusData';
import { auth, testConnection } from './lib/firebase';
import {
  clearBiometricSessionState,
  getBiometricLockConfig,
  setBiometricManualLock,
  setBiometricSessionUnlocked,
  shouldStartBiometricLocked,
} from './lib/biometricLock';
import { GOOGLE_MAPS_API_KEY } from './lib/maps';
import { useOnlineUsers } from './hooks/useOnlineUsers';
import {
  computeProgressiveTheme,
  getStoredThemeMode,
  setStoredThemeMode,
  type ManualThemeMode,
} from './lib/theme';
import { computeUserActivityCreditsMap, resolveRealUserCredits } from './lib/ranks';
import { getCarpoolSpotsMeta, getMeetupSpotsMeta } from './lib/meetupUtils';
import { mergeWithOfficialCatalog } from './lib/officialSubjectsCatalog';
import { DEFAULT_AVATAR_CONFIG, normalizeAvatarConfig } from './data/avatarCatalog';
import {
  DEFAULT_PUBLICATION_FEES,
  ensureUserProfile,
  getCarpoolPassengers,
  getMeetupAttendees,
  isBootstrappedModeratorEmail,
  isFirestoreEmpty,
  markUserNotificationSeen,
  seedCampusDatabase,
  subscribeAllAvatars,
  subscribeAllUsers,
  subscribeAnonymousSuggestions,
  subscribeCampusNotices,
  subscribeCarpoolPassengers,
  subscribeCollaborations,
  subscribeFiestasUniversitarias,
  subscribeLeaderboard,
  subscribeMeetupAttendees,
  subscribeModeratorNotifications,
  subscribePaymentTransactions,
  subscribePublicCollection,
  subscribePublicationFees,
  subscribeReports,
  subscribeUnlockedGestures,
  subscribeUserAvatar,
  subscribeUserNotifications,
  subscribeUserOwnCollection,
  subscribeUserProfile,
  syncUserCreditsAndLeaderboard,
  toggleCarpoolJoin,
  toggleMeetupJoin,
  toggleUserFavorite,
  verifyFiestaStripeCheckout,
} from './services/firestoreService';
import type {
  AcademicAlert,
  AnonymousSuggestion,
  AppFocusMode,
  AvatarConfig,
  AvatarGestureId,
  AvatarUsuario,
  CarpoolPassenger,
  CarpoolRide,
  CollaborationProposal,
  DeepLinkFocusTarget,
  FiestaUniversitaria,
  GestoDesbloqueado,
  HousingListing,
  LeaderboardEntry,
  LocalSpot,
  Meetup,
  MeetupAttendee,
  ModeratorNotification,
  ModerationReport,
  NavTab,
  NoClassNotice,
  PaymentTransaction,
  PresenceRole,
  PublicationFeesConfig,
  ReportTargetCollection,
  StudyNote,
  Subject,
  SubjectReview,
  ToastMessage,
  TutorOffer,
  UserPrivateInfo,
  UserProfile,
} from './types/unilife';

function getDefaultFocusModeByDay(): AppFocusMode {
  const day = new Date().getDay(); // 0 = Sun, 1..4 = Mon..Thu, 5..6 = Fri..Sat
  return day === 0 || day >= 5 ? 'party' : 'study';
}

function resolveLegalRouteFromPath(pathname: string): LegalRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/privacidad') return '/privacidad';
  if (clean === '/eliminar-cuenta') return '/eliminar-cuenta';
  return null;
}

export default function App() {
  const [legalRoute, setLegalRoute] = useState<LegalRoute>(() =>
    resolveLegalRouteFromPath(window.location.pathname)
  );
  const [activeTab, setActiveTab] = useState<NavTab>('inicio');
  const [focusMode, setFocusMode] = useState<AppFocusMode>(getDefaultFocusModeByDay);
  const [manualThemeMode, setManualThemeMode] = useState<ManualThemeMode>(getStoredThemeMode);
  const [themeTokens, setThemeTokens] = useState(() =>
    computeProgressiveTheme(new Date(), getStoredThemeMode())
  );

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [userPrivate, setUserPrivate] = useState<UserPrivateInfo | null>(null);
  const [isModerator, setIsModerator] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');
  const [onboardingDismissedUid, setOnboardingDismissedUid] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    collection: ReportTargetCollection;
    id: string;
    title: string;
  } | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [focusTarget, setFocusTarget] = useState<DeepLinkFocusTarget | null>(null);

  // Progressive Day / Night Theme clock + DOM CSS variable sync
  useEffect(() => {
    const syncTheme = () => {
      const next = computeProgressiveTheme(new Date(), manualThemeMode);
      setThemeTokens(next);
      const root = document.documentElement;
      root.setAttribute('data-theme', next.isDark ? 'dark' : 'light');
      root.style.setProperty('--bg-page', next.bgPage);
      root.style.setProperty('--bg-card', next.bgCard);
      root.style.setProperty('--bg-subtle', next.bgSubtle);
      root.style.setProperty('--bg-header', next.bgHeader);
      root.style.setProperty('--border-subtle', next.borderSubtle);
      root.style.setProperty('--text-primary', next.textPrimary);
      root.style.setProperty('--text-secondary', next.textSecondary);
      root.style.setProperty('--accent', next.accent);
      root.style.setProperty('--accent-hover', next.accentHover);
      root.style.setProperty('--card-shadow', next.cardShadow);
    };

    syncTheme();
    const timer = window.setInterval(syncTheme, 30000);
    return () => window.clearInterval(timer);
  }, [manualThemeMode]);

  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  useEffect(() => {
    const syncFromUrl = () => {
      setLegalRoute(resolveLegalRouteFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', syncFromUrl);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
    };
  }, []);

  // Live Firestore states
  const [liveHousing, setLiveHousing] = useState<HousingListing[]>([]);
  const [myLiveHousing, setMyLiveHousing] = useState<HousingListing[]>([]);
  const [liveSubjects, setLiveSubjects] = useState<Subject[]>([]);
  const [liveReviews, setLiveReviews] = useState<SubjectReview[]>([]);
  const [liveNotes, setLiveNotes] = useState<StudyNote[]>([]);
  const [liveTutors, setLiveTutors] = useState<TutorOffer[]>([]);
  const [liveMeetups, setLiveMeetups] = useState<Meetup[]>([]);
  const [liveSpots, setLiveSpots] = useState<LocalSpot[]>([]);
  const [myLiveSpots, setMyLiveSpots] = useState<LocalSpot[]>([]);
  const [liveCarpools, setLiveCarpools] = useState<CarpoolRide[]>([]);
  const [liveAcademicAlerts, setLiveAcademicAlerts] = useState<AcademicAlert[]>([]);
  const [liveLeaderboard, setLiveLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [anonymousSuggestions, setAnonymousSuggestions] = useState<AnonymousSuggestion[]>([]);
  const [collaborations, setCollaborations] = useState<CollaborationProposal[]>([]);
  const [campusNotices, setCampusNotices] = useState<NoClassNotice[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [selfTotalDeducted, setSelfTotalDeducted] = useState(0);
  const [selfPenaltiesCount, setSelfPenaltiesCount] = useState(0);
  const [meetupAttendeesMap, setMeetupAttendeesMap] = useState<Record<string, MeetupAttendee[]>>({});
  const [joiningMeetupId, setJoiningMeetupId] = useState<string | null>(null);
  const [carpoolPassengersMap, setCarpoolPassengersMap] = useState<
    Record<string, CarpoolPassenger[]>
  >({});
  const [joiningCarpoolId, setJoiningCarpoolId] = useState<string | null>(null);
  const [publicationFees, setPublicationFees] = useState<PublicationFeesConfig>(
    DEFAULT_PUBLICATION_FEES
  );
  const [paymentTransactions, setPaymentTransactions] = useState<PaymentTransaction[]>([]);
  const [liveFiestas, setLiveFiestas] = useState<FiestaUniversitaria[]>([]);
  const [verifyingFiestaCheckout, setVerifyingFiestaCheckout] = useState(false);
  const [userAvatar, setUserAvatar] = useState<AvatarUsuario | null>(null);
  const [unlockedGestures, setUnlockedGestures] = useState<GestoDesbloqueado[]>([]);
  const [avatarsByUid, setAvatarsByUid] = useState<Record<string, AvatarUsuario>>({});
  const [moderatorNotifications, setModeratorNotifications] = useState<ModeratorNotification[]>([]);
  const [biometricLocked, setBiometricLocked] = useState(false);

  const shownNotifIdsRef = useRef<Set<string>>(new Set());
  const shownModNotifIdsRef = useRef<Set<string>>(new Set());
  const modNotifsLoadedRef = useRef<boolean>(false);
  const syncedSelfCreditsRef = useRef<string>('');
  const handledFiestaCheckoutRef = useRef<string | null>(null);
  const hiddenAtRef = useRef<number | null>(null);
  const prevAuthUidRef = useRef<string | null>(null);

  const openAuthModal = useCallback((mode: 'login' | 'register' = 'login') => {
    setAuthInitialMode(mode);
    setAuthModalOpen(true);
  }, []);

  const notify = useCallback(
    (message: string, type: 'success' | 'error' | 'info' | 'penalty' = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      const duration = type === 'penalty' ? 10000 : 3500;
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    },
    []
  );

  const handleToggleManualTheme = () => {
    const nextMode: ManualThemeMode = themeTokens.isDark ? 'light' : 'dark';
    setStoredThemeMode(nextMode);
    setManualThemeMode(nextMode);
    notify(
      nextMode === 'dark'
        ? 'Modo oscuro fijado durante esta sesión'
        : 'Modo claro fijado durante esta sesión',
      'info'
    );
  };

  const refreshProfile = useCallback(async (firebaseUser: User) => {
    const res = await ensureUserProfile(
      firebaseUser.uid,
      firebaseUser.email || '',
      firebaseUser.emailVerified,
      firebaseUser.displayName
    );
    setUserProfile(res.profile);
    setUserPrivate(res.privateInfo);
    setIsModerator(res.isModerator);
    return res;
  }, []);

  // Boot connection check + Auth listener
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        const previousUid = prevAuthUidRef.current;
        prevAuthUidRef.current = firebaseUser.uid;
        // If user just signed in fresh via modal (not a cold session restore), keep unlocked;
        // otherwise respect persisted local biometric lock state.
        if (previousUid === null && shouldStartBiometricLocked(firebaseUser.uid)) {
          setBiometricLocked(true);
        } else {
          setBiometricLocked(false);
        }
        try {
          const res = await refreshProfile(firebaseUser);
          if (
            res.isModerator &&
            isBootstrappedModeratorEmail(firebaseUser.email, firebaseUser.emailVerified)
          ) {
            const empty = await isFirestoreEmpty();
            if (empty) {
              await seedCampusDatabase(firebaseUser.uid);
              notify('Catálogo inicial UCA sincronizado en tiempo real en Firestore');
            }
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          if (msg !== 'AUTH_STUDENT_DOMAIN_REQUIRED') {
            notify('No se pudo cargar tu perfil desde Firestore', 'error');
          }
        }
      } else {
        if (prevAuthUidRef.current) {
          clearBiometricSessionState(prevAuthUidRef.current);
        }
        prevAuthUidRef.current = null;
        setBiometricLocked(false);
        setUserProfile(null);
        setUserPrivate(null);
        setIsModerator(false);
        setOnboardingDismissedUid(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [notify, refreshProfile]);

  // Re-lock active session if tab stays hidden > 2 minutes while biometric lock is enabled
  useEffect(() => {
    if (!user) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
        return;
      }
      const hiddenAt = hiddenAtRef.current;
      hiddenAtRef.current = null;
      if (!hiddenAt) return;
      const cfg = getBiometricLockConfig(user.uid);
      if (
        cfg &&
        cfg.rpId === window.location.hostname &&
        Date.now() - hiddenAt > 2 * 60 * 1000
      ) {
        setBiometricManualLock(user.uid, true);
        setBiometricLocked(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [user]);

  // Real-time Firestore subscriptions (open read-only catalog for visitors + live updates)
  useEffect(() => {
    if (!authReady) return;
    const unsubs = [
      subscribePublicCollection<HousingListing>('housing', isModerator, setLiveHousing),
      subscribePublicCollection<Subject>('subjects', isModerator, setLiveSubjects),
      subscribePublicCollection<SubjectReview>('reviews', isModerator, setLiveReviews),
      subscribePublicCollection<StudyNote>('notes', isModerator, setLiveNotes),
      subscribePublicCollection<TutorOffer>('tutors', isModerator, setLiveTutors),
      subscribePublicCollection<Meetup>('meetups', isModerator, setLiveMeetups),
      subscribePublicCollection<LocalSpot>('spots', isModerator, setLiveSpots),
      subscribePublicCollection<CarpoolRide>('carpools', isModerator, setLiveCarpools),
      subscribePublicCollection<AcademicAlert>('academicAlerts', isModerator, setLiveAcademicAlerts),
      subscribeLeaderboard(isModerator, setLiveLeaderboard),
      subscribeCampusNotices(isModerator, setCampusNotices),
      subscribePublicationFees(setPublicationFees),
    ];

    if (user && isModerator) {
      unsubs.push(subscribeReports(setReports));
      unsubs.push(subscribeAllUsers(setAllUsers));
      unsubs.push(subscribeAnonymousSuggestions(setAnonymousSuggestions));
      unsubs.push(subscribeCollaborations(setCollaborations));
      unsubs.push(
        subscribeModeratorNotifications((items) => {
          setModeratorNotifications(items);
          if (!modNotifsLoadedRef.current) {
            modNotifsLoadedRef.current = true;
            for (const item of items) shownModNotifIdsRef.current.add(item.id);
            return;
          }
          for (const item of items) {
            if (item.read || shownModNotifIdsRef.current.has(item.id)) continue;
            shownModNotifIdsRef.current.add(item.id);
            notify(item.message, item.type === 'publication_paid' ? 'success' : 'info');
          }
        })
      );
    } else {
      modNotifsLoadedRef.current = false;
      shownModNotifIdsRef.current.clear();
      setModeratorNotifications([]);
      setReports([]);
      setAllUsers([]);
      setAnonymousSuggestions([]);
      setCollaborations([]);
    }

    if (user) {
      unsubs.push(subscribePaymentTransactions(user.uid, isModerator, setPaymentTransactions));
      unsubs.push(subscribeAllAvatars(true, setAvatarsByUid));
      unsubs.push(subscribeUserAvatar(user.uid, setUserAvatar));
      unsubs.push(subscribeUnlockedGestures(user.uid, setUnlockedGestures));
      unsubs.push(
        subscribeUserProfile(user.uid, (fresh) => {
          if (fresh) setUserProfile(fresh);
        })
      );
      if (!isModerator) {
        unsubs.push(
          subscribeUserOwnCollection<HousingListing>('housing', user.uid, setMyLiveHousing)
        );
        unsubs.push(
          subscribeUserOwnCollection<LocalSpot>('spots', user.uid, setMyLiveSpots)
        );
      } else {
        setMyLiveHousing([]);
        setMyLiveSpots([]);
      }
      unsubs.push(
        subscribeUserNotifications(user.uid, (unseenList, totalDeducted, penaltyCount) => {
          setSelfTotalDeducted(totalDeducted);
          setSelfPenaltiesCount(penaltyCount);
          for (const notif of unseenList) {
            if (shownNotifIdsRef.current.has(notif.id)) continue;
            shownNotifIdsRef.current.add(notif.id);
            if (notif.type === 'credit_penalty') {
              notify(
                `Se te han restado ${notif.creditsDeducted} créditos UniLife por: ${notif.reason}`,
                'penalty'
              );
            }
            void markUserNotificationSeen(user.uid, notif.id).catch(() => undefined);
          }
        })
      );
    } else {
      shownNotifIdsRef.current.clear();
      setSelfTotalDeducted(0);
      setSelfPenaltiesCount(0);
      setMyLiveHousing([]);
      setMyLiveSpots([]);
      setPaymentTransactions([]);
      setUserAvatar(null);
      setUnlockedGestures([]);
      setAvatarsByUid({});
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, isModerator, notify]);

  const isBusinessUser = Boolean(user && userProfile?.role === 'business' && !isModerator);

  useEffect(() => {
    if (!authReady) return;
    const unsub = subscribeFiestasUniversitarias(
      { uid: user?.uid, isModerator, isBusiness: isBusinessUser },
      setLiveFiestas
    );
    return () => unsub();
  }, [authReady, user, isModerator, isBusinessUser]);

  useEffect(() => {
    if (
      isBusinessUser &&
      activeTab !== 'pisos' &&
      activeTab !== 'guia' &&
      activeTab !== 'fiestas' &&
      activeTab !== 'perfil'
    ) {
      setActiveTab('pisos');
    }
  }, [isBusinessUser, activeTab]);

  // Verify Stripe Checkout return for Fiestas Universitarias
  useEffect(() => {
    if (!authReady) return;
    const params = new URLSearchParams(window.location.search);
    const checkoutStatus = params.get('fiesta_checkout');
    if (!checkoutStatus) return;

    const fiestaId = params.get('fiestaId') || '';
    const sessionId = params.get('session_id') || '';

    if (checkoutStatus === 'cancel') {
      const cancelKey = `cancel:${fiestaId}`;
      if (handledFiestaCheckoutRef.current === cancelKey) return;
      handledFiestaCheckoutRef.current = cancelKey;
      window.history.replaceState({}, '', window.location.pathname);
      if (isBusinessUser) setActiveTab('fiestas');
      notify('Pago cancelado en Stripe. Puedes completarlo cuando quieras.', 'info');
      return;
    }

    if (checkoutStatus === 'success' && fiestaId && sessionId) {
      if (!user) return;
      const successKey = `success:${fiestaId}:${sessionId}`;
      if (handledFiestaCheckoutRef.current === successKey) return;
      handledFiestaCheckoutRef.current = successKey;

      if (isBusinessUser) setActiveTab('fiestas');
      setVerifyingFiestaCheckout(true);

      verifyFiestaStripeCheckout({ fiestaId, sessionId })
        .then(() => {
          notify('¡Pago verificado en Stripe! Tu fiesta ya está publicada en Inicio.', 'success');
        })
        .catch((err) => {
          notify(
            err instanceof Error
              ? err.message
              : 'No se pudo verificar automáticamente el pago de Stripe.',
            'error'
          );
        })
        .finally(() => {
          setVerifyingFiestaCheckout(false);
          window.history.replaceState({}, '', window.location.pathname);
        });
    }
  }, [authReady, user, isBusinessUser, notify]);

  const myHousingSubmissions = useMemo(() => {
    if (!user) return [];
    const source = isModerator ? liveHousing : myLiveHousing;
    return source.filter((h) => h.userId === user.uid);
  }, [user, isModerator, liveHousing, myLiveHousing]);

  const mySpotSubmissions = useMemo(() => {
    if (!user) return [];
    const source = isModerator ? liveSpots : myLiveSpots;
    return source.filter((s) => s.userId === user.uid);
  }, [user, isModerator, liveSpots, myLiveSpots]);

  const hasSeedPreviewOnly = liveSubjects.length === 0;
  const housing = liveHousing.length > 0 ? liveHousing : SEED_HOUSING;
  const subjects = useMemo(() => mergeWithOfficialCatalog(liveSubjects), [liveSubjects]);
  const reviews = liveReviews.length > 0 ? liveReviews : SEED_REVIEWS;
  const notes = liveNotes.length > 0 ? liveNotes : SEED_NOTES;
  const tutors = liveTutors.length > 0 ? liveTutors : SEED_TUTORS;
  const meetups = liveMeetups.length > 0 ? liveMeetups : SEED_MEETUPS;
  const spots = liveSpots.length > 0 ? liveSpots : SEED_SPOTS;
  const carpools = liveCarpools.length > 0 ? liveCarpools : SEED_CARPOOLS;
  const academicAlerts =
    liveAcademicAlerts.length > 0 ? liveAcademicAlerts : SEED_ACADEMIC_ALERTS;

  const favorites = userProfile?.favorites || [];

  const activeLiveMeetupIdsKey = useMemo(
    () =>
      liveMeetups
        .filter((m) => !m.isSeedPreview && m.status === 'active')
        .map((m) => m.id)
        .sort()
        .join(','),
    [liveMeetups]
  );

  useEffect(() => {
    if (!authReady || !user || !activeLiveMeetupIdsKey) {
      setMeetupAttendeesMap({});
      return;
    }
    const ids = activeLiveMeetupIdsKey.split(',').filter(Boolean);
    const unsubs = ids.map((meetupId) =>
      subscribeMeetupAttendees(meetupId, (list) => {
        setMeetupAttendeesMap((prev) => ({
          ...prev,
          [meetupId]: list,
        }));
      })
    );
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, activeLiveMeetupIdsKey]);

  const activeLiveCarpoolIdsKey = useMemo(
    () =>
      liveCarpools
        .filter((c) => !c.isSeedPreview && c.status === 'active')
        .map((c) => c.id)
        .sort()
        .join(','),
    [liveCarpools]
  );

  useEffect(() => {
    if (!authReady || !user || !activeLiveCarpoolIdsKey) {
      setCarpoolPassengersMap({});
      return;
    }
    const ids = activeLiveCarpoolIdsKey.split(',').filter(Boolean);
    const unsubs = ids.map((carpoolId) =>
      subscribeCarpoolPassengers(carpoolId, (list) => {
        setCarpoolPassengersMap((prev) => ({
          ...prev,
          [carpoolId]: list,
        }));
      })
    );
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, activeLiveCarpoolIdsKey]);

  const handleToggleMeetupJoin = useCallback(
    async (m: Meetup) => {
      if (!user) {
        notify('Inicia sesión para apuntarte a un plan', 'info');
        setAuthModalOpen(true);
        return;
      }
      if (userProfile?.isBanned) {
        notify('Tu cuenta está suspendida', 'error');
        return;
      }
      if (m.isSeedPreview) {
        notify(
          'Vista previa: sincroniza el catálogo desde Moderación para apuntarte en vivo',
          'info'
        );
        return;
      }
      if (joiningMeetupId === m.id) return;

      const meta = getMeetupSpotsMeta(m, meetupAttendeesMap, user.uid);
      if (!meta.isJoined && meta.isFull) {
        notify('El plan ya está completo', 'error');
        return;
      }

      const myName = (userProfile?.name || user.displayName || 'Estudiante UCA')
        .trim()
        .slice(0, 80);
      const hadExistingKey = Object.prototype.hasOwnProperty.call(
        meetupAttendeesMap,
        m.id
      );
      const prevAttendees = meetupAttendeesMap[m.id] || [];
      const prevCount = Number.isFinite(Number(m.attendeesCount))
        ? Math.max(0, Math.round(Number(m.attendeesCount)))
        : meta.takenSpots;

      const nextOptimisticAttendees: MeetupAttendee[] = meta.isJoined
        ? prevAttendees.filter((a) => a.userId !== user.uid)
        : [
            ...prevAttendees.filter((a) => a.userId !== user.uid),
            { userId: user.uid, name: myName || 'Estudiante UCA' },
          ];

      const optimisticCount = hadExistingKey
        ? nextOptimisticAttendees.length
        : meta.isJoined
        ? Math.max(0, prevCount - 1)
        : Math.min(meta.maxSpots, prevCount + 1);

      setJoiningMeetupId(m.id);
      setMeetupAttendeesMap((prev) => ({ ...prev, [m.id]: nextOptimisticAttendees }));
      setLiveMeetups((prev) =>
        prev.map((item) =>
          item.id === m.id ? { ...item, attendeesCount: optimisticCount } : item
        )
      );

      try {
        const result = await toggleMeetupJoin(m.id, user.uid, myName);
        const refreshed = await getMeetupAttendees(m.id);
        const effectiveAttendees =
          refreshed.length > 0 || result.attendeesCount === 0
            ? refreshed
            : nextOptimisticAttendees;
        setMeetupAttendeesMap((prev) => ({ ...prev, [m.id]: effectiveAttendees }));
        setLiveMeetups((prev) =>
          prev.map((item) =>
            item.id === m.id
              ? {
                  ...item,
                  attendeesCount:
                    refreshed.length > 0 || result.attendeesCount === 0
                      ? refreshed.length
                      : result.attendeesCount,
                }
              : item
          )
        );
        notify(
          result.joined ? 'Te has apuntado al plan' : 'Has salido del plan',
          result.joined ? 'success' : 'info'
        );
      } catch (err: unknown) {
        if (hadExistingKey) {
          setMeetupAttendeesMap((prev) => ({ ...prev, [m.id]: prevAttendees }));
        } else {
          setMeetupAttendeesMap((prev) => {
            const copy = { ...prev };
            delete copy[m.id];
            return copy;
          });
        }
        setLiveMeetups((prev) =>
          prev.map((item) =>
            item.id === m.id ? { ...item, attendeesCount: prevCount } : item
          )
        );
        let msg = 'No se pudo actualizar tu plaza';
        if (err instanceof Error && err.message) {
          if (err.message === 'MEETUP_FULL') {
            msg = 'El plan ya está completo';
          } else if (
            err.message.includes('permission') ||
            err.message.includes('PERMISSION_DENIED')
          ) {
            msg = 'Sin permisos en Firestore para apuntarte. Comprueba tu sesión.';
          }
        }
        notify(msg, 'error');
      } finally {
        setJoiningMeetupId(null);
      }
    },
    [user, userProfile, joiningMeetupId, meetupAttendeesMap, notify]
  );

  const handleToggleCarpoolJoin = useCallback(
    async (ride: CarpoolRide) => {
      if (!user) {
        notify('Inicia sesión para reservar plaza en este trayecto', 'info');
        setAuthModalOpen(true);
        return;
      }
      if (userProfile?.isBanned) {
        notify('Tu cuenta está suspendida', 'error');
        return;
      }
      if (ride.isSeedPreview) {
        notify(
          'Vista previa: sincroniza el catálogo desde Moderación para apuntarte en vivo',
          'info'
        );
        return;
      }
      if (joiningCarpoolId === ride.id) return;

      const meta = getCarpoolSpotsMeta(ride, carpoolPassengersMap, user.uid);
      if (meta.isDriver) {
        notify('Eres el conductor de este trayecto', 'info');
        return;
      }
      if (!meta.isJoined && meta.isFull) {
        notify('Este trayecto ya está completo', 'error');
        return;
      }

      const myName = (userProfile?.name || user.displayName || 'Estudiante UCA')
        .trim()
        .slice(0, 80);
      const hadExistingKey = Object.prototype.hasOwnProperty.call(
        carpoolPassengersMap,
        ride.id
      );
      const prevPassengers = carpoolPassengersMap[ride.id] || [];
      const prevCount = Number.isFinite(Number(ride.passengersCount))
        ? Math.max(0, Math.round(Number(ride.passengersCount)))
        : meta.takenSeats;

      const nextOptimisticPassengers: CarpoolPassenger[] = meta.isJoined
        ? prevPassengers.filter((p) => p.userId !== user.uid)
        : [
            ...prevPassengers.filter((p) => p.userId !== user.uid),
            { userId: user.uid, name: myName || 'Estudiante UCA' },
          ];

      const optimisticCount = hadExistingKey
        ? nextOptimisticPassengers.length
        : meta.isJoined
        ? Math.max(0, prevCount - 1)
        : Math.min(meta.totalSeats, prevCount + 1);

      setJoiningCarpoolId(ride.id);
      setCarpoolPassengersMap((prev) => ({
        ...prev,
        [ride.id]: nextOptimisticPassengers,
      }));
      setLiveCarpools((prev) =>
        prev.map((item) =>
          item.id === ride.id ? { ...item, passengersCount: optimisticCount } : item
        )
      );

      try {
        const result = await toggleCarpoolJoin(ride.id, user.uid, myName);
        const refreshed = await getCarpoolPassengers(ride.id);
        const effectivePassengers =
          refreshed.length > 0 || result.passengersCount === 0
            ? refreshed
            : nextOptimisticPassengers;
        setCarpoolPassengersMap((prev) => ({
          ...prev,
          [ride.id]: effectivePassengers,
        }));
        setLiveCarpools((prev) =>
          prev.map((item) =>
            item.id === ride.id
              ? {
                  ...item,
                  passengersCount:
                    refreshed.length > 0 || result.passengersCount === 0
                      ? refreshed.length
                      : result.passengersCount,
                }
              : item
          )
        );
        notify(
          result.joined ? 'Plaza reservada en el trayecto' : 'Has salido del trayecto',
          result.joined ? 'success' : 'info'
        );
      } catch (err: unknown) {
        if (hadExistingKey) {
          setCarpoolPassengersMap((prev) => ({ ...prev, [ride.id]: prevPassengers }));
        } else {
          setCarpoolPassengersMap((prev) => {
            const copy = { ...prev };
            delete copy[ride.id];
            return copy;
          });
        }
        setLiveCarpools((prev) =>
          prev.map((item) =>
            item.id === ride.id ? { ...item, passengersCount: prevCount } : item
          )
        );
        let msg = 'No se pudo actualizar tu plaza en el trayecto';
        if (err instanceof Error && err.message) {
          if (err.message === 'CARPOOL_FULL') {
            msg = 'Este trayecto ya está completo';
          } else if (
            err.message.includes('permission') ||
            err.message.includes('PERMISSION_DENIED')
          ) {
            msg = 'Sin permisos en Firestore para apuntarte. Comprueba tu sesión.';
          }
        }
        notify(msg, 'error');
      } finally {
        setJoiningCarpoolId(null);
      }
    },
    [user, userProfile, joiningCarpoolId, carpoolPassengersMap, notify]
  );

  const handleToggleFavorite = async (itemKey: string) => {
    if (!user || !userProfile) {
      notify('Inicia sesión para guardar favoritos en tu perfil', 'info');
      setAuthModalOpen(true);
      return;
    }
    const current = userProfile.favorites || [];
    const exists = current.includes(itemKey);
    const optimistic = exists
      ? current.filter((x) => x !== itemKey)
      : [itemKey, ...current].slice(0, 50);
    setUserProfile((prev) => (prev ? { ...prev, favorites: optimistic } : prev));
    try {
      const saved = await toggleUserFavorite(user.uid, itemKey, current);
      setUserProfile((prev) => (prev ? { ...prev, favorites: saved } : prev));
      notify(exists ? 'Quitado de favoritos' : 'Guardado en tus favoritos', 'info');
    } catch {
      setUserProfile((prev) => (prev ? { ...prev, favorites: current } : prev));
      notify('No se pudo actualizar favoritos', 'error');
    }
  };

  const activityByUid = useMemo(
    () =>
      computeUserActivityCreditsMap({
        notes: liveNotes,
        meetups: liveMeetups,
        carpools: liveCarpools,
        tutors: liveTutors,
        reviews: liveReviews,
        housing: liveHousing,
        spots: liveSpots,
      }),
    [liveNotes, liveMeetups, liveCarpools, liveTutors, liveReviews, liveHousing, liveSpots]
  );

  const displayCredits = useMemo(() => {
    if (!user) return 0;
    return resolveRealUserCredits({
      storedCredits: userProfile?.credits,
      activityCredits: activityByUid.get(user.uid) || 0,
      totalPenaltiesDeducted: selfTotalDeducted,
      creditsManuallyAdjusted: userProfile?.creditsManuallyAdjusted,
    });
  }, [
    user,
    userProfile?.credits,
    userProfile?.creditsManuallyAdjusted,
    activityByUid,
    selfTotalDeducted,
  ]);

  useEffect(() => {
    if (!authReady || !user || !userProfile || hasSeedPreviewOnly || isBusinessUser) return;
    const selfLeaderboard = liveLeaderboard.find((e) => e.uid === user.uid);
    const needsSync =
      userProfile.credits !== displayCredits ||
      (!userProfile.isBanned && (!selfLeaderboard || selfLeaderboard.credits !== displayCredits));
    if (!needsSync) return;

    const syncKey = `${user.uid}:${displayCredits}:${userProfile.credits ?? 'none'}:${selfLeaderboard?.credits ?? 'none'}`;
    if (syncedSelfCreditsRef.current === syncKey) return;
    syncedSelfCreditsRef.current = syncKey;
    void syncUserCreditsAndLeaderboard(userProfile, displayCredits);
  }, [authReady, user, userProfile, hasSeedPreviewOnly, isBusinessUser, displayCredits, liveLeaderboard]);

  const effectiveAvatarConfig = useMemo(
    () =>
      normalizeAvatarConfig(
        userAvatar?.avatarConfig || userProfile?.avatarConfig || DEFAULT_AVATAR_CONFIG
      ),
    [userAvatar?.avatarConfig, userProfile?.avatarConfig]
  );

  const handleSyncAppAvatarState = useCallback(
    (cleanConfig: AvatarConfig) => {
      if (!user) return;
      const safePoints = Math.max(0, Math.round(displayCredits || 0));
      const nextEntry: AvatarUsuario = {
        usuarioId: user.uid,
        avatarConfig: cleanConfig,
        puntosUnilife: safePoints,
      };
      setUserAvatar(nextEntry);
      setAvatarsByUid((prev) => ({
        ...prev,
        [user.uid]: nextEntry,
      }));
      setUserProfile((prev) => (prev ? { ...prev, avatarConfig: cleanConfig } : prev));
    },
    [user, displayCredits]
  );

  const handleAvatarPointsUpdated = useCallback(
    (newBalance: number, unlockedId: AvatarGestureId) => {
      const safeBalance = Math.max(0, Math.round(newBalance));
      if (user) {
        syncedSelfCreditsRef.current = `${user.uid}:${safeBalance}:${safeBalance}:${safeBalance}`;
      }
      setUserProfile((prev) =>
        prev
          ? { ...prev, credits: safeBalance, creditsManuallyAdjusted: true }
          : prev
      );
      setUserAvatar((prev) =>
        prev ? { ...prev, puntosUnilife: safeBalance } : prev
      );
      if (user) {
        setUnlockedGestures((prev) =>
          prev.some((g) => g.gestoId === unlockedId)
            ? prev
            : [
                ...prev,
                {
                  id: `${user.uid}_${unlockedId}`,
                  usuarioId: user.uid,
                  gestoId: unlockedId,
                },
              ]
        );
      }
    },
    [user]
  );

  const pendingReportsCount = useMemo(
    () =>
      reports.filter((r) => r.status === 'pending').length +
      liveHousing.filter((h) => h.status === 'pending' || h.status === 'pendiente_pago').length +
      liveSpots.filter((s) => s.status === 'pending' || s.status === 'pendiente_pago').length +
      liveFiestas.filter((f) => f.estado === 'pendiente_revision').length +
      moderatorNotifications.filter((n) => !n.read).length,
    [reports, liveHousing, liveSpots, liveFiestas, moderatorNotifications]
  );

  const navigateLegalRoute = useCallback((route: LegalRoute) => {
    const nextPath = route ?? '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setLegalRoute(route);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleNavigate = (tab: NavTab) => {
    if (legalRoute !== null) {
      if (window.location.pathname !== '/') {
        window.history.pushState({}, '', '/');
      }
      setLegalRoute(null);
    }
    if (
      isBusinessUser &&
      tab !== 'pisos' &&
      tab !== 'guia' &&
      tab !== 'fiestas' &&
      tab !== 'perfil'
    ) {
      setActiveTab('pisos');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenTarget = useCallback(
    (target: Omit<DeepLinkFocusTarget, 'nonce'>) => {
      if (legalRoute !== null) {
        if (window.location.pathname !== '/') {
          window.history.pushState({}, '', '/');
        }
        setLegalRoute(null);
      }
      if (
        isBusinessUser &&
        target.tab !== 'pisos' &&
        target.tab !== 'guia' &&
        target.tab !== 'fiestas' &&
        target.tab !== 'perfil'
      ) {
        setActiveTab('pisos');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      setFocusTarget({ ...target, nonce: Date.now() });
      setActiveTab(target.tab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [isBusinessUser, legalRoute]
  );

  const handleConsumeFocusTarget = useCallback(() => {
    setFocusTarget(null);
  }, []);

  const presenceRole: PresenceRole = !user
    ? 'guest'
    : isModerator
      ? 'moderator'
      : userProfile?.role || 'student';

  const presenceDisplayName =
    userProfile?.businessName || userProfile?.name || user?.displayName || undefined;

  const { onlineCount, registeredOnlineCount, guestOnlineCount } = useOnlineUsers({
    user,
    authReady,
    role: presenceRole,
    displayName: presenceDisplayName,
  });

  const appShell = (
    <div className="min-h-dvh w-full overflow-x-clip flex flex-col theme-page">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Header
        activeTab={activeTab}
        onNavigate={handleNavigate}
        focusMode={focusMode}
        onChangeFocusMode={setFocusMode}
        themeMode={manualThemeMode}
        isDark={themeTokens.isDark}
        themeLabel={themeTokens.modeLabel}
        onToggleTheme={handleToggleManualTheme}
        user={user}
        userProfile={userProfile}
        displayCredits={displayCredits}
        isModerator={isModerator}
        isBusinessUser={isBusinessUser}
        pendingReportsCount={pendingReportsCount}
        onlineCount={onlineCount}
        registeredOnlineCount={registeredOnlineCount}
        guestOnlineCount={guestOnlineCount}
        onOpenAuth={() => openAuthModal('login')}
        onOpenRegister={() => openAuthModal('register')}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 pt-3.5 sm:pt-6 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:pb-12">
        {legalRoute === '/privacidad' ? (
          <PrivacyPolicyPage
            onGoHome={() => navigateLegalRoute(null)}
            onNavigateLegal={(route) => navigateLegalRoute(route)}
          />
        ) : legalRoute === '/eliminar-cuenta' ? (
          <DeleteAccountPage
            user={user}
            onGoHome={() => navigateLegalRoute(null)}
            onNavigateLegal={(route) => navigateLegalRoute(route)}
            onNotify={notify}
          />
        ) : (
          <>
            {isModerator && hasSeedPreviewOnly && activeTab !== 'moderacion' && (
              <div className="mb-5 px-4 py-3 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <span className="text-slate-700">
                  Estás viendo la vista previa local. Publica el catálogo inicial en Firestore para
                  que los clientes interactúen en tiempo real.
                </span>
                <button
                  type="button"
                  onClick={() => handleNavigate('moderacion')}
                  className="px-3.5 py-1.5 rounded-lg bg-[#2563EB] text-white font-semibold shrink-0 self-start sm:self-auto cursor-pointer"
                >
                  Ir a Moderación
                </button>
              </div>
            )}

            <div className="animate-fade-in">
              {!isBusinessUser && activeTab === 'inicio' && (
            <PortadaSection
              focusMode={focusMode}
              onChangeFocusMode={setFocusMode}
              user={user}
              userProfile={userProfile}
              isModerator={isModerator}
              displayCredits={displayCredits}
              leaderboard={liveLeaderboard}
              noClassNotices={campusNotices}
              academicAlerts={academicAlerts}
              housing={housing}
              subjects={subjects}
              reviews={reviews}
              notes={notes}
              meetups={meetups}
              meetupAttendeesMap={meetupAttendeesMap}
              spots={spots}
              carpools={carpools}
              carpoolPassengersMap={carpoolPassengersMap}
              tutors={tutors}
              fiestas={liveFiestas}
              avatarsByUid={avatarsByUid}
              userAvatarConfig={effectiveAvatarConfig}
              favorites={favorites}
              onToggleFavorite={handleToggleFavorite}
              onNavigate={handleNavigate}
              onOpenTarget={handleOpenTarget}
              onOpenAuth={() => setAuthModalOpen(true)}
              onNotify={notify}
            />
          )}

          {activeTab === 'pisos' && (
            <PisosSection
              listings={housing}
              mySubmissions={myHousingSubmissions}
              user={user}
              userProfile={userProfile}
              userPrivate={userPrivate}
              isModerator={isModerator}
              isBusinessUser={isBusinessUser}
              publicationFees={publicationFees}
              favorites={favorites}
              focusTarget={focusTarget}
              onConsumeFocusTarget={handleConsumeFocusTarget}
              onToggleFavorite={handleToggleFavorite}
              onRequireAuth={() => setAuthModalOpen(true)}
              onReport={(collection, id, title) => setReportTarget({ collection, id, title })}
              onNotify={notify}
            />
          )}

          {!isBusinessUser && activeTab === 'academia' && (
            <AcademiaSection
              subjects={subjects}
              reviews={reviews}
              notes={notes}
              user={user}
              userProfile={userProfile}
              isModerator={isModerator}
              favorites={favorites}
              focusTarget={focusTarget}
              onConsumeFocusTarget={handleConsumeFocusTarget}
              onToggleFavorite={handleToggleFavorite}
              onRequireAuth={() => setAuthModalOpen(true)}
              onReport={(collection, id, title) => setReportTarget({ collection, id, title })}
              onNotify={notify}
            />
          )}

          {!isBusinessUser && activeTab === 'trayectos' && (
            <TrayectosSection
              rides={carpools}
              carpoolPassengersMap={carpoolPassengersMap}
              joiningId={joiningCarpoolId}
              onToggleCarpoolJoin={handleToggleCarpoolJoin}
              user={user}
              userProfile={userProfile}
              userPrivate={userPrivate}
              isModerator={isModerator}
              favorites={favorites}
              focusTarget={focusTarget}
              onConsumeFocusTarget={handleConsumeFocusTarget}
              onToggleFavorite={handleToggleFavorite}
              onRequireAuth={() => setAuthModalOpen(true)}
              onReport={(collection, id, title) => setReportTarget({ collection, id, title })}
              onNotify={notify}
            />
          )}

          {!isBusinessUser && activeTab === 'clases' && (
            <ClasesSection
              tutors={tutors}
              subjects={subjects}
              user={user}
              userProfile={userProfile}
              userPrivate={userPrivate}
              isModerator={isModerator}
              onRequireAuth={() => setAuthModalOpen(true)}
              onReport={(collection, id, title) => setReportTarget({ collection, id, title })}
              onNotify={notify}
            />
          )}

          {!isBusinessUser && activeTab === 'quedadas' && (
            <QuedadasSection
              meetups={meetups}
              meetupAttendeesMap={meetupAttendeesMap}
              joiningId={joiningMeetupId}
              onToggleMeetupJoin={handleToggleMeetupJoin}
              user={user}
              userProfile={userProfile}
              isModerator={isModerator}
              favorites={favorites}
              focusTarget={focusTarget}
              onConsumeFocusTarget={handleConsumeFocusTarget}
              onToggleFavorite={handleToggleFavorite}
              onRequireAuth={() => setAuthModalOpen(true)}
              onReport={(collection, id, title) => setReportTarget({ collection, id, title })}
              onNotify={notify}
            />
          )}

          {activeTab === 'guia' && (
            <GuiaSection
              spots={spots}
              mySubmissions={mySpotSubmissions}
              user={user}
              userProfile={userProfile}
              isModerator={isModerator}
              isBusinessUser={isBusinessUser}
              publicationFees={publicationFees}
              focusTarget={focusTarget}
              onConsumeFocusTarget={handleConsumeFocusTarget}
              onRequireAuth={() => setAuthModalOpen(true)}
              onReport={(collection, id, title) => setReportTarget({ collection, id, title })}
              onNotify={notify}
            />
          )}

          {isBusinessUser && activeTab === 'fiestas' && (
            <FiestasBusinessSection
              user={user}
              userProfile={userProfile}
              fiestas={liveFiestas}
              publicationFees={publicationFees}
              verifyingCheckout={verifyingFiestaCheckout}
              onNotify={notify}
            />
          )}

          {activeTab === 'perfil' && (
            <PerfilSection
              user={user}
              userProfile={userProfile}
              userPrivate={userPrivate}
              displayCredits={displayCredits}
              penaltiesCount={selfPenaltiesCount}
              favorites={favorites}
              onToggleFavorite={handleToggleFavorite}
              isModerator={isModerator}
              isBusinessUser={isBusinessUser}
              myHousingSubmissions={myHousingSubmissions}
              mySpotSubmissions={mySpotSubmissions}
              housing={housing}
              subjects={subjects}
              notes={notes}
              reviews={reviews}
              tutors={tutors}
              meetups={meetups}
              meetupAttendeesMap={meetupAttendeesMap}
              spots={spots}
              carpools={carpools}
              carpoolPassengersMap={carpoolPassengersMap}
              noClassNotices={campusNotices}
              onOpenAuth={() => setAuthModalOpen(true)}
              onNavigate={handleNavigate}
              onOpenTarget={handleOpenTarget}
              onProfileSaved={() => {
                if (user) refreshProfile(user);
              }}
              userAvatarConfig={effectiveAvatarConfig}
              unlockedGestures={unlockedGestures}
              onAvatarPointsUpdated={handleAvatarPointsUpdated}
              onLockBiometric={() => {
                if (!user) return;
                setBiometricManualLock(user.uid, true);
                setBiometricLocked(true);
              }}
              onNotify={notify}
            />
          )}

          {!isBusinessUser && activeTab === 'moderacion' && (
            <ModerationSection
              user={user}
              isModerator={isModerator}
              reports={reports}
              suggestions={anonymousSuggestions}
              collaborations={collaborations}
              noClassNotices={campusNotices}
              publicationFees={publicationFees}
              paymentTransactions={paymentTransactions}
              moderatorNotifications={moderatorNotifications}
              fiestas={liveFiestas}
              users={allUsers}
              leaderboard={liveLeaderboard}
              housing={housing}
              subjects={subjects}
              reviews={reviews}
              notes={notes}
              tutors={tutors}
              meetups={meetups}
              spots={spots}
              carpools={carpools}
              hasSeedPreviewOnly={hasSeedPreviewOnly}
              onNotify={notify}
            />
          )}
            </div>
          </>
        )}

        <footer className="mt-10 pt-5 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-500">
          <span>UniLife Algeciras · Campus Bahía de Algeciras (UCA)</span>
          <nav aria-label="Enlaces legales" className="flex items-center gap-4">
            <a
              href="/privacidad"
              onClick={(e) => {
                e.preventDefault();
                navigateLegalRoute('/privacidad');
              }}
              className="hover:text-[#2563EB] underline-offset-2 hover:underline transition-colors"
            >
              Política de Privacidad
            </a>
            <a
              href="/eliminar-cuenta"
              onClick={(e) => {
                e.preventDefault();
                navigateLegalRoute('/eliminar-cuenta');
              }}
              className="hover:text-rose-600 underline-offset-2 hover:underline transition-colors"
            >
              Eliminar cuenta
            </a>
          </nav>
        </footer>
      </main>

      <MobileNav
        activeTab={activeTab}
        onNavigate={handleNavigate}
        isModerator={isModerator}
        isBusinessUser={isBusinessUser}
      />

      <IosInstallBanner />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authInitialMode}
        onClose={() => setAuthModalOpen(false)}
        onOpenLegal={(route) => navigateLegalRoute(route)}
        onAuthCompleted={({ role }) => {
          const currentUid = auth.currentUser?.uid;
          if (currentUid) {
            setBiometricSessionUnlocked(currentUid, true);
          }
          setBiometricLocked(false);
          if (role === 'business') {
            setActiveTab('pisos');
          }
        }}
        onNotify={notify}
      />

      {user && biometricLocked && (
        <BiometricLockOverlay
          uid={user.uid}
          accountLabel={user.email || userProfile?.name || user.displayName || 'Tu cuenta'}
          onUnlocked={() => setBiometricLocked(false)}
          onSignOutFallback={async () => {
            clearBiometricSessionState(user.uid);
            setBiometricLocked(false);
            await signOut(auth).catch(() => undefined);
            setAuthInitialMode('login');
            setAuthModalOpen(true);
          }}
        />
      )}

      <ProfileOnboardingModal
        isOpen={Boolean(
          user &&
            userProfile &&
            !isModerator &&
            !userProfile.onboardingCompleted &&
            !(
              userProfile.role !== 'business' &&
              (userProfile.careerStartAcademicYear ||
                (userProfile.degree && userProfile.degree.trim().length > 0))
            ) &&
            onboardingDismissedUid !== user.uid
        )}
        user={user}
        userProfile={userProfile}
        initialAvatarConfig={effectiveAvatarConfig}
        onClose={() => {
          if (user) setOnboardingDismissedUid(user.uid);
        }}
        onRoleSaved={() => {
          if (user) void refreshProfile(user);
        }}
        onSwitchAccount={() => {
          setAuthInitialMode('register');
          setAuthModalOpen(true);
        }}
        onCompleted={(chosenRole) => {
          if (user) void refreshProfile(user);
          if (chosenRole === 'business') {
            setActiveTab('pisos');
          }
        }}
        onNotify={notify}
      />

      <ReportModal
        target={reportTarget}
        userId={user?.uid || ''}
        reporterName={userProfile?.name || user?.displayName || 'Estudiante UCA'}
        onClose={() => setReportTarget(null)}
        onNotify={notify}
      />
    </div>
  );

  const wrappedApp = (
    <AvatarProvider
      uid={user?.uid || null}
      userProfile={userProfile}
      userAvatar={userAvatar}
      avatarsByUid={avatarsByUid}
      unlockedGestures={unlockedGestures}
      displayCredits={displayCredits}
      onSyncAppAvatarState={handleSyncAppAvatarState}
    >
      {appShell}
    </AvatarProvider>
  );

  if (!GOOGLE_MAPS_API_KEY) {
    return wrappedApp;
  }

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      language="es"
      region="ES"
      libraries={['places', 'marker', 'geometry']}
    >
      {wrappedApp}
    </APIProvider>
  );
}
