import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  DEFAULT_HERMANDAD_MIN_POINTS,
  MAX_HERMANDAD_MIN_POINTS,
  generateHermandadInviteToken,
  isSafeImageSrc,
  normalizeHermandadNameSlug,
  pickPresidencySuccessor,
  sanitizeHexColor,
} from '../lib/hermandadUtils';
import type {
  Hermandad,
  HermandadChatMessage,
  HermandadInvite,
  HermandadInviteLog,
  HermandadJoinRequest,
  HermandadMember,
  HermandadMembership,
  HermandadPrivateInvitePointer,
  HermandadPrivateMeetup,
  HermandadRole,
  HermandadSelectionProcess,
  HermandadWallPost,
  HermandadesConfig,
  MeetupCategory,
} from '../types/unilife';

export const DEFAULT_HERMANDADES_CONFIG: HermandadesConfig = {
  id: 'hermandadesConfig',
  minPointsToCreate: DEFAULT_HERMANDAD_MIN_POINTS,
};

function sanitizeSafeLogo(raw?: string | null): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  if (!isSafeImageSrc(clean)) {
    throw new Error('Imagen no permitida. Usa JPG, PNG, WebP o AVIF (sin SVG ni enlaces inseguros).');
  }
  return clean;
}

// ============================================================================
// CONFIGURATION (appSettings/hermandadesConfig)
// ============================================================================
export function subscribeHermandadesConfig(
  onChange: (cfg: HermandadesConfig) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'appSettings', 'hermandadesConfig'),
    (snap) => {
      if (!snap.exists()) {
        onChange(DEFAULT_HERMANDADES_CONFIG);
        return;
      }
      const data = snap.data() as Partial<HermandadesConfig>;
      const rawMin = Number(data.minPointsToCreate);
      onChange({
        id: 'hermandadesConfig',
        minPointsToCreate:
          Number.isFinite(rawMin) && rawMin >= 0
            ? Math.min(MAX_HERMANDAD_MIN_POINTS, Math.round(rawMin))
            : DEFAULT_HERMANDAD_MIN_POINTS,
        updatedBy: data.updatedBy,
        updatedAt: data.updatedAt,
      });
    },
    () => {
      onChange(DEFAULT_HERMANDADES_CONFIG);
    }
  );
}

export async function saveHermandadesConfig(
  moderatorUid: string,
  minPointsToCreate: number
): Promise<HermandadesConfig> {
  const parsed = Math.round(Number(minPointsToCreate));
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX_HERMANDAD_MIN_POINTS) {
    throw new Error(`Introduce un mínimo de puntos válido (entre 0 y ${MAX_HERMANDAD_MIN_POINTS}).`);
  }
  const payload = {
    id: 'hermandadesConfig' as const,
    minPointsToCreate: parsed,
    updatedBy: moderatorUid,
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'appSettings', 'hermandadesConfig'), payload);
  return {
    id: 'hermandadesConfig',
    minPointsToCreate: parsed,
    updatedBy: moderatorUid,
  };
}

// ============================================================================
// SUBSCRIPTIONS: HERMANDADES, MEMBERSHIPS & ROSTER
// ============================================================================
export function subscribeApprovedHermandades(
  onChange: (items: Hermandad[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'hermandades'),
    where('status', '==', 'approved')
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as Hermandad),
        id: d.id,
      }));
      onChange(list);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeAllHermandadesForModeration(
  onChange: (items: Hermandad[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'hermandades'),
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as Hermandad),
        id: d.id,
      }));
      onChange(list);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeMyHermandadMembership(
  uid: string,
  onChange: (membership: HermandadMembership | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'hermandadMemberships', uid),
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      onChange(snap.data() as HermandadMembership);
    },
    () => {
      onChange(null);
    }
  );
}

export function subscribeMyCreatedHermandades(
  uid: string,
  onChange: (items: Hermandad[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'hermandades'),
    where('creatorUid', '==', uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        snap.docs.map((d) => ({
          ...(d.data() as Hermandad),
          id: d.id,
        }))
      );
    },
    () => {
      onChange([]);
    }
  );
}

export function subscribeHermandadMembers(
  hermandadId: string,
  onChange: (members: HermandadMember[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'hermandades', hermandadId, 'members'),
    (snap) => {
      onChange(
        snap.docs.map((d) => ({
          ...(d.data() as HermandadMember),
          userId: d.id,
        }))
      );
    },
    () => {
      onChange([]);
    }
  );
}

export async function fetchMembersForHermandades(
  hermandadIds: string[]
): Promise<Record<string, HermandadMember[]>> {
  const entries = await Promise.all(
    hermandadIds.map(async (hid) => {
      try {
        const snap = await getDocs(collection(db, 'hermandades', hid, 'members'));
        const list = snap.docs.map((d) => ({
          ...(d.data() as HermandadMember),
          userId: d.id,
        }));
        return [hid, list] as const;
      } catch {
        return [hid, [] as HermandadMember[]] as const;
      }
    })
  );
  return Object.fromEntries(entries);
}

// ============================================================================
// CREATE HERMANDAD (PENDING MODERATOR APPROVAL — NEVER SPENDS POINTS)
// ============================================================================
export async function checkHermandadNameAvailable(name: string): Promise<{
  available: boolean;
  slug: string;
}> {
  const slug = normalizeHermandadNameSlug(name);
  if (slug.length < 3) {
    return { available: false, slug };
  }
  const snap = await getDoc(doc(db, 'hermandadNames', slug));
  return { available: !snap.exists(), slug };
}

export async function createHermandadRequest(payload: {
  name: string;
  logo: string;
  motto: string;
  primaryColor: string;
  secondaryColor: string;
  description: string;
  rules: string;
  selectionProcess: HermandadSelectionProcess;
  selectionDetails?: string;
  acceptingRequests: boolean;
  creatorUid: string;
  creatorName: string;
  creatorPoints: number;
  minPointsRequired: number;
}): Promise<string> {
  const cleanName = payload.name.trim().slice(0, 60);
  const slug = normalizeHermandadNameSlug(cleanName);
  if (cleanName.length < 3 || slug.length < 3) {
    throw new Error('El nombre de la hermandad debe tener al menos 3 caracteres válidos.');
  }

  if (payload.creatorPoints < payload.minPointsRequired) {
    throw new Error(
      `Necesitas al menos ${payload.minPointsRequired} puntos Unilife (tienes ${payload.creatorPoints}).`
    );
  }

  const existingMembership = await getDoc(doc(db, 'hermandadMemberships', payload.creatorUid));
  if (existingMembership.exists()) {
    const data = existingMembership.data() as HermandadMembership;
    throw new Error(
      data.status === 'pending_creation'
        ? 'Ya tienes una solicitud de creación de hermandad pendiente de aprobación.'
        : `Ya perteneces a la hermandad «${data.hermandadName}».`
    );
  }

  const existingName = await getDoc(doc(db, 'hermandadNames', slug));
  if (existingName.exists()) {
    throw new Error('Ya existe una hermandad (o solicitud pendiente) con ese nombre.');
  }

  const safeLogo = sanitizeSafeLogo(payload.logo);
  const cleanMotto = payload.motto.trim().slice(0, 120);
  const cleanDesc = payload.description.trim().slice(0, 800);
  const cleanRules = payload.rules.trim().slice(0, 1200);
  const cleanSelDetails = (payload.selectionDetails || '').trim().slice(0, 500);

  if (cleanMotto.length < 3) throw new Error('Escribe un lema de al menos 3 caracteres.');
  if (cleanDesc.length < 10) throw new Error('Escribe una descripción de al menos 10 caracteres.');
  if (cleanRules.length < 5) throw new Error('Escribe las normas de la hermandad (mín. 5 caracteres).');

  const id = `herm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const primaryColor = sanitizeHexColor(payload.primaryColor, '#1D4ED8');
  const secondaryColor = sanitizeHexColor(payload.secondaryColor, '#0EA5E9');
  const cleanCreatorName = payload.creatorName.trim().slice(0, 80) || 'Estudiante UCA';

  const hermandadDoc: Record<string, unknown> = {
    id,
    name: cleanName,
    nameNormalized: slug,
    logo: safeLogo,
    motto: cleanMotto,
    primaryColor,
    secondaryColor,
    description: cleanDesc,
    rules: cleanRules,
    selectionProcess: payload.selectionProcess,
    acceptingRequests: Boolean(payload.acceptingRequests),
    status: 'pending',
    creatorUid: payload.creatorUid,
    creatorName: cleanCreatorName,
    creatorPointsAtCreation: Math.max(0, Math.round(payload.creatorPoints)),
    presidentUid: payload.creatorUid,
    presidentName: cleanCreatorName,
    memberCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (cleanSelDetails) {
    hermandadDoc.selectionDetails = cleanSelDetails;
  }

  const notifId = `mnotif-herm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const batch = writeBatch(db);
  batch.set(doc(db, 'hermandades', id), hermandadDoc);
  batch.set(doc(db, 'hermandadNames', slug), {
    slug,
    hermandadId: id,
    creatorUid: payload.creatorUid,
    status: 'pending',
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'hermandadMemberships', payload.creatorUid), {
    userId: payload.creatorUid,
    hermandadId: id,
    hermandadName: cleanName,
    role: 'presidente',
    status: 'pending_creation',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'moderatorNotifications', notifId), {
    id: notifId,
    type: 'publication_request',
    section: 'hermandades',
    targetId: id,
    targetTitle: cleanName,
    actorUid: payload.creatorUid,
    businessName: cleanCreatorName,
    targetStatus: 'pendiente_revision',
    message: `Nueva solicitud de hermandad: «${cleanName}» creada por ${cleanCreatorName} (${Math.max(0, Math.round(payload.creatorPoints))} pts).`,
    read: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code.includes('permission-denied')) {
      throw new Error(
        'Firestore rechazó la solicitud por permisos. Comprueba que tu cuenta esté verificada, que tengas los puntos mínimos guardados y que las reglas actualizadas de firestore.rules estén publicadas en Firebase Console.'
      );
    }
    throw err;
  }
  return id;
}

// ============================================================================
// MODERATION ACTIONS (APPROVE, REJECT, NAME CHANGE, SUSPEND, DISSOLVE)
// ============================================================================
export async function approveHermandadRequest(
  hermandad: Hermandad,
  creatorFaculty = 'ETSIA (Ingeniería)',
  creatorPhoto = ''
): Promise<void> {
  const safePhoto = creatorPhoto && isSafeImageSrc(creatorPhoto) ? creatorPhoto : '';
  const membershipRef = doc(db, 'hermandadMemberships', hermandad.creatorUid);
  const nameLockRef = doc(db, 'hermandadNames', hermandad.nameNormalized);
  const [membershipSnap, nameLockSnap] = await Promise.all([
    getDoc(membershipRef),
    getDoc(nameLockRef),
  ]);

  const batch = writeBatch(db);

  batch.update(doc(db, 'hermandades', hermandad.id), {
    status: 'approved',
    memberCount: 1,
    foundedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (nameLockSnap.exists()) {
    batch.update(nameLockRef, {
      status: 'approved',
    });
  } else {
    batch.set(nameLockRef, {
      slug: hermandad.nameNormalized,
      hermandadId: hermandad.id,
      creatorUid: hermandad.creatorUid,
      status: 'approved',
      createdAt: serverTimestamp(),
    });
  }

  if (membershipSnap.exists()) {
    // Preserve immutable `joinedAt` required by Firestore update rule
    batch.update(membershipRef, {
      hermandadName: hermandad.name,
      role: 'presidente',
      status: 'active',
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(membershipRef, {
      userId: hermandad.creatorUid,
      hermandadId: hermandad.id,
      hermandadName: hermandad.name,
      role: 'presidente',
      status: 'active',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const memberDoc: Record<string, unknown> = {
    userId: hermandad.creatorUid,
    hermandadId: hermandad.id,
    name: hermandad.creatorName,
    faculty: creatorFaculty.slice(0, 120) || 'ETSIA (Ingeniería)',
    role: 'presidente',
    joinedVia: 'founder',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (safePhoto) memberDoc.photo = safePhoto;

  batch.set(doc(db, 'hermandades', hermandad.id, 'members', hermandad.creatorUid), memberDoc);

  // Auto-generate initial unique invite link for the newly approved hermandad
  const actorUid = auth.currentUser?.uid || hermandad.creatorUid;
  const initialToken = generateHermandadInviteToken();
  const safeLogo = hermandad.logo && isSafeImageSrc(hermandad.logo) ? hermandad.logo : '';
  batch.set(doc(db, 'hermandadInvites', initialToken), {
    token: initialToken,
    hermandadId: hermandad.id,
    hermandadName: hermandad.name.slice(0, 60),
    hermandadLogo: safeLogo,
    hermandadMotto: hermandad.motto.slice(0, 120),
    primaryColor: sanitizeHexColor(hermandad.primaryColor, '#1D4ED8'),
    secondaryColor: sanitizeHexColor(hermandad.secondaryColor, '#0EA5E9'),
    isActive: true,
    createdByUid: actorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'hermandades', hermandad.id, 'private', 'invite'), {
    hermandadId: hermandad.id,
    token: initialToken,
    isActive: true,
    status: 'active',
    updatedByUid: actorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
}

export async function rejectHermandadRequest(
  hermandad: Hermandad,
  reason?: string
): Promise<void> {
  const batch = writeBatch(db);
  const patch: Record<string, unknown> = {
    status: 'rejected',
    updatedAt: serverTimestamp(),
  };
  const cleanReason = (reason || '').trim().slice(0, 300);
  if (cleanReason) {
    patch.rejectionReason = cleanReason;
  }
  batch.update(doc(db, 'hermandades', hermandad.id), patch);
  batch.delete(doc(db, 'hermandadNames', hermandad.nameNormalized));
  batch.delete(doc(db, 'hermandadMemberships', hermandad.creatorUid));
  await batch.commit();
}

export async function approveHermandadNameChange(hermandad: Hermandad): Promise<void> {
  const nextName = (hermandad.pendingName || '').trim().slice(0, 60);
  const nextSlug = normalizeHermandadNameSlug(nextName);
  if (!nextName || nextSlug.length < 3) {
    throw new Error('No hay ningún cambio de nombre pendiente válido.');
  }

  if (nextSlug !== hermandad.nameNormalized) {
    const conflict = await getDoc(doc(db, 'hermandadNames', nextSlug));
    if (conflict.exists() && conflict.data()?.hermandadId !== hermandad.id) {
      throw new Error('El nuevo nombre ya está ocupado por otra hermandad.');
    }
  }

  const membersSnap = await getDocs(collection(db, 'hermandades', hermandad.id, 'members'));
  const batch = writeBatch(db);

  batch.update(doc(db, 'hermandades', hermandad.id), {
    name: nextName,
    nameNormalized: nextSlug,
    pendingName: '',
    pendingNameNormalized: '',
    pendingNameStatus: 'none',
    pendingNameRejectionReason: '',
    updatedAt: serverTimestamp(),
  });

  if (nextSlug !== hermandad.nameNormalized) {
    batch.delete(doc(db, 'hermandadNames', hermandad.nameNormalized));
  }
  batch.set(doc(db, 'hermandadNames', nextSlug), {
    slug: nextSlug,
    hermandadId: hermandad.id,
    creatorUid: hermandad.creatorUid,
    status: 'approved',
    createdAt: serverTimestamp(),
  });

  for (const mDoc of membersSnap.docs) {
    batch.update(doc(db, 'hermandadMemberships', mDoc.id), {
      hermandadName: nextName,
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();

  // Best-effort sync updated name onto active invite doc
  try {
    const ptrSnap = await getDoc(doc(db, 'hermandades', hermandad.id, 'private', 'invite'));
    const token = ptrSnap.exists() ? (ptrSnap.data() as HermandadPrivateInvitePointer).token : '';
    if (token) {
      await updateDoc(doc(db, 'hermandadInvites', token), {
        hermandadName: nextName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking sync
  }
}

export async function rejectHermandadNameChange(
  hermandad: Hermandad,
  reason?: string
): Promise<void> {
  await updateDoc(doc(db, 'hermandades', hermandad.id), {
    pendingNameStatus: 'rejected',
    pendingNameRejectionReason: (reason || 'Nombre no aprobado por moderación.').trim().slice(0, 300),
    updatedAt: serverTimestamp(),
  });
}

export async function suspendOrDissolveHermandad(
  hermandad: Hermandad,
  targetStatus: 'suspended' | 'dissolved'
): Promise<void> {
  const membersSnap = await getDocs(collection(db, 'hermandades', hermandad.id, 'members'));
  const batch = writeBatch(db);

  batch.update(doc(db, 'hermandades', hermandad.id), {
    status: targetStatus,
    memberCount: 0,
    acceptingRequests: false,
    updatedAt: serverTimestamp(),
  });

  const deletedMembershipUids = new Set<string>();
  for (const mDoc of membersSnap.docs) {
    batch.delete(doc(db, 'hermandades', hermandad.id, 'members', mDoc.id));
    batch.delete(doc(db, 'hermandadMemberships', mDoc.id));
    deletedMembershipUids.add(mDoc.id);
  }

  // Also ensure creator lock is cleared if not already in members
  if (!deletedMembershipUids.has(hermandad.creatorUid)) {
    batch.delete(doc(db, 'hermandadMemberships', hermandad.creatorUid));
  }

  if (targetStatus === 'dissolved') {
    batch.delete(doc(db, 'hermandadNames', hermandad.nameNormalized));
  }

  await batch.commit();

  // Best-effort deactivate any active invite when a hermandad is suspended or dissolved
  try {
    const ptrRef = doc(db, 'hermandades', hermandad.id, 'private', 'invite');
    const ptrSnap = await getDoc(ptrRef);
    if (ptrSnap.exists()) {
      const ptr = ptrSnap.data() as HermandadPrivateInvitePointer;
      const actorUid = auth.currentUser?.uid || hermandad.creatorUid;
      const cleanupBatch = writeBatch(db);
      if (ptr.token) {
        cleanupBatch.update(doc(db, 'hermandadInvites', ptr.token), {
          isActive: false,
          revokedAt: serverTimestamp(),
          revokedByUid: actorUid,
          updatedAt: serverTimestamp(),
        });
      }
      cleanupBatch.update(ptrRef, {
        token: '',
        isActive: false,
        status: 'revoked',
        updatedByUid: actorUid,
        updatedAt: serverTimestamp(),
      });
      await cleanupBatch.commit();
    }
  } catch {
    // Non-blocking cleanup; Firestore rules also independently enforce isHermandadApproved()
  }
}

// ============================================================================
// EDIT FICHA (PRESIDENT & VICEPRESIDENT — NAME CHANGE REQUIRES MOD APPROVAL)
// ============================================================================
export async function updateHermandadFicha(
  hermandad: Hermandad,
  patch: {
    requestedName?: string;
    logo?: string;
    motto: string;
    primaryColor: string;
    secondaryColor: string;
    description: string;
    rules: string;
    selectionProcess: HermandadSelectionProcess;
    selectionDetails?: string;
    acceptingRequests: boolean;
  }
): Promise<{ nameChangeRequested: boolean }> {
  const safeLogo = patch.logo !== undefined ? sanitizeSafeLogo(patch.logo) : hermandad.logo;
  const cleanMotto = patch.motto.trim().slice(0, 120);
  const cleanDesc = patch.description.trim().slice(0, 800);
  const cleanRules = patch.rules.trim().slice(0, 1200);
  const cleanSelDetails = (patch.selectionDetails || '').trim().slice(0, 500);

  if (cleanMotto.length < 3) throw new Error('El lema debe tener al menos 3 caracteres.');
  if (cleanDesc.length < 10) throw new Error('La descripción debe tener al menos 10 caracteres.');
  if (cleanRules.length < 5) throw new Error('Las normas deben tener al menos 5 caracteres.');

  const updatePayload: Record<string, unknown> = {
    logo: safeLogo,
    motto: cleanMotto,
    primaryColor: sanitizeHexColor(patch.primaryColor, hermandad.primaryColor),
    secondaryColor: sanitizeHexColor(patch.secondaryColor, hermandad.secondaryColor),
    description: cleanDesc,
    rules: cleanRules,
    selectionProcess: patch.selectionProcess,
    selectionDetails: cleanSelDetails,
    acceptingRequests: Boolean(patch.acceptingRequests),
    updatedAt: serverTimestamp(),
  };

  let nameChangeRequested = false;
  const reqName = (patch.requestedName || '').trim().slice(0, 60);
  if (reqName && reqName !== hermandad.name) {
    const nextSlug = normalizeHermandadNameSlug(reqName);
    if (nextSlug.length < 3) {
      throw new Error('El nuevo nombre debe tener al menos 3 caracteres válidos.');
    }
    if (nextSlug !== hermandad.nameNormalized) {
      const conflict = await getDoc(doc(db, 'hermandadNames', nextSlug));
      if (conflict.exists() && conflict.data()?.hermandadId !== hermandad.id) {
        throw new Error('Ese nombre ya está siendo usado por otra hermandad.');
      }
    }
    updatePayload.pendingName = reqName;
    updatePayload.pendingNameNormalized = nextSlug;
    updatePayload.pendingNameStatus = 'pending';
    updatePayload.pendingNameRejectionReason = '';
    nameChangeRequested = true;
  }

  await updateDoc(doc(db, 'hermandades', hermandad.id), updatePayload);

  // Best-effort sync logo/motto/colors onto active invite doc so invite landing page stays fresh
  try {
    const ptrSnap = await getDoc(doc(db, 'hermandades', hermandad.id, 'private', 'invite'));
    const token = ptrSnap.exists() ? (ptrSnap.data() as HermandadPrivateInvitePointer).token : '';
    if (token) {
      await updateDoc(doc(db, 'hermandadInvites', token), {
        hermandadLogo: safeLogo,
        hermandadMotto: cleanMotto,
        primaryColor: sanitizeHexColor(patch.primaryColor, hermandad.primaryColor),
        secondaryColor: sanitizeHexColor(patch.secondaryColor, hermandad.secondaryColor),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking sync
  }

  return { nameChangeRequested };
}

// ============================================================================
// JOIN REQUESTS (STUDENT APPLIES, OFFICERS ACCEPT/REJECT)
// ============================================================================
export function subscribeMyJoinRequest(
  hermandadId: string,
  uid: string,
  onChange: (req: HermandadJoinRequest | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'hermandades', hermandadId, 'joinRequests', uid),
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      onChange({ ...(snap.data() as HermandadJoinRequest), id: snap.id });
    },
    () => onChange(null)
  );
}

export function subscribeHermandadJoinRequests(
  hermandadId: string,
  onChange: (reqs: HermandadJoinRequest[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'hermandades', hermandadId, 'joinRequests'),
    (snap) => {
      onChange(
        snap.docs.map((d) => ({
          ...(d.data() as HermandadJoinRequest),
          id: d.id,
        }))
      );
    },
    () => onChange([])
  );
}

export async function submitJoinRequest(payload: {
  hermandadId: string;
  userId: string;
  userName: string;
  userFaculty: string;
  userPhoto?: string;
  message: string;
}): Promise<void> {
  const cleanMsg = payload.message.trim().slice(0, 500);
  if (cleanMsg.length < 5) {
    throw new Error('Cuéntales un poco sobre ti o responde a las preguntas (mín. 5 caracteres).');
  }

  const ref = doc(db, 'hermandades', payload.hermandadId, 'joinRequests', payload.userId);
  const existingSnap = await getDoc(ref);
  const safePhoto = payload.userPhoto && isSafeImageSrc(payload.userPhoto) ? payload.userPhoto : '';

  if (existingSnap.exists() && existingSnap.data()?.status === 'rejected') {
    const updatePayload: Record<string, unknown> = {
      message: cleanMsg,
      status: 'pending',
      userName: payload.userName.trim().slice(0, 80) || 'Estudiante UCA',
      userFaculty: payload.userFaculty.trim().slice(0, 120) || 'ETSIA (Ingeniería)',
      updatedAt: serverTimestamp(),
    };
    if (safePhoto) updatePayload.userPhoto = safePhoto;
    await updateDoc(ref, updatePayload);
    return;
  }

  const docData: Record<string, unknown> = {
    id: payload.userId,
    hermandadId: payload.hermandadId,
    userId: payload.userId,
    userName: payload.userName.trim().slice(0, 80) || 'Estudiante UCA',
    userFaculty: payload.userFaculty.trim().slice(0, 120) || 'ETSIA (Ingeniería)',
    message: cleanMsg,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (safePhoto) docData.userPhoto = safePhoto;

  await setDoc(ref, docData);
}

export async function cancelJoinRequest(hermandadId: string, uid: string): Promise<void> {
  await deleteDoc(doc(db, 'hermandades', hermandadId, 'joinRequests', uid));
}

export async function reviewJoinRequest(
  hermandad: Hermandad,
  request: HermandadJoinRequest,
  decision: 'accepted' | 'rejected',
  officerUid: string,
  reviewNote?: string
): Promise<void> {
  const reqRef = doc(db, 'hermandades', hermandad.id, 'joinRequests', request.userId);
  const cleanNote = (reviewNote || '').trim().slice(0, 300);

  if (decision === 'rejected') {
    const patch: Record<string, unknown> = {
      status: 'rejected',
      reviewedByUid: officerUid,
      updatedAt: serverTimestamp(),
    };
    if (cleanNote) patch.reviewNote = cleanNote;
    await updateDoc(reqRef, patch);
    return;
  }

  // Verify student is not already in another hermandad
  const existingMembership = await getDoc(doc(db, 'hermandadMemberships', request.userId));
  if (existingMembership.exists()) {
    throw new Error('Este estudiante ya pertenece a otra hermandad o tiene una creación pendiente.');
  }

  const batch = writeBatch(db);
  const reqPatch: Record<string, unknown> = {
    status: 'accepted',
    reviewedByUid: officerUid,
    updatedAt: serverTimestamp(),
  };
  if (cleanNote) reqPatch.reviewNote = cleanNote;
  batch.update(reqRef, reqPatch);

  const memberDoc: Record<string, unknown> = {
    userId: request.userId,
    hermandadId: hermandad.id,
    name: request.userName,
    faculty: request.userFaculty,
    role: 'miembro',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (request.userPhoto && isSafeImageSrc(request.userPhoto)) {
    memberDoc.photo = request.userPhoto;
  }

  batch.set(doc(db, 'hermandades', hermandad.id, 'members', request.userId), memberDoc);
  batch.set(doc(db, 'hermandadMemberships', request.userId), {
    userId: request.userId,
    hermandadId: hermandad.id,
    hermandadName: hermandad.name,
    role: 'miembro',
    status: 'active',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'hermandades', hermandad.id), {
    memberCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
}

// ============================================================================
// MEMBER MANAGEMENT: ROLES, KICK, TRANSFER PRESIDENCY, LEAVE
// ============================================================================
export async function changeMemberRole(
  hermandadId: string,
  targetUid: string,
  newRole: Exclude<HermandadRole, 'presidente'>,
  callerUid: string
): Promise<void> {
  if (targetUid === callerUid) {
    throw new Error('No puedes cambiar tu propio rol.');
  }
  const batch = writeBatch(db);
  batch.update(doc(db, 'hermandades', hermandadId, 'members', targetUid), {
    role: newRole,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'hermandadMemberships', targetUid), {
    role: newRole,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function transferPresidency(
  hermandad: Hermandad,
  newPresident: HermandadMember,
  currentPresidentUid: string
): Promise<void> {
  if (newPresident.userId === currentPresidentUid) {
    throw new Error('Ya eres el presidente actual.');
  }
  const batch = writeBatch(db);
  batch.update(doc(db, 'hermandades', hermandad.id), {
    presidentUid: newPresident.userId,
    presidentName: newPresident.name,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'hermandades', hermandad.id, 'members', newPresident.userId), {
    role: 'presidente',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'hermandadMemberships', newPresident.userId), {
    role: 'presidente',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'hermandades', hermandad.id, 'members', currentPresidentUid), {
    role: 'miembro',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'hermandadMemberships', currentPresidentUid), {
    role: 'miembro',
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function kickMemberFromHermandad(
  hermandad: Hermandad,
  targetMember: HermandadMember,
  callerUid: string
): Promise<void> {
  if (targetMember.userId === callerUid || targetMember.role === 'presidente') {
    throw new Error('No se puede expulsar al presidente.');
  }
  const batch = writeBatch(db);
  batch.delete(doc(db, 'hermandades', hermandad.id, 'members', targetMember.userId));
  batch.delete(doc(db, 'hermandadMemberships', targetMember.userId));
  batch.update(doc(db, 'hermandades', hermandad.id), {
    memberCount: Math.max(1, (hermandad.memberCount || 2) - 1),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function leaveHermandad(
  hermandad: Hermandad,
  members: HermandadMember[],
  leavingUid: string
): Promise<{ successorName?: string; dissolved?: boolean }> {
  const isLeavingPresident = hermandad.presidentUid === leavingUid;
  const batch = writeBatch(db);

  batch.delete(doc(db, 'hermandades', hermandad.id, 'members', leavingUid));
  batch.delete(doc(db, 'hermandadMemberships', leavingUid));

  if (!isLeavingPresident) {
    batch.update(doc(db, 'hermandades', hermandad.id), {
      memberCount: Math.max(1, (hermandad.memberCount || members.length) - 1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {};
  }

  const successor = pickPresidencySuccessor(members, leavingUid);
  if (successor) {
    batch.update(doc(db, 'hermandades', hermandad.id), {
      memberCount: Math.max(1, (hermandad.memberCount || members.length) - 1),
      presidentUid: successor.userId,
      presidentName: successor.name,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'hermandades', hermandad.id, 'members', successor.userId), {
      role: 'presidente',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'hermandadMemberships', successor.userId), {
      role: 'presidente',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { successorName: successor.name };
  }

  // Last remaining member leaving -> dissolve cleanly so no orphaned hermandad exists
  batch.update(doc(db, 'hermandades', hermandad.id), {
    status: 'dissolved',
    memberCount: 0,
    acceptingRequests: false,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  return { dissolved: true };
}

// ============================================================================
// PRIVATE CHAT (STRICTLY MEMBERS ONLY — PAGINATED)
// ============================================================================
export function subscribeHermandadChat(
  hermandadId: string,
  pageSize: number,
  onChange: (messages: HermandadChatMessage[], hasMore: boolean) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'hermandades', hermandadId, 'chatMessages'),
    orderBy('createdAt', 'desc'),
    limit(pageSize + 1)
  );
  return onSnapshot(
    q,
    (snap) => {
      const hasMore = snap.docs.length > pageSize;
      const sliced = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
      const messages = sliced
        .map((d) => ({ ...(d.data() as HermandadChatMessage), id: d.id }))
        .reverse();
      onChange(messages, hasMore);
    },
    (err) => onError?.(err)
  );
}

export async function sendHermandadChatMessage(payload: {
  hermandadId: string;
  userId: string;
  authorName: string;
  authorRole: HermandadRole;
  authorPhoto?: string;
  authorFaculty?: string;
  text: string;
}): Promise<void> {
  const cleanText = payload.text.trim().slice(0, 600);
  if (!cleanText) return;
  const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const docData: Record<string, unknown> = {
    id,
    hermandadId: payload.hermandadId,
    userId: payload.userId,
    authorName: payload.authorName.trim().slice(0, 80) || 'Estudiante UCA',
    authorRole: payload.authorRole,
    text: cleanText,
    createdAt: serverTimestamp(),
  };
  if (payload.authorPhoto && isSafeImageSrc(payload.authorPhoto)) {
    docData.authorPhoto = payload.authorPhoto;
  }
  if (payload.authorFaculty) {
    docData.authorFaculty = payload.authorFaculty.trim().slice(0, 120);
  }
  await setDoc(doc(db, 'hermandades', payload.hermandadId, 'chatMessages', id), docData);
}

export async function deleteHermandadChatMessage(
  hermandadId: string,
  messageId: string
): Promise<void> {
  await deleteDoc(doc(db, 'hermandades', hermandadId, 'chatMessages', messageId));
}

// ============================================================================
// WALL POSTS (PUBLIC PHOTOS/ANNOUNCEMENTS OR MEMBERS-ONLY INTERNAL WALL)
// ============================================================================
export function subscribeHermandadWall(
  hermandadId: string,
  onlyPublic: boolean,
  pageSize: number,
  onChange: (posts: HermandadWallPost[], hasMore: boolean) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const baseCol = collection(db, 'hermandades', hermandadId, 'wallPosts');
  const q = onlyPublic
    ? query(baseCol, where('visibility', '==', 'public'), limit(pageSize + 1))
    : query(baseCol, orderBy('createdAt', 'desc'), limit(pageSize + 1));

  return onSnapshot(
    q,
    (snap) => {
      const hasMore = snap.docs.length > pageSize;
      const sliced = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
      const posts = sliced.map((d) => ({
        ...(d.data() as HermandadWallPost),
        id: d.id,
      }));
      // Sort client-side for public query so we don't require a composite index in Firestore
      posts.sort((a, b) => {
        const aTs = (a.createdAt as { toMillis?: () => number })?.toMillis?.() || 0;
        const bTs = (b.createdAt as { toMillis?: () => number })?.toMillis?.() || 0;
        return bTs - aTs;
      });
      onChange(posts, hasMore);
    },
    (err) => onError?.(err)
  );
}

export async function createHermandadWallPost(payload: {
  hermandadId: string;
  userId: string;
  authorName: string;
  authorRole: HermandadRole;
  authorPhoto?: string;
  visibility: 'members' | 'public';
  title?: string;
  text: string;
  photo?: string;
}): Promise<void> {
  const cleanText = payload.text.trim().slice(0, 800);
  if (cleanText.length < 2) throw new Error('Escribe un mensaje para publicar en el muro.');
  const safePhoto = payload.photo ? sanitizeSafeLogo(payload.photo) : '';
  const id = `post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const docData: Record<string, unknown> = {
    id,
    hermandadId: payload.hermandadId,
    userId: payload.userId,
    authorName: payload.authorName.trim().slice(0, 80) || 'Estudiante UCA',
    authorRole: payload.authorRole,
    visibility: payload.visibility,
    text: cleanText,
    createdAt: serverTimestamp(),
  };
  if (payload.authorPhoto && isSafeImageSrc(payload.authorPhoto)) {
    docData.authorPhoto = payload.authorPhoto;
  }
  if (payload.title && payload.title.trim()) {
    docData.title = payload.title.trim().slice(0, 120);
  }
  if (safePhoto) {
    docData.photo = safePhoto;
  }

  await setDoc(doc(db, 'hermandades', payload.hermandadId, 'wallPosts', id), docData);
}

export async function deleteHermandadWallPost(
  hermandadId: string,
  postId: string
): Promise<void> {
  await deleteDoc(doc(db, 'hermandades', hermandadId, 'wallPosts', postId));
}

// ============================================================================
// MEMBERS-ONLY PRIVATE MEETUPS (STRICTLY PRIVATE TO MEMBERS)
// ============================================================================
export function subscribeHermandadPrivateMeetups(
  hermandadId: string,
  onChange: (items: HermandadPrivateMeetup[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'hermandades', hermandadId, 'privateMeetups'),
    orderBy('createdAt', 'desc'),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      onChange(
        snap.docs.map((d) => ({
          ...(d.data() as HermandadPrivateMeetup),
          id: d.id,
        }))
      );
    },
    (err) => onError?.(err)
  );
}

export async function createHermandadPrivateMeetup(payload: {
  hermandadId: string;
  title: string;
  category: MeetupCategory;
  datetime: string;
  location: string;
  maxSpots: number;
  description: string;
  userId: string;
  creatorName: string;
}): Promise<void> {
  const id = `hmeet-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const safeMax = Math.min(100, Math.max(2, Math.round(Number(payload.maxSpots) || 10)));
  await setDoc(doc(db, 'hermandades', payload.hermandadId, 'privateMeetups', id), {
    id,
    hermandadId: payload.hermandadId,
    title: payload.title.trim().slice(0, 120),
    category: payload.category,
    datetime: payload.datetime.trim().slice(0, 80),
    location: payload.location.trim().slice(0, 120),
    maxSpots: safeMax,
    attendeesCount: 1,
    attendeeUids: [payload.userId],
    description: payload.description.trim().slice(0, 600),
    userId: payload.userId,
    creatorName: payload.creatorName.trim().slice(0, 80) || 'Estudiante UCA',
    status: 'active',
    createdAt: serverTimestamp(),
  });
}

export async function toggleHermandadPrivateMeetupJoin(
  meetup: HermandadPrivateMeetup,
  uid: string
): Promise<'joined' | 'left'> {
  const current = Array.isArray(meetup.attendeeUids) ? meetup.attendeeUids : [];
  const isJoined = current.includes(uid);
  if (isJoined) {
    const next = current.filter((x) => x !== uid);
    await updateDoc(doc(db, 'hermandades', meetup.hermandadId, 'privateMeetups', meetup.id), {
      attendeeUids: next,
      attendeesCount: next.length,
    });
    return 'left';
  }
  if (current.length >= meetup.maxSpots) {
    throw new Error('Esta quedada interna ya está completa.');
  }
  const next = [...current, uid];
  await updateDoc(doc(db, 'hermandades', meetup.hermandadId, 'privateMeetups', meetup.id), {
    attendeeUids: next,
    attendeesCount: next.length,
  });
  return 'joined';
}

export async function deleteHermandadPrivateMeetup(
  hermandadId: string,
  meetupId: string
): Promise<void> {
  await deleteDoc(doc(db, 'hermandades', hermandadId, 'privateMeetups', meetupId));
}

// ============================================================================
// DIRECT INVITE LINKS (CREATE, TOGGLE, REGENERATE, REVOKE, JOIN & LOGS)
// ============================================================================
export function subscribeHermandadPrivateInvite(
  hermandadId: string,
  onChange: (pointer: HermandadPrivateInvitePointer | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'hermandades', hermandadId, 'private', 'invite'),
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      onChange(snap.data() as HermandadPrivateInvitePointer);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeHermandadInviteLogs(
  hermandadId: string,
  onChange: (logs: HermandadInviteLog[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'hermandades', hermandadId, 'inviteLogs'),
    (snap) => {
      const items = snap.docs.map((d) => ({
        ...(d.data() as HermandadInviteLog),
        id: d.id,
      }));
      items.sort((a, b) => {
        const aTs = (a.joinedAt as { toMillis?: () => number; seconds?: number })?.toMillis?.()
          ?? ((a.joinedAt as { seconds?: number })?.seconds ?? 0) * 1000;
        const bTs = (b.joinedAt as { toMillis?: () => number; seconds?: number })?.toMillis?.()
          ?? ((b.joinedAt as { seconds?: number })?.seconds ?? 0) * 1000;
        return bTs - aTs;
      });
      onChange(items);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export type ResolvedHermandadInviteResult =
  | { status: 'valid'; invite: HermandadInvite; hermandad: Hermandad }
  | { status: 'disabled'; invite: HermandadInvite }
  | { status: 'unavailable'; invite: HermandadInvite }
  | { status: 'not_found' };

export async function getHermandadInviteByToken(
  token: string
): Promise<ResolvedHermandadInviteResult> {
  const cleanToken = (token || '').trim();
  if (!cleanToken || cleanToken.length < 16 || cleanToken.length > 64) {
    return { status: 'not_found' };
  }
  const invSnap = await getDoc(doc(db, 'hermandadInvites', cleanToken));
  if (!invSnap.exists()) {
    return { status: 'not_found' };
  }
  const invite = invSnap.data() as HermandadInvite;
  if (!invite.isActive) {
    return { status: 'disabled', invite };
  }
  try {
    const hermSnap = await getDoc(doc(db, 'hermandades', invite.hermandadId));
    if (!hermSnap.exists()) {
      return { status: 'unavailable', invite };
    }
    const hermandad = { ...(hermSnap.data() as Hermandad), id: hermSnap.id };
    if (hermandad.status !== 'approved') {
      return { status: 'unavailable', invite };
    }
    return { status: 'valid', invite, hermandad };
  } catch {
    // Non-approved (suspended/dissolved) hermandades are not publicly readable -> unavailable
    return { status: 'unavailable', invite };
  }
}

export async function fetchHermandadWithMembers(
  hermandadId: string
): Promise<{ hermandad: Hermandad; members: HermandadMember[] } | null> {
  try {
    const [hSnap, mSnap] = await Promise.all([
      getDoc(doc(db, 'hermandades', hermandadId)),
      getDocs(collection(db, 'hermandades', hermandadId, 'members')),
    ]);
    if (!hSnap.exists()) return null;
    return {
      hermandad: { ...(hSnap.data() as Hermandad), id: hSnap.id },
      members: mSnap.docs.map((d) => ({ ...(d.data() as HermandadMember), userId: d.id })),
    };
  } catch {
    return null;
  }
}

export async function createOrRegenerateHermandadInvite(
  hermandad: Hermandad,
  actorUid: string,
  previousToken?: string
): Promise<string> {
  if (hermandad.status !== 'approved') {
    throw new Error('Solo las hermandades aprobadas pueden generar enlaces de invitación.');
  }
  const newToken = generateHermandadInviteToken();
  const safeLogo = hermandad.logo && isSafeImageSrc(hermandad.logo) ? hermandad.logo : '';
  const batch = writeBatch(db);

  if (previousToken && previousToken.length >= 16) {
    batch.update(doc(db, 'hermandadInvites', previousToken), {
      isActive: false,
      revokedAt: serverTimestamp(),
      revokedByUid: actorUid,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'hermandadInvites', newToken), {
    token: newToken,
    hermandadId: hermandad.id,
    hermandadName: hermandad.name.slice(0, 60),
    hermandadLogo: safeLogo,
    hermandadMotto: hermandad.motto.slice(0, 120),
    primaryColor: sanitizeHexColor(hermandad.primaryColor, '#1D4ED8'),
    secondaryColor: sanitizeHexColor(hermandad.secondaryColor, '#0EA5E9'),
    isActive: true,
    createdByUid: actorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'hermandades', hermandad.id, 'private', 'invite'), {
    hermandadId: hermandad.id,
    token: newToken,
    isActive: true,
    status: 'active',
    updatedByUid: actorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  return newToken;
}

export async function toggleHermandadInviteActive(
  hermandad: Hermandad,
  pointer: HermandadPrivateInvitePointer | null,
  nextActive: boolean,
  actorUid: string
): Promise<string> {
  if (!pointer || !pointer.token) {
    if (!nextActive) return '';
    return createOrRegenerateHermandadInvite(hermandad, actorUid);
  }
  const safeLogo = hermandad.logo && isSafeImageSrc(hermandad.logo) ? hermandad.logo : '';
  const batch = writeBatch(db);
  batch.update(doc(db, 'hermandadInvites', pointer.token), {
    isActive: nextActive,
    hermandadName: hermandad.name.slice(0, 60),
    hermandadLogo: safeLogo,
    hermandadMotto: hermandad.motto.slice(0, 120),
    primaryColor: sanitizeHexColor(hermandad.primaryColor, '#1D4ED8'),
    secondaryColor: sanitizeHexColor(hermandad.secondaryColor, '#0EA5E9'),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'hermandades', hermandad.id, 'private', 'invite'), {
    hermandadId: hermandad.id,
    token: pointer.token,
    isActive: nextActive,
    status: nextActive ? 'active' : 'disabled',
    updatedByUid: actorUid,
    createdAt: pointer.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  return pointer.token;
}

export async function revokeHermandadInvite(
  hermandad: Hermandad,
  pointer: HermandadPrivateInvitePointer | null,
  actorUid: string
): Promise<void> {
  const batch = writeBatch(db);
  if (pointer?.token) {
    batch.update(doc(db, 'hermandadInvites', pointer.token), {
      isActive: false,
      revokedAt: serverTimestamp(),
      revokedByUid: actorUid,
      updatedAt: serverTimestamp(),
    });
  }
  batch.set(doc(db, 'hermandades', hermandad.id, 'private', 'invite'), {
    hermandadId: hermandad.id,
    token: '',
    isActive: false,
    status: 'revoked',
    updatedByUid: actorUid,
    createdAt: pointer?.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function joinHermandadByInvite(payload: {
  token: string;
  hermandad: Hermandad;
  userId: string;
  userName: string;
  userFaculty: string;
  userPhoto?: string;
}): Promise<void> {
  const { token, hermandad, userId, userName, userFaculty, userPhoto } = payload;
  if (hermandad.status !== 'approved') {
    throw new Error('Esta hermandad no está activa actualmente.');
  }

  const existingMembership = await getDoc(doc(db, 'hermandadMemberships', userId));
  if (existingMembership.exists()) {
    const data = existingMembership.data() as HermandadMembership;
    if (data.hermandadId === hermandad.id && data.status === 'active') {
      return;
    }
    throw new Error('ALREADY_IN_OTHER_HERMANDAD');
  }

  const cleanName = (userName || 'Estudiante UCA').trim().slice(0, 80) || 'Estudiante UCA';
  const cleanFaculty = (userFaculty || 'ETSIA (Ingeniería)').trim().slice(0, 120) || 'ETSIA (Ingeniería)';
  const safePhoto = userPhoto && isSafeImageSrc(userPhoto) ? userPhoto : '';
  const logId = `invlog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`.slice(0, 120);

  const memberDoc: Record<string, unknown> = {
    userId,
    hermandadId: hermandad.id,
    name: cleanName,
    faculty: cleanFaculty,
    role: 'miembro',
    joinedVia: 'invite',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (safePhoto) memberDoc.photo = safePhoto;

  const logDoc: Record<string, unknown> = {
    id: logId,
    hermandadId: hermandad.id,
    userId,
    userName: cleanName,
    userFaculty: cleanFaculty,
    joinedAt: serverTimestamp(),
  };
  if (safePhoto) logDoc.userPhoto = safePhoto;

  const batch = writeBatch(db);
  batch.set(doc(db, 'hermandadMemberships', userId), {
    userId,
    hermandadId: hermandad.id,
    hermandadName: hermandad.name.slice(0, 60),
    role: 'miembro',
    status: 'active',
    joinedVia: 'invite',
    inviteToken: token,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'hermandades', hermandad.id, 'members', userId), memberDoc);
  batch.update(doc(db, 'hermandades', hermandad.id), {
    memberCount: increment(1),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'hermandades', hermandad.id, 'inviteLogs', logId), logDoc);

  await batch.commit();

  // Best-effort cleanup of any previous pending join request for this hermandad
  try {
    const reqRef = doc(db, 'hermandades', hermandad.id, 'joinRequests', userId);
    const reqSnap = await getDoc(reqRef);
    if (reqSnap.exists() && reqSnap.data()?.status === 'pending') {
      await deleteDoc(reqRef);
    }
  } catch {
    // Non-blocking cleanup
  }
}
