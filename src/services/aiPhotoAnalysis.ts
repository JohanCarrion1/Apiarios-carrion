// ============================================================
// ANÁLISIS AUTOMÁTICO DE FOTOS CON IA
// ============================================================
// Se lanza en segundo plano tras cada registro con fotos (inspección de colmena o
// núcleo, inspección de fecundador, fotos de un lote de cría). La IA revisa las
// imágenes junto con los datos registrados y devuelve hallazgos estructurados; los de
// severidad alta o media generan una notificación en la campanita.
// Usa el mismo proxy (`/api/gemini`) y los mismos reintentos que el chat.
// ============================================================
import { ejecutarConsulta, type ImagenAdjunta } from './aiAssistant';
import { ASISTENTE_NOMBRE } from '../utils/asistente';
import type { AnalisisFotos, HallazgoIA, SeveridadHallazgo } from '../types/aiAnalysis';
import { analisisAutoDisponible, registrarAnalisisAuto } from './aiUsage';
import { emitAiAlert } from '../lib/aiAlertBus';

/** Máximo de fotos por análisis: suficiente para ver la colonia sin disparar el peso. */
export const MAX_FOTOS_ANALISIS = 4;

const SYSTEM_PROMPT = `Eres ${ASISTENTE_NOMBRE}, el asistente de Apiarios Carrión (apicultura de altura, Andes peruanos, ~3000 msnm). Revisas fotos que el apicultor tomó al registrar una inspección o un lote de cría y avisas SOLO de lo que realmente se ve.

Qué buscar: ausencia de reina o huevos/larvas jóvenes (cría muy salteada o zanganera), signos de loque americana o europea (opérculos hundidos, perforados o grasosos, larvas amarillentas o marrones, cría con aspecto filante), cría yesificada o sacciforme, varroa visible, abejas con alas deformes, cera polillada o con huevos de polilla, pillaje, enjambrazón (muchas realeras), reservas escasas o ausentes, humedad y moho, hormigas u otras plagas, cuadros dañados, celdas reales mal formadas o abiertas (lotes de cría), poca población para la capacidad de la caja.

Reglas:
- Describe lo que se ve, no lo que imaginas. Si la foto es borrosa, oscura o no muestra panal/abejas, dilo en el resumen y no inventes hallazgos.
- Cruza las fotos con los datos registrados que se te dan (cuadros, cría, miel, varroa, reina): señala contradicciones evidentes.
- severidad "alta": riesgo sanitario serio o colonia en peligro (sospecha de loque, sin reina, plaga fuerte). "media": algo que conviene revisar o tratar pronto. "baja": observación menor.
- No repitas datos que el apicultor ya registró salvo para contrastarlos. Máximo 4 hallazgos, los más importantes primero. Si todo se ve bien, devuelve una lista vacía.

Responde SOLO con un JSON válido, sin texto extra ni bloques de código, con esta forma exacta:
{"resumen":"1-2 frases de lo que se ve","hallazgos":[{"severidad":"alta|media|baja","titulo":"máx 8 palabras","detalle":"qué ves y qué hacer, máx 2 frases"}]}`;

const SEVERIDADES: SeveridadHallazgo[] = ['alta', 'media', 'baja'];

/** Interpreta la respuesta del modelo. Tolera bloques ```json y texto alrededor. */
export function interpretarAnalisis(texto: string, fotos: number, ahora: Date = new Date()): AnalisisFotos | null {
  const limpio = String(texto ?? '').replace(/```(?:json)?/gi, '').trim();
  const ini = limpio.indexOf('{');
  const fin = limpio.lastIndexOf('}');
  if (ini < 0 || fin <= ini) return null;
  let crudo: unknown;
  try {
    crudo = JSON.parse(limpio.slice(ini, fin + 1));
  } catch {
    return null;
  }
  if (!crudo || typeof crudo !== 'object') return null;
  const o = crudo as { resumen?: unknown; hallazgos?: unknown };
  const hallazgos: HallazgoIA[] = (Array.isArray(o.hallazgos) ? o.hallazgos : [])
    .map((h): HallazgoIA | null => {
      if (!h || typeof h !== 'object') return null;
      const x = h as { severidad?: unknown; titulo?: unknown; detalle?: unknown };
      const sev = String(x.severidad ?? '').toLowerCase() as SeveridadHallazgo;
      const titulo = String(x.titulo ?? '').trim();
      if (!titulo) return null;
      return {
        severidad: SEVERIDADES.includes(sev) ? sev : 'baja',
        titulo: titulo.slice(0, 90),
        detalle: String(x.detalle ?? '').trim().slice(0, 400),
      };
    })
    .filter((h): h is HallazgoIA => h !== null)
    .sort((a, b) => SEVERIDADES.indexOf(a.severidad) - SEVERIDADES.indexOf(b.severidad))
    .slice(0, 4);
  return {
    resumen: String(o.resumen ?? '').trim().slice(0, 400),
    hallazgos,
    fecha: ahora.toISOString(),
    fotos,
  };
}

/** Hallazgos que merecen notificación (alta o media). */
export const hallazgosParaAvisar = (a: AnalisisFotos | null | undefined): HallazgoIA[] =>
  (a?.hallazgos ?? []).filter((h) => h.severidad === 'alta' || h.severidad === 'media');

export interface AnalisisParams {
  /** Usuario, para el tope diario. */
  userId: string;
  /** Qué se analiza, p. ej. "Colmena C-12", "Núcleo N-03", "Fecundador F-02", "Lote de cría N92LRP". */
  sujeto: string;
  /** Datos registrados que ayudan a interpretar las fotos. */
  contexto: string;
  /** URLs (Cloudinary) o data URLs. */
  fotos: string[];
}

/** Analiza las fotos. Devuelve null si no hay fotos, se alcanzó el tope diario o la IA no respondió. */
export async function analizarFotos(p: AnalisisParams): Promise<AnalisisFotos | null> {
  const fotos = p.fotos.filter(Boolean).slice(-MAX_FOTOS_ANALISIS);
  if (fotos.length === 0) return null;
  if (!analisisAutoDisponible(p.userId)) return null;
  registrarAnalisisAuto(p.userId);
  const imagenes: ImagenAdjunta[] = fotos.map((url) => ({ url }));
  try {
    const texto = await ejecutarConsulta(
      SYSTEM_PROMPT,
      [{ rol: 'user', texto: `${p.sujeto}\n${p.contexto}\nAnaliza las ${fotos.length} foto(s) adjuntas.`, imagenes }],
      { json: true, temperatura: 0.2 }
    );
    return interpretarAnalisis(texto, fotos.length);
  } catch (err) {
    console.warn('[IA] No se pudo analizar las fotos:', err);
    return null;
  }
}

/** Emite una notificación por el hallazgo más grave (si lo hay). */
export function avisarHallazgos(
  idBase: string,
  sujeto: string,
  analisis: AnalisisFotos | null | undefined,
  unidadId?: string
): boolean {
  const importantes = hallazgosParaAvisar(analisis);
  if (importantes.length === 0) return false;
  const top = importantes[0];
  const extra = importantes.length > 1 ? ` (+${importantes.length - 1} más)` : '';
  emitAiAlert({
    id: `ia_${idBase}`,
    titulo: `IA en ${sujeto}: ${top.titulo}${extra}`,
    descripcion: top.detalle || analisis?.resumen || 'Revisa las fotos del último registro.',
    unidadId,
    severidad: top.severidad === 'alta' ? 'alta' : 'media',
  });
  return true;
}
