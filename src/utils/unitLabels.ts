const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

let codigos = new Map<string, string>();

export function setUnitLabels(unidades: { id: string; code: string }[]): void {
  codigos = new Map(unidades.map((u) => [u.id, u.code]));
}

export function unitLabel(id?: string): string {
  if (!id) return '';
  return codigos.get(id) ?? id;
}

/** Cambia los ids internos que aparezcan en un texto por el código de la colmena, núcleo o fecundador. */
export function humanizeIds(texto: string): string {
  return texto.replace(UUID, (id) => codigos.get(id.toLowerCase()) ?? codigos.get(id) ?? 'otra unidad');
}
