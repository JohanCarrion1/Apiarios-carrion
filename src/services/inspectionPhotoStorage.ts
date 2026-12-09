import { auth } from '../lib/authSupabaseShim';
import { CARPETA_INSPECCIONES, carpetaFoto } from '../lib/fotos';
import { descargarFotoSupabase, prepararFotoSupabase, rutaFotoSupabase, subirFotoPreparada, type FotoPreparada } from '../lib/fotosSupabase';

const PREFIJO = 'foto-inspeccion:';
const ALMACEN = 'fotos';

interface FotoLocal {
  id: string;
  uid: string;
  carpeta: string;
  imagen: FotoPreparada;
}

interface Adjuntos { photos?: string[] }
interface Historial { historial?: Adjuntos[] }

export const esFotoLocalInspeccion = (valor: string) => valor.startsWith(PREFIJO);

let apertura: Promise<IDBDatabase> | undefined;
function abrirAlmacen(): Promise<IDBDatabase> {
  if (!apertura) {
    apertura = new Promise<IDBDatabase>((resolve, reject) => {
      const peticion = indexedDB.open('apiarios-inspecciones', 1);
      peticion.onupgradeneeded = () => peticion.result.createObjectStore(ALMACEN, { keyPath: 'id' });
      peticion.onsuccess = () => {
        const db = peticion.result;
        db.onversionchange = () => { db.close(); apertura = undefined; };
        resolve(db);
      };
      peticion.onerror = () => reject(peticion.error);
    }).catch((error) => { apertura = undefined; throw error; });
  }
  return apertura;
}

export async function guardarAdjuntosInspeccion(archivos: { key: string; file: File }[], unidad?: string): Promise<string[]> {
  if (!archivos.length) return [];
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Inicia sesión para guardar fotos.');
  const carpeta = carpetaFoto(CARPETA_INSPECCIONES, unidad);
  const fotos: FotoLocal[] = [];
  for (const { key, file } of archivos) {
    fotos.push({ id: PREFIJO + key, uid, carpeta, imagen: await prepararFotoSupabase(file) });
  }
  const db = await abrirAlmacen();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(ALMACEN, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(new Error('No se pudieron guardar las fotos en el dispositivo. Revisa el espacio disponible.'));
    for (const foto of fotos) tx.objectStore(ALMACEN).put(foto);
  });
  return fotos.map(({ id }) => id);
}

async function leerFotoLocal(id: string, uid: string): Promise<FotoLocal | undefined> {
  const db = await abrirAlmacen();
  return new Promise((resolve, reject) => {
    const peticion = db.transaction(ALMACEN).objectStore(ALMACEN).get(id);
    peticion.onsuccess = () => {
      const foto = peticion.result as FotoLocal | undefined;
      resolve(foto?.uid === uid ? foto : undefined);
    };
    peticion.onerror = () => reject(peticion.error);
  });
}

export async function leerAdjuntoInspeccion(id: string, uid: string): Promise<Blob | undefined> {
  return (await leerFotoLocal(id, uid))?.imagen.principal.blob;
}

export async function resolverFotosParaAnalisis(fotos: string[], uid: string): Promise<string[]> {
  return Promise.all(fotos.slice(-4).map(async (id) => {
    const ruta = rutaFotoSupabase(id);
    const blob = ruta ? await descargarFotoSupabase(ruta, AbortSignal.timeout(12000))
      : esFotoLocalInspeccion(id) ? await leerAdjuntoInspeccion(id, uid) : null;
    if (!ruta && !esFotoLocalInspeccion(id)) return id;
    if (!blob) return '';
    return new Promise<string>((resolve, reject) => {
      const lector = new FileReader();
      lector.onload = () => resolve(String(lector.result));
      lector.onerror = () => reject(lector.error);
      lector.readAsDataURL(blob);
    });
  }));
}

export function recorrerAdjuntosInspeccion(
  entidad: 'inspections' | 'fecundadores',
  items: unknown[],
  transformar: (fotos: string[]) => string[],
): unknown[] {
  const actualizar = <T extends Adjuntos>(registro: T): T => {
    if (!Array.isArray(registro?.photos)) return registro;
    const photos = transformar(registro.photos);
    return photos === registro.photos ? registro : { ...registro, photos };
  };
  return entidad === 'inspections'
    ? (items as Adjuntos[]).map(actualizar)
    : (items as Historial[]).map((fec) => Array.isArray(fec?.historial) ? { ...fec, historial: fec.historial.map(actualizar) } : fec);
}

export async function subirAdjuntosInspeccion(
  entidad: 'inspections' | 'fecundadores',
  items: unknown[],
  uid: string,
): Promise<Map<string, string>> {
  const refs = new Set<string>();
  recorrerAdjuntosInspeccion(entidad, items, (fotos) => {
    fotos.filter(esFotoLocalInspeccion).forEach((id) => refs.add(id));
    return fotos;
  });
  const subidas = new Map<string, string>();
  for (const id of refs) {
    const local = await leerFotoLocal(id, uid);
    if (auth.currentUser?.uid !== uid) throw new Error('Cambió la sesión durante la sincronización.');
    if (!local) throw new Error('Una foto de inspección no está disponible en este dispositivo.');
    const url = await subirFotoPreparada(local.imagen, local.carpeta, uid, id.slice(PREFIJO.length));
    subidas.set(id, url);
  }
  return subidas;
}

export async function retirarAdjuntosLocales(ids: Iterable<string>, uid: string): Promise<void> {
  const db = await abrirAlmacen();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(ALMACEN, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    const store = tx.objectStore(ALMACEN);
    for (const id of ids) {
      const peticion = store.get(id);
      peticion.onsuccess = () => { if (peticion.result?.uid === uid) store.delete(id); };
    }
  });
}
