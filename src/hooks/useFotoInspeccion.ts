import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { esFotoLocalInspeccion, leerAdjuntoInspeccion } from '../services/inspectionPhotoStorage';

export function useFotoInspeccion(ref?: string): string | undefined {
  const { user } = useAuth();
  const [resultado, setResultado] = useState<{ ref: string; uid: string; url: string }>();
  const uid = user?.uid;

  useEffect(() => {
    if (!ref || !uid || !esFotoLocalInspeccion(ref)) return;
    let activo = true;
    let url: string | undefined;
    void leerAdjuntoInspeccion(ref, uid).then((blob) => {
      if (!activo || !blob) return;
      url = URL.createObjectURL(blob);
      setResultado({ ref, uid, url });
    }).catch(() => {});
    return () => {
      activo = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [ref, uid]);

  if (!ref || !esFotoLocalInspeccion(ref)) return ref;
  return resultado?.ref === ref && resultado.uid === uid ? resultado.url : undefined;
}
