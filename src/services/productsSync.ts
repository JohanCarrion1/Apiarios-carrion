

import { collection, deleteDoc, doc, getDocs, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { auth, db, isFirebaseAvailable } from '../lib/firebase';
import type { StoreProduct } from '../types/store';

/** Colección de nivel superior. El id del documento es el `id` del producto. */
export const PRODUCTS_COLLECTION = 'products';

const BATCH_LIMIT = 400;

const canRead = (): boolean => isFirebaseAvailable() && !!db;

/** Hay sesión con la que intentar escribir. Las reglas exigen, además, admin. */
const canWrite = (): boolean => canRead() && !!auth?.currentUser;

export async function pullProductsFromFirestore(): Promise<StoreProduct[] | null> {
  if (!canRead()) return null;
  const snap = await getDocs(collection(db!, PRODUCTS_COLLECTION));
  const list = snap.docs
    .map((d) => d.data() as StoreProduct)
    .filter((p): p is StoreProduct => Boolean(p) && typeof p.id === 'string' && p.id.length > 0);
  return list.length > 0 ? list : null;
}

/** Sube/actualiza los productos indicados. Los ids que no llegan no se tocan. */
export async function pushProductsToFirestore(products: StoreProduct[]): Promise<number> {
  if (!canWrite()) {
    console.warn(
      '[PRODUCTS SYNC] Sin sesión, no se sube el catálogo a Firestore (se queda solo en la caché local).'
    );
    return 0;
  }

  const validos = products
    .filter((p) => p && typeof p.id === 'string' && p.id.length > 0)
    .map((p) => JSON.parse(JSON.stringify(p)) as StoreProduct);
  if (validos.length === 0) return 0;

  for (let i = 0; i < validos.length; i += BATCH_LIMIT) {
    const trozo = validos.slice(i, i + BATCH_LIMIT);
    try {
      const batch = writeBatch(db!);
      for (const p of trozo) {
        // `merge: true` para no pisar campos que un doc tuviera de más.
        batch.set(doc(db!, PRODUCTS_COLLECTION, p.id), { ...p, updatedAt: serverTimestamp() }, { merge: true });
      }
      await batch.commit();
    } catch (error) {
      const code = (error as { code?: string })?.code;
      // Permisos/offline: reintentar uno a uno no sirve, que lo vea el llamador.
      if (code === 'permission-denied' || code === 'unauthenticated' || code === 'unavailable') throw error;
      // Un producto malo (campo inválido, imagen enorme) no debe bloquear al resto.
      console.error('[PRODUCTS SYNC] Batch rechazado, reintentando producto por producto:', error);
      let primerError: unknown = null;
      let subidos = 0;
      for (const p of trozo) {
        try {
          await setDoc(doc(db!, PRODUCTS_COLLECTION, p.id), { ...p, updatedAt: serverTimestamp() }, { merge: true });
          subidos++;
        } catch (e) {
          console.error('[PRODUCTS SYNC] Producto rechazado:', p.id, p.nombre, e);
          if (!primerError) primerError = Object.assign(e as object, { productoRechazado: p.nombre });
        }
      }
      if (primerError) throw primerError;
      if (subidos === 0) throw error;
    }
  }
  return validos.length;
}

/** Borra un producto del catálogo remoto (para que no reaparezca al rehidratar). */
export async function deleteProductFromFirestore(id: string): Promise<void> {
  if (!canWrite() || !id) return;
  await deleteDoc(doc(db!, PRODUCTS_COLLECTION, id));
}

export async function listarHuerfanosFirestore(currentIds: string[]): Promise<{ id: string; nombre: string }[]> {
  if (!canWrite()) return [];
  const snap = await getDocs(collection(db!, PRODUCTS_COLLECTION));
  const keep = new Set(currentIds);
  return snap.docs
    .filter((d) => !keep.has(d.id))
    .map((d) => ({ id: d.id, nombre: String((d.data() as { nombre?: string }).nombre || d.id) }));
}

/** Borra del catálogo remoto los ids que ya no están en la lista dada. */
export async function pruneProductsFromFirestore(currentIds: string[]): Promise<number> {
  if (!canWrite()) return 0;
  const snap = await getDocs(collection(db!, PRODUCTS_COLLECTION));
  const keep = new Set(currentIds);
  const sobrantes = snap.docs.map((d) => d.id).filter((id) => !keep.has(id));
  for (let i = 0; i < sobrantes.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db!);
    for (const id of sobrantes.slice(i, i + BATCH_LIMIT)) {
      batch.delete(doc(db!, PRODUCTS_COLLECTION, id));
    }
    await batch.commit();
  }
  return sobrantes.length;
}

export function esImagenProductoValida(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const u = url.trim();
  if (u === '' || u.startsWith('data:')) return true;
  return /^https?:\/\/res\.cloudinary\.com\//i.test(u);
}