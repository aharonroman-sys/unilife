import { useCallback, useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AcademiaSection } from './components/AcademiaSection';
import { AuthModal } from './components/AuthModal';
import { ClasesSection } from './components/ClasesSection';
import { GuiaSection } from './components/GuiaSection';
import { Header } from './components/Header';
import { MobileNav } from './components/MobileNav';
import { ModerationSection } from './components/ModerationSection';
import { PerfilSection } from './components/PerfilSection';
import { PisosSection } from './components/PisosSection';
import { ProfileOnboardingModal } from './components/ProfileOnboardingModal';
import { QuedadasSection } from './components/QuedadasSection';
import { ReportModal } from './components/ReportModal';
import { ToastContainer } from './components/ToastContainer';
import {
  INITIAL_SUBJECTS,
  SEED_HOUSING,
  SEED_MEETUPS,
  SEED_NOTES,
  SEED_REVIEWS,
  SEED_SPOTS,
  SEED_TUTORS,
} from './data/campusData';
import { auth, testConnection } from './lib/firebase';
import { GOOGLE_MAPS_API_KEY } from './lib/maps';
import {
  ensureUserProfile,
  isBootstrappedModeratorEmail,
  isFirestoreEmpty,
  seedCampusDatabase,
  subscribeAllUsers,
  subscribePublicCollection,
  subscribeReports,
} from './services/firestoreService';
import type {
  HousingListing,
  LocalSpot,
  Meetup,
  ModerationReport,
  NavTab,
  ReportTargetCollection,
  StudyNote,
  Subject,
  SubjectReview,
  ToastMessage,
  TutorOffer,
  UserPrivateInfo,
  UserProfile,
} from './types/unilife';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('pisos');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [userPrivate, setUserPrivate] = useState<UserPrivateInfo | null>(null);
  const [isModerator, setIsModerator] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [onboardingDismissedUid, setOnboardingDismissedUid] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    collection: ReportTargetCollection;
    id: string;
    title: string;
  } | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  // Live Firestore states
  const [liveHousing, setLiveHousing] = useState<HousingListing[]>([]);
  const [liveSubjects, setLiveSubjects] = useState<Subject[]>([]);
  const [liveReviews, setLiveReviews] = useState<SubjectReview[]>([]);
  const [liveNotes, setLiveNotes] = useState<StudyNote[]>([]);
  const [liveTutors, setLiveTutors] = useState<TutorOffer[]>([]);
  const [liveMeetups, setLiveMeetups] = useState<Meetup[]>([]);
  const [liveSpots, setLiveSpots] = useState<LocalSpot[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);

  const notify = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3500);
    },
    []
  );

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
        try {
          const res = await refreshProfile(firebaseUser);
          // If the moderator signs in and Firestore has no subjects yet, initialize catalog automatically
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
        } catch {
          notify('No se pudo cargar tu perfil desde Firestore', 'error');
        }
      } else {
        setUserProfile(null);
        setUserPrivate(null);
        setIsModerator(false);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [notify, refreshProfile]);

  // Real-time Firestore subscriptions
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
    ];

    if (user && isModerator) {
      unsubs.push(subscribeReports(setReports));
      unsubs.push(subscribeAllUsers(setAllUsers));
    } else {
      setReports([]);
      setAllUsers([]);
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, isModerator]);

  // Seamless preview catalog if Firestore hasn't been seeded by Moderator yet
  const hasSeedPreviewOnly = liveSubjects.length === 0;
  const housing = liveHousing.length > 0 ? liveHousing : SEED_HOUSING;
  const subjects = liveSubjects.length > 0 ? liveSubjects : INITIAL_SUBJECTS;
  const reviews = liveReviews.length > 0 ? liveReviews : SEED_REVIEWS;
  const notes = liveNotes.length > 0 ? liveNotes : SEED_NOTES;
  const tutors = liveTutors.length > 0 ? liveTutors : SEED_TUTORS;
  const meetups = liveMeetups.length > 0 ? liveMeetups : SEED_MEETUPS;
  const spots = liveSpots.length > 0 ? liveSpots : SEED_SPOTS;

  const pendingReportsCount = useMemo(
    () => reports.filter((r) => r.status === 'pending').length,
    [reports]
  );

  const handleNavigate = (tab: NavTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const appShell = (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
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
        user={user}
        userProfile={userProfile}
        isModerator={isModerator}
        pendingReportsCount={pendingReportsCount}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-12">
        {isModerator && hasSeedPreviewOnly && activeTab !== 'moderacion' && (
          <div className="mb-5 px-4 py-3 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <span className="text-slate-700">
              Estás viendo la vista previa local. Publica el catálogo inicial en Firestore para que
              los clientes interactúen en tiempo real.
            </span>
            <button
              type="button"
              onClick={() => handleNavigate('moderacion')}
              className="px-3.5 py-1.5 rounded-lg bg-[#2563EB] text-white font-semibold shrink-0 self-start sm:self-auto"
            >
              Ir a Moderación
            </button>
          </div>
        )}

        <div className="animate-fade-in">
          {activeTab === 'pisos' && (
            <PisosSection
              listings={housing}
              user={user}
              userProfile={userProfile}
              userPrivate={userPrivate}
              isModerator={isModerator}
              onRequireAuth={() => setAuthModalOpen(true)}
              onReport={(collection, id, title) => setReportTarget({ collection, id, title })}
              onNotify={notify}
            />
          )}

          {activeTab === 'academia' && (
            <AcademiaSection
              subjects={subjects}
              reviews={reviews}
              notes={notes}
              user={user}
              userProfile={userProfile}
              isModerator={isModerator}
              onRequireAuth={() => setAuthModalOpen(true)}
              onReport={(collection, id, title) => setReportTarget({ collection, id, title })}
              onNotify={notify}
            />
          )}

          {activeTab === 'clases' && (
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

          {activeTab === 'quedadas' && (
            <QuedadasSection
              meetups={meetups}
              user={user}
              userProfile={userProfile}
              isModerator={isModerator}
              onRequireAuth={() => setAuthModalOpen(true)}
              onReport={(collection, id, title) => setReportTarget({ collection, id, title })}
              onNotify={notify}
            />
          )}

          {activeTab === 'guia' && (
            <GuiaSection
              spots={spots}
              user={user}
              userProfile={userProfile}
              isModerator={isModerator}
              onRequireAuth={() => setAuthModalOpen(true)}
              onReport={(collection, id, title) => setReportTarget({ collection, id, title })}
              onNotify={notify}
            />
          )}

          {activeTab === 'perfil' && (
            <PerfilSection
              user={user}
              userProfile={userProfile}
              userPrivate={userPrivate}
              isModerator={isModerator}
              housing={housing}
              notes={notes}
              reviews={reviews}
              tutors={tutors}
              meetups={meetups}
              spots={spots}
              onOpenAuth={() => setAuthModalOpen(true)}
              onNavigate={handleNavigate}
              onProfileSaved={() => {
                if (user) refreshProfile(user);
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'moderacion' && (
            <ModerationSection
              user={user}
              isModerator={isModerator}
              reports={reports}
              users={allUsers}
              housing={housing}
              subjects={subjects}
              reviews={reviews}
              notes={notes}
              tutors={tutors}
              meetups={meetups}
              spots={spots}
              hasSeedPreviewOnly={hasSeedPreviewOnly}
              onNotify={notify}
            />
          )}
        </div>
      </main>

      <MobileNav activeTab={activeTab} onNavigate={handleNavigate} isModerator={isModerator} />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onNotify={notify}
      />

      <ProfileOnboardingModal
        isOpen={Boolean(
          user &&
            userProfile &&
            !userProfile.careerStartAcademicYear &&
            onboardingDismissedUid !== user.uid
        )}
        user={user}
        userProfile={userProfile}
        onClose={() => {
          if (user) setOnboardingDismissedUid(user.uid);
        }}
        onCompleted={() => {
          if (user) refreshProfile(user);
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

  if (!GOOGLE_MAPS_API_KEY) {
    return appShell;
  }

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      language="es"
      region="ES"
      libraries={['places', 'marker', 'geometry']}
    >
      {appShell}
    </APIProvider>
  );
}
