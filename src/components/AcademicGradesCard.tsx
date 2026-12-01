import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calculator,
  Calendar,
  Check,
  CheckSquare,
  GraduationCap,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  CONVOCATORIA_LABELS,
  getCatalogForDegree,
  getSubjectDisplaySchedules,
  NURSING_CONVOCATORIA_PERIODS,
  resolveEnrolledSubjects,
  type CatalogSubject,
  type ConvocatoriaKey,
  type CustomExamDatesMap,
} from '../lib/examCatalog2627';
import {
  deleteUserAcademicRecord,
  loadLocalAcademicRecords,
  loadLocalCustomExamDates,
  loadLocalEnrolledSubjects,
  saveUserAcademicRecord,
  saveUserEnrolledSubjects,
  subscribeUserAcademicRecords,
} from '../services/firestoreService';
import type {
  AcademicCourseRecord,
  AcademicSubjectGrades,
  GradeEvalItem,
  GradeEvalType,
} from '../types/unilife';
import { Modal } from './Modal';

interface AcademicGradesCardProps {
  userId: string;
  userDegree?: string | null;
  enrolledSubjectIds?: string[];
  customExamDates?: CustomExamDatesMap;
  onEnrolledUpdated?: (ids: string[], customDates: CustomExamDatesMap) => void;
  onOpenCalendar?: () => void;
  onOpenHabits?: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const COURSE_PRESETS = ['1º Carrera', '2º Carrera', '3º Carrera', '4º Carrera', '2025/2026', '2026/2027'];

function normalizeText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function computeSubjectSummary(subject: AcademicSubjectGrades) {
  const totalWeight = subject.items.reduce((acc, item) => acc + (Number(item.weight) || 0), 0);
  const roundedWeight = Math.round(totalWeight * 100) / 100;
  const weightedPoints = subject.items.reduce(
    (acc, item) => acc + (Number(item.grade) || 0) * ((Number(item.weight) || 0) / 100),
    0
  );
  const currentWeightedAvg =
    roundedWeight > 0
      ? Math.round((weightedPoints / (roundedWeight / 100)) * 100) / 100
      : null;
  const accumulatedOutOf10 = Math.round(weightedPoints * 100) / 100;

  return {
    totalWeight: roundedWeight,
    currentWeightedAvg,
    accumulatedOutOf10,
    overWeight: roundedWeight > 100.001,
  };
}

function computeCourseAverage(course: AcademicCourseRecord): number | null {
  const subjectAverages = (course.subjects || [])
    .map((s) => computeSubjectSummary(s).currentWeightedAvg)
    .filter((avg): avg is number => avg !== null);
  if (subjectAverages.length === 0) return null;
  const sum = subjectAverages.reduce((acc, v) => acc + v, 0);
  return Math.round((sum / subjectAverages.length) * 100) / 100;
}

export function AcademicGradesCard({
  userId,
  userDegree,
  enrolledSubjectIds,
  customExamDates,
  onEnrolledUpdated,
  onOpenCalendar,
  onOpenHabits,
  onNotify,
}: AcademicGradesCardProps) {
  const [courses, setCourses] = useState<AcademicCourseRecord[]>(() =>
    loadLocalAcademicRecords(userId)
  );
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [newCourseName, setNewCourseName] = useState('');
  const [newSubjectName, setNewSubjectName] = useState('');

  // Enrolled subjects modal state
  const [localEnrolledIds, setLocalEnrolledIds] = useState<string[]>(() =>
    enrolledSubjectIds !== undefined ? enrolledSubjectIds : loadLocalEnrolledSubjects(userId)
  );
  const [localCustomDates, setLocalCustomDates] = useState<CustomExamDatesMap>(() =>
    customExamDates !== undefined ? customExamDates : loadLocalCustomExamDates(userId)
  );
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [draftSelectedIds, setDraftSelectedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [savingEnrolled, setSavingEnrolled] = useState(false);

  // Custom exam dates editor modal (for Enfermería / custom overrides)
  const [editingExamSubject, setEditingExamSubject] = useState<CatalogSubject | null>(null);
  const [examDrafts, setExamDrafts] = useState<
    Record<ConvocatoriaKey, { date: string; time: string; aula: string }>
  >({
    dic: { date: '', time: '', aula: '' },
    feb: { date: '', time: '', aula: '' },
    jun: { date: '', time: '', aula: '' },
    sep: { date: '', time: '', aula: '' },
  });
  const [savingExamDates, setSavingExamDates] = useState(false);

  // Per-subject inline add item drafts
  const [itemDrafts, setItemDrafts] = useState<
    Record<string, { name: string; type: GradeEvalType; grade: string; weight: string }>
  >({});

  useEffect(() => {
    if (!userId) {
      setCourses([]);
      setLocalEnrolledIds([]);
      setLocalCustomDates({});
      return;
    }
    setCourses(loadLocalAcademicRecords(userId));
    const unsub = subscribeUserAcademicRecords(userId, (next) => {
      setCourses(next);
    });
    return () => unsub();
  }, [userId]);

  useEffect(() => {
    if (enrolledSubjectIds !== undefined) {
      setLocalEnrolledIds(enrolledSubjectIds);
    }
  }, [enrolledSubjectIds]);

  useEffect(() => {
    if (customExamDates !== undefined) {
      setLocalCustomDates(customExamDates);
    }
  }, [customExamDates]);

  useEffect(() => {
    if (courses.length === 0) {
      setSelectedCourseId('');
      return;
    }
    if (!selectedCourseId || !courses.some((c) => c.id === selectedCourseId)) {
      setSelectedCourseId(courses[0].id);
    }
  }, [courses, selectedCourseId]);

  const degreeCatalog = useMemo(() => getCatalogForDegree(userDegree), [userDegree]);
  const enrolledSubjectsList = useMemo(
    () => resolveEnrolledSubjects(localEnrolledIds),
    [localEnrolledIds]
  );

  const activeCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) || null,
    [courses, selectedCourseId]
  );

  const courseChartRows = useMemo(
    () =>
      courses.map((course) => {
        const avg = computeCourseAverage(course);
        return {
          id: course.id,
          name: course.courseName,
          avg,
          subjectsCount: (course.subjects || []).length,
        };
      }),
    [courses]
  );

  const filteredCatalogCourses = useMemo(() => {
    if (!degreeCatalog) return [];
    const q = normalizeText(searchQuery);
    if (!q) return degreeCatalog.courses;
    return degreeCatalog.courses
      .map((group) => ({
        ...group,
        subjects: group.subjects.filter(
          (s) => normalizeText(s.name).includes(q) || normalizeText(group.label).includes(q)
        ),
      }))
      .filter((group) => group.subjects.length > 0);
  }, [degreeCatalog, searchQuery]);

  const persistCourse = async (nextCourse: AcademicCourseRecord) => {
    setCourses((prev) =>
      [...prev.filter((c) => c.id !== nextCourse.id), nextCourse].sort(
        (a, b) => a.orderIndex - b.orderIndex
      )
    );
    await saveUserAcademicRecord(userId, {
      id: nextCourse.id,
      courseName: nextCourse.courseName,
      orderIndex: nextCourse.orderIndex,
      subjects: nextCourse.subjects,
    });
  };

  const openEnrolledModal = () => {
    setDraftSelectedIds(localEnrolledIds);
    setSearchQuery('');
    setSelectorOpen(true);
  };

  const toggleDraftSubject = (subjectId: string) => {
    setDraftSelectedIds((prev) =>
      prev.includes(subjectId) ? prev.filter((id) => id !== subjectId) : [...prev, subjectId]
    );
  };

  const toggleDraftCourseGroup = (subjectsInGroup: CatalogSubject[]) => {
    const idsInGroup = subjectsInGroup.map((s) => s.id);
    const allSelected = idsInGroup.every((id) => draftSelectedIds.includes(id));
    if (allSelected) {
      setDraftSelectedIds((prev) => prev.filter((id) => !idsInGroup.includes(id)));
    } else {
      setDraftSelectedIds((prev) => Array.from(new Set([...prev, ...idsInGroup])));
    }
  };

  const handleSaveEnrolledSubjects = async () => {
    if (draftSelectedIds.length > 30) {
      onNotify('Puedes seleccionar un máximo de 30 asignaturas activas a la vez', 'error');
      return;
    }

    setSavingEnrolled(true);
    try {
      const saved = await saveUserEnrolledSubjects(userId, draftSelectedIds, localCustomDates);
      setLocalEnrolledIds(saved.enrolledSubjectIds);
      onEnrolledUpdated?.(saved.enrolledSubjectIds, localCustomDates);

      // Sync selected subjects into active course ("2026/2027") WITHOUT deleting existing grades/items
      const selectedCatalogSubjects = resolveEnrolledSubjects(saved.enrolledSubjectIds);
      const selectedCatIdSet = new Set(selectedCatalogSubjects.map((s) => `cat-${s.id}`));

      const existingTarget =
        courses.find(
          (c) =>
            normalizeText(c.courseName) === '2026/2027' ||
            normalizeText(c.courseName) === 'curso 2026/2027'
        ) || null;

      const baseCourse: AcademicCourseRecord = existingTarget
        ? existingTarget
        : {
            id: 'course-2026-2027',
            userId,
            courseName: '2026/2027',
            orderIndex: courses.length,
            subjects: [],
          };

      // Keep all manual subjects + any catalog subjects that still remain checked OR already have entered grades
      const keptSubjects = (baseCourse.subjects || []).filter((subj) => {
        if (!subj.id.startsWith('cat-')) return true;
        if (selectedCatIdSet.has(subj.id)) return true;
        return (subj.items || []).length > 0;
      });

      const mergedSubjects: AcademicSubjectGrades[] = [...keptSubjects];
      for (const catSubj of selectedCatalogSubjects) {
        const expectedId = `cat-${catSubj.id}`;
        const normName = normalizeText(catSubj.name);
        const alreadyExists = mergedSubjects.some(
          (s) => s.id === expectedId || normalizeText(s.name) === normName
        );
        if (!alreadyExists && mergedSubjects.length < 30) {
          mergedSubjects.push({
            id: expectedId,
            name: catSubj.name.slice(0, 100),
            items: [],
          });
        }
      }

      const updatedCourse: AcademicCourseRecord = {
        ...baseCourse,
        subjects: mergedSubjects,
      };

      await persistCourse(updatedCourse);
      setSelectedCourseId(updatedCourse.id);
      setSelectorOpen(false);
      onNotify(
        `${saved.enrolledSubjectIds.length} ${
          saved.enrolledSubjectIds.length === 1 ? 'asignatura guardada' : 'asignaturas guardadas'
        } y sincronizadas con tus notas y Mi calendario`
      );
    } catch {
      onNotify('No se pudieron guardar las asignaturas seleccionadas', 'error');
    } finally {
      setSavingEnrolled(false);
    }
  };

  const openExamDatesEditor = (subj: CatalogSubject) => {
    const schedules = getSubjectDisplaySchedules(subj.id, localCustomDates);
    const nextDrafts: Record<ConvocatoriaKey, { date: string; time: string; aula: string }> = {
      dic: { date: '', time: '', aula: '' },
      feb: { date: '', time: '', aula: '' },
      jun: { date: '', time: '', aula: '' },
      sep: { date: '', time: '', aula: '' },
    };
    for (const key of ['dic', 'feb', 'jun', 'sep'] as const) {
      const custom = localCustomDates[subj.id]?.[key];
      const existing = schedules.find((s) => s.convocatoria === key);
      if (custom) {
        nextDrafts[key] = {
          date: custom.date || '',
          time: custom.time || '',
          aula: custom.aula || '',
        };
      } else if (existing && existing.startDate === existing.endDate) {
        nextDrafts[key] = {
          date: existing.startDate,
          time: existing.time || '',
          aula: existing.aula || '',
        };
      }
    }
    setExamDrafts(nextDrafts);
    setEditingExamSubject(subj);
  };

  const handleSaveCustomExamDates = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExamSubject) return;
    setSavingExamDates(true);
    try {
      const nextSubjMap: Partial<Record<ConvocatoriaKey, { date: string; time?: string; aula?: string }>> = {};
      for (const key of ['dic', 'feb', 'jun', 'sep'] as const) {
        const entry = examDrafts[key];
        if (entry.date && /^\d{4}-\d{2}-\d{2}$/.test(entry.date)) {
          nextSubjMap[key] = {
            date: entry.date,
            ...(entry.time.trim() ? { time: entry.time.trim() } : {}),
            ...(entry.aula.trim() ? { aula: entry.aula.trim() } : {}),
          };
        }
      }

      const nextAll: CustomExamDatesMap = { ...localCustomDates };
      if (Object.keys(nextSubjMap).length > 0) {
        nextAll[editingExamSubject.id] = nextSubjMap;
      } else {
        delete nextAll[editingExamSubject.id];
      }

      await saveUserEnrolledSubjects(userId, localEnrolledIds, nextAll);
      setLocalCustomDates(nextAll);
      onEnrolledUpdated?.(localEnrolledIds, nextAll);
      setEditingExamSubject(null);
      onNotify(`Fechas de examen actualizadas para ${editingExamSubject.name}`);
    } catch {
      onNotify('No se pudieron guardar las fechas de examen', 'error');
    } finally {
      setSavingExamDates(false);
    }
  };

  const findMatchingCatalogSubject = (subj: AcademicSubjectGrades): CatalogSubject | null => {
    if (subj.id.startsWith('cat-')) {
      const rawId = subj.id.slice(4);
      const exact = enrolledSubjectsList.find((c) => c.id === rawId);
      if (exact) return exact;
    }
    const norm = normalizeText(subj.name);
    return enrolledSubjectsList.find((c) => normalizeText(c.name) === norm) || null;
  };

  const handleCreateCourse = async (courseLabel: string) => {
    const clean = courseLabel.trim().slice(0, 80);
    if (!clean) {
      onNotify('Escribe el nombre del curso académico', 'error');
      return;
    }
    if (courses.some((c) => c.courseName.toLowerCase() === clean.toLowerCase())) {
      onNotify('Ese curso ya existe en tu historial', 'info');
      return;
    }
    const created: AcademicCourseRecord = {
      id: `course-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      userId,
      courseName: clean,
      orderIndex: courses.length,
      subjects: [],
    };
    setNewCourseName('');
    setSelectedCourseId(created.id);
    await persistCourse(created);
    onNotify(`Curso "${clean}" creado (100% privado)`);
  };

  const handleDeleteCourse = async (course: AcademicCourseRecord) => {
    setCourses((prev) => prev.filter((c) => c.id !== course.id));
    await deleteUserAcademicRecord(userId, course.id);
    onNotify(`Curso "${course.courseName}" eliminado`, 'info');
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse) return;
    const clean = newSubjectName.trim().slice(0, 100);
    if (clean.length < 2) {
      onNotify('Indica el nombre de la asignatura', 'error');
      return;
    }
    const nextSubject: AcademicSubjectGrades = {
      id: `subj-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: clean,
      items: [],
    };
    setNewSubjectName('');
    await persistCourse({
      ...activeCourse,
      subjects: [...(activeCourse.subjects || []), nextSubject],
    });
    onNotify(`Asignatura "${clean}" añadida`);
  };

  const handleDeleteSubject = async (subjectId: string) => {
    if (!activeCourse) return;
    await persistCourse({
      ...activeCourse,
      subjects: activeCourse.subjects.filter((s) => s.id !== subjectId),
    });
    onNotify('Asignatura eliminada', 'info');
  };

  const getDraft = (subjectId: string) =>
    itemDrafts[subjectId] || { name: '', type: 'Examen' as GradeEvalType, grade: '', weight: '' };

  const setDraft = (
    subjectId: string,
    patch: Partial<{ name: string; type: GradeEvalType; grade: string; weight: string }>
  ) => {
    setItemDrafts((prev) => ({
      ...prev,
      [subjectId]: { ...getDraft(subjectId), ...patch },
    }));
  };

  const handleAddEvalItem = async (e: React.FormEvent, subjectId: string) => {
    e.preventDefault();
    if (!activeCourse) return;
    const draft = getDraft(subjectId);
    const cleanName = draft.name.trim().slice(0, 80);
    const parsedGrade = Number(draft.grade.replace(',', '.'));
    const parsedWeight = Number(draft.weight.replace(',', '.'));

    if (!cleanName) {
      onNotify('Indica el nombre de la prueba o práctica', 'error');
      return;
    }
    if (!Number.isFinite(parsedGrade) || parsedGrade < 0 || parsedGrade > 10) {
      onNotify('La nota debe estar entre 0 y 10', 'error');
      return;
    }
    if (!Number.isFinite(parsedWeight) || parsedWeight <= 0 || parsedWeight > 100) {
      onNotify('El porcentaje de peso debe ser entre 1% y 100%', 'error');
      return;
    }

    const newItem: GradeEvalItem = {
      id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      type: draft.type,
      grade: Math.round(parsedGrade * 100) / 100,
      weight: Math.round(parsedWeight * 100) / 100,
    };

    const nextSubjects = activeCourse.subjects.map((s) =>
      s.id === subjectId ? { ...s, items: [...s.items, newItem] } : s
    );

    setItemDrafts((prev) => ({
      ...prev,
      [subjectId]: { name: '', type: draft.type, grade: '', weight: '' },
    }));

    await persistCourse({
      ...activeCourse,
      subjects: nextSubjects,
    });
  };

  const handleDeleteEvalItem = async (subjectId: string, itemId: string) => {
    if (!activeCourse) return;
    const nextSubjects = activeCourse.subjects.map((s) =>
      s.id === subjectId ? { ...s, items: s.items.filter((it) => it.id !== itemId) } : s
    );
    await persistCourse({
      ...activeCourse,
      subjects: nextSubjects,
    });
  };

  const activeCourseAvg = activeCourse ? computeCourseAverage(activeCourse) : null;

  return (
    <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5 sm:space-y-6">
      {/* Header + Strict Privacy Notice */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display font-extrabold text-lg sm:text-xl text-slate-900 inline-flex items-center gap-2">
              <Calculator className="w-5 h-5 text-[#2563EB]" />
              <span>Mis Notas y Progreso Académico</span>
            </h2>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              <Lock className="w-3 h-3" />
              <span>100% Privado</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500">
            Solo tú puedes ver y editar tus notas. Calcula tu media ponderada por asignatura y compara tu evolución año a año.
          </p>
        </div>

        {activeCourse && (
          <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-right shrink-0">
            <p className="text-[11px] font-semibold text-slate-500">
              Media {activeCourse.courseName}
            </p>
            <p className="font-display text-lg font-extrabold text-[#2563EB] tabular-nums">
              {activeCourseAvg !== null ? `${activeCourseAvg.toFixed(2)} / 10` : '—'}
            </p>
          </div>
        )}
      </div>

      {/* Prominent Enrolled Subjects Selector Banner (Curso 2026/2027) */}
      <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/35 bg-indigo-50/70 dark:bg-indigo-950/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-800 dark:text-indigo-200">
              <GraduationCap className="w-4 h-4 text-indigo-600 dark:text-indigo-300 shrink-0" />
              <span>Matrícula Curso 2026/2027</span>
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-white dark:bg-slate-900/80 border border-indigo-200 dark:border-indigo-500/40 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
              {localEnrolledIds.length}{' '}
              {localEnrolledIds.length === 1
                ? 'asignatura seleccionada'
                : 'asignaturas seleccionadas'}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {userDegree
              ? `Grado configurado: ${userDegree}. Marca tus asignaturas matriculadas para cargarlas en tu calculadora y sincronizar sus fechas oficiales de examen en Mi calendario.`
              : 'Configura tu grado universitario en Hábitos y contacto para cargar el catálogo oficial de asignaturas y exámenes 2026/2027.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openEnrolledModal}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
          >
            <CheckSquare className="w-4 h-4 shrink-0" />
            <span>¿Qué asignaturas estás cursando este año?</span>
          </button>

          {localEnrolledIds.length > 0 && onOpenCalendar && (
            <button
              type="button"
              onClick={onOpenCalendar}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-indigo-200 dark:border-indigo-500/40 bg-white hover:bg-slate-50 text-indigo-700 dark:text-indigo-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Ver exámenes en Mi calendario</span>
            </button>
          )}
        </div>
      </div>

      {/* Comparative Bar Chart Across Academic Years */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs sm:text-sm font-bold text-slate-800 inline-flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#2563EB]" />
            <span>Evolución de nota media por curso académico</span>
          </h3>
          <span className="text-[11px] font-semibold text-slate-500">
            Escala 0 a 10 · Línea de aprobado en 5.0
          </span>
        </div>

        {courseChartRows.length === 0 ? (
          <div className="py-6 text-center space-y-2">
            <p className="text-xs text-slate-500">
              Crea tu primer curso académico para visualizar aquí la gráfica comparativa de tus medias por año.
            </p>
            <button
              type="button"
              onClick={() => handleCreateCourse('2026/2027')}
              className="px-3.5 py-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Crear 2026/2027</span>
            </button>
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            {(() => {
              const barSlotWidth = 96;
              const chartWidth = Math.max(360, courseChartRows.length * barSlotWidth + 48);
              const chartHeight = 164;
              const topPad = 24;
              const bottomPad = 34;
              const plotHeight = chartHeight - topPad - bottomPad;
              const passLineY = topPad + plotHeight * 0.5;

              return (
                <svg
                  viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                  role="img"
                  aria-label="Gráfica comparativa de nota media por curso académico"
                  className="w-full h-40 sm:h-44 select-none"
                  style={
                    courseChartRows.length > 3
                      ? { minWidth: `${chartWidth}px` }
                      : undefined
                  }
                >
                  {[0, 2.5, 5, 7.5, 10].map((tick) => {
                    const y = topPad + plotHeight * (1 - tick / 10);
                    const isPass = tick === 5;
                    return (
                      <g key={tick}>
                        <line
                          x1={32}
                          y1={y}
                          x2={chartWidth - 12}
                          y2={y}
                          stroke={isPass ? '#10B981' : 'var(--border-subtle)'}
                          strokeWidth={isPass ? '1.3' : '1'}
                          strokeDasharray={isPass ? '4 4' : undefined}
                          strokeOpacity={isPass ? 0.8 : 0.85}
                        />
                        <text
                          x={26}
                          y={y + 3}
                          textAnchor="end"
                          fontSize="9.5"
                          fontWeight="600"
                          fill="var(--text-secondary)"
                        >
                          {tick}
                        </text>
                      </g>
                    );
                  })}

                  {courseChartRows.map((row, idx) => {
                    const barWidth = 36;
                    const xCenter = 48 + idx * barSlotWidth + barSlotWidth / 2 - 12;
                    const x = xCenter - barWidth / 2;
                    const val = row.avg ?? 0;
                    const barH = row.avg !== null ? Math.max(4, (val / 10) * plotHeight) : 4;
                    const y = topPad + plotHeight - barH;
                    const isSelected = row.id === selectedCourseId;
                    const fill =
                      row.avg === null
                        ? '#CBD5E1'
                        : row.avg < 5
                        ? '#F43F5E'
                        : isSelected
                        ? '#2563EB'
                        : '#10B981';

                    return (
                      <g
                        key={row.id}
                        className="cursor-pointer"
                        onClick={() => setSelectedCourseId(row.id)}
                      >
                        <rect
                          x={x}
                          y={y}
                          width={barWidth}
                          height={barH}
                          rx="7"
                          fill={fill}
                          fillOpacity={isSelected ? 1 : 0.84}
                        />
                        <text
                          x={xCenter}
                          y={y - 6}
                          textAnchor="middle"
                          fontSize="10.5"
                          fontWeight="700"
                          fill="var(--text-primary)"
                        >
                          {row.avg !== null ? row.avg.toFixed(2) : '—'}
                        </text>
                        <text
                          x={xCenter}
                          y={chartHeight - 14}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight={isSelected ? '700' : '600'}
                          fill={isSelected ? '#2563EB' : 'var(--text-secondary)'}
                        >
                          {row.name.length > 13 ? `${row.name.slice(0, 12)}…` : row.name}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              );
            })()}
          </div>
        )}
      </div>

      {/* Course Selector + Create Course */}
      <div className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {courses.map((course) => {
              const active = course.id === selectedCourseId;
              const avg = computeCourseAverage(course);
              return (
                <button
                  key={course.id}
                  type="button"
                  onClick={() => setSelectedCourseId(course.id)}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#2563EB] text-white border-[#2563EB]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>{course.courseName}</span>
                  {avg !== null && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-white border border-slate-200 text-slate-700'
                      }`}
                    >
                      {avg.toFixed(2)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleCreateCourse(newCourseName);
            }}
            className="flex items-center gap-2 w-full lg:w-auto shrink-0"
          >
            <input
              type="text"
              maxLength={80}
              value={newCourseName}
              onChange={(e) => setNewCourseName(e.target.value)}
              placeholder="Ej. 2º Carrera o 2025/2026"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 min-h-[40px] text-xs flex-1 min-w-0 sm:w-52 sm:flex-initial"
            />
            <button
              type="submit"
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Añadir curso</span>
            </button>
          </form>
        </div>

        {/* Quick presets for empty or adding fast */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-slate-500 font-medium">Cursos rápidos:</span>
          {COURSE_PRESETS.filter(
            (preset) => !courses.some((c) => c.courseName.toLowerCase() === preset.toLowerCase())
          )
            .slice(0, 4)
            .map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => void handleCreateCourse(preset)}
                className="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 font-semibold cursor-pointer"
              >
                + {preset}
              </button>
            ))}
        </div>
      </div>

      {/* Selected Course Subjects & Evaluation Calculator */}
      {activeCourse && (
        <div className="space-y-4 pt-2 border-t border-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <form onSubmit={handleAddSubject} className="flex flex-1 items-center gap-2 max-w-md w-full">
              <input
                type="text"
                maxLength={100}
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                placeholder={`Nueva asignatura en ${activeCourse.courseName}...`}
                className="flex-1 min-w-0 min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs sm:text-sm"
              />
              <button
                type="submit"
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Asignatura</span>
              </button>
            </form>

            <button
              type="button"
              onClick={() => void handleDeleteCourse(activeCourse)}
              className="text-xs font-semibold text-rose-600 hover:underline inline-flex items-center gap-1 self-start sm:self-auto cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Eliminar curso {activeCourse.courseName}</span>
            </button>
          </div>

          {activeCourse.subjects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-6 text-center text-xs text-slate-500">
              <BookOpen className="w-7 h-7 text-slate-300 mx-auto mb-2" />
              Añade tus asignaturas de <strong>{activeCourse.courseName}</strong> manualmente o usa el botón{' '}
              <strong>&ldquo;¿Qué asignaturas estás cursando este año?&rdquo;</strong> para cargarlas automáticamente.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {activeCourse.subjects.map((subj) => {
                const summary = computeSubjectSummary(subj);
                const draft = getDraft(subj.id);
                const matchedCat = findMatchingCatalogSubject(subj);
                const subjectExams = matchedCat
                  ? getSubjectDisplaySchedules(matchedCat.id, localCustomDates)
                  : [];

                return (
                  <div
                    key={subj.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/65 p-4 flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="font-display font-bold text-base text-slate-900 truncate">
                            {subj.name}
                          </h4>
                          <p className="text-xs font-semibold text-slate-600 tabular-nums mt-0.5">
                            {summary.currentWeightedAvg !== null ? (
                              <>
                                Nota actual:{' '}
                                <span
                                  className={
                                    summary.currentWeightedAvg >= 5
                                      ? 'text-emerald-600 font-bold'
                                      : 'text-rose-600 font-bold'
                                  }
                                >
                                  {summary.currentWeightedAvg.toFixed(2)} / 10
                                </span>{' '}
                                — {summary.totalWeight}% evaluado
                              </>
                            ) : (
                              'Sin evaluaciones todavía'
                            )}
                          </p>
                          {summary.currentWeightedAvg !== null && summary.totalWeight < 100 && (
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              Acumulado sobre el 100% final: {summary.accumulatedOutOf10.toFixed(2)} pts
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSubject(subj.id)}
                          aria-label={`Eliminar asignatura ${subj.name}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Official / Custom Exam Dates Quick Strip */}
                      {matchedCat && (
                        <div className="rounded-lg border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-950/30 px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            {subjectExams.length > 0 ? (
                              <p className="text-[11px] font-medium text-indigo-800 dark:text-indigo-200 leading-snug">
                                <span className="font-bold">Exámenes 26/27:</span>{' '}
                                {subjectExams
                                  .map(
                                    (ex) =>
                                      `${ex.convocatoria.toUpperCase()} ${ex.dateDisplay}${
                                        ex.time ? ` ${ex.time}` : ''
                                      }`
                                  )
                                  .join(' · ')}
                              </p>
                            ) : (
                              <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                                Sin fechas exactas asignadas aún (períodos oficiales 26/27 disponibles).
                              </p>
                            )}
                          </div>
                          {(matchedCat.isCustomDateDegree || degreeCatalog?.isNursing) && (
                            <button
                              type="button"
                              onClick={() => openExamDatesEditor(matchedCat)}
                              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-500/40 hover:bg-indigo-50 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>{subjectExams.length > 0 ? 'Editar fechas' : 'Añadir fechas'}</span>
                            </button>
                          )}
                        </div>
                      )}

                      {summary.overWeight && (
                        <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 font-semibold flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>
                            ¡Atención! La suma de pesos supera el 100% ({summary.totalWeight}%). Ajusta los porcentajes.
                          </span>
                        </div>
                      )}

                      {/* Evaluation Items List */}
                      {subj.items.length > 0 && (
                        <div className="divide-y divide-slate-200/70 rounded-xl border border-slate-200 bg-white overflow-hidden">
                          {subj.items.map((item) => (
                            <div
                              key={item.id}
                              className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                    item.type === 'Examen'
                                      ? 'bg-blue-500/12 text-[#2563EB]'
                                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  }`}
                                >
                                  {item.type}
                                </span>
                                <span className="font-semibold text-slate-800 truncate">
                                  {item.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                                <span className="font-mono font-bold text-slate-900">
                                  {Number(item.grade).toFixed(2)}
                                </span>
                                <span className="text-[11px] text-slate-500 font-mono">
                                  ({item.weight}%)
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteEvalItem(subj.id, item.id)}
                                  aria-label={`Eliminar ${item.name}`}
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Add Evaluation Item Inline Form */}
                    <form
                      onSubmit={(e) => void handleAddEvalItem(e, subj.id)}
                      className="grid grid-cols-12 gap-2 sm:gap-1.5 pt-2 border-t border-slate-200/70"
                    >
                      <input
                        type="text"
                        maxLength={80}
                        value={draft.name}
                        onChange={(e) => setDraft(subj.id, { name: e.target.value })}
                        placeholder="Ej. Parcial 1"
                        className="col-span-12 sm:col-span-5 min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <select
                        value={draft.type}
                        onChange={(e) =>
                          setDraft(subj.id, { type: e.target.value as GradeEvalType })
                        }
                        className="col-span-12 sm:col-span-3 min-h-[38px] rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium"
                      >
                        <option value="Examen">Examen</option>
                        <option value="Práctica">Práctica</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="10"
                        value={draft.grade}
                        onChange={(e) => setDraft(subj.id, { grade: e.target.value })}
                        placeholder="Nota"
                        aria-label="Nota de 0 a 10"
                        className="col-span-5 sm:col-span-2 min-h-[38px] rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-mono"
                      />
                      <input
                        type="number"
                        step="1"
                        min="1"
                        max="100"
                        value={draft.weight}
                        onChange={(e) => setDraft(subj.id, { weight: e.target.value })}
                        placeholder="%"
                        aria-label="Porcentaje de peso"
                        className="col-span-4 sm:col-span-1 min-h-[38px] rounded-lg border border-slate-200 bg-white px-2 sm:px-1.5 py-1.5 text-xs font-mono text-center"
                      />
                      <button
                        type="submit"
                        aria-label="Añadir nota"
                        className="col-span-3 sm:col-span-1 min-h-[38px] rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center cursor-pointer py-1.5"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: "¿Qué asignaturas estás cursando este año?" */}
      <Modal
        isOpen={selectorOpen}
        onClose={() => !savingEnrolled && setSelectorOpen(false)}
        title="¿Qué asignaturas estás cursando este año?"
        maxWidthClass="max-w-3xl"
      >
        <div className="flex flex-col">
          {!degreeCatalog ? (
            <div className="p-5 sm:p-6 space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2">
                <p className="text-sm font-bold text-amber-900">
                  Aún no has seleccionado tu grado universitario
                </p>
                <p className="text-xs text-amber-800 leading-relaxed">
                  Para mostrarte automáticamente todas las asignaturas y fechas oficiales de examen del curso 2026/2027, selecciona tu carrera en la pestaña <strong>Hábitos y contacto</strong>.
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectorOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cerrar
                </button>
                {onOpenHabits && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectorOpen(false);
                      onOpenHabits();
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Ir a Hábitos y contacto
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Sticky Search + Info Header */}
              <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#2563EB] uppercase tracking-wide">
                      {degreeCatalog.degreeLabel} · Curso 2026/2027
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Puedes combinar asignaturas de distintos cursos si llevas sueltas.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-500/40 text-xs font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                      {draftSelectedIds.length} / 30 seleccionadas
                    </span>
                    {draftSelectedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDraftSelectedIds([])}
                        className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                      >
                        Limpiar
                      </button>
                    )}
                  </div>
                </div>

                {degreeCatalog.note && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900 leading-relaxed">
                    {degreeCatalog.note}
                  </div>
                )}

                {degreeCatalog.isNursing && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {NURSING_CONVOCATORIA_PERIODS.map((p) => (
                      <div
                        key={p.key}
                        className="rounded-lg border border-emerald-200 bg-emerald-50/60 dark:bg-emerald-950/35 px-3 py-1.5 text-[11px] flex items-center justify-between gap-2"
                      >
                        <span className="font-bold text-emerald-800 dark:text-emerald-200">
                          {p.label}
                        </span>
                        <span className="font-mono text-emerald-700 dark:text-emerald-300">
                          {p.rangeLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscador rápido: escribe el nombre de la asignatura o curso..."
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2 text-xs sm:text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
              </div>

              {/* Grouped Course Checkboxes */}
              <div className="p-4 sm:p-5 space-y-5">
                {filteredCatalogCourses.length === 0 ? (
                  <p className="text-center text-xs sm:text-sm text-slate-500 py-8">
                    No hay asignaturas que coincidan con &ldquo;{searchQuery}&rdquo;.
                  </p>
                ) : (
                  filteredCatalogCourses.map((group) => {
                    const selectedInGroup = group.subjects.filter((s) =>
                      draftSelectedIds.includes(s.id)
                    ).length;
                    const allSelected =
                      group.subjects.length > 0 && selectedInGroup === group.subjects.length;

                    return (
                      <div
                        key={group.label}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 overflow-hidden"
                      >
                        <div className="px-3.5 py-2.5 bg-slate-100/80 dark:bg-slate-800/70 border-b border-slate-200 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <h3 className="font-display font-bold text-sm text-slate-900">
                              {group.label}
                            </h3>
                            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                              {selectedInGroup}/{group.subjects.length}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleDraftCourseGroup(group.subjects)}
                            className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                          >
                            {allSelected ? 'Desmarcar curso' : 'Marcar todo el curso'}
                          </button>
                        </div>

                        <div className="divide-y divide-slate-200/70">
                          {group.subjects.map((subj) => {
                            const checked = draftSelectedIds.includes(subj.id);
                            const displaySchedules = getSubjectDisplaySchedules(
                              subj.id,
                              localCustomDates
                            );

                            return (
                              <label
                                key={subj.id}
                                className={`flex items-start gap-3 px-3.5 py-2.5 min-h-[44px] cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-blue-50/75 dark:bg-blue-950/35'
                                    : 'bg-white hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleDraftSubject(subj.id)}
                                  className="mt-0.5 w-4 h-4 accent-[#2563EB] shrink-0 cursor-pointer"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                                      {subj.name}
                                    </span>
                                    {checked && (
                                      <Check className="w-4 h-4 text-[#2563EB] shrink-0" />
                                    )}
                                  </div>
                                  {displaySchedules.length > 0 ? (
                                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                      {displaySchedules
                                        .map(
                                          (ex) =>
                                            `${ex.convocatoria.charAt(0).toUpperCase() + ex.convocatoria.slice(1)}: ${ex.dateDisplay}${
                                              ex.time ? ` ${ex.time}` : ''
                                            }${ex.aula ? ` (${ex.aula})` : ''}`
                                        )
                                        .join(' · ')}
                                    </p>
                                  ) : (
                                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-0.5">
                                      Períodos oficiales 26/27 · Podrás añadir la fecha exacta tras guardar
                                    </p>
                                  )}
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Sticky Footer */}
              <div className="sticky bottom-0 px-4 py-3 sm:px-5 sm:py-3.5 bg-white border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5">
                <p className="text-[11px] text-slate-500">
                  Tus notas ya guardadas nunca se borrarán al actualizar la selección.
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={savingEnrolled}
                    onClick={() => setSelectorOpen(false)}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={savingEnrolled}
                    onClick={() => void handleSaveEnrolledSubjects()}
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    {savingEnrolled ? 'Guardando...' : 'Guardar asignaturas'}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* MODAL 2: Custom Exam Dates Editor (Enfermería / Asignatura) */}
      <Modal
        isOpen={Boolean(editingExamSubject)}
        onClose={() => !savingExamDates && setEditingExamSubject(null)}
        title={
          editingExamSubject
            ? `Fechas de examen · ${editingExamSubject.name}`
            : 'Fechas de examen'
        }
        maxWidthClass="max-w-xl"
      >
        {editingExamSubject && (
          <form onSubmit={(e) => void handleSaveCustomExamDates(e)} className="p-4 sm:p-5 space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Introduce las fechas exactas de tus convocatorias 2026/2027 para que aparezcan automáticamente en <strong>Mi calendario</strong>.
            </p>

            <div className="space-y-3">
              {NURSING_CONVOCATORIA_PERIODS.map((period) => {
                const entry = examDrafts[period.key];
                return (
                  <div
                    key={period.key}
                    className="rounded-xl border border-slate-200 bg-slate-50/75 p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="text-xs font-bold text-slate-900">
                        {CONVOCATORIA_LABELS[period.key]}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        Período oficial: {period.rangeLabel}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                          Fecha exacta
                        </label>
                        <input
                          type="date"
                          value={entry.date}
                          onChange={(e) =>
                            setExamDrafts((prev) => ({
                              ...prev,
                              [period.key]: { ...prev[period.key], date: e.target.value },
                            }))
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                          Hora (opcional)
                        </label>
                        <input
                          type="time"
                          value={entry.time}
                          onChange={(e) =>
                            setExamDrafts((prev) => ({
                              ...prev,
                              [period.key]: { ...prev[period.key], time: e.target.value },
                            }))
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                          Aula (opcional)
                        </label>
                        <input
                          type="text"
                          maxLength={40}
                          value={entry.aula}
                          placeholder="Ej. Aula 1.2"
                          onChange={(e) =>
                            setExamDrafts((prev) => ({
                              ...prev,
                              [period.key]: { ...prev[period.key], aula: e.target.value },
                            }))
                          }
                          className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={savingExamDates}
                onClick={() => setEditingExamSubject(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingExamDates}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                {savingExamDates ? 'Guardando...' : 'Guardar fechas'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
