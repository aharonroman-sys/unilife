import React, { useEffect, useState } from 'react';
import { sendEmailVerification, signOut, type User } from 'firebase/auth';
import {
  AlertTriangle,
  Award,
  CalendarClock,
  GraduationCap,
  Heart,
  LogOut,
  Mail,
  ShieldCheck,
  Sliders,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { BARRIOS, HABITS_OPTIONS } from '../data/campusData';
import { FACULTY_OPTIONS, resolveFacultyMeta } from '../lib/faculty';
import { auth } from '../lib/firebase';
import {
  careerStartYearFromCurrentYear,
  formatAcademicCourse,
  getActivityRankInfo,
  getCareerRankInfo,
  getCareerYearFromStart,
  getCurrentAcademicYear,
  RANK_LADDER,
} from '../lib/ranks';
import {
  deleteContentItem,
  saveUserProfile,
  unsubscribeGraduatedAccount,
} from '../services/firestoreService';
import { FacultyBadge } from './FacultyBadge';
import { Modal } from './Modal';
import { PhotoPicker } from './PhotoPicker';
import { RankBadge, RankIcon } from './RankBadge';
import type {
  CarpoolRide,
  HousingListing,
  LocalSpot,
  Meetup,
  NavTab,
  StudyNote,
  SubjectReview,
  TutorOffer,
  UserPrivateInfo,
  UserProfile,
} from '../types/unilife';

interface PerfilSectionProps {
  user: User | null;
  userProfile: UserProfile | null;
  userPrivate: UserPrivateInfo | null;
  displayCredits: number;
  favorites: string[];
  onToggleFavorite: (itemKey: string) => void;
  isModerator: boolean;
  housing: HousingListing[];
  notes: StudyNote[];
  reviews: SubjectReview[];
  tutors: TutorOffer[];
  meetups: Meetup[];
  spots: LocalSpot[];
  carpools: CarpoolRide[];
  onOpenAuth: () => void;
  onNavigate: (tab: NavTab) => void;
  onProfileSaved: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function PerfilSection({
  user,
  userProfile,
  userPrivate,
  displayCredits,
  favorites,
  onToggleFavorite,
  isModerator,
  housing,
  notes,
  reviews,
  tutors,
  meetups,
  spots,
  carpools,
  onOpenAuth,
  onNavigate,
  onProfileSaved,
  onNotify,
}: PerfilSectionProps) {
  const [name, setName] = useState('');
  const [age, setAge] = useState(20);
  const [faculty, setFaculty] = useState<string>(FACULTY_OPTIONS[0]);
  const [careerYear, setCareerYear] = useState(1);
  const [barrio, setBarrio] = useState<string>(BARRIOS[0]);
  const [photo, setPhoto] = useState('');
  const [miiConfig, setMiiConfig] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [instagram, setInstagram] = useState('');
  const [ritmo, setRitmo] = useState(HABITS_OPTIONS.ritmo[2]);
  const [ambiente, setAmbiente] = useState(HABITS_OPTIONS.ambiente[2]);
  const [orden, setOrden] = useState(HABITS_OPTIONS.orden[1]);
  const [otros, setOtros] = useState<string[]>(['No fumador']);
  const [saving, setSaving] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [unsubscribeModalOpen, setUnsubscribeModalOpen] = useState(false);
  const [unsubscribing, setUnsubscribing] = useState(false);

  useEffect(() => {
    if (userProfile) {
      setName(userProfile.name || '');
      setAge(userProfile.age || 20);
      setFaculty(resolveFacultyMeta(userProfile.faculty).label);
      setCareerYear(getCareerYearFromStart(userProfile.careerStartAcademicYear));
      setBarrio(userProfile.barrio || BARRIOS[0]);
      setPhoto(userProfile.photo || '');
      setMiiConfig(userProfile.miiConfig || '');
      setRitmo(userProfile.habits?.ritmo || HABITS_OPTIONS.ritmo[2]);
      setAmbiente(userProfile.habits?.ambiente || HABITS_OPTIONS.ambiente[2]);
      setOrden(userProfile.habits?.orden || HABITS_OPTIONS.orden[1]);
      setOtros(userProfile.habits?.otros || ['No fumador']);
    }
    if (userPrivate) {
      setWhatsapp(userPrivate.whatsapp || '');
      setInstagram(userPrivate.instagram || '');
    }
  }, [userProfile, userPrivate]);

  if (!user) {
    return (
      <section className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center mt-6">
        <div className="w-14 h-14 rounded-2xl bg-blue-50 text-[#2563EB] flex items-center justify-center mx-auto mb-4">
          <UserCheck className="w-7 h-7" />
        </div>
        <h1 className="font-display text-2xl font-extrabold text-slate-900 mb-2">
          Tu espacio universitario en Algeciras
        </h1>
        <p className="text-sm text-slate-500 mb-6 leading-relaxed">
          Inicia sesión con tu cuenta de Google para configurar tu tarjeta de hábitos, calcular la
          compatibilidad con pisos, subir apuntes y contactar por WhatsApp.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          Entrar o registrarse
        </button>
      </section>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveUserProfile(user.uid, user.email || '', {
        name,
        age,
        faculty,
        barrio,
        photo,
        miiConfig,
        careerStartAcademicYear: careerStartYearFromCurrentYear(careerYear),
        whatsapp,
        instagram,
        habits: { ritmo, ambiente, orden, otros },
      });
      onProfileSaved();
      onNotify('Perfil, rango y hábitos guardados en Firestore');
    } catch {
      onNotify('No se pudo guardar el perfil', 'error');
    } finally {
      setSaving(false);
    }
  };

  const myHousing = housing.filter((h) => !h.isSeedPreview && h.userId === user.uid);
  const myNotes = notes.filter((n) => !n.isSeedPreview && n.userId === user.uid);
  const myReviews = reviews.filter((r) => !r.isSeedPreview && r.userId === user.uid);
  const myTutors = tutors.filter((t) => !t.isSeedPreview && t.userId === user.uid);
  const myMeetups = meetups.filter((m) => !m.isSeedPreview && m.userId === user.uid);
  const mySpots = spots.filter((s) => !s.isSeedPreview && s.userId === user.uid);
  const myCarpools = carpools.filter((c) => !c.isSeedPreview && c.userId === user.uid);

  const favoriteItems = favorites
    .map((key) => {
      const [col, id] = key.split(':');
      if (col === 'housing') {
        const item = housing.find((x) => x.id === id);
        if (item) return { key, label: item.title || `${item.name} · ${item.barrio}`, tab: 'pisos' as NavTab };
      } else if (col === 'notes') {
        const item = notes.find((x) => x.id === id);
        if (item) return { key, label: item.title, tab: 'academia' as NavTab };
      } else if (col === 'meetups') {
        const item = meetups.find((x) => x.id === id);
        if (item) return { key, label: item.title, tab: 'quedadas' as NavTab };
      } else if (col === 'carpools') {
        const item = carpools.find((x) => x.id === id);
        if (item) return { key, label: `${item.origin} → ${item.destination}`, tab: 'trayectos' as NavTab };
      }
      return null;
    })
    .filter((x): x is { key: string; label: string; tab: NavTab } => Boolean(x));

  const handleLogout = async () => {
    await signOut(auth);
    onNotify('Has cerrado sesión', 'info');
  };

  const handleConfirmGraduatedUnsubscribe = async () => {
    setUnsubscribing(true);
    try {
      await unsubscribeGraduatedAccount(user);
      setUnsubscribeModalOpen(false);
      onNotify('¡Enhorabuena por graduarte! Tu cuenta y contador de rango se han dado de baja.', 'info');
      onNavigate('inicio');
    } catch {
      onNotify('No se pudo completar la baja en este momento. Vuelve a iniciar sesión e inténtalo.', 'error');
    } finally {
      setUnsubscribing(false);
    }
  };

  const currentAcademicYear = getCurrentAcademicYear();
  const effectiveCareerYear = userProfile?.careerStartAcademicYear
    ? getCareerYearFromStart(userProfile.careerStartAcademicYear)
    : careerYear;
  const rankInfo = getCareerRankInfo(effectiveCareerYear);
  const activityRank = getActivityRankInfo(displayCredits);

  return (
    <section aria-label="Mi Perfil Universitario">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <p className="text-xs font-semibold text-[#2563EB]">
              Rol: {isModerator ? 'Moderador (Administrador)' : 'Cliente (Estudiante UCA)'}
              {userProfile?.isBanned ? ' · Cuenta suspendida' : ''}
            </p>
            <RankBadge careerYearOverride={effectiveCareerYear} size="sm" />
            <FacultyBadge faculty={userProfile?.faculty || faculty} compact />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            Mi Perfil Universitario
          </h1>
          <p className="text-sm text-slate-500">{user.email}</p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {isModerator && (
            <button
              type="button"
              onClick={() => onNavigate('moderacion')}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Abrir Moderación</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </div>

      {!user.emailVerified && user.email && (
        <div className="mb-5 px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-800">
            <Mail className="w-4 h-4 shrink-0" />
            <span>
              Tu correo aún no aparece verificado. Verifica el enlace enviado a <strong>{user.email}</strong>.
            </span>
          </div>
          <button
            type="button"
            disabled={resendingEmail}
            onClick={async () => {
              setResendingEmail(true);
              try {
                await sendEmailVerification(user);
                onNotify('Correo de verificación reenviado', 'info');
              } catch {
                onNotify('No se pudo reenviar en este momento', 'error');
              } finally {
                setResendingEmail(false);
              }
            }}
            className="px-3 py-1.5 rounded-lg bg-amber-500 text-white font-semibold shrink-0 self-start sm:self-auto cursor-pointer disabled:opacity-60"
          >
            {resendingEmail ? 'Enviando...' : 'Reenviar verificación'}
          </button>
        </div>
      )}

      {/* Créditos UniLife + Rango de Actividad Card */}
      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-blue-500/12 border border-blue-500/25 text-[#2563EB] flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500">Reputación · Créditos UniLife</p>
              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                <h2 className="font-display font-extrabold text-lg text-slate-900">
                  {activityRank.title}
                </h2>
                <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-blue-500/12 text-[#2563EB] tabular-nums">
                  {activityRank.credits} Créditos UniLife
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {activityRank.nextTitle && activityRank.nextThreshold
                  ? `Te faltan ${activityRank.nextThreshold - activityRank.credits} créditos para alcanzar "${activityRank.nextTitle}".`
                  : 'Has alcanzado el rango máximo de participación en el campus.'}
              </p>
            </div>
          </div>
          <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 shrink-0">
            +25 apuntes · +20 quedadas/trayectos · +15 reseñas/pisos
          </div>
        </div>
      </div>

      {/* University Rank Progress Card */}
      <div className={`mb-6 rounded-2xl border p-5 ${rankInfo.cardBorderClass}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 bg-white shadow-xs ${rankInfo.badgeClass}`}
            >
              <RankIcon tier={rankInfo.tier} className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display font-extrabold text-lg text-slate-900">
                  Rango: {rankInfo.name}
                </h2>
                <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700">
                  {rankInfo.yearLabel} · Curso {formatAcademicCourse(currentAcademicYear)}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">{rankInfo.description}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600 bg-white/90 border border-slate-200 rounded-xl px-3 py-2 shrink-0">
            <CalendarClock className="w-4 h-4 text-[#2563EB] shrink-0" />
            <span>
              {userProfile?.careerStartAcademicYear
                ? `Inicio en ${formatAcademicCourse(userProfile.careerStartAcademicYear)} · Sube cada septiembre`
                : 'Guarda tu perfil para activar el contador automático'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {RANK_LADDER.map((step) => {
            const reached = rankInfo.tier >= step.tier;
            const current = rankInfo.tier === step.tier;
            return (
              <div
                key={step.tier}
                className={`rounded-xl border px-3 py-2 transition-all ${
                  current
                    ? 'border-[#2563EB] bg-white ring-2 ring-[#2563EB]/20'
                    : reached
                    ? 'border-emerald-200 bg-white/80'
                    : 'border-slate-200/80 bg-white/40 opacity-65'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-900">
                    <RankIcon tier={step.tier} className="w-3.5 h-3.5" />
                    {step.name}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">{step.yearTag}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleSave}
          className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="font-display font-bold text-lg text-slate-900 inline-flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#2563EB]" />
              <span>Tarjeta de Hábitos y Contacto</span>
            </h2>
            <span className="text-xs font-medium text-emerald-600">
              Calcula tu % match en Pisos
            </span>
          </div>

          <PhotoPicker
            value={photo}
            onChange={setPhoto}
            facingMode="user"
            shape="square"
            allowMii
            initialMiiConfig={miiConfig}
            onMiiConfigChange={setMiiConfig}
            label="Foto de perfil o Avatar Mii"
            onNotify={onNotify}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Nombre completo
              </label>
              <input
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Edad</label>
              <input
                type="number"
                required
                min={16}
                max={99}
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Facultad en Algeciras
              </label>
              <select
                value={faculty}
                onChange={(e) => setFaculty(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                {FACULTY_OPTIONS.map((fac) => (
                  <option key={fac} value={fac}>
                    {fac}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Año actual en la carrera
              </label>
              <select
                value={careerYear}
                onChange={(e) => setCareerYear(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                <option value={1}>1er año — Novato</option>
                <option value={2}>2º año — Veterano</option>
                <option value={3}>3er año — Curtido</option>
                <option value={4}>4º año — Profesional</option>
                <option value={5}>5º año — Rango Dios</option>
                <option value={6}>6º año — Rango Dios</option>
                <option value={7}>7º año — Rango Dios</option>
                <option value={8}>8º año o más — Rango Dios</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Barrio favorito
              </label>
              <select
                value={barrio}
                onChange={(e) => setBarrio(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                {BARRIOS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                WhatsApp (privado hasta publicar anuncio)
              </label>
              <input
                maxLength={24}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="34600000000"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Instagram (sin @)
              </label>
              <input
                maxLength={60}
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="tu_usuario_uca"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          </div>

          <div className="pt-2 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Ritmo de estudio
                </label>
                <select
                  value={ritmo}
                  onChange={(e) => setRitmo(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                >
                  {HABITS_OPTIONS.ritmo.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Ambiente en casa
                </label>
                <select
                  value={ambiente}
                  onChange={(e) => setAmbiente(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                >
                  {HABITS_OPTIONS.ambiente.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nivel de orden
                </label>
                <select
                  value={orden}
                  onChange={(e) => setOrden(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                >
                  {HABITS_OPTIONS.orden.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-2">
                Otros hábitos
              </label>
              <div className="flex flex-wrap gap-3">
                {HABITS_OPTIONS.otros.map((o) => (
                  <label
                    key={o}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-sm cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={otros.includes(o)}
                      onChange={(e) =>
                        setOtros((prev) =>
                          e.target.checked ? [...prev, o] : prev.filter((x) => x !== o)
                        )
                      }
                      className="accent-[#2563EB]"
                    />
                    <span>{o}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            {saving ? 'Guardando...' : 'Guardar perfil y hábitos'}
          </button>
        </form>

        {/* Activity Sidebar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5 h-fit">
          <h2 className="font-display font-bold text-base text-slate-900">
            Mi actividad en UniLife
          </h2>

          {/* Saved Favorites */}
          <div className="pb-3 border-b border-slate-100">
            <p className="text-xs font-semibold text-slate-500 mb-2 inline-flex items-center gap-1.5 tabular-nums">
              <Heart className="w-3.5 h-3.5 text-rose-500" />
              <span>Mis favoritos ({favoriteItems.length})</span>
            </p>
            {favoriteItems.length === 0 ? (
              <p className="text-xs text-slate-400">Pulsa el corazón en cualquier tarjeta para guardarla.</p>
            ) : (
              <div className="space-y-2">
                {favoriteItems.map((fav) => (
                  <div key={fav.key} className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => onNavigate(fav.tab)}
                      className="truncate text-slate-700 hover:text-[#2563EB] font-medium text-left cursor-pointer"
                    >
                      {fav.label}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(fav.key)}
                      className="text-rose-500 hover:text-rose-600 shrink-0 cursor-pointer"
                      aria-label="Quitar favorito"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {[
            {
              label: 'Mis anuncios de piso',
              col: 'housing',
              items: myHousing.map((h) => ({
                id: h.id,
                title: h.title || `${h.barrio} · ${h.budget}€`,
              })),
            },
            {
              label: 'Mis trayectos',
              col: 'carpools',
              items: myCarpools.map((c) => ({
                id: c.id,
                title: `${c.origin} → ${c.destination}`,
              })),
            },
            {
              label: 'Mis apuntes',
              col: 'notes',
              items: myNotes.map((n) => ({ id: n.id, title: n.title })),
            },
            {
              label: 'Mis reseñas',
              col: 'reviews',
              items: myReviews.map((r) => ({
                id: r.id,
                title: `${r.professor} (${r.difficulty}/5)`,
              })),
            },
            {
              label: 'Mis clases particulares',
              col: 'tutors',
              items: myTutors.map((t) => ({
                id: t.id,
                title: `${t.subjectName} (Nota: ${Number(t.grade).toFixed(1)}/10)`,
              })),
            },
            {
              label: 'Mis quedadas',
              col: 'meetups',
              items: myMeetups.map((m) => ({ id: m.id, title: m.title })),
            },
            {
              label: 'Mis sitios recomendados',
              col: 'spots',
              items: mySpots.map((s) => ({ id: s.id, title: s.name })),
            },
          ].map((group) => (
            <div key={group.col} className="pt-3 border-t border-slate-100 first:border-t-0 first:pt-0">
              <p className="text-xs font-semibold text-slate-500 mb-2 tabular-nums">
                {group.label} ({group.items.length})
              </p>
              {group.items.length === 0 ? (
                <p className="text-xs text-slate-400">Sin publicaciones aún.</p>
              ) : (
                <div className="space-y-2">
                  {group.items.map((it) => (
                    <div
                      key={it.id}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate text-slate-700 font-medium">{it.title}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteContentItem(group.col, it.id);
                          onNotify('Elemento eliminado', 'info');
                        }}
                        className="text-rose-600 hover:text-rose-700 font-semibold shrink-0 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          {/* Graduation / Unsubscribe Card */}
          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <GraduationCap className="w-4 h-4 text-[#2563EB]" />
              <span>¿Has terminado la carrera?</span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Tu contador de años y rango seguirá subiendo cada septiembre mientras sigas en la
              app. Cuando finalices tus estudios puedes darte de baja aquí.
            </p>
            <button
              type="button"
              onClick={() => setUnsubscribeModalOpen(true)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>He terminado la carrera · Darme de baja</span>
            </button>
          </div>
        </div>
      </div>

      <Modal
        isOpen={unsubscribeModalOpen}
        onClose={() => !unsubscribing && setUnsubscribeModalOpen(false)}
        title={
          <span className="inline-flex items-center gap-2 text-rose-700">
            <AlertTriangle className="w-5 h-5" />
            <span>Darse de baja por fin de carrera</span>
          </span>
        }
        maxWidthClass="max-w-md"
      >
        <div className="p-4 sm:p-5 space-y-4">
          <p className="text-sm text-slate-700 leading-relaxed">
            ¡Enhorabuena por completar tus estudios! Al confirmar la baja, se eliminará tu perfil
            universitario, tus datos privados de contacto y se detendrá definitivamente el contador
            de tu rango (<strong className="text-slate-900">{rankInfo.badgeText}</strong>).
          </p>
          <p className="text-xs text-slate-500">
            Esta acción es permanente y cerrará tu sesión en UniLife Algeciras.
          </p>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={unsubscribing}
              onClick={() => setUnsubscribeModalOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={unsubscribing}
              onClick={handleConfirmGraduatedUnsubscribe}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
            >
              {unsubscribing ? 'Dando de baja...' : 'Confirmar baja definitiva'}
            </button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
