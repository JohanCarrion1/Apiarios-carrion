import { useState } from 'react';
import type { ProveedorIAId } from '../services/aiAssistant';

/** Insignias propias de cada IA (monograma sobre degradado). */
const INSIGNIAS: Record<ProveedorIAId, { de: string; a: string; texto: string }> = {
  equipo: { de: '#ffb22e', a: '#f0780a', texto: '' },
  gemini: { de: '#4f8bff', a: '#9a6bff', texto: 'G' },
  'nemotron-ultra': { de: '#8fd13d', a: '#3f8f1d', texto: 'U' },
  'nemotron-vl': { de: '#8fd13d', a: '#2f7d4a', texto: 'VL' },
  'nemotron-lightning': { de: '#c8e63a', a: '#5aa41f', texto: '' },
  mimo: { de: '#ff8a3d', a: '#e8501a', texto: 'M' },
};

/**
 * Icono de una IA. Si existe un logo oficial en /public/ia/{id}.svg (o .png) se usa ese;
 * si no, se muestra la insignia propia.
 */
export default function IaIcono({ id, tam = 20 }: { id: ProveedorIAId; tam?: number }) {
  // En equipo: emoji de equipo (apretón de manos).
  if (id === 'equipo') {
    return (
      <span aria-hidden className="inline-flex shrink-0 items-center justify-center leading-none" style={{ width: tam, height: tam, fontSize: tam * 0.95 }}>
        🤝
      </span>
    );
  }
  const [logo, setLogo] = useState<'svg' | 'png' | null>(null);
  const [probar, setProbar] = useState<'svg' | 'png' | 'ninguno'>('svg');
  const ins = INSIGNIAS[id] ?? INSIGNIAS.gemini;
  const grad = `ia-grad-${id}`;

  const insignia = (
    <svg width={tam} height={tam} viewBox="0 0 24 24" aria-hidden className="shrink-0">
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={ins.de} />
          <stop offset="1" stopColor={ins.a} />
        </linearGradient>
      </defs>
      <rect x="0.5" y="0.5" width="23" height="23" rx="7" fill={`url(#${grad})`} />
      <rect x="0.5" y="0.5" width="23" height="11" rx="7" fill="#fff" opacity="0.14" />
      {id === 'equipo' && (
        <g fill="none" stroke="#2a1700" strokeWidth="1.6">
          <circle cx="9" cy="10" r="4.2" />
          <circle cx="15" cy="10" r="4.2" />
          <circle cx="12" cy="15" r="4.2" />
        </g>
      )}
      {id === 'nemotron-lightning' && <path d="M13.5 3.5 6.5 13h4.4l-1.4 7.5L17.5 10.8h-4.6z" fill="#143300" />}
      {ins.texto && (
        <text
          x="12"
          y={ins.texto.length > 1 ? 15.6 : 16.4}
          textAnchor="middle"
          fontSize={ins.texto.length > 1 ? 10 : 13}
          fontWeight="800"
          fontFamily="system-ui, sans-serif"
          fill="#ffffff"
        >
          {ins.texto}
        </text>
      )}
    </svg>
  );

  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: tam, height: tam }} aria-hidden>
      {logo === null && insignia}
      {probar !== 'ninguno' && (
        <img
          src={`/ia/${id}.${probar}`}
          alt=""
          width={tam}
          height={tam}
          onLoad={() => setLogo(probar)}
          onError={() => setProbar(probar === 'svg' ? 'png' : 'ninguno')}
          className={logo === null ? 'absolute h-0 w-0 opacity-0' : 'h-full w-full object-contain'}
        />
      )}
    </span>
  );
}
