

export const MAX_CONSULTAS_DIA = 5;

export function fechaLocal(fecha: Date = new Date()): string {
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function claveUsage(userId: string, fecha: Date = new Date()): string {
  return `ia_usage_${userId}_${fechaLocal(fecha)}`;
}

export function getConsultasHoy(userId: string, fecha: Date = new Date()): number {
  if (!userId) return 0;
  try {
    const raw = window.localStorage.getItem(claveUsage(userId, fecha));
    const n = Number.parseInt(raw ?? '0', 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function getConsultasRestantes(userId: string, fecha: Date = new Date()): number {
  return Math.max(0, MAX_CONSULTAS_DIA - getConsultasHoy(userId, fecha));
}

export function limiteAlcanzado(userId: string, fecha: Date = new Date()): boolean {
  return getConsultasHoy(userId, fecha) >= MAX_CONSULTAS_DIA;
}

export function registrarConsulta(userId: string, fecha: Date = new Date()): number {
  if (!userId) return 0;
  const total = getConsultasHoy(userId, fecha) + 1;
  try {
    window.localStorage.setItem(claveUsage(userId, fecha), String(total));
  } catch {
  }
  return total;
}

let comprobarAdmin: () => boolean = () => false;

export const setAiAdminCheck = (fn: () => boolean): void => {
  comprobarAdmin = fn;
};

export const MAX_ANALISIS_AUTO_DIA = 20;

const claveAuto = (userId: string, fecha: Date = new Date()) => `ia_auto_${userId}_${fechaLocal(fecha)}`;

export function analisisAutoHoy(userId: string, fecha: Date = new Date()): number {
  if (!userId) return 0;
  try {
    const n = Number.parseInt(window.localStorage.getItem(claveAuto(userId, fecha)) ?? '0', 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function analisisAutoDisponible(userId: string, fecha: Date = new Date()): boolean {
  return comprobarAdmin() || analisisAutoHoy(userId, fecha) < MAX_ANALISIS_AUTO_DIA;
}

export function registrarAnalisisAuto(userId: string, fecha: Date = new Date()): void {
  if (!userId || comprobarAdmin()) return;
  try {
    window.localStorage.setItem(claveAuto(userId, fecha), String(analisisAutoHoy(userId, fecha) + 1));
  } catch {
  }
}
