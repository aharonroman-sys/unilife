import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { AlertCircle, Mail } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { DEGREE_GROUPS, FACULTY_OPTIONS, resolveFacultyFromDegree } from '../lib/faculty';
import {
  setPendingCareerYear,
  setPendingDegree,
  setPendingFaculty,
} from '../services/firestoreService';
import { Modal } from './Modal';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function AuthModal({ isOpen, onClose, onNotify }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [name, setName] = useState('');
  const [degree, setDegree] = useState<string>('');
  const [faculty, setFaculty] = useState<string>(FACULTY_OPTIONS[0]);
  const [careerYear, setCareerYear] = useState(1);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
      onNotify('Sesión iniciada con Google');
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al iniciar sesión con Google';
      setErrorMsg(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      if (mode === 'register') {
        setPendingCareerYear(careerYear);
        setPendingFaculty(degree ? resolveFacultyFromDegree(degree) : faculty);
        setPendingDegree(degree);
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim() });
        }
        await sendEmailVerification(cred.user);
        onNotify('Cuenta creada. Revisa tu correo para verificarla.', 'info');
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        onNotify('Sesión iniciada');
      }
      onClose();
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('operation-not-allowed')) {
        setErrorMsg(
          'El acceso por correo/contraseña aún no está activado en Firebase Console (Authentication → Sign-in method). Usa "Continuar con Google" o actívalo en la consola.'
        );
      } else {
        setErrorMsg(raw);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Acceder a UniLife Algeciras" maxWidthClass="max-w-sm">
      <div className="p-4 sm:p-5 space-y-4">
          <p className="text-sm text-slate-600 leading-relaxed">
            Inicia sesión para publicar pisos, valorar apuntes y profesores, apuntarte a quedadas o ver el contacto de otros estudiantes UCA.
          </p>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleSignIn}
            className="w-full py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            <span>{busy ? 'Conectando...' : 'Continuar con Google'}</span>
          </button>

          <div className="border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setShowEmailForm(!showEmailForm)}
              className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 flex items-center justify-center gap-1.5"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>{showEmailForm ? 'Ocultar acceso con correo' : 'O usar correo y contraseña'}</span>
            </button>

            {showEmailForm && (
              <div className="mt-4 space-y-4">
                <div className="flex p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className={`flex-1 py-2 text-xs font-semibold rounded-lg transition ${
                      mode === 'login' ? 'bg-white text-[#2563EB] shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Iniciar sesión
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('register')}
                    className={`flex-1 py-2 text-xs font-semibold rounded-lg transition ${
                      mode === 'register' ? 'bg-white text-[#2563EB] shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Registrarse
                  </button>
                </div>

                <form onSubmit={handleEmailSubmit} className="space-y-3">
                  {mode === 'register' && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Nombre y Apellidos
                        </label>
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Ej. Sofía García"
                          className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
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
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                        >
                          <option value="">Elegir más tarde en Mi Perfil</option>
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
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Facultad en Algeciras
                        </label>
                        <select
                          value={faculty}
                          onChange={(e) => setFaculty(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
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
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                        >
                          <option value={1}>1er año — Novato</option>
                          <option value={2}>2º año — Veterano</option>
                          <option value={3}>3er año — Curtido</option>
                          <option value={4}>4º año — Profesional</option>
                          <option value={5}>5º año — Rango Dios</option>
                          <option value={6}>6º año — Rango Dios</option>
                          <option value={7}>7º año o más — Rango Dios</option>
                        </select>
                      </div>
                    </>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Correo electrónico
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nombre@alum.uca.es"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Contraseña
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
                  >
                    {mode === 'register' ? 'Crear cuenta' : 'Entrar con correo'}
                  </button>
                </form>
              </div>
            )}
          </div>
      </div>
    </Modal>
  );
}
