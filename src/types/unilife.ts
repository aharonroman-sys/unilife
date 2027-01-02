import type { CustomExamDatesMap } from '../lib/examCatalog2627';
export type { CustomExamDatesMap };

export type UserRole = 'student' | 'client' | 'business' | 'moderator';

export type OnboardingStep =
  | 'role_selection'
  | 'university_setup'
  | 'business_setup'
  | 'completed';

export type BusinessCategory = 'housing' | 'guia';

export type NavTab =
  | 'inicio'
  | 'pisos'
  | 'academia'
  | 'hermandades'
  | 'trayectos'
  | 'clases'
  | 'quedadas'
  | 'guia'
  | 'fiestas'
  | 'perfil'
  | 'moderacion';

export type AppFocusMode = 'study' | 'party';

export interface Habits {
  ritmo: string;
  ambiente: string;
  orden: string;
  otros: string[];
}

export interface UserProfile {
  uid: string;
  name: string;
  age: number;
  faculty: string;
  degree?: string;
  barrio: string;
  photo?: string;
  miiConfig?: string;
  avatarConfig?: AvatarConfig;
  careerStartAcademicYear?: number;
  credits?: number;
  creditsManuallyAdjusted?: boolean;
  favorites?: string[];
  enrolledSubjectIds?: string[];
  customExamDates?: CustomExamDatesMap;
  habits: Habits;
  role: UserRole;
  onboardingCompleted?: boolean;
  onboardingStep?: OnboardingStep;
  businessName?: string;
  businessEmail?: string;
  businessPhone?: string;
  businessCategory?: BusinessCategory;
  isBanned: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeaderboardEntry {
  uid: string;
  name: string;
  faculty: string;
  credits: number;
  careerStartAcademicYear?: number;
  avatarCharacterId?: AvatarCharacterId;
  coronaDorada?: boolean;
  status: 'active' | 'archived';
  updatedAt?: unknown;
}

export interface UserCreditNotification {
  id: string;
  userId: string;
  type: 'credit_penalty';
  creditsDeducted: number;
  reason: string;
  moderatorUid: string;
  seen: boolean;
  createdAt?: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  whatsapp?: string;
  instagram?: string;
  updatedAt?: unknown;
}

export interface HousingContact {
  userId: string;
  whatsapp?: string;
  instagram?: string;
  updatedAt?: unknown;
}

export type HousingZoneTag =
  | 'Cerca de ETSIA / Centro'
  | 'Zona Getares / Playa'
  | 'Cerca de Estación / Bus'
  | 'Fácil aparcamiento';

export interface HousingListing {
  id: string;
  type: 'seeking' | 'offering';
  userId: string;
  title?: string;
  name: string;
  age: number;
  faculty: string;
  authorFaculty?: string;
  budget: number;
  barrio: string;
  zoneTags?: string[];
  locationName?: string;
  lat?: number;
  lng?: number;
  photo?: string;
  bio: string;
  habits: Habits;
  status: 'active' | 'pendiente_pago' | 'pending' | 'approved' | 'rejected' | 'flagged' | 'archived';
  authorRole?: UserRole;
  businessName?: string;
  businessEmail?: string;
  businessPhone?: string;
  schedule?: string;
  conditions?: string;
  rejectionReason?: string;
  paymentTransactionId?: string;
  paidAmountEur?: number;
  paidAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  // Local/preview fallback contact handles (live Firestore stores contact in subcollection)
  whatsapp?: string;
  instagram?: string;
  isSeedPreview?: boolean;
}

export type CenterId = 'enfermeria' | 'derecho' | 'etsia';

export interface AcademicCenter {
  id: CenterId;
  name: string;
  shortName: string;
  degrees: string[];
}

export interface Subject {
  id: string;
  centerId: CenterId;
  degrees: string[];
  name: string;
  userId: string;
  createdByName?: string;
  status: 'active' | 'archived';
  courseYears?: number[];
  courseByDegree?: Record<string, number>;
  legacyIds?: string[];
  withdrawnAt?: unknown;
  withdrawnByUid?: string;
  withdrawnByName?: string;
  withdrawalReason?: string;
  restoredAt?: unknown;
  restoredByUid?: string;
  restoredByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  isSeedPreview?: boolean;
}

export type SubjectModerationAction = 'withdraw' | 'restore' | 'delete';

export interface SubjectModerationLog {
  id: string;
  subjectId: string;
  subjectName: string;
  centerId: CenterId;
  degrees?: string[];
  courseLabel?: string;
  action: SubjectModerationAction;
  moderatorUid: string;
  moderatorName: string;
  moderatorEmail?: string;
  reason?: string;
  affectedNotesCount: number;
  createdAt?: unknown;
}

export interface SubjectReview {
  id: string;
  subjectId: string;
  degrees?: string[];
  userId: string;
  author: string;
  authorFaculty?: string;
  professor: string;
  difficulty: number; // Dificultad del examen (1-5)
  attendanceImportance?: number; // Importancia de ir a clase (1-5)
  notesRequired?: number; // Nivel de apuntes necesarios (1-5)
  passRate: number;
  tags: string[];
  comment: string;
  date: string;
  status: 'active' | 'flagged' | 'archived';
  createdAt?: unknown;
  isSeedPreview?: boolean;
}

export type NoteType = 'Apuntes' | 'Resumen' | 'Exámenes resueltos';

export interface StudyNote {
  id: string;
  subjectId: string;
  subjectIds?: string[];
  degrees?: string[];
  title: string;
  type: NoteType;
  author: string;
  authorFaculty?: string;
  userId: string;
  url: string;
  likesCount: number;
  date: string;
  status: 'active' | 'flagged' | 'archived';
  hiddenBySubjectIds?: string[];
  statusBeforeSubjectWithdrawal?: 'active' | 'flagged' | 'archived';
  createdAt?: unknown;
  isSeedPreview?: boolean;
}

export interface NoteLike {
  userId: string;
  createdAt?: unknown;
}

export type MeetupCategory =
  | 'Deporte'
  | 'Grupo de estudio'
  | 'Tardeo / Cañas'
  | 'Gaming / Juegos de mesa'
  | 'Playa / Escapada';

export interface Meetup {
  id: string;
  title: string;
  category: MeetupCategory;
  datetime: string;
  location: string;
  maxSpots: number;
  attendeesCount: number;
  description: string;
  userId: string;
  creatorName: string;
  authorFaculty?: string;
  hermandadId?: string;
  hermandadName?: string;
  hermandadLogo?: string;
  hermandadColor?: string;
  status: 'active' | 'flagged' | 'cancelled';
  createdAt?: unknown;
  previewAttendees?: string[];
  isSeedPreview?: boolean;
}

export interface MeetupAttendee {
  userId: string;
  name: string;
  joinedAt?: unknown;
}

export type SpotCategory =
  | 'Bares y tapas baratas'
  | 'Cafeterías para estudiar'
  | 'Ocio nocturno'
  | 'Copisterías'
  | 'Deporte y gimnasios';

export interface LocalSpot {
  id: string;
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
  rejectionReason?: string;
  status: 'active' | 'pendiente_pago' | 'pending' | 'approved' | 'rejected' | 'flagged' | 'archived';
  paymentTransactionId?: string;
  paidAmountEur?: number;
  paidAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  isSeedPreview?: boolean;
}

export type TutorModality = 'Presencial en Algeciras' | 'Online' | 'Presencial y Online';

export interface TutorOffer {
  id: string;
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
  status: 'active' | 'flagged' | 'archived';
  createdAt?: unknown;
  updatedAt?: unknown;
  whatsapp?: string;
  instagram?: string;
  isSeedPreview?: boolean;
}

export interface TutorContact {
  userId: string;
  whatsapp?: string;
  instagram?: string;
  updatedAt?: unknown;
}

export type CarpoolOrigin = 'La Línea' | 'Los Barrios' | 'San Roque' | 'Tarifa';

export type CarpoolDestination =
  | 'Campus ETSIA / Derecho'
  | 'Facultad de Enfermería (Getares)'
  | 'Campus y Getares';

export interface CarpoolRide {
  id: string;
  userId: string;
  driverName: string;
  authorFaculty?: string;
  origin: CarpoolOrigin;
  destination: CarpoolDestination;
  departureTime: string;
  returnTime: string;
  daysSummary: string;
  seatsAvailable: number;
  passengersCount?: number;
  fuelContribution: number;
  notes: string;
  status: 'active' | 'flagged' | 'archived';
  createdAt?: unknown;
  updatedAt?: unknown;
  whatsapp?: string;
  instagram?: string;
  previewPassengers?: string[];
  isSeedPreview?: boolean;
}

export interface CarpoolPassenger {
  userId: string;
  name: string;
  joinedAt?: unknown;
}

export interface CarpoolContact {
  userId: string;
  whatsapp?: string;
  instagram?: string;
  updatedAt?: unknown;
}

export type ReportTargetCollection =
  | 'housing'
  | 'reviews'
  | 'notes'
  | 'meetups'
  | 'spots'
  | 'tutors'
  | 'carpools'
  | 'hermandades';

export interface ModerationReport {
  id: string;
  targetCollection: ReportTargetCollection;
  targetId: string;
  targetTitle: string;
  reason: string;
  details?: string;
  userId: string;
  reporterName: string;
  status: 'pending' | 'resolved' | 'dismissed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'penalty';
}

export type GradeEvalType = 'Examen' | 'Práctica';

export interface GradeEvalItem {
  id: string;
  name: string;
  type: GradeEvalType;
  grade: number;
  weight: number;
}

export interface AcademicSubjectGrades {
  id: string;
  name: string;
  items: GradeEvalItem[];
}

export interface AcademicCourseRecord {
  id: string;
  userId: string;
  courseName: string;
  orderIndex: number;
  subjects: AcademicSubjectGrades[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AnonymousSuggestion {
  id: string;
  message: string;
  status: 'new' | 'reviewed';
  createdAt?: unknown;
  isLocalOnly?: boolean;
}

export interface DeepLinkFocusTarget {
  tab: NavTab;
  kind:
    | 'housing'
    | 'note'
    | 'review'
    | 'meetup'
    | 'spot'
    | 'carpool'
    | 'subject'
    | 'fiesta'
    | 'hermandad'
    | 'hermandad-invite';
  id: string;
  subjectId?: string;
  nonce: number;
}

export type CalendarEventType = 'Examen' | 'Entrega de práctica' | 'Recordatorio';

export interface PersonalCalendarEvent {
  id: string;
  userId: string;
  title: string;
  type: CalendarEventType;
  date: string; // YYYY-MM-DD
  time?: string;
  notes?: string;
  completed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NoClassNotice {
  id: string;
  date: string; // YYYY-MM-DD
  reason: string;
  isActive: boolean;
  moderatorUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  isLocalOnly?: boolean;
}

export type AcademicAlertType = 'examen' | 'aviso_academico';

export interface AcademicAlert {
  id: string;
  title: string;
  type: AcademicAlertType;
  date: string; // YYYY-MM-DD
  degrees: string[];
  centerId: CenterId;
  subjectId?: string;
  subjectName?: string;
  description: string;
  authorName: string;
  userId: string;
  status: 'active' | 'archived';
  createdAt?: unknown;
  isSeedPreview?: boolean;
}

export interface CollaborationProposal {
  id: string;
  message: string;
  contact?: string;
  userId?: string;
  status: 'new' | 'reviewed';
  createdAt?: unknown;
  isLocalOnly?: boolean;
}

export type PaidPublicationSection = 'pisos' | 'guia';

export interface PublicationFeesConfig {
  id: string;
  precio_publicacion_pisos: number;
  precio_publicacion_guia: number;
  precio_publicacion_fiesta: number;
  currency: 'EUR';
  updatedBy?: string;
  updatedAt?: unknown;
}

export type FiestaCreadorRol = 'empresario' | 'moderador';

export type FiestaEstado =
  | 'pendiente_revision'
  | 'aprobada_pendiente_pago'
  | 'publicada'
  | 'rechazada';

export interface FiestaUniversitaria {
  id: string;
  titulo: string;
  discoteca: string;
  fecha: string;
  imagenUrl: string;
  ticketUrl: string;
  creadorId: string;
  creadorNombre?: string;
  creadorRol: FiestaCreadorRol;
  estado: FiestaEstado;
  tasaAplicada: number;
  tasaPagada: boolean;
  puntosEntrada?: number;
  stripeSessionId?: string | null;
  motivoRechazo?: string;
  contadorClics: number;
  fechaCreacion?: unknown;
  updatedAt?: unknown;
}

export interface TicketPurchaseRecord {
  id: string;
  fiestaId: string;
  fiestaTitulo: string;
  discoteca: string;
  orderId: string;
  userId: string;
  userName?: string;
  puntosAplicados: number;
  status: 'confirmed';
  source: 'moderator_confirmed' | 'webhook';
  confirmedByUid: string;
  createdAt?: unknown;
}

export interface NightlifeEvent {
  id: string;
  venue: string;
  title: string;
  zone?: string;
  priceLabel: string;
  dateLabel: string;
  statusTag?: string;
  description: string;
  imageUrl?: string;
  ticketUrl?: string;
  isActive: boolean;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentTransaction {
  id: string;
  userId: string;
  businessName?: string;
  section: PaidPublicationSection | 'fiestas';
  listingId: string;
  listingTitle: string;
  amountEur: number;
  subtotalEur?: number;
  taxAmountEur?: number;
  taxBehavior?: 'inclusive' | 'exclusive';
  taxRatePercent?: number;
  taxCountry?: string;
  stripeCalculationId?: string;
  currency: 'EUR';
  paymentStatus: 'succeeded' | 'failed';
  paymentMethod: 'google_pay' | 'stripe_element' | 'card_fallback' | 'free_tariff';
  environment: 'TEST' | 'PRODUCTION';
  gateway: string;
  gatewayTransactionId: string;
  tokenDigest: string;
  createdAt?: unknown;
}

export type AvatarCharacterId =
  | 'character-male-a'
  | 'character-male-b'
  | 'character-male-c'
  | 'character-male-d'
  | 'character-male-e'
  | 'character-male-f'
  | 'character-male-g'
  | 'character-female-a'
  | 'character-female-b'
  | 'character-female-c'
  | 'character-female-d'
  | 'character-female-e'
  | 'character-female-f'
  | 'character-robot'
  | 'character-alien'
  | 'character-knight'
  | 'character-zombie';

export type ReputationLevelId =
  | 'novato'
  | 'veterano'
  | 'jefe_facultad'
  | 'leyenda'
  | 'mito_algeciras';

export interface KenneyAvatarCharacter {
  id: AvatarCharacterId;
  name: string;
  shortLabel: string;
  category: 'normal' | 'especial';
  modelUrl: string;
  previewUrl: string;
  requiredPoints: number;
  requiredLevelName: string;
  requiredLevelId: ReputationLevelId;
  accentColor: string;
  tagline: string;
}

export type AvatarBodyBase = 'chico' | 'chica' | 'neutro';

export type AvatarHeadType = 'oval' | 'round' | 'square' | 'chubby';

export type AvatarHairStyleId =
  | 'short'
  | 'side'
  | 'spiky'
  | 'parted'
  | 'wolfcut'
  | 'bob'
  | 'long'
  | 'ponytail'
  | 'bun'
  | 'curly'
  | 'buzz'
  | 'bald';

export type AvatarEyeType = 'classic' | 'sparkle' | 'happy' | 'almond' | 'chill' | 'cool';

export type AvatarBrowType = 'normal' | 'arched' | 'thick' | 'relaxed';

export type AvatarFacialHairType = 'none' | 'stubble' | 'goatee' | 'full';

export type AvatarMouthType = 'smile' | 'grin' | 'smirk' | 'neutral';

export type AvatarOutfitId =
  | 'varsity_uca'
  | 'sudadera_campus'
  | 'camiseta_uca'
  | 'camisa_fiesta'
  | 'crop_top';

export type AvatarPantsId = 'jeans' | 'cargo' | 'chandal' | 'falda';

export type AvatarShoesId = 'urban_white' | 'skate_black' | 'neon_runner' | 'retro_high';

export type AvatarAccessoryId =
  | 'gafas_sol'
  | 'gafas_redondas'
  | 'gorra_uca'
  | 'gorro_pescador'
  | 'pulsera_fiesta'
  | 'pulsera_neon'
  | 'pendientes_aro'
  | 'pendientes_estrella';

export type AvatarSceneTheme = 'club_neon' | 'campus_sunset' | 'vip_gold';

export type AvatarGestureId =
  | 'saludar'
  | 'victoria'
  | 'brazos_cruzados'
  | 'perreo'
  | 'dj_drop'
  | 'brindis'
  | 'selfie'
  | 'confeti';

export interface AvatarGestureCatalogItem {
  id: AvatarGestureId;
  nombre: string;
  emoji: string;
  descripcion: string;
  categoria: 'basico' | 'premium';
  costePuntos: number;
  accentColor: string;
}

export interface AvatarSelectedColors {
  piel: string;
  pelo: string;
  peloDegradado: string;
  ojos: string;
  ropa: string;
  pantalon: string;
  zapatillas: string;
}

export interface AvatarConfig {
  characterId?: AvatarCharacterId;
  coronaDorada?: boolean;
  peanaDorada?: boolean;
  genero: AvatarBodyBase;
  cabezaTipo: AvatarHeadType;
  pielColor: string;
  peloId: AvatarHairStyleId;
  peloColor: string;
  peloDegradadoColor: string;
  ojosTipo: AvatarEyeType;
  ojosColor: string;
  cejasTipo: AvatarBrowType;
  barbaTipo: AvatarFacialHairType;
  bocaTipo: AvatarMouthType;
  ropaId: AvatarOutfitId;
  ropaColor: string;
  pantalonId: AvatarPantsId;
  pantalonColor: string;
  zapatillasId: AvatarShoesId;
  zapatillasColor: string;
  accesoriosIds: AvatarAccessoryId[];
  fondoEscena: AvatarSceneTheme;
  gestoEquipadoId: AvatarGestureId;
  // Synchronized semantic configuration fields
  tipoCara?: AvatarHeadType;
  colorOjos?: string;
  tipoOjos?: AvatarEyeType;
  cejas?: AvatarBrowType;
  tonoPiel?: string;
  parteSuperior?: AvatarOutfitId;
  parteInferior?: AvatarPantsId;
  zapatillas?: AvatarShoesId;
  accesorios?: AvatarAccessoryId[];
  coloresSeleccionados?: AvatarSelectedColors;
}

export interface AvatarUsuario {
  usuarioId: string;
  avatarConfig: AvatarConfig;
  puntosUnilife: number;
  updatedAt?: unknown;
}

export interface GestoDesbloqueado {
  id: string;
  usuarioId: string;
  gestoId: AvatarGestureId;
  costePuntos?: number;
  fechaDesbloqueo?: unknown;
}

export interface FiestaComment {
  id: string;
  fiestaId: string;
  userId: string;
  authorName: string;
  authorFaculty?: string;
  avatarConfig?: AvatarConfig;
  equippedGestureId?: AvatarGestureId;
  text: string;
  status: 'active' | 'flagged';
  createdAt?: unknown;
}

export interface PollOption {
  id: string;
  text: string;
  votes: number;
}

export interface Poll {
  id: string;
  question: string;
  options: PollOption[];
  createdAt?: unknown;
  expiresAt?: unknown | null;
  isActive: boolean;
  totalVotes: number;
  createdBy: string;
}

export interface PollVote {
  optionId: string;
  votedAt?: unknown;
  updatedAt?: unknown;
}

export type PresenceRole = 'student' | 'client' | 'business' | 'moderator' | 'guest';

export interface PresenceSession {
  uid?: string;
  displayName?: string;
  lastSeen?: unknown;
  isOnline: boolean;
  role: PresenceRole;
}

export type ModeratorNotificationType =
  | 'publication_request'
  | 'publication_approved'
  | 'publication_rejected'
  | 'publication_paid';

export type ModeratorNotificationSection = 'pisos' | 'guia' | 'fiestas' | 'hermandades';

export interface ModeratorNotification {
  id: string;
  type: ModeratorNotificationType;
  section: ModeratorNotificationSection;
  targetId: string;
  targetTitle: string;
  actorUid: string;
  businessName?: string;
  amountEur?: number;
  targetStatus:
    | 'pendiente_pago'
    | 'pendiente_revision'
    | 'aprobada_pendiente_pago'
    | 'active'
    | 'publicada'
    | 'approved'
    | 'rejected'
    | 'rechazada';
  message: string;
  read: boolean;
  readAt?: unknown;
  createdAt?: unknown;
}

// ============================================================================
// HERMANDADES (CAMPUS > HERMANDADES)
// ============================================================================

export type HermandadStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'suspended'
  | 'dissolved';

export type HermandadRole =
  | 'presidente'
  | 'vicepresidente'
  | 'tesorero'
  | 'vocal_fiestas'
  | 'vocal_deportes'
  | 'miembro';

export type HermandadSelectionProcess =
  | 'abierta'
  | 'solicitud_preguntas'
  | 'invitacion'
  | 'mixto';

export interface HermandadesConfig {
  id: 'hermandadesConfig';
  minPointsToCreate: number;
  updatedBy?: string;
  updatedAt?: unknown;
}

/** Prepared schema for future group registration to bar events / fiestas with the hermandad's logo */
export interface HermandadEventGroupRegistration {
  eventId: string;
  eventTitle: string;
  registeredByUid: string;
  registeredAt?: unknown;
}

export interface Hermandad {
  id: string;
  name: string;
  nameNormalized: string;
  pendingName?: string;
  pendingNameNormalized?: string;
  pendingNameStatus?: 'none' | 'pending' | 'rejected';
  pendingNameRejectionReason?: string;
  logo: string;
  motto: string;
  primaryColor: string;
  secondaryColor: string;
  description: string;
  rules: string;
  selectionProcess: HermandadSelectionProcess;
  selectionDetails?: string;
  acceptingRequests: boolean;
  status: HermandadStatus;
  rejectionReason?: string;
  creatorUid: string;
  creatorName: string;
  creatorPointsAtCreation: number;
  presidentUid: string;
  presidentName: string;
  memberCount: number;
  /** Prepared data field for future group registration to bar/fiesta events */
  eventGroupRegistrations?: string[];
  foundedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type HermandadJoinSource = 'founder' | 'request' | 'invite';

export interface HermandadMembership {
  userId: string;
  hermandadId: string;
  hermandadName: string;
  role: HermandadRole;
  status: 'pending_creation' | 'active';
  joinedVia?: HermandadJoinSource;
  inviteToken?: string;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export interface HermandadMember {
  userId: string;
  hermandadId: string;
  name: string;
  faculty: string;
  photo?: string;
  role: HermandadRole;
  joinedVia?: HermandadJoinSource;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export interface HermandadInvite {
  token: string;
  hermandadId: string;
  hermandadName: string;
  hermandadLogo: string;
  hermandadMotto: string;
  primaryColor: string;
  secondaryColor: string;
  isActive: boolean;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  revokedAt?: unknown;
  revokedByUid?: string;
}

export interface HermandadPrivateInvitePointer {
  hermandadId: string;
  token: string;
  isActive: boolean;
  status: 'active' | 'disabled' | 'revoked';
  updatedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HermandadInviteLog {
  id: string;
  hermandadId: string;
  userId: string;
  userName: string;
  userFaculty: string;
  userPhoto?: string;
  joinedAt?: unknown;
}

export interface HermandadJoinRequest {
  id: string;
  hermandadId: string;
  userId: string;
  userName: string;
  userFaculty: string;
  userPhoto?: string;
  message: string;
  status: 'pending' | 'accepted' | 'rejected';
  reviewedByUid?: string;
  reviewNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HermandadChatMessage {
  id: string;
  hermandadId: string;
  userId: string;
  authorName: string;
  authorRole: HermandadRole;
  authorPhoto?: string;
  authorFaculty?: string;
  text: string;
  createdAt?: unknown;
}

export interface HermandadWallPost {
  id: string;
  hermandadId: string;
  userId: string;
  authorName: string;
  authorRole: HermandadRole;
  authorPhoto?: string;
  visibility: 'members' | 'public';
  title?: string;
  text: string;
  photo?: string;
  createdAt?: unknown;
}

export interface HermandadPrivateMeetup {
  id: string;
  hermandadId: string;
  title: string;
  category: MeetupCategory;
  datetime: string;
  location: string;
  maxSpots: number;
  attendeesCount: number;
  attendeeUids: string[];
  description: string;
  userId: string;
  creatorName: string;
  status: 'active' | 'cancelled';
  createdAt?: unknown;
}


