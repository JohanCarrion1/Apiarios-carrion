import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import {
  getPushPermission,
  isPushSupported,
  requestPushPermission,
  showLocalPush,
} from '../utils/pushNotify';

/**
 * Pide el permiso de notificaciones SOLA al entrar con sesión iniciada.
 *
 * - Android/escritorio: se lanza el aviso del sistema unos segundos después de
 *   entrar (para que no tape el arranque).
 * - iOS y navegadores que exigen un gesto: si el intento automático no llega a
 *   mostrar nada, se vuelve a intentar con el primer toque en la pantalla.
 * - Si el usuario dice que no (o ya había decidido antes), no se vuelve a
 *   insistir: el navegador lo recuerda.
 * Al aceptar se activa la entrega "push" de Ajustes y llega un aviso de prueba.
 */
export default function AutoPushPermission() {
  const { user } = useAuth();
  const { settings, updateSettings } = useSettings();

  useEffect(() => {
    if (!user || !isPushSupported() || getPushPermission() !== 'default') return;

    let done = false;
    const pedir = async () => {
      if (done) return;
      const perm = await requestPushPermission();
      // Sigue "default": el navegador no mostró nada (exige gesto). Se deja el
      // intento por toque pendiente.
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
