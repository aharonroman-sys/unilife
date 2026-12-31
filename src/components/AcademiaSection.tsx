import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  BookOpen,
  BookX,
  Check,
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
  RotateCcw,
  Scale,
  Search,
  Shield,
  ThumbsUp,
  Trash2,
  UploadCloud,
  X,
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
  findSubjectByIdOrLegacy,
  formatSubjectCoursesLabel,
  getSubjectCourseYearsForDegree,
  matchesSubjectId,
  normalizeCatalogText,
  noteMatchesSubject,
  OFFICIAL_ACADEMY_DEGREES,
} from '../lib/officialSubjectsCatalog';
import {
  checkUserLikedNote,
  createNote,
  createNoteWithFile,
  createReview,
  createSubject,
  deleteContentItem,
  fetchChunkedNoteBlob,
  getSafeExternalHref,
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
  onNavigateHermandades?: () => void;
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

const OFFICIAL_DEGREE_SHORT_MAP = new Map<string, string>(
  OFFICIAL_ACADEMY_DEGREES.map((d) => [d.value, d.shortLabel])
);

function formatCompactDegrees(degrees: string[], selectedDegree = 'Todos'): string {
  if (selectedDegree !== 'Todos' && degrees.includes(selectedDegree)) {
    return OFFICIAL_DEGREE_SHORT_MAP.get(selectedDegree) || selectedDegree;
  }
  const labels = degrees
    .filter((d) => d !== 'Grado en Relaciones Laborales y RRHH' || degrees.length === 1)
    .map((d) => OFFICIAL_DEGREE_SHORT_MAP.get(d) || d);
  if (labels.length === 0) return degrees.join(' · ');
  if (labels.length <= 2) return labels.join(' · ');
  return `${labels.slice(0, 2).join(' · ')} +${labels.length - 2}`;
}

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

interface SubjectCascadePickerProps {
  subjects: Subject[];
  selectedSubject: Subject | null;
  onSelectSubject: (subject: Subject | null) => void;
  disabled?: boolean;
}

function SubjectCascadePicker({
  subjects,
  selectedSubject,
  onSelectSubject,
  disabled = false,
}: SubjectCascadePickerProps) {
  const [degreeFilter, setDegreeFilter] = useState<string>('Todos');
  const [courseFilter, setCourseFilter] = useState<'all' | number>('all');
  const [query, setQuery] = useState('');
  const [listExpanded, setListExpanded] = useState(false);

  const maxCourseForDegree = useMemo(() => {
    if (degreeFilter === 'Todos') return 5;
    const found = OFFICIAL_ACADEMY_DEGREES.find((d) => d.value === degreeFilter);
    return found?.maxCourse ?? 4;
  }, [degreeFilter]);

  const courseOptions = useMemo(() => {
    const out: number[] = [];
    for (let y = 1; y <= maxCourseForDegree; y++) out.push(y);
    return out;
  }, [maxCourseForDegree]);

  const matchingSubjects = useMemo(() => {
    const normQuery = normalizeCatalogText(query);
    return subjects
      .filter((s) => {
        if (s.status !== 'active') return false;
        if (degreeFilter !== 'Todos' && !(s.degrees || []).includes(degreeFilter)) {
          return false;
        }
        if (courseFilter !== 'all') {
          const years = getSubjectCourseYearsForDegree(s, degreeFilter);
          if (!years.includes(courseFilter)) return false;
        }
        if (normQuery) {
          const matchName = normalizeCatalogText(s.name).includes(normQuery);
          const matchDeg = normalizeCatalogText((s.degrees || []).join(' ')).includes(normQuery);
          if (!matchName && !matchDeg) return false;
        }
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [subjects, degreeFilter, courseFilter, query]);

  const shouldShowOptions =
    !selectedSubject &&
    (listExpanded ||
      normalizeCatalogText(query).length >= 2 ||
      degreeFilter !== 'Todos' ||
      courseFilter !== 'all');

  const visibleSuggestions = shouldShowOptions ? matchingSubjects.slice(0, 40) : [];

  return (
    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-slate-700">
          Asignatura del Campus Bahía de Algeciras *
        </p>
        {selectedSubject && !disabled && (
          <button
            type="button"
            onClick={() => {
              onSelectSubject(null);
              setListExpanded(true);
            }}
            className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
          >
            Cambiar asignatura
          </button>
        )}
      </div>

      {selectedSubject ? (
        <div className="rounded-xl bg-white border border-blue-200 px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">{selectedSubject.name}</p>
            <p className="text-[11px] text-slate-500 truncate">
              {formatSubjectCoursesLabel(selectedSubject, degreeFilter)
                ? `${formatSubjectCoursesLabel(selectedSubject, degreeFilter)} · `
                : ''}
              {formatCompactDegrees(selectedSubject.degrees || [], degreeFilter)}
            </p>
          </div>
          <span className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5" />
          </span>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                1. Carrera / Grado
              </label>
              <select
                disabled={disabled}
                value={degreeFilter}
                onChange={(e) => {
                  const nextDeg = e.target.value;
                  setDegreeFilter(nextDeg);
                  const nextMax =
                    nextDeg === 'Todos'
                      ? 5
                      : OFFICIAL_ACADEMY_DEGREES.find((d) => d.value === nextDeg)?.maxCourse ?? 4;
                  if (courseFilter !== 'all' && courseFilter > nextMax) {
                    setCourseFilter('all');
                  }
                  setListExpanded(true);
                }}
                className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                <option value="Todos">Todas las carreras</option>
                {OFFICIAL_ACADEMY_DEGREES.map((deg) => (
                  <option key={deg.value} value={deg.value}>
                    {deg.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                2. Curso
              </label>
              <select
                disabled={disabled}
                value={courseFilter === 'all' ? 'all' : String(courseFilter)}
                onChange={(e) => {
                  const val = e.target.value;
                  setCourseFilter(val === 'all' ? 'all' : Number(val));
                  setListExpanded(true);
                }}
                className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                <option value="all">Todos los cursos</option>
                {courseOptions.map((year) => (
                  <option key={year} value={String(year)}>
                    {year}º Curso
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              3. Buscar o seleccionar asignatura ({matchingSubjects.length} disponibles)
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                disabled={disabled}
                value={query}
                onFocus={() => setListExpanded(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setListExpanded(true);
                }}
                placeholder="Escribe 2-3 letras (ej. Termo, Civil, Farmaco...)"
                className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-white pl-8 pr-8 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {shouldShowOptions && (
              <div className="mt-2 max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                {visibleSuggestions.length === 0 ? (
                  <p className="px-3 py-2.5 text-xs text-slate-500">
                    No hay asignaturas con esa combinación. Prueba cambiando el curso o carrera.
                  </p>
                ) : (
                  visibleSuggestions.map((subj) => {
                    const courseLabel = formatSubjectCoursesLabel(subj, degreeFilter);
                    return (
                      <button
                        key={subj.id}
                        type="button"
                        onClick={() => {
                          onSelectSubject(subj);
                          setQuery('');
                          setListExpanded(false);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-blue-50 dark:hover:bg-blue-500/15 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {subj.name}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {formatCompactDegrees(subj.degrees || [], degreeFilter)}
                          </p>
                        </div>
                        {courseLabel && (
                          <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold shrink-0 tabular-nums">
                            {courseLabel}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
                {matchingSubjects.length > 40 && (
                  <p className="px-3 py-1.5 text-[11px] text-slate-400 text-center">
                    Mostrando 40 de {matchingSubjects.length}. Escribe para afinar la búsqueda.
                  </p>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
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
  onNavigateHermandades,
  onRequireAuth,
  onReport,
  onNotify,
}: AcademiaSectionProps) {
  const [selectedCenter, setSelectedCenter] = useState<'all' | CenterId>('all');
  const [selectedDegree, setSelectedDegree] = useState('Todos');
  const [selectedCourse, setSelectedCourse] = useState<'all' | number>('all');
  const [search, setSearch] = useState('');
  const [autocompleteOpen, setAutocompleteOpen] = useState(false);
  const [expandedCenters, setExpandedCenters] = useState<Record<string, boolean>>({});
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const [activeSubjectId, setActiveSubjectId] = useState<string | null>(null);
  const [subjectTab, setSubjectTab] = useState<'reviews' | 'notes'>('reviews');
  const [notesFilter, setNotesFilter] = useState<'Todos' | NoteType>('Todos');
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);
  const [detailReview, setDetailReview] = useState<SubjectReview | null>(null);

  const [likedNotes, setLikedNotes] = useState<Record<string, boolean>>({});
  const [likingId, setLikingId] = useState<string | null>(null);

  // Modals
  const [addSubjectOpen, setAddSubjectOpen] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [modalSubjectId, setModalSubjectId] = useState<string | null>(null);

  // Form states
  const [subjCenter, setSubjCenter] = useState<CenterId>('etsia');
  const [subjDegree, setSubjDegree] = useState(ACADEMIC_CENTERS[2].degrees[0]);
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

  // Close main search autocomplete when clicking outside
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setAutocompleteOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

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

  const activeSubjects = useMemo(
    () => subjects.filter((s) => s.status === 'active'),
    [subjects]
  );

  const activeSubject = useMemo(
    () => findSubjectByIdOrLegacy(activeSubjects, activeSubjectId) || null,
    [activeSubjects, activeSubjectId]
  );

  const modalTargetSubject = useMemo(
    () => findSubjectByIdOrLegacy(activeSubjects, modalSubjectId) || null,
    [activeSubjects, modalSubjectId]
  );

  // If the currently viewed subject is withdrawn in real time, close cleanly without errors
  useEffect(() => {
    if (activeSubjectId && !activeSubject) {
      setActiveSubjectId(null);
      setPreviewNote(null);
      setDetailReview(null);
      onNotify('Esta asignatura ya no está publicada', 'info');
    }
  }, [activeSubjectId, activeSubject, onNotify]);

  useEffect(() => {
    if (!focusTarget || focusTarget.tab !== 'academia') return;
    if (focusTarget.kind === 'note') {
      const targetNote = notes.find((n) => n.id === focusTarget.id && n.status === 'active');
      const rawSubjId = focusTarget.subjectId || targetNote?.subjectId;
      const resolved = findSubjectByIdOrLegacy(activeSubjects, rawSubjId);
      if (resolved && targetNote) {
        setSelectedCenter('all');
        setSelectedDegree('Todos');
        setSelectedCourse('all');
        setSearch('');
        setActiveSubjectId(resolved.id);
        setSubjectTab('notes');
        setNotesFilter('Todos');
        setPreviewNote(targetNote);
        setHighlightedItemId(targetNote.id);
        window.setTimeout(() => {
          const el = document.getElementById(`academia-note-${targetNote.id}`);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 90);
        window.setTimeout(() => {
          setHighlightedItemId((curr) => (curr === targetNote.id ? null : curr));
        }, 2400);
      } else {
        onNotify('Este apunte o su asignatura no están disponibles actualmente', 'info');
      }
    } else if (focusTarget.kind === 'review') {
      const targetRev = reviews.find((r) => r.id === focusTarget.id && r.status === 'active');
      const rawSubjId = focusTarget.subjectId || targetRev?.subjectId;
      const resolved = findSubjectByIdOrLegacy(activeSubjects, rawSubjId);
      if (resolved && targetRev) {
        setSelectedCenter('all');
        setSelectedDegree('Todos');
        setSelectedCourse('all');
        setSearch('');
        setActiveSubjectId(resolved.id);
        setSubjectTab('reviews');
        setDetailReview(targetRev);
        setHighlightedItemId(targetRev.id);
        window.setTimeout(() => {
          const el = document.getElementById(`academia-review-${targetRev.id}`);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 90);
        window.setTimeout(() => {
          setHighlightedItemId((curr) => (curr === targetRev.id ? null : curr));
        }, 2400);
      } else {
        onNotify('Esta reseña o su asignatura no están disponibles actualmente', 'info');
      }
    } else if (focusTarget.kind === 'subject') {
      const rawSubjId = focusTarget.subjectId || focusTarget.id;
      const resolved = findSubjectByIdOrLegacy(activeSubjects, rawSubjId);
      if (resolved) {
        setSelectedCenter('all');
        setSelectedDegree('Todos');
        setSelectedCourse('all');
        setSearch('');
        setActiveSubjectId(resolved.id);
        setSubjectTab('reviews');
      } else {
        onNotify('Esta asignatura ya no está publicada', 'info');
      }
    }
    onConsumeFocusTarget?.();
  }, [focusTarget, notes, reviews, activeSubjects, onConsumeFocusTarget, onNotify]);

  // Check which notes in active subject the current user has liked
  useEffect(() => {
    if (!user || !activeSubject) {
      setLikedNotes({});
      return;
    }
    const subjectNotes = notes.filter(
      (n) => noteMatchesSubject(n, activeSubject) && n.status === 'active' && !n.isSeedPreview
    );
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
  }, [user, activeSubject, notes]);

  const availableCenters = useMemo(
    () =>
      selectedCenter === 'all'
        ? ACADEMIC_CENTERS
        : ACADEMIC_CENTERS.filter((c) => c.id === selectedCenter),
    [selectedCenter]
  );

  const availableDegreeOptions = useMemo(() => {
    const centerDegrees = OFFICIAL_ACADEMY_DEGREES.filter(
      (d) => selectedCenter === 'all' || d.centerId === selectedCenter
    );
    const knownSet = new Set(centerDegrees.map((d) => d.value));
    const extras: Array<{ value: string; label: string }> = [];
    for (const s of subjects) {
      if (s.status !== 'active') continue;
      if (selectedCenter !== 'all' && s.centerId !== selectedCenter) continue;
      for (const deg of s.degrees || []) {
        if (deg === 'Grado en Relaciones Laborales y RRHH') continue;
        if (!knownSet.has(deg)) {
          knownSet.add(deg);
          extras.push({ value: deg, label: deg });
        }
      }
    }
    return [
      ...centerDegrees.map((d) => ({ value: d.value, label: d.label })),
      ...extras,
    ];
  }, [selectedCenter, subjects]);

  const maxCourseForSelectedDegree = useMemo(() => {
    if (selectedDegree === 'Todos') return 5;
    const found = OFFICIAL_ACADEMY_DEGREES.find((d) => d.value === selectedDegree);
    return found?.maxCourse ?? 4;
  }, [selectedDegree]);

  const availableCourseOptions = useMemo(() => {
    const years: number[] = [];
    for (let y = 1; y <= maxCourseForSelectedDegree; y++) years.push(y);
    return years;
  }, [maxCourseForSelectedDegree]);

  // Chained hierarchical filtering — completely independent of userProfile.degree or enrolled subjects
  const filteredSubjects = useMemo(() => {
    const normQuery = normalizeCatalogText(search);
    return subjects.filter((s) => {
      if (s.status !== 'active') return false;
      if (selectedCenter !== 'all' && s.centerId !== selectedCenter) return false;
      if (selectedDegree !== 'Todos' && !(s.degrees || []).includes(selectedDegree)) return false;
      if (selectedCourse !== 'all') {
        const years = getSubjectCourseYearsForDegree(s, selectedDegree);
        if (!years.includes(selectedCourse)) return false;
      }
      if (normQuery) {
        const matchName = normalizeCatalogText(s.name).includes(normQuery);
        const matchDegrees = normalizeCatalogText((s.degrees || []).join(' ')).includes(normQuery);
        if (!matchName && !matchDegrees) return false;
      }
      return true;
    });
  }, [subjects, selectedCenter, selectedDegree, selectedCourse, search]);

  const autocompleteSuggestions = useMemo(() => {
    const normQuery = normalizeCatalogText(search);
    if (normQuery.length < 2) return [];
    return filteredSubjects
      .slice()
      .sort((a, b) => {
        const aStarts = normalizeCatalogText(a.name).startsWith(normQuery) ? 0 : 1;
        const bStarts = normalizeCatalogText(b.name).startsWith(normQuery) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.name.localeCompare(b.name, 'es');
      })
      .slice(0, 12);
  }, [filteredSubjects, search]);

  const getSubjectStats = (subj: Subject) => {
    const revs = reviews.filter(
      (r) => matchesSubjectId(subj, r.subjectId) && r.status === 'active'
    );
    const notesCount = notes.filter(
      (n) => noteMatchesSubject(n, subj) && n.status === 'active'
    ).length;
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

  const openReviewModal = (preselectedSubject?: Subject | null) => {
    guardAction(() => {
      setModalSubjectId(preselectedSubject?.id || null);
      setReviewModalOpen(true);
    });
  };

  const openNoteModal = (preselectedSubject?: Subject | null) => {
    guardAction(() => {
      setModalSubjectId(preselectedSubject?.id || null);
      setNoteModalOpen(true);
    });
  };

  const handleToggleLike = async (note: StudyNote) => {
    if (!user) {
      onNotify('Inicia sesión para valorar apuntes', 'info');
      onRequireAuth();
      return;
    }
    if (note.isSeedPreview) {
      setLikedNotes((prev) => ({ ...prev, [note.id]: !prev[note.id] }));
      onNotify(
        'Vista previa: inicia sesión como moderador para sincronizar el catálogo en Firestore',
        'info'
      );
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
        createdByName: userProfile?.name || user.displayName || undefined,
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
    const targetSubj = modalTargetSubject || activeSubject;
    if (!user) return;
    if (!targetSubj) {
      onNotify('Selecciona una asignatura usando los filtros antes de publicar', 'error');
      return;
    }
    setBusy(true);
    try {
      await createReview({
        subjectId: targetSubj.id,
        degrees: targetSubj.degrees,
        subjectMeta: {
          id: targetSubj.id,
          centerId: targetSubj.centerId,
          degrees: targetSubj.degrees,
          name: targetSubj.name,
        },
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
      setActiveSubjectId(targetSubj.id);
      setSubjectTab('reviews');
      onNotify('Opinión publicada (+15 pts UniLife)');
    } catch {
      onNotify('Error al publicar opinión', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSubj = modalTargetSubject || activeSubject;
    if (!user) return;
    if (!targetSubj) {
      onNotify('Selecciona una asignatura usando los filtros antes de subir apuntes', 'error');
      return;
    }
    setBusy(true);
    setUploadProgress(0);
    try {
      const authorName = userProfile?.name || user.displayName || 'Estudiante UCA';
      const subjectMeta = {
        id: targetSubj.id,
        centerId: targetSubj.centerId,
        degrees: targetSubj.degrees,
        name: targetSubj.name,
      };
      if (noteFile) {
        await createNoteWithFile({
          subjectId: targetSubj.id,
          degrees: targetSubj.degrees,
          subjectMeta,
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
        if (finalUrl) {
          const safeUrl = getSafeExternalHref(finalUrl);
          if (!safeUrl) {
            onNotify('El enlace debe empezar por https:// o http://', 'error');
            return;
          }
          finalUrl = safeUrl;
        }
        if (!finalUrl && notePhoto) {
          finalUrl = await uploadPhotoSmart('notes', user.uid, notePhoto);
        }
        if (!finalUrl) {
          onNotify('Indica un enlace, sube un archivo o haz una foto de tus apuntes', 'error');
          return;
        }
        await createNote({
          subjectId: targetSubj.id,
          degrees: targetSubj.degrees,
          subjectMeta,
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
      setActiveSubjectId(targetSubj.id);
      setSubjectTab('notes');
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

  const hasAnyCatalogFilter =
    selectedCenter !== 'all' ||
    selectedDegree !== 'Todos' ||
    selectedCourse !== 'all' ||
    search.trim().length > 0;

  const isNarrowedView =
    selectedCenter !== 'all' ||
    selectedDegree !== 'Todos' ||
    selectedCourse !== 'all' ||
    normalizeCatalogText(search).length >= 2;

  const centerIcons: Record<CenterId, typeof HeartPulse> = {
    enfermeria: HeartPulse,
    derecho: Scale,
    etsia: Cpu,
  };

  const activeSubjectThemeKey = activeSubject
    ? resolveSubjectThemeKey(activeSubject.centerId, activeSubject.degrees)
    : 'etsia';
  const activeSubjectVisuals = getSubjectThemeVisuals(activeSubjectThemeKey);
  const modalSubjectForTitle = modalTargetSubject || activeSubject;

  return (
    <section aria-label={activeSubject ? activeSubject.name : 'Academia: apuntes y profesores'}>
      {activeSubject ? (
        (() => {
          const center = ACADEMIC_CENTERS.find((c) => c.id === activeSubject.centerId);
          const stats = getSubjectStats(activeSubject);
          const diffMeta = getDifficultyMeta(stats.avgDiff);
          const courseLabel = formatSubjectCoursesLabel(activeSubject, selectedDegree);
          const subjectReviews = reviews.filter(
            (r) => matchesSubjectId(activeSubject, r.subjectId) && r.status === 'active'
          );
          const allSubjectNotes = notes.filter(
            (n) => noteMatchesSubject(n, activeSubject) && n.status === 'active'
          );
          const subjectNotes = allSubjectNotes.filter(
            (n) => notesFilter === 'Todos' || n.type === notesFilter
          );

          return (
            <>
              <button
                type="button"
                onClick={() => setActiveSubjectId(null)}
                className="inline-flex items-center gap-2 min-h-[40px] text-sm font-semibold text-slate-600 hover:opacity-80 mb-3 sm:mb-4 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Volver al catálogo de asignaturas</span>
              </button>

              <div
                className={`relative overflow-hidden theme-card ${activeSubjectVisuals.heroClass} animate-party-hero rounded-2xl border p-4 sm:p-6 mb-5 sm:mb-6 space-y-4 sm:space-y-5`}
              >
                <StudyMotifsOverlay facultyKey={activeSubjectThemeKey} studyKey={1} isHero />

                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${activeSubjectVisuals.badgeClass}`}
                      >
                        {getStudyFacultyLabel(activeSubjectThemeKey)}
                      </span>
                      {courseLabel && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200 tabular-nums">
                          {courseLabel} Curso
                        </span>
                      )}
                      <p className={`text-xs font-semibold ${activeSubjectVisuals.accentText}`}>
                        {center?.shortName} ·{' '}
                        <span className={diffMeta.color}>Dificultad {diffMeta.label}</span>
                      </p>
                    </div>
                    <h1 className="font-display text-xl sm:text-3xl font-extrabold text-slate-900">
                      {activeSubject.name}
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1">
                      {(activeSubject.degrees || [])
                        .filter(
                          (d) =>
                            d !== 'Grado en Relaciones Laborales y RRHH' ||
                            activeSubject.degrees.length === 1
                        )
                        .join(' · ')}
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
                      <p
                        className={`font-display text-lg sm:text-xl font-extrabold ${activeSubjectVisuals.accentText} tabular-nums mt-0.5`}
                      >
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
                        <span className="font-semibold text-slate-600">
                          Importancia de ir a clase
                        </span>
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
                        <span className="font-semibold text-slate-600">
                          Nivel de apuntes necesarios
                        </span>
                        <span className={`font-bold ${activeSubjectVisuals.accentText} tabular-nums`}>
                          {stats.avgNotesReq ? `${stats.avgNotesReq}/5` : '—'}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200/70 overflow-hidden">
                        <div
                          className={`h-full ${activeSubjectVisuals.barFillClass} rounded-full transition-all`}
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
                    Apuntes ({allSubjectNotes.length})
                  </button>
                </div>

                {subjectTab === 'reviews' ? (
                  <button
                    type="button"
                    onClick={() => openReviewModal(activeSubject)}
                    className={`w-full sm:w-auto min-h-[42px] px-4 py-2.5 rounded-xl ${activeSubjectVisuals.buttonClass} text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer`}
                  >
                    <MessageSquarePlus className="w-4 h-4" />
                    <span>Publicar opinión</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => openNoteModal(activeSubject)}
                    className={`w-full sm:w-auto min-h-[42px] px-4 py-2.5 rounded-xl ${activeSubjectVisuals.buttonClass} text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer`}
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
                      className={`relative overflow-hidden theme-card ${activeSubjectVisuals.cardClass} rounded-2xl border p-8 text-center`}
                    >
                      <StudyMotifsOverlay facultyKey={activeSubjectThemeKey} studyKey={1} seed={1} />
                      <div className="relative z-10">
                        <p className="font-bold text-slate-800">
                          Aún no hay reseñas para esta asignatura
                        </p>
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
                          className={`relative overflow-hidden theme-card ${activeSubjectVisuals.cardClass} rounded-2xl border p-4 sm:p-5 space-y-3 transition-all ${
                            highlightedItemId === rev.id ? 'ring-2 ring-[#2563EB] shadow-lg' : ''
                          }`}
                        >
                          <StudyMotifsOverlay
                            facultyKey={activeSubjectThemeKey}
                            studyKey={1}
                            seed={idx + 1}
                          />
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

                          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50/85 border border-slate-200/70 text-xs">
                            <div>
                              <div className="flex justify-between mb-1">
                                <span className="text-slate-600">Examen</span>
                                <span className="font-bold text-rose-500 tabular-nums">
                                  {rev.difficulty}/5
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-slate-200/70 overflow-hidden">
                                <div
                                  className="h-full bg-rose-500 rounded-full"
                                  style={{ width: `${(rev.difficulty / 5) * 100}%` }}
                                />
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between mb-1">
                                <span className="text-slate-600">Ir a clase</span>
                                <span className="font-bold text-amber-500 tabular-nums">
                                  {att}/5
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-slate-200/70 overflow-hidden">
                                <div
                                  className="h-full bg-amber-500 rounded-full"
                                  style={{ width: `${(att / 5) * 100}%` }}
                                />
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between mb-1">
                                <span className="text-slate-600">Nivel apuntes</span>
                                <span
                                  className={`font-bold ${activeSubjectVisuals.accentText} tabular-nums`}
                                >
                                  {notesReq}/5
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-slate-200/70 overflow-hidden">
                                <div
                                  className={`h-full ${activeSubjectVisuals.barFillClass} rounded-full`}
                                  style={{ width: `${(notesReq / 5) * 100}%` }}
                                />
                              </div>
                            </div>
                          </div>

                          {rev.tags && rev.tags.length > 0 && (
                            <p
                              className={`relative z-10 text-xs font-medium ${activeSubjectVisuals.accentText}`}
                            >
                              {rev.tags.join(' · ')}
                            </p>
                          )}

                          <p className="relative z-10 text-sm text-slate-700 leading-relaxed">
                            {rev.comment}
                          </p>

                          <div className="relative z-10 flex items-center justify-between pt-2 border-t border-slate-200/60">
                            {user && !rev.isSeedPreview ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onReport('reviews', rev.id, `${rev.professor} — ${activeSubject.name}`)
                                }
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
                            ? activeSubjectVisuals.filterActiveClass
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
                        className={`col-span-full relative overflow-hidden theme-card ${activeSubjectVisuals.cardClass} rounded-2xl border p-8 text-center`}
                      >
                        <StudyMotifsOverlay
                          facultyKey={activeSubjectThemeKey}
                          studyKey={1}
                          seed={2}
                        />
                        <div className="relative z-10">
                          <p className="font-bold text-slate-800">
                            No hay archivos en esta categoría
                          </p>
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
                            className={`relative overflow-hidden theme-card ${activeSubjectVisuals.cardClass} rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all ${
                              highlightedItemId === note.id ? 'ring-2 ring-[#2563EB] shadow-lg' : ''
                            }`}
                          >
                            <StudyMotifsOverlay
                              facultyKey={activeSubjectThemeKey}
                              studyKey={1}
                              seed={idx + 4}
                            />

                            <div className="relative z-10">
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <p className={`text-xs font-semibold ${activeSubjectVisuals.accentText}`}>
                                  {note.type} ·{' '}
                                  <span className="text-slate-400 font-normal">{note.date}</span>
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
                                      ? activeSubjectVisuals.chipActiveClass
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
                                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ${activeSubjectVisuals.buttonClass} text-white text-xs font-semibold transition-colors cursor-pointer`}
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Ver foto</span>
                                </button>
                              ) : note.url.startsWith('data:application/pdf') ||
                                note.url.startsWith('firestore-chunked://') ? (
                                <button
                                  type="button"
                                  onClick={() => setPreviewNote(note)}
                                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ${activeSubjectVisuals.buttonClass} text-white text-xs font-semibold transition-colors cursor-pointer`}
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>Ver documento</span>
                                </button>
                              ) : note.url.startsWith('data:') ? (
                                <a
                                  href={note.url}
                                  download={`${note.title.replace(/[^a-zA-Z0-9_-]/g, '_')}`}
                                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ${activeSubjectVisuals.buttonClass} text-white text-xs font-semibold transition-colors`}
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Descargar</span>
                                </a>
                              ) : getSafeExternalHref(note.url) ? (
                                <a
                                  href={getSafeExternalHref(note.url) || '#'}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ${activeSubjectVisuals.buttonClass} text-white text-xs font-semibold transition-colors`}
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Abrir</span>
                                </a>
                              ) : null}
                            </div>
                          </article>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </>
          );
        })()
      ) : (
        <>
          {onNavigateHermandades && (
            <div className="inline-flex p-1 rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] mb-4">
              <button
                type="button"
                aria-current="page"
                className="min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--bg-card)] text-[var(--accent)] shadow-[var(--shadow-card)] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BookOpen className="w-4 h-4" aria-hidden="true" />
                <span>Academia y apuntes</span>
              </button>
              <button
                type="button"
                onClick={onNavigateHermandades}
                className="min-h-[44px] px-3.5 py-2 rounded-[10px] text-xs sm:text-sm font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Shield className="w-4 h-4" aria-hidden="true" />
                <span>Hermandades</span>
              </button>
            </div>
          )}

          {/* SUBJECT CATALOG HEADER */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 sm:gap-4 mb-4 sm:mb-6">
            <div>
              <p className="text-xs font-semibold text-[#2563EB] mb-1">
                Campus Bahía de Algeciras · UCA
              </p>
              <h1 className="font-display text-xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                Academia: Apuntes y Profesores
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
                Catálogo oficial completo de todas las carreras de Algeciras. Filtra por grado, curso o asignatura sin limitaciones.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openNoteModal(null)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <UploadCloud className="w-4 h-4 shrink-0" />
                <span>Subir apuntes</span>
              </button>

              <button
                type="button"
                onClick={() => openReviewModal(null)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <MessageSquarePlus className="w-4 h-4 shrink-0" />
                <span>Valorar asignatura</span>
              </button>

              <button
                type="button"
                onClick={() => guardAction(() => setAddSubjectOpen(true))}
                className="col-span-2 sm:col-span-1 min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Añadir asignatura</span>
              </button>
            </div>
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
                    const nextCenter = active ? 'all' : center.id;
                    setSelectedCenter(nextCenter);
                    if (nextCenter !== 'all' && selectedDegree !== 'Todos') {
                      const degMeta = OFFICIAL_ACADEMY_DEGREES.find(
                        (d) => d.value === selectedDegree
                      );
                      if (degMeta && degMeta.centerId !== nextCenter) {
                        setSelectedDegree('Todos');
                        setSelectedCourse('all');
                      }
                    }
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

          {/* 3-Step Chained Hierarchical Filters + Autocomplete (Mobile & Desktop) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 mb-5 sm:mb-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-800">
                Selector jerárquico de asignaturas{' '}
                <span className="text-slate-400 font-normal tabular-nums">
                  ({filteredSubjects.length} resultados)
                </span>
              </p>
              {hasAnyCatalogFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCenter('all');
                    setSelectedDegree('Todos');
                    setSelectedCourse('all');
                    setSearch('');
                    setAutocompleteOpen(false);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Restablecer filtros</span>
                </button>
              )}
            </div>

            <div className="space-y-3">
              {/* 1. Buscador primero (siempre visible con autocompletado) */}
              <div ref={searchBoxRef} className="relative">
                <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">
                  Buscar asignatura o grado
                </label>
                <div className="relative">
                  <Search className="w-5 h-5 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    type="search"
                    value={search}
                    onFocus={() => setAutocompleteOpen(true)}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setAutocompleteOpen(true);
                    }}
                    placeholder="Escribe 2-3 letras (ej. Termotecnia, Civil, Farmacología...)"
                    className="w-full min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] pl-11 pr-10 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setAutocompleteOpen(false);
                      }}
                      aria-label="Limpiar buscador"
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {autocompleteOpen && autocompleteSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 z-30 max-h-64 overflow-y-auto rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-[var(--shadow-elevated)] divide-y divide-[var(--border-subtle)]">
                    {autocompleteSuggestions.map((subj) => {
                      const courseLabel = formatSubjectCoursesLabel(subj, selectedDegree);
                      return (
                        <button
                          key={`auto-${subj.id}`}
                          type="button"
                          onClick={() => {
                            setAutocompleteOpen(false);
                            setActiveSubjectId(subj.id);
                            setSubjectTab('reviews');
                          }}
                          className="w-full min-h-[44px] text-left px-3.5 py-2.5 hover:bg-[var(--accent-soft)] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                              {subj.name}
                            </p>
                            <p className="text-xs text-[var(--text-secondary)] truncate">
                              {formatCompactDegrees(subj.degrees || [], selectedDegree)}
                            </p>
                          </div>
                          {courseLabel && (
                            <span className="px-2 py-0.5 rounded-[999px] bg-[var(--bg-subtle)] text-[var(--text-secondary)] text-xs font-bold shrink-0 tabular-nums">
                              {courseLabel}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* 2. Carrera / Grado */}
                <div>
                  <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">
                    Carrera / Grado
                  </label>
                  <select
                    value={selectedDegree}
                    onChange={(e) => {
                      const nextDegree = e.target.value;
                      setSelectedDegree(nextDegree);
                      const nextMax =
                        nextDegree === 'Todos'
                          ? 5
                          : OFFICIAL_ACADEMY_DEGREES.find((d) => d.value === nextDegree)?.maxCourse ??
                            4;
                      if (selectedCourse !== 'all' && selectedCourse > nextMax) {
                        setSelectedCourse('all');
                      }
                    }}
                    className="w-full min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  >
                    <option value="Todos">Todas las carreras</option>
                    {availableDegreeOptions.map((deg) => (
                      <option key={deg.value} value={deg.value}>
                        {deg.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 3. Curso */}
                <div>
                  <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1">
                    Curso
                  </label>
                  <select
                    value={selectedCourse === 'all' ? 'all' : String(selectedCourse)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedCourse(val === 'all' ? 'all' : Number(val));
                    }}
                    className="w-full min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  >
                    <option value="all">Todos los cursos</option>
                    {availableCourseOptions.map((year) => (
                      <option key={year} value={String(year)}>
                        {year}º Curso
                      </option>
                    ))}
                  </select>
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
              const isExpanded = isNarrowedView || Boolean(expandedCenters[center.id]);
              const visibleCenterSubjects = isExpanded
                ? centerSubjects
                : centerSubjects.slice(0, 9);
              const hiddenCount = centerSubjects.length - visibleCenterSubjects.length;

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
                    {visibleCenterSubjects.map((subj, idx) => {
                      const stats = getSubjectStats(subj);
                      const dm = getDifficultyMeta(stats.avgDiff);
                      const subjThemeKey = resolveSubjectThemeKey(subj.centerId, subj.degrees);
                      const subjVisuals = getSubjectThemeVisuals(subjThemeKey);
                      const courseLabel = formatSubjectCoursesLabel(subj, selectedDegree);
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
                          <StudyMotifsOverlay
                            facultyKey={subjThemeKey}
                            studyKey={1}
                            seed={idx + 1}
                          />

                          <div className="relative z-10 w-full">
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${subjVisuals.badgeClass}`}
                                >
                                  {getStudyFacultyLabel(subjThemeKey)}
                                </span>
                                {courseLabel && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 tabular-nums shrink-0">
                                    {courseLabel}
                                  </span>
                                )}
                              </div>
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
                              {formatCompactDegrees(subj.degrees || [], selectedDegree)}
                            </p>
                          </div>

                          <div className="relative z-10 w-full flex items-center justify-between pt-2.5 border-t border-slate-200/60 text-xs text-slate-600 tabular-nums">
                            <span className="inline-flex items-center gap-1.5">
                              <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                              {stats.avgDiff
                                ? `${stats.avgDiff}/5 (${stats.count})`
                                : 'Sin reseñas'}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1.5 font-semibold ${subjVisuals.accentText}`}
                            >
                              <FileText className="w-3.5 h-3.5" />
                              {stats.notesCount} apuntes
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {hiddenCount > 0 && (
                    <div className="mt-3 flex justify-center">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCenters((prev) => ({ ...prev, [center.id]: true }))
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                        <span>
                          Mostrar las {centerSubjects.length} asignaturas de {center.shortName} (+{hiddenCount})
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {filteredSubjects.length === 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
                <BookX className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <h3 className="font-bold text-slate-800">Asignatura no encontrada</h3>
                <p className="text-sm text-slate-500 mt-1 mb-4">
                  ¿Es una optativa nueva? Puedes añadirla al catálogo o restablecer los filtros.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {hasAnyCatalogFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCenter('all');
                        setSelectedDegree('Todos');
                        setSelectedCourse('all');
                        setSearch('');
                      }}
                      className="px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
                    >
                      Restablecer filtros
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => guardAction(() => setAddSubjectOpen(true))}
                    className="px-4 py-2 rounded-xl bg-[#2563EB] text-white text-sm font-semibold cursor-pointer"
                  >
                    + Añadir asignatura
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Review Modal (Accessible from both Catalog & Subject Detail) */}
      <Modal
        isOpen={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        title={
          modalSubjectForTitle
            ? `Opinión · ${modalSubjectForTitle.name}`
            : 'Valorar asignatura y profesor'
        }
      >
        <form onSubmit={handleCreateReview} className="p-4 sm:p-5 space-y-3">
          {!activeSubject && (
            <SubjectCascadePicker
              subjects={subjects}
              selectedSubject={modalTargetSubject}
              onSelectSubject={(subj) => setModalSubjectId(subj?.id || null)}
              disabled={busy}
            />
          )}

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
            className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            {busy ? 'Publicando...' : 'Publicar opinión'}
          </button>
        </form>
      </Modal>

      {/* Note Upload Modal (Accessible from both Catalog & Subject Detail) */}
      <Modal
        isOpen={noteModalOpen}
        onClose={() => !busy && setNoteModalOpen(false)}
        title={
          modalSubjectForTitle
            ? `Material · ${modalSubjectForTitle.name}`
            : 'Subir apuntes al Campus'
        }
      >
        <form onSubmit={handleCreateNote} className="p-4 sm:p-5 space-y-3">
          {!activeSubject && (
            <SubjectCascadePicker
              subjects={subjects}
              selectedSubject={modalTargetSubject}
              onSelectSubject={(subj) => setModalSubjectId(subj?.id || null)}
              disabled={busy}
            />
          )}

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
              accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                if (!f) {
                  setNoteFile(null);
                  return;
                }
                const allowedExt = /\.(pdf|docx?)$/i.test(f.name);
                const allowedMime = [
                  'application/pdf',
                  'application/msword',
                  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                  '',
                ].includes(f.type);
                if (!allowedExt || !allowedMime) {
                  e.target.value = '';
                  setNoteFile(null);
                  onNotify('Tipo de archivo no permitido. Solo se aceptan PDF, DOC o DOCX.', 'error');
                  return;
                }
                if (f.size > 8 * 1024 * 1024) {
                  e.target.value = '';
                  setNoteFile(null);
                  onNotify('El documento supera el tamaño máximo permitido (8 MB).', 'error');
                  return;
                }
                setNoteFile(f);
              }}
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
        maxWidthClass={previewNote?.url.startsWith('data:image/') ? 'max-w-lg' : 'max-w-3xl'}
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
                ) : getSafeExternalHref(previewNote.url) ? (
                  <a
                    href={getSafeExternalHref(previewNote.url) || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    <span>Abrir enlace de apuntes</span>
                  </a>
                ) : null}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Review Detail Modal (Deep-Link / Click View) */}
      <Modal
        isOpen={Boolean(detailReview)}
        onClose={() => setDetailReview(null)}
        title={
          detailReview && activeSubject
            ? `${detailReview.professor} · ${activeSubject.name}`
            : 'Reseña'
        }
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
                    Por <strong className="text-slate-900">{detailReview.author}</strong> ·{' '}
                    {detailReview.date}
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
                  <span className="text-slate-600 block mb-1">
                    Examen {detailReview.difficulty}/5
                  </span>
                  <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-rose-500 rounded-full"
                      style={{ width: `${(detailReview.difficulty / 5) * 100}%` }}
                    />
                  </div>
                </div>
                <div>
                  <span className="text-slate-600 block mb-1">Ir a clase {att}/5</span>
                  <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-amber-500 rounded-full"
                      style={{ width: `${(att / 5) * 100}%` }}
                    />
                  </div>
                </div>
                <div>
                  <span className="text-slate-600 block mb-1">Apuntes {notesReq}/5</span>
                  <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full ${activeSubjectVisuals.barFillClass} rounded-full`}
                      style={{ width: `${(notesReq / 5) * 100}%` }}
                    />
                  </div>
                </div>
              </div>

              {detailReview.tags && detailReview.tags.length > 0 && (
                <p className={`text-xs font-semibold ${activeSubjectVisuals.accentText}`}>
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
                const firstDeg = OFFICIAL_ACADEMY_DEGREES.find((d) => d.centerId === nextCenter);
                if (firstDeg) setSubjDegree(firstDeg.value);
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
              {OFFICIAL_ACADEMY_DEGREES.filter((d) => d.centerId === subjCenter).map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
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
            className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            {busy ? 'Guardando...' : 'Guardar asignatura'}
          </button>
        </form>
      </Modal>
    </section>
  );
}
