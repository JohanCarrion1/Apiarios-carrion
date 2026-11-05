import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { isEmailAdmin } from '../lib/adminAccess';
import { supabase, supabaseConfigurado, loginSupabaseGoogle, loginSupabaseCorreo, registrarSupabaseCorreo, cerrarSesionSupabase } from '../lib/supabaseCliente';
import { USA_SUPABASE, cambiarBackend } from '../lib/backend';
import { migrarFotosASupabase } from '../services/migrarFotos';
import { descargarRespaldoFirebase, migrarASupabase, migrarTodosASupabase, type ResumenMigracion } from '../services/migrarASupabase';

export default function MigracionSupabase() {
  const { user } = useAuth();
  const esAdmin = !!user && isEmailAdmin(user.email);
  const [correoSupabase, setCorreoSupabase] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [resumen, setResumen] = useState<ResumenMigracion | null>(null);
  const [clave, setClave] = useState('');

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

  if (USA_SUPABASE) {
    return (
      <div className="space-y-3 rounded-lg border border-line bg-ink/50 p-4">
        <div className="text-sm font-semibold text-cream">Base de datos: Supabase</div>
        <p className="text-xs text-cream/60">
          Este dispositivo usa Supabase. Cajas trampa, pedidos, polinización, cotizaciones y tienda siguen en Firebase y aún no funcionan aquí.
        </p>
        <button type="button" className="w-full rounded-lg border border-line p-3 text-sm text-cream" onClick={() => cambiarBackend('firebase')}>
          Volver a Firebase en este dispositivo
        </button>
      </div>
    );
  }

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
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-sage">2. Conectado a Supabase como {correoSupabase}</p>
          <button type="button" className="rounded-lg border border-line px-2 py-1 text-xs text-cream" onClick={() => void cerrarSesionSupabase()}>
            Desconectar
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <motion.button whileTap={{ scale: 0.98 }} disabled={ocupado} className={`${botonBase} border-line text-cream hover:bg-ink/70`}
            onClick={() => ejecutar(loginSupabaseGoogle)}>
            2. Conectar con Supabase (Google)
          </motion.button>
          {user.email && (
            <div className="space-y-2 rounded-lg border border-line p-3">
              <p className="text-xs text-cream/60">O con correo y contraseña ({user.email}). Usa una contraseña nueva para Supabase.</p>
              <input
                type="password"
                value={clave}
                onChange={(e) => setClave(e.target.value)}
                placeholder="Contraseña (mínimo 6 caracteres)"
                autoComplete="new-password"
                className="w-full rounded-lg border border-line bg-ink px-3 py-2 text-sm text-cream"
              />
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={ocupado || clave.length < 6} className="rounded-lg border border-line py-2 text-xs text-cream disabled:opacity-50"
                  onClick={() => ejecutar(async () => { await loginSupabaseCorreo(user.email as string, clave); setMensaje('Conectado.'); })}>
                  Entrar
                </button>
                <button type="button" disabled={ocupado || clave.length < 6} className="rounded-lg border border-line py-2 text-xs text-cream disabled:opacity-50"
                  onClick={() => ejecutar(async () => { await registrarSupabaseCorreo(user.email as string, clave); setMensaje('Cuenta creada. Si no te conecta sola, pídele a Claude que la confirme y toca Entrar.'); })}>
                  Crear cuenta
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <motion.button whileTap={{ scale: 0.98 }} disabled={ocupado || !correoSupabase} className={`${botonBase} border-sage bg-sage/20 text-sage hover:bg-sage/30`}
        onClick={() => ejecutar(async () => { const r = await migrarASupabase(user.uid, esAdmin, setMensaje, user.email); setResumen(r); setMensaje('Listo: datos copiados y verificados.'); })}>
        3. Copiar mis datos a Supabase
      </motion.button>

      {esAdmin && (
        <motion.button whileTap={{ scale: 0.98 }} disabled={ocupado || !correoSupabase} className={`${botonBase} border-sage bg-sage/20 text-sage hover:bg-sage/30`}
          onClick={() => ejecutar(async () => {
            const r = await migrarTodosASupabase(user.uid, user.email as string, setMensaje);
            setMensaje(`Listo: ${r.copiados.map((c) => `${c.correo} (${c.userData} ajustes, ${c.apiarioData} listas, ${c.docs} docs)`).join(' · ')}${r.sinCuenta.length ? `. Sin cuenta en Supabase todavía: ${r.sinCuenta.join(', ')}` : ''}`);
          })}>
          Migrar TODO (todas las cuentas, incluida la demo)
        </motion.button>
      )}
      <motion.button whileTap={{ scale: 0.98 }} disabled={ocupado || !correoSupabase} className={`${botonBase} border-sage bg-sage/20 text-sage hover:bg-sage/30`}
        onClick={() => ejecutar(async () => {
          const r = await migrarFotosASupabase(setMensaje);
          setMensaje(`Fotos: ${r.copiadas} de ${r.encontradas} copiadas a Supabase, ${r.filasActualizadas} listas actualizadas.${r.fallidas.length ? ` Fallaron ${r.fallidas.length}: ${r.fallidas.slice(0, 3).join('; ')}` : ''}`);
        })}>
        Pasar fotos a Supabase Storage
      </motion.button>
      <button type="button" disabled={!correoSupabase} className="w-full rounded-lg border border-line p-3 text-sm text-cream disabled:opacity-50" onClick={() => cambiarBackend('supabase')}>
        4. Usar Supabase en este dispositivo
      </button>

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
