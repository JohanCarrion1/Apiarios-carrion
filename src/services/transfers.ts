

import type { TransferRecord, TransferType } from '../types/transfer';
import { uid } from '../data';
import {
  loadHives,
  saveHives,
  loadNuclei,
  saveNuclei,
  loadInspections,
  saveInspections,
  loadQueens,
  saveQueens,
  loadQueenHistory,
  saveQueenHistory,
  loadFecundadores,
  saveFecundadores,
  loadCuadernoEntries,
  saveCuadernoEntries,
  loadData,
  saveData,
} from '../utils/storage';
import { sortByEntityCode } from '../utils/entityCode';
import { fechaLocal } from '../utils/fechaLocal';

const registerId = (): string => uid();

export const loadTransferHistory = (userId: string): TransferRecord[] => {
  try {
    const records = loadData<TransferRecord[]>('transferHistory', [], { userId });
    return [...records].sort((a, b) => fechaLocal(b.fecha).getTime() - fechaLocal(a.fecha).getTime());
  } catch (error) {
    console.error('[TRANSFERS] Error al leer historial de transferencias:', error);
    return [];
  }
};

export const saveTransferHistory = (userId: string, records: TransferRecord[]): void => {
  try {
    const sorted = [...records].sort((a, b) => fechaLocal(b.fecha).getTime() - fechaLocal(a.fecha).getTime());

    saveData('transferHistory', sorted, { userId });
  } catch (error) {
    console.error('[TRANSFERS] Error al guardar historial de transferencias:', error);
    throw error;
  }
};

export const addTransferRecord = (
  userId: string,
  record: Omit<TransferRecord, 'id' | 'fecha' | 'registradaPor'> & Partial<Pick<TransferRecord, 'fecha' | 'registradaPor'>>
): TransferRecord => {
  const full: TransferRecord = {
    ...record,
    id: registerId(),
    fecha: record.fecha || new Date().toISOString(),
    registradaPor: record.registradaPor || userId,
  };
  const records = loadTransferHistory(userId);

  const day = full.fecha.slice(0, 10);
  const exists = records.some(r =>
    r.entidadCodigo === full.entidadCodigo &&
    r.tipo === full.tipo &&
    r.fecha.slice(0, 10) === day
  );
  if (exists) {
    console.log('⏭️ [TRANSFERS] Registro duplicado omitido:', full.entidadCodigo, full.tipo, full.fecha);
    return full;
  }

  saveTransferHistory(userId, [full, ...records]);
  return full;
};

export const clearTransferHistory = (userId: string): void => {
  try {
    saveTransferHistory(userId, []);
  } catch (error) {
    console.error('[TRANSFERS] Error al limpiar historial de transferencias:', error);
    throw error;
  }
};

export const getNextHiveCode = (colmenas: { code: string }[]): string => {
  const numeros = colmenas
    .map(c => {
      const match = c.code.match(/C-(\d+)/);
      return match ? parseInt(match[1], 10) : 0;
    })
    .filter(n => n > 0);
  const maxNum = numeros.length > 0 ? Math.max(...numeros) : 0;
  return `C-${(maxNum + 1).toString().padStart(2, '0')}`;
};

export const getNextNucleoCode = (nucleos: { code: string }[]): string => {
  const numeros = nucleos
    .map(n => {
      const match = n.code.match(/N-(\d+)/);
      return match ? parseInt(match[1], 10) : 0;
    })
    .filter(n => n > 0);
  const maxNum = numeros.length > 0 ? Math.max(...numeros) : 0;
  return `N-${(maxNum + 1).toString().padStart(2, '0')}`;
};

export const getNextFecundadorCode = (fecundadores: { code: string }[]): string => {
  const numeros = fecundadores
    .map(f => {
      const match = f.code.match(/F-(\d+)/);
      return match ? parseInt(match[1], 10) : 0;
    })
    .filter(n => n > 0);
  const maxNum = numeros.length > 0 ? Math.max(...numeros) : 0;
  return `F-${(maxNum + 1).toString().padStart(2, '0')}`;
};

export function convertNucleoToColmena(opts: {
  userId: string;
  apiaryId: string;
  apiaryName: string;
  nucleusId: string;
  fecha?: string;
}): {
  nucleusCode: string;
  newHiveCode: string;
  newHive: any;
  hasQueen: boolean;
  cuadernoEntry: { id: string; date: string; text: string; type: 'general' };
} {
  try {
    const { userId, apiaryId, apiaryName, nucleusId, fecha } = opts;
    const now = new Date().toISOString();
    const apiarySuffix = `_${userId}_${apiaryId}`;

    const nucleos = loadNuclei(apiarySuffix) as any[];
    const nucleus = nucleos.find((n: any) => n.id === nucleusId);
    if (!nucleus) throw new Error('Núcleo no encontrado');

    const colmenas = loadHives(apiarySuffix) as any[];

    const nuevoCodigo = getNextHiveCode(colmenas);

    const idLibre = !colmenas.some((c: any) => c.id === nucleus.id);
    const nuevaColmena: any = {
      ...nucleus,
      id: idLibre ? nucleus.id : registerId(),
      code: nuevoCodigo,
      apiaryId,
      entityType: 'colmena',
      status: nucleus.status || 'saludable',
      createdAt: nucleus.createdAt || now,
      updatedAt: now,
    };

    const inspecciones = loadInspections(apiarySuffix) as any[];
    const inspeccionesCount = inspecciones.filter((i: any) => i.hiveId === nucleusId).length;
    const nuevasInspecciones = inspecciones.map((i: any) =>
      i.hiveId === nucleusId ? { ...i, hiveId: nuevaColmena.id, entityType: 'colmena' } : i
    );

    const reinas = loadQueens(userId, apiaryId) as any[];
    const hasQueen = reinas.some((q: any) => q.hiveId === nucleusId);
    const nuevasReinas = reinas.map((q: any) => (q.hiveId === nucleusId ? { ...q, hiveId: nuevaColmena.id } : q));

    const historialReinas = loadQueenHistory(userId, apiaryId) as any[];
    const nuevoHistorial = historialReinas.map((h: any) =>
      h.hiveId === nucleusId ? { ...h, hiveId: nuevaColmena.id } : h
    );

    const nuevasColmenas = [...colmenas, nuevaColmena];
    const nuevosNucleos = nucleos.filter((n: any) => n.id !== nucleusId);

    saveHives(nuevasColmenas, apiarySuffix);
    saveNuclei(nuevosNucleos, apiarySuffix);
    saveInspections(nuevasInspecciones, apiarySuffix);
    saveQueens(nuevasReinas, userId, apiaryId);
    saveQueenHistory(nuevoHistorial, userId, apiaryId);

    const fotosCount = nucleus.fotos?.length || 0;
    const cuadernoText = `Núcleo ${nucleus.code} convertido en colmena ${nuevoCodigo}. Se transfirieron ${inspeccionesCount} inspecciones, ${fotosCount} fotos${hasQueen ? ' y reina registrada' : ''}.`;
    const cuadernoEntry = { id: registerId(), date: now, text: cuadernoText, type: 'general' as const };
    const cuaderno = loadCuadernoEntries(userId, apiaryId) as any[];
    saveCuadernoEntries([cuadernoEntry, ...cuaderno], userId, apiaryId);

    addTransferRecord(userId, {
      tipo: 'nucleo_a_colmena',
      entidadCodigo: nucleus.code,
      desdeApiarioId: apiaryId,
      hastaApiarioId: apiaryId,
      desdeApiarioNombre: apiaryName,
      hastaApiarioNombre: apiaryName,
      fecha: fecha || now,
    });

    console.log('✅ [CONVERT] Núcleo convertido en colmena:', nucleus.code, '→', nuevoCodigo);
    return { nucleusCode: nucleus.code, newHiveCode: nuevoCodigo, newHive: nuevaColmena, hasQueen, cuadernoEntry };
  } catch (error) {
    console.error('[CONVERT] Error al convertir el núcleo:', error);
    throw error;
  }
}

function transferirAOtroApiario(opts: {
  userId: string;
  sourceApiaryId: string;
  sourceApiaryName: string;
  destApiaryId: string;
  destApiaryName: string;
  entityId: string;
  kind: 'hive' | 'nucleus';
  motivo?: string;
  fecha?: string;
}): {
  entity: any;
  kind: 'hive' | 'nucleus';
  code: string;
  fromName: string;
  toName: string;
  cuadernoEntry: { id: string; date: string; text: string; type: 'general' };
} {
  try {
    const {
      userId,
      sourceApiaryId,
      sourceApiaryName,
      destApiaryId,
      destApiaryName,
      entityId,
      kind,
      motivo,
      fecha,
    } = opts;
    const now = new Date().toISOString();

    if (sourceApiaryId === destApiaryId) {
      throw new Error('El apiario destino debe ser diferente al actual');
    }
    if (!destApiaryId) {
      throw new Error('No se seleccionó un apiario de destino');
    }

    const isHive = kind === 'hive';
    const sourceSuffix = `_${userId}_${sourceApiaryId}`;
    const destSuffix = `_${userId}_${destApiaryId}`;

    const sourceList = (isHive ? loadHives(sourceSuffix) : loadNuclei(sourceSuffix)) as any[];
    const entity = sourceList.find((e: any) => e.id === entityId);
    if (!entity) {
      throw new Error(isHive ? 'Colmena no encontrada' : 'Núcleo no encontrado');
    }

    const destList = (isHive ? loadHives(destSuffix) : loadNuclei(destSuffix)) as any[];

    const nuevoCodigo = entity.code;

    const entityTransferida = {
      ...entity,
      id: registerId(),
      code: nuevoCodigo,
      apiaryId: destApiaryId,
      apiario: destApiaryName,
      apiario_original: sourceApiaryName,
      transferida: true,
      fecha_transferencia: fecha || now,
      motivo_transferencia: motivo || 'Sin motivo especificado',
      updatedAt: now,
    };

    const nextSource = sourceList.filter((e: any) => e.id !== entityId);

    const nextDest = sortByEntityCode([...destList, entityTransferida]);

    if (isHive) {
      saveHives(nextSource, sourceSuffix);
      saveHives(nextDest, destSuffix);
    } else {
      saveNuclei(nextSource, sourceSuffix);
      saveNuclei(nextDest, destSuffix);
    }

    const sourceInspecciones = loadInspections(sourceSuffix) as any[];
    const destInspecciones = loadInspections(destSuffix) as any[];
    const movidas = sourceInspecciones
      .filter((i: any) => i.hiveId === entityId)
      .map((i: any) => ({ ...i, hiveId: entityTransferida.id }));
    saveInspections(sourceInspecciones.filter((i: any) => i.hiveId !== entityId), sourceSuffix);
    saveInspections([...destInspecciones, ...movidas], destSuffix);

    const sourceReinas = loadQueens(userId, sourceApiaryId) as any[];
    const destReinas = loadQueens(userId, destApiaryId) as any[];
    const reinasMovidas = sourceReinas
      .filter((q: any) => q.hiveId === entityId)
      .map((q: any) => ({ ...q, hiveId: entityTransferida.id }));
    saveQueens(sourceReinas.filter((q: any) => q.hiveId !== entityId), userId, sourceApiaryId);
    saveQueens([...destReinas, ...reinasMovidas], userId, destApiaryId);

    const sourceHistorial = loadQueenHistory(userId, sourceApiaryId) as any[];
    const destHistorial = loadQueenHistory(userId, destApiaryId) as any[];
    const historialMovido = sourceHistorial
      .filter((h: any) => h.hiveId === entityId)
      .map((h: any) => ({ ...h, hiveId: entityTransferida.id }));
    saveQueenHistory(sourceHistorial.filter((h: any) => h.hiveId !== entityId), userId, sourceApiaryId);
    saveQueenHistory([...destHistorial, ...historialMovido], userId, destApiaryId);

    const entityWord = isHive ? 'Colmena' : 'Núcleo';
    const verb = isHive ? 'transferida' : 'transferido';
    const cuadernoText = motivo
      ? `${entityWord} ${entity.code} ${verb} de ${sourceApiaryName} a ${destApiaryName} - Motivo: ${motivo}`
      : `${entityWord} ${entity.code} ${verb} de ${sourceApiaryName} a ${destApiaryName}`;
    const cuadernoEntry = { id: registerId(), date: now, text: cuadernoText, type: 'general' as const };

    const sourceCuaderno = loadCuadernoEntries(userId, sourceApiaryId) as any[];
    const destCuaderno = loadCuadernoEntries(userId, destApiaryId) as any[];
    saveCuadernoEntries([cuadernoEntry, ...sourceCuaderno], userId, sourceApiaryId);
    saveCuadernoEntries([cuadernoEntry, ...destCuaderno], userId, destApiaryId);

    addTransferRecord(userId, {
      tipo: isHive ? 'colmena_apiario' : 'nucleo_apiario',
      entidadCodigo: entity.code,
      desdeApiarioId: sourceApiaryId,
      hastaApiarioId: destApiaryId,
      desdeApiarioNombre: sourceApiaryName,
      hastaApiarioNombre: destApiaryName,
      motivo: motivo || undefined,
      fecha: fecha || now,
    });

    console.log('✅ [TRANSFER] Transferencia completada:', entity.code, sourceApiaryName, '→', destApiaryName, 'como', nuevoCodigo);
    return { entity: entityTransferida, kind, code: nuevoCodigo, fromName: sourceApiaryName, toName: destApiaryName, cuadernoEntry };
  } catch (error) {
    console.error('[TRANSFER] Error al transferir:', error);
    throw error;
  }
}

export function transferHiveToApiary(opts: {
  userId: string;
  sourceApiaryId: string;
  sourceApiaryName: string;
  destApiaryId: string;
  destApiaryName: string;
  entityId: string;
  motivo?: string;
  fecha?: string;
}) {
  return transferirAOtroApiario({ ...opts, kind: 'hive' });
}

export function transferNucleoToApiary(opts: {
  userId: string;
  sourceApiaryId: string;
  sourceApiaryName: string;
  destApiaryId: string;
  destApiaryName: string;
  entityId: string;
  motivo?: string;
  fecha?: string;
}) {
  return transferirAOtroApiario({ ...opts, kind: 'nucleus' });
}

export function transferFecundadorToApiary(opts: {
  userId: string;
  sourceApiaryId: string;
  sourceApiaryName: string;
  destApiaryId: string;
  destApiaryName: string;
  entityId: string;
  motivo?: string;
  fecha?: string;
}): {
  fecundador: any;
  code: string;
  fromName: string;
  toName: string;
  cuadernoEntry: { id: string; date: string; text: string; type: 'general' };
} {
  try {
    const {
      userId,
      sourceApiaryId,
      sourceApiaryName,
      destApiaryId,
      destApiaryName,
      entityId,
      motivo,
      fecha,
    } = opts;
    const now = new Date().toISOString();

    if (sourceApiaryId === destApiaryId) {
      throw new Error('El apiario destino debe ser diferente al actual');
    }
    if (!destApiaryId) {
      throw new Error('No se seleccionó un apiario de destino');
    }

    const sourceSuffix = `_${userId}_${sourceApiaryId}`;
    const destSuffix = `_${userId}_${destApiaryId}`;

    const sourceList = loadFecundadores(userId, sourceApiaryId) as any[];
    const fecundador = sourceList.find((e: any) => e.id === entityId);
    if (!fecundador) {
      throw new Error('Fecundador no encontrado');
    }

    const destList = loadFecundadores(userId, destApiaryId) as any[];

    const nuevoCodigo = getNextFecundadorCode(destList);

    const fecundadorTransferido = {
      ...fecundador,
      id: registerId(),
      code: nuevoCodigo,
      apiaryId: destApiaryId,
      apiario: destApiaryName,
      apiario_original: sourceApiaryName,
      transferida: true,
      fecha_transferencia: fecha || now,
      motivo_transferencia: motivo || 'Sin motivo especificado',
      updatedAt: now,
    };

    const nextSource = sourceList.filter((e: any) => e.id !== entityId);
    const nextDest = sortByEntityCode([...destList, fecundadorTransferido]);
    saveFecundadores(nextSource, userId, sourceApiaryId);
    saveFecundadores(nextDest, userId, destApiaryId);

    const cuadernoText = motivo
      ? `Fecundador ${fecundador.code} transferido de ${sourceApiaryName} a ${destApiaryName} como ${nuevoCodigo} - Motivo: ${motivo}`
      : `Fecundador ${fecundador.code} transferido de ${sourceApiaryName} a ${destApiaryName} como ${nuevoCodigo}`;
    const cuadernoEntry = { id: registerId(), date: now, text: cuadernoText, type: 'general' as const };

    const sourceCuaderno = loadCuadernoEntries(userId, sourceApiaryId) as any[];
    const destCuaderno = loadCuadernoEntries(userId, destApiaryId) as any[];
    saveCuadernoEntries([cuadernoEntry, ...sourceCuaderno], userId, sourceApiaryId);
    saveCuadernoEntries([cuadernoEntry, ...destCuaderno], userId, destApiaryId);

    addTransferRecord(userId, {
      tipo: 'fecundador_apiario',
      entidadCodigo: fecundador.code,
      desdeApiarioId: sourceApiaryId,
      hastaApiarioId: destApiaryId,
      desdeApiarioNombre: sourceApiaryName,
      hastaApiarioNombre: destApiaryName,
      motivo: motivo || undefined,
      fecha: fecha || now,
    });

    console.log('✅ [TRANSFER] Fecundador transferido:', fecundador.code, sourceApiaryName, '→', destApiaryName, 'como', nuevoCodigo);
    return { fecundador: fecundadorTransferido, code: nuevoCodigo, fromName: sourceApiaryName, toName: destApiaryName, cuadernoEntry };
  } catch (error) {
    console.error('[TRANSFER] Error al transferir fecundador:', error);
    throw error;
  }
}

export type { TransferRecord, TransferType };