

export interface GeoLocation {
  lat: number;
  lng: number;
  address?: string;
  accuracy?: number;
  elevation?: number;
}

export interface GeolocationError {
  code: string;
  message: string;
}

const mensajeGps = (error: GeolocationPositionError): string => {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return 'Permiso de ubicación denegado. Activa la ubicación para este sitio en los ajustes del navegador y del teléfono.';
    case error.POSITION_UNAVAILABLE:
      return 'No se pudo obtener la ubicación. Activa el GPS del teléfono y vuelve a intentar.';
    case error.TIMEOUT:
      return 'Tiempo de espera agotado. Sal a un lugar abierto, o usa "Marcar en el mapa".';
    default:
      return 'Error al obtener la ubicación';
  }
};

const PRECISION_OBJETIVO_M = 15;
const PRECISION_MAXIMA_M = 300;
const ESPERA_MAXIMA_MS = 20000;

export function getCurrentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject({ code: 'NOT_SUPPORTED', message: 'Tu navegador no soporta geolocalización' });
      return;
    }
    let mejor: GeolocationPosition | null = null;
    let hecho = false;
    let watchId: number | null = null;
    let timer: number | null = null;

    const cerrar = () => {
      hecho = true;
      if (watchId != null) navigator.geolocation.clearWatch(watchId);
      if (timer != null) window.clearTimeout(timer);
    };
    const terminar = () => {
      if (hecho) return;
      cerrar();
      if (mejor && mejor.coords.accuracy <= PRECISION_MAXIMA_M) {
        resolve(mejor);
      } else if (mejor) {
        reject({
          code: 'LOW_ACCURACY',
          message: `Señal GPS débil (±${Math.round(mejor.coords.accuracy)} m). Sal a un lugar abierto, activa la ubicación precisa del teléfono y vuelve a intentar.`,
        });
      } else {
        reject({ code: 'TIMEOUT', message: mensajeGps({ code: 3, TIMEOUT: 3, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2 } as GeolocationPositionError) });
      }
    };

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (hecho) return;
        if (!mejor || pos.coords.accuracy <= mejor.coords.accuracy) mejor = pos;
        if (pos.coords.accuracy <= PRECISION_OBJETIVO_M) {
          cerrar();
          resolve(pos);
        }
      },
      (err) => {
        if (hecho) return;
        if (err.code === err.PERMISSION_DENIED || !mejor) {
          cerrar();
          reject({ code: String(err.code), message: mensajeGps(err) });
        }
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: ESPERA_MAXIMA_MS },
    );
    timer = window.setTimeout(terminar, ESPERA_MAXIMA_MS);
  });
}

export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const params = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
    });
    const response = await fetch(`/api/geocode?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        (data as { error?: string })?.error ||
          'Error al obtener la dirección desde Mapbox',
      );
    }

    const address = (data as { address?: string })?.address;
    if (!address || typeof address !== 'string') {
      throw new Error('No se pudo obtener la dirección');
    }

    return address;
  } catch (error) {
    console.error('❌ [GEOLOCATION] Error en reverse geocoding:', error);
    throw error;
  }
}

export async function fetchElevation(lat: number, lng: number): Promise<number | null> {
  try {
    const params = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lng),
    });
    const r = await fetch(`https://api.open-meteo.com/v1/elevation?${params}`, {
      headers: { Accept: 'application/json' },
    });
    if (!r.ok) return null;
    const data = (await r.json()) as { elevation?: number[] };
    const elev = Array.isArray(data.elevation) ? data.elevation[0] : null;
    if (typeof elev !== 'number' || Number.isNaN(elev)) return null;
    return Math.round(elev);
  } catch (err) {
    console.warn('⚠️ [GEOLOCATION] Elevación no disponible:', err);
    return null;
  }
}

export async function getCurrentLocationWithAddress(): Promise<GeoLocation> {
  const position = await getCurrentPosition();
  const { latitude, longitude, accuracy } = position.coords;

  let address: string | undefined;
  let elevation: number | undefined;

  try {
    address = await reverseGeocode(latitude, longitude);
  } catch {
    console.warn('⚠️ [GEOLOCATION] Reverse geocoding falló');
  }

  try {
    const elev = await fetchElevation(latitude, longitude);
    if (elev != null) elevation = elev;
  } catch {
  }

  return {
    lat: latitude,
    lng: longitude,
    accuracy,
    ...(address ? { address } : {}),
    ...(elevation != null ? { elevation } : {}),
  };
}

export function formatCoordinates(lat: number, lng: number): string {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}
