import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { descargarFotoSupabase, rutaFotoSupabase } from '../lib/fotosSupabase';
import { esFotoLocalInspeccion, leerAdjuntoInspeccion } from '../services/inspectionPhotoStorage';

export function useFotoInspeccion(ref?: string): string | undefined {
  const { user } = useAuth();
  const [resultado, setResultado] = useState<{ ref: string; uid: string; url: string }>();
  const uid = user?.uid;
  const ruta = rutaFotoSupabase(ref);
  const local = Boolean(ref && esFotoLocalInspeccion(ref));

  useEffect(() => {
    if (!ref || !uid || (!local && !ruta)) return;
    const controller = new AbortController();
    let url: string | undefined;
    const cargar = async () => {
      if (local) return leerAdjuntoInspeccion(ref, uid);
      if (!ruta) return;
      const signal = controller.signal;
      try {
        return await descargarFotoSupabase(ruta, signal);
      } catch (error) {
        if (!/-thumb\.(?:webp|jpg)$/.test(ruta) || signal.aborted) throw error;
        return descargarFotoSupabase(ruta.replace(/-thumb\./, '.'), signal);
      }
    };
    const mostrar = () => void cargar().then((blob) => {
      if (controller.signal.aborted || !blob) return;
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(blob);
      setResultado({ ref, uid, url });
    }).catch(() => {});
    mostrar();
    window.addEventListener('online', mostrar);
    return () => {
      controller.abort();
      window.removeEventListener('online', mostrar);
      if (url) URL.revokeObjectURL(url);
    };
  }, [ref, uid, ruta, local]);

  if (!local && !ruta) return ref;
  return resultado && resultado.ref === ref && resultado.uid === uid ? resultado.url : undefined;
}
