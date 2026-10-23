import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import AppLogo from '../components/AppLogo';
import LivingHive from '../components/LivingHive';
import { SelectionBackdrop } from '../components/StoreFx';

const FEATURES = [
  {
    icon: '🐝',
    title: 'Gestión de Colmenas',
    desc: 'Registra y controla cada colmena: estado, raza, cuadros, inspecciones y producción.',
  },
  {
    icon: '🏡',
    title: 'Múltiples Apiarios',
    desc: 'Organiza tus apiarios por ubicación con mapa, coordenadas y clima en tiempo real.',
  },
  {
    icon: '🛒',
    title: 'Tienda en Línea',
    desc: 'Vende miel, polen, propóleos y más con carrito, pagos con Yape y seguimiento de pedidos.',
  },
  {
    icon: '🌸',
    title: 'Servicio de Polinización',
    desc: 'Gestiona contratos de polinización para cultivos como palta, manzana y cítricos.',
  },
  {
    icon: '📋',
    title: 'Cuaderno de Campo',
    desc: 'Documenta inspecciones, tratamientos, cosechas y eventos con historial completo.',
  },
  {
    icon: '📊',
    title: 'Dashboard y Estadísticas',
    desc: 'Visualiza el rendimiento de tus colmenas con gráficos y alertas inteligentes.',
  },
];

const STEPS = [
  { num: '01', title: 'Crea tu cuenta', desc: 'Regístrate gratis con Google o correo electrónico.' },
  { num: '02', title: 'Registra tu apiario', desc: 'Agrega tus apiarios y colmenas con ubicación y datos.' },
  { num: '03', title: 'Gestiona en tiempo real', desc: 'Inspecciona, registra cosechas y vende tus productos.' },
];

export default function Landing() {
  return (
    <div className="relative min-h-screen bg-ink text-cream">
      <SelectionBackdrop fixed />
      <LivingHive bees={false} />

      <div className="relative z-10">
        {/* Header */}
        <header className="flex w-full items-center justify-between px-4 sm:px-6 lg:px-12 xl:px-16 pt-5">
          <Link to="/" className="flex items-center gap-2" aria-label="Apiarios Carrión - inicio">
            <AppLogo size="sm" />
            <span className="font-display text-sm font-black tracking-tight text-cream">
              Apiarios <em className="text-honey">Carrión</em>
            </span>
          </Link>
          <Link
            to="/login"
            className="rounded-full bg-honey px-5 py-2 text-xs font-bold text-ink transition-colors hover:bg-honeysoft"
          >
            Iniciar sesión
          </Link>
        </header>

        {/* Hero */}
        <section className="w-full px-4 sm:px-6 lg:px-12 xl:px-16 pt-16 pb-14 text-center sm:pt-24 sm:pb-20">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="mx-auto max-w-3xl"
          >
            <p className="tick-label mb-4 flex items-center justify-center gap-3">
              <span className="h-px w-8 bg-honey/60" />
              Apicultura inteligente
              <span className="h-px w-8 bg-honey/60" />
            </p>
            <h1 className="font-display text-4xl font-black leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              Gestiona tus colmenas y apiarios desde <em className="text-honey">tu celular</em>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-husk sm:text-base">
              Registra colmenas, controla la producción, gestiona servicios de polinización y vende
              tus productos apícolas — todo en un solo lugar.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                to="/login"
                className="w-full rounded-full bg-honey px-8 py-3.5 text-sm font-bold text-ink transition-colors hover:bg-honeysoft sm:w-auto"
              >
                Comenzar gratis
              </Link>
              <a
                href="#funciones"
                className="w-full rounded-full border border-line px-8 py-3.5 text-sm font-semibold text-husk transition-colors hover:border-honey/60 hover:text-honey sm:w-auto"
              >
                Ver funciones
              </a>
            </div>
          </motion.div>
        </section>

        {/* Funciones */}
        <section id="funciones" className="w-full border-t border-honey/10 bg-[#14100a] px-4 sm:px-6 lg:px-12 xl:px-16 py-14 sm:py-20">
          <div className="mx-auto max-w-5xl">
            <p className="tick-label mb-3 text-center">Funciones principales</p>
            <h2 className="mb-10 text-center font-display text-2xl font-black tracking-tight sm:text-3xl">
              Todo lo que necesitas para tus abejas
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f, i) => (
                <motion.div
                  key={f.title}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ delay: i * 0.08, duration: 0.4 }}
                  className="rounded-2xl border border-line bg-pane p-5 transition-colors hover:border-honey/40"
                >
                  <span className="text-2xl" aria-hidden="true">{f.icon}</span>
                  <h3 className="mt-3 font-display text-base font-bold text-cream">{f.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-husk">{f.desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Cómo funciona */}
        <section className="w-full px-4 sm:px-6 lg:px-12 xl:px-16 py-14 sm:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <p className="tick-label mb-3">Cómo funciona</p>
            <h2 className="mb-10 font-display text-2xl font-black tracking-tight sm:text-3xl">
              Empieza en 3 pasos
            </h2>
            <div className="grid gap-6 sm:grid-cols-3">
              {STEPS.map((s, i) => (
                <motion.div
                  key={s.num}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1, duration: 0.4 }}
                  className="text-center"
                >
                  <span className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-honey/50 font-mono text-sm font-bold text-honey">
                    {s.num}
                  </span>
                  <h3 className="font-display text-sm font-bold text-cream">{s.title}</h3>
                  <p className="mt-1 text-xs text-husk">{s.desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA final */}
        <section className="w-full border-t border-honey/10 bg-[#14100a] px-4 sm:px-6 lg:px-12 xl:px-16 py-14 text-center sm:py-16">
          <div className="mx-auto max-w-lg">
            <h2 className="font-display text-2xl font-black tracking-tight sm:text-3xl">
              ¿Listo para profesionalizar tu apicultura?
            </h2>
            <p className="mt-3 text-sm text-husk">
              Únete a los apicultores que ya gestionan sus colmenas con tecnología.
            </p>
            <Link
              to="/login"
              className="mt-6 inline-block rounded-full bg-honey px-8 py-3.5 text-sm font-bold text-ink transition-colors hover:bg-honeysoft"
            >
              Crear cuenta gratis
            </Link>
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-honey/10">
          <div className="w-full px-4 sm:px-6 lg:px-12 xl:px-16 py-8">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-between">
              <div className="flex items-center gap-2">
                <AppLogo size="sm" />
                <span className="font-display text-xs font-bold text-cream">
                  Apiarios <em className="text-honey">Carrión</em>
                </span>
              </div>
              <nav className="flex gap-4 text-[11px] text-husk">
                <Link to="/privacidad" className="hover:text-honey">Privacidad</Link>
                <Link to="/terminos" className="hover:text-honey">Términos</Link>
                <Link to="/cookies" className="hover:text-honey">Cookies</Link>
              </nav>
              <p className="text-[11px] text-husk/70">© 2026 Apiarios Carrión · Huaraz, Perú</p>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
