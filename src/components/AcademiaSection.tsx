import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  BookOpen,
  BookX,
  ChevronDown,
  Cpu,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  Flag,
  GraduationCap,
  Heart,
  HeartPulse,
  MessageSquarePlus,
  Plus,
  Scale,
  Search,
  SlidersHorizontal,
  ThumbsUp,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { FacultyBadge } from './FacultyBadge';
import { Modal } from './Modal';
import { PhotoPicker } from './PhotoPicker';
import {
  getStudyFacultyLabel,
  getStudyFacultyThemeKey,
  StudyMotifsOverlay,
  type StudyFacultyThemeKey,
} from './StudyMotifsOverlay';
import { uploadPhotoSmart } from '../lib/imageUtils';
import { ACADEMIC_CENTERS } from '../data/campusData';
import {
  checkUserLikedNote,
  createNote,
  createNoteWithFile,
  createReview,
  createSubject,
  deleteContentItem,
  fetchChunkedNoteBlob,
  toggleNoteLike,
} from '../services/firestoreService';
import type {
  CenterId,
  DeepLinkFocusTarget,
  NoteType,
  ReportTargetCollection,
  StudyNote,
  Subject,
  SubjectReview,
  UserProfile,
} from '../types/unilife';

interface AcademiaSectionProps {
  subjects: Subject[];
  reviews: SubjectReview[];
  notes: StudyNote[];
  user: User | null;
  userProfile: UserProfile | null;
  isModerator: boolean;
  favorites: string[];
  focusTarget?: DeepLinkFocusTarget | null;
  onConsumeFocusTarget?: () => void;
  onToggleFavorite: (itemKey: string) => void;
  onRequireAuth: () => void;
  onReport: (col: ReportTargetCollection, id: string, title: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const REVIEW_TAGS = [
  'Cae mucho de seminarios',
  'Importa mucho la asistencia',
  'Hacer exámenes de años anteriores',
  'Evaluación continua recomendable',
];

function getDifficultyMeta(avg: number) {
  if (!avg) return { label: 'Sin valoraciones', color: 'text-slate-500' };
  if (avg < 2.5) return { label: 'Fácil', color: 'text-emerald-600' };
  if (avg <= 3.6) return { label: 'Media', color: 'text-amber-600' };
  return { label: 'Difícil', color: 'text-rose-600' };
}

function resolveSubjectThemeKey(
  centerId?: CenterId,
  degrees?: string[]
): StudyFacultyThemeKey {
  if (centerId === 'enfermeria' || centerId === 'derecho' || centerId === 'etsia') {
    return centerId;
  }
  return getStudyFacultyThemeKey((degrees || []).join(' '));
}

function getSubjectThemeVisuals(key: StudyFacultyThemeKey) {
  if (key === 'enfermeria') {
    return {
      heroClass: 'study-hero-enfermeria',
      cardClass: 'study-card-enfermeria',
      accentText: 'text-emerald-600 dark:text-emerald-400',
      hoverTitle: 'group-hover:text-emerald-600 dark:group-hover:text-emerald-400',
      badgeClass:
        'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      buttonClass: 'bg-emerald-600 hover:bg-emerald-700',
      filterActiveClass: 'bg-emerald-600 text-white border-emerald-600',
      centerActiveClass: 'bg-emerald-600 text-white border-emerald-600',
      centerIconIdleClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
      chipActiveClass:
        'bg-emerald-500/12 text-emerald-700 border-emerald-500/30 dark:text-emerald-300',
      barFillClass: 'bg-emerald-600',
    };
  }
  if (key === 'derecho') {
    return {
      heroClass: 'study-hero-derecho',
      cardClass: 'study-card-derecho',
      accentText: 'text-amber-700 dark:text-amber-300',
      hoverTitle: 'group-hover:text-amber-700 dark:group-hover:text-amber-300',
      badgeClass:
        'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/30',
      buttonClass: 'bg-amber-600 hover:bg-amber-700',
      filterActiveClass: 'bg-amber-600 text-white border-amber-600',
      centerActiveClass: 'bg-amber-600 text-white border-amber-600',
      centerIconIdleClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
      chipActiveClass:
        'bg-amber-500/12 text-amber-800 border-amber-500/30 dark:text-amber-300',
      barFillClass: 'bg-amber-600',
    };
  }
  return {
    heroClass: 'study-hero-etsia',
    cardClass: 'study-card-etsia',
    accentText: 'text-[#2563EB] dark:text-blue-400',
    hoverTitle: 'group-hover:text-[#2563EB] dark:group-hover:text-blue-400',
    badgeClass:
      'bg-blue-500/12 text-[#2563EB] dark:text-blue-300 border-blue-500/30',
    buttonClass: 'bg-[#2563EB] hover:bg-blue-700',
    filterActiveClass: 'bg-[#2563EB] text-white border-[#2563EB]',
    centerActiveClass: 'bg-[#2563EB] text-white border-[#2563EB]',
    centerIconIdleClass: 'bg-blue-500/12 text-[#2563EB] dark:text-blue-400',
    chipActiveClass:
      'bg-blue-500/12 text-[#2563EB] border-blue-500/30 dark:text-blue-300',
    barFillClass: 'bg-[#2563EB]',
  };
}

export function AcademiaSection({
  subjects,
  reviews,
  notes,
  user,
  userProfile,
  isModerator,
  favorites,
  focusTarget,
  onConsumeFocusTarget,
  onToggleFavorite,
  onRequireAuth,
  onReport,
  onNotify,
}: AcademiaSectionProps) {
  const [selectedCenter, setSelectedCenter] = useState<'all' | CenterId>('all');
  const [selectedDegree, setSelectedDegree] = useState('Todos');
  const [search, setSearch] = useState('');
  const [activeSubjectId, setActiveSubjectId] = useState<string | null>(null);
  const [subjectTab, setSubjectTab] = useState<'reviews' | 'notes'>('reviews');
  const [notesFilter, setNotesFilter] = useState<'Todos' | NoteType>('Todos');
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);
  const [detailReview, setDetailReview] = useState<SubjectReview | null>(null);

  const [likedNotes, setLikedNotes] = useState<Record<string, boolean>>({});
  const [likingId, setLikingId] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Modals
  const [addSubjectOpen, setAddSubjectOpen] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [noteModalOpen, setNoteModalOpen] = useState(false);

  // Form states
  const [subjCenter, setSubjCenter] = useState<CenterId>('enfermeria');
  const [subjDegree, setSubjDegree] = useState(ACADEMIC_CENTERS[0].degrees[0]);
  const [subjName, setSubjName] = useState('');

  const [revProfessor, setRevProfessor] = useState('');
  const [revDifficulty, setRevDifficulty] = useState(3);
  const [revAttendance, setRevAttendance] = useState(3);
  const [revNotesRequired, setRevNotesRequired] = useState(4);
  const [revPassRate, setRevPassRate] = useState(70);
  const [revTags, setRevTags] = useState<string[]>([]);
  const [revComment, setRevComment] = useState('');

  const [noteTitle, setNoteTitle] = useState('');
  const [noteType, setNoteType] = useState<NoteType>('Apuntes');
  const [noteUrl, setNoteUrl] = useState('');
  const [noteFile, setNoteFile] = useState<File | null>(null);
  const [notePhoto, setNotePhoto] = useState('');
  const [previewNote, setPreviewNote] = useState<StudyNote | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewFileName, setPreviewFileName] = useState<string>('apuntes.pdf');
  const [previewMimeType, setPreviewMimeType] = useState<string>('application/pdf');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!previewNote) {
      setPreviewBlobUrl(null);
      setPreviewLoading(false);
      return;
    }

    if (previewNote.url.startsWith('data:application/pdf')) {
      try {
        const [header, base64] = previewNote.url.split(',');
        const mime = header.match(/:(.*?);/)?.[1] || 'application/pdf';
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: mime });
        const objectUrl = URL.createObjectURL(blob);
        setPreviewMimeType(mime);
        setPreviewFileName(`${previewNote.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
        setPreviewBlobUrl(objectUrl);
        return () => {
          URL.revokeObjectURL(objectUrl);
        };
      } catch {
        setPreviewBlobUrl(null);
      }
      return;
    }

    if (previewNote.url.startsWith('firestore-chunked://')) {
      let cancelled = false;
      let createdUrl: string | null = null;
      setPreviewLoading(true);
      setPreviewBlobUrl(null);
      fetchChunkedNoteBlob(previewNote.url)
        .then((res) => {
          if (cancelled) {
            URL.revokeObjectURL(res.blobUrl);
            return;
          }
          createdUrl = res.blobUrl;
          setPreviewBlobUrl(res.blobUrl);
          setPreviewMimeType(res.mimeType);
          setPreviewFileName(res.fileName);
        })
        .catch(() => {
          if (!cancelled) {
            onNotify('No se pudo cargar el documento desde Firestore', 'error');
          }
        })
        .finally(() => {
          if (!cancelled) setPreviewLoading(false);
        });
      return () => {
        cancelled = true;
        if (createdUrl) URL.revokeObjectURL(createdUrl);
      };
    }

    setPreviewBlobUrl(null);
    setPreviewLoading(false);
  }, [previewNote, onNotify]);

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === activeSubjectId) || null,
    [subjects, activeSubjectId]
  );

  useEffect(() => {
    if (!focusTarget || focusTarget.tab !== 'academia') return;
    if (focusTarget.kind === 'note') {
      const targetNote = notes.find((n) => n.id === focusTarget.id);
      const subjId = focusTarget.subjectId || targetNote?.subjectId;
      if (subjId) {
        setSelectedCenter('all');
        setSelectedDegree('Todos');
        setSearch('');
        setActiveSubjectId(subjId);
        setSubjectTab('notes');
        setNotesFilter('Todos');
        if (targetNote) {
          setPreviewNote(targetNote);
          setHighlightedItemId(targetNote.id);
          window.setTimeout(() => {
            const el = document.getElementById(`academia-note-${targetNote.id}`);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 90);
          window.setTimeout(() => {
            setHighlightedItemId((curr) => (curr === targetNote.id ? null : curr));
          }, 2400);
        }
      }
    } else if (focusTarget.kind === 'review') {
      const targetRev = reviews.find((r) => r.id === focusTarget.id);
      const subjId = focusTarget.subjectId || targetRev?.subjectId;
      if (subjId) {
        setSelectedCenter('all');
        setSelectedDegree('Todos');
        setSearch('');
        setActiveSubjectId(subjId);
        setSubjectTab('reviews');
        if (targetRev) {
          setDetailReview(targetRev);
          setHighlightedItemId(targetRev.id);
          window.setTimeout(() => {
            const el = document.getElementById(`academia-review-${targetRev.id}`);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 90);
          window.setTimeout(() => {
            setHighlightedItemId((curr) => (curr === targetRev.id ? null : curr));
          }, 2400);
        }
      }
    } else if (focusTarget.kind === 'subject') {
      const subjId = focusTarget.subjectId || focusTarget.id;
      if (subjId) {
        setSelectedCenter('all');
        setSelectedDegree('Todos');
        setSearch('');
        setActiveSubjectId(subjId);
        setSubjectTab('reviews');
      }
    }
    onConsumeFocusTarget?.();
  }, [focusTarget, notes, reviews, onConsumeFocusTarget]);

  // Check which notes in active subject the current user has liked
  useEffect(() => {
    if (!user || !activeSubjectId) {
      setLikedNotes({});
      return;
    }
    const subjectNotes = notes.filter((n) => n.subjectId === activeSubjectId && !n.isSeedPreview);
    Promise.all(
      subjectNotes.map(async (n) => {
        const liked = await checkUserLikedNote(n.id, user.uid);
        return [n.id, liked] as const;
      })
    ).then((pairs) => {
      const next: Record<string, boolean> = {};
      for (const [id, val] of pairs) next[id] = val;
      setLikedNotes(next);
    });
  }, [user, activeSubjectId, notes]);

  const availableCenters = useMemo(
    () =>
      selectedCenter === 'all'
        ? ACADEMIC_CENTERS
        : ACADEMIC_CENTERS.filter((c) => c.id === selectedCenter),
    [selectedCenter]
  );

  const availableDegrees = useMemo(
    () => availableCenters.flatMap((c) => c.degrees),
    [availableCenters]
  );

  const filteredSubjects = useMemo(() => {
    return subjects.filter((s) => {
      if (s.status !== 'active') return false;
      if (selectedCenter !== 'all' && s.centerId !== selectedCenter) return false;
      if (selectedDegree !== 'Todos' && !(s.degrees || []).includes(selectedDegree)) return false;
      if (search.trim()) {
        if (!s.name.toLowerCase().includes(search.toLowerCase())) return false;
      }
      return true;
    });
  }, [subjects, selectedCenter, selectedDegree, search]);

  const getSubjectStats = (subjectId: string) => {
    const revs = reviews.filter((r) => r.subjectId === subjectId && r.status === 'active');
    const notesCount = notes.filter((n) => n.subjectId === subjectId && n.status === 'active').length;
    if (!revs.length) {
      return {
        count: 0,
        avgDiff: 0,
        avgAttendance: 0,
        avgNotesReq: 0,
        avgPass: null as number | null,
        notesCount,
      };
    }
    const avgDiff = Number(
      (revs.reduce((acc, r) => acc + Number(r.difficulty), 0) / revs.length).toFixed(1)
    );
    const avgAttendance = Number(
      (
        revs.reduce((acc, r) => acc + Number(r.attendanceImportance ?? 3), 0) / revs.length
      ).toFixed(1)
    );
    const avgNotesReq = Number(
      (
        revs.reduce((acc, r) => acc + Number(r.notesRequired ?? 3), 0) / revs.length
      ).toFixed(1)
    );
    const avgPass = Math.round(
      revs.reduce((acc, r) => acc + Number(r.passRate || 65), 0) / revs.length
    );
    return { count: revs.length, avgDiff, avgAttendance, avgNotesReq, avgPass, notesCount };
  };

  const guardAction = (fn: () => void) => {
    if (!user) {
      onNotify('Inicia sesión para publicar o valorar', 'info');
      onRequireAuth();
      return;
    }
    if (userProfile?.isBanned) {
      onNotify('Tu cuenta está suspendida', 'error');
      return;
    }
    fn();
  };

  const handleToggleLike = async (note: StudyNote) => {
    if (!user) {
      onNotify('Inicia sesión para valorar apuntes', 'info');
      onRequireAuth();
      return;
    }
    if (note.isSeedPreview) {
      setLikedNotes((prev) => ({ ...prev, [note.id]: !prev[note.id] }));
      onNotify('Vista previa: inicia sesión como moderador para sincronizar el catálogo en Firestore', 'info');
      return;
    }
    setLikingId(note.id);
    try {
      const currently = Boolean(likedNotes[note.id]);
      const next = await toggleNoteLike(note.id, user.uid, currently);
      setLikedNotes((prev) => ({ ...prev, [note.id]: next }));
    } catch {
      onNotify('No se pudo actualizar tu valoración', 'error');
    } finally {
      setLikingId(null);
    }
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    try {
      await createSubject({
        centerId: subjCenter,
        degrees: [subjDegree],
        name: subjName,
        userId: user.uid,
      });
      setAddSubjectOpen(false);
      setSubjName('');
      onNotify('Asignatura añadida al catálogo');
    } catch {
      onNotify('Error al guardar asignatura', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeSubject) return;
    if (activeSubject.isSeedPreview) {
      onNotify('Primero sincroniza el catálogo en Firestore desde Moderación', 'info');
      return;
    }
    setBusy(true);
    try {
      await createReview({
        subjectId: activeSubject.id,
        degrees: activeSubject.degrees,
        userId: user.uid,
        author: userProfile?.name || user.displayName || 'Estudiante UCA',
        authorFaculty: userProfile?.faculty,
        professor: revProfessor,
        difficulty: revDifficulty,
        attendanceImportance: revAttendance,
        notesRequired: revNotesRequired,
        passRate: revPassRate,
        tags: revTags,
        comment: revComment,
      });
      setReviewModalOpen(false);
      setRevProfessor('');
      setRevComment('');
      setRevTags([]);
      onNotify('Opinión publicada (+15 Créditos UniLife)');
    } catch {
      onNotify('Error al publicar opinión', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeSubject) return;
    if (activeSubject.isSeedPreview) {
      onNotify('Primero sincroniza el catálogo en Firestore desde Moderación', 'info');
      return;
    }
    setBusy(true);
    setUploadProgress(0);
    try {
      const authorName = userProfile?.name || user.displayName || 'Estudiante UCA';
      if (noteFile) {
        await createNoteWithFile({
          subjectId: activeSubject.id,
          degrees: activeSubject.degrees,
          title: noteTitle,
          type: noteType,
          author: authorName,
          authorFaculty: userProfile?.faculty,
          userId: user.uid,
          file: noteFile,
          onProgress: setUploadProgress,
        });
      } else {
        let finalUrl = noteUrl.trim();
        if (!finalUrl && notePhoto) {
          finalUrl = await uploadPhotoSmart('notes', user.uid, notePhoto);
        }
        if (!finalUrl) {
          onNotify('Indica un enlace, sube un archivo o haz una foto de tus apuntes', 'error');
          return;
        }
        await createNote({
          subjectId: activeSubject.id,
          degrees: activeSubject.degrees,
          title: noteTitle,
          type: noteType,
          author: authorName,
          authorFaculty: userProfile?.faculty,
          userId: user.uid,
          url: finalUrl,
        });
      }
      setNoteModalOpen(false);
      setNoteTitle('');
      setNoteUrl('');
      setNoteFile(null);
      setNotePhoto('');
      setUploadProgress(0);
      onNotify('Apuntes compartidos con la comunidad');
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo subir el archivo; usa un enlace o fotografía directa';
      onNotify(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  // SUBJECT DETAIL VIEW
  if (activeSubject) {
    const center = ACADEMIC_CENTERS.find((c) => c.id === activeSubject.centerId);
    const subjectThemeKey = resolveSubjectThemeKey(
      activeSubject.centerId,
      activeSubject.degrees
    );
    const subjectVisuals = getSubjectThemeVisuals(subjectThemeKey);
    const stats = getSubjectStats(activeSubject.id);
    const diffMeta = getDifficultyMeta(stats.avgDiff);
    const subjectReviews = reviews.filter(
      (r) => r.subjectId === activeSubject.id && r.status === 'active'
    );
    const subjectNotes = notes.filter(
      (n) =>
        n.subjectId === activeSubject.id &&
        n.status === 'active' &&
        (notesFilter === 'Todos' || n.type === notesFilter)
    );

    return (
      <section aria-label={activeSubject.name}>
        <button
          type="button"
          onClick={() => setActiveSubjectId(null)}
          className="inline-flex items-center gap-2 min-h-[40px] text-sm font-semibold text-slate-600 hover:opacity-80 mb-3 sm:mb-4 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver al catálogo de asignaturas</span>
        </button>

        <div
          className={`relative overflow-hidden theme-card ${subjectVisuals.heroClass} animate-party-hero rounded-2xl border p-4 sm:p-6 mb-5 sm:mb-6 space-y-4 sm:space-y-5`}
        >
          <StudyMotifsOverlay facultyKey={subjectThemeKey} studyKey={1} isHero />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${subjectVisuals.badgeClass}`}
                >
                  {getStudyFacultyLabel(subjectThemeKey)}
                </span>
                <p className={`text-xs font-semibold ${subjectVisuals.accentText}`}>
                  {center?.shortName} ·{' '}
                  <span className={diffMeta.color}>Dificultad {diffMeta.label}</span>
                </p>
              </div>
              <h1 className="font-display text-xl sm:text-3xl font-extrabold text-slate-900">
                {activeSubject.name}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                {(activeSubject.degrees || []).join(' · ')}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 sm:gap-6 shrink-0 pt-3.5 sm:pt-4 lg:pt-0 border-t lg:border-t-0 lg:border-l border-slate-200/60 lg:pl-6">
              <div>
                <p className="text-xs text-slate-500">Aprobados</p>
                <p className="font-display text-lg sm:text-xl font-extrabold text-emerald-600 tabular-nums mt-0.5">
                  {stats.avgPass !== null ? `${stats.avgPass}%` : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Reseñas</p>
                <p className="font-display text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                  {stats.count}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Apuntes</p>
                <p className={`font-display text-lg sm:text-xl font-extrabold ${subjectVisuals.accentText} tabular-nums mt-0.5`}>
                  {stats.notesCount}
                </p>
              </div>
            </div>
          </div>

          {/* 3-Bar Termómetro de Asignatura */}
          <div className="relative z-10 pt-4 border-t border-slate-200/60">
            <p className="text-xs font-bold text-slate-700 mb-3">
              Termómetro de Asignatura (media de estudiantes)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-semibold text-slate-600">Dificultad del examen</span>
                  <span className="font-bold text-rose-500 tabular-nums">
                    {stats.avgDiff ? `${stats.avgDiff}/5` : '—'}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200/70 overflow-hidden">
                  <div
                    className="h-full bg-rose-500 rounded-full transition-all"
                    style={{ width: `${(stats.avgDiff / 5) * 100}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-semibold text-slate-600">Importancia de ir a clase</span>
                  <span className="font-bold text-amber-500 tabular-nums">
                    {stats.avgAttendance ? `${stats.avgAttendance}/5` : '—'}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200/70 overflow-hidden">
                  <div
                    className="h-full bg-amber-500 rounded-full transition-all"
                    style={{ width: `${(stats.avgAttendance / 5) * 100}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-semibold text-slate-600">Nivel de apuntes necesarios</span>
                  <span className={`font-bold ${subjectVisuals.accentText} tabular-nums`}>
                    {stats.avgNotesReq ? `${stats.avgNotesReq}/5` : '—'}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200/70 overflow-hidden">
                  <div
                    className={`h-full ${subjectVisuals.barFillClass} rounded-full transition-all`}
                    style={{ width: `${(stats.avgNotesReq / 5) * 100}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200/70 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setSubjectTab('reviews')}
              className={`flex-1 sm:flex-initial min-h-[40px] px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                subjectTab === 'reviews'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Opiniones ({subjectReviews.length})
            </button>
            <button
              type="button"
              onClick={() => setSubjectTab('notes')}
              className={`flex-1 sm:flex-initial min-h-[40px] px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                subjectTab === 'notes'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Apuntes ({notes.filter((n) => n.subjectId === activeSubject.id && n.status === 'active').length})
            </button>
          </div>

          {subjectTab === 'reviews' ? (
            <button
              type="button"
              onClick={() => guardAction(() => setReviewModalOpen(true))}
              className={`w-full sm:w-auto min-h-[42px] px-4 py-2.5 rounded-xl ${subjectVisuals.buttonClass} text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer`}
            >
              <MessageSquarePlus className="w-4 h-4" />
              <span>Publicar opinión</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => guardAction(() => setNoteModalOpen(true))}
              className={`w-full sm:w-auto min-h-[42px] px-4 py-2.5 rounded-xl ${subjectVisuals.buttonClass} text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer`}
            >
              <UploadCloud className="w-4 h-4" />
              <span>Subir apuntes</span>
            </button>
          )}
        </div>

        {subjectTab === 'reviews' ? (
          <div className="space-y-4">
            {subjectReviews.length === 0 ? (
              <div
                className={`relative overflow-hidden theme-card ${subjectVisuals.cardClass} rounded-2xl border p-8 text-center`}
              >
                <StudyMotifsOverlay facultyKey={subjectThemeKey} studyKey={1} seed={1} />
                <div className="relative z-10">
                  <p className="font-bold text-slate-800">Aún no hay reseñas para esta asignatura</p>
                  <p className="text-sm text-slate-500 mt-1">
                    Sé el primero en contar qué tal el profesor y cómo aprobar.
                  </p>
                </div>
              </div>
            ) : (
              subjectReviews.map((rev, idx) => {
                const rm = getDifficultyMeta(rev.difficulty);
                const canDelete = Boolean(
                  user && !rev.isSeedPreview && (rev.userId === user.uid || isModerator)
                );
                const att = rev.attendanceImportance ?? 3;
                const notesReq = rev.notesRequired ?? 3;
                return (
                  <article
                    id={`academia-review-${rev.id}`}
                    key={rev.id}
                    className={`relative overflow-hidden theme-card ${subjectVisuals.cardClass} rounded-2xl border p-4 sm:p-5 space-y-3 transition-all ${
                      highlightedItemId === rev.id ? 'ring-2 ring-[#2563EB] shadow-lg' : ''
                    }`}
                  >
                    <StudyMotifsOverlay facultyKey={subjectThemeKey} studyKey={1} seed={idx + 1} />
                    <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-slate-900 text-base">{rev.professor}</h3>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5">
                          <p className="text-xs text-slate-500">
                            Por {rev.author} · {rev.date}
                          </p>
                          <FacultyBadge faculty={rev.authorFaculty} compact />
                        </div>
                      </div>
                      <div className="text-xs font-semibold tabular-nums flex items-center gap-3">
                        <span className={rm.color}>{rm.label}</span>
                        <span className="text-emerald-600">{rev.passRate}% aprobados</span>
                      </div>
                    </div>

                    {/* Per-review 3-bar Subject Thermometer */}
                    <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50/85 border border-slate-200/70 text-xs">
                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-600">Examen</span>
                          <span className="font-bold text-rose-500 tabular-nums">{rev.difficulty}/5</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200/70 overflow-hidden">
                          <div className="h-full bg-rose-500 rounded-full" style={{ width: `${(rev.difficulty / 5) * 100}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-600">Ir a clase</span>
                          <span className="font-bold text-amber-500 tabular-nums">{att}/5</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200/70 overflow-hidden">
                          <div className="h-full bg-amber-500 rounded-full" style={{ width: `${(att / 5) * 100}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-600">Nivel apuntes</span>
                          <span className={`font-bold ${subjectVisuals.accentText} tabular-nums`}>{notesReq}/5</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200/70 overflow-hidden">
                          <div className={`h-full ${subjectVisuals.barFillClass} rounded-full`} style={{ width: `${(notesReq / 5) * 100}%` }} />
                        </div>
                      </div>
                    </div>

                    {rev.tags && rev.tags.length > 0 && (
                      <p className={`relative z-10 text-xs font-medium ${subjectVisuals.accentText}`}>
                        {rev.tags.join(' · ')}
                      </p>
                    )}

                    <p className="relative z-10 text-sm text-slate-700 leading-relaxed">{rev.comment}</p>

                    <div className="relative z-10 flex items-center justify-between pt-2 border-t border-slate-200/60">
                      {user && !rev.isSeedPreview ? (
                        <button
                          type="button"
                          onClick={() => onReport('reviews', rev.id, `${rev.professor} — ${activeSubject.name}`)}
                          className="text-[11px] font-medium text-slate-400 hover:text-rose-600 inline-flex items-center gap-1"
                        >
                          <Flag className="w-3 h-3" /> Reportar
                        </button>
                      ) : (
                        <span />
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteContentItem('reviews', rev.id);
                            onNotify('Reseña eliminada', 'info');
                          }}
                          className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Eliminar
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        ) : (
          <div>
            <div className="flex flex-wrap gap-2 mb-4">
              {(['Todos', 'Apuntes', 'Resumen', 'Exámenes resueltos'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setNotesFilter(t)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    notesFilter === t
                      ? subjectVisuals.filterActiveClass
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {subjectNotes.length === 0 ? (
                <div
                  className={`col-span-full relative overflow-hidden theme-card ${subjectVisuals.cardClass} rounded-2xl border p-8 text-center`}
                >
                  <StudyMotifsOverlay facultyKey={subjectThemeKey} studyKey={1} seed={2} />
                  <div className="relative z-10">
                    <p className="font-bold text-slate-800">No hay archivos en esta categoría</p>
                    <p className="text-sm text-slate-500 mt-1">
                      Comparte un enlace de Drive o archivo PDF para ayudar a tus compis.
                    </p>
                  </div>
                </div>
              ) : (
                subjectNotes.map((note, idx) => {
                  const isLiked = Boolean(likedNotes[note.id]);
                  const canDelete = Boolean(
                    user && !note.isSeedPreview && (note.userId === user.uid || isModerator)
                  );
                  return (
                    <article
                      id={`academia-note-${note.id}`}
                      key={note.id}
                      className={`relative overflow-hidden theme-card ${subjectVisuals.cardClass} rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all ${
                        highlightedItemId === note.id ? 'ring-2 ring-[#2563EB] shadow-lg' : ''
                      }`}
                    >
                      <StudyMotifsOverlay facultyKey={subjectThemeKey} studyKey={1} seed={idx + 4} />

                      <div className="relative z-10">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <p className={`text-xs font-semibold ${subjectVisuals.accentText}`}>
                            {note.type} · <span className="text-slate-400 font-normal">{note.date}</span>
                          </p>
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(`notes:${note.id}`)}
                            aria-label="Guardar apunte en favoritos"
                            className={`p-1 rounded-lg cursor-pointer ${
                              favorites.includes(`notes:${note.id}`)
                                ? 'text-rose-500'
                                : 'text-slate-400 hover:text-rose-500'
                            }`}
                          >
                            <Heart
                              className={`w-4 h-4 ${
                                favorites.includes(`notes:${note.id}`) ? 'fill-current' : ''
                              }`}
                            />
                          </button>
                        </div>
                        <h3 className="font-bold text-slate-900 text-base leading-snug mb-1.5">
                          {note.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs text-slate-500">Subido por {note.author}</p>
                          <FacultyBadge faculty={note.authorFaculty} compact />
                        </div>
                      </div>

                      <div className="relative z-10 flex items-center justify-between pt-3 border-t border-slate-200/60">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            disabled={likingId === note.id}
                            onClick={() => handleToggleLike(note)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer tabular-nums ${
                              isLiked
                                ? subjectVisuals.chipActiveClass
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                            <span>{note.likesCount || 0}</span>
                          </button>

                          {user && !note.isSeedPreview && (
                            <button
                              type="button"
                              onClick={() => onReport('notes', note.id, note.title)}
                              className="text-[11px] font-medium text-slate-400 hover:text-rose-600 inline-flex items-center gap-1"
                            >
                              <Flag className="w-3 h-3" />
                            </button>
                          )}

                          {canDelete && (
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteContentItem('notes', note.id);
                                onNotify('Apuntes eliminados', 'info');
                              }}
                              className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {note.url.startsWith('data:image/') ? (
                          <button
                            type="button"
                            onClick={() => setPreviewNote(note)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ${subjectVisuals.buttonClass} text-white text-xs font-semibold transition-colors cursor-pointer`}
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Ver foto</span>
                          </button>
                        ) : note.url.startsWith('data:application/pdf') ||
                          note.url.startsWith('firestore-chunked://') ? (
                          <button
                            type="button"
                            onClick={() => setPreviewNote(note)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ${subjectVisuals.buttonClass} text-white text-xs font-semibold transition-colors cursor-pointer`}
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Ver documento</span>
                          </button>
                        ) : note.url.startsWith('data:') ? (
                          <a
                            href={note.url}
                            download={`${note.title.replace(/[^a-zA-Z0-9_-]/g, '_')}`}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ${subjectVisuals.buttonClass} text-white text-xs font-semibold transition-colors`}
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Descargar</span>
                          </a>
                        ) : (
                          <a
                            href={note.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ${subjectVisuals.buttonClass} text-white text-xs font-semibold transition-colors`}
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Abrir</span>
                          </a>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Review Modal */}
        <Modal
          isOpen={reviewModalOpen}
          onClose={() => setReviewModalOpen(false)}
          title={`Opinión · ${activeSubject.name}`}
        >
          <form onSubmit={handleCreateReview} className="p-4 sm:p-5 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Profesor/a
                  </label>
                  <input
                    required
                    minLength={2}
                    maxLength={100}
                    value={revProfessor}
                    onChange={(e) => setRevProfessor(e.target.value)}
                    placeholder="Ej. Prof. García López"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs font-bold text-slate-700">Termómetro de Asignatura (1 a 5)</p>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-600">Dificultad del examen</span>
                      <span className="font-bold text-rose-500 tabular-nums">{revDifficulty}/5</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      value={revDifficulty}
                      onChange={(e) => setRevDifficulty(Number(e.target.value))}
                      className="w-full accent-rose-500 cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-600">Importancia de ir a clase</span>
                      <span className="font-bold text-amber-500 tabular-nums">{revAttendance}/5</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      value={revAttendance}
                      onChange={(e) => setRevAttendance(Number(e.target.value))}
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-600">Nivel de apuntes necesarios</span>
                      <span className="font-bold text-[#2563EB] tabular-nums">{revNotesRequired}/5</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      value={revNotesRequired}
                      onChange={(e) => setRevNotesRequired(Number(e.target.value))}
                      className="w-full accent-[#2563EB] cursor-pointer"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    % Aprobados percibido
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    required
                    value={revPassRate}
                    onChange={(e) => setRevPassRate(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Claves para aprobar
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {REVIEW_TAGS.map((t) => (
                      <label
                        key={t}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={revTags.includes(t)}
                          onChange={(e) =>
                            setRevTags((prev) =>
                              e.target.checked ? [...prev, t] : prev.filter((x) => x !== t)
                            )
                          }
                          className="accent-[#2563EB]"
                        />
                        {t}
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Tu experiencia y consejos
                  </label>
                  <textarea
                    required
                    minLength={5}
                    maxLength={1000}
                    rows={3}
                    value={revComment}
                    onChange={(e) => setRevComment(e.target.value)}
                    placeholder="Explica cómo son los exámenes, prácticas o seminarios..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold"
                >
                  {busy ? 'Publicando...' : 'Publicar opinión'}
                </button>
              </form>
        </Modal>

        {/* Note Modal */}
        <Modal
          isOpen={noteModalOpen}
          onClose={() => !busy && setNoteModalOpen(false)}
          title={`Material · ${activeSubject.name}`}
        >
          <form onSubmit={handleCreateNote} className="p-4 sm:p-5 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Título del documento
                  </label>
                  <input
                    required
                    minLength={3}
                    maxLength={160}
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Ej. Apuntes completos Tema 1-6 + Ejercicios"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Tipo de material
                  </label>
                  <select
                    value={noteType}
                    onChange={(e) => setNoteType(e.target.value as NoteType)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  >
                    <option value="Apuntes">Apuntes</option>
                    <option value="Resumen">Resumen</option>
                    <option value="Exámenes resueltos">Exámenes resueltos</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Enlace (Google Drive, Notion, Dropbox...)
                  </label>
                  <input
                    type="url"
                    maxLength={1000}
                    value={noteUrl}
                    onChange={(e) => setNoteUrl(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <PhotoPicker
                  value={notePhoto}
                  onChange={setNotePhoto}
                  facingMode="environment"
                  shape="wide"
                  label="Foto de apuntes / pizarra (galería o cámara)"
                  onNotify={onNotify}
                />

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    O sube un documento (PDF, DOCX · hasta 8 MB)
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,application/pdf"
                    onChange={(e) => setNoteFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-[#2563EB]"
                  />
                  {noteFile && (
                    <div className="mt-2 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-xs">
                      <span className="truncate font-medium text-slate-800">
                        {noteFile.name} (
                        {noteFile.size >= 1024 * 1024
                          ? `${(noteFile.size / (1024 * 1024)).toFixed(2)} MB`
                          : `${Math.max(1, Math.round(noteFile.size / 1024))} KB`}
                        )
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setNoteFile(null)}
                        className="text-rose-600 hover:text-rose-700 font-semibold shrink-0 disabled:opacity-50"
                      >
                        Quitar
                      </button>
                    </div>
                  )}
                  {busy && uploadProgress > 0 && (
                    <div className="mt-2 space-y-1">
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-[#2563EB] transition-all duration-200"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                      <p className="text-[11px] font-medium text-slate-500 text-right tabular-nums">
                        Subiendo... {uploadProgress}%
                      </p>
                    </div>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {busy
                    ? uploadProgress > 0
                      ? `Subiendo material (${uploadProgress}%)...`
                      : 'Subiendo material...'
                    : 'Compartir material'}
                </button>
              </form>
        </Modal>

        {/* Image / PDF Note Viewer Modal */}
        <Modal
          isOpen={Boolean(previewNote)}
          onClose={() => setPreviewNote(null)}
          title={previewNote?.title || 'Apuntes'}
          maxWidthClass={
            previewNote?.url.startsWith('data:image/') ? 'max-w-lg' : 'max-w-3xl'
          }
        >
          {previewNote && (
            <div className="p-4 space-y-3">
              {previewNote.url.startsWith('data:image/') ? (
                <>
                  <img
                    src={previewNote.url}
                    alt={previewNote.title}
                    className="w-full rounded-xl border border-slate-200 object-contain max-h-[60dvh] bg-slate-50"
                  />
                  <a
                    href={previewNote.url}
                    download={`${previewNote.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.jpg`}
                    className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    <span>Descargar imagen</span>
                  </a>
                </>
              ) : previewNote.url.startsWith('data:application/pdf') ||
                previewNote.url.startsWith('firestore-chunked://') ? (
                <>
                  {previewLoading ? (
                    <div className="p-8 rounded-xl border border-slate-200 bg-slate-50 text-center text-sm text-slate-600">
                      Cargando documento...
                    </div>
                  ) : previewBlobUrl && previewMimeType.includes('pdf') ? (
                    <iframe
                      src={previewBlobUrl}
                      title={previewNote.title}
                      className="w-full h-[55dvh] rounded-xl border border-slate-200 bg-slate-50"
                    />
                  ) : (
                    <div className="p-6 rounded-xl border border-slate-200 bg-slate-50 text-center text-sm text-slate-600">
                      Pulsa el botón inferior para descargar el documento ({previewFileName}).
                    </div>
                  )}
                  {previewBlobUrl && (
                    <a
                      href={previewBlobUrl}
                      download={previewFileName}
                      className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      <span>Descargar documento</span>
                    </a>
                  )}
                </>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#2563EB]">
                        {previewNote.type} · {previewNote.date}
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        {previewNote.likesCount || 0} valoraciones positivas
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900">{previewNote.title}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-slate-600">Subido por {previewNote.author}</span>
                      <FacultyBadge faculty={previewNote.authorFaculty} compact />
                    </div>
                  </div>

                  {previewNote.url.startsWith('data:') ? (
                    <a
                      href={previewNote.url}
                      download={`${previewNote.title.replace(/[^a-zA-Z0-9_-]/g, '_')}`}
                      className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      <span>Descargar archivo</span>
                    </a>
                  ) : (
                    <a
                      href={previewNote.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      <span>Abrir enlace de apuntes</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
        </Modal>

        {/* Review Detail Modal (Deep-Link / Click View) */}
        <Modal
          isOpen={Boolean(detailReview)}
          onClose={() => setDetailReview(null)}
          title={detailReview ? `${detailReview.professor} · ${activeSubject.name}` : 'Reseña'}
          maxWidthClass="max-w-lg"
        >
          {detailReview && (() => {
            const rm = getDifficultyMeta(detailReview.difficulty);
            const att = detailReview.attendanceImportance ?? 3;
            const notesReq = detailReview.notesRequired ?? 3;
            return (
              <div className="p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-slate-600">
                      Por <strong className="text-slate-900">{detailReview.author}</strong> · {detailReview.date}
                    </span>
                    <FacultyBadge faculty={detailReview.authorFaculty} compact />
                  </div>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className={rm.color}>{rm.label}</span>
                    <span className="text-emerald-600">{detailReview.passRate}% aprobados</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-600 block mb-1">Examen {detailReview.difficulty}/5</span>
                    <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full bg-rose-500 rounded-full" style={{ width: `${(detailReview.difficulty / 5) * 100}%` }} />
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-600 block mb-1">Ir a clase {att}/5</span>
                    <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full bg-amber-500 rounded-full" style={{ width: `${(att / 5) * 100}%` }} />
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-600 block mb-1">Apuntes {notesReq}/5</span>
                    <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                      <div className={`h-full ${subjectVisuals.barFillClass} rounded-full`} style={{ width: `${(notesReq / 5) * 100}%` }} />
                    </div>
                  </div>
                </div>

                {detailReview.tags && detailReview.tags.length > 0 && (
                  <p className={`text-xs font-semibold ${subjectVisuals.accentText}`}>
                    {detailReview.tags.join(' · ')}
                  </p>
                )}

                <p className="text-sm text-slate-700 leading-relaxed">{detailReview.comment}</p>

                <div className="flex justify-end pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setDetailReview(null)}
                    className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            );
          })()}
        </Modal>
      </section>
    );
  }

  // SUBJECT CATALOG VIEW
  const centerIcons: Record<CenterId, typeof HeartPulse> = {
    enfermeria: HeartPulse,
    derecho: Scale,
    etsia: Cpu,
  };

  return (
    <section aria-label="Academia: apuntes y profesores">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-4 sm:mb-6">
        <div>
          <p className="text-xs font-semibold text-[#2563EB] mb-1">
            Campus Bahía de Algeciras · UCA
          </p>
          <h1 className="font-display text-xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Academia: Apuntes y Profesores
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Opiniones reales sobre asignaturas, dificultad percibida y apuntes compartidos.
          </p>
        </div>

        <button
          type="button"
          onClick={() => guardAction(() => setAddSubjectOpen(true))}
          className="w-full sm:w-auto min-h-[44px] shrink-0 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Añadir asignatura</span>
        </button>
      </div>

      {/* Quick Access to Official UCA Platforms */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 mb-4 sm:mb-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-900">Accesos rápidos UCA</p>
          <p className="text-[11px] text-slate-500">
            Enlaces directos a tus servicios oficiales de la Universidad de Cádiz
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:items-center gap-2.5 shrink-0">
          <a
            href="https://campusvirtual.uca.es"
            target="_blank"
            rel="noopener noreferrer"
            className="group min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 dark:hover:bg-blue-500/15 hover:border-blue-300 dark:hover:border-blue-500/40 text-slate-900 text-xs sm:text-sm font-semibold inline-flex items-center gap-2.5 transition-colors whitespace-nowrap"
          >
            <span className="w-7 h-7 rounded-lg bg-blue-500/12 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" />
            </span>
            <span className="truncate">Campus Virtual UCA</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#2563EB] dark:group-hover:text-blue-400 shrink-0 ml-auto lg:ml-0.5 transition-colors" />
          </a>

          <a
            href="https://portalservicios.uca.es"
            target="_blank"
            rel="noopener noreferrer"
            className="group min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 hover:border-emerald-300 dark:hover:border-emerald-500/40 text-slate-900 text-xs sm:text-sm font-semibold inline-flex items-center gap-2.5 transition-colors whitespace-nowrap"
          >
            <span className="w-7 h-7 rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-4 h-4" />
            </span>
            <span className="truncate">Actas Académicas UCA</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 shrink-0 ml-auto lg:ml-0.5 transition-colors" />
          </a>
        </div>
      </div>

      {/* Mobile Filter Toggle & Compact Search */}
      <div className="md:hidden bg-white rounded-2xl border border-slate-200 p-3.5 mb-4 space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar asignatura (ej. Termotecnia, Civil...)"
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>
        <button
          type="button"
          onClick={() => setMobileFiltersOpen((prev) => !prev)}
          aria-expanded={mobileFiltersOpen}
          className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#2563EB]" />
            <span>Filtrar por centro y grado</span>
            {(selectedCenter !== 'all' || selectedDegree !== 'Todos') && (
              <span className="px-1.5 py-0.5 rounded-md bg-[#2563EB] text-white text-[10px] font-bold tabular-nums">
                {(selectedCenter !== 'all' ? 1 : 0) + (selectedDegree !== 'Todos' ? 1 : 0)}
              </span>
            )}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform ${
              mobileFiltersOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>

      <div className={mobileFiltersOpen ? 'block' : 'hidden md:block'}>
      {/* 3 Campus Centers */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-4 sm:mb-5">
        {ACADEMIC_CENTERS.map((center, idx) => {
          const active = selectedCenter === center.id;
          const Icon = centerIcons[center.id];
          const centerThemeKey = resolveSubjectThemeKey(center.id);
          const centerVisuals = getSubjectThemeVisuals(centerThemeKey);
          const count = subjects.filter(
            (s) => s.centerId === center.id && s.status === 'active'
          ).length;

          return (
            <button
              key={center.id}
              type="button"
              onClick={() => {
                setSelectedCenter(active ? 'all' : center.id);
                setSelectedDegree('Todos');
              }}
              className={`relative overflow-hidden text-left p-3.5 sm:p-4 rounded-2xl border transition-colors flex items-start gap-3 cursor-pointer ${
                active
                  ? centerVisuals.centerActiveClass
                  : `theme-card ${centerVisuals.cardClass} text-slate-900`
              }`}
            >
              {!active && (
                <StudyMotifsOverlay facultyKey={centerThemeKey} studyKey={1} seed={idx + 1} />
              )}
              <div
                className={`relative z-10 w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  active ? 'bg-white/15 text-white' : centerVisuals.centerIconIdleClass
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="relative z-10 min-w-0">
                <h2 className="font-bold text-sm leading-snug">{center.name}</h2>
                <p
                  className={`text-xs mt-1 tabular-nums ${
                    active ? 'text-white/85' : 'text-slate-500'
                  }`}
                >
                  {center.degrees.length} grado(s) · {count} asignaturas
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Degree + Search Filter */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 mb-5 sm:mb-6 grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">
            Filtrar por Grado
          </label>
          <select
            value={selectedDegree}
            onChange={(e) => setSelectedDegree(e.target.value)}
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          >
            <option value="Todos">Todos los grados</option>
            {availableDegrees.map((deg) => (
              <option key={deg} value={deg}>
                {deg}
              </option>
            ))}
          </select>
        </div>

        <div className="hidden md:block">
          <label className="block text-xs font-semibold text-slate-500 mb-1">
            Buscar asignatura
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ej. Termotecnia, Farmacología, Derecho Civil..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>
        </div>
      </div>
      </div>

      {/* Grouped Subject Cards */}
      <div className="space-y-8">
        {availableCenters.map((center) => {
          const centerSubjects = filteredSubjects.filter((s) => s.centerId === center.id);
          if (centerSubjects.length === 0) return null;
          const CenterIcon = centerIcons[center.id];
          const centerThemeKey = resolveSubjectThemeKey(center.id);
          const centerVisuals = getSubjectThemeVisuals(centerThemeKey);
          return (
            <div key={center.id}>
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display font-bold text-lg text-slate-900 inline-flex items-center gap-2">
                  <CenterIcon className={`w-4 h-4 ${centerVisuals.accentText}`} />
                  <span>{center.name}</span>
                </h2>
                <span className="text-xs font-semibold text-slate-500 tabular-nums">
                  {centerSubjects.length} asignaturas
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {centerSubjects.map((subj, idx) => {
                  const stats = getSubjectStats(subj.id);
                  const dm = getDifficultyMeta(stats.avgDiff);
                  const subjThemeKey = resolveSubjectThemeKey(subj.centerId, subj.degrees);
                  const subjVisuals = getSubjectThemeVisuals(subjThemeKey);
                  return (
                    <button
                      key={subj.id}
                      type="button"
                      onClick={() => {
                        setActiveSubjectId(subj.id);
                        setSubjectTab('reviews');
                      }}
                      className={`relative overflow-hidden theme-card ${subjVisuals.cardClass} text-left rounded-2xl border p-4 transition-colors group flex flex-col justify-between gap-3 cursor-pointer`}
                    >
                      <StudyMotifsOverlay facultyKey={subjThemeKey} studyKey={1} seed={idx + 1} />

                      <div className="relative z-10 w-full">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${subjVisuals.badgeClass}`}
                          >
                            {getStudyFacultyLabel(subjThemeKey)}
                          </span>
                          <span className={`text-xs font-semibold shrink-0 ${dm.color}`}>
                            {dm.label}
                          </span>
                        </div>
                        <h3
                          className={`font-bold text-slate-900 ${subjVisuals.hoverTitle} transition-colors text-sm sm:text-base leading-snug mb-1`}
                        >
                          {subj.name}
                        </h3>
                        <p className="text-xs text-slate-500 line-clamp-1">
                          {(subj.degrees || []).join(' · ')}
                        </p>
                      </div>

                      <div className="relative z-10 w-full flex items-center justify-between pt-2.5 border-t border-slate-200/60 text-xs text-slate-600 tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                          {stats.avgDiff ? `${stats.avgDiff}/5 (${stats.count})` : 'Sin reseñas'}
                        </span>
                        <span className={`inline-flex items-center gap-1.5 font-semibold ${subjVisuals.accentText}`}>
                          <FileText className="w-3.5 h-3.5" />
                          {stats.notesCount} apuntes
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {filteredSubjects.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
            <BookX className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="font-bold text-slate-800">Asignatura no encontrada</h3>
            <p className="text-sm text-slate-500 mt-1 mb-4">
              ¿Es una optativa nueva? Puedes añadirla al catálogo en un momento.
            </p>
            <button
              type="button"
              onClick={() => guardAction(() => setAddSubjectOpen(true))}
              className="px-4 py-2 rounded-xl bg-[#2563EB] text-white text-sm font-semibold"
            >
              + Añadir asignatura
            </button>
          </div>
        )}
      </div>

      {/* Add Subject Modal */}
      <Modal
        isOpen={addSubjectOpen}
        onClose={() => setAddSubjectOpen(false)}
        title="Añadir nueva asignatura"
      >
        <form onSubmit={handleCreateSubject} className="p-4 sm:p-5 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Centro del Campus de Algeciras
                </label>
                <select
                  value={subjCenter}
                  onChange={(e) => {
                    const nextCenter = e.target.value as CenterId;
                    setSubjCenter(nextCenter);
                    const found = ACADEMIC_CENTERS.find((c) => c.id === nextCenter);
                    if (found) setSubjDegree(found.degrees[0]);
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                >
                  {ACADEMIC_CENTERS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Grado</label>
                <select
                  value={subjDegree}
                  onChange={(e) => setSubjDegree(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                >
                  {(ACADEMIC_CENTERS.find((c) => c.id === subjCenter)?.degrees || []).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nombre de la asignatura
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={subjName}
                  onChange={(e) => setSubjName(e.target.value)}
                  placeholder="Ej. Ingeniería Térmica Avanzada"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold"
              >
                {busy ? 'Guardando...' : 'Guardar asignatura'}
              </button>
            </form>
      </Modal>
    </section>
  );
}
