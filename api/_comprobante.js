const sinAcentos = (s) =>
  String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z\s*]/g, ' ').replace(/\s+/g, ' ').trim();

export const HORAS_MAX_ANTIGUEDAD = 36;

export function nombreCoincide(titular, destinatario) {
  const t = sinAcentos(titular).replace(/\*/g, '').split(' ').filter(Boolean);
  const d = sinAcentos(destinatario).split(' ').filter(Boolean);
  if (t.length === 0 || d.length === 0) return null;
  if (t[0] !== d[0].replace(/\*/g, '')) {
    const todos = d.map((x) => x.replace(/\*/g, ''));
    return t.every((x) => todos.includes(x)) && todos.length >= 1 ? true : t.slice(0, 2).every((x) => todos.some((y) => y.length >= 3 && x.startsWith(y))) && t.length > 1;
  }
  if (d.length === 1 || t.length === 1) return true;
  const ap = d[1].replace(/\*/g, '');
  if (!ap) return true;
  return t.slice(1).some((x) => x.startsWith(ap) || ap.startsWith(x));
}

export function fechaLima(texto) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(String(texto || ''));
  if (!m) return null;
  const t = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4] || '12'}:${m[5] || '00'}:00-05:00`);
  return Number.isFinite(t) ? t : null;
}

const finales = (s, n) => String(s || '').replace(/\D/g, '').slice(-n);

export function evaluarComprobante({ extraido, pedido, titular, celular, totalCatalogo, ahora = Date.now() }) {
  const duros = [];
  const blandos = [];
  const x = extraido || {};
  const total = Number(pedido?.total);

  if (typeof totalCatalogo === 'number' && Math.abs(totalCatalogo - total) > 0.01) {
    duros.push(`El total del pedido (S/ ${total.toFixed(2)}) no coincide con los precios actuales (S/ ${totalCatalogo.toFixed(2)}).`);
  }

  if (x.esYape === false) {
    duros.push('La imagen no parece un comprobante de Yape.');
  } else if (x.legible === false) {
    blandos.push('La captura no se lee bien.');
  } else {
    const monto = Number(x.monto);
    if (!Number.isFinite(monto)) blandos.push('No se pudo leer el monto.');
    else if (monto + 0.01 < total) duros.push(`El monto del comprobante (S/ ${monto.toFixed(2)}) es menor al total (S/ ${total.toFixed(2)}).`);
    else if (monto > total + 0.01) blandos.push(`El comprobante es por S/ ${monto.toFixed(2)} y el total es S/ ${total.toFixed(2)}.`);

    if (!x.destinatario) blandos.push('No se pudo leer el nombre del destinatario.');
    else if (titular && nombreCoincide(titular, x.destinatario) === false) {
      duros.push(`El destinatario del comprobante (${x.destinatario}) no es ${titular}.`);
    }

    const esperado = finales(celular, 3);
    const leido = finales(x.celularDestino, 3);
    if (esperado.length === 3 && leido.length === 3 && esperado !== leido) {
      duros.push('El número de destino del comprobante no coincide con la cuenta de la tienda.');
    }

    const t = fechaLima(x.fecha);
    const creado = Date.parse(pedido?.fechaCreacion || '') || ahora;
    if (t == null) blandos.push('No se pudo leer la fecha y hora.');
    else if (t < creado - HORAS_MAX_ANTIGUEDAD * 3600 * 1000) duros.push('El comprobante es de una fecha anterior al pedido.');
    else if (t > ahora + 10 * 60 * 1000) duros.push('La fecha del comprobante es futura.');

    if (!String(x.operacion || '').replace(/\D/g, '')) blandos.push('No se pudo leer el número de operación.');
    if (x.sospechaEdicion === true) blandos.push(`Posible edición de la imagen${x.razonSospecha ? `: ${x.razonSospecha}` : '.'}`);
  }

  const estado = duros.length ? 'rechazado' : blandos.length ? 'revisar' : 'ok';
  return { estado, motivos: [...duros, ...blandos], rechazar: duros.length > 0 };
}

export const PROMPT_COMPROBANTE =
  'Eres un verificador de comprobantes de pago Yape (Perú). Lee la imagen y responde SOLO un JSON con estas claves: ' +
  '"esYape" (boolean: es una captura real de la app Yape de un pago/yapeo enviado), ' +
  '"legible" (boolean), ' +
  '"monto" (número en soles, sin símbolo, o null), ' +
  '"destinatario" (texto exacto del nombre del destinatario tal como aparece, incluido el asterisco, o null), ' +
  '"celularDestino" (texto del número de celular tal como aparece, con asteriscos, o null), ' +
  '"fecha" (fecha y hora en formato YYYY-MM-DDTHH:mm, hora de Perú, o null), ' +
  '"operacion" (número de operación, solo dígitos, o null), ' +
  '"sospechaEdicion" (boolean: hay señales de edición como fuentes distintas, texto desalineado, bordes o recortes raros), ' +
  '"razonSospecha" (texto corto o null). No inventes datos: si algo no se ve, usa null.';
