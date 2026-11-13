const dos = (n: number): string => String(n).padStart(2, '0');

export const aISOLocal = (d: Date): string => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;

export const hoyLocal = (): string => aISOLocal(new Date());

export const fechaLocal = (v: string | number | Date): Date =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00`) : new Date(v);
