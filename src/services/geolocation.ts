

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

const pedirPosicion = (opciones: PositionOptions): Promise<GeolocationPosition> =>
  new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, opciones));

export async function getCurrentPosition(): Promise<GeolocationPosition> {
  if (!navigator.geolocation) {
    throw { code: 'NOT_SUPPORTED', message: 'Tu navegador no soporta geolocalización' };
  }
  try {
    return await pedirPosicion({ enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  } catch (primero) {
    const e1 = primero as GeolocationPositionError;
    if (e1.code === e1.PERMISSION_DENIED) throw { code: String(e1.code), message: mensajeGps(e1) };
    try {
      return await pedirPosicion({ enableHighAccuracy: false, timeout: 15000, maximumAge: 120000 });
    } catch (segundo) {
      const e2 = segundo as GeolocationPositionError;
      throw { code: String(e2.code), message: mensajeGps(e2) };
    }
  }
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
