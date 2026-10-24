import { useLayoutEffect, useState, type ReactNode } from 'react';
import { useAuth } from '../context/AuthContext';
import { getHydrationPromise, getUserFieldsPromise } from '../services/firestoreSync';
import { loadApiaries, loadData } from '../utils/storage';
import LoadingHint from './LoadingHint';

/** Máximo que la puerta de datos bloquea antes de entrar con la caché local. */
const HYDRATION_GATE_MAX_MS = 8000;

interface DataHydrationGateProps {
  children: ReactNode;

  mode?: 'block' | 'progressive' | 'idle';
}

const hasLocalCache = (userId: string): boolean => {
  const apiaries = loadApiaries(userId) as any[];
  const ids = apiaries.filter((a) => a && a.id).map((a) => String(a.id));
  if (ids.length === 0) return false;

  return ids.some((id) => loadData<any[]>('hives', [], { userId, apiaryId: id }).length > 0);
};

export default function DataHydrationGate({
  children,
  mode = 'block',
}: DataHydrationGateProps) {
  const { user } = useAuth();
  const [ready, setReady] = useState(!user);

  useLayoutEffect(() => {
    let alive = true;
    if (!user) {
      setReady(true);
      return;
    }
    if (mode === 'idle') {
      // No bloquea: hidrata por detrás, la sección ya puede pintar.
      void getHydrationPromise(user.uid).catch(() => undefined);
      setReady(true);
      return;
    }

    const hidratacionCompleta = getHydrationPromise(user.uid).catch(() => undefined);

    const puedePintarConCaché = mode === 'progressive' && hasLocalCache(user.uid);
    setReady(false);
    const espera = puedePintarConCaché
      ? getUserFieldsPromise(user.uid).catch(() => undefined)
      : hidratacionCompleta;

    const abrir = () => {
      if (alive) setReady(true);
    };
    const tope = window.setTimeout(() => {
      console.warn('[GATE] La hidratación tardó demasiado; se continúa con la caché local');
      abrir();
    }, HYDRATION_GATE_MAX_MS);
    void espera.then(() => {
      window.clearTimeout(tope);
      abrir();
    });

    return () => {
      alive = false;
      window.clearTimeout(tope);
    };
  }, [user?.uid, mode]);

  if (!ready) {
    return <LoadingHint />;
  }
  return <>{children}</>;
}
