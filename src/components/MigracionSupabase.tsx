import { useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { migrarFotosASupabase } from '../services/migrarFotos';

export default function MigracionSupabase() {
  const { user } = useAuth();
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  if (!user) return null;

  const pasarFotos = async () => {
    setOcupado(true);
    setError('');
    try {
      const r = await migrarFotosASupabase(setMensaje);
      setMensaje(`Fotos: ${r.copiadas} de ${r.encontradas} copiadas, ${r.filasActualizadas} listas actualizadas.${r.fallidas.length ? ` Fallaron ${r.fallidas.length}: ${r.fallidas.slice(0, 3).join('; ')}` : ''}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Algo falló');
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-line bg-ink/50 p-4">
      <div className="text-sm font-semibold text-cream">Base de datos: Supabase</div>
      <p className="text-xs text-cream/60">Todos tus datos, fotos, pedidos y pagos usan Supabase.</p>
      <motion.button
        whileTap={{ scale: 0.98 }}
        disabled={ocupado}
        className="w-full rounded-lg border border-sage bg-sage/20 p-4 font-medium text-sage transition-colors hover:bg-sage/30 disabled:opacity-60"
        onClick={() => void pasarFotos()}
      >
        Pasar fotos antiguas (Cloudinary) a Supabase, incluidos los productos de la tienda
      </motion.button>
      {mensaje && <p className="text-xs text-cream/80">{mensaje}</p>}
      {error && <p className="text-xs text-coral">{error}</p>}
    </div>
  );
}
