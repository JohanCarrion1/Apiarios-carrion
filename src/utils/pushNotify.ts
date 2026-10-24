

export const isPushSupported = (): boolean =>
  typeof window !== 'undefined' && 'Notification' in window;

export const getPushPermission = (): NotificationPermission =>
  isPushSupported() ? Notification.permission : 'denied';

/** Pide permiso. Debe llamarse desde un gesto del usuario (clic). */
export const requestPushPermission = async (): Promise<NotificationPermission> => {
  if (!isPushSupported()) return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
};

export interface LocalPush {
  title: string;
  body?: string;
  tag?: string;
}

export const showLocalPush = async ({ title, body, tag }: LocalPush): Promise<void> => {
  if (!isPushSupported() || Notification.permission !== 'granted') return;
  const options: NotificationOptions = {
    body: body || '',
    tag,
    icon: '/icon-192x192.png',
    badge: '/icon-192x192.png',
  };
  try {
    const registration = await navigator.serviceWorker?.ready;
    if (registration && registration.showNotification) {
      await registration.showNotification(title, options);
      return;
    }
  } catch {
    /* sin SW se intenta con el constructor */
  }
  try {
    new Notification(title, options);
  } catch {
    /* navegador que lo prohíbe (p.ej. iOS sin instalar): se ignora */
  }
};
