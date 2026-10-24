import { useEffect } from 'react';
import { adquirirScrollLock } from './scrollLockCore';

export function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    return adquirirScrollLock();
  }, [active]);
}

export { scrollLocksActivos } from './scrollLockCore';
