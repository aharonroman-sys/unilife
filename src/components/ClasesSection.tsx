import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Award,
  CheckCircle2,
  Flag,
  GraduationCap,
  Lock,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  X,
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
import {
  Button,
  Card,
  Chip,
  EmptyState,
  InputField,
  SelectField,
  TextareaField,
} from './ui';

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

const CENTER_ACCENT: Record<CenterId, { bar: string; pill: string }> = {
  etsia: {
    bar: 'bg-[#2563EB]',
    pill: 'bg-blue-500/12 text-[#2563EB] dark:text-blue-300',
  },
  enfermeria: {
    bar: 'bg-[#047857]',
    pill: 'bg-emerald-500/12 text-[#047857] dark:text-emerald-300',
  },
  derecho: {
    bar: 'bg-[#B45309]',
    pill: 'bg-amber-500/12 text-[#B45309] dark:text-amber-300',
  },
};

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

  const hasActiveFilters =
    centerFilter !== 'all' || modalityFilter !== 'Todas' || search.trim().length > 0;

  const clearFilters = () => {
    setCenterFilter('all');
    setModalityFilter('Todas');
    setSearch('');
  };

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
    const q = normalizeCatalogText(search.trim());
    const list = tutors.filter((t) => {
      if (t.status !== 'active') return false;
      if (centerFilter !== 'all' && t.centerId !== centerFilter) return false;
      if (modalityFilter !== 'Todas' && t.modality !== modalityFilter) return false;
      if (q) {
        const hay = normalizeCatalogText(
          `${t.subjectName} ${t.tutorName} ${t.description} ${(t.degrees || []).join(' ')}`
        );
        if (!hay.includes(q)) return false;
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
      onNotify('Anuncio de clases particulares publicado (+20 pts UniLife)');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      onNotify(
        msg.includes('6,5') ? msg : 'No pudimos publicar el anuncio de clases. Inténtalo de nuevo.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-label="Clases particulares en el Campus de Algeciras" className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold text-[var(--accent)]">
            Profesorado entre estudiantes · Nota mínima &gt; 6,5 / 10
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Clases Particulares
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
            Contacta con estudiantes que ya superaron la asignatura con más de 6,5 sobre 10.
          </p>
        </div>

        <Button
          variant="primary"
          leftIcon={<Plus className="w-5 h-5" aria-hidden="true" />}
          onClick={openPublishModal}
          className="w-full sm:w-auto shrink-0"
        >
          Ofrecer clases
        </Button>
      </div>

      {/* Search First + Career Color Chips + Modality & Sort */}
      <Card padding="sm" className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-5 h-5 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar asignatura, grado o profesor..."
              aria-label="Buscar clases particulares"
              className="w-full min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] pl-11 pr-10 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 md:flex items-center gap-2">
            <select
              aria-label="Filtrar por modalidad"
              value={modalityFilter}
              onChange={(e) => setModalityFilter(e.target.value as 'Todas' | TutorModality)}
              className="min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs sm:text-sm font-semibold text-[var(--text-primary)]"
            >
              <option value="Todas">Cualquier modalidad</option>
              {MODALITIES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <select
              aria-label="Ordenar profesores"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'grade-desc' | 'price-asc')}
              className="min-h-[44px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs sm:text-sm font-semibold text-[var(--text-primary)]"
            >
              <option value="grade-desc">Mayor nota</option>
              <option value="price-asc">Menor precio/h</option>
            </select>
          </div>
        </div>

        <div
          role="group"
          aria-label="Filtrar por centro o carrera"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
        >
          <Chip size="sm" active={centerFilter === 'all'} onClick={() => setCenterFilter('all')}>
            Todos los centros
          </Chip>
          {ACADEMIC_CENTERS.map((c) => (
            <Chip
              key={c.id}
              size="sm"
              active={centerFilter === c.id}
              onClick={() => setCenterFilter(c.id)}
            >
              {c.shortName}
            </Chip>
          ))}
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="w-6 h-6" />}
          title={
            hasActiveFilters
              ? 'No encontramos profesores con esos filtros'
              : 'Todavía no hay anuncios de clases particulares'
          }
          description={
            hasActiveFilters
              ? 'Limpia los filtros para ver todos los estudiantes que imparten clase en el campus.'
              : '¿Sacaste más de un 6,5 en alguna asignatura? Sé el primero en ofrecer clases y ayuda a otros alumnos.'
          }
          actionLabel={hasActiveFilters ? 'Limpiar filtros' : 'Ofrecer las primeras clases'}
          onAction={hasActiveFilters ? clearFilters : openPublishModal}
          secondaryLabel={hasActiveFilters ? 'Ofrecer clases' : undefined}
          onSecondaryAction={hasActiveFilters ? openPublishModal : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {filtered.map((item) => {
            const center = ACADEMIC_CENTERS.find((c) => c.id === item.centerId);
            const accent = CENTER_ACCENT[item.centerId] || CENTER_ACCENT.etsia;
            const contact = revealedContacts[item.id];
            const canDelete = Boolean(
              user && !item.isSeedPreview && (item.userId === user.uid || isModerator)
            );

            return (
              <Card
                as="article"
                key={item.id}
                padding="none"
                className="overflow-hidden flex flex-col justify-between"
              >
                {/* Color-coded career stripe */}
                <div className={`h-1.5 w-full ${accent.bar}`} aria-hidden="true" />

                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {item.photo ? (
                          <img
                            src={item.photo}
                            alt={item.tutorName}
                            loading="lazy"
                            className="w-12 h-12 rounded-[999px] object-cover border border-[var(--border-subtle)] shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-[999px] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center font-display font-extrabold text-lg shrink-0">
                            {item.tutorName.trim().charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h2 className="font-display font-extrabold text-base sm:text-lg text-[var(--text-primary)] truncate">
                            {item.tutorName}
                          </h2>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            {center && (
                              <span
                                className={`px-2 py-0.5 rounded-[999px] text-[11px] font-bold ${accent.pill}`}
                              >
                                {center.shortName}
                              </span>
                            )}
                            <FacultyBadge faculty={item.authorFaculty} compact />
                          </div>
                        </div>
                      </div>

                      <span className="ds-stat text-lg text-[var(--text-primary)] tabular-nums shrink-0">
                        {item.pricePerHour}€/h
                      </span>
                    </div>

                    <div className="p-3 rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                          Asignatura · {item.modality}
                        </p>
                        <p className="font-bold text-sm text-[var(--text-primary)] truncate">
                          {item.subjectName}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-[999px] bg-[var(--color-success-soft)] text-[var(--color-success)] font-display font-extrabold text-sm tabular-nums inline-flex items-center gap-1 shrink-0">
                        <Award className="w-3.5 h-3.5" aria-hidden="true" />
                        {Number(item.grade).toFixed(1)}
                      </span>
                    </div>

                    {item.gradeProofPhoto && (
                      <button
                        type="button"
                        onClick={() => setProofPreview(item)}
                        className="text-xs font-bold text-[var(--color-success)] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>Ver captura de nota adjunta</span>
                      </button>
                    )}

                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed line-clamp-3">
                      {item.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                    {!user ? (
                      <Button
                        variant="secondary"
                        fullWidth
                        leftIcon={<Lock className="w-4 h-4" aria-hidden="true" />}
                        onClick={onRequireAuth}
                      >
                        Entrar para ver contacto
                      </Button>
                    ) : contact ? (
                      <div className="grid grid-cols-2 gap-2">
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
                          className={`min-h-[44px] px-3 rounded-[12px] bg-[#047857] text-white text-xs font-bold flex items-center justify-center gap-1.5 ${
                            !contact.whatsapp ? 'opacity-40 pointer-events-none' : ''
                          }`}
                        >
                          <MessageCircle className="w-4 h-4" aria-hidden="true" />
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
                          className={`min-h-[44px] px-3 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] text-xs font-bold flex items-center justify-center truncate ${
                            !contact.instagram ? 'opacity-40 pointer-events-none' : ''
                          }`}
                        >
                          <span>{contact.instagram ? `@${contact.instagram}` : 'Sin IG'}</span>
                        </a>
                      </div>
                    ) : (
                      <Button
                        variant="primary"
                        fullWidth
                        loading={loadingContactId === item.id}
                        loadingLabel="Cargando contacto..."
                        leftIcon={<MessageCircle className="w-4 h-4" aria-hidden="true" />}
                        onClick={() => void handleRevealContact(item)}
                      >
                        Contactar por clases
                      </Button>
                    )}

                    <div className="flex items-center justify-between pt-0.5">
                      {user && !item.isSeedPreview ? (
                        <button
                          type="button"
                          onClick={() =>
                            onReport('tutors', item.id, `${item.subjectName} · ${item.tutorName}`)
                          }
                          className="min-h-[36px] px-2 rounded-[8px] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--color-error)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Reportar</span>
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
                              onNotify('No pudimos eliminar el anuncio', 'error');
                            }
                          }}
                          className="min-h-[36px] px-2.5 rounded-[8px] text-xs font-bold text-[var(--color-error)] hover:bg-[var(--color-error-soft)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Eliminar</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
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
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3.5">
          <div className="p-3 rounded-[12px] bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs text-[var(--text-primary)] leading-relaxed">
            <strong>Requisito obligatorio:</strong> solo puedes publicar si impartes la asignatura y
            tu nota obtenida fue <strong>mayor que 6,5 sobre 10</strong>.
          </div>

          <InputField
            label="Tu nombre"
            required
            minLength={2}
            maxLength={80}
            value={tutorName}
            onChange={(e) => setTutorName(e.target.value)}
          />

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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label="Centro UCA"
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
            >
              {ACADEMIC_CENTERS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.shortName}
                </option>
              ))}
            </SelectField>

            <InputField
              label="Filtrar asignatura"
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
            />
          </div>

          <SelectField
            label={`Asignatura que impartes (${centerSubjects.length})`}
            required
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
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
          </SelectField>

          <div className="grid grid-cols-2 gap-3">
            <InputField
              label="Nota obtenida (> 6,5 / 10)"
              type="number"
              required
              min={6.51}
              max={10}
              step={0.01}
              value={gradeInput}
              onChange={(e) => setGradeInput(e.target.value)}
              error={!isGradeValid ? 'Debe ser mayor que 6,5 sobre 10.' : null}
            />

            <InputField
              label="Precio (€/hora)"
              type="number"
              required
              min={3}
              max={80}
              value={pricePerHour}
              onChange={(e) => setPricePerHour(Number(e.target.value))}
            />
          </div>

          <PhotoPicker
            value={gradeProofPhoto}
            onChange={setGradeProofPhoto}
            facingMode="environment"
            shape="wide"
            label="Captura de tu nota en la asignatura (opcional)"
            onNotify={onNotify}
          />

          <SelectField
            label="Modalidad"
            value={modality}
            onChange={(e) => setModality(e.target.value as TutorModality)}
          >
            {MODALITIES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </SelectField>

          <TextareaField
            label="¿Cómo son tus clases?"
            required
            minLength={10}
            maxLength={800}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Temario que cubres, horarios disponibles, si incluyes apuntes o exámenes..."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField
              label="WhatsApp"
              maxLength={24}
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="34600112233"
            />
            <InputField
              label="Instagram"
              maxLength={60}
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              placeholder="usuario_uca"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            fullWidth
            loading={submitting}
            loadingLabel="Publicando..."
            disabled={!isGradeValid}
          >
            Publicar clases particulares
          </Button>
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
          <div className="p-4 space-y-2.5">
            <img
              src={proofPreview.gradeProofPhoto}
              alt={`Comprobante de nota de ${proofPreview.tutorName}`}
              className="w-full rounded-[12px] border border-[var(--border-subtle)] object-contain max-h-[60dvh] bg-[var(--bg-subtle)]"
            />
            <p className="text-xs text-[var(--text-secondary)] text-center">
              Asignatura: <strong className="text-[var(--text-primary)]">{proofPreview.subjectName}</strong> · Nota:{' '}
              <strong className="text-[var(--text-primary)]">{Number(proofPreview.grade).toFixed(1)}/10</strong>
            </p>
          </div>
        )}
      </Modal>
    </section>
  );
}
