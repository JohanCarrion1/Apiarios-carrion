import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
  User,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider, twitterProvider, translateFirebaseError, translateTwitterError, isFirebaseAvailable } from '../lib/firebase';
import { getCurrentUserId, migrateOldData } from '../utils/storage';
import { clearAllLastViews } from '../utils/lastView';
import { isAllowedAdmin } from '../lib/adminSession';
import { setupAdminAccess } from '../lib/adminAccess';
import { ensureUserProfile } from '../services/profileService';
import { enableFirestoreSync, getHydrationPromise } from '../services/firestoreSync';
import { USA_SUPABASE } from '../lib/backend';
import { loginSupabaseGoogle, loginSupabaseCorreo, registrarSupabaseCorreo, cerrarSesionSupabase } from '../lib/supabaseCliente';

const errorSupabase = (e: unknown): string => {
  const m = e instanceof Error ? e.message : '';
  if (/invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos';
  if (/already registered|already been registered/i.test(m)) return 'Este email ya está registrado';
  if (/password should be at least/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres';
  if (/email not confirmed/i.test(m)) return 'Falta confirmar tu correo';
  if (/invalid/i.test(m) && /email/i.test(m)) return 'Email no válido';
  if (/network|fetch/i.test(m)) return 'Error de conexión. Verifica tu internet';
  return m || 'Error de autenticación. Intenta de nuevo';
};

interface AuthContextType {
  user: User | null;
  loading: boolean;
  error: string | null;
  firebaseAvailable: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginWithTwitter: () => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const firebaseAvailable = isFirebaseAvailable();

  useEffect(() => {
    if (import.meta.env.DEV) console.log('🟡 [AUTH] useEffect de onAuthStateChanged montado');

    if (!auth) {
      console.warn('⚠️ [AUTH] Firebase no está disponible, usando modo sin autenticación');
      setLoading(false);
      return;
    }

    const unsubscribe = (auth as unknown as { onAuthStateChanged: (cb: (u: User | null) => void) => () => void }).onAuthStateChanged((user) => {
      if (import.meta.env.DEV) console.log('🔐 [AUTH] onAuthStateChanged disparado:', user ? user.uid : 'null');
      if (import.meta.env.DEV) console.log('🔐 [AUTH] Actualizando estado user...');
      setUser(user);
      if (import.meta.env.DEV) console.log('🔐 [AUTH] Estado user actualizado');

      const seguro = (nombre: string, fn: () => void) => {
        try {
          fn();
        } catch (e) {
          console.error(`[AUTH] Falló ${nombre} durante el arranque:`, e);
        }
      };
      seguro('setupAdminAccess', () => setupAdminAccess(user ? { uid: user.uid, email: user.email } : null));

        if (user) {
          seguro('migrateOldData', () => migrateOldData());

          seguro('enableFirestoreSync', () => enableFirestoreSync());

          seguro('ensureUserProfile', () => { void ensureUserProfile(user); });

          seguro('getHydrationPromise', () => { void getHydrationPromise(user.uid); });
          if (import.meta.env.DEV) console.log('✅ [AUTH] UID establecido para usuario:', user.uid);
        } else {
        if (import.meta.env.DEV) console.log('🚪 [AUTH] Usuario cerró sesión');
      }

      if (import.meta.env.DEV) console.log('🔐 [AUTH] Actualizando loading a false...');
      setLoading(false);
      if (import.meta.env.DEV) console.log('🔐 [AUTH] Loading actualizado a false');
    });

    if (import.meta.env.DEV) console.log('🟡 [AUTH] Listener de onAuthStateChanged registrado');

    return () => {
      if (import.meta.env.DEV) console.log('🟡 [AUTH] useEffect limpiado, desuscribiendo listener');
      unsubscribe();
    };
  }, []);

  const login = async (email: string, password: string) => {
    if (import.meta.env.DEV) console.log('🟡 [AUTH] login() iniciado');
    if (USA_SUPABASE) {
      try {
        setError(null);
        await loginSupabaseCorreo(email, password);
        return;
      } catch (e) {
        const m = errorSupabase(e);
        setError(m);
        throw new Error(m);
      }
    }
    if (!auth) {
      const errorMsg = 'Firebase no está configurado. Por favor configura las variables de entorno.';
      setError(errorMsg);
      throw new Error(errorMsg);
    }
    try {
      setError(null);
      if (import.meta.env.DEV) console.log('🟡 [AUTH] Llamando a signInWithEmailAndPassword...');
      const result = await signInWithEmailAndPassword(auth, email, password);
      if (import.meta.env.DEV) console.log('✅ [AUTH] signInWithEmailAndPassword completado:', result.user.uid);
    } catch (error: any) {
      console.error('❌ [AUTH] Error en login:', error.code, error.message);
      const errorMessage = translateFirebaseError(error.code);
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  };

  const register = async (email: string, password: string) => {
    if (USA_SUPABASE) {
      try {
        setError(null);
        await registrarSupabaseCorreo(email, password);
        return;
      } catch (e) {
        const m = errorSupabase(e);
        setError(m);
        throw new Error(m);
      }
    }
    if (!auth) {
      const errorMsg = 'Firebase no está configurado. Por favor configura las variables de entorno.';
      setError(errorMsg);
      throw new Error(errorMsg);
    }
    try {
      setError(null);
      await createUserWithEmailAndPassword(auth, email, password);
    } catch (error: any) {
      const errorMessage = translateFirebaseError(error.code);
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  };

  const loginWithGoogle = async () => {
    if (USA_SUPABASE) {
      try {
        setError(null);
        await loginSupabaseGoogle();
        return;
      } catch (e) {
        const m = errorSupabase(e);
        setError(m);
        throw new Error(m);
      }
    }
    if (!auth || !googleProvider) {
      const errorMsg = 'Firebase no está configurado. Por favor configura las variables de entorno.';
      setError(errorMsg);
      throw new Error(errorMsg);
    }
    try {
      setError(null);
      if (import.meta.env.DEV) console.log('🔐 [AUTH] Intentando login con Google...');
      const result = await signInWithPopup(auth, googleProvider);
      const googleUser = result.user;
      if (import.meta.env.DEV) console.log('📧 [AUTH] Email del usuario:', googleUser.email);
      if (import.meta.env.DEV) console.log('✅ [AUTH] ¿Es admin?', isAllowedAdmin(googleUser.email));
      if (import.meta.env.DEV) console.log('🔐 [AUTH] Google login completado para:', googleUser.uid);
    } catch (error: any) {
      console.error('❌ [AUTH] Error en login con Google:', error.code, error.message);
      const errorMessage = translateFirebaseError(error.code);
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  };

  const loginWithTwitter = async () => {
    if (USA_SUPABASE) {
      const m = 'El inicio con X no está disponible en este modo';
      setError(m);
      throw new Error(m);
    }
    if (!auth || !twitterProvider) {
      const errorMsg = 'Firebase no está configurado. Por favor configura las variables de entorno.';
      setError(errorMsg);
      throw new Error(errorMsg);
    }
    try {
      setError(null);
      if (import.meta.env.DEV) console.log('🔐 [AUTH] Intentando login con X (Twitter)...');
      const result = await signInWithPopup(auth, twitterProvider);
      if (import.meta.env.DEV) console.log('🔐 [AUTH] Login con X completado para:', result.user.uid);
    } catch (error: any) {
      console.error('❌ [AUTH] Error en login con X:', error.code, error.message);
      const errorMessage = translateTwitterError(error.code);
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  };

  const logout = async () => {
    if (USA_SUPABASE) {
      const uid = user?.uid;
      await cerrarSesionSupabase();
      if (uid) clearAllLastViews(uid);
      return;
    }
    if (!auth) {
      const errorMsg = 'Firebase no está configurado.';
      setError(errorMsg);
      throw new Error(errorMsg);
    }
    try {
      setError(null);
      const uid = user?.uid;
      await signOut(auth);

      if (uid) clearAllLastViews(uid);
    } catch (error: any) {
      const errorMessage = translateFirebaseError(error.code);
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  };

  const clearError = () => setError(null);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        firebaseAvailable,
        login,
        register,
        loginWithGoogle,
        loginWithTwitter,
        logout,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
