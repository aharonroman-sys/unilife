export type UserRole = 'client' | 'moderator';

export type NavTab = 'pisos' | 'academia' | 'clases' | 'quedadas' | 'guia' | 'perfil' | 'moderacion';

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
  barrio: string;
  photo?: string;
  miiConfig?: string;
  careerStartAcademicYear?: number;
  habits: Habits;
  role: UserRole;
  isBanned: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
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

export interface HousingListing {
  id: string;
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
  status: 'active' | 'flagged' | 'archived';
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
  status: 'active' | 'archived';
  createdAt?: unknown;
  isSeedPreview?: boolean;
}

export interface SubjectReview {
  id: string;
  subjectId: string;
  userId: string;
  author: string;
  professor: string;
  difficulty: number;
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
  title: string;
  type: NoteType;
  author: string;
  userId: string;
  url: string;
  likesCount: number;
  date: string;
  status: 'active' | 'flagged' | 'archived';
  createdAt?: unknown;
  isSeedPreview?: boolean;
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
  status: 'active' | 'flagged' | 'archived';
  createdAt?: unknown;
  isSeedPreview?: boolean;
}

export type TutorModality = 'Presencial en Algeciras' | 'Online' | 'Presencial y Online';

export interface TutorOffer {
  id: string;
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

export type ReportTargetCollection = 'housing' | 'reviews' | 'notes' | 'meetups' | 'spots' | 'tutors';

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
  type: 'success' | 'error' | 'info';
}
