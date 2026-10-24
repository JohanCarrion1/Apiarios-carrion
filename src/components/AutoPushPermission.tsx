import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import {
  getPushPermission,
  isPushSupported,
  requestPushPermission,
  showLocalPush,
} from '../utils/pushNotify';

export default function AutoPushPermission() {
  const { user } = useAuth();
  const { settings, updateSettings } = useSettings();

  useEffect(() => {
    if (!user || !isPushSupported() || getPushPermission() !== 'default') return;

    let done = false;
    const pedir = async () => {
      if (done) return;
      const perm = await requestPushPermission();

      if (perm === 'default') return;
      done = true;
      cleanup();
      if (perm === 'granted') {
        updateSettings({ notifications: { ...settings.notifications, delivery: 'push' } });
        void showLocalPush({
          title: 'Avisos activados 🐝',
          body: 'Te avisaremos de inspecciones, cría de reinas y alertas.',
          tag: 'avisos-activados',
        });
      }
    };

    const onTap = () => void pedir();
    const cleanup = () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', onTap);
    };
    const timer = window.setTimeout(() => void pedir(), 2500);
    window.addEventListener('pointerdown', onTap);
    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  return null;
}
