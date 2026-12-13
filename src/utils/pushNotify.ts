

export const isPushSupported = (): boolean =>
  typeof window !== 'undefined' && 'Notification' in window;

export const getPushPermission = (): NotificationPermission =>
  isPushSupported() ? Notification.permission : 'denied';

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
    // Android usa la transparencia del badge como máscara en la barra de estado.
    badge: '/notification-badge.png',
  };
  try {
    const registration = await navigator.serviceWorker?.ready;
    if (registration && registration.showNotification) {
      await registration.showNotification(title, options);
      return;
    }
  } catch {
  }
  try {
    new Notification(title, options);
  } catch {
  }
};
