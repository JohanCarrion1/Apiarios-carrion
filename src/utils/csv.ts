const celdaCSV = (valor: string | number | null | undefined) => {
  let texto = String(valor ?? '');
  if (typeof valor === 'string' && /^(?:[\t\r\n]|[\s\uFEFF]*[=+\-@＝＋－＠])/.test(texto)) {
    texto = "'" + texto;
  }
  return /[",;\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
};

export function filaCSV(valores: readonly (string | number | null | undefined)[]) {
  return valores.map(celdaCSV).join(',');
}
