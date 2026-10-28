export type PerfTier = 'low' | 'mid' | 'high';

let cache: PerfTier | null = null;

export function perfTier(): PerfTier {
  if (cache) return cache;
  if (typeof navigator === 'undefined') return (cache = 'mid');
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  const mem = nav.deviceMemory;
  const cores = nav.hardwareConcurrency || 4;
  const saveData = !!nav.connection?.saveData || /(^|-)2g$/.test(nav.connection?.effectiveType ?? '');
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (saveData || reduce || (mem !== undefined && mem <= 2) || cores <= 4) cache = 'low';
  else if ((mem !== undefined && mem <= 4) || cores <= 6) cache = 'mid';
  else cache = 'high';

  try { document.documentElement.dataset.perf = cache; } catch { void 0; }
  return cache;
}
