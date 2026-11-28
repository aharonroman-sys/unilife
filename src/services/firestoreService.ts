import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { deleteUser, signOut, type User } from 'firebase/auth';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import {
  INITIAL_SUBJECTS,
  SEED_HOUSING,
  SEED_MEETUPS,
  SEED_NOTES,
  SEED_REVIEWS,
  SEED_SPOTS,
  SEED_TUTORS,
} from '../data/campusData';
import { auth, db, handleFirestoreError, MODERATOR_EMAIL, OperationType, storage } from '../lib/firebase';
import { uploadPhotoSmart } from '../lib/imageUtils';
import { careerStartYearFromCurrentYear } from '../lib/ranks';
import type {
  CenterId,
  Habits,
  HousingContact,
  HousingListing,
  LocalSpot,
  Meetup,
  MeetupAttendee,
  MeetupCategory,
  ModerationReport,
  NoteType,
  ReportTargetCollection,
  SpotCategory,
  StudyNote,
  Subject,
  SubjectReview,
  TutorContact,
  TutorModality,
  UserPrivateInfo,
  UserProfile,
  UserRole,
} from '../types/unilife';

const PENDING_CAREER_YEAR_KEY = 'unilife_pending_career_year';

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
  careerStartAcademicYear?: number
): UserProfile {
  const base: UserProfile = {
    uid,
    name: (displayName || 'Estudiante UCA').slice(0, 80),
    age: 20,
    faculty: 'ETSIA - Ingeniería',
    barrio: 'Campus / Capitán Ontañón',
    habits: {
      ritmo: 'Estudio en biblioteca',
      ambiente: 'Nos gusta hacer planes juntos',
      orden: 'Normal',
      otros: ['No fumador'],
    },
    role,
    isBanned: false,
  };
  if (typeof careerStartAcademicYear === 'number') {
    base.careerStartAcademicYear = clampAcademicYear(careerStartAcademicYear);
  }
  return base;
}

export async function ensureUserProfile(uid: string, email: string, emailVerified: boolean, displayName?: string | null): Promise<{
  profile: UserProfile;
  privateInfo: UserPrivateInfo;
  isModerator: boolean;
}> {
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
    } else {
      const initialRole: UserRole = isBootstrapMod ? 'moderator' : 'client';
      const pendingCareerYear = consumePendingCareerYear();
      const startAcademicYear =
        typeof pendingCareerYear === 'number'
          ? careerStartYearFromCurrentYear(pendingCareerYear)
          : undefined;
      const defaultProf = createDefaultProfile(uid, displayName, initialRole, startAcademicYear);
      const batch = writeBatch(db);
      batch.set(userRef, {
        ...defaultProf,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'private', 'info'), {
        uid,
        email: email.slice(0, 160),
        whatsapp: '',
        instagram: '',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      profile = defaultProf;
    }
  } catch (error) {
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
  return { profile, privateInfo, isModerator: effectiveModerator };
}

export async function completeProfileOnboarding(
  uid: string,
  payload: {
    name: string;
    faculty: string;
    careerStartAcademicYear: number;
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      name: payload.name.trim().slice(0, 80),
      faculty: payload.faculty.trim().slice(0, 120),
      careerStartAcademicYear: clampAcademicYear(payload.careerStartAcademicYear),
      updatedAt: serverTimestamp(),
    });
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
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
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

export function subscribePublicCollection<T>(
  colName: string,
  isModerator: boolean,
  onData: (items: T[]) => void
): Unsubscribe {
  const colRef = collection(db, colName);
  const q = isModerator ? colRef : query(colRef, where('status', '==', 'active'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: T[] = [];
      snapshot.forEach((d) => items.push({ id: d.id, ...d.data() } as T));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, colName);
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

export async function getHousingContact(housingId: string): Promise<HousingContact | null> {
  try {
    const snap = await getDoc(doc(db, 'housing', housingId, 'contact', 'details'));
    return snap.exists() ? (snap.data() as HousingContact) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `housing/${housingId}/contact/details`);
  }
}

export async function createHousingListing(payload: {
  type: 'seeking' | 'offering';
  userId: string;
  title?: string;
  name: string;
  age: number;
  faculty: string;
  budget: number;
  barrio: string;
  locationName?: string;
  lat?: number;
  lng?: number;
  photo?: string;
  bio: string;
  habits: Habits;
  whatsapp: string;
  instagram: string;
}): Promise<void> {
  const id = `h-${Date.now()}`;
  const batch = writeBatch(db);
  const listingDoc: Record<string, unknown> = {
    id,
    type: payload.type,
    userId: payload.userId,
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
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (payload.title?.trim()) listingDoc.title = payload.title.trim().slice(0, 120);
  if (payload.locationName?.trim()) {
    listingDoc.locationName = payload.locationName.trim().slice(0, 160);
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
    listingDoc.lat = payload.lat;
    listingDoc.lng = payload.lng;
  }
  if (payload.photo?.trim()) {
    const resolvedPhoto = await uploadPhotoSmart('housing', payload.userId, payload.photo);
    if (resolvedPhoto) listingDoc.photo = resolvedPhoto.slice(0, 160000);
  }

  batch.set(doc(db, 'housing', id), listingDoc);
  batch.set(doc(db, 'housing', id, 'contact', 'details'), {
    userId: payload.userId,
    whatsapp: payload.whatsapp.trim().slice(0, 24),
    instagram: payload.instagram.trim().replace(/^@/, '').slice(0, 60),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `housing/${id}`);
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
}): Promise<void> {
  const id = `subj-${Date.now()}`;
  try {
    await setDoc(doc(db, 'subjects', id), {
      id,
      centerId: payload.centerId,
      degrees: payload.degrees.slice(0, 10),
      name: payload.name.trim().slice(0, 120),
      userId: payload.userId,
      status: 'active',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `subjects/${id}`);
  }
}

export async function createReview(payload: {
  subjectId: string;
  userId: string;
  author: string;
  professor: string;
  difficulty: number;
  passRate: number;
  tags: string[];
  comment: string;
}): Promise<void> {
  const id = `rev-${Date.now()}`;
  try {
    await setDoc(doc(db, 'reviews', id), {
      id,
      subjectId: payload.subjectId,
      userId: payload.userId,
      author: payload.author.trim().slice(0, 80),
      professor: payload.professor.trim().slice(0, 100),
      difficulty: Math.min(5, Math.max(1, Number(payload.difficulty))),
      passRate: Math.min(100, Math.max(0, Number(payload.passRate))),
      tags: (payload.tags || []).slice(0, 6),
      comment: payload.comment.trim().slice(0, 1000),
      date: new Date().toLocaleDateString('es-ES'),
      status: 'active',
      createdAt: serverTimestamp(),
    });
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
  title: string;
  type: NoteType;
  author: string;
  userId: string;
  file: File;
  onProgress?: (pct: number) => void;
}): Promise<void> {
  const { subjectId, title, type, author, userId, file, onProgress } = payload;
  const noteId = `note-${Date.now()}`;
  const safeName = (file.name || 'documento.pdf').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 160);
  const mimeType = (file.type || (safeName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream')).slice(0, 120);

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
      userId,
      url: storageUrl.slice(0, 900000),
      likesCount: 0,
      date: new Date().toLocaleDateString('es-ES'),
      status: 'active',
      createdAt: serverTimestamp(),
    });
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
        userId,
        url: dataUrl,
        likesCount: 0,
        date: new Date().toLocaleDateString('es-ES'),
        status: 'active',
        createdAt: serverTimestamp(),
      });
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
  title: string;
  type: NoteType;
  author: string;
  userId: string;
  url: string;
}): Promise<void> {
  const id = `note-${Date.now()}`;
  try {
    await setDoc(doc(db, 'notes', id), {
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
    });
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
}): Promise<void> {
  const id = `meet-${Date.now()}`;
  const batch = writeBatch(db);
  batch.set(doc(db, 'meetups', id), {
    id,
    title: payload.title.trim().slice(0, 120),
    category: payload.category,
    datetime: payload.datetime.trim().slice(0, 80),
    location: payload.location.trim().slice(0, 120),
    maxSpots: Math.min(100, Math.max(2, Number(payload.maxSpots))),
    attendeesCount: 1,
    description: payload.description.trim().slice(0, 600),
    userId: payload.userId,
    creatorName: payload.creatorName.trim().slice(0, 80),
    status: 'active',
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'meetups', id, 'attendees', payload.userId), {
    userId: payload.userId,
    name: payload.creatorName.trim().slice(0, 80),
    joinedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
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

export async function toggleMeetupJoin(
  meetupId: string,
  uid: string,
  name: string,
  currentlyJoined: boolean
): Promise<boolean> {
  const batch = writeBatch(db);
  const attendeeRef = doc(db, 'meetups', meetupId, 'attendees', uid);
  const meetupRef = doc(db, 'meetups', meetupId);
  if (currentlyJoined) {
    batch.delete(attendeeRef);
    batch.update(meetupRef, { attendeesCount: increment(-1) });
  } else {
    batch.set(attendeeRef, {
      userId: uid,
      name: name.trim().slice(0, 80),
      joinedAt: serverTimestamp(),
    });
    batch.update(meetupRef, { attendeesCount: increment(1) });
  }
  try {
    await batch.commit();
    return !currentlyJoined;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `meetups/${meetupId}`);
  }
}

export async function createSpot(payload: {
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
}): Promise<void> {
  const id = `spot-${Date.now()}`;
  const spotData: Record<string, unknown> = {
    id,
    name: payload.name.trim().slice(0, 100),
    category: payload.category,
    barrio: payload.barrio.slice(0, 80),
    price: payload.price,
    badge: payload.badge.trim().slice(0, 60),
    description: payload.description.trim().slice(0, 600),
    userId: payload.userId,
    author: payload.author.trim().slice(0, 80),
    status: 'active',
    createdAt: serverTimestamp(),
  };
  if (payload.locationName?.trim()) {
    spotData.locationName = payload.locationName.trim().slice(0, 160);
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
    spotData.lat = payload.lat;
    spotData.lng = payload.lng;
  }
  if (payload.photo?.trim()) {
    const resolvedPhoto = await uploadPhotoSmart('spots', payload.userId, payload.photo);
    if (resolvedPhoto) spotData.photo = resolvedPhoto.slice(0, 160000);
  }
  try {
    await setDoc(doc(db, 'spots', id), spotData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `spots/${id}`);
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
  photo?: string;
  centerId: CenterId;
  subjectId: string;
  subjectName: string;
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
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tutors/${id}`);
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
  try {
    if (colName === 'notes') {
      try {
        const chunksSnap = await getDocs(collection(db, 'notes', id, 'chunks'));
        await Promise.all(chunksSnap.docs.map((d) => deleteDoc(d.ref)));
      } catch {
        // Ignore chunk cleanup if none exist
      }
    }
    await deleteDoc(doc(db, colName, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${colName}/${id}`);
  }
}

export async function setContentStatus(
  colName: string,
  id: string,
  status: 'active' | 'flagged' | 'archived' | 'cancelled'
): Promise<void> {
  const patch: Record<string, unknown> = { status };
  if (colName === 'housing') {
    patch.updatedAt = serverTimestamp();
  }
  try {
    await updateDoc(doc(db, colName, id), patch);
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

export async function setUserBanStatus(targetUid: string, isBanned: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      isBanned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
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

  // 1. Subjects (batch in chunks of 25)
  try {
    const existingSubj = await getExistingIds('subjects');
    const missingSubj = INITIAL_SUBJECTS.filter((s) => !existingSubj.has(s.id));
    for (let i = 0; i < missingSubj.length; i += 25) {
      const chunk = missingSubj.slice(i, i + 25);
      const batch = writeBatch(db);
      for (const subj of chunk) {
        batch.set(doc(db, 'subjects', subj.id), {
          id: subj.id,
          centerId: subj.centerId,
          degrees: subj.degrees,
          name: subj.name,
          userId: moderatorUid,
          status: 'active',
          createdAt: serverTimestamp(),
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
