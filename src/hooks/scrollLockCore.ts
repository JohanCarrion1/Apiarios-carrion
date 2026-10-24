

let locks = 0;

type Snapshot = {
  scrollY: number;
  htmlOverflow: string;
  htmlScrollBehavior: string;
  bodyOverflow: string;
  bodyPaddingRight: string;
};

/** Estado capturado ANTES del primer lock. null = no hay bloqueo activo. */
let snapshot: Snapshot | null = null;

export function scrollLocksActivos(): number {
  return locks;
}

export function adquirirScrollLock(): () => void {
  const html = document.documentElement;
  const body = document.body;

  if (locks === 0) {
    snapshot = {
      // Posición en la que debe congelarse (y a la que debe volver).
      scrollY: window.scrollY,
      htmlOverflow: html.style.overflow,
      htmlScrollBehavior: html.style.scrollBehavior,
      bodyOverflow: body.style.overflow,
      bodyPaddingRight: body.style.paddingRight,
    };

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';

    const gutter = window.innerWidth - html.clientWidth;
    if (gutter > 0) {
      body.style.paddingRight = `${gutter}px`;
    }
  }

  locks += 1;

  return () => {
    if (locks === 0) return;
    locks -= 1;

    // Sigue habiendo otro componente con el bloqueo: no restaurar nada.
    if (locks > 0) return;

    const prev = snapshot;
    snapshot = null;
    if (!prev) return;

    html.style.overflow = prev.htmlOverflow;
    html.style.scrollBehavior = prev.htmlScrollBehavior;
    body.style.overflow = prev.bodyOverflow;
    body.style.paddingRight = prev.bodyPaddingRight;

    html.style.scrollBehavior = 'auto';
    window.scrollTo(0, prev.scrollY);
    html.style.scrollBehavior = prev.htmlScrollBehavior || '';
  };
}

export function barrerLockesHuerfanos(): void {
  if (locks > 0) return;
  document.documentElement.style.overflow = '';
  document.body.style.overflow = '';
  document.body.style.paddingRight = '';
}
