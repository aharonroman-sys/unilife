import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar as CalendarIcon,
  CalendarOff,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileCheck2,
  GraduationCap,
  Lock,
  MapPin,
  PartyPopper,
  Pencil,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import {
  getNonTeachingDayForDate,
  getNonTeachingDaysInMonth,
  resolveAcademicCalendarGroup,
} from '../lib/academicCalendar2627';
import {
  getEnrolledExamsForDate,
  getEnrolledExamsForMonth,
  getUpcomingEnrolledExams,
  type CustomExamDatesMap,
} from '../lib/examCatalog2627';
import {
  deleteUserCalendarEvent,
  getLocalTodayISODate,
  loadLocalCustomExamDates,
  loadLocalEnrolledSubjects,
  loadLocalCalendarEvents,
  saveUserCalendarEvent,
  subscribeUserCalendarEvents,
} from '../services/firestoreService';
import { getMeetupSpotsMeta } from '../lib/meetupUtils';
import type {
  CalendarEventType,
  DeepLinkFocusTarget,
  Meetup,
  MeetupAttendee,
  NoClassNotice,
  PersonalCalendarEvent,
} from '../types/unilife';

interface PersonalCalendarCardProps {
  userId: string;
  userDegree?: string | null;
  enrolledSubjectIds?: string[];
  customExamDates?: CustomExamDatesMap;
  noClassNotices?: NoClassNotice[];
  joinedMeetups: Meetup[];
  meetupAttendeesMap?: Record<string, MeetupAttendee[]>;
  onOpenTarget?: (target: Omit<DeepLinkFocusTarget, 'nonce'>) => void;
  onOpenSubjectsTab?: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const WEEKDAYS_MON = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const SPANISH_MONTH_INDEX: Record<string, number> = {
  enero: 0,
  ene: 0,
  febrero: 1,
  feb: 1,
  marzo: 2,
  mar: 2,
  abril: 3,
  abr: 3,
  mayo: 4,
  may: 4,
  junio: 5,
  jun: 5,
  julio: 6,
  jul: 6,
  agosto: 7,
  ago: 7,
  septiembre: 8,
  sep: 8,
  setiembre: 8,
  octubre: 9,
  oct: 9,
  noviembre: 10,
  nov: 10,
  diciembre: 11,
  dic: 11,
};

const SPANISH_WEEKDAYS: Record<string, number> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  miércoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
  sábado: 6,
};

export function resolveMeetupCalendarDate(datetime: string): string | null {
  const raw = (datetime || '').trim().toLowerCase();
  if (!raw) return null;

  const isoMatch = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(raw);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const slashMatch = /\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/.exec(raw);
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const month = Number(slashMatch[2]);
    let year = slashMatch[3] ? Number(slashMatch[3]) : new Date().getFullYear();
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const now = new Date();
  if (/\bpasado\s+mañana\b/.test(raw)) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2);
    return getLocalTodayISODate(d);
  }
  if (/\bmañana\b/.test(raw)) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return getLocalTodayISODate(d);
  }
  if (/\bhoy\b/.test(raw)) {
    return getLocalTodayISODate(now);
  }

  const textMonthMatch = /\b(\d{1,2})\s+(?:de\s+)?([a-záéíóú]+)(?:\s+(?:de\s+)?(\d{4}))?/i.exec(raw);
  if (textMonthMatch) {
    const day = Number(textMonthMatch[1]);
    const monthName = textMonthMatch[2].toLowerCase();
    const monthIdx = SPANISH_MONTH_INDEX[monthName];
    const year = textMonthMatch[3] ? Number(textMonthMatch[3]) : now.getFullYear();
    if (typeof monthIdx === 'number' && day >= 1 && day <= 31) {
      return `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  for (const [label, targetDay] of Object.entries(SPANISH_WEEKDAYS)) {
    if (raw.includes(label)) {
      const todayIdx = now.getDay();
      let diff = targetDay - todayIdx;
      if (diff < 0) diff += 7;
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff);
      return getLocalTodayISODate(d);
    }
  }

  return null;
}

function formatReadableDateES(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function PersonalCalendarCard({
  userId,
  userDegree,
  enrolledSubjectIds,
  customExamDates,
  noClassNotices = [],
  joinedMeetups,
  meetupAttendeesMap = {},
  onOpenTarget,
  onOpenSubjectsTab,
  onNotify,
}: PersonalCalendarCardProps) {
  const todayISO = getLocalTodayISODate();
  const calendarGroup = resolveAcademicCalendarGroup(userDegree);
  const effectiveEnrolledIds = useMemo(
    () =>
      enrolledSubjectIds !== undefined
        ? enrolledSubjectIds
        : loadLocalEnrolledSubjects(userId),
    [enrolledSubjectIds, userId]
  );
  const effectiveCustomDates = useMemo(
    () =>
      customExamDates !== undefined ? customExamDates : loadLocalCustomExamDates(userId),
    [customExamDates, userId]
  );
  const [events, setEvents] = useState<PersonalCalendarEvent[]>(() =>
    loadLocalCalendarEvents(userId)
  );
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedDate, setSelectedDate] = useState<string>(todayISO);

  // Add / Edit form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [type, setType] = useState<CalendarEventType>('Examen');
  const [date, setDate] = useState(todayISO);
  const [time, setTime] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [expandedMeetupIds, setExpandedMeetupIds] = useState<Record<string, boolean>>({});

  const toggleMeetupExpanded = (meetupId: string) => {
    setExpandedMeetupIds((prev) => ({
      ...prev,
      [meetupId]: !prev[meetupId],
    }));
  };

  useEffect(() => {
    if (!userId) {
      setEvents([]);
      return;
    }
    setEvents(loadLocalCalendarEvents(userId));
    const unsub = subscribeUserCalendarEvents(userId, setEvents);
    return () => unsub();
  }, [userId]);

  const mappedMeetups = useMemo(
    () =>
      joinedMeetups.map((m) => ({
        meetup: m,
        resolvedDate: resolveMeetupCalendarDate(m.datetime),
      })),
    [joinedMeetups]
  );

  const eventsByDate = useMemo(() => {
    const map = new Map<
      string,
      { personal: PersonalCalendarEvent[]; meetups: Meetup[] }
    >();
    const ensure = (d: string) => {
      let bucket = map.get(d);
      if (!bucket) {
        bucket = { personal: [], meetups: [] };
        map.set(d, bucket);
      }
      return bucket;
    };
    for (const ev of events) {
      ensure(ev.date).personal.push(ev);
    }
    for (const { meetup, resolvedDate } of mappedMeetups) {
      if (resolvedDate) {
        ensure(resolvedDate).meetups.push(meetup);
      }
    }
    return map;
  }, [events, mappedMeetups]);

  const monthNonTeachingMap = useMemo(
    () => getNonTeachingDaysInMonth(currentMonth.year, currentMonth.month, userDegree),
    [currentMonth.year, currentMonth.month, userDegree]
  );

  const monthOfficialExamsMap = useMemo(
    () =>
      getEnrolledExamsForMonth(
        currentMonth.year,
        currentMonth.month,
        effectiveEnrolledIds,
        effectiveCustomDates
      ),
    [currentMonth.year, currentMonth.month, effectiveEnrolledIds, effectiveCustomDates]
  );

  const manualNoClassMap = useMemo(() => {
    const map = new Map<string, NoClassNotice>();
    for (const notice of noClassNotices) {
      if (notice.isActive && notice.date) {
        map.set(notice.date, notice);
      }
    }
    return map;
  }, [noClassNotices]);

  const monthCells = useMemo(() => {
    const firstDay = new Date(currentMonth.year, currentMonth.month, 1);
    const daysInMonth = new Date(currentMonth.year, currentMonth.month + 1, 0).getDate();
    // Monday = 0 ... Sunday = 6
    const leadingBlanks = (firstDay.getDay() + 6) % 7;
    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < leadingBlanks; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${currentMonth.year}-${String(currentMonth.month + 1).padStart(2, '0')}-${String(
        d
      ).padStart(2, '0')}`;
      cells.push({ day: d, iso });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, iso: null });
    }
    return cells;
  }, [currentMonth]);

  const selectedBucket = eventsByDate.get(selectedDate) || { personal: [], meetups: [] };
  const selectedOfficialExams = useMemo(
    () => getEnrolledExamsForDate(selectedDate, effectiveEnrolledIds, effectiveCustomDates),
    [selectedDate, effectiveEnrolledIds, effectiveCustomDates]
  );
  const selectedAutoNonTeaching = useMemo(
    () => getNonTeachingDayForDate(selectedDate, userDegree),
    [selectedDate, userDegree]
  );
  const selectedManualNoClass = manualNoClassMap.get(selectedDate) || null;
  const hasSelectedNonTeaching = Boolean(selectedAutoNonTeaching || selectedManualNoClass);

  const upcomingPersonal = useMemo(
    () => events.filter((e) => !e.completed && e.date >= todayISO).slice(0, 6),
    [events, todayISO]
  );

  const upcomingOfficialExams = useMemo(
    () => getUpcomingEnrolledExams(todayISO, effectiveEnrolledIds, effectiveCustomDates, 6),
    [todayISO, effectiveEnrolledIds, effectiveCustomDates]
  );

  const handleSelectDay = (iso: string) => {
    setSelectedDate(iso);
    if (!editingId) {
      setDate(iso);
    }
  };

  const resetForm = (targetDate = selectedDate) => {
    setEditingId(null);
    setTitle('');
    setType('Examen');
    setDate(targetDate);
    setTime('');
    setNotes('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) {
      onNotify('Escribe el título del examen, entrega o recordatorio', 'error');
      return;
    }
    setSaving(true);
    try {
      const saved = await saveUserCalendarEvent(userId, {
        id: editingId || undefined,
        title,
        type,
        date,
        time,
        notes,
        completed: editingId
          ? events.find((ev) => ev.id === editingId)?.completed ?? false
          : false,
      });
      setEvents((prev) =>
        [...prev.filter((ev) => ev.id !== saved.id), saved].sort(
          (a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '')
        )
      );
      setSelectedDate(saved.date);
      const [yStr, mStr] = saved.date.split('-');
      setCurrentMonth({ year: Number(yStr), month: Number(mStr) - 1 });
      onNotify(editingId ? 'Evento actualizado en tu calendario' : 'Evento añadido a tu calendario');
      resetForm(saved.date);
    } catch {
      onNotify('No se pudo guardar el evento', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCompleted = async (ev: PersonalCalendarEvent) => {
    const nextCompleted = !ev.completed;
    setEvents((prev) =>
      prev.map((item) => (item.id === ev.id ? { ...item, completed: nextCompleted } : item))
    );
    await saveUserCalendarEvent(userId, {
      id: ev.id,
      title: ev.title,
      type: ev.type,
      date: ev.date,
      time: ev.time,
      notes: ev.notes,
      completed: nextCompleted,
    });
  };

  const handleDelete = async (ev: PersonalCalendarEvent) => {
    setEvents((prev) => prev.filter((item) => item.id !== ev.id));
    if (editingId === ev.id) resetForm();
    await deleteUserCalendarEvent(userId, ev.id);
    onNotify('Evento eliminado del calendario', 'info');
  };

  const typeBadgeClasses = (eventType: CalendarEventType) => {
    if (eventType === 'Examen') {
      return 'bg-rose-500/12 text-rose-600 dark:text-rose-300 border-rose-500/30';
    }
    if (eventType === 'Entrega de práctica') {
      return 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30';
    }
    return 'bg-blue-500/12 text-[#2563EB] dark:text-blue-300 border-blue-500/30';
  };

  return (
    <div className="space-y-6">
      {/* Header + Legend */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-extrabold text-lg sm:text-xl text-slate-900 inline-flex items-center gap-2">
                <CalendarIcon className="w-5 h-5 text-[#2563EB]" />
                <span>Mi Calendario Académico y Planes</span>
              </h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                <Lock className="w-3 h-3" />
                <span>Solo visible para ti</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                <CalendarOff className="w-3 h-3" />
                <span>
                  {calendarGroup
                    ? calendarGroup.label
                    : 'Festivos comunes UCA (elige grado en Hábitos)'}
                </span>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Organiza tus exámenes, entregas de prácticas, días no lectivos 2026/27 según tu grado y planes de UniLife.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
              Día no lectivo
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" />
              Examen oficial 26/27
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
              Examen personal
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              Práctica
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" />
              Recordatorio
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              Plan UniLife
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 pt-1 sm:pt-2">
          {/* Interactive Month Grid */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-base sm:text-lg text-slate-900">
                {MONTHS_ES[currentMonth.month]} {currentMonth.year}
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setCurrentMonth((prev) =>
                      prev.month === 0
                        ? { year: prev.year - 1, month: 11 }
                        : { year: prev.year, month: prev.month - 1 }
                    )
                  }
                  aria-label="Mes anterior"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    setCurrentMonth({ year: now.getFullYear(), month: now.getMonth() });
                    handleSelectDay(todayISO);
                  }}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Hoy
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCurrentMonth((prev) =>
                      prev.month === 11
                        ? { year: prev.year + 1, month: 0 }
                        : { year: prev.year, month: prev.month + 1 }
                    )
                  }
                  aria-label="Mes siguiente"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center text-[11px] font-bold text-slate-500 pb-1">
              {WEEKDAYS_MON.map((dayName) => (
                <div key={dayName} className="py-1">
                  {dayName}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {monthCells.map((cell, idx) => {
                if (!cell.day || !cell.iso) {
                  return <div key={`blank-${idx}`} className="h-14 sm:h-20 rounded-xl bg-slate-50/40" />;
                }
                const dayData = eventsByDate.get(cell.iso);
                const dayOfficialExams = monthOfficialExamsMap.get(cell.iso) || [];
                const hasOfficialExam = dayOfficialExams.length > 0;
                const hasExam = dayData?.personal.some((e) => e.type === 'Examen');
                const hasPractice = dayData?.personal.some(
                  (e) => e.type === 'Entrega de práctica'
                );
                const hasReminder = dayData?.personal.some((e) => e.type === 'Recordatorio');
                const hasMeetup = (dayData?.meetups.length || 0) > 0;
                const autoNonTeaching = monthNonTeachingMap.get(cell.iso);
                const manualNoClass = manualNoClassMap.get(cell.iso);
                const isNonTeaching = Boolean(autoNonTeaching || manualNoClass);
                const nonTeachingReason =
                  manualNoClass?.reason || autoNonTeaching?.reason || '';
                const totalCount =
                  (dayData?.personal.length || 0) +
                  (dayData?.meetups.length || 0) +
                  dayOfficialExams.length;
                const isSelected = selectedDate === cell.iso;
                const isToday = cell.iso === todayISO;
                const cellTooltipParts: string[] = [];
                if (isNonTeaching) cellTooltipParts.push(`Día no lectivo: ${nonTeachingReason}`);
                if (hasOfficialExam) {
                  cellTooltipParts.push(
                    ...dayOfficialExams.map(
                      (ex) =>
                        `Examen: ${ex.subjectName}${ex.time ? ` (${ex.time})` : ''}${
                          ex.aula ? ` · ${ex.aula}` : ''
                        }`
                    )
                  );
                }

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    title={cellTooltipParts.length > 0 ? cellTooltipParts.join('\n') : undefined}
                    onClick={() => handleSelectDay(cell.iso!)}
                    className={`h-14 sm:h-20 rounded-xl border p-1 sm:p-1.5 flex flex-col items-center justify-between transition-all cursor-pointer overflow-hidden ${
                      isNonTeaching
                        ? isSelected
                          ? 'border-rose-500 bg-rose-500/18 dark:bg-rose-950/60 ring-2 ring-rose-500/35'
                          : 'border-rose-300 dark:border-rose-500/45 bg-rose-50/90 dark:bg-rose-950/40 hover:bg-rose-100/80 dark:hover:bg-rose-950/55'
                        : hasOfficialExam
                        ? isSelected
                          ? 'border-indigo-600 bg-indigo-500/18 dark:bg-indigo-950/65 ring-2 ring-indigo-500/40'
                          : 'border-indigo-300 dark:border-indigo-500/45 bg-indigo-50/90 dark:bg-indigo-950/40 hover:bg-indigo-100/80 dark:hover:bg-indigo-950/55'
                        : isSelected
                        ? 'border-[#2563EB] bg-blue-500/12 ring-2 ring-[#2563EB]/30'
                        : isToday
                        ? 'border-blue-300 bg-blue-50/70'
                        : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100'
                    }`}
                  >
                    <span
                      className={`text-xs font-bold tabular-nums leading-none ${
                        isNonTeaching
                          ? 'text-rose-700 dark:text-rose-300'
                          : hasOfficialExam
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : isSelected || isToday
                          ? 'text-[#2563EB]'
                          : 'text-slate-800'
                      }`}
                    >
                      {cell.day}
                    </span>

                    {isNonTeaching && (
                      <span className="w-full px-0.5 sm:px-1 py-0.5 rounded bg-rose-600 text-white text-[7px] sm:text-[9px] font-bold leading-tight text-center truncate">
                        Día no lectivo
                      </span>
                    )}

                    {hasOfficialExam && !isNonTeaching && (
                      <>
                        {/* Desktop (>=1024px): clean badge with icon & subject/count */}
                        <span className="hidden lg:inline-flex items-center justify-center gap-1 w-full px-1 py-0.5 rounded bg-indigo-600 text-white text-[9px] font-bold leading-tight truncate">
                          <GraduationCap className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">
                            {dayOfficialExams.length === 1
                              ? dayOfficialExams[0].subjectName
                              : `${dayOfficialExams.length} exámenes`}
                          </span>
                        </span>
                        {/* Mobile & Tablet (<1024px): crisp clean indicator without overflowing */}
                        <span className="lg:hidden inline-flex items-center justify-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[8px] font-bold leading-none tabular-nums">
                          <GraduationCap className="w-2.5 h-2.5 shrink-0" />
                          <span>{dayOfficialExams.length > 1 ? dayOfficialExams.length : 'Ex'}</span>
                        </span>
                      </>
                    )}

                    <div className="flex flex-wrap items-center justify-center gap-1 min-h-[8px]">
                      {hasOfficialExam && isNonTeaching && (
                        <span className="w-2 h-2 rounded-full bg-indigo-600" />
                      )}
                      {hasExam && <span className="w-2 h-2 rounded-full bg-rose-500" />}
                      {hasPractice && <span className="w-2 h-2 rounded-full bg-amber-500" />}
                      {hasReminder && <span className="w-2 h-2 rounded-full bg-[#2563EB]" />}
                      {hasMeetup && <span className="w-2 h-2 rounded-full bg-emerald-500" />}
                      {!isNonTeaching && !hasOfficialExam && totalCount > 0 && (
                        <span className="text-[10px] font-semibold text-slate-400 tabular-nums leading-none">
                          {totalCount}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Panel: Selected Day Agenda + Add/Edit Event Form */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-bold text-sm sm:text-base text-slate-900">
                  Agenda · {formatReadableDateES(selectedDate)}
                </h3>
                <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                  {selectedBucket.personal.length +
                    selectedBucket.meetups.length +
                    selectedOfficialExams.length +
                    (hasSelectedNonTeaching ? 1 : 0)}{' '}
                  eventos
                </span>
              </div>

              {hasSelectedNonTeaching && (
                <div className="rounded-xl border border-rose-300 dark:border-rose-500/45 bg-rose-50 dark:bg-rose-950/50 p-3 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold inline-flex items-center gap-1">
                      <CalendarOff className="w-3 h-3" />
                      Día no lectivo
                    </span>
                    <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                      {selectedManualNoClass
                        ? 'Aviso del Campus'
                        : selectedAutoNonTeaching?.scopeLabel}
                    </span>
                  </div>
                  {selectedManualNoClass && (
                    <p className="text-xs sm:text-sm font-bold text-rose-900 dark:text-rose-100 leading-snug">
                      {selectedManualNoClass.reason}
                    </p>
                  )}
                  {selectedAutoNonTeaching &&
                    (!selectedManualNoClass ||
                      selectedManualNoClass.reason.trim() !==
                        selectedAutoNonTeaching.reason.trim()) && (
                      <p className="text-xs sm:text-sm font-bold text-rose-900 dark:text-rose-100 leading-snug">
                        {selectedAutoNonTeaching.allReasons.join(' · ')}
                      </p>
                    )}
                </div>
              )}

              {selectedOfficialExams.length > 0 && (
                <div className="space-y-2">
                  {selectedOfficialExams.map((exam) => (
                    <div
                      key={`${exam.subjectId}-${exam.convocatoria}-${exam.startDate}`}
                      className="rounded-xl border border-indigo-300 dark:border-indigo-500/45 bg-indigo-50/90 dark:bg-indigo-950/50 p-3 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-bold inline-flex items-center gap-1">
                          <GraduationCap className="w-3 h-3" />
                          <span>Examen oficial · {exam.convocatoriaLabel}</span>
                        </span>
                        <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                          {exam.courseLabel}
                        </span>
                      </div>

                      <p className="text-xs sm:text-sm font-bold text-indigo-950 dark:text-indigo-100 leading-snug">
                        {exam.subjectName}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-indigo-800 dark:text-indigo-200">
                        <span className="font-mono">{exam.dateDisplay}</span>
                        {exam.time && (
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Clock className="w-3 h-3" />
                            <span>{exam.time} h</span>
                          </span>
                        )}
                        {exam.aula && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            <span>{exam.aula}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {selectedBucket.personal.length === 0 &&
              selectedBucket.meetups.length === 0 &&
              selectedOfficialExams.length === 0 &&
              !hasSelectedNonTeaching ? (
                <p className="text-xs text-slate-500 py-2">
                  No tienes exámenes, entregas ni quedadas apuntadas para este día.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedBucket.personal.map((ev) => (
                    <div
                      key={ev.id}
                      className={`rounded-xl border border-slate-200 bg-white p-3 space-y-1.5 ${
                        ev.completed ? 'opacity-65' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${typeBadgeClasses(
                                ev.type
                              )}`}
                            >
                              {ev.type}
                            </span>
                            {ev.time && (
                              <span className="text-[11px] text-slate-500 font-mono inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {ev.time}
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-xs sm:text-sm font-bold text-slate-900 ${
                              ev.completed ? 'line-through' : ''
                            }`}
                          >
                            {ev.title}
                          </p>
                          {ev.notes && (
                            <p className="text-[11px] text-slate-500 leading-snug">{ev.notes}</p>
                          )}
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleToggleCompleted(ev)}
                            title={ev.completed ? 'Marcar pendiente' : 'Marcar completado'}
                            className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg cursor-pointer ${
                              ev.completed
                                ? 'text-emerald-600 bg-emerald-500/12'
                                : 'text-slate-400 hover:text-emerald-600'
                            }`}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(ev.id);
                              setTitle(ev.title);
                              setType(ev.type);
                              setDate(ev.date);
                              setTime(ev.time || '');
                              setNotes(ev.notes || '');
                            }}
                            title="Editar"
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#2563EB] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(ev)}
                            title="Eliminar"
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}

                  {selectedBucket.meetups.map((m) => {
                    const spots = getMeetupSpotsMeta(m, meetupAttendeesMap, userId);
                    return (
                      <div
                        key={m.id}
                        className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            <PartyPopper className="w-3 h-3" />
                            Plan UniLife · {m.category} ·{' '}
                            <span className="tabular-nums">
                              {spots.takenSpots}/{spots.maxSpots} plazas
                            </span>
                            {spots.isFull ? ' (Completo)' : ` · ${spots.remainingSpots} libres`}
                          </span>
                          <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                            {m.title}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {m.datetime} · {m.location}
                          </p>
                        </div>
                        {onOpenTarget && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenTarget({ tab: 'quedadas', kind: 'meetup', id: m.id })
                            }
                            className="p-2 rounded-lg bg-white border border-slate-200 text-[#2563EB] hover:bg-slate-50 shrink-0 cursor-pointer"
                            title="Abrir plan en Quedadas"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Add / Edit Event Form */}
            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="font-display font-bold text-sm text-slate-900 inline-flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#2563EB]" />
                  <span>{editingId ? 'Editar evento' : 'Añadir examen o entrega'}</span>
                </h4>
                {editingId && (
                  <button
                    type="button"
                    onClick={() => resetForm()}
                    className="text-xs font-semibold text-slate-500 hover:underline cursor-pointer"
                  >
                    Cancelar edición
                  </button>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Título
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Parcial Cálculo II / Entrega Práctica 3"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tipo
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as CalendarEventType)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold"
                  >
                    <option value="Examen">Examen</option>
                    <option value="Entrega de práctica">Entrega de práctica</option>
                    <option value="Recordatorio">Recordatorio</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Hora (opcional)
                  </label>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Notas / Aula (opcional)
                </label>
                <input
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej. Aula B3 ETSIA · Llevar calculadora"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                {saving
                  ? 'Guardando...'
                  : editingId
                  ? 'Guardar cambios'
                  : 'Guardar en mi calendario'}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Upcoming Deadlines + Official Exams + Joined UniLife Meetups Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display font-bold text-base text-slate-900 inline-flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[#2563EB]" />
              <span>Próximos exámenes y entregas</span>
            </h3>
            {onOpenSubjectsTab && (
              <button
                type="button"
                onClick={onOpenSubjectsTab}
                className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-300 hover:underline cursor-pointer"
              >
                {effectiveEnrolledIds.length > 0
                  ? `${effectiveEnrolledIds.length} asignaturas sincronizadas`
                  : '+ Elegir asignaturas'}
              </button>
            )}
          </div>

          {upcomingOfficialExams.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300 inline-flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Tus exámenes oficiales 2026/2027</span>
              </p>
              {upcomingOfficialExams.map((exam) => (
                <button
                  key={`${exam.subjectId}-${exam.convocatoria}-${exam.startDate}`}
                  type="button"
                  onClick={() => {
                    handleSelectDay(exam.startDate);
                    const [yStr, mStr] = exam.startDate.split('-');
                    setCurrentMonth({ year: Number(yStr), month: Number(mStr) - 1 });
                  }}
                  className="w-full text-left rounded-xl border border-indigo-200 dark:border-indigo-500/35 bg-indigo-50/70 dark:bg-indigo-950/35 hover:bg-indigo-100/70 dark:hover:bg-indigo-950/55 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3 cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold shrink-0">
                        {exam.convocatoriaLabel}
                      </span>
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {exam.subjectName}
                      </span>
                    </div>
                    {exam.aula && (
                      <p className="text-[11px] text-indigo-700 dark:text-indigo-300 truncate mt-0.5">
                        {exam.aula}
                      </p>
                    )}
                  </div>
                  <span className="text-[11px] font-mono font-semibold text-indigo-800 dark:text-indigo-200 shrink-0">
                    {exam.dateDisplay}
                    {exam.time ? ` · ${exam.time}` : ''}
                  </span>
                </button>
              ))}
            </div>
          )}

          {upcomingPersonal.length === 0 && upcomingOfficialExams.length === 0 ? (
            <p className="text-xs text-slate-500">
              Aún no tienes fechas próximas pendientes. Marca tus asignaturas matriculadas en Mis notas o añade parciales arriba.
            </p>
          ) : upcomingPersonal.length > 0 ? (
            <div className="space-y-2">
              {upcomingOfficialExams.length > 0 && (
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 pt-1">
                  Recordatorios y entregas personales
                </p>
              )}
              {upcomingPersonal.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    handleSelectDay(ev.date);
                    const [yStr, mStr] = ev.date.split('-');
                    setCurrentMonth({ year: Number(yStr), month: Number(mStr) - 1 });
                  }}
                  className="w-full text-left rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3 cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${typeBadgeClasses(
                          ev.type
                        )}`}
                      >
                        {ev.type}
                      </span>
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {ev.title}
                      </span>
                    </div>
                    {ev.notes && (
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">{ev.notes}</p>
                    )}
                  </div>
                  <span className="text-[11px] font-mono font-semibold text-slate-600 shrink-0">
                    {formatReadableDateES(ev.date)}
                    {ev.time ? ` · ${ev.time}` : ''}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
          <h3 className="font-display font-bold text-base text-slate-900 inline-flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-600" />
            <span>Planes UniLife a los que te has unido ({joinedMeetups.length})</span>
          </h3>
          {joinedMeetups.length === 0 ? (
            <p className="text-xs text-slate-500">
              Cuando te apuntes a una quedada o grupo de estudio aparecerán aquí automáticamente.
            </p>
          ) : (
            <div className="space-y-2">
              {joinedMeetups.map((m) => {
                const isExpanded = Boolean(expandedMeetupIds[m.id]);
                const spots = getMeetupSpotsMeta(m, meetupAttendeesMap, userId);
                return (
                  <div
                    key={m.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                  >
                    {/* Desktop (>= 1024px): unchanged layout with full info visible */}
                    <div className="hidden lg:flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{m.title}</p>
                        <p className="text-[11px] text-slate-500 truncate inline-flex items-center gap-1.5">
                          <span>{m.category}</span>
                          <span>·</span>
                          <span>{m.datetime}</span>
                          <span>·</span>
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span className="truncate">{m.location}</span>
                          <span>·</span>
                          <span className="tabular-nums font-semibold">
                            {spots.takenSpots}/{spots.maxSpots} plazas
                          </span>
                        </p>
                      </div>
                      {onOpenTarget && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenTarget({ tab: 'quedadas', kind: 'meetup', id: m.id })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-[#2563EB] shrink-0 cursor-pointer"
                        >
                          Ver
                        </button>
                      )}
                    </div>

                    {/* Mobile & Tablet (< 1024px): compact title-only row with independent Ver/Ocultar toggle */}
                    <div className="lg:hidden">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs sm:text-sm font-bold text-slate-900 truncate min-w-0">
                          {m.title}
                        </p>
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleMeetupExpanded(m.id)}
                          className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-[#2563EB] dark:text-blue-400 shrink-0 cursor-pointer whitespace-nowrap transition-colors"
                        >
                          {isExpanded ? 'Ocultar' : 'Ver'}
                        </button>
                      </div>

                      <div
                        aria-hidden={!isExpanded}
                        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                          isExpanded
                            ? 'grid-rows-[1fr] opacity-100 visible'
                            : 'grid-rows-[0fr] opacity-0 invisible'
                        }`}
                      >
                        <div className="overflow-hidden min-h-0">
                          <div className="pt-2.5 mt-2.5 border-t border-slate-200 space-y-2 text-xs text-slate-600">
                            <p className="text-[11px] font-semibold text-slate-500">
                              {m.category} · Organiza {m.creatorName}
                            </p>
                            <div className="flex items-start gap-2">
                              <Clock className="w-3.5 h-3.5 text-[#2563EB] dark:text-blue-400 shrink-0 mt-0.5" />
                              <span>{m.datetime}</span>
                            </div>
                            <div className="flex items-start gap-2">
                              <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                              <span>{m.location}</span>
                            </div>
                            <div className="flex items-start gap-2">
                              <Users className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                              <span className="tabular-nums">
                                {spots.takenSpots} / {spots.maxSpots} participantes (
                                {spots.isFull
                                  ? 'Completo'
                                  : `${spots.remainingSpots} ${
                                      spots.remainingSpots === 1 ? 'plaza libre' : 'plazas libres'
                                    }`}
                                )
                                {spots.attendeeNames.length > 0
                                  ? ` · ${spots.attendeeNames.join(', ')}`
                                  : ''}
                              </span>
                            </div>
                            {m.description && (
                              <p className="text-xs text-slate-600 leading-relaxed pt-0.5">
                                {m.description}
                              </p>
                            )}
                            {onOpenTarget && (
                              <div className="pt-1">
                                <button
                                  type="button"
                                  tabIndex={isExpanded ? 0 : -1}
                                  onClick={() =>
                                    onOpenTarget({ tab: 'quedadas', kind: 'meetup', id: m.id })
                                  }
                                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-[#2563EB] dark:text-blue-400 cursor-pointer whitespace-nowrap transition-colors"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  <span>Abrir en Quedadas</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
