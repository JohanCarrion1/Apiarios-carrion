/** Resultado del análisis automático de las fotos de un registro (inspección, fecundador, lote). */
export type SeveridadHallazgo = 'alta' | 'media' | 'baja';

export interface HallazgoIA {
  severidad: SeveridadHallazgo;
  titulo: string;
  detalle: string;
}

export interface AnalisisFotos {
  /** Qué se ve en las fotos, en una o dos frases. */
  resumen: string;
  hallazgos: HallazgoIA[];
  /** ISO del momento del análisis. */
  fecha: string;
  /** Cuántas fotos se analizaron. */
  fotos: number;
}
