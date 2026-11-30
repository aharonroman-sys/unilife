import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { CalendarClock, CheckCircle2, GraduationCap } from 'lucide-react';
import {
  DEGREE_GROUPS,
  FACULTY_OPTIONS,
  resolveFacultyFromDegree,
  resolveFacultyMeta,
} from '../lib/faculty';
import {
  careerStartYearFromCurrentYear,
  formatAcademicCourse,
  getCareerRankInfo,
  getCurrentAcademicYear,
  RANK_LADDER,
} from '../lib/ranks';
import { completeProfileOnboarding } from '../services/firestoreService';
import type { UserProfile } from '../types/unilife';
import { Modal } from './Modal';
import { RankIcon } from './RankBadge';

interface ProfileOnboardingModalProps {
  isOpen: boolean;
  user: User | null;
  userProfile: UserProfile | null;
  onClose: () => void;
  onCompleted: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function ProfileOnboardingModal({
  isOpen,
  user,
  userProfile,
  onClose,
  onCompleted,
  onNotify,
}: ProfileOnboardingModalProps) {
  const [name, setName] = useState('');
  const [degree, setDegree] = useState<string>('');
  const [faculty, setFaculty] = useState<string>(FACULTY_OPTIONS[0]);
  const [selectedYear, setSelectedYear] = useState(1);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (userProfile) {
      setName(userProfile.name || user?.displayName || '');
      setDegree(userProfile.degree || '');
      setFaculty(resolveFacultyMeta(userProfile.faculty).label);
    } else if (user) {
      setName(user.displayName || '');
    }
  }, [user, userProfile]);

  if (!isOpen || !user) return null;

  const currentAcademicYear = getCurrentAcademicYear();
  const previewRank = getCareerRankInfo(selectedYear);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      onNotify('Escribe tu nombre completo para continuar', 'error');
      return;
    }
    setSaving(true);
    try {
      const startAcademicYear = careerStartYearFromCurrentYear(selectedYear);
      const resolvedFaculty = degree ? resolveFacultyFromDegree(degree) : faculty;
      await completeProfileOnboarding(user.uid, {
        name: name.trim(),
        faculty: resolvedFaculty.trim() || 'ETSIA (Ingeniería)',
        degree,
        careerStartAcademicYear: startAcademicYear,
      });
      onCompleted();
      onNotify(`¡Bienvenido! Tu rango inicial es ${previewRank.name} (${previewRank.yearLabel})`);
      onClose();
    } catch {
      onNotify('No se pudo guardar tu año de carrera', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2">
          <GraduationCap className="w-5 h-5 text-[#2563EB]" />
          <span>Configura tu rango universitario</span>
        </span>
      }
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4">
        <p className="text-sm text-slate-600 leading-relaxed">
          Cuéntanos en qué año de la carrera estás. Tu rango subirá automáticamente cada curso en
          septiembre hasta que te des de baja al terminar el grado.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              placeholder="Ej. Sofía García"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Carrera / Grado universitario
            </label>
            <select
              value={degree}
              onChange={(e) => {
                const nextDegree = e.target.value;
                setDegree(nextDegree);
                if (nextDegree) {
                  setFaculty(resolveFacultyFromDegree(nextDegree));
                }
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              <option value="">Seleccionar más tarde en Mi Perfil</option>
              {DEGREE_GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.degrees.map((deg) => (
                    <option key={deg} value={deg}>
                      {deg}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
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
          <div className="flex items-center justify-between mb-2">
            <label className="block text-xs font-semibold text-slate-700">
              ¿Qué año de carrera estás cursando? (Curso {formatAcademicCourse(currentAcademicYear)})
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {RANK_LADDER.map((item) => {
              const isSelected =
                item.tier === 5 ? selectedYear >= 5 : selectedYear === item.minYear;
              const info = getCareerRankInfo(item.minYear);
              return (
                <button
                  key={item.tier}
                  type="button"
                  onClick={() => setSelectedYear(item.minYear)}
                  className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 cursor-pointer ${
                    item.tier === 5 ? 'sm:col-span-2' : ''
                  } ${
                    isSelected
                      ? 'border-[#2563EB] bg-blue-50/60 ring-2 ring-[#2563EB]/20'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${info.badgeClass}`}
                  >
                    <RankIcon tier={item.tier} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">{item.name}</span>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {item.yearTag}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{item.summary}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {selectedYear >= 5 && (
            <div className="mt-2.5 flex items-center gap-3 bg-amber-50/70 border border-amber-200 rounded-xl px-3.5 py-2.5">
              <label className="text-xs font-semibold text-amber-900 whitespace-nowrap">
                Año exacto (5º o más):
              </label>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="flex-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                {[5, 6, 7, 8, 9, 10].map((y) => (
                  <option key={y} value={y}>
                    {y}º año (Rango Dios)
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-600">
          <CalendarClock className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
          <span>
            Tu rango asignado será <strong className="text-slate-900">{previewRank.badgeText}</strong>.
            Avanzará de año automáticamente cada septiembre hasta que te des de baja al graduarte.
          </span>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{saving ? 'Guardando rango...' : `Confirmar rango ${previewRank.name}`}</span>
        </button>
      </form>
    </Modal>
  );
}
