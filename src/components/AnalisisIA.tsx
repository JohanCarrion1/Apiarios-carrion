import type { AnalisisFotos, SeveridadHallazgo } from '../types/aiAnalysis';
import { useAuth } from '../context/AuthContext';
import { isEmailAdmin, useAdminList } from '../lib/adminAccess';

const COLOR: Record<SeveridadHallazgo, string> = { alta: '#f4552b', media: '#ffa90a', baja: '#93cc68' };
const ETIQUETA: Record<SeveridadHallazgo, string> = { alta: 'Urgente', media: 'Revisar', baja: 'Nota' };

export default function AnalisisIA({ analisis, titulo = 'Análisis de las fotos' }: { analisis?: AnalisisFotos | null; titulo?: string }) {
  const { user } = useAuth();
  useAdminList();
  if (!user || !isEmailAdmin(user.email)) return null;
  if (!analisis) return null;
  return (
    <div className="rounded-lg border border-honey/25 bg-honey/[0.05] p-3">
      <p className="mb-1 flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-honey">
        <span aria-hidden>🔍</span> {titulo}
        <span className="ml-auto normal-case tracking-normal text-[11px] text-husk">{analisis.fotos} foto{analisis.fotos === 1 ? '' : 's'}</span>
      </p>
      {analisis.resumen && <p className="text-sm leading-relaxed text-cream/90">{analisis.resumen}</p>}
      {analisis.hallazgos.length === 0 ? (
        <p className="mt-1 text-sm text-sage">No se vio nada preocupante.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {analisis.hallazgos.map((h, idx) => (
            <li key={idx} className="rounded-md border px-2.5 py-2" style={{ borderColor: `${COLOR[h.severidad]}55`, background: `${COLOR[h.severidad]}12` }}>
              <p className="flex items-center gap-2 text-sm font-semibold text-cream">
                <span className="rounded px-1.5 py-0.5 font-mono text-[10px] uppercase" style={{ color: COLOR[h.severidad], background: `${COLOR[h.severidad]}22` }}>{ETIQUETA[h.severidad]}</span>
                {h.titulo}
              </p>
              {h.detalle && <p className="mt-0.5 text-[13px] leading-snug text-husk">{h.detalle}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

