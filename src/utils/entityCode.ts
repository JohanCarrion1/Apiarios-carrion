

/** Prefijos de código que la app genera. */
const CODE_PATTERN = /^([CNF])-(\d+)$/i;

export function entityCodeNumber(code: unknown): number | null {
  if (typeof code !== 'string') return null;
  const m = CODE_PATTERN.exec(code.trim());
  return m ? parseInt(m[2], 10) : null;
}

export function compareByEntityCode(
  a: { code?: string } | null | undefined,
  b: { code?: string } | null | undefined
): number {
  const na = entityCodeNumber(a?.code);
  const nb = entityCodeNumber(b?.code);

  if (na !== null && nb !== null) {
    if (na !== nb) return na - nb;
    // Mismo número: desempate por texto ("C-2" antes que "C-02").
    return String(a?.code).localeCompare(String(b?.code));
  }
  if (na !== null) return -1;
  if (nb !== null) return 1;
  return String(a?.code ?? '').localeCompare(String(b?.code ?? ''));
}

export function sortByEntityCode<T extends { code?: string }>(items: T[]): T[] {
  return [...items].sort(compareByEntityCode);
}
