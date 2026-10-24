import { useCallback, useLayoutEffect, useRef, useState } from 'react';

export function useHexGrid<T extends HTMLElement = HTMLDivElement>() {
  const elRef = useRef<T | null>(null);
  const [cols, setCols] = useState({ even: 6, odd: 5 });

  const measure = useCallback(() => {
    const el = elRef.current;
    if (!el) return;
    const cs = getComputedStyle(el);
    const inner = el.clientWidth - parseFloat(cs.paddingLeft || '0') - parseFloat(cs.paddingRight || '0');
    if (inner <= 0) return;

    const gap = inner < 520 ? 3 : inner < 1000 ? 6 : 5;
    const cap = inner < 760 ? 96 : 110;
    const target = inner >= 1000 ? 20 : inner >= 640 ? 12 : 6;
    const n = Math.max(3, Math.min(target, Math.floor((inner + gap) / (28 + gap))));
    const w = Math.min(cap, Math.floor(((inner - (n - 1) * gap) / n) * 100) / 100);

    el.style.setProperty('--hex-count', String(n));
    el.style.setProperty('--hex-gaps', String(n - 1));
    el.style.setProperty('--hex-gap', `${gap}px`);
    el.style.setProperty('--hex-w', `${w}px`);
    setCols((prev) => (prev.even === n ? prev : { even: n, odd: n - 1 }));
  }, []);

  const ref = useCallback(
    (node: T | null) => {
      elRef.current = node;
      if (node) measure();
    },
    [measure]
  );

  useLayoutEffect(() => {
    const el = elRef.current;
    if (!el) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  return { ref, cols };
}
