import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { deleteUser, signOut, type User } from 'firebase/auth';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import {
  INITIAL_SUBJECTS,
  PARTY_EVENTS,
  SEED_ACADEMIC_ALERTS,
  SEED_CARPOOLS,
  SEED_HOUSING,
  SEED_MEETUPS,
  SEED_NOTES,
  SEED_REVIEWS,
  SEED_SPOTS,
  SEED_TUTORS,
} from '../data/campusData';
import { auth, db, handleFirestoreError, MODERATOR_EMAIL, OperationType, storage } from '../lib/firebase';
import { isUcaStudentEmail, STUDENT_EMAIL_ERROR_MESSAGE } from '../lib/authValidation';
import { uploadPhotoSmart } from '../lib/imageUtils';
import {
  formatSubjectCoursesLabel,
  getNoteActiveSubjects,
  isOfficialCatalogSubjectId,
  noteMatchesSubject,
  OFFICIAL_SUBJECTS,
} from '../lib/officialSubjectsCatalog';
import {
  careerStartYearFromCurrentYear,
  CREDIT_REWARDS,
  DEFAULT_TICKET_PURCHASE_POINTS,
  getItemCreditReward,
  sanitizeTicketPurchasePoints,
  SEEDED_ITEM_IDS,
} from '../lib/ranks';
import { triggerTopicPushNotification } from '../lib/pushNotifications';
import {
  DEFAULT_AVATAR_CONFIG,
  isAvatarCharacterUnlocked,
  isGoldenCrownUnlocked,
  normalizeAvatarConfig,
  sanitizeAvatarConfigForCredits,
} from '../data/avatarCatalog';
import type {
  AcademicAlert,
  AcademicAlertType,
  AcademicCourseRecord,
  AcademicSubjectGrades,
  AnonymousSuggestion,
  AvatarConfig,
  AvatarGestureId,
  AvatarUsuario,
  BusinessCategory,
  CalendarEventType,
  CarpoolContact,
  CarpoolDestination,
  CarpoolOrigin,
  CarpoolPassenger,
  CarpoolRide,
  CenterId,
  CollaborationProposal,
  CustomExamDatesMap,
  FiestaComment,
  FiestaCreadorRol,
  FiestaEstado,
  FiestaUniversitaria,
  GestoDesbloqueado,
  Habits,
  HousingContact,
  HousingListing,
  LeaderboardEntry,
  LocalSpot,
  Meetup,
  MeetupAttendee,
  MeetupCategory,
  ModeratorNotification,
  ModeratorNotificationSection,
  ModeratorNotificationType,
  NightlifeEvent,
  TicketPurchaseRecord,
  ModerationReport,
  NoClassNotice,
  NoteType,
  PaidPublicationSection,
  PaymentTransaction,
  PersonalCalendarEvent,
  Poll,
  PollOption,
  PollVote,
  PublicationFeesConfig,
  ReportTargetCollection,
  SpotCategory,
  StudyNote,
  Subject,
  SubjectModerationLog,
  SubjectReview,
  TutorContact,
  TutorModality,
  UserCreditNotification,
  UserPrivateInfo,
  UserProfile,
  UserRole,
} from '../types/unilife';

const PENDING_CAREER_YEAR_KEY = 'unilife_pending_career_year';
const PENDING_FACULTY_KEY = 'unilife_pending_faculty';
const PENDING_DEGREE_KEY = 'unilife_pending_degree';
const PENDING_ROLE_KEY = 'unilife_pending_role';
const PENDING_BUSINESS_INFO_KEY = 'unilife_pending_business_info';

export interface PendingBusinessInfo {
  businessName: string;
  businessEmail: string;
  businessPhone: string;
  businessCategory: BusinessCategory;
}

export function setPendingCareerYear(careerYear: number): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(PENDING_CAREER_YEAR_KEY, String(Math.max(1, Math.round(careerYear))));
    }
  } catch {
    // Ignore storage errors in restricted iframes
  }
}

export function consumePendingCareerYear(): number | undefined {
  try {
    if (typeof sessionStorage === 'undefined') return undefined;
    const raw = sessionStorage.getItem(PENDING_CAREER_YEAR_KEY);
    if (!raw) return undefined;
    sessionStorage.removeItem(PENDING_CAREER_YEAR_KEY);
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 1 ? Math.round(parsed) : undefined;
  } catch {
    return undefined;
  }
}

export function setPendingFaculty(faculty: string): void {
  try {
    if (typeof sessionStorage !== 'undefined' && faculty.trim()) {
      sessionStorage.setItem(PENDING_FACULTY_KEY, faculty.trim().slice(0, 120));
    }
  } catch {
    // Ignore storage errors
  }
}

export function consumePendingFaculty(): string | undefined {
  try {
    if (typeof sessionStorage === 'undefined') return undefined;
    const raw = sessionStorage.getItem(PENDING_FACULTY_KEY);
    if (!raw) return undefined;
    sessionStorage.removeItem(PENDING_FACULTY_KEY);
    return raw.trim() || undefined;
  } catch {
    return undefined;
  }
}

export function setPendingDegree(degree: string): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      if (degree.trim()) {
        sessionStorage.setItem(PENDING_DEGREE_KEY, degree.trim().slice(0, 120));
      } else {
        sessionStorage.removeItem(PENDING_DEGREE_KEY);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export function consumePendingDegree(): string | undefined {
  try {
    if (typeof sessionStorage === 'undefined') return undefined;
    const raw = sessionStorage.getItem(PENDING_DEGREE_KEY);
    if (!raw) return undefined;
    sessionStorage.removeItem(PENDING_DEGREE_KEY);
    return raw.trim() || undefined;
  } catch {
    return undefined;
  }
}

export function setPendingRole(role: 'student' | 'business'): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(PENDING_ROLE_KEY, role);
    }
  } catch {
    // Ignore storage errors
  }
}

export function consumePendingRole(): 'student' | 'business' | undefined {
  try {
    if (typeof sessionStorage === 'undefined') return undefined;
    const raw = sessionStorage.getItem(PENDING_ROLE_KEY);
    if (!raw) return undefined;
    sessionStorage.removeItem(PENDING_ROLE_KEY);
    return raw === 'business' || raw === 'student' ? raw : undefined;
  } catch {
    return undefined;
  }
}

export function clearPendingStudentAuthState(): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.removeItem(PENDING_ROLE_KEY);
    sessionStorage.removeItem(PENDING_CAREER_YEAR_KEY);
    sessionStorage.removeItem(PENDING_FACULTY_KEY);
    sessionStorage.removeItem(PENDING_DEGREE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function peekPendingRole(): 'student' | 'business' | undefined {
  try {
    if (typeof sessionStorage === 'undefined') return undefined;
    const raw = sessionStorage.getItem(PENDING_ROLE_KEY);
    return raw === 'business' || raw === 'student' ? raw : undefined;
  } catch {
    return undefined;
  }
}

function peekPendingCareerYear(): number | undefined {
  try {
    if (typeof sessionStorage === 'undefined') return undefined;
    const raw = sessionStorage.getItem(PENDING_CAREER_YEAR_KEY);
    if (!raw) return undefined;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 1 ? Math.round(parsed) : undefined;
  } catch {
    return undefined;
  }
}

export function setPendingBusinessInfo(info: PendingBusinessInfo): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(PENDING_BUSINESS_INFO_KEY, JSON.stringify(info));
    }
  } catch {
    // Ignore storage errors
  }
}

export function consumePendingBusinessInfo(): PendingBusinessInfo | undefined {
  try {
    if (typeof sessionStorage === 'undefined') return undefined;
    const raw = sessionStorage.getItem(PENDING_BUSINESS_INFO_KEY);
    if (!raw) return undefined;
    sessionStorage.removeItem(PENDING_BUSINESS_INFO_KEY);
    const parsed = JSON.parse(raw) as Partial<PendingBusinessInfo>;
    if (
      parsed &&
      typeof parsed.businessName === 'string' &&
      typeof parsed.businessEmail === 'string' &&
      typeof parsed.businessPhone === 'string' &&
      (parsed.businessCategory === 'housing' || parsed.businessCategory === 'guia')
    ) {
      return {
        businessName: parsed.businessName.trim().slice(0, 120),
        businessEmail: parsed.businessEmail.trim().slice(0, 160),
        businessPhone: parsed.businessPhone.trim().slice(0, 24),
        businessCategory: parsed.businessCategory,
      };
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function clampAcademicYear(year: number): number {
  return Math.min(2100, Math.max(1980, Math.round(year)));
}

export function isBootstrappedModeratorEmail(email?: string | null, emailVerified?: boolean): boolean {
  return Boolean(emailVerified && email?.toLowerCase() === MODERATOR_EMAIL);
}

export function createDefaultProfile(
  uid: string,
  displayName?: string | null,
  role: UserRole = 'client',
  careerStartAcademicYear?: number,
  faculty?: string,
  degree?: string,
  businessInfo?: PendingBusinessInfo
): UserProfile {
  if (role === 'business') {
    const cleanBusinessName = (businessInfo?.businessName || displayName || 'Empresa Colaboradora')
      .trim()
      .slice(0, 120);
    return {
      uid,
      name: (cleanBusinessName.length >= 2 ? cleanBusinessName : 'Empresa Colaboradora').slice(0, 80),
      age: 30,
      faculty: 'Empresa / Colaborador',
      barrio: 'Algeciras',
      credits: 0,
      favorites: [],
      habits: {
        ritmo: 'Horario comercial',
        ambiente: 'Trato profesional',
        orden: 'Normal',
        otros: [],
      },
      role: 'business',
      onboardingCompleted: true,
      onboardingStep: 'completed',
      businessName: cleanBusinessName,
      businessEmail: (businessInfo?.businessEmail || '').trim().slice(0, 160),
      businessPhone: (businessInfo?.businessPhone || '').trim().slice(0, 24),
      businessCategory: businessInfo?.businessCategory || 'guia',
      isBanned: false,
    };
  }

  const base: UserProfile = {
    uid,
    name: (displayName || 'Estudiante UCA').slice(0, 80),
    age: 20,
    faculty: (faculty || 'ETSIA (Ingeniería)').slice(0, 120),
    barrio: 'Campus / Capitán Ontañón',
    credits: 0,
    favorites: [],
    habits: {
      ritmo: 'Estudio en biblioteca',
      ambiente: 'Nos gusta hacer planes juntos',
      orden: 'Normal',
      otros: ['No fumador'],
    },
    role,
    isBanned: false,
  };
  if (degree && degree.trim()) {
    base.degree = degree.trim().slice(0, 120);
  }
  if (typeof careerStartAcademicYear === 'number') {
    base.careerStartAcademicYear = clampAcademicYear(careerStartAcademicYear);
    base.onboardingCompleted = true;
    base.onboardingStep = 'completed';
  } else if (role === 'student') {
    base.onboardingCompleted = false;
    base.onboardingStep = 'university_setup';
  } else if (role === 'client') {
    base.onboardingCompleted = false;
    base.onboardingStep = 'role_selection';
  }
  return base;
}

export async function ensureUserProfile(uid: string, email: string, emailVerified: boolean, displayName?: string | null): Promise<{
  profile: UserProfile;
  privateInfo: UserPrivateInfo;
  isModerator: boolean;
}> {
  const initialPendingRole = peekPendingRole();
  const initialPendingCareerYear = peekPendingCareerYear();
  const isBootstrapMod = isBootstrappedModeratorEmail(email, emailVerified);
  let isAdminDoc = false;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    isAdminDoc = adminSnap.exists();
  } catch {
    isAdminDoc = false;
  }

  const userRef = doc(db, 'users', uid);
  let profile: UserProfile;

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      profile = snap.data() as UserProfile;
      if (profile.role === 'client' && !profile.onboardingCompleted && !isBootstrapMod) {
        const pendingRole = consumePendingRole() || initialPendingRole;
        const pendingBusinessInfo = consumePendingBusinessInfo();
        if (pendingRole === 'business' && pendingBusinessInfo) {
          await completeBusinessOnboarding(uid, email, pendingBusinessInfo);
          const refreshed = await getDoc(userRef);
          if (refreshed.exists()) {
            profile = refreshed.data() as UserProfile;
          }
        }
      }
    } else {
      const pendingRole = consumePendingRole() || initialPendingRole;
      const pendingBusinessInfo = consumePendingBusinessInfo();
      const pendingCareerYear = consumePendingCareerYear() ?? initialPendingCareerYear;
      const pendingFaculty = consumePendingFaculty();
      const pendingDegree = consumePendingDegree();

      const wantsStudentRole =
        !isBootstrapMod &&
        pendingRole !== 'business' &&
        (pendingRole === 'student' || typeof pendingCareerYear === 'number');

      if (wantsStudentRole && !isUcaStudentEmail(email)) {
        await signOut(auth).catch(() => undefined);
        throw new Error('AUTH_STUDENT_DOMAIN_REQUIRED');
      }

      if (auth.currentUser && auth.currentUser.uid !== uid) {
        throw new Error('AUTH_STUDENT_DOMAIN_REQUIRED');
      }

      const initialRole: UserRole = isBootstrapMod
        ? 'moderator'
        : pendingRole === 'business'
        ? 'business'
        : pendingRole === 'student' || typeof pendingCareerYear === 'number'
        ? 'student'
        : 'client';

      const startAcademicYear =
        typeof pendingCareerYear === 'number'
          ? careerStartYearFromCurrentYear(pendingCareerYear)
          : undefined;

      const defaultProf = createDefaultProfile(
        uid,
        displayName,
        initialRole,
        startAcademicYear,
        pendingFaculty,
        pendingDegree,
        initialRole === 'business'
          ? {
              businessName:
                pendingBusinessInfo?.businessName || displayName || 'Empresa Colaboradora',
              businessEmail: pendingBusinessInfo?.businessEmail || email,
              businessPhone: pendingBusinessInfo?.businessPhone || '',
              businessCategory: pendingBusinessInfo?.businessCategory || 'guia',
            }
          : undefined
      );
      const batch = writeBatch(db);
      batch.set(userRef, {
        ...defaultProf,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'private', 'info'), {
        uid,
        email: (pendingBusinessInfo?.businessEmail || email).slice(0, 160),
        whatsapp: (pendingBusinessInfo?.businessPhone || '').slice(0, 24),
        instagram: '',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      profile = defaultProf;
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'AUTH_STUDENT_DOMAIN_REQUIRED') {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }

  let privateInfo: UserPrivateInfo = { uid, email, whatsapp: '', instagram: '' };
  try {
    const privSnap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    if (privSnap.exists()) {
      privateInfo = privSnap.data() as UserPrivateInfo;
    }
  } catch {
    // Fallback silently if private doc doesn't exist yet
  }

  const effectiveModerator = isBootstrapMod || isAdminDoc || profile.role === 'moderator';
  if (
    profile.role !== 'business' &&
    (profile.role !== 'client' || profile.onboardingCompleted === true || effectiveModerator)
  ) {
    void syncLeaderboardEntryFromProfile(profile);
  }
  return { profile, privateInfo, isModerator: effectiveModerator };
}

export async function syncLeaderboardEntryFromProfile(profile: Partial<UserProfile> & { uid: string }): Promise<void> {
  if (!profile.uid || profile.role === 'business') return;
  try {
    const safeName = (profile.name || 'Estudiante UCA').trim().slice(0, 80);
    const safeFaculty = (profile.faculty || 'ETSIA (Ingeniería)').trim().slice(0, 120);
    const safeCredits = Math.min(100000, Math.max(0, Math.round(Number(profile.credits) || 0)));
    const validCareerYear =
      typeof profile.careerStartAcademicYear === 'number' &&
      profile.careerStartAcademicYear >= 1980 &&
      profile.careerStartAcademicYear <= 2100
        ? clampAcademicYear(profile.careerStartAcademicYear)
        : undefined;

    const safeAvatar = profile.avatarConfig
      ? sanitizeAvatarConfigForCredits(profile.avatarConfig, safeCredits)
      : null;

    const lbRef = doc(db, 'leaderboard', profile.uid);
    const existingSnap = await getDoc(lbRef);

    if (existingSnap.exists()) {
      const isSelf = auth.currentUser?.uid === profile.uid;
      if (isSelf) {
        const patch: Record<string, unknown> = {
          name: safeName.length >= 2 ? safeName : 'Estudiante UCA',
          faculty: safeFaculty.length >= 2 ? safeFaculty : 'ETSIA (Ingeniería)',
          credits: safeCredits,
          updatedAt: serverTimestamp(),
        };
        if (typeof validCareerYear === 'number') {
          patch.careerStartAcademicYear = validCareerYear;
        }
        if (safeAvatar?.characterId) {
          patch.avatarCharacterId = safeAvatar.characterId;
          patch.coronaDorada = Boolean(safeAvatar.coronaDorada && isGoldenCrownUnlocked(safeCredits));
        }
        await updateDoc(lbRef, patch);
      } else {
        await updateDoc(lbRef, {
          credits: safeCredits,
          status: profile.isBanned ? 'archived' : 'active',
          updatedAt: serverTimestamp(),
        });
      }
      return;
    }

    if (profile.isBanned) return;
    const entry: Record<string, unknown> = {
      uid: profile.uid,
      name: safeName.length >= 2 ? safeName : 'Estudiante UCA',
      faculty: safeFaculty.length >= 2 ? safeFaculty : 'ETSIA (Ingeniería)',
      credits: safeCredits,
      status: 'active',
      updatedAt: serverTimestamp(),
    };
    if (typeof validCareerYear === 'number') {
      entry.careerStartAcademicYear = validCareerYear;
    }
    if (safeAvatar?.characterId) {
      entry.avatarCharacterId = safeAvatar.characterId;
      entry.coronaDorada = Boolean(safeAvatar.coronaDorada && isGoldenCrownUnlocked(safeCredits));
    }
    await setDoc(lbRef, entry);
  } catch {
    // Best-effort sync; never break primary user flows
  }
}

export async function syncUserCreditsAndLeaderboard(
  profile: Partial<UserProfile> & { uid: string },
  credits: number
): Promise<void> {
  if (!profile.uid) return;
  const safeCredits = Math.min(100000, Math.max(0, Math.round(Number(credits) || 0)));
  try {
    await updateDoc(doc(db, 'users', profile.uid), {
      credits: safeCredits,
      updatedAt: serverTimestamp(),
    });
    await syncLeaderboardEntryFromProfile({
      ...profile,
      credits: safeCredits,
    });
  } catch {
    // Best-effort reconciliation; ignore if caller lacks permission
  }
}

export async function saveOnboardingRoleChoice(
  uid: string,
  choice: 'student' | 'business'
): Promise<void> {
  try {
    const userRef = doc(db, 'users', uid);
    const currentSnap = await getDoc(userRef);
    const current = currentSnap.exists() ? (currentSnap.data() as UserProfile) : null;
    if (current?.onboardingCompleted || current?.careerStartAcademicYear || current?.role === 'moderator') {
      return;
    }
    if (
      choice === 'student' &&
      current?.role !== 'student' &&
      !isUcaStudentEmail(auth.currentUser?.email)
    ) {
      throw new Error(STUDENT_EMAIL_ERROR_MESSAGE);
    }
    const patch: Record<string, unknown> = {
      role: choice,
      onboardingCompleted: false,
      onboardingStep: choice === 'student' ? 'university_setup' : 'business_setup',
      updatedAt: serverTimestamp(),
    };
    if (choice === 'business') {
      patch.faculty = 'Empresa / Colaborador';
      patch.barrio = 'Algeciras';
    }
    await updateDoc(userRef, patch);
  } catch (error) {
    if (error instanceof Error && error.message === STUDENT_EMAIL_ERROR_MESSAGE) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function completeProfileOnboarding(
  uid: string,
  payload: {
    name: string;
    faculty: string;
    degree?: string;
    careerStartAcademicYear: number;
    habits?: Habits;
    avatarConfig?: AvatarConfig;
  }
): Promise<void> {
  try {
    const userRef = doc(db, 'users', uid);
    const currentSnap = await getDoc(userRef);
    const currentData = currentSnap.exists() ? (currentSnap.data() as UserProfile) : null;
    const currentRole = currentData?.role || 'client';
    if (
      currentRole !== 'student' &&
      currentRole !== 'moderator' &&
      !isUcaStudentEmail(auth.currentUser?.email)
    ) {
      throw new Error(STUDENT_EMAIL_ERROR_MESSAGE);
    }
    const patch: Record<string, unknown> = {
      name: payload.name.trim().slice(0, 80),
      faculty: payload.faculty.trim().slice(0, 120),
      careerStartAcademicYear: clampAcademicYear(payload.careerStartAcademicYear),
      onboardingCompleted: true,
      onboardingStep: 'completed',
      updatedAt: serverTimestamp(),
    };
    if (currentRole !== 'moderator') {
      patch.role = 'student';
    }
    if (typeof payload.degree === 'string') {
      patch.degree = payload.degree.trim().slice(0, 120);
    }
    if (payload.habits) {
      patch.habits = {
        ritmo: String(payload.habits.ritmo || 'Estudio en biblioteca').slice(0, 60),
        ambiente: String(payload.habits.ambiente || 'Nos gusta hacer planes juntos').slice(0, 60),
        orden: String(payload.habits.orden || 'Normal').slice(0, 60),
        otros: Array.isArray(payload.habits.otros)
          ? payload.habits.otros.slice(0, 6).map((x) => String(x).slice(0, 40))
          : [],
      };
    }
    if (payload.avatarConfig) {
      const currentCredits = Math.max(0, Math.round(Number(currentData?.credits) || 0));
      const safeAvatar = sanitizeAvatarConfigForCredits(payload.avatarConfig, currentCredits);
      patch.avatarConfig = safeAvatar;
    }
    await updateDoc(userRef, patch);
    if (payload.avatarConfig) {
      const currentCredits = Math.max(0, Math.round(Number(currentData?.credits) || 0));
      const safeAvatar = sanitizeAvatarConfigForCredits(payload.avatarConfig, currentCredits);
      await setDoc(doc(db, 'avatars', uid), {
        usuarioId: uid,
        avatarConfig: safeAvatar,
        puntosUnilife: currentCredits,
        updatedAt: serverTimestamp(),
      });
    }
    const fresh = await getDoc(userRef);
    if (fresh.exists()) {
      await syncLeaderboardEntryFromProfile(fresh.data() as UserProfile);
    }
  } catch (error) {
    if (error instanceof Error && error.message === STUDENT_EMAIL_ERROR_MESSAGE) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function completeBusinessOnboarding(
  uid: string,
  authEmail: string,
  payload: {
    businessName: string;
    businessEmail: string;
    businessPhone: string;
    businessCategory: BusinessCategory;
  }
): Promise<void> {
  const cleanName = payload.businessName.trim().slice(0, 120);
  const cleanEmail = (payload.businessEmail || authEmail).trim().slice(0, 160);
  const cleanPhone = payload.businessPhone.trim().slice(0, 24);
  try {
    const userRef = doc(db, 'users', uid);
    const currentSnap = await getDoc(userRef);
    const currentRole = currentSnap.exists() ? (currentSnap.data() as UserProfile).role : 'client';

    const batch = writeBatch(db);
    const patch: Record<string, unknown> = {
      name: cleanName.slice(0, 80),
      faculty: 'Empresa / Colaborador',
      barrio: 'Algeciras',
      onboardingCompleted: true,
      onboardingStep: 'completed',
      businessName: cleanName,
      businessEmail: cleanEmail,
      businessPhone: cleanPhone,
      businessCategory: payload.businessCategory,
      updatedAt: serverTimestamp(),
    };
    if (currentRole !== 'moderator') {
      patch.role = 'business';
    }
    batch.update(userRef, patch);
    batch.set(
      doc(db, 'users', uid, 'private', 'info'),
      {
        uid,
        email: cleanEmail || authEmail.slice(0, 160),
        whatsapp: cleanPhone,
        instagram: '',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveBusinessProfile(
  uid: string,
  authEmail: string,
  payload: {
    businessName: string;
    businessEmail: string;
    businessPhone: string;
    businessCategory: BusinessCategory;
  }
): Promise<void> {
  const cleanName = payload.businessName.trim().slice(0, 120);
  const cleanEmail = (payload.businessEmail || authEmail).trim().slice(0, 160);
  const cleanPhone = payload.businessPhone.trim().slice(0, 24);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      name: cleanName.slice(0, 80),
      businessName: cleanName,
      businessEmail: cleanEmail,
      businessPhone: cleanPhone,
      businessCategory: payload.businessCategory,
      onboardingCompleted: true,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'users', uid, 'private', 'info'),
      {
        uid,
        email: cleanEmail || authEmail.slice(0, 160),
        whatsapp: cleanPhone,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveUserProfile(
  uid: string,
  email: string,
  data: {
    name: string;
    age: number;
    faculty: string;
    degree?: string;
    barrio: string;
    photo?: string;
    miiConfig?: string;
    careerStartAcademicYear?: number;
    habits: Habits;
    whatsapp: string;
    instagram: string;
  }
): Promise<void> {
  const uploadedPhoto = data.photo ? await uploadPhotoSmart('avatars', uid, data.photo) : '';
  const batch = writeBatch(db);
  const profilePatch: Record<string, unknown> = {
    name: data.name.trim().slice(0, 80),
    age: Math.min(99, Math.max(16, Number(data.age) || 20)),
    faculty: data.faculty.trim().slice(0, 120),
    degree: (data.degree || '').trim().slice(0, 120),
    barrio: data.barrio.trim().slice(0, 80),
    photo: uploadedPhoto,
    miiConfig: (data.miiConfig || '').slice(0, 600),
    habits: {
      ritmo: data.habits.ritmo,
      ambiente: data.habits.ambiente,
      orden: data.habits.orden,
      otros: (data.habits.otros || []).slice(0, 6),
    },
    updatedAt: serverTimestamp(),
  };
  if (typeof data.careerStartAcademicYear === 'number') {
    profilePatch.careerStartAcademicYear = clampAcademicYear(data.careerStartAcademicYear);
  }
  batch.update(doc(db, 'users', uid), profilePatch);
  batch.set(
    doc(db, 'users', uid, 'private', 'info'),
    {
      uid,
      email: email.slice(0, 160),
      whatsapp: data.whatsapp.trim().slice(0, 24),
      instagram: data.instagram.trim().replace(/^@/, '').slice(0, 60),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  try {
    await batch.commit();
    const fresh = await getDoc(doc(db, 'users', uid));
    if (fresh.exists()) {
      await syncLeaderboardEntryFromProfile(fresh.data() as UserProfile);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function awardUserCredits(uid: string, delta: number): Promise<void> {
  if (!uid || !delta) return;
  try {
    await updateDoc(doc(db, 'users', uid), {
      credits: increment(delta),
      updatedAt: serverTimestamp(),
    });
    const fresh = await getDoc(doc(db, 'users', uid));
    if (fresh.exists()) {
      await syncLeaderboardEntryFromProfile(fresh.data() as UserProfile);
    }
  } catch {
    // Best-effort credit award; never fail primary publish flow
  }
}

export async function toggleUserFavorite(
  uid: string,
  itemKey: string,
  currentFavorites: string[]
): Promise<string[]> {
  const exists = currentFavorites.includes(itemKey);
  const next = exists
    ? currentFavorites.filter((x) => x !== itemKey)
    : [itemKey, ...currentFavorites].slice(0, 50);
  try {
    await updateDoc(doc(db, 'users', uid), {
      favorites: next,
      updatedAt: serverTimestamp(),
    });
    return next;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

function enrolledSubjectsStorageKey(uid: string): string {
  return `unilife_enrolled_subjects_${uid}`;
}

function customExamDatesStorageKey(uid: string): string {
  return `unilife_custom_exam_dates_${uid}`;
}

export function loadLocalEnrolledSubjects(uid: string): string[] {
  try {
    if (typeof localStorage === 'undefined' || !uid) return [];
    const raw = localStorage.getItem(enrolledSubjectsStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).slice(0, 50);
  } catch {
    return [];
  }
}

export function saveLocalEnrolledSubjects(uid: string, ids: string[]): void {
  try {
    if (typeof localStorage === 'undefined' || !uid) return;
    localStorage.setItem(enrolledSubjectsStorageKey(uid), JSON.stringify(ids.slice(0, 50)));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadLocalCustomExamDates(uid: string): CustomExamDatesMap {
  try {
    if (typeof localStorage === 'undefined' || !uid) return {};
    const raw = localStorage.getItem(customExamDatesStorageKey(uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as CustomExamDatesMap;
  } catch {
    return {};
  }
}

export function saveLocalCustomExamDates(uid: string, dates: CustomExamDatesMap): void {
  try {
    if (typeof localStorage === 'undefined' || !uid) return;
    localStorage.setItem(customExamDatesStorageKey(uid), JSON.stringify(dates));
  } catch {
    // Ignore storage quota issues
  }
}

function sanitizeCustomExamDates(input?: CustomExamDatesMap): CustomExamDatesMap {
  const out: CustomExamDatesMap = {};
  if (!input || typeof input !== 'object') return out;
  const entries = Object.entries(input).slice(0, 40);
  for (const [subjId, rawConvMap] of entries) {
    if (!subjId || !rawConvMap || typeof rawConvMap !== 'object') continue;
    const convMap = rawConvMap as Record<string, { date?: unknown; time?: unknown; aula?: unknown } | undefined>;
    const cleanConv: Partial<Record<'dic' | 'feb' | 'jun' | 'sep', { date: string; time?: string; aula?: string }>> = {};
    for (const key of ['dic', 'feb', 'jun', 'sep'] as const) {
      const item = convMap[key];
      if (item && typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)) {
        const cleanItem: { date: string; time?: string; aula?: string } = {
          date: item.date,
        };
        if (typeof item.time === 'string' && item.time.trim()) {
          cleanItem.time = item.time.trim().slice(0, 10);
        }
        if (typeof item.aula === 'string' && item.aula.trim()) {
          cleanItem.aula = item.aula.trim().slice(0, 40);
        }
        cleanConv[key] = cleanItem;
      }
    }
    if (Object.keys(cleanConv).length > 0) {
      out[subjId.slice(0, 64)] = cleanConv;
    }
  }
  return out;
}

export async function saveUserEnrolledSubjects(
  uid: string,
  enrolledSubjectIds: string[],
  customExamDates?: CustomExamDatesMap
): Promise<{ enrolledSubjectIds: string[]; customExamDates?: CustomExamDatesMap }> {
  const cleanIds = Array.from(
    new Set(
      (enrolledSubjectIds || [])
        .map((id) => String(id).trim().slice(0, 64))
        .filter((id) => id.length > 0)
    )
  ).slice(0, 50);
  saveLocalEnrolledSubjects(uid, cleanIds);

  const patch: Record<string, unknown> = {
    enrolledSubjectIds: cleanIds,
    updatedAt: serverTimestamp(),
  };

  let cleanDates: CustomExamDatesMap | undefined;
  if (customExamDates !== undefined) {
    cleanDates = sanitizeCustomExamDates(customExamDates);
    saveLocalCustomExamDates(uid, cleanDates);
    patch.customExamDates = cleanDates;
  }

  try {
    await updateDoc(doc(db, 'users', uid), patch);
  } catch {
    // Kept in localStorage fallback if offline or restricted
  }

  return { enrolledSubjectIds: cleanIds, customExamDates: cleanDates };
}

export async function unsubscribeGraduatedAccount(
  currentUser: User
): Promise<{ authDeleted: boolean }> {
  const uid = currentUser.uid;
  try {
    await deleteDoc(doc(db, 'users', uid, 'private', 'info'));
  } catch {
    // Private subdoc may not exist; continue removing main user doc
  }

  try {
    await deleteDoc(doc(db, 'leaderboard', uid));
  } catch {
    // Ignore if no leaderboard entry exists
  }

  try {
    const notifSnap = await getDocs(query(collection(db, 'users', uid, 'notifications'), where('userId', '==', uid)));
    await Promise.all(notifSnap.docs.map((d) => deleteDoc(d.ref)));
  } catch {
    // Ignore notification cleanup errors
  }

  try {
    const acadSnap = await getDocs(query(collection(db, 'users', uid, 'academicRecords'), where('userId', '==', uid)));
    await Promise.all(acadSnap.docs.map((d) => deleteDoc(d.ref)));
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`unilife_academic_records_${uid}`);
    }
  } catch {
    // Ignore academic records cleanup errors
  }

  try {
    const calSnap = await getDocs(query(collection(db, 'users', uid, 'calendarEvents'), where('userId', '==', uid)));
    await Promise.all(calSnap.docs.map((d) => deleteDoc(d.ref)));
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`unilife_calendar_events_${uid}`);
      localStorage.removeItem(`unilife_enrolled_subjects_${uid}`);
      localStorage.removeItem(`unilife_custom_exam_dates_${uid}`);
    }
  } catch {
    // Ignore calendar events cleanup errors
  }

  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }

  try {
    await deleteUser(currentUser);
    return { authDeleted: true };
  } catch {
    await signOut(auth);
    return { authDeleted: false };
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'users', uid),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      const data = snapshot.data() as UserProfile;
      if (Array.isArray(data.enrolledSubjectIds)) {
        saveLocalEnrolledSubjects(uid, data.enrolledSubjectIds);
      } else {
        const localIds = loadLocalEnrolledSubjects(uid);
        if (localIds.length > 0) {
          data.enrolledSubjectIds = localIds;
        }
      }
      if (data.customExamDates && typeof data.customExamDates === 'object') {
        saveLocalCustomExamDates(uid, data.customExamDates);
      } else {
        const localDates = loadLocalCustomExamDates(uid);
        if (Object.keys(localDates).length > 0) {
          data.customExamDates = localDates;
        }
      }
      onData(data);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${uid}`);
    }
  );
}

export function subscribeUserNotifications(
  uid: string,
  onUnseenNotifications: (
    list: UserCreditNotification[],
    totalDeducted: number,
    penaltyCount: number
  ) => void
): Unsubscribe {
  const q = query(collection(db, 'users', uid, 'notifications'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const unseen: UserCreditNotification[] = [];
      let totalDeducted = 0;
      let penaltyCount = 0;
      snapshot.forEach((d) => {
        const data = d.data() as UserCreditNotification;
        if (data.type === 'credit_penalty') {
          penaltyCount += 1;
          totalDeducted += Math.max(0, Math.round(Number(data.creditsDeducted) || 0));
        }
        if (!data.seen) {
          unseen.push({ ...data, id: data.id || d.id });
        }
      });
      onUnseenNotifications(unseen, totalDeducted, penaltyCount);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${uid}/notifications`);
    }
  );
}

export async function markUserNotificationSeen(uid: string, notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
      seen: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/notifications/${notificationId}`);
  }
}

export function subscribeUserPenaltyHistory(
  targetUid: string,
  onData: (penalties: UserCreditNotification[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'users', targetUid, 'notifications'),
    (snapshot) => {
      const items: UserCreditNotification[] = [];
      snapshot.forEach((d) => {
        const data = d.data() as UserCreditNotification;
        if (data.type === 'credit_penalty') {
          items.push({ ...data, id: data.id || d.id });
        }
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${targetUid}/notifications`);
    }
  );
}

function getModNotificationMillis(n: ModeratorNotification): number {
  const ts = n.createdAt as { toMillis?: () => number; seconds?: number } | undefined;
  if (ts && typeof ts.toMillis === 'function') return ts.toMillis();
  if (ts && typeof ts.seconds === 'number') return ts.seconds * 1000;
  const match = /(\d{13})/.exec(n.id);
  return match ? Number(match[1]) : 0;
}

function buildModeratorNotificationData(params: {
  id: string;
  type: ModeratorNotificationType;
  section: ModeratorNotificationSection;
  targetId: string;
  targetTitle: string;
  actorUid: string;
  businessName?: string;
  amountEur?: number;
  targetStatus: ModeratorNotification['targetStatus'];
  message: string;
}): Record<string, unknown> {
  const fallbackTitle =
    params.section === 'pisos'
      ? 'Piso en alquiler'
      : params.section === 'guia'
      ? 'Local en Guía Estudiantil'
      : 'Fiesta universitaria';
  const docData: Record<string, unknown> = {
    id: params.id,
    type: params.type,
    section: params.section,
    targetId: params.targetId,
    targetTitle: (params.targetTitle || '').trim().slice(0, 160) || fallbackTitle,
    actorUid: params.actorUid,
    targetStatus: params.targetStatus,
    message: params.message.trim().slice(0, 300),
    read: false,
    createdAt: serverTimestamp(),
  };
  const cleanBiz = (params.businessName || '').trim().slice(0, 120);
  if (cleanBiz) {
    docData.businessName = cleanBiz;
  }
  if (typeof params.amountEur === 'number' && Number.isFinite(params.amountEur)) {
    docData.amountEur = Math.round(Math.max(0, Math.min(9999, params.amountEur)) * 100) / 100;
  }
  return docData;
}

export function subscribeModeratorNotifications(
  onData: (items: ModeratorNotification[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'moderatorNotifications'),
    (snapshot) => {
      const items: ModeratorNotification[] = [];
      snapshot.forEach((d) => {
        const data = d.data() as ModeratorNotification;
        items.push({ ...data, id: data.id || d.id });
      });
      items.sort((a, b) => getModNotificationMillis(b) - getModNotificationMillis(a));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'moderatorNotifications');
    }
  );
}

export async function markModeratorNotificationRead(
  notificationId: string,
  read = true
): Promise<void> {
  try {
    await updateDoc(doc(db, 'moderatorNotifications', notificationId), {
      read,
      readAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `moderatorNotifications/${notificationId}`);
  }
}

export async function markAllModeratorNotificationsRead(notificationIds: string[]): Promise<void> {
  if (notificationIds.length === 0) return;
  const batch = writeBatch(db);
  for (const id of notificationIds.slice(0, 200)) {
    batch.update(doc(db, 'moderatorNotifications', id), {
      read: true,
      readAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'moderatorNotifications');
  }
}

export async function deleteModeratorNotification(notificationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'moderatorNotifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `moderatorNotifications/${notificationId}`);
  }
}

export function subscribePublicCollection<T>(
  colName: string,
  isModerator: boolean,
  onData: (items: T[]) => void,
  options?: {
    onReady?: () => void;
    onError?: (error: unknown) => void;
  }
): Unsubscribe {
  const colRef = collection(db, colName);
  const q = isModerator
    ? colRef
    : colName === 'housing' || colName === 'spots'
    ? query(colRef, where('status', 'in', ['active', 'approved']))
    : query(colRef, where('status', '==', 'active'));
  let readyFired = false;
  return onSnapshot(
    q,
    (snapshot) => {
      const items: T[] = [];
      snapshot.forEach((d) => items.push({ id: d.id, ...d.data() } as T));
      onData(items);
      if (!readyFired) {
        readyFired = true;
        options?.onReady?.();
      }
    },
    (error) => {
      if (!readyFired) {
        readyFired = true;
        options?.onReady?.();
      }
      options?.onError?.(error);
      try {
        handleFirestoreError(error, OperationType.LIST, colName);
      } catch {
        // Already reported via onError callback
      }
    }
  );
}

export function subscribeUserOwnCollection<T>(
  colName: 'housing' | 'spots',
  uid: string,
  onData: (items: T[]) => void
): Unsubscribe {
  const q = query(collection(db, colName), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: T[] = [];
      snapshot.forEach((d) => items.push({ id: d.id, ...d.data() } as T));
      onData(items);
    },
    () => {
      onData([]);
    }
  );
}

export function subscribeReports(onData: (reports: ModerationReport[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'reports'),
    (snapshot) => {
      const list: ModerationReport[] = [];
      snapshot.forEach((d) => list.push({ id: d.id, ...d.data() } as ModerationReport));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'reports');
    }
  );
}

export function subscribeAllUsers(onData: (users: UserProfile[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'users'),
    (snapshot) => {
      const list: UserProfile[] = [];
      snapshot.forEach((d) => list.push(d.data() as UserProfile));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    }
  );
}

export function subscribeLeaderboard(
  isModerator: boolean,
  onData: (entries: LeaderboardEntry[]) => void
): Unsubscribe {
  const colRef = collection(db, 'leaderboard');
  const q = isModerator ? colRef : query(colRef, where('status', '==', 'active'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: LeaderboardEntry[] = [];
      snapshot.forEach((d) => list.push(d.data() as LeaderboardEntry));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'leaderboard');
    }
  );
}

export async function getHousingContact(housingId: string): Promise<HousingContact | null> {
  try {
    const snap = await getDoc(doc(db, 'housing', housingId, 'contact', 'details'));
    return snap.exists() ? (snap.data() as HousingContact) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `housing/${housingId}/contact/details`);
  }
}

export async function createHousingListing(payload: {
  existingDraftId?: string;
  type: 'seeking' | 'offering';
  userId: string;
  title?: string;
  name: string;
  age: number;
  faculty: string;
  authorFaculty?: string;
  authorRole?: UserRole;
  businessName?: string;
  businessEmail?: string;
  businessPhone?: string;
  schedule?: string;
  conditions?: string;
  budget: number;
  barrio: string;
  zoneTags?: string[];
  locationName?: string;
  lat?: number;
  lng?: number;
  photo?: string;
  bio: string;
  habits: Habits;
  whatsapp: string;
  instagram: string;
}): Promise<string> {
  const isUpdate = Boolean(payload.existingDraftId);
  const id = payload.existingDraftId || `h-${Date.now()}`;
  const isBusiness = payload.authorRole === 'business';
  const batch = writeBatch(db);
  const commonFields: Record<string, unknown> = {
    type: payload.type,
    name: payload.name.trim().slice(0, 80),
    age: Math.min(99, Math.max(16, Number(payload.age) || 20)),
    faculty: payload.faculty.trim().slice(0, 120),
    budget: Math.min(2000, Math.max(50, Number(payload.budget) || 250)),
    barrio: payload.barrio.slice(0, 80),
    bio: payload.bio.trim().slice(0, 800),
    habits: {
      ritmo: payload.habits.ritmo,
      ambiente: payload.habits.ambiente,
      orden: payload.habits.orden,
      otros: (payload.habits.otros || []).slice(0, 6),
    },
    updatedAt: serverTimestamp(),
  };
  if (payload.authorFaculty?.trim()) {
    commonFields.authorFaculty = payload.authorFaculty.trim().slice(0, 120);
  }
  if (payload.businessName?.trim()) {
    commonFields.businessName = payload.businessName.trim().slice(0, 120);
  }
  if (payload.businessEmail?.trim()) {
    commonFields.businessEmail = payload.businessEmail.trim().slice(0, 160);
  }
  if (payload.businessPhone?.trim()) {
    commonFields.businessPhone = payload.businessPhone.trim().slice(0, 24);
  }
  if (payload.schedule?.trim()) {
    commonFields.schedule = payload.schedule.trim().slice(0, 200);
  }
  if (payload.conditions?.trim()) {
    commonFields.conditions = payload.conditions.trim().slice(0, 400);
  }
  if (payload.zoneTags && payload.zoneTags.length > 0) {
    commonFields.zoneTags = payload.zoneTags.slice(0, 6);
  }
  if (payload.title?.trim()) commonFields.title = payload.title.trim().slice(0, 120);
  if (payload.locationName?.trim()) {
    commonFields.locationName = payload.locationName.trim().slice(0, 160);
  }
  const hasValidCoords =
    typeof payload.lat === 'number' &&
    typeof payload.lng === 'number' &&
    Number.isFinite(payload.lat) &&
    Number.isFinite(payload.lng) &&
    payload.lat >= -90 &&
    payload.lat <= 90 &&
    payload.lng >= -180 &&
    payload.lng <= 180;
  if (hasValidCoords) {
    commonFields.lat = payload.lat;
    commonFields.lng = payload.lng;
  }
  if (payload.photo?.trim()) {
    const resolvedPhoto = await uploadPhotoSmart('housing', payload.userId, payload.photo);
    if (resolvedPhoto) commonFields.photo = resolvedPhoto.slice(0, 160000);
  }

  if (isUpdate) {
    batch.update(doc(db, 'housing', id), commonFields);
    batch.update(doc(db, 'housing', id, 'contact', 'details'), {
      whatsapp: payload.whatsapp.trim().slice(0, 24),
      instagram: payload.instagram.trim().replace(/^@/, '').slice(0, 60),
      updatedAt: serverTimestamp(),
    });
  } else {
    const listingDoc: Record<string, unknown> = {
      ...commonFields,
      id,
      userId: payload.userId,
      authorRole: payload.authorRole || 'student',
      status: isBusiness ? 'pendiente_pago' : 'active',
      createdAt: serverTimestamp(),
    };
    batch.set(doc(db, 'housing', id), listingDoc);
    batch.set(doc(db, 'housing', id, 'contact', 'details'), {
      userId: payload.userId,
      whatsapp: payload.whatsapp.trim().slice(0, 24),
      instagram: payload.instagram.trim().replace(/^@/, '').slice(0, 60),
      updatedAt: serverTimestamp(),
    });
    if (isBusiness) {
      const notifId = `mn-req-pisos-${id}`.slice(0, 120);
      const displayTitle = (payload.title?.trim() || payload.barrio.trim() || 'Piso en alquiler').slice(0, 120);
      const bizLabel = (payload.businessName?.trim() || payload.name.trim() || 'Un empresario').slice(0, 80);
      batch.set(
        doc(db, 'moderatorNotifications', notifId),
        buildModeratorNotificationData({
          id: notifId,
          type: 'publication_request',
          section: 'pisos',
          targetId: id,
          targetTitle: displayTitle,
          actorUid: payload.userId,
          businessName: bizLabel,
          targetStatus: 'pendiente_pago',
          message: `${bizLabel} ha creado una solicitud de pago en Pisos: «${displayTitle}» (pendiente de pago).`,
        })
      );
    }
  }

  try {
    await batch.commit();
    if (!isBusiness && !isUpdate) {
      await awardUserCredits(payload.userId, CREDIT_REWARDS.housing);
    }
    return id;
  } catch (error) {
    handleFirestoreError(
      error,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      `housing/${id}`
    );
  }
}

export async function updateHousingLocation(
  housingId: string,
  loc: { locationName?: string; lat: number; lng: number } | null
): Promise<void> {
  try {
    if (!loc) {
      await updateDoc(doc(db, 'housing', housingId), {
        locationName: deleteField(),
        lat: deleteField(),
        lng: deleteField(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const validCoords =
      Number.isFinite(loc.lat) &&
      Number.isFinite(loc.lng) &&
      loc.lat >= -90 &&
      loc.lat <= 90 &&
      loc.lng >= -180 &&
      loc.lng <= 180;

    if (!validCoords) {
      throw new Error('Coordenadas de ubicación inválidas');
    }

    await updateDoc(doc(db, 'housing', housingId), {
      locationName: (loc.locationName || '').trim().slice(0, 160),
      lat: loc.lat,
      lng: loc.lng,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `housing/${housingId}`);
  }
}

export async function createSubject(payload: {
  centerId: CenterId;
  degrees: string[];
  name: string;
  userId: string;
  createdByName?: string;
  courseYears?: number[];
}): Promise<void> {
  const id = `subj-${Date.now()}`;
  const docData: Record<string, unknown> = {
    id,
    centerId: payload.centerId,
    degrees: payload.degrees.slice(0, 10),
    name: payload.name.trim().slice(0, 120),
    userId: payload.userId,
    status: 'active',
    createdAt: serverTimestamp(),
  };
  const cleanCreator = (payload.createdByName || '').trim().slice(0, 80);
  if (cleanCreator.length >= 2) {
    docData.createdByName = cleanCreator;
  }
  if (Array.isArray(payload.courseYears) && payload.courseYears.length > 0) {
    docData.courseYears = payload.courseYears
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 5)
      .slice(0, 5);
  }
  try {
    await setDoc(doc(db, 'subjects', id), docData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `subjects/${id}`);
  }
}

function getTimestampMillis(ts: unknown): number {
  if (!ts || typeof ts !== 'object') return 0;
  const obj = ts as { toMillis?: () => number; seconds?: number };
  if (typeof obj.toMillis === 'function') return obj.toMillis();
  if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  return 0;
}

export function subscribeHiddenSubjectIds(onData: (ids: string[]) => void): Unsubscribe {
  return onSnapshot(
    doc(db, 'appSettings', 'hiddenSubjects'),
    (snap) => {
      if (!snap.exists()) {
        onData([]);
        return;
      }
      const data = snap.data() as { hiddenIds?: unknown };
      const list = Array.isArray(data.hiddenIds)
        ? data.hiddenIds.filter((x): x is string => typeof x === 'string' && x.length > 0)
        : [];
      onData(list);
    },
    () => {
      onData([]);
    }
  );
}

export function subscribeSubjectModerationLogs(
  onData: (logs: SubjectModerationLog[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'subjectModerationLogs'),
    (snapshot) => {
      const items: SubjectModerationLog[] = [];
      snapshot.forEach((d) => {
        const data = d.data() as SubjectModerationLog;
        items.push({ ...data, id: data.id || d.id });
      });
      items.sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
      onData(items);
    },
    (error) => {
      onError?.(error);
    }
  );
}

async function readCurrentHiddenSubjectIds(): Promise<string[]> {
  try {
    const snap = await getDoc(doc(db, 'appSettings', 'hiddenSubjects'));
    if (!snap.exists()) return [];
    const raw = (snap.data() as { hiddenIds?: unknown }).hiddenIds;
    return Array.isArray(raw)
      ? raw.filter((x): x is string => typeof x === 'string' && x.length > 0)
      : [];
  } catch {
    return [];
  }
}

export async function withdrawSubjectByModerator(params: {
  subject: Subject;
  allSubjects: Subject[];
  allNotes: StudyNote[];
  moderatorUid: string;
  moderatorName: string;
  moderatorEmail?: string;
  reason?: string;
}): Promise<{ hiddenNotesCount: number; sharedKeptVisibleCount: number }> {
  const { subject, allSubjects, allNotes, moderatorUid, moderatorName, moderatorEmail, reason } =
    params;
  const cleanModName = (moderatorName || 'Moderador').trim().slice(0, 80) || 'Moderador';
  const cleanReason = (reason || '').trim().slice(0, 300);
  const cleanEmail = (moderatorEmail || '').trim().slice(0, 160);
  const subjectRef = doc(db, 'subjects', subject.id);

  const [subjectSnap, currentHiddenIds] = await Promise.all([
    getDoc(subjectRef),
    isOfficialCatalogSubjectId(subject.id) ? readCurrentHiddenSubjectIds() : Promise.resolve([]),
  ]);

  const matchingNotes = allNotes.filter((n) => !n.isSeedPreview && noteMatchesSubject(n, subject));
  const noteOps: Array<{ ref: ReturnType<typeof doc>; patch: Record<string, unknown> }> = [];
  let hiddenNotesCount = 0;
  let sharedKeptVisibleCount = 0;

  for (const note of matchingNotes) {
    const otherActive = getNoteActiveSubjects(note, allSubjects, subject.id);
    const prevHiddenBy = Array.isArray(note.hiddenBySubjectIds) ? note.hiddenBySubjectIds : [];
    const nextHiddenBy = Array.from(new Set([...prevHiddenBy, subject.id])).slice(0, 10);

    if (otherActive.length > 0) {
      sharedKeptVisibleCount += 1;
      if (!prevHiddenBy.includes(subject.id)) {
        noteOps.push({
          ref: doc(db, 'notes', note.id),
          patch: { hiddenBySubjectIds: nextHiddenBy },
        });
      }
      continue;
    }

    const patch: Record<string, unknown> = {
      status: 'archived',
      hiddenBySubjectIds: nextHiddenBy,
    };
    if (!note.statusBeforeSubjectWithdrawal) {
      patch.statusBeforeSubjectWithdrawal = note.status;
    }
    noteOps.push({
      ref: doc(db, 'notes', note.id),
      patch,
    });
    hiddenNotesCount += 1;
  }

  const logId = `sml-w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`.slice(0, 120);
  const courseLabel = formatSubjectCoursesLabel(subject);
  const logDoc: Record<string, unknown> = {
    id: logId,
    subjectId: subject.id,
    subjectName: subject.name.trim().slice(0, 120),
    centerId: subject.centerId,
    degrees: (subject.degrees || []).slice(0, 10),
    action: 'withdraw',
    moderatorUid,
    moderatorName: cleanModName.length >= 2 ? cleanModName : 'Moderador',
    affectedNotesCount: hiddenNotesCount,
    createdAt: serverTimestamp(),
  };
  if (courseLabel) logDoc.courseLabel = courseLabel.slice(0, 40);
  if (cleanEmail) logDoc.moderatorEmail = cleanEmail;
  if (cleanReason) logDoc.reason = cleanReason;

  try {
    const batch = writeBatch(db);
    if (subjectSnap.exists()) {
      const updatePatch: Record<string, unknown> = {
        status: 'archived',
        withdrawnAt: serverTimestamp(),
        withdrawnByUid: moderatorUid,
        withdrawnByName: cleanModName.length >= 2 ? cleanModName : 'Moderador',
        withdrawalReason: cleanReason ? cleanReason : deleteField(),
        updatedAt: serverTimestamp(),
      };
      batch.update(subjectRef, updatePatch);
    } else {
      const newDoc: Record<string, unknown> = {
        id: subject.id,
        centerId: subject.centerId,
        degrees: (subject.degrees || ['Campus Bahía de Algeciras']).slice(0, 10),
        name: subject.name.trim().slice(0, 120),
        userId:
          subject.userId && subject.userId !== 'seed-admin' ? subject.userId : moderatorUid,
        createdByName: isOfficialCatalogSubjectId(subject.id)
          ? 'Catálogo oficial UCA'
          : cleanModName,
        status: 'archived',
        withdrawnAt: serverTimestamp(),
        withdrawnByUid: moderatorUid,
        withdrawnByName: cleanModName.length >= 2 ? cleanModName : 'Moderador',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (Array.isArray(subject.courseYears) && subject.courseYears.length > 0) {
        newDoc.courseYears = subject.courseYears.slice(0, 5);
      }
      if (cleanReason) newDoc.withdrawalReason = cleanReason;
      batch.set(subjectRef, newDoc);
    }

    if (isOfficialCatalogSubjectId(subject.id)) {
      const nextHiddenIds = Array.from(new Set([...currentHiddenIds, subject.id])).slice(0, 500);
      batch.set(doc(db, 'appSettings', 'hiddenSubjects'), {
        id: 'hiddenSubjects',
        hiddenIds: nextHiddenIds,
        updatedBy: moderatorUid,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'subjectModerationLogs', logId), logDoc);

    const firstChunk = noteOps.slice(0, 380);
    for (const op of firstChunk) {
      batch.update(op.ref, op.patch);
    }
    await batch.commit();

    for (let i = 380; i < noteOps.length; i += 400) {
      const extraBatch = writeBatch(db);
      for (const op of noteOps.slice(i, i + 400)) {
        extraBatch.update(op.ref, op.patch);
      }
      await extraBatch.commit();
    }

    return { hiddenNotesCount, sharedKeptVisibleCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `subjects/${subject.id}`);
  }
}

export async function restoreSubjectByModerator(params: {
  subject: Subject;
  allNotes: StudyNote[];
  moderatorUid: string;
  moderatorName: string;
  moderatorEmail?: string;
}): Promise<{ restoredNotesCount: number }> {
  const { subject, allNotes, moderatorUid, moderatorName, moderatorEmail } = params;
  const cleanModName = (moderatorName || 'Moderador').trim().slice(0, 80) || 'Moderador';
  const cleanEmail = (moderatorEmail || '').trim().slice(0, 160);
  const subjectRef = doc(db, 'subjects', subject.id);

  const [subjectSnap, currentHiddenIds] = await Promise.all([
    getDoc(subjectRef),
    isOfficialCatalogSubjectId(subject.id) ? readCurrentHiddenSubjectIds() : Promise.resolve([]),
  ]);

  const noteOps: Array<{ ref: ReturnType<typeof doc>; patch: Record<string, unknown> }> = [];
  let restoredNotesCount = 0;

  for (const note of allNotes) {
    if (note.isSeedPreview) continue;
    const prevHiddenBy = Array.isArray(note.hiddenBySubjectIds) ? note.hiddenBySubjectIds : [];
    const explicitlyHiddenByThis = prevHiddenBy.includes(subject.id);
    const matchesArchivedByThis =
      note.status === 'archived' &&
      Boolean(note.statusBeforeSubjectWithdrawal) &&
      noteMatchesSubject(note, subject);

    if (!explicitlyHiddenByThis && !matchesArchivedByThis) continue;

    const nextHiddenBy = prevHiddenBy.filter((id) => id !== subject.id);
    const patch: Record<string, unknown> = {
      hiddenBySubjectIds: nextHiddenBy.length > 0 ? nextHiddenBy : deleteField(),
    };
    if (note.status === 'archived' && note.statusBeforeSubjectWithdrawal) {
      patch.status = note.statusBeforeSubjectWithdrawal;
      patch.statusBeforeSubjectWithdrawal = deleteField();
      restoredNotesCount += 1;
    }
    noteOps.push({ ref: doc(db, 'notes', note.id), patch });
  }

  const logId = `sml-r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`.slice(0, 120);
  const courseLabel = formatSubjectCoursesLabel(subject);
  const logDoc: Record<string, unknown> = {
    id: logId,
    subjectId: subject.id,
    subjectName: subject.name.trim().slice(0, 120),
    centerId: subject.centerId,
    degrees: (subject.degrees || []).slice(0, 10),
    action: 'restore',
    moderatorUid,
    moderatorName: cleanModName.length >= 2 ? cleanModName : 'Moderador',
    affectedNotesCount: restoredNotesCount,
    createdAt: serverTimestamp(),
  };
  if (courseLabel) logDoc.courseLabel = courseLabel.slice(0, 40);
  if (cleanEmail) logDoc.moderatorEmail = cleanEmail;

  try {
    const batch = writeBatch(db);
    if (subjectSnap.exists()) {
      batch.update(subjectRef, {
        status: 'active',
        restoredAt: serverTimestamp(),
        restoredByUid: moderatorUid,
        restoredByName: cleanModName.length >= 2 ? cleanModName : 'Moderador',
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(subjectRef, {
        id: subject.id,
        centerId: subject.centerId,
        degrees: (subject.degrees || ['Campus Bahía de Algeciras']).slice(0, 10),
        name: subject.name.trim().slice(0, 120),
        userId: moderatorUid,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (isOfficialCatalogSubjectId(subject.id)) {
      const nextHiddenIds = currentHiddenIds.filter((id) => id !== subject.id);
      batch.set(doc(db, 'appSettings', 'hiddenSubjects'), {
        id: 'hiddenSubjects',
        hiddenIds: nextHiddenIds,
        updatedBy: moderatorUid,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'subjectModerationLogs', logId), logDoc);

    const firstChunk = noteOps.slice(0, 380);
    for (const op of firstChunk) {
      batch.update(op.ref, op.patch);
    }
    await batch.commit();

    for (let i = 380; i < noteOps.length; i += 400) {
      const extraBatch = writeBatch(db);
      for (const op of noteOps.slice(i, i + 400)) {
        extraBatch.update(op.ref, op.patch);
      }
      await extraBatch.commit();
    }

    return { restoredNotesCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `subjects/${subject.id}`);
  }
}

export async function permanentlyDeleteSubjectByModerator(params: {
  subject: Subject;
  allSubjects: Subject[];
  allNotes: StudyNote[];
  moderatorUid: string;
  moderatorName: string;
  moderatorEmail?: string;
}): Promise<{ archivedNotesCount: number }> {
  const { subject, allSubjects, allNotes, moderatorUid, moderatorName, moderatorEmail } = params;
  const cleanModName = (moderatorName || 'Moderador').trim().slice(0, 80) || 'Moderador';
  const cleanEmail = (moderatorEmail || '').trim().slice(0, 160);
  const subjectRef = doc(db, 'subjects', subject.id);

  const [subjectSnap, currentHiddenIds] = await Promise.all([
    getDoc(subjectRef),
    isOfficialCatalogSubjectId(subject.id) ? readCurrentHiddenSubjectIds() : Promise.resolve([]),
  ]);

  const matchingNotes = allNotes.filter((n) => !n.isSeedPreview && noteMatchesSubject(n, subject));
  const noteOps: Array<{ ref: ReturnType<typeof doc>; patch: Record<string, unknown> }> = [];
  let archivedNotesCount = 0;

  for (const note of matchingNotes) {
    const otherActive = getNoteActiveSubjects(note, allSubjects, subject.id);
    if (otherActive.length > 0) continue;
    archivedNotesCount += 1;
    if (note.status !== 'archived') {
      const prevHiddenBy = Array.isArray(note.hiddenBySubjectIds) ? note.hiddenBySubjectIds : [];
      noteOps.push({
        ref: doc(db, 'notes', note.id),
        patch: {
          status: 'archived',
          hiddenBySubjectIds: Array.from(new Set([...prevHiddenBy, subject.id])).slice(0, 10),
          ...(note.statusBeforeSubjectWithdrawal
            ? {}
            : { statusBeforeSubjectWithdrawal: note.status }),
        },
      });
    }
  }

  const logId = `sml-d-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`.slice(0, 120);
  const courseLabel = formatSubjectCoursesLabel(subject);
  const logDoc: Record<string, unknown> = {
    id: logId,
    subjectId: subject.id,
    subjectName: subject.name.trim().slice(0, 120),
    centerId: subject.centerId,
    degrees: (subject.degrees || []).slice(0, 10),
    action: 'delete',
    moderatorUid,
    moderatorName: cleanModName.length >= 2 ? cleanModName : 'Moderador',
    affectedNotesCount: archivedNotesCount,
    createdAt: serverTimestamp(),
  };
  if (courseLabel) logDoc.courseLabel = courseLabel.slice(0, 40);
  if (cleanEmail) logDoc.moderatorEmail = cleanEmail;

  try {
    const batch = writeBatch(db);
    if (subjectSnap.exists()) {
      batch.delete(subjectRef);
    }

    if (isOfficialCatalogSubjectId(subject.id)) {
      const nextHiddenIds = Array.from(new Set([...currentHiddenIds, subject.id])).slice(0, 500);
      batch.set(doc(db, 'appSettings', 'hiddenSubjects'), {
        id: 'hiddenSubjects',
        hiddenIds: nextHiddenIds,
        updatedBy: moderatorUid,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'subjectModerationLogs', logId), logDoc);

    const firstChunk = noteOps.slice(0, 380);
    for (const op of firstChunk) {
      batch.update(op.ref, op.patch);
    }
    await batch.commit();

    for (let i = 380; i < noteOps.length; i += 400) {
      const extraBatch = writeBatch(db);
      for (const op of noteOps.slice(i, i + 400)) {
        extraBatch.update(op.ref, op.patch);
      }
      await extraBatch.commit();
    }

    return { archivedNotesCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `subjects/${subject.id}`);
  }
}

export async function ensureSubjectDocExists(
  subject: Pick<Subject, 'id' | 'centerId' | 'degrees' | 'name'>,
  userId: string
): Promise<void> {
  if (!subject.id || !userId) return;
  try {
    const existingSnap = await getDocs(
      query(
        collection(db, 'subjects'),
        where('id', '==', subject.id),
        where('status', '==', 'active')
      )
    );
    if (!existingSnap.empty) return;
    await setDoc(doc(db, 'subjects', subject.id), {
      id: subject.id,
      centerId: subject.centerId,
      degrees: (subject.degrees || []).slice(0, 10),
      name: subject.name.trim().slice(0, 120),
      userId,
      status: 'active',
      createdAt: serverTimestamp(),
    });
  } catch {
    // If subject already exists or concurrent write occurred, downstream create validates existence
  }
}

export async function createReview(payload: {
  subjectId: string;
  degrees?: string[];
  subjectMeta?: Pick<Subject, 'id' | 'centerId' | 'degrees' | 'name'>;
  userId: string;
  author: string;
  authorFaculty?: string;
  professor: string;
  difficulty: number;
  attendanceImportance: number;
  notesRequired: number;
  passRate: number;
  tags: string[];
  comment: string;
}): Promise<void> {
  const catalogMatch =
    payload.subjectMeta || OFFICIAL_SUBJECTS.find((s) => s.id === payload.subjectId);
  if (catalogMatch) {
    await ensureSubjectDocExists(catalogMatch, payload.userId);
  }
  const id = `rev-${Date.now()}`;
  const docData: Record<string, unknown> = {
    id,
    subjectId: payload.subjectId,
    userId: payload.userId,
    author: payload.author.trim().slice(0, 80),
    professor: payload.professor.trim().slice(0, 100),
    difficulty: Math.min(5, Math.max(1, Number(payload.difficulty))),
    attendanceImportance: Math.min(5, Math.max(1, Number(payload.attendanceImportance || 3))),
    notesRequired: Math.min(5, Math.max(1, Number(payload.notesRequired || 3))),
    passRate: Math.min(100, Math.max(0, Number(payload.passRate))),
    tags: (payload.tags || []).slice(0, 6),
    comment: payload.comment.trim().slice(0, 1000),
    date: new Date().toLocaleDateString('es-ES'),
    status: 'active',
    createdAt: serverTimestamp(),
  };
  if (payload.degrees && payload.degrees.length > 0) {
    docData.degrees = payload.degrees.slice(0, 10);
  }
  if (payload.authorFaculty?.trim()) {
    docData.authorFaculty = payload.authorFaculty.trim().slice(0, 120);
  }
  try {
    await setDoc(doc(db, 'reviews', id), docData);
    await awardUserCredits(payload.userId, CREDIT_REWARDS.review);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reviews/${id}`);
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo leer el archivo seleccionado'));
      }
    };
    reader.onerror = () => reject(new Error('Error al leer el archivo seleccionado'));
    reader.readAsDataURL(file);
  });
}

async function tryUploadToStorage(subjectId: string, file: File): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageRef = ref(storage, `notes/${subjectId}/${Date.now()}_${safeName}`);

  return new Promise<string>((resolve, reject) => {
    const uploadTask = uploadBytesResumable(storageRef, file);
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        uploadTask.cancel();
      } catch {
        // Ignore cancel errors
      }
      reject(new Error('storage-timeout'));
    }, 5000);

    uploadTask.on(
      'state_changed',
      undefined,
      (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      },
      async () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          const url = await getDownloadURL(uploadTask.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export const MAX_CHUNKED_NOTE_BYTES = 8 * 1024 * 1024; // 8 MB

export async function createNoteWithFile(payload: {
  subjectId: string;
  degrees?: string[];
  subjectMeta?: Pick<Subject, 'id' | 'centerId' | 'degrees' | 'name'>;
  title: string;
  type: NoteType;
  author: string;
  authorFaculty?: string;
  userId: string;
  file: File;
  onProgress?: (pct: number) => void;
}): Promise<void> {
  const { subjectId, degrees, subjectMeta, title, type, author, authorFaculty, userId, file, onProgress } = payload;
  const catalogMatch = subjectMeta || OFFICIAL_SUBJECTS.find((s) => s.id === subjectId);
  if (catalogMatch) {
    await ensureSubjectDocExists(catalogMatch, userId);
  }
  const noteId = `note-${Date.now()}`;
  const safeName = (file.name || 'documento.pdf').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 160);
  const mimeType = (file.type || (safeName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream')).slice(0, 120);
  const facultyExtra = {
    ...(authorFaculty?.trim() ? { authorFaculty: authorFaculty.trim().slice(0, 120) } : {}),
    ...(degrees && degrees.length > 0 ? { degrees: degrees.slice(0, 10) } : {}),
  };

  onProgress?.(10);

  // 1. Try Firebase Storage first (supports arbitrary sizes if enabled)
  try {
    const storageUrl = await tryUploadToStorage(subjectId, file);
    onProgress?.(90);
    await setDoc(doc(db, 'notes', noteId), {
      id: noteId,
      subjectId,
      title: title.trim().slice(0, 160),
      type,
      author: author.trim().slice(0, 80),
      ...facultyExtra,
      userId,
      url: storageUrl.slice(0, 900000),
      likesCount: 0,
      date: new Date().toLocaleDateString('es-ES'),
      status: 'active',
      createdAt: serverTimestamp(),
    });
    await awardUserCredits(userId, CREDIT_REWARDS.note);
    onProgress?.(100);
    return;
  } catch {
    // Fall back to Firestore direct / chunked storage
  }

  if (file.size > MAX_CHUNKED_NOTE_BYTES) {
    throw new Error(
      'El documento supera 8 MB. Reduce el tamaño a 8 MB o menos, o pega un enlace de Google Drive.'
    );
  }

  onProgress?.(25);
  const dataUrl = await readFileAsDataUrl(file);

  // 2. Small files fit directly in a single Firestore note document
  if (dataUrl.length <= 880000) {
    try {
      await setDoc(doc(db, 'notes', noteId), {
        id: noteId,
        subjectId,
        title: title.trim().slice(0, 160),
        type,
        author: author.trim().slice(0, 80),
        ...facultyExtra,
        userId,
        url: dataUrl,
        likesCount: 0,
        date: new Date().toLocaleDateString('es-ES'),
        status: 'active',
        createdAt: serverTimestamp(),
      });
      await awardUserCredits(userId, CREDIT_REWARDS.note);
      onProgress?.(100);
      return;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `notes/${noteId}`);
    }
  }

  // 3. Larger files (up to 8 MB) are stored across ordered Firestore chunks
  const commaIdx = dataUrl.indexOf(',');
  const base64Payload = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const CHUNK_CHARS = 580000;
  const chunks: string[] = [];
  for (let i = 0; i < base64Payload.length; i += CHUNK_CHARS) {
    chunks.push(base64Payload.slice(i, i + CHUNK_CHARS));
  }

  if (chunks.length > 24) {
    throw new Error(
      'El documento es demasiado grande tras codificarlo. Usa un archivo de hasta 8 MB o pega un enlace de Drive.'
    );
  }

  const chunkedUrl = `firestore-chunked://${noteId}?name=${encodeURIComponent(safeName)}&mime=${encodeURIComponent(mimeType)}`;

  try {
    await setDoc(doc(db, 'notes', noteId), {
      id: noteId,
      subjectId,
      title: title.trim().slice(0, 160),
      type,
      author: author.trim().slice(0, 80),
      ...facultyExtra,
      userId,
      url: chunkedUrl.slice(0, 900000),
      likesCount: 0,
      date: new Date().toLocaleDateString('es-ES'),
      status: 'active',
      createdAt: serverTimestamp(),
    });

    for (let i = 0; i < chunks.length; i += 3) {
      const sliceGroup = chunks.slice(i, i + 3);
      await Promise.all(
        sliceGroup.map((chunkData, offset) => {
          const idx = i + offset;
          return setDoc(doc(db, 'notes', noteId, 'chunks', `chunk-${idx}`), {
            noteId,
            index: idx,
            totalChunks: chunks.length,
            mimeType,
            fileName: safeName,
            data: chunkData,
            userId,
            createdAt: serverTimestamp(),
          });
        })
      );
      const pct = Math.min(98, 30 + Math.round(((i + sliceGroup.length) / chunks.length) * 68));
      onProgress?.(pct);
    }
    await awardUserCredits(userId, CREDIT_REWARDS.note);
    onProgress?.(100);
  } catch (error) {
    try {
      await deleteDoc(doc(db, 'notes', noteId));
    } catch {
      // Ignore cleanup errors
    }
    handleFirestoreError(error, OperationType.CREATE, `notes/${noteId}`);
  }
}

export async function fetchChunkedNoteBlob(noteUrl: string): Promise<{
  blobUrl: string;
  mimeType: string;
  fileName: string;
}> {
  const withoutScheme = noteUrl.replace('firestore-chunked://', '');
  const [noteId, queryStr = ''] = withoutScheme.split('?');
  const params = new URLSearchParams(queryStr);
  let mimeType = params.get('mime') || 'application/pdf';
  let fileName = params.get('name') || 'apuntes.pdf';

  try {
    const snap = await getDocs(collection(db, 'notes', noteId, 'chunks'));
    const items: Array<{ index: number; data: string; mimeType?: string; fileName?: string }> = [];
    snap.forEach((d) => {
      const val = d.data() as { index: number; data: string; mimeType?: string; fileName?: string };
      items.push(val);
    });
    items.sort((a, b) => a.index - b.index);
    if (items.length === 0) {
      throw new Error('No se encontraron los fragmentos del documento');
    }
    if (items[0].mimeType) mimeType = items[0].mimeType;
    if (items[0].fileName) fileName = items[0].fileName;

    const byteArrays: BlobPart[] = items.map((chunk) => {
      const binary = atob(chunk.data);
      const arr = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        arr[i] = binary.charCodeAt(i);
      }
      return arr;
    });

    const blob = new Blob(byteArrays, { type: mimeType });
    const blobUrl = URL.createObjectURL(blob);
    return { blobUrl, mimeType, fileName };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `notes/${noteId}/chunks`);
  }
}

export async function createNote(payload: {
  subjectId: string;
  degrees?: string[];
  subjectMeta?: Pick<Subject, 'id' | 'centerId' | 'degrees' | 'name'>;
  title: string;
  type: NoteType;
  author: string;
  authorFaculty?: string;
  userId: string;
  url: string;
}): Promise<void> {
  const catalogMatch =
    payload.subjectMeta || OFFICIAL_SUBJECTS.find((s) => s.id === payload.subjectId);
  if (catalogMatch) {
    await ensureSubjectDocExists(catalogMatch, payload.userId);
  }
  const id = `note-${Date.now()}`;
  const noteDoc: Record<string, unknown> = {
    id,
    subjectId: payload.subjectId,
    title: payload.title.trim().slice(0, 160),
    type: payload.type,
    author: payload.author.trim().slice(0, 80),
    userId: payload.userId,
    url: payload.url.trim().slice(0, 900000),
    likesCount: 0,
    date: new Date().toLocaleDateString('es-ES'),
    status: 'active',
    createdAt: serverTimestamp(),
  };
  if (payload.degrees && payload.degrees.length > 0) {
    noteDoc.degrees = payload.degrees.slice(0, 10);
  }
  if (payload.authorFaculty?.trim()) {
    noteDoc.authorFaculty = payload.authorFaculty.trim().slice(0, 120);
  }
  try {
    await setDoc(doc(db, 'notes', id), noteDoc);
    await awardUserCredits(payload.userId, CREDIT_REWARDS.note);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notes/${id}`);
  }
}

export async function checkUserLikedNote(noteId: string, uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'notes', noteId, 'likes', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function toggleNoteLike(noteId: string, uid: string, currentlyLiked: boolean): Promise<boolean> {
  const batch = writeBatch(db);
  const likeRef = doc(db, 'notes', noteId, 'likes', uid);
  const noteRef = doc(db, 'notes', noteId);
  if (currentlyLiked) {
    batch.delete(likeRef);
    batch.update(noteRef, { likesCount: increment(-1) });
  } else {
    batch.set(likeRef, { userId: uid, createdAt: serverTimestamp() });
    batch.update(noteRef, { likesCount: increment(1) });
  }
  try {
    await batch.commit();
    return !currentlyLiked;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notes/${noteId}`);
  }
}

export async function createMeetup(payload: {
  title: string;
  category: MeetupCategory;
  datetime: string;
  location: string;
  maxSpots: number;
  description: string;
  userId: string;
  creatorName: string;
  authorFaculty?: string;
  hermandadId?: string;
  hermandadName?: string;
  hermandadLogo?: string;
  hermandadColor?: string;
}): Promise<void> {
  const id = `meet-${Date.now()}`;
  const batch = writeBatch(db);
  const parsedMax = Number(payload.maxSpots);
  const safeMaxSpots =
    Number.isFinite(parsedMax) && parsedMax >= 2
      ? Math.min(100, Math.round(parsedMax))
      : 6;
  const meetupDoc: Record<string, unknown> = {
    id,
    title: payload.title.trim().slice(0, 120),
    category: payload.category,
    datetime: payload.datetime.trim().slice(0, 80),
    location: payload.location.trim().slice(0, 120),
    maxSpots: safeMaxSpots,
    attendeesCount: 1,
    description: payload.description.trim().slice(0, 600),
    userId: payload.userId,
    creatorName: payload.creatorName.trim().slice(0, 80),
    status: 'active',
    createdAt: serverTimestamp(),
  };
  if (payload.authorFaculty?.trim()) {
    meetupDoc.authorFaculty = payload.authorFaculty.trim().slice(0, 120);
  }
  if (payload.hermandadId?.trim()) {
    meetupDoc.hermandadId = payload.hermandadId.trim().slice(0, 128);
  }
  if (payload.hermandadName?.trim()) {
    meetupDoc.hermandadName = payload.hermandadName.trim().slice(0, 80);
  }
  if (payload.hermandadLogo?.trim()) {
    meetupDoc.hermandadLogo = payload.hermandadLogo.trim().slice(0, 160000);
  }
  if (payload.hermandadColor?.trim() && /^#[0-9a-fA-F]{6}$/.test(payload.hermandadColor.trim())) {
    meetupDoc.hermandadColor = payload.hermandadColor.trim().toUpperCase();
  }
  batch.set(doc(db, 'meetups', id), meetupDoc);
  batch.set(doc(db, 'meetups', id, 'attendees', payload.userId), {
    userId: payload.userId,
    name: payload.creatorName.trim().slice(0, 80),
    joinedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    await awardUserCredits(payload.userId, CREDIT_REWARDS.meetup);
    triggerTopicPushNotification('quedadas', id);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `meetups/${id}`);
  }
}

export async function getMeetupAttendees(meetupId: string): Promise<MeetupAttendee[]> {
  try {
    const snap = await getDocs(collection(db, 'meetups', meetupId, 'attendees'));
    const list: MeetupAttendee[] = [];
    snap.forEach((d) => list.push(d.data() as MeetupAttendee));
    return list;
  } catch {
    return [];
  }
}

export function subscribeMeetupAttendees(
  meetupId: string,
  onData: (attendees: MeetupAttendee[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'meetups', meetupId, 'attendees'),
    (snapshot) => {
      const list: MeetupAttendee[] = [];
      snapshot.forEach((d) => list.push(d.data() as MeetupAttendee));
      onData(list);
    },
    () => {
      // Ignore transient listener errors when meetup changes status or is removed
    }
  );
}

export async function toggleMeetupJoin(
  meetupId: string,
  uid: string,
  name: string
): Promise<{ joined: boolean; attendeesCount: number }> {
  const attendeeRef = doc(db, 'meetups', meetupId, 'attendees', uid);
  const meetupRef = doc(db, 'meetups', meetupId);
  const safeName = (name || 'Estudiante UCA').trim().slice(0, 80);
  const finalName = safeName.length >= 2 ? safeName : 'Estudiante UCA';

  try {
    return await runTransaction(db, async (tx) => {
      const meetupSnap = await tx.get(meetupRef);
      if (!meetupSnap.exists()) {
        throw new Error('MEETUP_NOT_FOUND');
      }
      const attendeeSnap = await tx.get(attendeeRef);
      const meetupData = meetupSnap.data() as Meetup;
      const currentCount = Number.isFinite(Number(meetupData.attendeesCount))
        ? Math.max(0, Math.round(Number(meetupData.attendeesCount)))
        : 0;
      const rawMax = Number(meetupData.maxSpots);
      const maxSpots =
        Number.isFinite(rawMax) && rawMax >= 2
          ? Math.min(100, Math.round(rawMax))
          : Math.max(4, currentCount + 1);

      if (attendeeSnap.exists()) {
        tx.delete(attendeeRef);
        if (currentCount > 0) {
          const nextCount = currentCount - 1;
          tx.update(meetupRef, { attendeesCount: nextCount });
          return { joined: false, attendeesCount: nextCount };
        }
        return { joined: false, attendeesCount: 0 };
      }

      if (currentCount >= maxSpots) {
        throw new Error('MEETUP_FULL');
      }
      const nextCount = currentCount + 1;
      tx.set(attendeeRef, {
        userId: uid,
        name: finalName,
        joinedAt: serverTimestamp(),
      });
      tx.update(meetupRef, { attendeesCount: nextCount });
      return { joined: true, attendeesCount: nextCount };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'MEETUP_FULL' || error.message === 'MEETUP_NOT_FOUND')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `meetups/${meetupId}`);
  }
}

export async function createSpot(payload: {
  existingDraftId?: string;
  name: string;
  category: SpotCategory;
  barrio: string;
  locationName?: string;
  lat?: number;
  lng?: number;
  photo?: string;
  price: '€' | '€€' | '€€€';
  badge: string;
  description: string;
  userId: string;
  author: string;
  authorFaculty?: string;
  authorRole?: UserRole;
  businessName?: string;
  businessEmail?: string;
  businessPhone?: string;
  schedule?: string;
  conditions?: string;
}): Promise<string> {
  const isUpdate = Boolean(payload.existingDraftId);
  const id = payload.existingDraftId || `spot-${Date.now()}`;
  const isBusiness = payload.authorRole === 'business';
  const commonFields: Record<string, unknown> = {
    name: payload.name.trim().slice(0, 100),
    category: payload.category,
    barrio: payload.barrio.slice(0, 80),
    price: payload.price,
    badge: payload.badge.trim().slice(0, 60),
    description: payload.description.trim().slice(0, 600),
    updatedAt: serverTimestamp(),
  };
  if (payload.businessName?.trim()) {
    commonFields.businessName = payload.businessName.trim().slice(0, 120);
  }
  if (payload.businessEmail?.trim()) {
    commonFields.businessEmail = payload.businessEmail.trim().slice(0, 160);
  }
  if (payload.businessPhone?.trim()) {
    commonFields.businessPhone = payload.businessPhone.trim().slice(0, 24);
  }
  if (payload.schedule?.trim()) {
    commonFields.schedule = payload.schedule.trim().slice(0, 200);
  }
  if (payload.conditions?.trim()) {
    commonFields.conditions = payload.conditions.trim().slice(0, 400);
  }
  if (payload.locationName?.trim()) {
    commonFields.locationName = payload.locationName.trim().slice(0, 160);
  }
  const hasValidCoords =
    typeof payload.lat === 'number' &&
    typeof payload.lng === 'number' &&
    Number.isFinite(payload.lat) &&
    Number.isFinite(payload.lng) &&
    payload.lat >= -90 &&
    payload.lat <= 90 &&
    payload.lng >= -180 &&
    payload.lng <= 180;
  if (hasValidCoords) {
    commonFields.lat = payload.lat;
    commonFields.lng = payload.lng;
  }
  if (payload.photo?.trim()) {
    const resolvedPhoto = await uploadPhotoSmart('spots', payload.userId, payload.photo);
    if (resolvedPhoto) commonFields.photo = resolvedPhoto.slice(0, 160000);
  }
  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'spots', id), commonFields);
    } else {
      const spotData: Record<string, unknown> = {
        ...commonFields,
        id,
        userId: payload.userId,
        author: payload.author.trim().slice(0, 80),
        authorRole: payload.authorRole || 'student',
        status: isBusiness ? 'pendiente_pago' : 'active',
        createdAt: serverTimestamp(),
      };
      if (payload.authorFaculty?.trim()) {
        spotData.authorFaculty = payload.authorFaculty.trim().slice(0, 120);
      }
      if (isBusiness) {
        const batch = writeBatch(db);
        const notifId = `mn-req-guia-${id}`.slice(0, 120);
        const displayTitle = (payload.name.trim() || 'Local en Guía').slice(0, 120);
        const bizLabel = (payload.businessName?.trim() || payload.author.trim() || 'Un empresario').slice(0, 80);
        batch.set(doc(db, 'spots', id), spotData);
        batch.set(
          doc(db, 'moderatorNotifications', notifId),
          buildModeratorNotificationData({
            id: notifId,
            type: 'publication_request',
            section: 'guia',
            targetId: id,
            targetTitle: displayTitle,
            actorUid: payload.userId,
            businessName: bizLabel,
            targetStatus: 'pendiente_pago',
            message: `${bizLabel} ha creado una solicitud de pago en Guía: «${displayTitle}» (pendiente de pago).`,
          })
        );
        await batch.commit();
      } else {
        await setDoc(doc(db, 'spots', id), spotData);
        await awardUserCredits(payload.userId, CREDIT_REWARDS.spot);
      }
    }
    return id;
  } catch (error) {
    handleFirestoreError(
      error,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      `spots/${id}`
    );
  }
}

export async function updateSpotLocation(
  spotId: string,
  loc: { locationName?: string; lat: number; lng: number } | null
): Promise<void> {
  try {
    if (!loc) {
      await updateDoc(doc(db, 'spots', spotId), {
        locationName: deleteField(),
        lat: deleteField(),
        lng: deleteField(),
      });
      return;
    }

    const validCoords =
      Number.isFinite(loc.lat) &&
      Number.isFinite(loc.lng) &&
      loc.lat >= -90 &&
      loc.lat <= 90 &&
      loc.lng >= -180 &&
      loc.lng <= 180;

    if (!validCoords) {
      throw new Error('Coordenadas de ubicación inválidas');
    }

    await updateDoc(doc(db, 'spots', spotId), {
      locationName: (loc.locationName || '').trim().slice(0, 160),
      lat: loc.lat,
      lng: loc.lng,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `spots/${spotId}`);
  }
}

export async function getTutorContact(tutorId: string): Promise<TutorContact | null> {
  try {
    const snap = await getDoc(doc(db, 'tutors', tutorId, 'contact', 'details'));
    return snap.exists() ? (snap.data() as TutorContact) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `tutors/${tutorId}/contact/details`);
  }
}

export async function createTutorOffer(payload: {
  userId: string;
  tutorName: string;
  authorFaculty?: string;
  photo?: string;
  centerId: CenterId;
  subjectId: string;
  subjectName: string;
  degrees?: string[];
  grade: number;
  gradeProofPhoto?: string;
  pricePerHour: number;
  modality: TutorModality;
  description: string;
  whatsapp: string;
  instagram: string;
}): Promise<void> {
  const numericGrade = Number(payload.grade);
  if (Number.isNaN(numericGrade) || numericGrade <= 6.5 || numericGrade > 10) {
    throw new Error('La nota de la asignatura debe ser mayor que 6,5 sobre 10');
  }

  const id = `tut-${Date.now()}`;
  const docData: Record<string, unknown> = {
    id,
    userId: payload.userId,
    tutorName: payload.tutorName.trim().slice(0, 80),
    centerId: payload.centerId,
    subjectId: payload.subjectId,
    subjectName: payload.subjectName.trim().slice(0, 120),
    grade: Math.round(numericGrade * 100) / 100,
    pricePerHour: Math.min(80, Math.max(3, Number(payload.pricePerHour) || 10)),
    modality: payload.modality,
    description: payload.description.trim().slice(0, 800),
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (payload.degrees && payload.degrees.length > 0) {
    docData.degrees = payload.degrees.slice(0, 10);
  }
  if (payload.authorFaculty?.trim()) {
    docData.authorFaculty = payload.authorFaculty.trim().slice(0, 120);
  }

  if (payload.photo?.trim()) {
    const resolvedPhoto = await uploadPhotoSmart('tutors', payload.userId, payload.photo);
    if (resolvedPhoto) docData.photo = resolvedPhoto.slice(0, 160000);
  }
  if (payload.gradeProofPhoto?.trim()) {
    const resolvedProof = await uploadPhotoSmart('tutor_proofs', payload.userId, payload.gradeProofPhoto);
    if (resolvedProof) docData.gradeProofPhoto = resolvedProof.slice(0, 160000);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'tutors', id), docData);
  batch.set(doc(db, 'tutors', id, 'contact', 'details'), {
    userId: payload.userId,
    whatsapp: payload.whatsapp.trim().slice(0, 24),
    instagram: payload.instagram.trim().replace(/^@/, '').slice(0, 60),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    await awardUserCredits(payload.userId, CREDIT_REWARDS.tutor);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tutors/${id}`);
  }
}

export async function getCarpoolContact(carpoolId: string): Promise<CarpoolContact | null> {
  try {
    const snap = await getDoc(doc(db, 'carpools', carpoolId, 'contact', 'details'));
    return snap.exists() ? (snap.data() as CarpoolContact) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `carpools/${carpoolId}/contact/details`);
  }
}

export async function getCarpoolPassengers(carpoolId: string): Promise<CarpoolPassenger[]> {
  try {
    const snap = await getDocs(collection(db, 'carpools', carpoolId, 'passengers'));
    const list: CarpoolPassenger[] = [];
    snap.forEach((d) => list.push(d.data() as CarpoolPassenger));
    return list;
  } catch {
    return [];
  }
}

export function subscribeCarpoolPassengers(
  carpoolId: string,
  onData: (passengers: CarpoolPassenger[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'carpools', carpoolId, 'passengers'),
    (snapshot) => {
      const list: CarpoolPassenger[] = [];
      snapshot.forEach((d) => list.push(d.data() as CarpoolPassenger));
      onData(list);
    },
    () => {
      // Ignore transient listener errors when carpool changes status or is removed
    }
  );
}

export async function toggleCarpoolJoin(
  carpoolId: string,
  uid: string,
  name: string
): Promise<{ joined: boolean; passengersCount: number }> {
  const passengerRef = doc(db, 'carpools', carpoolId, 'passengers', uid);
  const carpoolRef = doc(db, 'carpools', carpoolId);
  const safeName = (name || 'Estudiante UCA').trim().slice(0, 80);
  const finalName = safeName.length >= 2 ? safeName : 'Estudiante UCA';

  try {
    return await runTransaction(db, async (tx) => {
      const carpoolSnap = await tx.get(carpoolRef);
      if (!carpoolSnap.exists()) {
        throw new Error('CARPOOL_NOT_FOUND');
      }
      const passengerSnap = await tx.get(passengerRef);
      const rideData = carpoolSnap.data() as CarpoolRide;
      const currentCount = Number.isFinite(Number(rideData.passengersCount))
        ? Math.max(0, Math.round(Number(rideData.passengersCount)))
        : 0;
      const rawSeats = Number(rideData.seatsAvailable);
      const needsRepair = !Number.isFinite(rawSeats) || rawSeats < 1;
      const totalSeats = needsRepair ? 3 : Math.min(6, Math.round(rawSeats));

      if (passengerSnap.exists()) {
        tx.delete(passengerRef);
        if (currentCount > 0) {
          const nextCount = currentCount - 1;
          tx.update(carpoolRef, {
            passengersCount: nextCount,
            updatedAt: serverTimestamp(),
          });
          return { joined: false, passengersCount: nextCount };
        }
        return { joined: false, passengersCount: 0 };
      }

      if (currentCount >= totalSeats) {
        throw new Error('CARPOOL_FULL');
      }
      const nextCount = currentCount + 1;
      tx.set(passengerRef, {
        userId: uid,
        name: finalName,
        joinedAt: serverTimestamp(),
      });
      tx.update(
        carpoolRef,
        needsRepair
          ? {
              passengersCount: nextCount,
              seatsAvailable: totalSeats,
              updatedAt: serverTimestamp(),
            }
          : {
              passengersCount: nextCount,
              updatedAt: serverTimestamp(),
            }
      );
      return { joined: true, passengersCount: nextCount };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'CARPOOL_FULL' || error.message === 'CARPOOL_NOT_FOUND')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `carpools/${carpoolId}`);
  }
}

export async function createCarpoolRide(payload: {
  userId: string;
  driverName: string;
  authorFaculty?: string;
  origin: CarpoolOrigin;
  destination: CarpoolDestination;
  departureTime: string;
  returnTime: string;
  daysSummary: string;
  seatsAvailable: number;
  fuelContribution: number;
  notes: string;
  whatsapp: string;
  instagram: string;
}): Promise<void> {
  const id = `car-${Date.now()}`;
  const parsedSeats = Number(payload.seatsAvailable);
  const safeSeats =
    Number.isFinite(parsedSeats) && parsedSeats >= 1
      ? Math.min(6, Math.round(parsedSeats))
      : 3;
  const rideDoc: Record<string, unknown> = {
    id,
    userId: payload.userId,
    driverName: payload.driverName.trim().slice(0, 80),
    origin: payload.origin,
    destination: payload.destination,
    departureTime: payload.departureTime.trim().slice(0, 40),
    returnTime: payload.returnTime.trim().slice(0, 40),
    daysSummary: payload.daysSummary.trim().slice(0, 80),
    seatsAvailable: safeSeats,
    passengersCount: 0,
    fuelContribution: Math.min(30, Math.max(0, Number(payload.fuelContribution) || 0)),
    notes: payload.notes.trim().slice(0, 400),
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (payload.authorFaculty?.trim()) {
    rideDoc.authorFaculty = payload.authorFaculty.trim().slice(0, 120);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'carpools', id), rideDoc);
  batch.set(doc(db, 'carpools', id, 'contact', 'details'), {
    userId: payload.userId,
    whatsapp: payload.whatsapp.trim().slice(0, 24),
    instagram: payload.instagram.trim().replace(/^@/, '').slice(0, 60),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    await awardUserCredits(payload.userId, CREDIT_REWARDS.carpool);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `carpools/${id}`);
  }
}

export async function submitReport(payload: {
  targetCollection: ReportTargetCollection;
  targetId: string;
  targetTitle: string;
  reason: string;
  details: string;
  userId: string;
  reporterName: string;
}): Promise<void> {
  const id = `rep-${Date.now()}`;
  const docData: Record<string, unknown> = {
    id,
    targetCollection: payload.targetCollection,
    targetId: payload.targetId,
    targetTitle: payload.targetTitle.trim().slice(0, 160),
    reason: payload.reason.trim().slice(0, 80),
    userId: payload.userId,
    reporterName: payload.reporterName.trim().slice(0, 80),
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (payload.details.trim()) {
    docData.details = payload.details.trim().slice(0, 500);
  }
  try {
    await setDoc(doc(db, 'reports', id), docData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${id}`);
  }
}

export async function deleteContentItem(colName: string, id: string): Promise<void> {
  let ownerUidToDeduct = '';
  let rewardToDeduct = 0;

  try {
    const targetRef = doc(db, colName, id);
    try {
      const snap = await getDoc(targetRef);
      if (snap.exists() && !SEEDED_ITEM_IDS.has(id)) {
        const data = snap.data() as {
          userId?: string;
          status?: string;
          authorRole?: string;
        };
        const reward = getItemCreditReward(colName, data);
        if (reward > 0 && typeof data.userId === 'string' && data.userId) {
          ownerUidToDeduct = data.userId;
          rewardToDeduct = reward;
        }
      }
    } catch {
      // Proceed with deletion even if pre-read fails
    }

    if (colName === 'notes') {
      try {
        const chunksSnap = await getDocs(collection(db, 'notes', id, 'chunks'));
        await Promise.all(chunksSnap.docs.map((d) => deleteDoc(d.ref)));
      } catch {
        // Ignore chunk cleanup if none exist
      }
    }
    await deleteDoc(targetRef);

    if (ownerUidToDeduct && rewardToDeduct > 0) {
      try {
        const userRef = doc(db, 'users', ownerUidToDeduct);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          const userData = userSnap.data() as UserProfile;
          const prevCredits =
            typeof userData.credits === 'number'
              ? Math.max(0, Math.round(userData.credits))
              : 0;
          const nextCredits = Math.max(0, prevCredits - rewardToDeduct);
          await updateDoc(userRef, {
            credits: nextCredits,
            updatedAt: serverTimestamp(),
          });
          await syncLeaderboardEntryFromProfile({
            ...userData,
            credits: nextCredits,
          });
        }
      } catch {
        // Best-effort deduction; UI also derives points strictly from active items
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${colName}/${id}`);
  }
}

export async function setContentStatus(
  colName: string,
  id: string,
  status: 'active' | 'pending' | 'approved' | 'rejected' | 'flagged' | 'archived' | 'cancelled'
): Promise<void> {
  const patch: Record<string, unknown> = { status };
  if (colName === 'housing' || colName === 'spots') {
    patch.updatedAt = serverTimestamp();
  }
  try {
    await updateDoc(doc(db, colName, id), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${colName}/${id}`);
  }
}

export async function moderateBusinessSubmission(
  colName: 'housing' | 'spots',
  id: string,
  decision: 'approved' | 'rejected',
  rejectionReason?: string,
  meta?: {
    moderatorUid?: string;
    targetTitle?: string;
    businessName?: string;
  }
): Promise<void> {
  const patch: Record<string, unknown> = {
    status: decision,
    updatedAt: serverTimestamp(),
  };
  if (decision === 'rejected' && rejectionReason?.trim()) {
    patch.rejectionReason = rejectionReason.trim().slice(0, 300);
  } else if (decision === 'approved') {
    patch.rejectionReason = deleteField();
  }
  try {
    if (meta?.moderatorUid) {
      const batch = writeBatch(db);
      const section: ModeratorNotificationSection = colName === 'housing' ? 'pisos' : 'guia';
      const notifId = `mn-${decision === 'approved' ? 'ok' : 'rej'}-${section}-${id}-${Date.now()}`.slice(0, 120);
      const label = (meta.targetTitle || id).slice(0, 120);
      batch.update(doc(db, colName, id), patch);
      batch.set(
        doc(db, 'moderatorNotifications', notifId),
        buildModeratorNotificationData({
          id: notifId,
          type: decision === 'approved' ? 'publication_approved' : 'publication_rejected',
          section,
          targetId: id,
          targetTitle: label,
          actorUid: meta.moderatorUid,
          businessName: meta.businessName,
          targetStatus: decision,
          message:
            decision === 'approved'
              ? `Solicitud aprobada en ${section === 'pisos' ? 'Pisos' : 'Guía'}: «${label}».`
              : `Solicitud rechazada en ${section === 'pisos' ? 'Pisos' : 'Guía'}: «${label}».`,
        })
      );
      await batch.commit();
    } else {
      await updateDoc(doc(db, colName, id), patch);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${colName}/${id}`);
  }
}

export async function resolveModerationReport(
  reportId: string,
  resolution: 'resolved' | 'dismissed',
  targetCollection?: ReportTargetCollection,
  targetId?: string,
  actionOnTarget?: 'flag' | 'delete'
): Promise<void> {
  try {
    if (actionOnTarget === 'flag' && targetCollection && targetId) {
      const status = targetCollection === 'meetups' ? 'cancelled' : 'flagged';
      await setContentStatus(targetCollection, targetId, status);
    } else if (actionOnTarget === 'delete' && targetCollection && targetId) {
      await deleteDoc(doc(db, targetCollection, targetId));
    }
    await updateDoc(doc(db, 'reports', reportId), {
      status: resolution,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function deleteModerationReport(reportId: string): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Debes iniciar sesión como Moderador para eliminar reportes.');
  }
  try {
    await deleteDoc(doc(db, 'reports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reports/${reportId}`);
  }
}

export async function setUserBanStatus(targetUid: string, isBanned: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      isBanned,
      updatedAt: serverTimestamp(),
    });
    try {
      await updateDoc(doc(db, 'leaderboard', targetUid), {
        status: isBanned ? 'archived' : 'active',
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore if user has no leaderboard doc yet
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function deductUserCreditsWithPenalty(payload: {
  targetUid: string;
  creditsToDeduct: number;
  reason: string;
  moderatorUid: string;
  currentCreditsHint?: number;
}): Promise<{ nextCredits: number; deducted: number }> {
  const safeAmount = Math.min(10000, Math.max(1, Math.round(Number(payload.creditsToDeduct) || 0)));
  const cleanReason = payload.reason.trim().slice(0, 240);
  if (cleanReason.length < 3) {
    throw new Error('Indica el motivo del mal comportamiento (mínimo 3 caracteres)');
  }

  const userRef = doc(db, 'users', payload.targetUid);
  let targetProfile: UserProfile;
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      throw new Error('El perfil del estudiante no existe en Firestore');
    }
    targetProfile = snap.data() as UserProfile;
  } catch (error) {
    if (error instanceof Error && error.message.includes('no existe')) throw error;
    handleFirestoreError(error, OperationType.GET, `users/${payload.targetUid}`);
  }

  const stored = typeof targetProfile.credits === 'number' ? Math.max(0, Math.round(targetProfile.credits)) : 0;
  const currentCredits =
    stored > 0 || typeof payload.currentCreditsHint !== 'number'
      ? stored
      : Math.max(0, Math.round(Number(payload.currentCreditsHint) || 0));
  const nextCredits = Math.max(0, currentCredits - safeAmount);
  const notifId = `pen-${Date.now()}`;

  const batch = writeBatch(db);
  batch.update(userRef, {
    credits: nextCredits,
    creditsManuallyAdjusted: true,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', payload.targetUid, 'notifications', notifId), {
    id: notifId,
    userId: payload.targetUid,
    type: 'credit_penalty',
    creditsDeducted: safeAmount,
    reason: cleanReason,
    moderatorUid: payload.moderatorUid,
    seen: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    await syncLeaderboardEntryFromProfile({
      ...targetProfile,
      credits: nextCredits,
    });
    return { nextCredits, deducted: safeAmount };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${payload.targetUid}`);
  }
}

export async function setUserCreditsDirect(payload: {
  targetUid: string;
  nextCredits: number;
  fallbackProfile?: { name?: string; faculty?: string; careerStartAcademicYear?: number };
}): Promise<number> {
  const safeCredits = Math.min(100000, Math.max(0, Math.round(Number(payload.nextCredits) || 0)));
  const userRef = doc(db, 'users', payload.targetUid);
  let targetProfile: Partial<UserProfile> & { uid: string } = {
    uid: payload.targetUid,
    name: payload.fallbackProfile?.name || 'Estudiante UCA',
    faculty: payload.fallbackProfile?.faculty || 'ETSIA (Ingeniería)',
    careerStartAcademicYear: payload.fallbackProfile?.careerStartAcademicYear,
    credits: safeCredits,
  };

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      targetProfile = snap.data() as UserProfile;
      await updateDoc(userRef, {
        credits: safeCredits,
        creditsManuallyAdjusted: true,
        updatedAt: serverTimestamp(),
      });
    }
    await syncLeaderboardEntryFromProfile({
      ...targetProfile,
      uid: payload.targetUid,
      credits: safeCredits,
    });
    return safeCredits;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${payload.targetUid}`);
  }
}

export async function setUserModeratorRole(
  targetUid: string,
  targetEmail: string,
  makeModerator: boolean
): Promise<void> {
  const granterUid = auth.currentUser?.uid || 'moderator';
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', targetUid), {
    role: makeModerator ? 'moderator' : 'client',
    updatedAt: serverTimestamp(),
  });
  if (makeModerator) {
    batch.set(doc(db, 'admins', targetUid), {
      uid: targetUid,
      email: targetEmail || 'usuario@uca.es',
      grantedBy: granterUid,
      createdAt: serverTimestamp(),
    });
  } else {
    batch.delete(doc(db, 'admins', targetUid));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function seedCampusDatabase(moderatorUid: string): Promise<number> {
  let count = 0;

  const getExistingIds = async (colName: string): Promise<Set<string>> => {
    const snap = await getDocs(collection(db, colName));
    const ids = new Set<string>();
    snap.forEach((d) => ids.add(d.id));
    return ids;
  };

  // 1. Subjects (batch in chunks of 25: create missing + update modified official catalog names/degrees)
  try {
    const [existingSnap, hiddenIds] = await Promise.all([
      getDocs(collection(db, 'subjects')),
      readCurrentHiddenSubjectIds(),
    ]);
    const hiddenSet = new Set(hiddenIds);
    const existingMap = new Map<string, Subject>();
    existingSnap.forEach((d) => {
      existingMap.set(d.id, d.data() as Subject);
    });

    const missingSubj = INITIAL_SUBJECTS.filter(
      (s) => !existingMap.has(s.id) && !hiddenSet.has(s.id)
    );
    for (let i = 0; i < missingSubj.length; i += 25) {
      const chunk = missingSubj.slice(i, i + 25);
      const batch = writeBatch(db);
      for (const subj of chunk) {
        batch.set(doc(db, 'subjects', subj.id), {
          id: subj.id,
          centerId: subj.centerId,
          degrees: subj.degrees.slice(0, 10),
          name: subj.name.trim().slice(0, 120),
          userId: moderatorUid,
          status: 'active',
          createdAt: serverTimestamp(),
        });
        count++;
      }
      await batch.commit();
    }

    const updatedSubj = INITIAL_SUBJECTS.filter((subj) => {
      const prev = existingMap.get(subj.id);
      if (!prev) return false;
      const nextDegrees = subj.degrees.slice(0, 10);
      const prevDegrees = Array.isArray(prev.degrees) ? prev.degrees : [];
      const degreesChanged =
        prevDegrees.length !== nextDegrees.length ||
        nextDegrees.some((d, idx) => prevDegrees[idx] !== d);
      return prev.name !== subj.name || prev.centerId !== subj.centerId || degreesChanged;
    });
    for (let i = 0; i < updatedSubj.length; i += 25) {
      const chunk = updatedSubj.slice(i, i + 25);
      const batch = writeBatch(db);
      for (const subj of chunk) {
        batch.update(doc(db, 'subjects', subj.id), {
          centerId: subj.centerId,
          degrees: subj.degrees.slice(0, 10),
          name: subj.name.trim().slice(0, 120),
        });
        count++;
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed/subjects');
  }

  // 2. Housing & Contact Details (separate batches so parent exists before contact)
  try {
    const existingHousing = await getExistingIds('housing');
    const missingHousing = SEED_HOUSING.filter((h) => !existingHousing.has(h.id));
    if (missingHousing.length > 0) {
      const housingBatch = writeBatch(db);
      for (const h of missingHousing) {
        const docData: Record<string, unknown> = {
          id: h.id,
          type: h.type,
          userId: moderatorUid,
          name: h.name,
          age: h.age,
          faculty: h.faculty,
          budget: h.budget,
          barrio: h.barrio,
          photo: h.photo || '',
          bio: h.bio,
          habits: h.habits,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (h.title) docData.title = h.title;
        housingBatch.set(doc(db, 'housing', h.id), docData);
        count++;
      }
      await housingBatch.commit();

      const contactBatch = writeBatch(db);
      for (const h of missingHousing) {
        contactBatch.set(doc(db, 'housing', h.id, 'contact', 'details'), {
          userId: moderatorUid,
          whatsapp: h.whatsapp || '',
          instagram: h.instagram || '',
          updatedAt: serverTimestamp(),
        });
      }
      await contactBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed/housing');
  }

  // 3. Reviews
  try {
    const existingReviews = await getExistingIds('reviews');
    const missingReviews = SEED_REVIEWS.filter((r) => !existingReviews.has(r.id));
    if (missingReviews.length > 0) {
      const revBatch = writeBatch(db);
      for (const r of missingReviews) {
        revBatch.set(doc(db, 'reviews', r.id), {
          id: r.id,
          subjectId: r.subjectId,
          ...(r.degrees && r.degrees.length > 0 ? { degrees: r.degrees.slice(0, 10) } : {}),
          userId: moderatorUid,
          author: r.author,
          professor: r.professor,
          difficulty: r.difficulty,
          passRate: r.passRate,
          tags: r.tags,
          comment: r.comment,
          date: r.date,
          status: 'active',
          createdAt: serverTimestamp(),
        });
        count++;
      }
      await revBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed/reviews');
  }

  // 4. Notes
  try {
    const existingNotes = await getExistingIds('notes');
    const missingNotes = SEED_NOTES.filter((n) => !existingNotes.has(n.id));
    if (missingNotes.length > 0) {
      const noteBatch = writeBatch(db);
      for (const n of missingNotes) {
        noteBatch.set(doc(db, 'notes', n.id), {
          id: n.id,
          subjectId: n.subjectId,
          ...(n.degrees && n.degrees.length > 0 ? { degrees: n.degrees.slice(0, 10) } : {}),
          title: n.title,
          type: n.type,
          author: n.author,
          userId: moderatorUid,
          url: n.url,
          likesCount: 0,
          date: n.date,
          status: 'active',
          createdAt: serverTimestamp(),
        });
        count++;
      }
      await noteBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed/notes');
  }

  // 5. Meetups & initial attendee
  try {
    const existingMeetups = await getExistingIds('meetups');
    const missingMeetups = SEED_MEETUPS.filter((m) => !existingMeetups.has(m.id));
    if (missingMeetups.length > 0) {
      const meetupBatch = writeBatch(db);
      for (const m of missingMeetups) {
        meetupBatch.set(doc(db, 'meetups', m.id), {
          id: m.id,
          title: m.title,
          category: m.category,
          datetime: m.datetime,
          location: m.location,
          maxSpots: m.maxSpots,
          attendeesCount: 1,
          description: m.description,
          userId: moderatorUid,
          creatorName: m.creatorName,
          status: 'active',
          createdAt: serverTimestamp(),
        });
        meetupBatch.set(doc(db, 'meetups', m.id, 'attendees', moderatorUid), {
          userId: moderatorUid,
          name: m.creatorName,
          joinedAt: serverTimestamp(),
        });
        count++;
      }
      await meetupBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed/meetups');
  }

  // 6. Local Spots
  try {
    const existingSpots = await getExistingIds('spots');
    const missingSpots = SEED_SPOTS.filter((sp) => !existingSpots.has(sp.id));
    if (missingSpots.length > 0) {
      const spotBatch = writeBatch(db);
      for (const sp of missingSpots) {
        spotBatch.set(doc(db, 'spots', sp.id), {
          id: sp.id,
          name: sp.name,
          category: sp.category,
          barrio: sp.barrio,
          price: sp.price,
          badge: sp.badge,
          description: sp.description,
          userId: moderatorUid,
          author: sp.author,
          status: 'active',
          createdAt: serverTimestamp(),
        });
        count++;
      }
      await spotBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed/spots');
  }

  // 7. Tutors & Contact Details
  try {
    const existingTutors = await getExistingIds('tutors');
    const missingTutors = SEED_TUTORS.filter((t) => !existingTutors.has(t.id));
    if (missingTutors.length > 0) {
      const tutorBatch = writeBatch(db);
      for (const t of missingTutors) {
        tutorBatch.set(doc(db, 'tutors', t.id), {
          id: t.id,
          userId: moderatorUid,
          tutorName: t.tutorName,
          photo: t.photo || '',
          centerId: t.centerId,
          subjectId: t.subjectId,
          subjectName: t.subjectName,
          grade: t.grade,
          pricePerHour: t.pricePerHour,
          modality: t.modality,
          description: t.description,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        count++;
      }
      await tutorBatch.commit();

      const tutorContactBatch = writeBatch(db);
      for (const t of missingTutors) {
        tutorContactBatch.set(doc(db, 'tutors', t.id, 'contact', 'details'), {
          userId: moderatorUid,
          whatsapp: t.whatsapp || '',
          instagram: t.instagram || '',
          updatedAt: serverTimestamp(),
        });
      }
      await tutorContactBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed/tutors');
  }

  // 8. Carpools & Contact Details
  try {
    const existingCarpools = await getExistingIds('carpools');
    const missingCarpools = SEED_CARPOOLS.filter((c) => !existingCarpools.has(c.id));
    if (missingCarpools.length > 0) {
      const carpoolBatch = writeBatch(db);
      for (const c of missingCarpools) {
        carpoolBatch.set(doc(db, 'carpools', c.id), {
          id: c.id,
          userId: moderatorUid,
          driverName: c.driverName,
          authorFaculty: c.authorFaculty || 'ETSIA (Ingeniería)',
          origin: c.origin,
          destination: c.destination,
          departureTime: c.departureTime,
          returnTime: c.returnTime,
          daysSummary: c.daysSummary,
          seatsAvailable: Math.min(6, Math.max(1, Math.round(Number(c.seatsAvailable) || 3))),
          passengersCount: 0,
          fuelContribution: c.fuelContribution,
          notes: c.notes,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        count++;
      }
      await carpoolBatch.commit();

      const carpoolContactBatch = writeBatch(db);
      for (const c of missingCarpools) {
        carpoolContactBatch.set(doc(db, 'carpools', c.id, 'contact', 'details'), {
          userId: moderatorUid,
          whatsapp: c.whatsapp || '',
          instagram: c.instagram || '',
          updatedAt: serverTimestamp(),
        });
      }
      await carpoolContactBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed/carpools');
  }

  // 9. Academic Alerts & Exam Dates
  try {
    const existingAlerts = await getExistingIds('academicAlerts');
    const missingAlerts = SEED_ACADEMIC_ALERTS.filter((a) => !existingAlerts.has(a.id));
    if (missingAlerts.length > 0) {
      const alertBatch = writeBatch(db);
      for (const a of missingAlerts) {
        alertBatch.set(doc(db, 'academicAlerts', a.id), {
          id: a.id,
          title: a.title,
          type: a.type,
          date: a.date,
          degrees: a.degrees.slice(0, 10),
          centerId: a.centerId,
          ...(a.subjectId ? { subjectId: a.subjectId } : {}),
          ...(a.subjectName ? { subjectName: a.subjectName } : {}),
          description: a.description,
          authorName: a.authorName,
          userId: moderatorUid,
          status: 'active',
          createdAt: serverTimestamp(),
        });
        count++;
      }
      await alertBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed/academicAlerts');
  }

  return count;
}

export async function isFirestoreEmpty(): Promise<boolean> {
  try {
    const snap = await getDocs(query(collection(db, 'subjects'), where('status', '==', 'active')));
    return snap.empty;
  } catch {
    return false;
  }
}

// =========================================================================
// PRIVATE ACADEMIC GRADE RECORDS (STRICTLY OWNER-ONLY)
// =========================================================================
function academicStorageKey(uid: string): string {
  return `unilife_academic_records_${uid}`;
}

export function loadLocalAcademicRecords(uid: string): AcademicCourseRecord[] {
  try {
    if (typeof localStorage === 'undefined' || !uid) return [];
    const raw = localStorage.getItem(academicStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r) => r && typeof r.id === 'string' && r.userId === uid)
      .sort((a, b) => (Number(a.orderIndex) || 0) - (Number(b.orderIndex) || 0));
  } catch {
    return [];
  }
}

export function saveLocalAcademicRecords(uid: string, records: AcademicCourseRecord[]): void {
  try {
    if (typeof localStorage === 'undefined' || !uid) return;
    localStorage.setItem(academicStorageKey(uid), JSON.stringify(records));
  } catch {
    // Ignore storage quota issues
  }
}

function sanitizeAcademicSubjects(subjects: AcademicSubjectGrades[]): AcademicSubjectGrades[] {
  return (subjects || []).slice(0, 30).map((subj) => ({
    id: String(subj.id || `subj-${Date.now()}`).slice(0, 64),
    name: String(subj.name || 'Asignatura').trim().slice(0, 100) || 'Asignatura',
    items: (subj.items || []).slice(0, 40).map((it) => ({
      id: String(it.id || `ev-${Date.now()}`).slice(0, 64),
      name: String(it.name || 'Evaluación').trim().slice(0, 80) || 'Evaluación',
      type: it.type === 'Práctica' ? 'Práctica' : 'Examen',
      grade: Math.min(10, Math.max(0, Math.round((Number(it.grade) || 0) * 100) / 100)),
      weight: Math.min(100, Math.max(0, Math.round((Number(it.weight) || 0) * 100) / 100)),
    })),
  }));
}

export function subscribeUserAcademicRecords(
  uid: string,
  onData: (records: AcademicCourseRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'users', uid, 'academicRecords'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: AcademicCourseRecord[] = [];
      snapshot.forEach((d) => {
        const data = d.data() as AcademicCourseRecord;
        list.push({ ...data, id: data.id || d.id });
      });
      list.sort((a, b) => (Number(a.orderIndex) || 0) - (Number(b.orderIndex) || 0));
      saveLocalAcademicRecords(uid, list);
      onData(list);
    },
    () => {
      // Fallback gracefully to localStorage if offline or unreachable
      onData(loadLocalAcademicRecords(uid));
    }
  );
}

export async function saveUserAcademicRecord(
  uid: string,
  record: {
    id: string;
    courseName: string;
    orderIndex: number;
    subjects: AcademicSubjectGrades[];
  }
): Promise<AcademicCourseRecord> {
  const safeId = record.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || `course-${Date.now()}`;
  const cleanCourseName = record.courseName.trim().slice(0, 80) || 'Curso académico';
  const cleanOrderIndex = Math.min(50, Math.max(0, Math.round(Number(record.orderIndex) || 0)));
  const cleanSubjects = sanitizeAcademicSubjects(record.subjects);

  const localList = loadLocalAcademicRecords(uid);
  const localRecord: AcademicCourseRecord = {
    id: safeId,
    userId: uid,
    courseName: cleanCourseName,
    orderIndex: cleanOrderIndex,
    subjects: cleanSubjects,
  };
  const updatedLocal = [...localList.filter((r) => r.id !== safeId), localRecord].sort(
    (a, b) => a.orderIndex - b.orderIndex
  );
  saveLocalAcademicRecords(uid, updatedLocal);

  const docRef = doc(db, 'users', uid, 'academicRecords', safeId);
  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        courseName: cleanCourseName,
        orderIndex: cleanOrderIndex,
        subjects: cleanSubjects,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        id: safeId,
        userId: uid,
        courseName: cleanCourseName,
        orderIndex: cleanOrderIndex,
        subjects: cleanSubjects,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Kept in localStorage backup if network/offline
  }

  return localRecord;
}

export async function deleteUserAcademicRecord(uid: string, recordId: string): Promise<void> {
  const localList = loadLocalAcademicRecords(uid).filter((r) => r.id !== recordId);
  saveLocalAcademicRecords(uid, localList);
  try {
    await deleteDoc(doc(db, 'users', uid, 'academicRecords', recordId));
  } catch {
    // Ignore if doc only existed locally
  }
}

// =========================================================================
// ANONYMOUS SUGGESTIONS (NO SENDER UID OR NAME EVER SAVED)
// =========================================================================
const ANON_SUGGESTIONS_STORAGE_KEY = 'unilife_anonymous_suggestions';

export function loadLocalAnonymousSuggestions(): AnonymousSuggestion[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(ANON_SUGGESTIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((s) => s && typeof s.id === 'string' && typeof s.message === 'string');
  } catch {
    return [];
  }
}

function saveLocalAnonymousSuggestions(items: AnonymousSuggestion[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(ANON_SUGGESTIONS_STORAGE_KEY, JSON.stringify(items.slice(0, 100)));
  } catch {
    // Ignore storage errors
  }
}

export async function createAnonymousSuggestion(
  message: string,
  _isAuthenticated?: boolean
): Promise<void> {
  const cleanMessage = message.trim().slice(0, 800);
  if (cleanMessage.length < 5) {
    throw new Error('Escribe al menos 5 caracteres para enviar tu sugerencia');
  }

  const id = `sug-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'suggestions', id), {
      id,
      message: cleanMessage,
      status: 'new',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error);
    console.error('[suggestions] Error saving suggestion to Firestore:', raw);
    if (raw.includes('PERMISSION_DENIED') || raw.includes('permission')) {
      throw new Error(
        'No se pudo guardar tu sugerencia por permisos de servidor. Inténtalo de nuevo más tarde.'
      );
    }
    throw new Error(
      'No se pudo guardar tu sugerencia en este momento. Comprueba tu conexión e inténtalo de nuevo.'
    );
  }
}

function suggestionMillis(item: AnonymousSuggestion): number {
  const ts = item.createdAt as { toMillis?: () => number; seconds?: number } | number | undefined;
  if (typeof ts === 'number') return ts;
  if (ts && typeof ts.toMillis === 'function') return ts.toMillis();
  if (ts && typeof ts.seconds === 'number') return ts.seconds * 1000;
  const match = /^sug-(\d+)/.exec(item.id);
  return match ? Number(match[1]) : 0;
}

export function subscribeAnonymousSuggestions(
  onData: (items: AnonymousSuggestion[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'suggestions'),
    (snapshot) => {
      const list: AnonymousSuggestion[] = [];
      snapshot.forEach((d) => {
        const data = d.data() as AnonymousSuggestion;
        list.push({ ...data, id: data.id || d.id });
      });
      list.sort((a, b) => suggestionMillis(b) - suggestionMillis(a));
      onData(list);
    },
    (error) => {
      console.error('[suggestions] Listener error:', error);
      onError?.(error);
      onData([]);
    }
  );
}

export async function updateAnonymousSuggestionStatus(
  suggestionId: string,
  status: 'new' | 'reviewed',
  isLocalOnly?: boolean
): Promise<void> {
  if (isLocalOnly) {
    const local = loadLocalAnonymousSuggestions();
    saveLocalAnonymousSuggestions(
      local.map((s) => (s.id === suggestionId ? { ...s, status } : s))
    );
    return;
  }
  try {
    await updateDoc(doc(db, 'suggestions', suggestionId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `suggestions/${suggestionId}`);
  }
}

export async function deleteAnonymousSuggestion(
  suggestionId: string,
  isLocalOnly?: boolean
): Promise<void> {
  if (isLocalOnly) {
    const local = loadLocalAnonymousSuggestions().filter((s) => s.id !== suggestionId);
    saveLocalAnonymousSuggestions(local);
    return;
  }
  try {
    await deleteDoc(doc(db, 'suggestions', suggestionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `suggestions/${suggestionId}`);
  }
}

// =========================================================================
// JOINED MEETUPS HELPER (FOR ACTIVITY & PERSONAL CALENDAR)
// =========================================================================
export async function getUserJoinedMeetupIds(uid: string, meetups: Meetup[]): Promise<string[]> {
  if (!uid) return [];
  const activeLive = meetups.filter((m) => !m.isSeedPreview && m.status === 'active');
  const checks = await Promise.all(
    activeLive.map(async (m) => {
      if (m.userId === uid) return m.id;
      try {
        const snap = await getDoc(doc(db, 'meetups', m.id, 'attendees', uid));
        return snap.exists() ? m.id : null;
      } catch {
        return null;
      }
    })
  );
  return checks.filter((id): id is string => id !== null);
}

// =========================================================================
// PRIVATE PERSONAL CALENDAR EVENTS (STRICTLY OWNER-ONLY)
// =========================================================================
function calendarStorageKey(uid: string): string {
  return `unilife_calendar_events_${uid}`;
}

export function getLocalTodayISODate(dateObj: Date = new Date()): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadLocalCalendarEvents(uid: string): PersonalCalendarEvent[] {
  try {
    if (typeof localStorage === 'undefined' || !uid) return [];
    const raw = localStorage.getItem(calendarStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((ev) => ev && typeof ev.id === 'string' && ev.userId === uid && typeof ev.date === 'string')
      .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
  } catch {
    return [];
  }
}

function saveLocalCalendarEvents(uid: string, events: PersonalCalendarEvent[]): void {
  try {
    if (typeof localStorage === 'undefined' || !uid) return;
    localStorage.setItem(calendarStorageKey(uid), JSON.stringify(events));
  } catch {
    // Ignore quota issues
  }
}

export function subscribeUserCalendarEvents(
  uid: string,
  onData: (events: PersonalCalendarEvent[]) => void
): Unsubscribe {
  const q = query(collection(db, 'users', uid, 'calendarEvents'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: PersonalCalendarEvent[] = [];
      snapshot.forEach((d) => {
        const data = d.data() as PersonalCalendarEvent;
        list.push({ ...data, id: data.id || d.id });
      });
      list.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
      saveLocalCalendarEvents(uid, list);
      onData(list);
    },
    () => {
      onData(loadLocalCalendarEvents(uid));
    }
  );
}

export async function saveUserCalendarEvent(
  uid: string,
  payload: {
    id?: string;
    title: string;
    type: CalendarEventType;
    date: string;
    time?: string;
    notes?: string;
    completed?: boolean;
  }
): Promise<PersonalCalendarEvent> {
  const safeId = (payload.id || `cal-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`)
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);
  const cleanTitle = payload.title.trim().slice(0, 120) || 'Evento académico';
  const cleanType: CalendarEventType =
    payload.type === 'Examen' || payload.type === 'Entrega de práctica'
      ? payload.type
      : 'Recordatorio';
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
    ? payload.date
    : getLocalTodayISODate();
  const cleanTime = (payload.time || '').trim().slice(0, 10);
  const cleanNotes = (payload.notes || '').trim().slice(0, 300);
  const completed = Boolean(payload.completed);

  const localEvent: PersonalCalendarEvent = {
    id: safeId,
    userId: uid,
    title: cleanTitle,
    type: cleanType,
    date: cleanDate,
    ...(cleanTime ? { time: cleanTime } : {}),
    ...(cleanNotes ? { notes: cleanNotes } : {}),
    completed,
  };

  const localList = loadLocalCalendarEvents(uid);
  const nextLocal = [...localList.filter((e) => e.id !== safeId), localEvent].sort(
    (a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '')
  );
  saveLocalCalendarEvents(uid, nextLocal);

  const docRef = doc(db, 'users', uid, 'calendarEvents', safeId);
  try {
    const existingSnap = await getDoc(docRef);
    const firestoreFields: Record<string, unknown> = {
      title: cleanTitle,
      type: cleanType,
      date: cleanDate,
      time: cleanTime,
      notes: cleanNotes,
      completed,
      updatedAt: serverTimestamp(),
    };
    if (existingSnap.exists()) {
      await updateDoc(docRef, firestoreFields);
    } else {
      await setDoc(docRef, {
        id: safeId,
        userId: uid,
        ...firestoreFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch {
    // Fallback saved cleanly in localStorage
  }

  return localEvent;
}

export async function deleteUserCalendarEvent(uid: string, eventId: string): Promise<void> {
  const nextLocal = loadLocalCalendarEvents(uid).filter((e) => e.id !== eventId);
  saveLocalCalendarEvents(uid, nextLocal);
  try {
    await deleteDoc(doc(db, 'users', uid, 'calendarEvents', eventId));
  } catch {
    // Ignore if only local
  }
}

// =========================================================================
// CAMPUS NO-CLASS NOTICES (MODERATOR MANAGED, GLOBAL VISIBILITY)
// =========================================================================
const CAMPUS_NOTICES_STORAGE_KEY = 'unilife_campus_no_class_notices';

export function loadLocalCampusNotices(): NoClassNotice[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(CAMPUS_NOTICES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((n) => n && typeof n.id === 'string' && typeof n.date === 'string' && typeof n.reason === 'string')
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch {
    return [];
  }
}

function saveLocalCampusNotices(items: NoClassNotice[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(CAMPUS_NOTICES_STORAGE_KEY, JSON.stringify(items.slice(0, 50)));
  } catch {
    // Ignore storage issues
  }
}

function mergeCampusNotices(remote: NoClassNotice[]): NoClassNotice[] {
  const local = loadLocalCampusNotices().filter((l) => l.isLocalOnly);
  const byId = new Map<string, NoClassNotice>();
  for (const r of remote) byId.set(r.id, r);
  for (const l of local) {
    if (!byId.has(l.id)) byId.set(l.id, l);
  }
  return Array.from(byId.values()).sort((a, b) => b.date.localeCompare(a.date));
}

export function subscribeCampusNotices(
  isModerator: boolean,
  onData: (notices: NoClassNotice[]) => void
): Unsubscribe {
  const colRef = collection(db, 'campusNotices');
  const q = isModerator ? colRef : query(colRef, where('isActive', '==', true));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: NoClassNotice[] = [];
      snapshot.forEach((d) => {
        const data = d.data() as NoClassNotice;
        list.push({ ...data, id: data.id || d.id });
      });
      onData(mergeCampusNotices(list));
    },
    () => {
      const local = loadLocalCampusNotices();
      onData(isModerator ? local : local.filter((n) => n.isActive));
    }
  );
}

export async function upsertNoClassNotice(payload: {
  id?: string;
  date: string;
  reason: string;
  isActive?: boolean;
  moderatorUid: string;
}): Promise<NoClassNotice> {
  const cleanReason = payload.reason.trim().slice(0, 240);
  if (cleanReason.length < 3) {
    throw new Error('Indica el motivo del día sin clases (mínimo 3 caracteres)');
  }
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
    ? payload.date
    : getLocalTodayISODate();
  const safeId = (payload.id || `nocl-${Date.now()}`)
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);
  const isActive = payload.isActive ?? true;

  const docRef = doc(db, 'campusNotices', safeId);
  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        date: cleanDate,
        reason: cleanReason,
        isActive,
        moderatorUid: payload.moderatorUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        id: safeId,
        date: cleanDate,
        reason: cleanReason,
        isActive,
        moderatorUid: payload.moderatorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const cleanLocal = loadLocalCampusNotices().filter((n) => n.id !== safeId);
    saveLocalCampusNotices(cleanLocal);
    return {
      id: safeId,
      date: cleanDate,
      reason: cleanReason,
      isActive,
      moderatorUid: payload.moderatorUid,
    };
  } catch {
    const localNotice: NoClassNotice = {
      id: safeId,
      date: cleanDate,
      reason: cleanReason,
      isActive,
      moderatorUid: payload.moderatorUid,
      isLocalOnly: true,
    };
    const nextLocal = [localNotice, ...loadLocalCampusNotices().filter((n) => n.id !== safeId)];
    saveLocalCampusNotices(nextLocal);
    return localNotice;
  }
}

export async function toggleNoClassNoticeActive(
  noticeId: string,
  nextActive: boolean,
  moderatorUid: string,
  isLocalOnly?: boolean
): Promise<void> {
  const local = loadLocalCampusNotices();
  if (local.some((n) => n.id === noticeId)) {
    saveLocalCampusNotices(
      local.map((n) => (n.id === noticeId ? { ...n, isActive: nextActive } : n))
    );
  }
  if (isLocalOnly) return;
  try {
    await updateDoc(doc(db, 'campusNotices', noticeId), {
      isActive: nextActive,
      moderatorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `campusNotices/${noticeId}`);
  }
}

export async function deleteNoClassNotice(noticeId: string, isLocalOnly?: boolean): Promise<void> {
  saveLocalCampusNotices(loadLocalCampusNotices().filter((n) => n.id !== noticeId));
  if (isLocalOnly) return;
  try {
    await deleteDoc(doc(db, 'campusNotices', noticeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `campusNotices/${noticeId}`);
  }
}

// =========================================================================
// ACADEMIC ALERTS & EXAM DATES (TAGGED BY UNIVERSITY DEGREE)
// =========================================================================
export async function createAcademicAlert(payload: {
  title: string;
  type: AcademicAlertType;
  date: string;
  degrees: string[];
  centerId: CenterId;
  subjectId?: string;
  subjectName?: string;
  description: string;
  authorName: string;
  userId: string;
}): Promise<AcademicAlert> {
  const id = `alert-${Date.now()}`;
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
    ? payload.date
    : getLocalTodayISODate();
  const cleanDegrees = payload.degrees.filter(Boolean).slice(0, 10);
  if (cleanDegrees.length === 0) {
    throw new Error('Selecciona al menos una carrera o grado para este aviso');
  }
  const docData: Record<string, unknown> = {
    id,
    title: payload.title.trim().slice(0, 160),
    type: payload.type,
    date: cleanDate,
    degrees: cleanDegrees,
    centerId: payload.centerId,
    description: payload.description.trim().slice(0, 600),
    authorName: payload.authorName.trim().slice(0, 80) || 'Estudiante UCA',
    userId: payload.userId,
    status: 'active',
    createdAt: serverTimestamp(),
  };
  if (payload.subjectId?.trim()) docData.subjectId = payload.subjectId.trim().slice(0, 128);
  if (payload.subjectName?.trim()) docData.subjectName = payload.subjectName.trim().slice(0, 120);

  try {
    await setDoc(doc(db, 'academicAlerts', id), docData);
    return {
      id,
      title: String(docData.title),
      type: payload.type,
      date: cleanDate,
      degrees: cleanDegrees,
      centerId: payload.centerId,
      subjectId: payload.subjectId,
      subjectName: payload.subjectName,
      description: String(docData.description),
      authorName: String(docData.authorName),
      userId: payload.userId,
      status: 'active',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `academicAlerts/${id}`);
  }
}

// =========================================================================
// COLLABORATION PROPOSALS (VISIBLE TO MODERATORS)
// =========================================================================
const COLLABORATIONS_STORAGE_KEY = 'unilife_collaborations';

export function loadLocalCollaborations(): CollaborationProposal[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(COLLABORATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c) => c && typeof c.id === 'string' && typeof c.message === 'string');
  } catch {
    return [];
  }
}

function saveLocalCollaborations(items: CollaborationProposal[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(COLLABORATIONS_STORAGE_KEY, JSON.stringify(items.slice(0, 100)));
  } catch {
    // Ignore storage errors
  }
}

export async function createCollaborationProposal(payload: {
  message: string;
  contact?: string;
  isAuthenticated?: boolean;
}): Promise<void> {
  const cleanMessage = payload.message.trim().slice(0, 1000);
  if (cleanMessage.length < 5) {
    throw new Error('Cuéntanos un poco más sobre tu propuesta (mínimo 5 caracteres)');
  }
  const cleanContact = (payload.contact || '').trim().slice(0, 120);
  const id = `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const docData: Record<string, unknown> = {
    id,
    message: cleanMessage,
    status: 'new',
    createdAt: serverTimestamp(),
  };
  if (cleanContact) {
    docData.contact = cleanContact;
  }
  if (auth.currentUser) {
    docData.userId = auth.currentUser.uid;
  }

  try {
    await setDoc(doc(db, 'collaborations', id), docData);
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error);
    console.error('[collaborations] Error saving proposal to Firestore:', raw);
    if (raw.includes('PERMISSION_DENIED') || raw.includes('permission')) {
      throw new Error(
        'No se pudo guardar tu propuesta por permisos de servidor. Inténtalo de nuevo más tarde.'
      );
    }
    throw new Error(
      'No se pudo guardar tu propuesta en este momento. Comprueba tu conexión e inténtalo de nuevo.'
    );
  }
}

function collaborationMillis(item: CollaborationProposal): number {
  const ts = item.createdAt as { toMillis?: () => number; seconds?: number } | number | undefined;
  if (typeof ts === 'number') return ts;
  if (ts && typeof ts.toMillis === 'function') return ts.toMillis();
  if (ts && typeof ts.seconds === 'number') return ts.seconds * 1000;
  const match = /^col-(\d+)/.exec(item.id);
  return match ? Number(match[1]) : 0;
}

export function subscribeCollaborations(
  onData: (items: CollaborationProposal[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'collaborations'),
    (snapshot) => {
      const list: CollaborationProposal[] = [];
      snapshot.forEach((d) => {
        const data = d.data() as CollaborationProposal;
        list.push({ ...data, id: data.id || d.id });
      });
      list.sort((a, b) => collaborationMillis(b) - collaborationMillis(a));
      onData(list);
    },
    (error) => {
      console.error('[collaborations] Listener error:', error);
      onError?.(error);
      onData([]);
    }
  );
}

export async function updateCollaborationStatus(
  collaborationId: string,
  status: 'new' | 'reviewed',
  isLocalOnly?: boolean
): Promise<void> {
  if (isLocalOnly) {
    const local = loadLocalCollaborations();
    saveLocalCollaborations(
      local.map((c) => (c.id === collaborationId ? { ...c, status } : c))
    );
    return;
  }
  try {
    await updateDoc(doc(db, 'collaborations', collaborationId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `collaborations/${collaborationId}`);
  }
}

export async function deleteCollaborationProposal(
  collaborationId: string,
  isLocalOnly?: boolean
): Promise<void> {
  if (isLocalOnly) {
    const local = loadLocalCollaborations().filter((c) => c.id !== collaborationId);
    saveLocalCollaborations(local);
    return;
  }
  try {
    await deleteDoc(doc(db, 'collaborations', collaborationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `collaborations/${collaborationId}`);
  }
}

// =========================================================================
// PUBLICATION FEES & GOOGLE PAY TRANSACTIONS
// =========================================================================
export const DEFAULT_PUBLICATION_FEES: PublicationFeesConfig = {
  id: 'publicationFees',
  precio_publicacion_pisos: 9.99,
  precio_publicacion_guia: 14.99,
  precio_publicacion_fiesta: 19.99,
  currency: 'EUR',
};

function sanitizeEurFee(value: unknown, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 9999) {
    return fallback;
  }
  return Math.round(parsed * 100) / 100;
}

export function subscribePublicationFees(
  onData: (fees: PublicationFeesConfig) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'appSettings', 'publicationFees'),
    (snap) => {
      if (!snap.exists()) {
        onData({ ...DEFAULT_PUBLICATION_FEES });
        return;
      }
      const data = snap.data() as Partial<PublicationFeesConfig>;
      onData({
        id: 'publicationFees',
        precio_publicacion_pisos: sanitizeEurFee(
          data.precio_publicacion_pisos,
          DEFAULT_PUBLICATION_FEES.precio_publicacion_pisos
        ),
        precio_publicacion_guia: sanitizeEurFee(
          data.precio_publicacion_guia,
          DEFAULT_PUBLICATION_FEES.precio_publicacion_guia
        ),
        precio_publicacion_fiesta: sanitizeEurFee(
          data.precio_publicacion_fiesta,
          DEFAULT_PUBLICATION_FEES.precio_publicacion_fiesta
        ),
        currency: 'EUR',
        updatedBy: data.updatedBy,
        updatedAt: data.updatedAt,
      });
    },
    () => {
      onData({ ...DEFAULT_PUBLICATION_FEES });
    }
  );
}

export async function savePublicationFees(
  moderatorUid: string,
  fees: {
    precio_publicacion_pisos: number;
    precio_publicacion_guia: number;
    precio_publicacion_fiesta?: number;
  }
): Promise<PublicationFeesConfig> {
  const cleanPisos = sanitizeEurFee(fees.precio_publicacion_pisos, -1);
  const cleanGuia = sanitizeEurFee(fees.precio_publicacion_guia, -1);
  const cleanFiesta =
    fees.precio_publicacion_fiesta !== undefined
      ? sanitizeEurFee(fees.precio_publicacion_fiesta, -1)
      : DEFAULT_PUBLICATION_FEES.precio_publicacion_fiesta;
  if (cleanPisos < 0 || cleanGuia < 0 || cleanFiesta < 0) {
    throw new Error('Introduce importes válidos en euros (entre 0 € y 9.999 €)');
  }
  const payload = {
    id: 'publicationFees',
    precio_publicacion_pisos: cleanPisos,
    precio_publicacion_guia: cleanGuia,
    precio_publicacion_fiesta: cleanFiesta,
    currency: 'EUR' as const,
    updatedBy: moderatorUid,
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'appSettings', 'publicationFees'), payload);
    return {
      id: 'publicationFees',
      precio_publicacion_pisos: cleanPisos,
      precio_publicacion_guia: cleanGuia,
      precio_publicacion_fiesta: cleanFiesta,
      currency: 'EUR',
      updatedBy: moderatorUid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appSettings/publicationFees');
  }
}

export function subscribePaymentTransactions(
  userId: string,
  isModerator: boolean,
  onData: (txs: PaymentTransaction[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const colRef = collection(db, 'paymentTransactions');
  const q = isModerator ? colRef : query(colRef, where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: PaymentTransaction[] = [];
      snapshot.forEach((d) => {
        const data = d.data() as PaymentTransaction;
        list.push({ ...data, id: data.id || d.id });
      });
      list.sort((a, b) => {
        const getMs = (tx: PaymentTransaction): number => {
          const ts = tx.createdAt as { toMillis?: () => number; seconds?: number } | undefined;
          if (ts && typeof ts.toMillis === 'function') return ts.toMillis();
          if (ts && typeof ts.seconds === 'number') return ts.seconds * 1000;
          const m = /^tx_(\d+)_/.exec(tx.id);
          return m ? Number(m[1]) : 0;
        };
        return getMs(b) - getMs(a);
      });
      onData(list);
    },
    (error) => {
      onData([]);
      if (onError) onError(error);
    }
  );
}

export interface StripeBillingDetails {
  country: string;
  postalCode?: string;
  city?: string;
  line1?: string;
  taxId?: string;
}

export interface StripeTaxBreakdown {
  currency: 'EUR';
  amountEur: number;
  subtotalEur: number;
  taxAmountEur: number;
  taxRatePercent: number;
  taxBehavior: 'inclusive';
  taxCountry: string;
  stripeCalculationId: string | null;
  taxSource: 'stripe_tax' | 'es_iva_inclusive' | 'zero_fee';
}

export interface ConfirmedPublicationPaymentResult {
  success: true;
  transactionId?: string;
  alreadyActive?: boolean;
  listingId: string;
  section: PaidPublicationSection;
  status: 'active';
  amountEur: number;
  subtotalEur?: number;
  taxAmountEur?: number;
  taxRatePercent?: number;
  taxCountry?: string;
  currency: 'EUR';
  environment: 'TEST' | 'PRODUCTION';
  gateway: string;
  gatewayTransactionId: string;
}

export class PaymentApiError extends Error {
  status?: number;
  stage: 'server_validation' | 'network';
  technicalDetail: string;

  constructor(
    message: string,
    options: {
      status?: number;
      stage?: 'server_validation' | 'network';
      technicalDetail: string;
    }
  ) {
    super(message);
    this.name = 'PaymentApiError';
    this.status = options.status;
    this.stage = options.stage || 'server_validation';
    this.technicalDetail = options.technicalDetail;
  }
}

async function postPaymentJson<T extends Record<string, unknown>>(
  endpoint: string,
  payload: unknown,
  fallbackError: string
): Promise<T> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new PaymentApiError('Debes iniciar sesión para continuar con el pago.', {
      status: 401,
      stage: 'server_validation',
      technicalDetail: 'auth.currentUser is null (sesión Firebase no iniciada)',
    });
  }

  let idToken = '';
  try {
    idToken = await currentUser.getIdToken();
  } catch (tokenErr) {
    const msg = tokenErr instanceof Error ? tokenErr.message : String(tokenErr);
    console.error(`[Payment] Error obteniendo token Firebase para ${endpoint}:`, tokenErr);
    throw new PaymentApiError('No se pudo verificar tu sesión Firebase.', {
      status: 401,
      stage: 'server_validation',
      technicalDetail: `getIdToken() falló: ${msg}`,
    });
  }

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
  } catch (netErr) {
    const msg = netErr instanceof Error ? netErr.message : String(netErr);
    console.error(`[Payment] Error de red llamando a ${endpoint}:`, netErr);
    throw new PaymentApiError(`No se pudo procesar el pago: [Error de red hacia ${endpoint}: ${msg}]`, {
      stage: 'network',
      technicalDetail: `Fetch fallido hacia ${endpoint}: ${msg}`,
    });
  }

  const contentType = res.headers.get('content-type') || '';
  const rawText = await res.text().catch(() => '');
  let parsed: Record<string, unknown> | null = null;
  if (rawText.trim()) {
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }

  if (!parsed) {
    const isHtml = /^\s*</.test(rawText) || contentType.includes('text/html');
    const preview = rawText.replace(/\s+/g, ' ').trim().slice(0, 160);
    const technicalDetail = isHtml
      ? `HTTP ${res.status} (${contentType || 'text/html'}): ${endpoint} devolvió HTML en lugar de JSON. Verifica las Serverless Functions /api en Vercel. Fragmento: "${preview}"`
      : `HTTP ${res.status} (${contentType || 'sin content-type'}): Respuesta no JSON desde ${endpoint}: "${preview || 'vacía'}"`;
    console.error(`[Payment] Respuesta no JSON desde ${endpoint}:`, technicalDetail);
    throw new PaymentApiError(`No se pudo procesar el pago: [${technicalDetail}]`, {
      status: res.status,
      stage: 'server_validation',
      technicalDetail,
    });
  }

  if (!res.ok) {
    const serverError =
      typeof parsed.error === 'string' && parsed.error.trim()
        ? parsed.error.trim()
        : `${fallbackError} · JSON=${JSON.stringify(parsed)}`;
    const serverDetails =
      typeof parsed.details === 'string' && parsed.details.trim()
        ? parsed.details.trim()
        : typeof parsed.stack === 'string' && parsed.stack.trim()
          ? parsed.stack.split('\n').slice(0, 2).join(' ')
          : '';
    const technicalDetail = `HTTP ${res.status} en ${endpoint}: ${serverError}${
      serverDetails ? ` (${serverDetails})` : ''
    }`;
    console.error(`[Payment] Error HTTP ${res.status} desde ${endpoint}:`, parsed);
    throw new PaymentApiError(`No se pudo procesar el pago: [${technicalDetail}]`, {
      status: res.status,
      stage: 'server_validation',
      technicalDetail,
    });
  }

  return parsed as T;
}

export async function fetchStripeTaxPreview(payload: {
  section: PaidPublicationSection;
  billingDetails?: StripeBillingDetails;
}): Promise<StripeTaxBreakdown> {
  const data = await postPaymentJson<Partial<StripeTaxBreakdown>>(
    '/api/payments/stripe/tax-preview',
    payload,
    'No se pudo calcular el desglose de IVA.'
  );
  if (typeof data.amountEur !== 'number') {
    throw new PaymentApiError(
      `No se pudo procesar el pago: [Respuesta fiscal incompleta en /api/payments/stripe/tax-preview: ${JSON.stringify(data)}]`,
      {
        stage: 'server_validation',
        technicalDetail: 'amountEur ausente en /api/payments/stripe/tax-preview',
      }
    );
  }
  return {
    currency: 'EUR',
    amountEur: data.amountEur,
    subtotalEur: Number(data.subtotalEur ?? data.amountEur),
    taxAmountEur: Number(data.taxAmountEur ?? 0),
    taxRatePercent: Number(data.taxRatePercent ?? 21),
    taxBehavior: 'inclusive',
    taxCountry: data.taxCountry || 'ES',
    stripeCalculationId: data.stripeCalculationId ?? null,
    taxSource: data.taxSource || 'es_iva_inclusive',
  };
}

export async function createStripePublicationIntent(payload: {
  section: PaidPublicationSection;
  listingId: string;
  billingDetails?: StripeBillingDetails;
  attemptId?: string;
}): Promise<
  StripeTaxBreakdown & {
    freeTariff: boolean;
    clientSecret?: string | null;
    paymentIntentId?: string;
  }
> {
  const data = await postPaymentJson<
    Partial<StripeTaxBreakdown> & {
      freeTariff?: boolean;
      clientSecret?: string | null;
      paymentIntentId?: string;
    }
  >(
    '/api/payments/stripe/create-payment-intent',
    payload,
    'No se pudo inicializar el pago seguro con Stripe.'
  );
  return {
    freeTariff: Boolean(data.freeTariff),
    clientSecret: data.clientSecret ?? null,
    paymentIntentId: data.paymentIntentId,
    currency: 'EUR',
    amountEur: Number(data.amountEur ?? 0),
    subtotalEur: Number(data.subtotalEur ?? 0),
    taxAmountEur: Number(data.taxAmountEur ?? 0),
    taxRatePercent: Number(data.taxRatePercent ?? 21),
    taxBehavior: 'inclusive',
    taxCountry: data.taxCountry || 'ES',
    stripeCalculationId: data.stripeCalculationId ?? null,
    taxSource: data.taxSource || 'es_iva_inclusive',
  };
}

export async function confirmStripePublicationPayment(payload: {
  section: PaidPublicationSection;
  listingId: string;
  paymentIntentId: string;
}): Promise<ConfirmedPublicationPaymentResult> {
  const data = await postPaymentJson<Partial<ConfirmedPublicationPaymentResult>>(
    '/api/payments/stripe/confirm-listing',
    payload,
    'Error confirmando la activación tras el pago.'
  );
  if (!data.success) {
    throw new PaymentApiError(
      `No se pudo procesar el pago: [El servidor devolvió success=false en /api/payments/stripe/confirm-listing: ${JSON.stringify(data)}]`,
      {
        stage: 'server_validation',
        technicalDetail: 'success=false en /api/payments/stripe/confirm-listing',
      }
    );
  }
  return {
    success: true,
    transactionId: data.transactionId,
    alreadyActive: Boolean(data.alreadyActive),
    listingId: data.listingId || payload.listingId,
    section: data.section || payload.section,
    status: 'active',
    amountEur: Number(data.amountEur ?? 0),
    subtotalEur: typeof data.subtotalEur === 'number' ? data.subtotalEur : undefined,
    taxAmountEur: typeof data.taxAmountEur === 'number' ? data.taxAmountEur : undefined,
    taxRatePercent: typeof data.taxRatePercent === 'number' ? data.taxRatePercent : undefined,
    taxCountry: data.taxCountry,
    currency: 'EUR',
    environment: data.environment === 'PRODUCTION' ? 'PRODUCTION' : 'TEST',
    gateway: data.gateway || 'stripe',
    gatewayTransactionId: data.gatewayTransactionId || payload.paymentIntentId,
  };
}

export async function processPublicationGooglePay(payload: {
  section: PaidPublicationSection;
  listingId: string;
  amount: number;
  totalPrice?: string;
  mode: 'TEST' | 'PRODUCTION';
  paymentMethod: 'google_pay' | 'card_fallback';
  paymentData?: unknown;
  fallbackCardLast4?: string;
  expectedAmountCents?: number;
  expectedAmountEur?: number;
  simulatedTest?: boolean;
  googlePaySdkError?: string;
  billingDetails?: StripeBillingDetails;
}): Promise<ConfirmedPublicationPaymentResult> {
  const data = await postPaymentJson<
    Partial<ConfirmedPublicationPaymentResult> & { mode?: string }
  >(
    '/api/payments/google-pay',
    payload,
    'Error validando el pago en /api/payments/google-pay'
  );

  if (!data.success || !data.transactionId) {
    throw new PaymentApiError(
      `No se pudo procesar el pago: [Respuesta incompleta en /api/payments/google-pay: ${JSON.stringify(data)}]`,
      {
        stage: 'server_validation',
        technicalDetail: `Respuesta incompleta en /api/payments/google-pay: ${JSON.stringify(data)}`,
      }
    );
  }

  return {
    success: true,
    transactionId: data.transactionId,
    listingId: data.listingId || payload.listingId,
    section: data.section || payload.section,
    status: 'active',
    amountEur: Number(data.amountEur ?? payload.amount ?? 0),
    subtotalEur: typeof data.subtotalEur === 'number' ? data.subtotalEur : undefined,
    taxAmountEur: typeof data.taxAmountEur === 'number' ? data.taxAmountEur : undefined,
    taxRatePercent: typeof data.taxRatePercent === 'number' ? data.taxRatePercent : undefined,
    taxCountry: data.taxCountry,
    currency: 'EUR',
    environment:
      data.environment === 'PRODUCTION' || data.mode === 'PRODUCTION' ? 'PRODUCTION' : 'TEST',
    gateway: data.gateway || 'google-pay',
    gatewayTransactionId: data.gatewayTransactionId || data.transactionId,
  };
}

// =========================================================================
// FIESTAS UNIVERSITARIAS (APPROVAL, STRIPE CHECKOUT & CLICK ANALYTICS)
// =========================================================================
const CLICKED_FIESTAS_STORAGE_KEY = 'unilife_clicked_fiestas';

export function sanitizeExternalHttpUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    throw new Error('Introduce el enlace externo de venta de entradas (ej. Fourvenues o Enterticket).');
  }
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new Error('El enlace de entradas no tiene un formato de URL válido.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Solo se permiten enlaces web seguros (http:// o https://).');
  }
  return parsed.toString().slice(0, 600);
}

export function getSafeExternalHref(rawUrl: string | undefined): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function fiestaTimestampMs(f: FiestaUniversitaria): number {
  const ts = f.fechaCreacion as { toMillis?: () => number; seconds?: number } | number | undefined;
  if (typeof ts === 'number') return ts;
  if (ts && typeof ts.toMillis === 'function') return ts.toMillis();
  if (ts && typeof ts.seconds === 'number') return ts.seconds * 1000;
  const match = /^fiesta-(\d+)/.exec(f.id);
  return match ? Number(match[1]) : 0;
}

export function subscribeFiestasUniversitarias(
  options: { uid?: string | null; isModerator: boolean; isBusiness: boolean },
  onData: (fiestas: FiestaUniversitaria[]) => void
): Unsubscribe {
  const colRef = collection(db, 'fiestasUniversitarias');

  if (options.isModerator && options.uid) {
    return onSnapshot(
      colRef,
      (snapshot) => {
        const list: FiestaUniversitaria[] = [];
        snapshot.forEach((d) => {
          const data = d.data() as FiestaUniversitaria;
          list.push({ ...data, id: data.id || d.id });
        });
        list.sort((a, b) => fiestaTimestampMs(b) - fiestaTimestampMs(a));
        onData(list);
      },
      () => {
        onData([]);
      }
    );
  }

  let publicList: FiestaUniversitaria[] = [];
  let ownList: FiestaUniversitaria[] = [];

  const emitMerged = () => {
    const byId = new Map<string, FiestaUniversitaria>();
    for (const item of publicList) byId.set(item.id, item);
    for (const item of ownList) byId.set(item.id, item);
    const merged = Array.from(byId.values()).sort(
      (a, b) => fiestaTimestampMs(b) - fiestaTimestampMs(a)
    );
    onData(merged);
  };

  const unsubs: Unsubscribe[] = [];
  unsubs.push(
    onSnapshot(
      query(colRef, where('estado', '==', 'publicada')),
      (snapshot) => {
        const next: FiestaUniversitaria[] = [];
        snapshot.forEach((d) => {
          const data = d.data() as FiestaUniversitaria;
          next.push({ ...data, id: data.id || d.id });
        });
        publicList = next;
        emitMerged();
      },
      () => {
        publicList = [];
        emitMerged();
      }
    )
  );

  if (options.uid) {
    unsubs.push(
      onSnapshot(
        query(colRef, where('creadorId', '==', options.uid)),
        (snapshot) => {
          const next: FiestaUniversitaria[] = [];
          snapshot.forEach((d) => {
            const data = d.data() as FiestaUniversitaria;
            next.push({ ...data, id: data.id || d.id });
          });
          ownList = next;
          emitMerged();
        },
        () => {
          ownList = [];
          emitMerged();
        }
      )
    );
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function createFiestaUniversitaria(payload: {
  titulo: string;
  discoteca: string;
  fecha: string;
  imagenUrl: string;
  ticketUrl: string;
  creadorId: string;
  creadorNombre?: string;
  creadorRol: FiestaCreadorRol;
  tasaAplicada?: number;
  puntosEntrada?: number;
}): Promise<{ id: string; estado: FiestaEstado }> {
  const cleanTitulo = payload.titulo.trim().slice(0, 120);
  const cleanDiscoteca = payload.discoteca.trim().slice(0, 100);
  const cleanFecha = payload.fecha.trim().slice(0, 60);
  if (cleanTitulo.length < 3) {
    throw new Error('Escribe el título del evento o fiesta (mínimo 3 caracteres).');
  }
  if (cleanDiscoteca.length < 2) {
    throw new Error('Indica el nombre de la discoteca o local.');
  }
  if (!cleanFecha) {
    throw new Error('Selecciona la fecha y hora de la fiesta.');
  }

  const safeTicketUrl = sanitizeExternalHttpUrl(payload.ticketUrl);
  let resolvedPosterUrl = '';
  if (payload.imagenUrl?.trim()) {
    const uploaded = await uploadPhotoSmart('fiestas', payload.creadorId, payload.imagenUrl);
    if (uploaded) resolvedPosterUrl = uploaded.slice(0, 160000);
  }
  if (!resolvedPosterUrl) {
    throw new Error('Añade el cartel promocional de la fiesta (sube una imagen o URL).');
  }

  const isModerator = payload.creadorRol === 'moderador';
  const estado: FiestaEstado = isModerator ? 'publicada' : 'pendiente_revision';
  const tasaAplicada = isModerator ? 0 : sanitizeEurFee(payload.tasaAplicada, 19.99);
  const id = `fiesta-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const docData: Record<string, unknown> = {
    id,
    titulo: cleanTitulo,
    discoteca: cleanDiscoteca,
    fecha: cleanFecha,
    imagenUrl: resolvedPosterUrl,
    ticketUrl: safeTicketUrl,
    creadorId: payload.creadorId,
    creadorRol: payload.creadorRol,
    estado,
    tasaAplicada,
    tasaPagada: isModerator,
    puntosEntrada: sanitizeTicketPurchasePoints(payload.puntosEntrada, DEFAULT_TICKET_PURCHASE_POINTS),
    contadorClics: 0,
    fechaCreacion: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (payload.creadorNombre?.trim()) {
    docData.creadorNombre = payload.creadorNombre.trim().slice(0, 100);
  }

  try {
    if (!isModerator) {
      const batch = writeBatch(db);
      const notifId = `mn-req-fiestas-${id}`.slice(0, 120);
      const bizLabel = (payload.creadorNombre?.trim() || cleanDiscoteca).slice(0, 80);
      batch.set(doc(db, 'fiestasUniversitarias', id), docData);
      batch.set(
        doc(db, 'moderatorNotifications', notifId),
        buildModeratorNotificationData({
          id: notifId,
          type: 'publication_request',
          section: 'fiestas',
          targetId: id,
          targetTitle: cleanTitulo,
          actorUid: payload.creadorId,
          businessName: bizLabel,
          amountEur: tasaAplicada,
          targetStatus: 'pendiente_revision',
          message: `${bizLabel} ha enviado la fiesta «${cleanTitulo}» a revisión (${tasaAplicada.toFixed(2)} €).`,
        })
      );
      await batch.commit();
    } else {
      await setDoc(doc(db, 'fiestasUniversitarias', id), docData);
      triggerTopicPushNotification('fiestas', id);
    }
    return { id, estado };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `fiestasUniversitarias/${id}`);
  }
}

export async function moderateFiestaUniversitaria(params: {
  fiestaId: string;
  action: 'aprobar' | 'rechazar' | 'ocultar' | 'republicar';
  tasaAplicada?: number;
  motivoRechazo?: string;
  moderatorUid?: string;
  targetTitle?: string;
  businessName?: string;
}): Promise<void> {
  const docRef = doc(db, 'fiestasUniversitarias', params.fiestaId);
  const patch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (params.action === 'aprobar') {
    patch.estado = 'aprobada_pendiente_pago';
    patch.tasaAplicada = sanitizeEurFee(params.tasaAplicada, 19.99);
    patch.motivoRechazo = deleteField();
  } else if (params.action === 'rechazar') {
    patch.estado = 'rechazada';
    if (params.motivoRechazo?.trim()) {
      patch.motivoRechazo = params.motivoRechazo.trim().slice(0, 300);
    }
  } else if (params.action === 'ocultar') {
    patch.estado = 'rechazada';
    patch.motivoRechazo = params.motivoRechazo?.trim().slice(0, 300) || 'Oculta por moderación';
  } else {
    patch.estado = 'publicada';
    patch.motivoRechazo = deleteField();
  }

  try {
    if (params.moderatorUid) {
      const batch = writeBatch(db);
      const label = (params.targetTitle || params.fiestaId).slice(0, 120);
      const isApprove = params.action === 'aprobar' || params.action === 'republicar';
      const notifId = `mn-${isApprove ? 'ok' : 'rej'}-fiestas-${params.fiestaId}-${Date.now()}`.slice(0, 120);
      const targetStatus: ModeratorNotification['targetStatus'] =
        params.action === 'aprobar'
          ? 'aprobada_pendiente_pago'
          : params.action === 'republicar'
          ? 'publicada'
          : 'rechazada';
      const fee = sanitizeEurFee(params.tasaAplicada, 19.99);
      const msg =
        params.action === 'aprobar'
          ? `Fiesta «${label}» aprobada (pago Stripe habilitado por ${fee.toFixed(2)} €).`
          : params.action === 'republicar'
          ? `Fiesta «${label}» republicada en Inicio.`
          : params.action === 'ocultar'
          ? `Fiesta «${label}» ocultada de Inicio.`
          : `Fiesta «${label}» rechazada por moderación.`;
      batch.update(docRef, patch);
      batch.set(
        doc(db, 'moderatorNotifications', notifId),
        buildModeratorNotificationData({
          id: notifId,
          type: isApprove ? 'publication_approved' : 'publication_rejected',
          section: 'fiestas',
          targetId: params.fiestaId,
          targetTitle: label,
          actorUid: params.moderatorUid,
          businessName: params.businessName,
          amountEur: params.action === 'aprobar' ? fee : undefined,
          targetStatus,
          message: msg,
        })
      );
      await batch.commit();
    } else {
      await updateDoc(docRef, patch);
    }
    if (params.action === 'republicar') {
      triggerTopicPushNotification('fiestas', params.fiestaId);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `fiestasUniversitarias/${params.fiestaId}`);
  }
}

export async function updateFiestaTicketPoints(
  fiestaId: string,
  rawPoints: number | string
): Promise<number> {
  const numeric = typeof rawPoints === 'string' ? Number(rawPoints.trim().replace(',', '.')) : Number(rawPoints);
  if (!Number.isFinite(numeric) || !Number.isInteger(numeric)) {
    throw new Error('Introduce un número entero de puntos válido (entre 0 y 1000).');
  }
  if (numeric < 0 || numeric > 1000) {
    throw new Error('Los puntos por entrada deben estar entre 0 y 1000.');
  }
  const safePoints = Math.round(numeric);
  try {
    await updateDoc(doc(db, 'fiestasUniversitarias', fiestaId), {
      puntosEntrada: safePoints,
      updatedAt: serverTimestamp(),
    });
    return safePoints;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `fiestasUniversitarias/${fiestaId}`);
  }
}

async function computeTicketPurchaseId(fiestaId: string, normalizedOrderId: string): Promise<string> {
  const raw = `${fiestaId}:${normalizedOrderId.toLowerCase()}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(raw);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `tp-${hex.slice(0, 32)}`;
  }
  let h = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `tp-${(h >>> 0).toString(16)}-${fiestaId.slice(-8)}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export async function confirmTicketPurchase(params: {
  fiestaId: string;
  orderId: string;
  userId: string;
  moderatorUid: string;
}): Promise<{
  alreadyProcessed: boolean;
  purchaseId: string;
  puntosAplicados: number;
  fiestaTitulo: string;
  userName: string;
}> {
  const cleanFiestaId = params.fiestaId.trim();
  const cleanOrderId = params.orderId.trim().slice(0, 120);
  const cleanUserId = params.userId.trim();

  if (!cleanFiestaId) throw new Error('Selecciona una fiesta o pub.');
  if (!cleanUserId) throw new Error('Selecciona al estudiante que compró la entrada.');
  if (cleanOrderId.length < 3) {
    throw new Error('Introduce el identificador de compra o pedido (mínimo 3 caracteres).');
  }

  // Try server-side Admin SDK atomic transaction first
  if (auth.currentUser) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch('/api/fiestas/confirm-ticket-purchase', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          fiestaId: cleanFiestaId,
          orderId: cleanOrderId,
          userId: cleanUserId,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        fallbackRequired?: boolean;
        alreadyProcessed?: boolean;
        purchaseId?: string;
        puntosAplicados?: number;
        fiestaTitulo?: string;
        userName?: string;
        error?: string;
      };
      if (res.ok && json.success) {
        return {
          alreadyProcessed: json.alreadyProcessed === true,
          purchaseId: json.purchaseId || '',
          puntosAplicados: sanitizeTicketPurchasePoints(json.puntosAplicados, 0),
          fiestaTitulo: json.fiestaTitulo || '',
          userName: json.userName || '',
        };
      }
      if (!json.fallbackRequired && res.status !== 503) {
        throw new Error(json.error || 'No se pudo confirmar la compra de entrada.');
      }
    } catch (err) {
      if (err instanceof Error && !err.message.includes('fetch') && !err.message.includes('administración')) {
        throw err;
      }
    }
  }

  // Fallback for Preview when FIREBASE_SERVICE_ACCOUNT_JSON is not yet set:
  // Executes the exact same deterministic-ID idempotent transaction as authenticated moderator.
  const purchaseId = await computeTicketPurchaseId(cleanFiestaId, cleanOrderId);
  const purchaseRef = doc(db, 'ticketPurchases', purchaseId);
  const fiestaRef = doc(db, 'fiestasUniversitarias', cleanFiestaId);
  const userRef = doc(db, 'users', cleanUserId);
  const lbRef = doc(db, 'leaderboard', cleanUserId);

  try {
    return await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(purchaseRef);
      if (existingSnap.exists()) {
        const d = existingSnap.data();
        return {
          alreadyProcessed: true,
          purchaseId,
          puntosAplicados: sanitizeTicketPurchasePoints(d.puntosAplicados, 0),
          fiestaTitulo: String(d.fiestaTitulo || ''),
          userName: String(d.userName || ''),
        };
      }

      const [fiestaSnap, userSnap, lbSnap] = await Promise.all([
        tx.get(fiestaRef),
        tx.get(userRef),
        tx.get(lbRef),
      ]);

      if (!fiestaSnap.exists()) {
        throw new Error('No se encontró la fiesta o pub seleccionado.');
      }
      if (!userSnap.exists()) {
        throw new Error('No se encontró la cuenta del estudiante.');
      }

      const fData = fiestaSnap.data();
      const uData = userSnap.data();
      if (uData.role === 'business') {
        throw new Error('Los puntos por compra de entrada solo aplican a estudiantes.');
      }

      const puntosAplicados = sanitizeTicketPurchasePoints(
        fData.puntosEntrada,
        DEFAULT_TICKET_PURCHASE_POINTS
      );
      const fiestaTitulo = String(fData.titulo || 'Fiesta universitaria').slice(0, 140);
      const discoteca = String(fData.discoteca || 'Campus Algeciras').slice(0, 120);
      const userName = String(uData.name || 'Estudiante').slice(0, 80);
      const faculty = String(uData.faculty || 'Campus Bahía de Algeciras').slice(0, 120);
      const prevCredits = Number.isFinite(Number(uData.credits))
        ? Math.max(0, Math.round(Number(uData.credits)))
        : 0;
      const nextCredits = Math.min(100000, prevCredits + puntosAplicados);

      tx.set(purchaseRef, {
        id: purchaseId,
        fiestaId: cleanFiestaId,
        fiestaTitulo,
        discoteca,
        orderId: cleanOrderId,
        userId: cleanUserId,
        userName,
        puntosAplicados,
        status: 'confirmed',
        source: 'moderator_confirmed',
        confirmedByUid: params.moderatorUid,
        createdAt: serverTimestamp(),
      });

      if (puntosAplicados > 0) {
        tx.update(userRef, {
          credits: nextCredits,
          updatedAt: serverTimestamp(),
        });

        if (lbSnap.exists()) {
          tx.update(lbRef, {
            credits: nextCredits,
            updatedAt: serverTimestamp(),
          });
        } else if (uData.isBanned !== true) {
          const lbDoc: Record<string, unknown> = {
            uid: cleanUserId,
            name: userName.length >= 2 ? userName : 'Estudiante',
            faculty: faculty.length >= 2 ? faculty : 'Campus Bahía de Algeciras',
            credits: nextCredits,
            status: 'active',
            updatedAt: serverTimestamp(),
          };
          if (typeof uData.careerStartAcademicYear === 'number') {
            lbDoc.careerStartAcademicYear = uData.careerStartAcademicYear;
          }
          tx.set(lbRef, lbDoc);
        }
      }

      return {
        alreadyProcessed: false,
        purchaseId,
        puntosAplicados,
        fiestaTitulo,
        userName,
      };
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('PERMISSION_DENIED')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `ticketPurchases/${purchaseId}`);
  }
}

export function subscribeTicketPurchases(
  onData: (items: TicketPurchaseRecord[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'ticketPurchases'),
    (snapshot) => {
      const list: TicketPurchaseRecord[] = [];
      snapshot.forEach((d) => list.push(d.data() as TicketPurchaseRecord));
      list.sort((a, b) => {
        const toMs = (v: unknown) => {
          const obj = v as { toMillis?: () => number; seconds?: number } | number | undefined;
          if (typeof obj === 'number') return obj;
          if (obj && typeof obj.toMillis === 'function') return obj.toMillis();
          if (obj && typeof obj.seconds === 'number') return obj.seconds * 1000;
          return 0;
        };
        return toMs(b.createdAt) - toMs(a.createdAt);
      });
      onData(list);
    },
    (err) => {
      onData([]);
      if (onError) onError(err);
    }
  );
}

export function subscribeUserTicketPurchases(
  userId: string,
  onData: (items: TicketPurchaseRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'ticketPurchases'), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: TicketPurchaseRecord[] = [];
      snapshot.forEach((d) => list.push(d.data() as TicketPurchaseRecord));
      onData(list);
    },
    () => {
      onData([]);
    }
  );
}

export async function deleteFiestaUniversitaria(fiestaId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'fiestasUniversitarias', fiestaId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `fiestasUniversitarias/${fiestaId}`);
  }
}

export function hasClickedFiestaInBrowser(fiestaId: string): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const raw = localStorage.getItem(CLICKED_FIESTAS_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.includes(fiestaId);
  } catch {
    return false;
  }
}

function markFiestaClickedInBrowser(fiestaId: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem(CLICKED_FIESTAS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const list: string[] = Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    if (!list.includes(fiestaId)) {
      list.push(fiestaId);
      localStorage.setItem(CLICKED_FIESTAS_STORAGE_KEY, JSON.stringify(list.slice(-150)));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export async function trackFiestaTicketClick(fiestaId: string): Promise<boolean> {
  if (!fiestaId || hasClickedFiestaInBrowser(fiestaId)) {
    return false;
  }
  markFiestaClickedInBrowser(fiestaId);
  if (!auth.currentUser) {
    return false;
  }
  try {
    await updateDoc(doc(db, 'fiestasUniversitarias', fiestaId), {
      contadorClics: increment(1),
    });
    return true;
  } catch {
    return false;
  }
}

export interface FiestaCheckoutCreateResult {
  success: boolean;
  fiestaId?: string;
  sessionId?: string;
  url?: string | null;
  status?: FiestaEstado;
  alreadyPublished?: boolean;
  freeTariff?: boolean;
  simulatedTest?: boolean;
  stripeNotConfigured?: boolean;
  canSimulateTest?: boolean;
  paymentMode?: 'elements' | 'checkout';
  paymentIntentId?: string;
  clientSecret?: string;
  currency?: string;
  mode?: 'TEST' | 'PRODUCTION';
  amountEur?: number;
  error?: string;
}

export async function createFiestaStripeCheckoutSession(payload: {
  fiestaId: string;
  paymentMode?: 'elements' | 'checkout';
  attemptKey?: string;
  simulateTestCheckout?: boolean;
}): Promise<FiestaCheckoutCreateResult> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Debes iniciar sesión para continuar con el pago en Stripe.');
  }
  const idToken = await currentUser.getIdToken();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const res = await fetch('/api/payments/stripe/create-fiesta-checkout', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      fiestaId: payload.fiestaId,
      origin,
      ...(payload.paymentMode ? { paymentMode: payload.paymentMode } : {}),
      ...(payload.attemptKey ? { attemptKey: payload.attemptKey } : {}),
      ...(payload.simulateTestCheckout ? { simulateTestCheckout: true } : {}),
    }),
  });

  const rawText = await res.text().catch(() => '');
  let parsed: FiestaCheckoutCreateResult | null = null;
  try {
    parsed = rawText.trim() ? (JSON.parse(rawText) as FiestaCheckoutCreateResult) : null;
  } catch {
    parsed = null;
  }

  if (!parsed) {
    throw new Error(
      `Respuesta inesperada del servidor al iniciar Stripe (HTTP ${res.status}).`
    );
  }

  if (parsed.stripeNotConfigured) {
    return parsed;
  }

  if (!res.ok || !parsed.success) {
    throw new Error(parsed.error || `Error iniciando pago Stripe (HTTP ${res.status}).`);
  }

  return parsed;
}

export async function verifyFiestaStripeCheckout(payload: {
  fiestaId: string;
  sessionId?: string;
  paymentIntentId?: string;
}): Promise<{
  success: true;
  fiestaId: string;
  status: 'publicada';
  stripeSessionId?: string;
  amountEur?: number;
}> {
  const data = await postPaymentJson<{
    success: true;
    fiestaId: string;
    status: 'publicada';
    stripeSessionId?: string;
    amountEur?: number;
  }>(
    '/api/payments/stripe/verify-fiesta-checkout',
    payload,
    'No se pudo verificar el pago de Stripe.'
  );
  return data;
}

// ============================================================================
// 3D AVATAR, UNLOCKABLE GESTURES & FIESTA SOCIAL COMMENTS
// ============================================================================

export function subscribeUserAvatar(
  uid: string | null | undefined,
  onData: (avatar: AvatarUsuario | null) => void
): Unsubscribe {
  if (!uid) {
    onData(null);
    return () => undefined;
  }
  return onSnapshot(
    doc(db, 'avatars', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as Partial<AvatarUsuario>;
      onData({
        usuarioId: data.usuarioId || uid,
        avatarConfig: normalizeAvatarConfig(data.avatarConfig),
        puntosUnilife: Math.max(0, Math.round(Number(data.puntosUnilife) || 0)),
        updatedAt: data.updatedAt,
      });
    },
    () => {
      onData(null);
    }
  );
}

export function subscribeAllAvatars(
  enabled: boolean,
  onData: (avatarMap: Record<string, AvatarUsuario>) => void
): Unsubscribe {
  if (!enabled) {
    onData({});
    return () => undefined;
  }
  return onSnapshot(
    collection(db, 'avatars'),
    (snap) => {
      const next: Record<string, AvatarUsuario> = {};
      snap.forEach((d) => {
        const data = d.data() as Partial<AvatarUsuario>;
        const usuarioId = data.usuarioId || d.id;
        next[usuarioId] = {
          usuarioId,
          avatarConfig: normalizeAvatarConfig(data.avatarConfig),
          puntosUnilife: Math.max(0, Math.round(Number(data.puntosUnilife) || 0)),
          updatedAt: data.updatedAt,
        };
      });
      onData(next);
    },
    () => {
      onData({});
    }
  );
}

export function subscribeUnlockedGestures(
  uid: string | null | undefined,
  onData: (unlocks: GestoDesbloqueado[]) => void
): Unsubscribe {
  if (!uid) {
    onData([]);
    return () => undefined;
  }
  return onSnapshot(
    query(collection(db, 'gestosDesbloqueados'), where('usuarioId', '==', uid)),
    (snap) => {
      const items: GestoDesbloqueado[] = [];
      snap.forEach((d) => {
        const data = d.data() as GestoDesbloqueado;
        items.push({ ...data, id: data.id || d.id });
      });
      onData(items);
    },
    () => {
      onData([]);
    }
  );
}

export async function saveUserAvatarConfig(
  uid: string,
  rawConfig: AvatarConfig,
  puntosUnilife: number
): Promise<AvatarConfig> {
  const normalized = normalizeAvatarConfig(rawConfig);
  const safePoints = Math.min(100000, Math.max(0, Math.round(Number(puntosUnilife) || 0)));

  // Client-side guard before server/Firestore validation
  if (!isAvatarCharacterUnlocked(normalized.characterId, safePoints)) {
    throw new Error('Ese personaje está bloqueado para tu nivel de reputación actual.');
  }
  if ((normalized.coronaDorada || normalized.peanaDorada) && !isGoldenCrownUnlocked(safePoints)) {
    throw new Error('La corona dorada y peana dorada se desbloquean en el nivel Mito de Algeciras (10.000 pts).');
  }

  const cleanConfig = sanitizeAvatarConfigForCredits(normalized, safePoints);

  // Authoritative server validation (/api/avatar/equipar)
  const currentUser = auth.currentUser;
  if (currentUser && currentUser.uid === uid) {
    try {
      const idToken = await currentUser.getIdToken();
      const res = await fetch('/api/avatar/equipar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          characterId: cleanConfig.characterId,
          coronaDorada: Boolean(cleanConfig.coronaDorada),
          peanaDorada: Boolean(cleanConfig.peanaDorada),
          avatarConfig: cleanConfig,
        }),
      });

      const payload = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        code?: string;
        avatarConfig?: Partial<AvatarConfig>;
      } | null;

      if (res.ok && payload?.success) {
        return normalizeAvatarConfig(payload.avatarConfig || cleanConfig);
      }

      // Hard reject security/authorization denials — never fall back to client write!
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        throw new Error(
          payload?.error || 'El servidor ha rechazado este avatar por nivel insuficiente.'
        );
      }
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('bloqueado') ||
          err.message.includes('rechazado') ||
          err.message.includes('nivel') ||
          err.message.includes('suspendida') ||
          err.message.includes('no válido'))
      ) {
        throw err;
      }
      // Network/API unavailable (e.g. static preview): fall through to Firestore Rules-protected write
    }
  }

  try {
    await setDoc(doc(db, 'avatars', uid), {
      usuarioId: uid,
      avatarConfig: cleanConfig,
      puntosUnilife: safePoints,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `avatars/${uid}`);
  }
  try {
    await updateDoc(doc(db, 'users', uid), {
      avatarConfig: cleanConfig,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal: avatars/{uid} is authoritative; Firestore rules still validate both
  }
  try {
    await updateDoc(doc(db, 'leaderboard', uid), {
      avatarCharacterId: cleanConfig.characterId,
      coronaDorada: Boolean(cleanConfig.coronaDorada && isGoldenCrownUnlocked(safePoints)),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if user has no leaderboard entry yet
  }
  return cleanConfig;
}

export interface UnlockGestureResult {
  success: boolean;
  alreadyUnlocked?: boolean;
  insufficientPoints?: boolean;
  gestoId: AvatarGestureId;
  unlockId?: string;
  costePuntos?: number;
  puntosUnilife?: number;
  puntosActuales?: number;
  puntosFaltantes?: number;
  fechaDesbloqueo?: string;
  error?: string;
}

export async function unlockAvatarGesture(
  gestoId: AvatarGestureId
): Promise<UnlockGestureResult> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Inicia sesión con tu cuenta universitaria para desbloquear gestos.');
  }
  const idToken = await currentUser.getIdToken();
  const res = await fetch('/api/avatar/desbloquear-gesto', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ gestoId }),
  });

  const rawText = await res.text().catch(() => '');
  let parsed: UnlockGestureResult | null = null;
  try {
    parsed = rawText.trim() ? (JSON.parse(rawText) as UnlockGestureResult) : null;
  } catch {
    parsed = null;
  }

  if (!parsed) {
    throw new Error(
      `Respuesta no válida del servidor al desbloquear gesto (HTTP ${res.status}).`
    );
  }

  if (!res.ok && parsed.insufficientPoints) {
    return parsed;
  }

  if (!res.ok || !parsed.success) {
    throw new Error(
      parsed.error || `No se pudo desbloquear el gesto (HTTP ${res.status}).`
    );
  }

  return parsed;
}

function commentTimestampMs(item: FiestaComment): number {
  const ts = item.createdAt as { toMillis?: () => number; seconds?: number } | undefined;
  if (ts && typeof ts.toMillis === 'function') return ts.toMillis();
  if (ts && typeof ts.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

export function subscribeFiestaComments(
  fiestaId: string,
  onData: (comments: FiestaComment[]) => void
): Unsubscribe {
  if (!fiestaId) {
    onData([]);
    return () => undefined;
  }
  return onSnapshot(
    query(
      collection(db, 'fiestasUniversitarias', fiestaId, 'comments'),
      where('status', '==', 'active')
    ),
    (snap) => {
      const list: FiestaComment[] = [];
      snap.forEach((d) => {
        const data = d.data() as FiestaComment;
        list.push({ ...data, id: data.id || d.id });
      });
      list.sort((a, b) => commentTimestampMs(b) - commentTimestampMs(a));
      onData(list);
    },
    () => {
      onData([]);
    }
  );
}

export async function createFiestaComment(
  fiestaId: string,
  payload: {
    userId: string;
    authorName: string;
    authorFaculty?: string;
    avatarConfig?: AvatarConfig;
    equippedGestureId?: AvatarGestureId;
    text: string;
  }
): Promise<string> {
  const cleanText = payload.text.trim().slice(0, 320);
  if (cleanText.length < 2) {
    throw new Error('Escribe un comentario de al menos 2 caracteres.');
  }
  const commentId = `fcmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const cleanAvatar = normalizeAvatarConfig(payload.avatarConfig || DEFAULT_AVATAR_CONFIG);
  const docData: Record<string, unknown> = {
    id: commentId,
    fiestaId,
    userId: payload.userId,
    authorName: payload.authorName.trim().slice(0, 80) || 'Estudiante UCA',
    avatarConfig: cleanAvatar,
    equippedGestureId: payload.equippedGestureId || cleanAvatar.gestoEquipadoId,
    text: cleanText,
    status: 'active',
    createdAt: serverTimestamp(),
  };
  if (payload.authorFaculty?.trim()) {
    docData.authorFaculty = payload.authorFaculty.trim().slice(0, 120);
  }
  try {
    await setDoc(doc(db, 'fiestasUniversitarias', fiestaId, 'comments', commentId), docData);
    return commentId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `fiestasUniversitarias/${fiestaId}/comments/${commentId}`
    );
  }
}

export async function deleteFiestaComment(
  fiestaId: string,
  commentId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'fiestasUniversitarias', fiestaId, 'comments', commentId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `fiestasUniversitarias/${fiestaId}/comments/${commentId}`
    );
  }
}

// =========================================================================
// REAL-TIME POLLS (MODERATION MANAGEMENT + INICIO ATOMIC VOTING)
// =========================================================================
export function getPollTimestampMillis(raw: unknown): number {
  if (!raw) return 0;
  if (raw instanceof Date) return raw.getTime();
  const ts = raw as { toMillis?: () => number; seconds?: number };
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  return 0;
}

export function isPollExpired(poll: Pick<Poll, 'expiresAt'>, nowMs: number = Date.now()): boolean {
  if (!poll.expiresAt) return false;
  const expMs = getPollTimestampMillis(poll.expiresAt);
  return expMs > 0 && expMs <= nowMs;
}

function normalizePollOptions(raw: unknown): PollOption[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, idx) => {
      const opt = item as Partial<PollOption> | null;
      return {
        id: typeof opt?.id === 'string' && opt.id.trim() ? opt.id.trim().slice(0, 64) : `opt_${idx + 1}`,
        text: typeof opt?.text === 'string' ? opt.text.trim().slice(0, 120) : '',
        votes: Math.max(0, Math.round(Number(opt?.votes) || 0)),
      };
    })
    .filter((opt) => opt.text.length > 0);
}

function mapPollSnapshot(id: string, data: Record<string, unknown>): Poll {
  const options = normalizePollOptions(data.options);
  return {
    id,
    question: typeof data.question === 'string' ? data.question : '',
    options,
    createdAt: data.createdAt,
    expiresAt: data.expiresAt ?? null,
    isActive: Boolean(data.isActive),
    totalVotes: Math.max(0, Math.round(Number(data.totalVotes) || 0)),
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
  };
}

export function subscribePolls(
  onData: (polls: Poll[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'polls'), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Poll[] = [];
      snapshot.forEach((d) => {
        list.push(mapPollSnapshot(d.id, d.data() as Record<string, unknown>));
      });
      onData(list);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeActivePolls(
  onData: (polls: Poll[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'polls'), where('isActive', '==', true), limit(20));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Poll[] = [];
      snapshot.forEach((d) => {
        list.push(mapPollSnapshot(d.id, d.data() as Record<string, unknown>));
      });
      list.sort(
        (a, b) => getPollTimestampMillis(b.createdAt) - getPollTimestampMillis(a.createdAt)
      );
      onData(list);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeUserPollVote(
  pollId: string,
  uid: string,
  onData: (vote: PollVote | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'polls', pollId, 'votes', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as Partial<PollVote>;
      if (typeof data.optionId === 'string' && data.optionId) {
        onData({
          optionId: data.optionId,
          votedAt: data.votedAt,
          ...(data.updatedAt !== undefined ? { updatedAt: data.updatedAt } : {}),
        });
      } else {
        onData(null);
      }
    },
    () => {
      onData(null);
    }
  );
}

export async function createPoll(payload: {
  question: string;
  options: string[];
  expiresAt: Date | null;
  createdBy: string;
}): Promise<string> {
  const cleanQuestion = payload.question.trim().slice(0, 240);
  if (cleanQuestion.length < 3) {
    throw new Error('Escribe una pregunta de al menos 3 caracteres.');
  }
  const cleanTexts = payload.options
    .map((o) => o.trim().slice(0, 120))
    .filter((o) => o.length > 0);
  if (cleanTexts.length < 2 || cleanTexts.length > 6) {
    throw new Error('Debes incluir entre 2 y 6 opciones válidas.');
  }
  const uniqueTexts = new Set(cleanTexts.map((t) => t.toLowerCase()));
  if (uniqueTexts.size !== cleanTexts.length) {
    throw new Error('No repitas opciones idénticas en la encuesta.');
  }
  const pollId = `poll-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const structuredOptions: PollOption[] = cleanTexts.map((text, idx) => ({
    id: `opt_${idx + 1}`,
    text,
    votes: 0,
  }));
  const expiresTimestamp = payload.expiresAt ? Timestamp.fromDate(payload.expiresAt) : null;

  try {
    await setDoc(doc(db, 'polls', pollId), {
      question: cleanQuestion,
      options: structuredOptions,
      createdAt: serverTimestamp(),
      expiresAt: expiresTimestamp,
      isActive: true,
      totalVotes: 0,
      createdBy: payload.createdBy,
    });
    return pollId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `polls/${pollId}`);
  }
}

export async function togglePollActive(pollId: string, isActive: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'polls', pollId), { isActive });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `polls/${pollId}`);
  }
}

export async function deletePoll(pollId: string): Promise<void> {
  try {
    const votesSnap = await getDocs(collection(db, 'polls', pollId, 'votes'));
    if (!votesSnap.empty) {
      const batch = writeBatch(db);
      votesSnap.forEach((v) => batch.delete(v.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'polls', pollId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `polls/${pollId}`);
  }
}

export type PollVoteActionResult = {
  action: 'voted' | 'changed' | 'removed';
  optionId: string | null;
  totalVotes: number;
  options: PollOption[];
};

export async function castPollVote(
  pollId: string,
  uid: string,
  optionId: string | null
): Promise<PollVoteActionResult> {
  const pollRef = doc(db, 'polls', pollId);
  const voteRef = doc(db, 'polls', pollId, 'votes', uid);

  try {
    return await runTransaction(db, async (tx) => {
      const pollSnap = await tx.get(pollRef);
      if (!pollSnap.exists()) {
        throw new Error('POLL_NOT_FOUND');
      }
      const voteSnap = await tx.get(voteRef);
      const pollData = mapPollSnapshot(pollSnap.id, pollSnap.data() as Record<string, unknown>);

      if (!pollData.isActive || isPollExpired(pollData)) {
        throw new Error('POLL_CLOSED');
      }

      const currentTotal = Math.max(0, Math.round(Number(pollData.totalVotes) || 0));

      // Case 1: User has not voted yet
      if (!voteSnap.exists()) {
        if (!optionId) {
          throw new Error('VOTE_NOT_FOUND');
        }
        const hasOption = pollData.options.some((opt) => opt.id === optionId);
        if (!hasOption) {
          throw new Error('INVALID_OPTION');
        }

        const nextOptions = pollData.options.map((opt) =>
          opt.id === optionId
            ? { ...opt, votes: Math.max(0, Math.round(Number(opt.votes) || 0)) + 1 }
            : opt
        );
        const nextTotal = currentTotal + 1;

        tx.set(voteRef, {
          optionId,
          votedAt: serverTimestamp(),
        });
        tx.update(pollRef, {
          options: nextOptions,
          totalVotes: increment(1),
        });

        return {
          action: 'voted',
          optionId,
          totalVotes: nextTotal,
          options: nextOptions,
        };
      }

      const existingVoteData = voteSnap.data() as Partial<PollVote>;
      const previousOptionId =
        typeof existingVoteData.optionId === 'string' ? existingVoteData.optionId : '';

      // Case 3: Withdraw / cancel vote (explicit null OR clicking already-selected option)
      if (optionId === null || optionId === previousOptionId) {
        const nextOptions = pollData.options.map((opt) =>
          opt.id === previousOptionId
            ? { ...opt, votes: Math.max(0, Math.round(Number(opt.votes) || 0) - 1) }
            : opt
        );
        const nextTotal = Math.max(0, currentTotal - 1);

        tx.delete(voteRef);
        tx.update(pollRef, {
          options: nextOptions,
          totalVotes: currentTotal >= 1 ? increment(-1) : 0,
        });

        return {
          action: 'removed',
          optionId: null,
          totalVotes: nextTotal,
          options: nextOptions,
        };
      }

      // Case 2: Switch vote to a different option
      const hasNewOption = pollData.options.some((opt) => opt.id === optionId);
      if (!hasNewOption) {
        throw new Error('INVALID_OPTION');
      }

      const nextOptions = pollData.options.map((opt) => {
        const currentVotes = Math.max(0, Math.round(Number(opt.votes) || 0));
        if (opt.id === previousOptionId) {
          return { ...opt, votes: Math.max(0, currentVotes - 1) };
        }
        if (opt.id === optionId) {
          return { ...opt, votes: currentVotes + 1 };
        }
        return opt;
      });

      tx.update(voteRef, {
        optionId,
        updatedAt: serverTimestamp(),
      });
      tx.update(pollRef, {
        options: nextOptions,
      });

      return {
        action: 'changed',
        optionId,
        totalVotes: currentTotal,
        options: nextOptions,
      };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'POLL_NOT_FOUND' ||
        error.message === 'POLL_CLOSED' ||
        error.message === 'INVALID_OPTION' ||
        error.message === 'VOTE_NOT_FOUND')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `polls/${pollId}/votes/${uid}`);
  }
}

// =============================================================================
// NIGHTLIFE EVENTS & VENUES (DISCOTECAS, BARES Y ENTRADAS EN INICIO)
// =============================================================================

function nightlifeEventMillis(item: NightlifeEvent): number {
  const ts = item.createdAt as { toMillis?: () => number; seconds?: number } | number | undefined;
  if (typeof ts === 'number') return ts;
  if (ts && typeof ts.toMillis === 'function') return ts.toMillis();
  if (ts && typeof ts.seconds === 'number') return ts.seconds * 1000;
  const match = /^nv-(\d+)/.exec(item.id);
  return match ? Number(match[1]) : 0;
}

export function subscribeNightlifeEvents(
  isModerator: boolean,
  onData: (items: NightlifeEvent[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const target = isModerator
    ? collection(db, 'nightlifeEvents')
    : query(collection(db, 'nightlifeEvents'), where('isActive', '==', true));

  return onSnapshot(
    target,
    (snapshot) => {
      const list: NightlifeEvent[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as NightlifeEvent);
      });
      list.sort((a, b) => nightlifeEventMillis(b) - nightlifeEventMillis(a));
      onData(list);
    },
    (error) => {
      onData([]);
      if (onError) onError(error);
    }
  );
}

export interface NightlifeEventPayload {
  venue: string;
  title: string;
  zone?: string;
  priceLabel: string;
  dateLabel: string;
  statusTag?: string;
  description?: string;
  imageUrl?: string;
  ticketUrl?: string;
  isActive?: boolean;
}

function validateNightlifePayload(payload: NightlifeEventPayload) {
  const venue = payload.venue.trim().slice(0, 120);
  const title = payload.title.trim().slice(0, 140);
  const zone = (payload.zone || '').trim().slice(0, 100);
  const priceLabel = payload.priceLabel.trim().slice(0, 80);
  const dateLabel = payload.dateLabel.trim().slice(0, 80);
  const statusTag = (payload.statusTag || '').trim().slice(0, 40);
  const description = (payload.description || '').trim().slice(0, 500);
  const rawTicketUrl = (payload.ticketUrl || '').trim();

  if (venue.length < 2) {
    throw new Error('Escribe el nombre de la discoteca, pub o bar (mínimo 2 caracteres).');
  }
  if (title.length < 3) {
    throw new Error('Escribe el título del evento o entrada (mínimo 3 caracteres).');
  }
  if (!priceLabel) {
    throw new Error('Indica el precio (por ejemplo: «Anticipada 8€ + copa» o «Entrada libre»).');
  }
  if (dateLabel.length < 2) {
    throw new Error('Indica la fecha u horario (por ejemplo: «Jueves · 23:55h»).');
  }

  let ticketUrl = '';
  if (rawTicketUrl) {
    ticketUrl = sanitizeExternalHttpUrl(rawTicketUrl).slice(0, 500);
  }

  return { venue, title, zone, priceLabel, dateLabel, statusTag, description, ticketUrl };
}

export async function createNightlifeEvent(
  payload: NightlifeEventPayload,
  moderatorUid: string
): Promise<string> {
  const clean = validateNightlifePayload(payload);
  let resolvedImageUrl = '';
  if (payload.imageUrl?.trim()) {
    const uploaded = await uploadPhotoSmart('fiestas', moderatorUid, payload.imageUrl);
    if (uploaded) resolvedImageUrl = uploaded.slice(0, 160000);
  }

  const id = `nv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const docData: Record<string, unknown> = {
    id,
    venue: clean.venue,
    title: clean.title,
    priceLabel: clean.priceLabel,
    dateLabel: clean.dateLabel,
    description: clean.description,
    isActive: payload.isActive !== false,
    createdByUid: moderatorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (clean.zone) docData.zone = clean.zone;
  if (clean.statusTag) docData.statusTag = clean.statusTag;
  if (resolvedImageUrl) docData.imageUrl = resolvedImageUrl;
  if (clean.ticketUrl) docData.ticketUrl = clean.ticketUrl;

  try {
    await setDoc(doc(db, 'nightlifeEvents', id), docData);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `nightlifeEvents/${id}`);
  }
}

export async function updateNightlifeEvent(
  eventId: string,
  payload: NightlifeEventPayload,
  moderatorUid: string
): Promise<void> {
  const clean = validateNightlifePayload(payload);
  let resolvedImageUrl = '';
  if (payload.imageUrl?.trim()) {
    const uploaded = await uploadPhotoSmart('fiestas', moderatorUid, payload.imageUrl);
    if (uploaded) resolvedImageUrl = uploaded.slice(0, 160000);
  }

  const patch: Record<string, unknown> = {
    venue: clean.venue,
    title: clean.title,
    priceLabel: clean.priceLabel,
    dateLabel: clean.dateLabel,
    description: clean.description,
    zone: clean.zone ? clean.zone : deleteField(),
    statusTag: clean.statusTag ? clean.statusTag : deleteField(),
    imageUrl: resolvedImageUrl ? resolvedImageUrl : deleteField(),
    ticketUrl: clean.ticketUrl ? clean.ticketUrl : deleteField(),
    updatedAt: serverTimestamp(),
  };
  if (typeof payload.isActive === 'boolean') {
    patch.isActive = payload.isActive;
  }

  try {
    await updateDoc(doc(db, 'nightlifeEvents', eventId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `nightlifeEvents/${eventId}`);
  }
}

export async function toggleNightlifeEventActive(
  eventId: string,
  isActive: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'nightlifeEvents', eventId), {
      isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `nightlifeEvents/${eventId}`);
  }
}

export async function deleteNightlifeEvent(eventId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'nightlifeEvents', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `nightlifeEvents/${eventId}`);
  }
}

export async function importInitialNightlifeEvents(moderatorUid: string): Promise<number> {
  const batch = writeBatch(db);
  const baseTs = Date.now();
  PARTY_EVENTS.forEach((ev, idx) => {
    const id = `nv-${baseTs - idx * 1000}-${ev.id}`;
    const docData: Record<string, unknown> = {
      id,
      venue: ev.venue.slice(0, 120),
      title: ev.title.slice(0, 140),
      zone: ev.zone.slice(0, 100),
      priceLabel: ev.priceLabel.slice(0, 80),
      dateLabel: ev.dateLabel.slice(0, 80),
      statusTag: ev.statusTag.slice(0, 40),
      description: ev.description.slice(0, 500),
      ticketUrl: ev.fourvenuesUrl.slice(0, 500),
      isActive: true,
      createdByUid: moderatorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, 'nightlifeEvents', id), docData);
  });
  try {
    await batch.commit();
    return PARTY_EVENTS.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'nightlifeEvents');
  }
}
