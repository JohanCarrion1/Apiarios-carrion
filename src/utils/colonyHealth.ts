/** Alerta por reserva de miel: solo cuando NO hay ningún cuadro de miel y tampoco se
 *  registró reserva en arco (miel almacenada sobre la cría, típica de muchas colonias).
 *  Tener pocos cuadros de miel (1, 2…) ya no dispara la alerta. */
export const reservaMielBaja = (honey: number, enArco = false): boolean => honey <= 0 && !enArco;
