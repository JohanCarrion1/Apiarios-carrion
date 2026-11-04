import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { isEmailAdmin } from '../lib/adminAccess';
import { supabase, supabaseConfigurado, loginSupabaseGoogle } from '../lib/supabaseCliente';
import { descargarRespaldoFirebase, migrarASupabase, type ResumenMigracion } from '../services/migrarASupabase';

export default function MigracionSupabase() {
  const { user } = useAuth();
  const esAdmin = !!user && isEmailAdmin(user.email);
  const [correoSupabase, setCorreoSupabase] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [resumen, setResumen] = useState<ResumenMigracion | null>(null);

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setCorreoSupabase(data.session?.user.email ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setCorreoSupabase(s?.user.email ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!supabaseConfigurado || !user) return null;

  const ejecutar = async (fn: () => Promise<void>) => {
    setOcupado(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo falló');
    } finally {
      setOcupado(false);
    }
  };

  const botonBase = 'w-full rounded-lg border p-4 font-medium transition-colors disabled:opacity-60';

  return (
    <div className="space-y-3 rounded-lg border border-line bg-ink/50 p-4">
      <div>
        <div className="text-sm font-semibold text-cream">Migrar a Supabase</div>
        <p className="mt-1 text-xs text-cream/60">
          Copia tus datos de Firebase a Supabase. No borra nada en Firebase y se puede repetir las veces que quieras.
        </p>
      </div>

      <motion.button whileTap={{ scale: 0.98 }} disabled={ocupado} className={`${botonBase} border-line text-cream hover:bg-ink/70`}
        onClick={() => ejecutar(async () => { setMensaje('Preparando respaldo…'); await descargarRespaldoFirebase(user.uid, esAdmin); setMensaje('Respaldo descargado.'); })}>
        1. Descargar respaldo de Firebase
      </motion.button>

      {correoSupabase ? (
        <p className="text-xs text-sage">2. Conectado a Supabase como {correoSupabase}</p>
      ) : (
        <motion.button whileTap={{ scale: 0.98 }} disabled={ocupado} className={`${botonBase} border-line text-cream hover:bg-ink/70`}
          onClick={() => ejecutar(loginSupabaseGoogle)}>
          2. Conectar con Supabase (Google)
        </motion.button>
      )}

      <motion.button whileTap={{ scale: 0.98 }} disabled={ocupado || !correoSupabase} className={`${botonBase} border-sage bg-sage/20 text-sage hover:bg-sage/30`}
        onClick={() => ejecutar(async () => { const r = await migrarASupabase(user.uid, esAdmin, setMensaje); setResumen(r); setMensaje('Listo: datos copiados y verificados.'); })}>
        3. Copiar mis datos a Supabase
      </motion.button>

      {mensaje && <p className="text-xs text-cream/80">{mensaje}</p>}
      {error && <p className="text-xs text-coral">{error}</p>}
      {resumen && (
        <p className="text-xs text-cream/60">
          En Supabase: {resumen.userData} ajustes/listas, {resumen.apiarioData} listas de apiarios y {Object.entries(resumen.appDocs).map(([k, v]) => `${v} de ${k}`).join(', ') || '0 documentos sueltos'}.
        </p>
      )}
    </div>
  );
}
