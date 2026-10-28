export type SeveridadHallazgo = 'alta' | 'media' | 'baja';

export interface HallazgoIA {
  severidad: SeveridadHallazgo;
  titulo: string;
  detalle: string;
}

export interface AnalisisFotos {
  resumen: string;
  hallazgos: HallazgoIA[];
  fecha: string;
  fotos: number;
}
