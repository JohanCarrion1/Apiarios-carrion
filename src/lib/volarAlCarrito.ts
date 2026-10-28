export function volarAlCarrito(origen: Element | null): void {
  if (!origen || typeof document === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  let imagen: HTMLImageElement | null = null;
  for (let el: Element | null = origen, i = 0; el && i < 8 && !imagen; el = el.parentElement, i++) {
    imagen = el.querySelector('img');
  }

  const desde = (imagen ?? origen).getBoundingClientRect();
  const destino = document.querySelector('[aria-label="Carrito"]')?.getBoundingClientRect();
  const tam = 56;
  const x0 = desde.left + desde.width / 2 - tam / 2;
  const y0 = desde.top + desde.height / 2 - tam / 2;
  const x1 = destino ? destino.left + 28 - tam / 2 : window.innerWidth - 60;
  const y1 = destino ? destino.top + destino.height / 2 - tam / 2 : window.innerHeight - 50;

  const vuelo = document.createElement('div');
  vuelo.setAttribute('aria-hidden', 'true');
  Object.assign(vuelo.style, {
    position: 'fixed',
    left: '0',
    top: '0',
    width: `${tam}px`,
    height: `${tam}px`,
    borderRadius: '9999px',
    zIndex: '9999',
    pointerEvents: 'none',
    overflow: 'hidden',
    background: '#ffa90a',
    border: '2px solid #ffa90a',
    boxShadow: '0 8px 24px rgba(0,0,0,.55)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '26px',
  } as Partial<CSSStyleDeclaration>);

  if (imagen?.currentSrc || imagen?.src) {
    const foto = document.createElement('img');
    foto.src = imagen.currentSrc || imagen.src;
    foto.alt = '';
    Object.assign(foto.style, { width: '100%', height: '100%', objectFit: 'cover' });
    vuelo.appendChild(foto);
  } else {
    vuelo.textContent = '🐝';
  }
  document.body.appendChild(vuelo);

  const ax = x1 - x0;
  const ay = y1 - y0;
  const anim = vuelo.animate(
    [
      { transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 1, offset: 0 },
      { transform: `translate(${x0 + ax * 0.45}px, ${y0 + ay * 0.45 - 70}px) scale(0.85)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${x1}px, ${y1}px) scale(0.25)`, opacity: 0.4, offset: 1 },
    ],
    { duration: 700, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'forwards' }
  );
  const fin = () => {
    vuelo.remove();
    const carrito = document.querySelector('[aria-label="Carrito"]');
    carrito?.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }],
      { duration: 280, easing: 'ease-out' }
    );
  };
  anim.onfinish = fin;
  anim.oncancel = () => vuelo.remove();
}
