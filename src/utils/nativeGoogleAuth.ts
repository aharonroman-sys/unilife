import {
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  type Auth,
  type UserCredential,
} from 'firebase/auth';

export interface NativeGoogleAuthResultPayload {
  idToken?: string | null;
  accessToken?: string | null;
  error?: string | null;
  state?: string | null;
}

export interface UniLifeAndroidBridge {
  isNativeApp: () => boolean;
  startGoogleSignIn: (state: string) => void;
}

declare global {
  interface Window {
    UniLifeAndroid?: UniLifeAndroidBridge;
    __UNILIFE_NATIVE_AUTH_RESULT__?: (result: NativeGoogleAuthResultPayload) => void;
  }
}

let cancelPendingNativeAuth: ((reason: Error) => void) | null = null;

function generateAuthState(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function isUniLifeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      typeof window.UniLifeAndroid?.isNativeApp === 'function' &&
      Boolean(window.UniLifeAndroid.isNativeApp())
    );
  } catch {
    return false;
  }
}

export async function signInWithGoogleSmart(
  auth: Auth,
  googleProvider: GoogleAuthProvider
): Promise<UserCredential> {
  if (!isUniLifeAndroidApp()) {
    return signInWithPopup(auth, googleProvider);
  }

  const bridge = window.UniLifeAndroid;
  if (!bridge || typeof bridge.startGoogleSignIn !== 'function') {
    throw new Error('El puente nativo de inicio de sesión con Google no está disponible.');
  }

  if (cancelPendingNativeAuth) {
    cancelPendingNativeAuth(new Error('Se inició un nuevo intento de inicio de sesión con Google.'));
    cancelPendingNativeAuth = null;
  }

  const expectedState = generateAuthState();

  return new Promise<UserCredential>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      settled = true;
      if (cancelPendingNativeAuth) {
        cancelPendingNativeAuth = null;
      }
      if (window.__UNILIFE_NATIVE_AUTH_RESULT__ === handleNativeResult) {
        delete window.__UNILIFE_NATIVE_AUTH_RESULT__;
      }
    };

    const fail = (err: unknown) => {
      if (settled) return;
      cleanup();
      reject(err instanceof Error ? err : new Error(String(err || 'Error en autenticación con Google')));
    };

    const handleNativeResult = (payload: NativeGoogleAuthResultPayload) => {
      if (settled) return;

      if (!payload || typeof payload !== 'object') {
        fail(new Error('Respuesta inválida del inicio de sesión con Google.'));
        return;
      }

      if (payload.error) {
        fail(new Error(payload.error));
        return;
      }

      if (!payload.state || payload.state !== expectedState) {
        fail(new Error('La verificación de seguridad (state) del inicio de sesión no coincide.'));
        return;
      }

      const idToken = payload.idToken || null;
      const accessToken = payload.accessToken || null;
      if (!idToken && !accessToken) {
        fail(new Error('No se recibieron tokens de Google desde la aplicación.'));
        return;
      }

      cleanup();

      const credential = GoogleAuthProvider.credential(idToken, accessToken);
      signInWithCredential(auth, credential).then(resolve, reject);
    };

    cancelPendingNativeAuth = (reason: Error) => {
      fail(reason);
    };

    window.__UNILIFE_NATIVE_AUTH_RESULT__ = handleNativeResult;

    try {
      bridge.startGoogleSignIn(expectedState);
    } catch (err) {
      fail(err);
    }
  });
}
