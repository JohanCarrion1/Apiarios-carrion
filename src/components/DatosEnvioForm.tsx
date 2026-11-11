import type { DocumentoTipo, EnvioMetodo, PedidoCliente } from '../types/pedidos';
import { ENVIO_LABEL } from '../types/pedidos';

export interface DatosEnvio {
  nombre: string;
  documentoTipo: DocumentoTipo;
  documento: string;
  razonSocial: string;
  telefono: string;
  correo: string;
  envioMetodo: EnvioMetodo;
  agencia: string;
  agenciaSede: string;
  departamento: string;
  provincia: string;
  distrito: string;
  direccion: string;
  referencia: string;
}

export type ErroresEnvio = Partial<Record<keyof DatosEnvio, string>>;

export const DEPARTAMENTOS = [
  'Amazonas', 'Áncash', 'Apurímac', 'Arequipa', 'Ayacucho', 'Cajamarca', 'Callao', 'Cusco', 'Huancavelica',
  'Huánuco', 'Ica', 'Junín', 'La Libertad', 'Lambayeque', 'Lima', 'Loreto', 'Madre de Dios', 'Moquegua',
  'Pasco', 'Piura', 'Puno', 'San Martín', 'Tacna', 'Tumbes', 'Ucayali',
];

export const AGENCIAS = ['Olva Courier', 'Shalom', 'Marvisur', 'Cruz del Sur Cargo', 'Otra'];

export const datosEnvioVacios = (nombre = '', correo = ''): DatosEnvio => ({
  nombre,
  documentoTipo: 'DNI',
  documento: '',
  razonSocial: '',
  telefono: '',
  correo,
  envioMetodo: 'agencia',
  agencia: 'Olva Courier',
  agenciaSede: '',
  departamento: 'Áncash',
  provincia: '',
  distrito: '',
  direccion: '',
  referencia: '',
});

const DOC_LARGO: Record<DocumentoTipo, number> = { DNI: 8, CE: 9, RUC: 11 };

export function validarDatosEnvio(d: DatosEnvio): ErroresEnvio {
  const e: ErroresEnvio = {};
  if (!d.nombre.trim()) e.nombre = 'Escribe tu nombre completo.';
  const doc = d.documento.replace(/\s/g, '');
  if (!doc) e.documento = `Escribe tu ${d.documentoTipo}.`;
  else if (d.documentoTipo === 'CE' ? !/^[A-Za-z0-9]{9,12}$/.test(doc) : !/^\d+$/.test(doc) || doc.length !== DOC_LARGO[d.documentoTipo]) {
    e.documento = d.documentoTipo === 'CE' ? 'El carné de extranjería no parece válido.' : `El ${d.documentoTipo} debe tener ${DOC_LARGO[d.documentoTipo]} dígitos.`;
  }
  if (d.documentoTipo === 'RUC' && !d.razonSocial.trim()) e.razonSocial = 'Escribe la razón social.';
  if (!d.telefono.trim()) e.telefono = 'Escribe tu teléfono.';
  else if (!/^\+?[\d\s()-]{7,20}$/.test(d.telefono.trim())) e.telefono = 'El teléfono no parece válido.';
  if (d.correo.trim() && !/^\S+@\S+\.\S+$/.test(d.correo.trim())) e.correo = 'El correo no parece válido.';
  if (d.envioMetodo !== 'recojo') {
    if (!d.departamento) e.departamento = 'Elige el departamento.';
    if (!d.provincia.trim()) e.provincia = 'Escribe la provincia.';
    if (!d.distrito.trim()) e.distrito = 'Escribe el distrito.';
    if (!d.direccion.trim()) e.direccion = 'Escribe la dirección.';
    if (d.envioMetodo === 'agencia' && !d.agenciaSede.trim()) e.agenciaSede = 'Indica la sede o agencia donde recogerás.';
  }
  return e;
}

export function aClientePedido(d: DatosEnvio): PedidoCliente {
  const recojo = d.envioMetodo === 'recojo';
  const t = (v: string) => v.trim() || undefined;
  return {
    nombre: d.nombre.trim(),
    telefono: d.telefono.trim(),
    correo: t(d.correo),
    direccion: recojo ? 'Recojo en tienda (Huaraz)' : d.direccion.trim(),
    documentoTipo: d.documentoTipo,
    documento: d.documento.replace(/\s/g, ''),
    razonSocial: d.documentoTipo === 'RUC' ? t(d.razonSocial) : undefined,
    departamento: recojo ? undefined : t(d.departamento),
    provincia: recojo ? undefined : t(d.provincia),
    distrito: recojo ? undefined : t(d.distrito),
    referencia: t(d.referencia),
    envioMetodo: d.envioMetodo,
    agencia: d.envioMetodo === 'agencia' ? t(d.agencia) : undefined,
    agenciaSede: d.envioMetodo === 'agencia' ? t(d.agenciaSede) : undefined,
  };
}

const inputCls = (err?: string): string =>
  `w-full rounded-xl border bg-ink/60 px-4 py-3 text-sm text-cream placeholder:text-husk/50 focus:outline-none transition-colors ${
    err ? 'border-coral/60 focus:border-coral' : 'border-line focus:border-honey'
  }`;

function Campo({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-mono uppercase tracking-wider text-husk">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs text-coral">{error}</span>}
    </label>
  );
}

interface Props {
  datos: DatosEnvio;
  errores: ErroresEnvio;
  onChange: (cambio: Partial<DatosEnvio>) => void;
}

export default function DatosEnvioForm({ datos, errores, onChange }: Props) {
  const recojo = datos.envioMetodo === 'recojo';
  return (
    <div className="space-y-3">
      <Campo label="Nombre completo *" error={errores.nombre}>
        <input className={inputCls(errores.nombre)} value={datos.nombre} onChange={(e) => onChange({ nombre: e.target.value })} maxLength={80} autoComplete="name" />
      </Campo>

      <div className="grid grid-cols-[110px_1fr] gap-3">
        <Campo label="Documento *">
          <select className={inputCls()} value={datos.documentoTipo} onChange={(e) => onChange({ documentoTipo: e.target.value as DocumentoTipo, documento: '' })}>
            <option value="DNI">DNI</option>
            <option value="CE">C.E.</option>
            <option value="RUC">RUC</option>
          </select>
        </Campo>
        <Campo label="Número *" error={errores.documento}>
          <input
            className={inputCls(errores.documento)}
            value={datos.documento}
            inputMode={datos.documentoTipo === 'CE' ? 'text' : 'numeric'}
            maxLength={datos.documentoTipo === 'RUC' ? 11 : 12}
            onChange={(e) => onChange({ documento: datos.documentoTipo === 'CE' ? e.target.value : e.target.value.replace(/\D/g, '') })}
          />
        </Campo>
      </div>

      {datos.documentoTipo === 'RUC' && (
        <Campo label="Razón social *" error={errores.razonSocial}>
          <input className={inputCls(errores.razonSocial)} value={datos.razonSocial} onChange={(e) => onChange({ razonSocial: e.target.value })} maxLength={120} />
        </Campo>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Campo label="Teléfono / WhatsApp *" error={errores.telefono}>
          <input className={inputCls(errores.telefono)} value={datos.telefono} onChange={(e) => onChange({ telefono: e.target.value })} inputMode="tel" autoComplete="tel" maxLength={20} placeholder="+51 999 999 999" />
        </Campo>
        <Campo label="Correo (opcional)" error={errores.correo}>
          <input className={inputCls(errores.correo)} type="email" value={datos.correo} onChange={(e) => onChange({ correo: e.target.value })} maxLength={120} autoComplete="email" />
        </Campo>
      </div>

      <Campo label="Cómo recibes tu pedido *">
        <select className={inputCls()} value={datos.envioMetodo} onChange={(e) => onChange({ envioMetodo: e.target.value as EnvioMetodo })}>
          {(Object.keys(ENVIO_LABEL) as EnvioMetodo[]).map((k) => (
            <option key={k} value={k}>{ENVIO_LABEL[k]}</option>
          ))}
        </select>
      </Campo>

      {datos.envioMetodo === 'agencia' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo label="Agencia *">
            <select className={inputCls()} value={datos.agencia} onChange={(e) => onChange({ agencia: e.target.value })}>
              {AGENCIAS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </Campo>
          <Campo label="Sede donde recoges *" error={errores.agenciaSede}>
            <input className={inputCls(errores.agenciaSede)} value={datos.agenciaSede} onChange={(e) => onChange({ agenciaSede: e.target.value })} maxLength={120} placeholder="Ej. Olva Av. Arequipa, Lima" />
          </Campo>
        </div>
      )}

      {!recojo && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Campo label="Departamento *" error={errores.departamento}>
              <select className={inputCls(errores.departamento)} value={datos.departamento} onChange={(e) => onChange({ departamento: e.target.value })}>
                {DEPARTAMENTOS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </Campo>
            <Campo label="Provincia *" error={errores.provincia}>
              <input className={inputCls(errores.provincia)} value={datos.provincia} onChange={(e) => onChange({ provincia: e.target.value })} maxLength={60} />
            </Campo>
            <Campo label="Distrito *" error={errores.distrito}>
              <input className={inputCls(errores.distrito)} value={datos.distrito} onChange={(e) => onChange({ distrito: e.target.value })} maxLength={60} />
            </Campo>
          </div>
          <Campo label="Dirección *" error={errores.direccion}>
            <input className={inputCls(errores.direccion)} value={datos.direccion} onChange={(e) => onChange({ direccion: e.target.value })} maxLength={140} autoComplete="street-address" />
          </Campo>
          <Campo label="Referencia (opcional)">
            <input className={inputCls()} value={datos.referencia} onChange={(e) => onChange({ referencia: e.target.value })} maxLength={140} placeholder="Frente a…, casa de color…" />
          </Campo>
        </>
      )}
    </div>
  );
}
