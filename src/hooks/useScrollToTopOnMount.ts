

import { useLayoutEffect } from 'react';
import { barrerLockesHuerfanos } from './scrollLockCore';

export function useScrollToTopOnMount(): void {
  useLayoutEffect(() => {
    const html = document.documentElement;
    const scrollBehaviorPrevio = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';

    const alTope = () => window.scrollTo(0, 0);
    alTope();
    const raf = requestAnimationFrame(alTope);

    barrerLockesHuerfanos();

    const scrollRestorationPrevio =
      'scrollRestoration' in window.history ? window.history.scrollRestoration : null;
    if (scrollRestorationPrevio !== null) {
      window.history.scrollRestoration = 'manual';
    }

    return () => {
      cancelAnimationFrame(raf);
      html.style.scrollBehavior = scrollBehaviorPrevio;
      if (scrollRestorationPrevio !== null) {
        window.history.scrollRestoration = scrollRestorationPrevio;
      }
    };
  }, []);
}
