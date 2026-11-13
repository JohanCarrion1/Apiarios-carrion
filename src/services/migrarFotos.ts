import { supabase } from '../lib/supabaseCliente';
import { subirFotoSupabase } from '../lib/fotosSupabase';

const RE_CLOUDINARY = /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//;

const hash = async (texto: string): Promise<string> => {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(buf)).slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
};

const recolectar = (v: unknown, salida: Set<string>): void => {
  if (typeof v === 'string') {
    if (RE_CLOUDINARY.test(v)) salida.add(v);
  } else if (Array.isArray(v)) v.forEach((x) => recolectar(x, salida));
  else if (v && typeof v === 'object') Object.values(v as object).forEach((x) => recolectar(x, salida));
};

const reemplazar = (v: unknown, mapa: Map<string, string>): unknown => {
  if (typeof v === 'string') return mapa.get(v) ?? v;
  if (Array.isArray(v)) return v.map((x) => reemplazar(x, mapa));
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as object)) o[k] = reemplazar(x, mapa);
    return o;
  }
  return v;
};

export interface ResumenFotos {
  encontradas: number;
  copiadas: number;
  fallidas: string[];
  filasActualizadas: number;
}

export async function migrarFotosASupabase(avance: (m: string) => void): Promise<ResumenFotos> {
  if (!supabase) throw new Error('Supabase no está configurado.');
  const { data: sesion } = await supabase.auth.getSession();
  if (!sesion.session) throw new Error('Primero conecta tu cuenta con Supabase.');
  const { data: admin } = await supabase.rpc('es_admin');
  const propio = sesion.session.user.id;

  avance('Buscando fotos en tus datos…');
  const qa = supabase.from('apiario_data').select('user_id,apiary_id,entity,items');
  const qu = supabase.from('user_data').select('user_id,key,value');
  const [ad, ud] = await Promise.all([admin === true ? qa : qa.eq('user_id', propio), admin === true ? qu : qu.eq('user_id', propio)]);
  if (ad.error) throw new Error(ad.error.message);
  if (ud.error) throw new Error(ud.error.message);

  const porDueno = new Map<string, Set<string>>();
  const anotar = (dueno: string, v: unknown) => {
    const s = porDueno.get(dueno) ?? new Set<string>();
    recolectar(v, s);
    porDueno.set(dueno, s);
  };
  (ad.data ?? []).forEach((r) => anotar(r.user_id as string, r.items));
  (ud.data ?? []).forEach((r) => anotar(r.user_id as string, r.value));

  const resumen: ResumenFotos = { encontradas: 0, copiadas: 0, fallidas: [], filasActualizadas: 0 };
  const mapas = new Map<string, Map<string, string>>();
  for (const [dueno, urls] of porDueno) {
    resumen.encontradas += urls.size;
    const mapa = new Map<string, string>();
    mapas.set(dueno, mapa);
    let i = 0;
    for (const url of urls) {
      i += 1;
      avance(`Copiando foto ${i} de ${urls.size}…`);
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const blob = await r.blob();
        const nuevo = await subirFotoSupabase(blob, 'migradas', propio, await hash(url));
        mapa.set(url, nuevo);
        resumen.copiadas += 1;
      } catch (e) {
        resumen.fallidas.push(`${url.slice(-40)} (${e instanceof Error ? e.message : 'error'})`);
      }
    }
  }

  avance('Actualizando los enlaces en tus datos…');
  for (const r of ad.data ?? []) {
    const mapa = mapas.get(r.user_id as string);
    if (!mapa || mapa.size === 0) continue;
    const s = new Set<string>();
    recolectar(r.items, s);
    if (![...s].some((u) => mapa.has(u))) continue;
    const { error } = await supabase.from('apiario_data').update({ items: reemplazar(r.items, mapa) }).eq('user_id', r.user_id).eq('apiary_id', r.apiary_id).eq('entity', r.entity);
    if (error) throw new Error(error.message);
    resumen.filasActualizadas += 1;
  }
  for (const r of ud.data ?? []) {
    const mapa = mapas.get(r.user_id as string);
    if (!mapa || mapa.size === 0) continue;
    const s = new Set<string>();
    recolectar(r.value, s);
    if (![...s].some((u) => mapa.has(u))) continue;
    const { error } = await supabase.from('user_data').update({ value: reemplazar(r.value, mapa) }).eq('user_id', r.user_id).eq('key', r.key);
    if (error) throw new Error(error.message);
    resumen.filasActualizadas += 1;
  }

  if (admin === true) {
    avance('Buscando fotos de los productos de la tienda…');
    const pr = await supabase.from('app_docs').select('id,data').eq('collection', 'products');
    if (pr.error) throw new Error(pr.error.message);
    const urlsProd = new Set<string>();
    (pr.data ?? []).forEach((r) => recolectar(r.data, urlsProd));
    resumen.encontradas += urlsProd.size;
    const mapaProd = new Map<string, string>();
    let n = 0;
    for (const url of urlsProd) {
      n += 1;
      avance(`Copiando foto de producto ${n} de ${urlsProd.size}…`);
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const blob = await r.blob();
        mapaProd.set(url, await subirFotoSupabase(blob, 'productos', propio, await hash(url)));
        resumen.copiadas += 1;
      } catch (e) {
        resumen.fallidas.push(`${url.slice(-40)} (${e instanceof Error ? e.message : 'error'})`);
      }
    }
    for (const r of pr.data ?? []) {
      const s2 = new Set<string>();
      recolectar(r.data, s2);
      if (![...s2].some((u) => mapaProd.has(u))) continue;
      const nuevo = { ...(reemplazar(r.data, mapaProd) as Record<string, unknown>), updatedAt: new Date().toISOString() };
      const { error } = await supabase.from('app_docs').update({ data: nuevo }).eq('collection', 'products').eq('id', r.id);
      if (error) throw new Error(error.message);
      resumen.filasActualizadas += 1;
    }
  }
  return resumen;
}
