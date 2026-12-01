import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Award,
  CheckCircle2,
  ChevronDown,
  Flag,
  GraduationCap,
  Lock,
  MessageCircle,
  Plus,
  Search,
  SearchX,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { ACADEMIC_CENTERS } from '../data/campusData';
import { normalizeCatalogText } from '../lib/officialSubjectsCatalog';
import { createTutorOffer, deleteContentItem, getTutorContact } from '../services/firestoreService';
import type {
  CenterId,
  ReportTargetCollection,
  Subject,
  TutorContact,
  TutorModality,
  TutorOffer,
  UserPrivateInfo,
  UserProfile,
} from '../types/unilife';
import { FacultyBadge } from './FacultyBadge';
import { Modal } from './Modal';
import { PhotoPicker } from './PhotoPicker';

interface ClasesSectionProps {
  tutors: TutorOffer[];
  subjects: Subject[];
  user: User | null;
  userProfile: UserProfile | null;
  userPrivate: UserPrivateInfo | null;
  isModerator: boolean;
  onRequireAuth: () => void;
  onReport: (col: ReportTargetCollection, id: string, title: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const MODALITIES: TutorModality[] = [
  'Presencial en Algeciras',
  'Online',
  'Presencial y Online',
];

export function ClasesSection({
  tutors,
  subjects,
  user,
  userProfile,
  userPrivate,
  isModerator,
  onRequireAuth,
  onReport,
  onNotify,
}: ClasesSectionProps) {
  const [centerFilter, setCenterFilter] = useState<'all' | CenterId>('all');
  const [modalityFilter, setModalityFilter] = useState<'Todas' | TutorModality>('Todas');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'grade-desc' | 'price-asc'>('grade-desc');

  const [revealedContacts, setRevealedContacts] = useState<Record<string, TutorContact | null>>({});
  const [loadingContactId, setLoadingContactId] = useState<string | null>(null);
  const [proofPreview, setProofPreview] = useState<TutorOffer | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const activeFiltersCount =
    (centerFilter !== 'all' ? 1 : 0) +
    (modalityFilter !== 'Todas' ? 1 : 0) +
    (sortBy !== 'grade-desc' ? 1 : 0);

  // Publish tutor offer state
  const [tutorName, setTutorName] = useState('');
  const [photo, setPhoto] = useState('');
  const [centerId, setCenterId] = useState<CenterId>('etsia');
  const [subjectId, setSubjectId] = useState('');
  const [gradeInput, setGradeInput] = useState('8.5');
  const [gradeProofPhoto, setGradeProofPhoto] = useState('');
  const [pricePerHour, setPricePerHour] = useState(12);
  const [modality, setModality] = useState<TutorModality>('Presencial y Online');
  const [description, setDescription] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [instagram, setInstagram] = useState('');
  const [subjectModalSearch, setSubjectModalSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const centerSubjects = useMemo(() => {
    const q = normalizeCatalogText(subjectModalSearch);
    return subjects
      .filter(
        (s) =>
          s.status === 'active' &&
          s.centerId === centerId &&
          (!q || normalizeCatalogText(s.name).includes(q))
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [subjects, centerId, subjectModalSearch]);

  const openPublishModal = () => {
    if (!user) {
      onNotify('Inicia sesión para anunciar tus clases particulares', 'info');
      onRequireAuth();
      return;
    }
    if (userProfile?.isBanned) {
      onNotify('Tu cuenta está suspendida y no puede publicar', 'error');
      return;
    }
    const defaultCenter: CenterId = 'etsia';
    const firstSubj = subjects.find((s) => s.status === 'active' && s.centerId === defaultCenter);
    setTutorName(userProfile?.name || user.displayName || '');
    setPhoto(userProfile?.photo || '');
    setCenterId(defaultCenter);
    setSubjectId(firstSubj?.id || '');
    setGradeInput('8.0');
    setGradeProofPhoto('');
    setPricePerHour(12);
    setModality('Presencial y Online');
    setDescription('');
    setWhatsapp(userPrivate?.whatsapp || '');
    setInstagram(userPrivate?.instagram || '');
    setSubjectModalSearch('');
    setModalOpen(true);
  };

  const parsedGrade = Number(gradeInput.replace(',', '.'));
  const isGradeValid = !Number.isNaN(parsedGrade) && parsedGrade > 6.5 && parsedGrade <= 10;

  const filtered = useMemo(() => {
    const list = tutors.filter((t) => {
      if (t.status !== 'active') return false;
      if (centerFilter !== 'all' && t.centerId !== centerFilter) return false;
      if (modalityFilter !== 'Todas' && t.modality !== modalityFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchSubj = t.subjectName.toLowerCase().includes(q);
        const matchTutor = t.tutorName.toLowerCase().includes(q);
        if (!matchSubj && !matchTutor) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price-asc') return Number(a.pricePerHour) - Number(b.pricePerHour);
      return Number(b.grade) - Number(a.grade);
    });
  }, [tutors, centerFilter, modalityFilter, search, sortBy]);

  const handleRevealContact = async (item: TutorOffer) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (item.isSeedPreview) {
      setRevealedContacts((prev) => ({
        ...prev,
        [item.id]: {
          userId: item.userId,
          whatsapp: item.whatsapp || '',
          instagram: item.instagram || '',
        },
      }));
      return;
    }
    setLoadingContactId(item.id);
    try {
      const contact = await getTutorContact(item.id);
      setRevealedContacts((prev) => ({
        ...prev,
        [item.id]: contact || { userId: item.userId, whatsapp: '', instagram: '' },
      }));
    } catch {
      onNotify('No se pudieron cargar los datos de contacto', 'error');
    } finally {
      setLoadingContactId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!isGradeValid) {
      onNotify('La nota en la asignatura debe ser mayor que 6,5 sobre 10', 'error');
      return;
    }
    const chosenSubj = centerSubjects.find((s) => s.id === subjectId) || centerSubjects[0];
    if (!chosenSubj) {
      onNotify('Selecciona una asignatura válida', 'error');
      return;
    }
    if (description.trim().length < 10) {
      onNotify('Escribe al menos 10 caracteres explicando cómo das las clases', 'error');
      return;
    }
    if (!whatsapp.trim() && !instagram.trim()) {
      onNotify('Indica al menos WhatsApp o Instagram para que puedan contactarte', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await createTutorOffer({
        userId: user.uid,
        tutorName,
        authorFaculty: userProfile?.faculty,
        photo,
        centerId,
        subjectId: chosenSubj.id,
        subjectName: chosenSubj.name,
        degrees: chosenSubj.degrees,
        grade: parsedGrade,
        gradeProofPhoto,
        pricePerHour,
        modality,
        description,
        whatsapp,
        instagram,
      });
      setModalOpen(false);
      onNotify('Anuncio de clases particulares publicado');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al publicar el anuncio';
      onNotify(msg.includes('6,5') ? msg : 'No se pudo publicar el anuncio de clases', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-label="Clases particulares en el Campus de Algeciras">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-4 sm:mb-6">
        <div>
          <p className="text-xs font-semibold text-[#2563EB] mb-1">
            Profesorado entre estudiantes · Nota mínima exigida &gt; 6,5 / 10
          </p>
          <h1 className="font-display text-xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Clases Particulares
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Contacta directamente con estudiantes que ya han superado la asignatura con más de 6,5 puntos sobre 10. Solo se permiten anuncios de quienes imparten clase.
          </p>
        </div>

        <button
          type="button"
          onClick={openPublishModal}
          className="w-full sm:w-auto min-h-[44px] shrink-0 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Ofrecer clases</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 mb-5 sm:mb-6 space-y-3 md:space-y-0">
        {/* Mobile: Search + Collapsible Toggle */}
        <div className="md:hidden space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar asignatura o profesor..."
              className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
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
              <span>Centro, modalidad y orden</span>
              {activeFiltersCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-[#2563EB] text-white text-[10px] font-bold tabular-nums">
                  {activeFiltersCount}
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

        <div
          className={`${
            mobileFiltersOpen ? 'grid' : 'hidden md:grid'
          } grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3`}
        >
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">Centro / Facultad</label>
          <select
            value={centerFilter}
            onChange={(e) => setCenterFilter(e.target.value as 'all' | CenterId)}
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          >
            <option value="all">Todos los centros</option>
            {ACADEMIC_CENTERS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">Modalidad</label>
          <select
            value={modalityFilter}
            onChange={(e) => setModalityFilter(e.target.value as 'Todas' | TutorModality)}
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          >
            <option value="Todas">Cualquiera</option>
            {MODALITIES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">Ordenar por</label>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'grade-desc' | 'price-asc')}
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          >
            <option value="grade-desc">Mayor nota obtenida</option>
            <option value="price-asc">Menor precio/hora</option>
          </select>
        </div>

        <div className="hidden md:block">
          <label className="block text-xs font-semibold text-slate-500 mb-1">Buscar</label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Asignatura o profesor..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>
        </div>
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <SearchX className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="font-bold text-slate-900">No hay profesores disponibles con esos filtros</h3>
          <p className="text-sm text-slate-500 mt-1">
            ¿Sacaste más de un 6,5 en alguna asignatura? Sé el primero en ofrecer clases.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {filtered.map((item) => {
            const center = ACADEMIC_CENTERS.find((c) => c.id === item.centerId);
            const contact = revealedContacts[item.id];
            const canDelete = Boolean(
              user && !item.isSeedPreview && (item.userId === user.uid || isModerator)
            );

            return (
              <article
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col justify-between gap-4 hover:shadow-md transition-shadow"
              >
                <div className="space-y-3">
                  {/* Tutor Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {item.photo ? (
                        <img
                          src={item.photo}
                          alt={item.tutorName}
                          className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-50"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0">
                          <GraduationCap className="w-6 h-6" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <h2 className="font-display font-bold text-base text-slate-900 truncate">
                          {item.tutorName}
                        </h2>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <FacultyBadge faculty={item.authorFaculty} compact />
                          <span className="text-xs text-slate-500 truncate">{item.modality}</span>
                        </div>
                      </div>
                    </div>

                    <span className="font-display font-extrabold text-base text-slate-900 tabular-nums shrink-0">
                      {item.pricePerHour}€/h
                    </span>
                  </div>

                  {/* Subject + Verified Grade */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-slate-400">Asignatura impartida</p>
                      <p className="font-bold text-sm text-slate-900 truncate">{item.subjectName}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] font-semibold text-slate-400">Nota</p>
                      <p className="font-display font-extrabold text-sm text-emerald-600 tabular-nums inline-flex items-center gap-1">
                        <Award className="w-3.5 h-3.5" />
                        <span>{Number(item.grade).toFixed(1)}/10</span>
                      </p>
                    </div>
                  </div>

                  {item.gradeProofPhoto && (
                    <button
                      type="button"
                      onClick={() => setProofPreview(item)}
                      className="text-xs font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Ver captura de nota adjunta</span>
                    </button>
                  )}

                  <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
                    {item.description}
                  </p>
                </div>

                {/* Contact & Footer */}
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  {!user ? (
                    <button
                      type="button"
                      onClick={onRequireAuth}
                      className="w-full py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Inicia sesión para ver contacto</span>
                    </button>
                  ) : contact ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <a
                        href={
                          contact.whatsapp
                            ? `https://wa.me/${contact.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(
                                `¡Hola ${item.tutorName}! Te escribo desde UniLife Algeciras por tus clases particulares de ${item.subjectName}.`
                              )}`
                            : '#'
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`min-h-[40px] py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                          !contact.whatsapp ? 'opacity-40 pointer-events-none' : ''
                        }`}
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>{contact.whatsapp ? 'WhatsApp' : 'Sin WhatsApp'}</span>
                      </a>
                      <a
                        href={
                          contact.instagram
                            ? `https://instagram.com/${contact.instagram.replace('@', '')}`
                            : '#'
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`min-h-[40px] py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                          !contact.instagram ? 'opacity-40 pointer-events-none' : ''
                        }`}
                      >
                        <span>{contact.instagram ? `@${contact.instagram}` : 'Sin IG'}</span>
                      </a>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={loadingContactId === item.id}
                      onClick={() => handleRevealContact(item)}
                      className="w-full py-2.5 px-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>
                        {loadingContactId === item.id
                          ? 'Cargando contacto...'
                          : 'Contactar por clases'}
                      </span>
                    </button>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    {user && !item.isSeedPreview ? (
                      <button
                        type="button"
                        onClick={() =>
                          onReport('tutors', item.id, `${item.subjectName} · ${item.tutorName}`)
                        }
                        className="text-[11px] font-medium text-slate-400 hover:text-rose-600 inline-flex items-center gap-1"
                      >
                        <Flag className="w-3 h-3" />
                        Reportar
                      </button>
                    ) : (
                      <span />
                    )}

                    {canDelete && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deleteContentItem('tutors', item.id);
                            onNotify('Anuncio de clases eliminado', 'info');
                          } catch {
                            onNotify('Error al eliminar anuncio', 'error');
                          }
                        }}
                        className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        Eliminar
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Publish Tutor Offer Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Ofrecer clases particulares"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3">
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-slate-700 leading-relaxed">
            <strong>Requisito obligatorio:</strong> solo puedes publicar si eres quien <strong>imparte</strong> la asignatura y tu nota obtenida fue <strong>mayor que 6,5 puntos sobre 10</strong>.
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Tu nombre</label>
            <input
              required
              minLength={2}
              maxLength={80}
              value={tutorName}
              onChange={(e) => setTutorName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>

          <PhotoPicker
            value={photo}
            onChange={setPhoto}
            facingMode="user"
            shape="square"
            allowMii
            initialMiiConfig={userProfile?.miiConfig}
            label="Tu foto o Avatar Mii (opcional)"
            onNotify={onNotify}
          />

          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Centro UCA</label>
                <select
                  value={centerId}
                  onChange={(e) => {
                    const nextCenter = e.target.value as CenterId;
                    setCenterId(nextCenter);
                    setSubjectModalSearch('');
                    const first = subjects
                      .filter((s) => s.status === 'active' && s.centerId === nextCenter)
                      .sort((a, b) => a.name.localeCompare(b.name, 'es'))[0];
                    setSubjectId(first?.id || '');
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {ACADEMIC_CENTERS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Filtrar asignatura
                </label>
                <input
                  type="text"
                  value={subjectModalSearch}
                  onChange={(e) => {
                    const nextQ = e.target.value;
                    setSubjectModalSearch(nextQ);
                    const norm = normalizeCatalogText(nextQ);
                    const firstMatch = subjects
                      .filter(
                        (s) =>
                          s.status === 'active' &&
                          s.centerId === centerId &&
                          (!norm || normalizeCatalogText(s.name).includes(norm))
                      )
                      .sort((a, b) => a.name.localeCompare(b.name, 'es'))[0];
                    if (firstMatch) setSubjectId(firstMatch.id);
                  }}
                  placeholder="Escribe para filtrar..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Asignatura que impartes ({centerSubjects.length})
              </label>
              <select
                required
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                {centerSubjects.length === 0 ? (
                  <option value="">Sin coincidencias</option>
                ) : (
                  centerSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Nota obtenida (&gt; 6,5 / 10) *
              </label>
              <input
                type="number"
                required
                min={6.51}
                max={10}
                step={0.01}
                value={gradeInput}
                onChange={(e) => setGradeInput(e.target.value)}
                className={`w-full rounded-xl border px-3.5 py-2 text-sm tabular-nums ${
                  isGradeValid ? 'border-slate-200' : 'border-rose-400 bg-rose-50 text-rose-700'
                }`}
              />
              {!isGradeValid && (
                <p className="text-[11px] font-semibold text-rose-600 mt-1">
                  Debe ser mayor que 6,5 sobre 10.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Precio (€/hora)
              </label>
              <input
                type="number"
                required
                min={3}
                max={80}
                value={pricePerHour}
                onChange={(e) => setPricePerHour(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <PhotoPicker
            value={gradeProofPhoto}
            onChange={setGradeProofPhoto}
            facingMode="environment"
            shape="wide"
            label="Captura de tu nota en la asignatura (opcional · galería o cámara)"
            onNotify={onNotify}
          />

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Modalidad</label>
            <select
              value={modality}
              onChange={(e) => setModality(e.target.value as TutorModality)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            >
              {MODALITIES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              ¿Cómo son tus clases? (mínimo 10 caracteres)
            </label>
            <textarea
              required
              minLength={10}
              maxLength={800}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Temario que cubres, horarios disponibles, si incluyes apuntes o exámenes..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                WhatsApp (con prefijo)
              </label>
              <input
                maxLength={24}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="34600112233"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Instagram</label>
              <input
                maxLength={60}
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="usuario_uca"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !isGradeValid}
            className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
          >
            {submitting ? 'Publicando...' : 'Publicar clases particulares'}
          </button>
        </form>
      </Modal>

      {/* Grade Proof Viewer Modal */}
      <Modal
        isOpen={Boolean(proofPreview)}
        onClose={() => setProofPreview(null)}
        title={`Nota de ${proofPreview?.tutorName || ''} · ${proofPreview?.grade || ''}/10`}
        maxWidthClass="max-w-md"
      >
        {proofPreview?.gradeProofPhoto && (
          <div className="p-4 space-y-2">
            <img
              src={proofPreview.gradeProofPhoto}
              alt={`Comprobante de nota de ${proofPreview.tutorName}`}
              className="w-full rounded-xl border border-slate-200 object-contain max-h-[60dvh] bg-slate-50"
            />
            <p className="text-xs text-slate-500 text-center">
              Asignatura: <strong>{proofPreview.subjectName}</strong> · Nota declarada:{' '}
              <strong>{Number(proofPreview.grade).toFixed(1)}/10</strong>
            </p>
          </div>
        )}
      </Modal>
    </section>
  );
}
