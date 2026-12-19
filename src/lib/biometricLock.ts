export interface BiometricLockConfig {
  enabled: boolean;
  credentialId: string;
  rpId: string;
  label: string;
  enabledAt: string;
}

const STORAGE_PREFIX = 'unilife_bio_lock_v1:';
const SESSION_UNLOCK_PREFIX = 'unilife_bio_unlocked_v1:';
const MANUAL_LOCK_PREFIX = 'unilife_bio_locked_v1:';
const RP_NAME = 'UniLife Algeciras';

function storageKey(uid: string): string {
  return `${STORAGE_PREFIX}${uid}`;
}

function sessionUnlockKey(uid: string): string {
  return `${SESSION_UNLOCK_PREFIX}${uid}`;
}

function manualLockKey(uid: string): string {
  return `${MANUAL_LOCK_PREFIX}${uid}`;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function randomChallenge(): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(32);
  const bytes = new Uint8Array(buffer);
  crypto.getRandomValues(bytes);
  return bytes;
}

function encodeText(value: string): Uint8Array<ArrayBuffer> {
  const encoded = new TextEncoder().encode(value);
  const buffer = new ArrayBuffer(encoded.byteLength);
  const copy = new Uint8Array(buffer);
  copy.set(encoded);
  return copy;
}

export function getBiometricEnvironmentInfo(): {
  isSecureContext: boolean;
  hasWebAuthn: boolean;
  rpId: string;
} {
  if (typeof window === 'undefined') {
    return { isSecureContext: false, hasWebAuthn: false, rpId: '' };
  }
  return {
    isSecureContext: window.isSecureContext,
    hasWebAuthn:
      typeof window.PublicKeyCredential !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      typeof navigator.credentials?.create === 'function' &&
      typeof navigator.credentials?.get === 'function',
    rpId: window.location.hostname,
  };
}

export async function isPlatformAuthenticatorSupported(): Promise<boolean> {
  const env = getBiometricEnvironmentInfo();
  if (!env.isSecureContext || !env.hasWebAuthn) {
    return false;
  }
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function getBiometricLockConfig(uid: string): BiometricLockConfig | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.localStorage.getItem(storageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BiometricLockConfig>;
    if (
      parsed.enabled !== true ||
      typeof parsed.credentialId !== 'string' ||
      parsed.credentialId.length < 8 ||
      typeof parsed.rpId !== 'string'
    ) {
      return null;
    }
    return {
      enabled: true,
      credentialId: parsed.credentialId,
      rpId: parsed.rpId,
      label: typeof parsed.label === 'string' && parsed.label ? parsed.label : 'Este dispositivo',
      enabledAt: typeof parsed.enabledAt === 'string' ? parsed.enabledAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function isBiometricSessionUnlocked(uid: string): boolean {
  if (typeof window === 'undefined' || !uid) return false;
  try {
    return (
      window.sessionStorage.getItem(sessionUnlockKey(uid)) === '1' &&
      window.localStorage.getItem(manualLockKey(uid)) !== '1'
    );
  } catch {
    return false;
  }
}

export function setBiometricSessionUnlocked(uid: string, unlocked: boolean): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    if (unlocked) {
      window.sessionStorage.setItem(sessionUnlockKey(uid), '1');
      window.localStorage.removeItem(manualLockKey(uid));
    } else {
      window.sessionStorage.removeItem(sessionUnlockKey(uid));
    }
  } catch {
    // Ignore storage errors (private mode restrictions)
  }
}

export function setBiometricManualLock(uid: string, locked: boolean): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    if (locked) {
      window.localStorage.setItem(manualLockKey(uid), '1');
      window.sessionStorage.removeItem(sessionUnlockKey(uid));
    } else {
      window.localStorage.removeItem(manualLockKey(uid));
    }
  } catch {
    // Ignore storage errors
  }
}

export function shouldStartBiometricLocked(uid: string): boolean {
  const cfg = getBiometricLockConfig(uid);
  if (!cfg) return false;
  const currentRpId = typeof window !== 'undefined' ? window.location.hostname : '';
  if (cfg.rpId !== currentRpId) {
    // Stored under a different domain/RP ID: do not trap the user in an unverifiable lock
    return false;
  }
  return !isBiometricSessionUnlocked(uid);
}

export function disableDeviceBiometricLock(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.removeItem(storageKey(uid));
    window.localStorage.removeItem(manualLockKey(uid));
    window.sessionStorage.removeItem(sessionUnlockKey(uid));
  } catch {
    // Ignore storage errors
  }
}

export function clearBiometricSessionState(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.removeItem(manualLockKey(uid));
    window.sessionStorage.removeItem(sessionUnlockKey(uid));
  } catch {
    // Ignore storage errors
  }
}

function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Este dispositivo';
  const ua = navigator.userAgent || '';
  if (/iPhone/i.test(ua)) return 'iPhone (Face ID / Touch ID)';
  if (/iPad/i.test(ua)) return 'iPad (biometría del sistema)';
  if (/Android/i.test(ua)) return 'Móvil Android (huella / bloqueo)';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac (Touch ID / sistema)';
  if (/Windows/i.test(ua)) return 'Windows (Windows Hello)';
  return 'Este dispositivo';
}

export function mapWebAuthnError(err: unknown): string {
  const domName =
    err && typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name) : '';
  const msg = err instanceof Error ? err.message : '';

  if (domName === 'NotAllowedError') {
    return 'Se canceló o no se completó la verificación biométrica en el dispositivo.';
  }
  if (domName === 'InvalidStateError') {
    return 'Este dispositivo ya tiene una credencial registrada para este dominio.';
  }
  if (domName === 'SecurityError') {
    return 'El navegador bloqueó WebAuthn en este contexto. Asegúrate de usar HTTPS y el dominio correcto.';
  }
  if (domName === 'NotSupportedError') {
    return 'Este navegador o dispositivo no soporta verificación biométrica mediante WebAuthn.';
  }
  if (domName === 'AbortError') {
    return 'La operación biométrica fue interrumpida. Inténtalo de nuevo.';
  }
  if (msg) {
    return msg;
  }
  return 'No se pudo completar la verificación biométrica.';
}

export async function registerDeviceBiometricLock(params: {
  uid: string;
  email: string;
  displayName: string;
}): Promise<BiometricLockConfig> {
  const supported = await isPlatformAuthenticatorSupported();
  if (!supported) {
    throw new Error(
      'Tu navegador o dispositivo actual no dispone de autenticador biométrico local (huella, Face ID o Windows Hello).'
    );
  }

  const rpId = window.location.hostname;
  const userName = (params.email || params.uid).slice(0, 64);
  const displayName = (params.displayName || params.email || 'Usuario UniLife').slice(0, 64);

  const credential = (await navigator.credentials.create({
    publicKey: {
      rp: {
        name: RP_NAME,
        id: rpId,
      },
      user: {
        id: encodeText(params.uid).slice(0, 64),
        name: userName,
        displayName,
      },
      challenge: randomChallenge(),
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 }, // ES256
        { type: 'public-key', alg: -257 }, // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      timeout: 60000,
      attestation: 'none',
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('No se recibió ninguna credencial biométrica del dispositivo.');
  }

  const config: BiometricLockConfig = {
    enabled: true,
    credentialId: bytesToBase64Url(new Uint8Array(credential.rawId)),
    rpId,
    label: detectDeviceLabel(),
    enabledAt: new Date().toISOString(),
  };

  window.localStorage.setItem(storageKey(params.uid), JSON.stringify(config));
  setBiometricSessionUnlocked(params.uid, true);
  return config;
}

export async function verifyDeviceBiometricLock(uid: string): Promise<boolean> {
  const cfg = getBiometricLockConfig(uid);
  if (!cfg) {
    return false;
  }
  const currentRpId = window.location.hostname;
  if (cfg.rpId !== currentRpId) {
    throw new Error(
      `El bloqueo biométrico se configuró en otro dominio (${cfg.rpId}). Inicia sesión con tu contraseña o Google y vuelve a activarlo aquí.`
    );
  }

  const supported = await isPlatformAuthenticatorSupported();
  if (!supported) {
    throw new Error(
      'Este navegador no puede verificar la biometría ahora. Usa «Usar contraseña / Cerrar sesión».'
    );
  }

  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: randomChallenge(),
      rpId: currentRpId,
      allowCredentials: [
        {
          id: base64UrlToBytes(cfg.credentialId),
          type: 'public-key',
        },
      ],
      userVerification: 'required',
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;

  if (!assertion) {
    return false;
  }

  const returnedId = bytesToBase64Url(new Uint8Array(assertion.rawId));
  if (returnedId !== cfg.credentialId) {
    throw new Error('La credencial biométrica no coincide con la vinculada a esta cuenta.');
  }

  setBiometricSessionUnlocked(uid, true);
  return true;
}
