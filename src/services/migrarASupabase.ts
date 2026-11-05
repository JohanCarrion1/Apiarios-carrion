import { collection, doc, getDoc, getDocs, query, where, type DocumentData } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { supabase } from '../lib/supabaseCliente';
import { leerLocalParaMigrar } from './firestoreSync';

export interface ResumenMigracion {
  userData: number;
  apiarioData: number;
  appDocs: Record<string, number>;
}

export type AvanceMigracion = (mensaje: string) => void;

const COLECCIONES_POR_USUARIO: Array<{ nombre: string; campo: string }> = [
  { nombre: 'users', campo: '__id__' },
  { nombre: 'apiarios', campo: 'userId' },
  { nombre: 'trapBoxes', campo: 'userId' },
  { nombre: 'polinizacion', campo: 'userId' },
  { nombre: 'pedidos', campo: 'clienteUid' },
];

const aJson = (valor: unknown): unknown => {
  if (valor === undefined) return null;
  if (valor === null || typeof valor !== 'object') return valor;
  const v = valor as { toDate?: () => Date; seconds?: number; nanoseconds?: number };
  if (typeof v.toDate === 'function') return v.toDate().toISOString();
  if (Array.isArray(valor)) return valor.map(aJson);
  const salida: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(valor as Record<string, unknown>)) {
    if (x !== undefined) salida[k] = aJson(x);
  }
  return salida;
};

const lotes = <T,>(lista: T[], tam: number): T[][] => {
  const r: T[][] = [];
  for (let i = 0; i < lista.length; i += tam) r.push(lista.slice(i, i + tam));
  return r;
};

export async function leerDatosFirebase(uid: string, incluirProductos: boolean, fusionarLocal = true) {
  if (!db) throw new Error('Firestore no está disponible.');
  const userDoc = await getDoc(doc(db, 'userData', uid));
  const userData = userDoc.exists() ? (aJson(userDoc.data()) as Record<string, unknown>) : {};
  delete userData.userId;
  delete userData.updatedAt;

  const apiarioSnap = await getDocs(query(collection(db, 'apiarioData'), where('userId', '==', uid)));
  const apiarioData = apiarioSnap.docs.map((d) => {
    const x = aJson(d.data()) as DocumentData;
    return { apiary_id: String(x.apiaryId ?? ''), entity: String(x.entity ?? ''), items: Array.isArray(x.items) ? x.items : [] };
  }).filter((r) => r.apiary_id && r.entity);

  const docs: Array<{ collection: string; id: string; data: unknown }> = [];
  for (const c of COLECCIONES_POR_USUARIO) {
    if (c.campo === '__id__') {
      const s = await getDoc(doc(db, c.nombre, uid));
      if (s.exists()) docs.push({ collection: c.nombre, id: s.id, data: aJson(s.data()) });
      continue;
    }
    const s = await getDocs(query(collection(db, c.nombre), where(c.campo, '==', uid)));
    s.forEach((d) => docs.push({ collection: c.nombre, id: d.id, data: aJson(d.data()) }));
  }
  if (incluirProductos) {
    for (const nombre of ['products', 'cotizaciones']) {
      const s = await getDocs(collection(db, nombre));
      s.forEach((d) => docs.push({ collection: nombre, id: d.id, data: aJson(d.data()) }));
    }
  }

  if (!fusionarLocal) return { userData, apiarioData, docs, rellenados: 0 };
  const idsApiarios = new Set<string>();
  apiarioData.forEach((r) => idsApiarios.add(r.apiary_id));
  docs.filter((d) => d.collection === 'apiarios').forEach((d) => idsApiarios.add(d.id));
  const local = leerLocalParaMigrar(uid, [...idsApiarios]);
  const vacio = (v: unknown): boolean =>
    v === null || v === undefined || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && !Array.isArray(v) && Object.keys(v as object).length === 0);
  let rellenados = 0;
  for (const [k, v] of Object.entries(local.user)) {
    if (vacio(v)) continue;
    if (vacio(userData[k])) {
      userData[k] = aJson(v);
      rellenados += 1;
    }
  }
  for (const r of local.apiarios) {
    if (r.items.length === 0) continue;
    const existente = apiarioData.find((x) => x.apiary_id === r.apiary_id && x.entity === r.entity);
    if (!existente) {
      apiarioData.push({ apiary_id: r.apiary_id, entity: r.entity, items: aJson(r.items) as unknown[] });
      rellenados += 1;
    } else if (existente.items.length === 0) {
      existente.items = aJson(r.items) as unknown[];
      rellenados += 1;
    }
  }
  return { userData, apiarioData, docs, rellenados };
}

export async function migrarASupabase(
  uidFirebase: string,
  esAdmin: boolean,
  avance: AvanceMigracion,
  correoFirebase?: string | null
): Promise<ResumenMigracion> {
  if (!supabase) throw new Error('Supabase no está configurado.');
  const { data: sesion } = await supabase.auth.getSession();
  const uidSupabase = sesion.session?.user.id;
  if (!uidSupabase) throw new Error('Primero conecta tu cuenta con Supabase.');
  const correoSupabase = sesion.session?.user.email;
  if (correoFirebase && correoSupabase && correoFirebase.toLowerCase() !== correoSupabase.toLowerCase()) {
    throw new Error(`Cuentas distintas: en la app estás con ${correoFirebase} pero Supabase está conectado como ${correoSupabase}. Desconecta Supabase y conéctalo con ${correoFirebase}.`);
  }

  avance('Leyendo tus datos de Firebase…');
  const { data: adminSb } = await supabase.rpc('es_admin');
  const incluirCompartidos = esAdmin && adminSb === true;
  const { userData, apiarioData, docs, rellenados } = await leerDatosFirebase(uidFirebase, incluirCompartidos);
  if (rellenados > 0) avance(`Encontré ${rellenados} listas que solo estaban en este teléfono y las incluyo…`);

  avance(`Copiando ${Object.keys(userData).length} ajustes y listas…`);
  const filasUser = Object.entries(userData)
    .filter(([, value]) => value !== null && value !== undefined)
    .map(([key, value]) => ({ user_id: uidSupabase, key, value }));
  for (const l of lotes(filasUser, 50)) {
    const { error } = await supabase.from('user_data').upsert(l, { onConflict: 'user_id,key' });
    if (error) throw new Error(`user_data: ${error.message}`);
  }

  avance(`Copiando ${apiarioData.length} listas de apiarios…`);
  const filasApiario = apiarioData.map((r) => ({ user_id: uidSupabase, ...r }));
  for (const l of lotes(filasApiario, 20)) {
    const { error } = await supabase.from('apiario_data').upsert(l, { onConflict: 'user_id,apiary_id,entity' });
    if (error) throw new Error(`apiario_data: ${error.message}`);
  }

  avance(`Copiando ${docs.length} documentos sueltos…`);
  const filasDocs = docs.map((d) => ({
    collection: d.collection,
    id: d.id,
    user_id: d.collection === 'products' ? null : uidSupabase,
    data: d.data ?? {},
  }));
  for (const l of lotes(filasDocs, 50)) {
    const { error } = await supabase.from('app_docs').upsert(l, { onConflict: 'collection,id' });
    if (error) throw new Error(`app_docs: ${error.message}`);
  }

  avance('Comprobando que todo llegó…');
  const [u, a, d] = await Promise.all([
    supabase.from('user_data').select('key', { count: 'exact', head: true }).eq('user_id', uidSupabase),
    supabase.from('apiario_data').select('entity', { count: 'exact', head: true }).eq('user_id', uidSupabase),
    supabase.from('app_docs').select('collection'),
  ]);
  if (u.error || a.error || d.error) throw new Error('No se pudo verificar la copia.');
  const appDocs: Record<string, number> = {};
  for (const r of d.data ?? []) appDocs[r.collection] = (appDocs[r.collection] ?? 0) + 1;
  const resumen = { userData: u.count ?? 0, apiarioData: a.count ?? 0, appDocs };
  if (resumen.userData < filasUser.length || resumen.apiarioData < filasApiario.length) {
    throw new Error('La verificación no coincide: faltan filas en Supabase. Firebase no se tocó.');
  }
  return resumen;
}

export async function descargarRespaldoFirebase(uid: string, esAdmin: boolean): Promise<void> {
  const datos = await leerDatosFirebase(uid, esAdmin);
  const blob = new Blob([JSON.stringify({ exportado: new Date().toISOString(), uid, ...datos }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `respaldo-firebase-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}


type DatosUsuario = Awaited<ReturnType<typeof leerDatosFirebase>>;

async function escribirUsuario(uidSupabase: string, d: DatosUsuario): Promise<{ userData: number; apiarioData: number; docs: number }> {
  if (!supabase) throw new Error('Supabase no está configurado.');
  const filasUser = Object.entries(d.userData)
    .filter(([, value]) => value !== null && value !== undefined)
    .map(([key, value]) => ({ user_id: uidSupabase, key, value }));
  for (const l of lotes(filasUser, 50)) {
    const { error } = await supabase.from('user_data').upsert(l, { onConflict: 'user_id,key' });
    if (error) throw new Error(`user_data: ${error.message}`);
  }
  const filasApiario = d.apiarioData.map((r) => ({ user_id: uidSupabase, ...r }));
  for (const l of lotes(filasApiario, 20)) {
    const { error } = await supabase.from('apiario_data').upsert(l, { onConflict: 'user_id,apiary_id,entity' });
    if (error) throw new Error(`apiario_data: ${error.message}`);
  }
  const filasDocs = d.docs.map((x) => ({
    collection: x.collection,
    id: x.id,
    user_id: x.collection === 'products' ? null : uidSupabase,
    data: x.data ?? {},
  }));
  for (const l of lotes(filasDocs, 50)) {
    const { error } = await supabase.from('app_docs').upsert(l, { onConflict: 'collection,id' });
    if (error) throw new Error(`app_docs: ${error.message}`);
  }
  return { userData: filasUser.length, apiarioData: filasApiario.length, docs: filasDocs.length };
}

export interface ResumenTodos {
  copiados: Array<{ correo: string; userData: number; apiarioData: number; docs: number }>;
  sinCuenta: string[];
}

export async function migrarTodosASupabase(
  uidFirebasePropio: string,
  correoPropio: string,
  avance: AvanceMigracion
): Promise<ResumenTodos> {
  if (!supabase || !db) throw new Error('Supabase o Firestore no están disponibles.');
  const { data: sesion } = await supabase.auth.getSession();
  const correoSb = sesion.session?.user.email?.toLowerCase();
  if (!correoSb) throw new Error('Primero conecta tu cuenta con Supabase.');
  if (correoSb !== correoPropio.toLowerCase()) {
    throw new Error(`Cuentas distintas: app con ${correoPropio}, Supabase con ${correoSb}.`);
  }
  const { data: esAdmin } = await supabase.rpc('es_admin');
  if (esAdmin !== true) throw new Error('Solo un administrador puede migrar todas las cuentas.');

  avance('Buscando cuentas en Supabase…');
  const { data: cuentasSb, error: eCuentas } = await supabase.rpc('uids_por_correo');
  if (eCuentas) throw new Error(`cuentas: ${eCuentas.message}`);
  const porCorreo = new Map<string, string>((cuentasSb as Array<{ id: string; email: string }>).map((c) => [c.email, c.id]));

  avance('Buscando cuentas en Firebase…');
  const usuarios = await getDocs(collection(db, 'users'));
  const lista = usuarios.docs
    .map((u) => ({ uid: u.id, correo: String((u.data() as { email?: string }).email || '').toLowerCase() }))
    .filter((u) => u.correo);
  if (!lista.some((u) => u.uid === uidFirebasePropio)) lista.unshift({ uid: uidFirebasePropio, correo: correoPropio.toLowerCase() });

  const resumen: ResumenTodos = { copiados: [], sinCuenta: [] };
  for (const u of lista) {
    const uidSb = porCorreo.get(u.correo);
    if (!uidSb) {
      resumen.sinCuenta.push(u.correo);
      continue;
    }
    const propio = u.uid === uidFirebasePropio;
    avance(`Copiando ${u.correo}…`);
    const datos = await leerDatosFirebase(u.uid, propio, propio);
    const n = await escribirUsuario(uidSb, datos);
    resumen.copiados.push({ correo: u.correo, ...n });
  }
  avance('Comprobando que todo llegó…');
  for (const c of resumen.copiados) {
    const uidSb = porCorreo.get(c.correo) as string;
    const { count, error } = await supabase.from('apiario_data').select('entity', { count: 'exact', head: true }).eq('user_id', uidSb);
    if (error || (count ?? 0) < c.apiarioData) throw new Error(`La verificación de ${c.correo} no coincide. Firebase no se tocó.`);
  }
  return resumen;
}
