import type { FirebaseApp } from 'firebase/app';
import type { Auth, GoogleAuthProvider, TwitterAuthProvider } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import type { FirebaseStorage } from 'firebase/storage';
import { USA_SUPABASE } from './backend';
import { authCompat } from './authSupabaseShim';

const app: FirebaseApp | null = null;
const auth: Auth | null = null;
const db: Firestore | null = null;
const storage: FirebaseStorage | null = null;
const googleProvider: GoogleAuthProvider | null = null;
const twitterProvider: TwitterAuthProvider | null = null;

const authActivo: Auth | null = USA_SUPABASE ? (authCompat as unknown as Auth) : auth;

export { app, authActivo as auth, db, storage, googleProvider, twitterProvider };

export const isFirebaseAvailable = (): boolean => {
  return authActivo !== null;
};

export const translateFirebaseError = (errorCode: string): string => {
  const errorMap: Record<string, string> = {
    'auth/email-already-in-use': 'Este email ya está registrado',
    'auth/wrong-password': 'Contraseña incorrecta',
    'auth/user-not-found': 'No existe cuenta con este email',
    'auth/invalid-email': 'Email no válido',
    'auth/popup-closed-by-user': 'Inicio de sesión cancelado',
    'auth/network-request-failed': 'Error de conexión. Verifica tu internet',
    'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres',
    'auth/invalid-credential': 'Credenciales inválidas',
    'auth/too-many-requests': 'Demasiados intentos. Intenta más tarde',
    'auth/account-exists-with-different-credential': 'Ya existe una cuenta con este email usando otro método de inicio de sesión',
    'auth/unauthorized-domain': 'Este dominio no está autorizado en Firebase (Authentication → Configuración → Dominios autorizados)',
    'auth/popup-blocked': 'El navegador bloqueó la ventana de inicio de sesión. Permite las ventanas emergentes e inténtalo otra vez',
    'auth/operation-not-supported-in-this-environment': 'Este navegador no admite el inicio de sesión con ventana emergente. Abre la app en Chrome',
    'auth/web-storage-unsupported': 'El navegador bloquea el almacenamiento necesario para iniciar sesión. Revisa que las cookies no estén bloqueadas',
  };

  if (errorMap[errorCode]) return errorMap[errorCode];
  if (isApiKeyError(errorCode)) return API_KEY_MESSAGE;
  return `Error de autenticación. Intenta de nuevo${errorCode ? ` (${errorCode})` : ''}`;
};

const isApiKeyError = (code: string): boolean =>
  /api-key|app-not-authorized/.test(code || '');
const API_KEY_MESSAGE =
  'La app instalada usa una versión vieja con una clave de Firebase que ya no es válida. Ciérrala del todo y ábrela 2 veces para que se actualice; si sigue igual, desinstálala y vuelve a instalarla';

export const translateTwitterError = (errorCode: string): string => {
  const twitterErrorMap: Record<string, string> = {
    'auth/popup-closed-by-user': 'Inicio de sesión cancelado.',
    'auth/account-exists-with-different-credential':
      'Ya existe una cuenta con este correo usando otro método.',
    'auth/network-request-failed': 'Error de conexión. Revisa tu internet.',
    'auth/unauthorized-domain': 'Este dominio no está autorizado en Firebase.',
    'auth/popup-blocked': 'El navegador bloqueó la ventana de inicio de sesión. Permite las ventanas emergentes.',
  };

  if (twitterErrorMap[errorCode]) return twitterErrorMap[errorCode];
  if (isApiKeyError(errorCode)) return API_KEY_MESSAGE;
  return `Error al iniciar sesión con X. Intenta más tarde${errorCode ? ` (${errorCode})` : ''}.`;
};
