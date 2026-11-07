import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { auth, type Usuario } from '../lib/authSupabaseShim';
import { getCurrentUserId, migrateOldData } from '../utils/storage';
import { clearAllLastViews } from '../utils/lastView';
import { setupAdminAccess } from '../lib/adminAccess';
import { ensureUserProfile } from '../services/profileService';
import { enableCloudSync, getHydrationPromise } from '../services/cloudSync';
import { supabaseConfigurado, loginSupabaseGoogle, loginSupabaseCorreo, registrarSupabaseCorreo, cerrarSesionSupabase } from '../lib/supabaseCliente';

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
  user: Usuario | null;
  loading: boolean;
  error: string | null;
  authAvailable: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Usuario | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const authAvailable = supabaseConfigurado;

  useEffect(() => {
    if (import.meta.env.DEV) console.log('🟡 [AUTH] useEffect de onAuthStateChanged montado');

    if (!authAvailable) {
      setLoading(false);
      return;
    }

    const unsubscribe = auth.onAuthStateChanged((user) => {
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

          seguro('enableCloudSync', () => enableCloudSync());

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
    try {
      setError(null);
      await loginSupabaseCorreo(email, password);
    } catch (e) {
      const m = errorSupabase(e);
      setError(m);
      throw new Error(m);
    }
  };

  const register = async (email: string, password: string) => {
    try {
      setError(null);
      await registrarSupabaseCorreo(email, password);
    } catch (e) {
      const m = errorSupabase(e);
      setError(m);
      throw new Error(m);
    }
  };

  const loginWithGoogle = async () => {
    try {
      setError(null);
      await loginSupabaseGoogle();
    } catch (e) {
      const m = errorSupabase(e);
      setError(m);
      throw new Error(m);
    }
  };

  const logout = async () => {
    const uid = user?.uid;
    await cerrarSesionSupabase();
    if (uid) clearAllLastViews(uid);
  };

  const clearError = () => setError(null);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        authAvailable,
        login,
        register,
        loginWithGoogle,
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
