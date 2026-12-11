import { resolverUnidad } from "./services/qr";
import { ASISTENTE_NOMBRE } from './utils/asistente';
import { reservaMielBaja } from "./utils/colonyHealth";
import { analizarFotos, avisarHallazgos } from "./services/aiPhotoAnalysis";
import { subscribeAiAlerts } from "./lib/aiAlertBus";
import { collectInspectionPhotos } from "./services/inspectionPhotos";
import { resolverFotosParaAnalisis } from "./services/inspectionPhotoStorage";
import { trySaveData } from "./utils/storage";
import { useCallback, useEffect, useState, useMemo, useRef, lazy, startTransition, Suspense, type ComponentType, type LazyExoticComponent, type ReactNode } from "react";
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useParams, useLocation } from "react-router-dom";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import { toastVariants, EASE, DUR_IN } from "./lib/motion";
import {
  uid,
  type Toast,
  uidEntidad,
} from "./data";
import { useClock, useReveal, useWeather } from "./hooks";
import { getWeatherDescription } from "./services/weather";
import { formatCoordinates } from "./services/geolocation";
import { loadHives, saveHives, loadNuclei, saveNuclei, loadInspections, saveInspections, loadTasks, saveTasks, loadHarvests, saveHarvests, loadEvents, saveEvents, loadBreedingLots, saveBreedingLots, loadCuadernoEntries, saveCuadernoEntries, loadQueens, saveQueens, loadQueenHistory, saveQueenHistory, loadInventory, saveInventory, loadApiaries, saveLastActiveApiaryId, loadLastActiveApiaryId, onDataRestored, loadFecundadores, saveFecundadores, loadLastView, saveLastView } from './utils/storage';
import { updateColonyStatus, onCloudHydrated } from './services/cloudSync';
import { formatHour } from './utils/formatTime';
import { crumb, crumbFin, crumbInicio, congelamientoPendiente } from './utils/breadcrumbs';
import { saveDashboardUltimaVista, loadDashboardUltimaVista, loadUltimaVista, saveUltimaVista } from './utils/lastView';
import type { Queen, QueenChange, QueenChangeReason } from './types/queen';
import { getQueenAlert, queenColorForYear } from './types/queen';
import type { InventoryItem } from './types/inventory';
import { formatInventoryQuantity, inventoryDisponible, isStockBajo } from './types/inventory';
import InventorySection from './components/InventorySection';
import QueenForm from './components/QueenForm';
import type { QueenFormData } from './components/QueenForm';
import QueenLostModal from './components/QueenLostModal';
import { IconBee,
  IconCheck,
  IconClipboard,
  IconDrop,
  IconFlower,
  IconTrap,
  IconHex,
  IconPanel,
  IconPlus,
  IconSearch,
  IconSun,
  IconWind,
  IconChart,
  IconQueen,
  IconPackage,
  IconLayers,
  IconRobot,
  SectionHead,
  IconCalendar,
} from "./ui";
import Overview from "./components/Overview";
import Production from "./components/Production";
import SelectionScreen from "./components/SelectionScreen";
import TasksSection from "./components/TasksSection";
import PlanInspecciones from "./components/PlanInspecciones";
import { agregarVisitas, completarVisitas } from "./utils/planInspecciones";
import type { TaskFormData } from "./components/TaskForm";
import InspectionModal, { type InspectionDraft } from "./components/InspectionModal";
import ProtectedRoute from "./components/ProtectedRoute";
import Login from "./components/Login";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { LanguageProvider } from "./context/LanguageContext";
import { SettingsProvider, useSettings } from "./context/SettingsContext";
import { ActiveApiaryProvider } from "./context/ActiveApiaryContext";

import { ResponsiveHeader } from "./components/ResponsiveHeader";
import { SelectionBackdrop } from "./components/StoreFx";
import LivingHive from "./components/LivingHive";
import AutoPushPermission from "./components/AutoPushPermission";
import { FadeInUp } from "./components/Animations";
import { InstallPrompt, PWAUpdateToast } from "./components/InstallPrompt";
import GlobalToasts from "./components/GlobalToasts";
import PedidoNotifier from "./components/PedidoNotifier";
import CookieBanner from "./components/CookieBanner";
import Privacidad from "./pages/privacidad";
import CookiesPage from "./pages/cookies";
import Terminos from "./pages/terminos";
import Landing from "./pages/Landing";
import DataHydrationGate from "./components/DataHydrationGate";
import LoadingHint from "./components/LoadingHint";
import LoadingScreen from "./components/LoadingScreen";
import RouteFade from "./components/RouteFade";
import AppLogo from "./components/AppLogo";
import UserWelcomeModal from "./components/UserWelcomeModal";
import { hiveTypeLabel, apiaryHiveTypes as tiposDelApiario } from "./types/apiary";
import { useAdminList, isEmailAdmin } from "./lib/adminAccess";
import { estadoPlan, puedeAgregarColonia, mensajeLimiteColonias } from "./lib/planes";
import { useProfile, profileNeedsOnboarding } from "./services/profileService";
import type { Hive, HiveStatus, Inspection, Task, Equipamiento, Treatment } from "./types/hive";
import { HIVE_STATUS_LABELS } from "./types/hive";
import type { CalendarEvent, EventTemplate, Notification } from "./types/calendar";
import type { RecurringTask, FloweringEntry } from "./types/reminders";
import { computeReminders } from "./utils/reminders";
import { setUnitLabels, unitLabel } from "./utils/unitLabels";
import { getPushPermission, showLocalPush } from "./utils/pushNotify";
import { daysUntilSafeHarvest } from "./utils/treatments";
import {
  migrateLegacyCalendarScope,
  loadRecurringTasks,
  saveRecurringTasks,
  loadFloweringEntries,
  saveFloweringEntries,
  loadEventTemplates,
  saveEventTemplates,
  loadNotifications,
  saveNotifications,
  loadTreatments,
  saveTreatments,
} from "./utils/storage";
import AddHiveModal from "./components/AddHiveModal";
import StatsSection from "./components/StatsSection";
import CalendarSection from "./components/CalendarSection";
import SettingsPage from "./components/SettingsPage";
import CreateApiaryModal from "./components/CreateApiaryModal";
import ManageApiariesModal from "./components/ManageApiariesModal";
import { updateApiary, deleteApiary, type Apiary } from "./services/apiaryService";
import BreedingSection from "./components/BreedingSection";
import TransferHistorySection from "./components/TransferHistorySection";
import PolinizacionSection from "./components/PolinizacionSection";
import CajasTrampaSection from "./components/CajasTrampaSection";
import type { TrapBox, TrapCapture } from "./types/trapBox";
import { convertNucleoToColmena, transferHiveToApiary, transferNucleoToApiary, transferFecundadorToApiary, getNextHiveCode, getNextNucleoCode, addTransferRecord } from "./services/transfers";
import { usePolinizacion } from "./lib/polinizacionService";
import { sortByEntityCode } from "./utils/entityCode";
import { isStoragePhotoId } from "./services/inspectionPhotos";
import CuadernoDiario from "./components/CuadernoDiario";
import type { BreedingLot, CuadernoEntry } from "./types/breeding";
import type { Fecundador } from "./types/fecundador";
import { differenceInDays } from "date-fns";
import { fechaLocal, hoyLocal } from './utils/fechaLocal';

const NAV = [
  { id: "panel", label: "Panel", icon: IconPanel },
  { id: "colmenas", label: "Colmenas", icon: IconHex },
  { id: "cria", label: "Cría", icon: IconQueen },
  { id: "estadisticas", label: "Estadísticas", icon: IconChart },
  { id: "calendario", label: "Calendario", icon: IconCalendar },
  { id: "produccion", label: "Cosecha", icon: IconDrop },
  { id: "registro", label: "Cuaderno", icon: IconClipboard },
  { id: "tareas", label: "Tareas", icon: IconCheck },
  { id: "inventario", label: "Inventario", icon: IconPackage },
  { id: "transferencias", label: "Transferencias", icon: IconLayers },
  { id: "polinizacion", label: "Polinización", icon: IconFlower },
  { id: "cajas-trampa", label: "Cajas Trampa", icon: IconTrap },
  { id: "asistente-ia", label: ASISTENTE_NOMBRE, icon: IconRobot },
  { id: "comparador-colonias", label: "Comparador de colonias", icon: IconLayers },
  { id: "ficha-colonia", label: "Ficha de colonia", icon: IconClipboard },
] as const;

const ComparadorColonias = lazy(() => import('./components/ComparadorColonias'));
const FichaColonia = lazy(() => import('./components/FichaColonia'));

type ViewSection = (typeof NAV)[number]['id'];
const VIEW_SECTIONS: readonly string[] = NAV.map((n) => n.id);
const isViewSection = (v: string | null | undefined): v is ViewSection =>
  !!v && VIEW_SECTIONS.includes(v);

function Ambient() {
  return (
    <>
      <svg className="pointer-events-none fixed inset-0 z-0 h-full w-full opacity-[0.13] lg:hidden" aria-hidden="true">
        <defs>
          <pattern id="hexes" width="28" height="49" patternUnits="userSpaceOnUse" patternTransform="scale(2.4)">
            <path d="M13.99 9.25l13 7.5v15l-13 7.5-13-7.5v-15z" fill="none" stroke="#ffa90a" strokeWidth="0.5" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#hexes)" />
      </svg>
      <svg className="pointer-events-none fixed inset-0 z-0 hidden h-full w-full opacity-[0.13] lg:block" aria-hidden="true">
        <defs>
          <pattern id="hexes-pc" width="28" height="49" patternUnits="userSpaceOnUse" patternTransform="scale(1.5)">
            <path d="M13.99 9.25l13 7.5v15l-13 7.5-13-7.5v-15z" fill="none" stroke="#ffa90a" strokeWidth="0.5" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#hexes-pc)" />
      </svg>
      <div className="glow-a pointer-events-none fixed -left-44 -top-44 z-0 h-[36rem] w-[36rem] rounded-full opacity-[0.38]" style={{ background: "radial-gradient(circle, #ffa90a 0%, transparent 65%)" }} />
      <div className="glow-b pointer-events-none fixed -bottom-52 -right-40 z-0 h-[40rem] w-[40rem] rounded-full opacity-[0.32]" style={{ background: "radial-gradient(circle, #c98508 0%, transparent 65%)" }} />
      <div className="glow-c pointer-events-none fixed left-1/2 top-[38%] z-0 h-[30rem] w-[30rem] -translate-x-1/2 rounded-full opacity-[0.1]" style={{ background: "radial-gradient(circle, #ffc961 0%, transparent 62%)" }} />
      {[
        { top: "14%", dur: "46s", delay: "-8s", cls: "h-5 w-5 opacity-30" },
        { top: "44%", dur: "60s", delay: "-31s", cls: "h-4 w-4 opacity-25" },
        { top: "72%", dur: "52s", delay: "-19s", cls: "h-6 w-6 opacity-20" },
      ].map((b, i) => (
        <div key={i} className="bee-fly pointer-events-none fixed left-0 z-0" style={{ top: b.top, ["--dur" as string]: b.dur, animationDelay: b.delay }}>
          <div className="bee-bob">
            <IconBee className={`text-honey ${b.cls}`} />
          </div>
        </div>
      ))}
    </>
  );
}

function IntroHead({ temp, wind, activity, apiaryName, apiaryLocation, apiaryHiveType }: { temp: number | null; wind: number | null; activity: number; apiaryName: string; apiaryLocation: string; apiaryHiveType?: string }) {
  const now = useClock();
  const { ref, inView } = useReveal();
  const dateCap = (() => {
    const s = now.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
    return s.charAt(0).toUpperCase() + s.slice(1);
  })();
  const time = formatHour(now);

  return (
    <motion.header
      ref={ref}
      className={`reveal ${inView ? "in" : ""} flex flex-col sm:flex-row flex-wrap items-start sm:items-end justify-between gap-6`}
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6 }}
    >
      <div>
        <motion.p
          className="tick-label mb-3 flex items-center gap-2"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.2 }}
        >
          <IconFlower className="h-3.5 w-3.5 text-honey" />
          {apiaryName || 'Sin apiario seleccionado'}{apiaryLocation ? ` · ${apiaryLocation}` : ''}{apiaryHiveType ? ` · ${apiaryHiveType}` : ''}
        </motion.p>
        <motion.h1
          className="font-display text-3xl sm:text-4xl md:text-5xl xl:text-6xl font-black leading-[1.03] tracking-tight text-cream"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.6 }}
        >
          El colmenar,
          <br />
          <em className="text-honey">bajo control.</em>
        </motion.h1>
      </div>

      <motion.div
        className="card flex items-center gap-3 sm:gap-5 px-4 sm:px-5 py-3 sm:py-4"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.4, type: "spring", stiffness: 200 }}
      >
        <div>
          <p className="tick-label">{dateCap}</p>
          <p className="mt-1 font-mono text-xl sm:text-2xl font-bold leading-none text-cream">
            {time}
          </p>
        </div>
        <div className="hidden h-11 w-px bg-line sm:block" />
        <div className="flex items-center gap-3 sm:gap-4">
          <span className="flex items-center gap-1.5 font-mono text-xs sm:text-sm font-semibold text-cream">
            <IconSun className="h-4 w-4 text-honey" />
            {temp !== null ? temp.toFixed(1) : '--'}°
          </span>
          <span className="flex items-center gap-1.5 font-mono text-xs sm:text-sm font-semibold text-cream">
            <IconWind className="h-4 w-4 text-husk" />
            {wind !== null ? wind : '--'}
            <span className="text-[10px] font-normal text-husk">km/h</span>
          </span>
        </div>
        <div className="hidden h-11 w-px bg-line sm:block" />
        <div className="hidden items-center gap-3 sm:flex">
          <svg viewBox="0 0 40 40" className="h-11 w-11 -rotate-90">
            <circle cx="20" cy="20" r="16" fill="none" stroke="#392c19" strokeWidth="4" />
            <motion.circle
              cx="20"
              cy="20"
              r="16"
              fill="none"
              stroke="#ffa90a"
              strokeWidth="4"
              strokeLinecap="round"
              pathLength={100}
              initial={{ strokeDasharray: "0 100" }}
              animate={{ strokeDasharray: `${activity} 100` }}
              transition={{ duration: 1, delay: 0.5 }}
            />
          </svg>
          <div>
            <p className="font-display text-xl font-black leading-none text-cream">{activity}%</p>
            <p className="mt-1 font-mono text-[9px] uppercase tracking-widest text-husk">actividad de vuelo</p>
          </div>
        </div>
      </motion.div>
    </motion.header>
  );
}

function lazyWithPreload<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
): { Comp: LazyExoticComponent<T>; preload: () => Promise<unknown> } {
  return { Comp: lazy(factory), preload: factory };
}

const dashboardPanel = lazyWithPreload(() => import("./components/Dashboard"));
const hivesSection = lazyWithPreload(() => import("./components/HivesSection"));
const asistenteIaSection = lazyWithPreload(() => import("./components/AsistenteIA"));
const DashboardPanel = dashboardPanel.Comp;
const HivesSection = hivesSection.Comp;
const AsistenteIA = asistenteIaSection.Comp;

const Store = lazy(() => import("./components/Store"));
const AdminStore = lazy(() => import("./components/AdminStore"));
const Cotizaciones = lazy(() => import("./components/Cotizaciones"));
const Catalogo = lazy(() => import("./components/Catalogo"));
const AdminPedidos = lazy(() => import("./components/AdminPedidos"));
const Finanzas = lazy(() => import("./components/Finanzas"));

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<LoadingHint />}>{children}</Suspense>;
}

function SectionSuspense({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<LoadingHint fullScreen={false} />}>{children}</Suspense>
  );
}

export default function App() {
  console.log('🟣 [APP] App renderizado');

  useEffect(() => {
    void dashboardPanel.preload().catch(() => {
    });
  }, []);

  return (
    <BrowserRouter>
      <SettingsProvider>
        <LanguageProvider>
          <AuthProvider>
            <ActiveApiaryProvider>

              <MotionConfig reducedMotion="user" transition={{ duration: DUR_IN, ease: EASE }}>
              <ColdStartRestore />
              <AutoPushPermission />
              <Routes>
                    <Route path="/login" element={<RouteFade><Login /></RouteFade>} />
                    <Route
                        path="/seleccionar"
                        element={
                          <ProtectedRoute>

                            <RouteFade><SelectionScreen /></RouteFade>
                          </ProtectedRoute>
                        }
                      />

              <Route path="/selecciona" element={<Navigate to="/seleccionar" replace />} />
              <Route
                path="/tienda"
                element={
                  <ProtectedRoute>

                    <DataHydrationGate>
                      <RouteFade><Lazy><Store /></Lazy></RouteFade>
                    </DataHydrationGate>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/tienda/admin"
                element={
                  <ProtectedRoute>

                    <DataHydrationGate>
                      <RouteFade><Lazy><AdminStore /></Lazy></RouteFade>
                    </DataHydrationGate>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/cotizaciones"
                element={
                  <ProtectedRoute>
                    <RouteFade><Lazy><Cotizaciones /></Lazy></RouteFade>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/catalogo"
                element={
                  <ProtectedRoute>
                    <RouteFade><Lazy><Catalogo /></Lazy></RouteFade>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/pedidos"
                element={
                  <ProtectedRoute>
                    <RouteFade><Lazy><AdminPedidos /></Lazy></RouteFade>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/finanzas"
                element={
                  <ProtectedRoute>
                    <DataHydrationGate mode="progressive">
                      <RouteFade><Lazy><Finanzas /></Lazy></RouteFade>
                    </DataHydrationGate>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/apiarios"
                element={
                  <ProtectedRoute>
                    <DataHydrationGate>
                      <RouteFade><ApiariosRedirect /></RouteFade>
                    </DataHydrationGate>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/apiarios/:id"
                element={
                  <ProtectedRoute>
                    <DataHydrationGate>
                      <RouteFade><ApiariosRedirect /></RouteFade>
                    </DataHydrationGate>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <DataHydrationGate mode="progressive">
                      <RouteFade>
                        <Lazy>
                          <DashboardWrapper />
                        </Lazy>
                      </RouteFade>
                    </DataHydrationGate>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/asistente-ia"
                element={
                  <ProtectedRoute>
                    <DataHydrationGate mode="progressive">
                      <RouteFade>
                        <Lazy>
                          <AsistenteIaPage />
                        </Lazy>
                      </RouteFade>
                    </DataHydrationGate>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/cajas-trampa"
                element={
                  <ProtectedRoute>
                    <DataHydrationGate mode="progressive">
                      <RouteFade>
                        <Lazy>
                          <CajasTrampaPage />
                        </Lazy>
                      </RouteFade>
                    </DataHydrationGate>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/:id"
                element={
                  <ProtectedRoute>
                    <DataHydrationGate mode="progressive">
                      <RouteFade><DashboardWrapper /></RouteFade>
                    </DataHydrationGate>
                  </ProtectedRoute>
                }
              />
              <Route path="/" element={<RouteFade><HomeOrLanding /></RouteFade>} />
              <Route path="/privacidad" element={<RouteFade><Privacidad /></RouteFade>} />
              <Route path="/cookies" element={<RouteFade><CookiesPage /></RouteFade>} />
              <Route path="/terminos" element={<RouteFade><Terminos /></RouteFade>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            <InstallPrompt />
            <PWAUpdateToast />
            <CookieBanner />
            <GlobalToasts />
            <PedidoNotifier />
              </MotionConfig>
            </ActiveApiaryProvider>
          </AuthProvider>
        </LanguageProvider>
      </SettingsProvider>
    </BrowserRouter>
  );
}

type DashboardTarget =
  | { kind: 'dashboard'; apiaryId: string }
  | { kind: 'redirect'; to: string }
  | { kind: 'onboarding' };

function DashboardWrapper() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const { status: adminStatus } = useAdminList();
  const isAdminUser = !!user && isEmailAdmin(user.email);
  const { profile, status: profileStatus } = useProfile(user?.uid);
  const needsProfileOnboarding =
    adminStatus !== 'loading' &&
    !isAdminUser &&
    profileStatus === 'ready' &&
    profileNeedsOnboarding(profile);

  const target: DashboardTarget | null = useMemo(() => {
    if (!user) return null;
    const apiaries = loadApiaries(user.uid);

    if (id) {
      const exists = apiaries.find((a: any) => a.id === id);
      if (exists) return { kind: 'dashboard', apiaryId: id };
      if (apiaries.length > 0) return { kind: 'redirect', to: '/dashboard' };
      return { kind: 'onboarding' };
    }

    if (apiaries.length === 0) return { kind: 'onboarding' };

    const lastActiveId = loadLastActiveApiaryId(user.uid);
    const lastApiary = apiaries.find((a: any) => a.id === lastActiveId);
    const apiaryId = lastApiary ? lastApiary.id : apiaries[0].id;
    return { kind: 'redirect', to: `/dashboard/${apiaryId}` };
  }, [user, id]);

  useEffect(() => {
    if (target?.kind !== 'redirect' || !user) return;
    const apiaryId = target.to.split('/').pop();
    if (apiaryId) saveLastActiveApiaryId(apiaryId, user.uid);
  }, [target, user]);

  if (!user) return null;

  if (target === null) return null;

  if (needsProfileOnboarding && target.kind !== 'redirect') {
    return <UserWelcomeModal variant="screen" open />;
  }

  if (target.kind === 'redirect') {
    return <Navigate to={target.to} replace />;
  }

  if (target.kind === 'onboarding') {

    return (
      <UserWelcomeModal
        variant="screen"
        open
        onSaved={() => {
          window.location.assign('/dashboard');
        }}
      />
    );
  }

  return <Dashboard apiaryId={target.apiaryId} />;
}

function AsistenteIaPage() {
  const { user } = useAuth();
  if (!user) return null;
  const apiaries = loadApiaries(user.uid);
  if (apiaries.length === 0) return <Navigate to="/dashboard" replace />;
  const lastActiveId = loadLastActiveApiaryId(user.uid);
  const apiary = apiaries.find((a: any) => a.id === lastActiveId) ?? apiaries[0];
  return <Dashboard apiaryId={apiary.id} initialSection="asistente-ia" />;
}

function CajasTrampaPage() {
  const { user } = useAuth();
  if (!user) return null;
  const apiaries = loadApiaries(user.uid);
  if (apiaries.length === 0) return <Navigate to="/dashboard" replace />;
  const lastActiveId = loadLastActiveApiaryId(user.uid);
  const apiary = apiaries.find((a: any) => a.id === lastActiveId) ?? apiaries[0];
  return <Dashboard apiaryId={apiary.id} initialSection="cajas-trampa" />;
}

function ApiariosRedirect() {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={id ? `/dashboard/${id}` : '/dashboard'} replace />;
}

function HomeOrLanding() {
  const { user, loading } = useAuth();

  if (loading) return <LoadingScreen size="lg" label="Cargando..." fullScreen />;

  const instalada =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true);
  if (!user && instalada) return <Navigate to="/login" replace />;
  if (!user) return <Landing />;
  return <HomeRedirect />;
}

function HomeRedirect() {
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) return; 
    const last = loadUltimaVista(user.uid);

    const target = last?.vista && last.vista !== '/dashboard' ? last.vista : '/seleccionar';
    console.log(
      `🧭 [HOMEREDIRECT] user=${user.uid} | ultima_vista=${JSON.stringify(last)} | redirigiendo a → ${target}`
    );
    navigate(target, { replace: true });
  }, [user, navigate]);

  return <LoadingScreen size="lg" label="Cargando..." fullScreen />;
}

const primarySectionOf = (path: string): string | null => {
  if (path === '/') return null;
  if (path === '/seleccionar') return 'seleccionar';
  if (path === '/dashboard' || path.startsWith('/dashboard/')) return 'dashboard';
  if (path === '/tienda' || path.startsWith('/tienda/')) return 'tienda';
  if (path === '/admin/cotizaciones') return 'cotizaciones';
  if (path === '/admin/catalogo') return 'catalogo';
  if (path === '/admin/pedidos') return 'pedidos';
  if (path === '/finanzas') return 'finanzas';
  return null;
};

function ColdStartRestore() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const startPath = useRef(window.location.pathname);
  const didRestore = useRef(false);

  useEffect(() => {
    const uid = user?.uid;
    if (!uid || didRestore.current) return;
    didRestore.current = true;

    const startSection = primarySectionOf(startPath.current);
    if (!startSection) return; 

    const last = loadUltimaVista(uid);
    if (!last) return;
    const savedSection = primarySectionOf(last.vista);
    if (savedSection && savedSection !== startSection) {
      console.log(
        `🧭 [COLDSTART] App abrió en "${startPath.current}" (${startSection}), ` +
          `ultima_vista="${last.vista}" (${savedSection}) → restaurado a ${last.vista}`
      );
      navigate(last.vista, { replace: true });
    }
  }, [user?.uid, navigate]);

  return null;
}

function Dashboard({ apiaryId, initialSection }: { apiaryId: string; initialSection?: ViewSection }) {
  console.log('🟣 [DASHBOARD] Dashboard renderizado');
  const { user } = useAuth();
  const { status: estadoAdmins } = useAdminList();
  const navigate = useNavigate();
  if (import.meta.env.DEV) console.log('🟣 [DASHBOARD] User en Dashboard:', user ? user.uid : 'null');
  if (import.meta.env.DEV) console.log('🟣 [DASHBOARD] Apiario ID:', apiaryId);

  const [apiaryName, setApiaryName] = useState<string>('');
  const [apiaryLocation, setApiaryLocation] = useState<string>('');
  const [apiaryHiveTypes, setApiaryHiveTypes] = useState<string[]>([]);
  const [apiaries, setApiaries] = useState<any[]>([]);

  const [hives, setHives] = useState<Hive[]>([]);
  const [nuclei, setNuclei] = useState<Hive[]>([]);
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [harvests, setHarvests] = useState<any[]>([]);
  const [breedingLots, setBreedingLots] = useState<BreedingLot[]>([]);
  const [cuadernoEntries, setCuadernoEntries] = useState<CuadernoEntry[]>([]);
  const [queens, setQueens] = useState<Queen[]>([]);
  const [queenHistory, setQueenHistory] = useState<QueenChange[]>([]);
  const [fecundadores, setFecundadores] = useState<Fecundador[]>([]);

  const [iaFullscreen, setIaFullscreen] = useState(false);

  const { contratos: polinizacionContratos } = usePolinizacion(user?.uid);
  const polinizacionCodes = useMemo(
    () => polinizacionContratos.filter((c) => c.estado === 'activo').flatMap((c) => c.colmenasAsignadas || []),
    [polinizacionContratos]
  );

  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [eventTemplates, setEventTemplates] = useState<EventTemplate[]>([]);
  const [recurringTasks, setRecurringTasks] = useState<RecurringTask[]>([]);
  const [floweringEntries, setFloweringEntries] = useState<FloweringEntry[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>(() => loadNotifications());

  const [treatments, setTreatments] = useState<Treatment[]>([]);

  const [inventory, setInventory] = useState<InventoryItem[]>([]);

  const [loadedScope, setLoadedScope] = useState<string | null>(null);
  const scopeKey =
    user && apiaryId ? `${user.uid}:${apiaryId}` : null;

  const [dataRevision, setDataRevision] = useState(0);

  useEffect(() => onCloudHydrated(() => setDataRevision((r) => r + 1)), []);

  const { settings } = useSettings();
  const notificationCfg = settings.notifications;
  const alertDaysBefore =
    typeof notificationCfg.daysBefore === 'number' && notificationCfg.daysBefore > 0
      ? notificationCfg.daysBefore
      : 3;
  const enabledKinds = {
    inspections: notificationCfg.kinds?.inspections ?? true,
    harvests: notificationCfg.kinds?.harvests ?? true,
    breeding: notificationCfg.kinds?.breeding ?? true,
    flowering: notificationCfg.kinds?.flowering ?? true,
    tasks: notificationCfg.kinds?.tasks ?? true,
  };

  const reminders = useMemo(
    () =>
      computeReminders({
        events,
        breedingLots,
        recurringTasks,
        floweringEntries,
        hives,
        daysBefore: alertDaysBefore,
        enabledKinds,
      }),
    [events, breedingLots, recurringTasks, floweringEntries, hives, alertDaysBefore, enabledKinds]
  );

  setUnitLabels([...hives, ...nuclei, ...fecundadores]);

  const [selectedId, setSelectedId] = useState<string>("");
  const [coloniaParaFicha, setColoniaParaFicha] = useState<string>();
  const [filter, setFilter] = useState<"saludable" | "revision" | "alerta" | "sin_reina" | "todas">("todas");
  const [query, setQuery] = useState("");
  const [modalHive, setModalHive] = useState<string | null>(null);
  const [showAddHiveModal, setShowAddHiveModal] = useState(false);
  const [editingHive, setEditingHive] = useState<Hive | null>(null);

  const [selectedNucleusId, setSelectedNucleusId] = useState<string | null>(null);
  const [modalNucleus, setModalNucleus] = useState<string | null>(null);
  const [showAddNucleusModal, setShowAddNucleusModal] = useState(false);
  const [editingNucleus, setEditingNucleus] = useState<Hive | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [activeSection, setActiveSection] = useState<ViewSection>(() => {
    if (initialSection) return initialSection;
    if (!user?.uid) return "panel";
    const guardada = loadDashboardUltimaVista(user.uid);
    const candidata = guardada && isViewSection(guardada.section) ? guardada.section : loadLastView(user.uid);
    return isViewSection(candidata) ? candidata : "panel";
  });
  const [showSettingsPage, setShowSettingsPage] = useState(false);

  const [focusAnchor, setFocusAnchor] = useState<string | null>(null);

  const [focusFecundadorId, setFocusFecundadorId] = useState<string | null>(null);

  const [queenModal, setQueenModal] = useState<{
    open: boolean;
    hive: Hive | null;
    queen: Queen | null;
    mode: 'create' | 'edit' | 'change';
  }>({ open: false, hive: null, queen: null, mode: 'create' });
  const [lostQueen, setLostQueen] = useState<Queen | null>(null);
  const [criaFocusLotId, setCriaFocusLotId] = useState<string | null>(null);

  const [temp, setTemp] = useState<number | null>(null);
  const [wind, setWind] = useState<number | null>(null);

  const [showCreateApiaryModal, setShowCreateApiaryModal] = useState(false);
  const [showManageApiariesModal, setShowManageApiariesModal] = useState(false);

  useEffect(() => {
    if (user && apiaryId) {

      saveLastActiveApiaryId(apiaryId);

      const apiariesList = loadApiaries(user.uid);
      setApiaries(apiariesList);
      const apiary = apiariesList.find((a: any) => a.id === apiaryId);
      if (apiary) {
        setApiaryName(apiary.name || '');
        setApiaryLocation(apiary.location || '');
        setApiaryHiveTypes(tiposDelApiario(apiary));
      }
    }
  }, [user, apiaryId]);

  const handleChangeApiary = () => {
    setShowManageApiariesModal(true);
  };

  const handleApiaryCreated = (newId: string) => {
    setShowCreateApiaryModal(false);
    navigate(`/dashboard/${newId}`);
  };

  const handleUpdateApiary = async (apiaryIdToUpdate: string, updates: Partial<Apiary>) => {
    if (!user) return;
    try {
      await updateApiary(user.uid, apiaryIdToUpdate, updates);
      setApiaries(loadApiaries(user.uid));
      pushToast('Apiario actualizado');
    } catch (error) {
      console.error('[APIARY] Error al actualizar:', error);
      pushToast('Error al actualizar el apiario', undefined, 'error');
    }
  };

  const handleDeleteApiary = async (apiaryIdToDelete: string) => {
    if (!user) return;
    try {
      await deleteApiary(user.uid, apiaryIdToDelete);
      if (apiaryIdToDelete === apiaryId) {

        saveLastActiveApiaryId(null, user.uid);
        navigate('/dashboard');
      } else {
        setApiaries(loadApiaries(user.uid));
        pushToast('Apiario eliminado');
      }
    } catch (error) {
      console.error('[APIARY] Error al eliminar:', error);
      pushToast('Error al eliminar el apiario', undefined, 'error');
    }
  };

  useEffect(() => {
    console.log('🟣 [DASHBOARD] useEffect de carga de datos ejecutado');
    if (import.meta.env.DEV) console.log('🟣 [DASHBOARD] User:', user ? user.uid : 'null');
    if (import.meta.env.DEV) console.log('🟣 [DASHBOARD] Apiario activo:', apiaryId);

    if (user && apiaryId) {
      console.log('🟣 [DASHBOARD] Cargando datos desde localStorage...');
      const storageKeySuffix = `_${user.uid}_${apiaryId}`;

      const loadedHives = loadHives(storageKeySuffix);
      const loadedNuclei = loadNuclei(storageKeySuffix);
      const loadedInspections = loadInspections(storageKeySuffix);
      const loadedTasks = loadTasks(storageKeySuffix);
      const loadedHarvestsData = loadHarvests(storageKeySuffix);
      const loadedBreedingLots = loadBreedingLots(user.uid, apiaryId);
      const loadedCuadernoEntries = loadCuadernoEntries(user.uid, apiaryId);
      const loadedQueens = loadQueens(user.uid, apiaryId);
      const loadedQueenHistory = loadQueenHistory(user.uid, apiaryId);
      const loadedFecundadores = loadFecundadores(user.uid, apiaryId);

      migrateLegacyCalendarScope(user.uid, apiaryId);
      const loadedEvents = loadEvents(storageKeySuffix);
      const loadedRecurringTasks = loadRecurringTasks(storageKeySuffix);
      const loadedFloweringEntries = loadFloweringEntries(storageKeySuffix);
      const loadedEventTemplates = loadEventTemplates(storageKeySuffix) as EventTemplate[];
      const loadedTreatments = loadTreatments(user.uid, apiaryId);
      const loadedInventory = loadInventory(user.uid);

      const normalizeHive = (h: Hive): Hive => {
        if (h.hasQueen !== undefined) return h;
        return { ...h, hasQueen: h.status !== 'sin_reina' };
      };
      const migratedHives = (loadedHives as Hive[]).map(normalizeHive);
      const migratedNuclei = (loadedNuclei as Hive[]).map(normalizeHive);

      const VALID_QUEEN_STATES: string[] = ['celda_real', 'virgen', 'fecundada', 'en_puesta', 'huerfano'];
      const normalizedFecundadores = (loadedFecundadores as Fecundador[]).map(f => ({
        ...f,
        queenState: ((f as { huerfano?: boolean }).huerfano ? 'huerfano' : VALID_QUEEN_STATES.includes(f.queenState) ? f.queenState : 'celda_real') as Fecundador['queenState'],
        estado: (f.estado === 'activo' || f.estado === 'promovido' ? f.estado : 'activo') as Fecundador['estado'],
      }));

      console.log('🟣 [DASHBOARD] Datos cargados:', {
        hives: migratedHives.length,
        nuclei: migratedNuclei.length,
        inspections: loadedInspections.length,
        tasks: loadedTasks.length,
        harvests: loadedHarvestsData.length,
        breedingLots: loadedBreedingLots.length,
        queens: loadedQueens.length,
      });

      setHives(migratedHives);
      setNuclei(migratedNuclei);
      setInspections(loadedInspections);
      setTasks(loadedTasks);
      setHarvests(loadedHarvestsData);
      setBreedingLots(loadedBreedingLots);
      setCuadernoEntries(loadedCuadernoEntries);
      setQueens(loadedQueens);
      setQueenHistory(loadedQueenHistory);
      setFecundadores(normalizedFecundadores);
      setEvents(loadedEvents);
      setRecurringTasks(loadedRecurringTasks);
      setFloweringEntries(loadedFloweringEntries);
      setEventTemplates(loadedEventTemplates);
      setTreatments(loadedTreatments);
      setInventory(loadedInventory);
      setLoadedScope(scopeKey);
    } else {

      setHives([]);
      setNuclei([]);
      setInspections([]);
      setTasks([]);
      setHarvests([]);
      setBreedingLots([]);
      setCuadernoEntries([]);
      setQueens([]);
      setQueenHistory([]);
      setFecundadores([]);
      setEvents([]);
      setRecurringTasks([]);
      setFloweringEntries([]);
      setEventTemplates([]);
      setTreatments([]);
      setInventory([]);
      setLoadedScope(null);
    }
  }, [user, apiaryId, dataRevision]);

  useEffect(() => {
    if (user && apiaryId && scopeKey && loadedScope === scopeKey) {
      const storageKeySuffix = `_${user.uid}_${apiaryId}`;
      saveHives(hives, storageKeySuffix);
    }
  }, [hives, user, apiaryId, scopeKey, loadedScope]);

  useEffect(() => {
    if (user && apiaryId && scopeKey && loadedScope === scopeKey) {
      const storageKeySuffix = `_${user.uid}_${apiaryId}`;
      saveNuclei(nuclei, storageKeySuffix);
    }
  }, [nuclei, user, apiaryId, scopeKey, loadedScope]);

  useEffect(() => {
    if (user && apiaryId && scopeKey && loadedScope === scopeKey) {
      const storageKeySuffix = `_${user.uid}_${apiaryId}`;
      saveInspections(inspections, storageKeySuffix);
    }
  }, [inspections, user, apiaryId, scopeKey, loadedScope]);

  useEffect(() => {
    if (user && apiaryId && scopeKey && loadedScope === scopeKey) {
      const storageKeySuffix = `_${user.uid}_${apiaryId}`;
      saveTasks(tasks, storageKeySuffix);
    }
  }, [tasks, user, apiaryId, scopeKey, loadedScope]);

  useEffect(() => {
    if (user && apiaryId && scopeKey && loadedScope === scopeKey) {
      const storageKeySuffix = `_${user.uid}_${apiaryId}`;
      saveHarvests(harvests, storageKeySuffix);
    }
  }, [harvests, user, apiaryId, scopeKey, loadedScope]);

  useEffect(() => {
    if (user && apiaryId && scopeKey && loadedScope === scopeKey) {
      saveTreatments(treatments, user.uid, apiaryId);
    }
  }, [treatments, user, apiaryId, scopeKey, loadedScope]);

  useEffect(() => {
    if (user && apiaryId && scopeKey && loadedScope === scopeKey) {
      saveBreedingLots(breedingLots, user.uid, apiaryId);
    }
  }, [breedingLots, user, apiaryId, scopeKey, loadedScope]);

  useEffect(() => {
    if (user && apiaryId && scopeKey && loadedScope === scopeKey) {
      saveCuadernoEntries(cuadernoEntries, user.uid, apiaryId);
    }
  }, [cuadernoEntries, user, apiaryId, scopeKey, loadedScope]);

  useEffect(() => {
    if (user && apiaryId && scopeKey && loadedScope === scopeKey) {
      saveQueens(queens, user.uid, apiaryId);
    }
  }, [queens, user, apiaryId, scopeKey, loadedScope]);

  useEffect(() => {
    if (user && apiaryId && scopeKey && loadedScope === scopeKey) {
      saveQueenHistory(queenHistory, user.uid, apiaryId);
    }
  }, [queenHistory, user, apiaryId, scopeKey, loadedScope]);

  useEffect(() => {
    if (user && apiaryId && scopeKey && loadedScope === scopeKey) {
      saveFecundadores(fecundadores, user.uid, apiaryId);
    }
  }, [fecundadores, user, apiaryId, scopeKey, loadedScope]);

  useEffect(() => {
    if (user && apiaryId && scopeKey && loadedScope === scopeKey) {
      saveInventory(inventory, user.uid);
    }
  }, [inventory, user, scopeKey, loadedScope]);

  useEffect(() => {
    if (user && apiaryId && scopeKey && loadedScope === scopeKey) {
      const storageKeySuffix = `_${user.uid}_${apiaryId}`;
      saveEvents(events, storageKeySuffix);
    }
  }, [events, scopeKey, loadedScope]);

  useEffect(() => {
    if (user && apiaryId && scopeKey && loadedScope === scopeKey) {
      const storageKeySuffix = `_${user.uid}_${apiaryId}`;
      saveRecurringTasks(recurringTasks, storageKeySuffix);
    }
  }, [recurringTasks, scopeKey, loadedScope]);

  useEffect(() => {
    if (user && apiaryId && scopeKey && loadedScope === scopeKey) {
      const storageKeySuffix = `_${user.uid}_${apiaryId}`;
      saveFloweringEntries(floweringEntries, storageKeySuffix);
    }
  }, [floweringEntries, scopeKey, loadedScope]);

  useEffect(() => {
    if (user && apiaryId && scopeKey && loadedScope === scopeKey) {
      const storageKeySuffix = `_${user.uid}_${apiaryId}`;
      saveEventTemplates(eventTemplates, storageKeySuffix);
    }
  }, [eventTemplates, scopeKey, loadedScope]);

  useEffect(() => {
    if (user && apiaryId && scopeKey && loadedScope === scopeKey) {
      saveNotifications(notifications);
    }
  }, [notifications, scopeKey, loadedScope]);

  useEffect(() => {
    return onDataRestored((info) => {
      pushToast(`Datos restaurados desde backup del ${info.date}`, info.entity);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return subscribeAiAlerts((a) => {
      setNotifications(prev => {
        if (prev.some(n => n.id === a.id)) return prev;
        return [{
          id: a.id,
          type: 'ia_alert' as const,
          title: a.titulo,
          description: a.descripcion,
          hiveId: a.unidadId,
          severity: a.severidad,
          read: false,
          createdAt: new Date().toISOString(),
        }, ...prev].slice(0, 50);
      });
      pushToast(a.titulo, a.descripcion);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user) return;
    setNotifications(prev => {
      const existing = new Set(prev.map(n => n.id));
      const newNotifs: Notification[] = reminders.flatMap(r => {
        const id = `${r.kind}_${r.dateKey}_${r.title}_${r.eventId || ''}`;
        if (existing.has(id)) return [];
        const type: Notification['type'] =
          r.kind === 'inspection'
            ? 'inspection_reminder'
            : r.kind === 'treatment'
            ? 'treatment'
            : r.kind === 'harvest'
            ? 'harvest'
            : 'alert';
        return [{
          id,
          type,
          title: r.title,
          description: r.description || '',
          eventId: r.eventId,
          read: false,
          createdAt: new Date().toISOString(),
        }];
      });
      if (newNotifs.length === 0) return prev;
      return [...newNotifs, ...prev].slice(0, 50);
    });
  }, [reminders, user]);

  useEffect(() => {
    if (!user) return;
    const lowItems = inventory.filter(isStockBajo);
    setNotifications(prev => {
      const stockIds = new Set(lowItems.map(i => `stock_${i.id}`));

      const kept = prev.filter(n => !(n.id.startsWith('stock_') && !stockIds.has(n.id)));
      const existing = new Set(kept.map(n => n.id));
      const newNotifs: Notification[] = lowItems.flatMap(i => {
        const id = `stock_${i.id}`;
        if (existing.has(id)) return [];
        const disp = inventoryDisponible(i);
        return [{
          id,
          type: 'stock_alert' as const,
          title: `Stock bajo: ${i.nombre}`,
          description: `${formatInventoryQuantity(disp, i.unidad)} ${i.unidad} restantes`,
          read: false,
          createdAt: new Date().toISOString(),
        }];
      });
      if (newNotifs.length === 0 && kept.length === prev.length) return prev;
      return [...newNotifs, ...kept].slice(0, 50);
    });
  }, [inventory, user]);

  const pushedIdsRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!user || settings.notifications.delivery !== 'push') return;
    if (getPushPermission() !== 'granted') return;
    const seen = pushedIdsRef.current;
    if (seen === null) {
      pushedIdsRef.current = new Set(notifications.map(n => n.id));
      return;
    }
    const cutoff = Date.now() - 5 * 60 * 1000;
    notifications
      .filter(n => !n.read && !seen.has(n.id) && new Date(n.createdAt).getTime() > cutoff)
      .forEach(n => {
        void showLocalPush({ title: n.title, body: n.description, tag: n.id });
      });
    notifications.forEach(n => seen.add(n.id));
  }, [notifications, user, settings.notifications.delivery]);

  useEffect(() => {
    if (!user || !scopeKey || loadedScope !== scopeKey) return;
    const due = treatments.filter(t => daysUntilSafeHarvest(t) <= 0);
    if (due.length === 0) return;
    setNotifications(prev => {
      const existing = new Set(prev.map(n => n.id));
      const newNotifs: Notification[] = due.flatMap(t => {
        const id = `treat_safe_${t.id}`;
        if (existing.has(id)) return [];
        const hiveCode = [...hives, ...nuclei].find(h => h.id === t.hiveId)?.code;
        return [{
          id,
          type: 'treatment' as const,
          title: `🍬 Seguro para cosechar: ${t.product}`,
          description: `Terminó el período de espera${hiveCode ? ` de ${hiveCode}` : ''}. Ya puedes cosechar con seguridad.`,
          hiveId: t.hiveId !== 'apiario' ? t.hiveId : undefined,
          read: false,
          createdAt: new Date().toISOString(),
        }];
      });
      if (newNotifs.length === 0) return prev;
      return [...newNotifs, ...prev].slice(0, 50);
    });
  }, [treatments, hives, nuclei, user, scopeKey, loadedScope]);

  const inventoryLowStockCount = useMemo(() => inventory.filter(isStockBajo).length, [inventory]);
  const inventoryAlerts = useMemo(
    () => [...inventory].filter(isStockBajo).sort((a, b) => inventoryDisponible(a) - inventoryDisponible(b)).slice(0, 5),
    [inventory]
  );

  const apiaryCoords = useMemo(() => {
    const apiary = apiaries.find((a: any) => a.id === apiaryId);
    return apiary?.coordinates ? { lat: apiary.coordinates.lat, lng: apiary.coordinates.lng } : null;
  }, [apiaries, apiaryId]);

  const {
    weather: realWeather,
    loading: weatherLoading,
    error: weatherError,
    lastUpdated: weatherLastUpdated,
    usingCache: weatherUsingCache,
    retry: retryWeather,
  } = useWeather(user?.uid, apiaryId, apiaryCoords);

  useEffect(() => {
    if (realWeather) {
      setTemp(realWeather.current.temperature);
      setWind(realWeather.current.windSpeed);
    }
  }, [realWeather]);

  const activity = Math.min(98, Math.max(5, Math.round(20 + ((temp ?? 15) - 15) * 8 - (wind ?? 8) * 1.4)));
  const selectedHive = hives.find((h) => h.id === selectedId);
  const nextHiveCode = getNextHiveCode(hives);
  const pending = tasks.filter((t) => !t.completed).length;

  const pushToast = (title: string, desc?: string, type: 'success' | 'error' = 'success') => {
    const t: Toast = { id: uid(), title, desc, type };
    setToasts((prev) => [...prev.slice(-3), t]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== t.id)), 3600);
  };

  const pushToastHives = (message: string, type: 'success' | 'error' = 'success') =>
    pushToast(message, undefined, type);

  useEffect(() => {
    const paso = congelamientoPendiente();
    if (paso) pushToast('Reporte de congelamiento', `La sesión anterior se detuvo en: ${paso}`, 'error');
  }, []);

  const addHive = (hive: Omit<Hive, 'id' | 'createdAt' | 'updatedAt'>) => {
    const newHive: Hive = {
      ...hive,
      id: uidEntidad(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setHives(prev => sortByEntityCode([...prev, newHive]));
    pushToast("Colmena agregada", `${newHive.code} - ${newHive.name || 'Sin nombre'}`);
  };

  const updateHive = (id: string, updates: Partial<Hive>) => {
    setHives(prev => prev.map(h =>
      h.id === id ? { ...h, ...updates, updatedAt: new Date().toISOString() } : h
    ));
    pushToast("Colmena actualizada");
  };

  const updateHiveEquipment = (id: string, equipamiento: Equipamiento) => {
    setHives(prev => prev.map(h =>
      h.id === id ? { ...h, equipamiento, updatedAt: new Date().toISOString() } : h
    ));
  };

  const deleteHive = (id: string) => {
    setHives(prev => prev.filter(h => h.id !== id));
    setInspections(prev => prev.filter(i => i.hiveId !== id));
    setTasks(prev => prev.filter(t => t.hiveId !== id));
    setQueens(prev => prev.filter(q => q.hiveId !== id));
    setQueenHistory(prev => prev.filter(h => h.hiveId !== id));

    if (selectedId === id) {
      setSelectedId("");
    }
    pushToast("Colmena eliminada");
  };

  const addNucleus = (nucleus: Omit<Hive, 'id' | 'createdAt' | 'updatedAt'>) => {
    const newNucleus: Hive = {
      ...nucleus,
      id: uidEntidad(),
      entityType: 'nucleo',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setNuclei(prev => sortByEntityCode([...prev, newNucleus]));
    pushToast("Núcleo agregado", `${newNucleus.code} - ${newNucleus.name || 'Sin nombre'}`);
  };

  const updateNucleus = (id: string, updates: Partial<Hive>) => {
    setNuclei(prev => prev.map(n =>
      n.id === id ? { ...n, ...updates, updatedAt: new Date().toISOString() } : n
    ));
    pushToast("Núcleo actualizado");
  };

  const deleteNucleus = (id: string) => {
    setNuclei(prev => prev.filter(n => n.id !== id));
    setInspections(prev => prev.filter(i => i.hiveId !== id));
    setTasks(prev => prev.filter(t => t.hiveId !== id));
    setQueens(prev => prev.filter(q => q.hiveId !== id));
    setQueenHistory(prev => prev.filter(h => h.hiveId !== id));

    if (selectedNucleusId === id) {
      setSelectedNucleusId(null);
    }
    pushToast("Núcleo eliminado");
  };

  const syncColonyHasQueen = (id: string) => {
    setHives(prev => prev.map(h => h.id === id && (!h.hasQueen || h.status === 'sin_reina')
      ? { ...h, hasQueen: true, status: h.status === 'sin_reina' ? 'saludable' : h.status, updatedAt: new Date().toISOString() }
      : h));
    setNuclei(prev => prev.map(n => n.id === id && (!n.hasQueen || n.status === 'sin_reina')
      ? { ...n, hasQueen: true, status: n.status === 'sin_reina' ? 'saludable' : n.status, updatedAt: new Date().toISOString() }
      : n));
  };

  const handleConvertNucleus = (nucleus: Hive) => {
    if (!user || !apiaryId) return;
    try {
      const res = convertNucleoToColmena({
        userId: user.uid,
        apiaryId,
        apiaryName,
        nucleusId: nucleus.id,
      });

      setNuclei(prev => prev.filter(n => n.id !== nucleus.id));
      setHives(prev => sortByEntityCode([...prev, res.newHive]));
      setInspections(prev => prev.map(i => (i.hiveId === nucleus.id ? { ...i, hiveId: res.newHive.id } : i)));
      setQueens(prev => prev.map(q => (q.hiveId === nucleus.id ? { ...q, hiveId: res.newHive.id } : q)));
      setQueenHistory(prev => prev.map(h => (h.hiveId === nucleus.id ? { ...h, hiveId: res.newHive.id } : h)));
      setCuadernoEntries(prev => [res.cuadernoEntry, ...prev]);

      if (selectedNucleusId === nucleus.id) {
        setSelectedNucleusId(null);
      }

      pushToast('Núcleo convertido en colmena', `${res.nucleusCode} → ${res.newHiveCode}`);
      if (!res.hasQueen) {
        pushToast('La nueva colmena no tiene reina registrada', '⚠️ Regístrala pronto');
      }
    } catch (error) {
      console.error('[TRANSFERS] Error al convertir núcleo:', error);
      pushToast('Error al convertir el núcleo', undefined, 'error');
    }
  };

  const addFecundador = (f: Fecundador) => {
    setFecundadores(prev => sortByEntityCode([...prev, f]));
  };

  const updateFecundador = (f: Fecundador, guardarInspeccion = false) => {
    const actualizado = { ...f, updatedAt: new Date().toISOString() };
    const aplicar = (lista: Fecundador[]) => lista.map(x => x.id === f.id ? actualizado : x);
    if (guardarInspeccion) {
      if (!user || !apiaryId) throw new Error('Abre el apiario antes de guardar la inspección.');
      const lista = loadFecundadores(user.uid, apiaryId);
      if (!lista.some((x) => x.id === f.id) ||
          !trySaveData('fecundadores', aplicar(lista), { userId: user.uid, apiaryId })) {
        throw new Error('No se pudo guardar la inspección en este dispositivo.');
      }
      setFecundadores(aplicar(lista));
      return;
    }
    setFecundadores(aplicar);

    const uidFec = user?.uid;
    if (uidFec && apiaryId) {
      updateColonyStatus(uidFec, apiaryId, 'fecundadores', f.id, f.queenState, undefined, 'queenState')
        .catch((error: any) => {
          console.error('[SYNC] No se pudo persistir queenState:', error);
          pushToast(
            'Estado de la reina no guardado en la nube',
            error?.code === 'permission-denied'
              ? 'Solo el propietario del fecundador puede guardar su estado.'
              : 'Se guardó solo en este dispositivo. Revisa tu conexión.',
            'error'
          );
        });
    }
  };

  const deleteFecundador = (id: string) => {
    setFecundadores(prev => prev.filter(f => f.id !== id));
  };

  const handlePromoteFecundador = (fec: Fecundador) => {
    if (!user || !apiaryId) return;
    if (fec.estado !== 'activo' || fec.queenState !== 'en_puesta') {
      pushToast('La reina debe estar en puesta', 'No se puede promover este fecundador');
      return;
    }
    const now = new Date().toISOString();
    const nuevoNucleo: Hive = {
      id: uidEntidad(),
      code: getNextNucleoCode(nuclei),
      name: fec.name,
      location: fec.location,
      status: 'saludable',
      hasQueen: true,
      queenInfo: { origin: 'criada', introducedAt: fec.fechaPuesta || now.slice(0, 10) },
      notes: [fec.notes, `Promovido desde fecundador ${fec.code}`].filter(Boolean).join('\n') || undefined,
      hiveType: fec.hiveType || (apiaryHiveTypes.length ? hiveTypeLabel(apiaryHiveTypes[0]) : undefined),
      entityType: 'nucleo',
      createdAt: now,
      updatedAt: now,
    };

    setNuclei(prev => sortByEntityCode([...prev, nuevoNucleo]));
    setFecundadores(prev => prev.map(f => f.id === fec.id
      ? {
        ...f,
        estado: 'promovido',
        promotion: { nucleoId: nuevoNucleo.id, nucleoCode: nuevoNucleo.code, fecha: now },
        historial: [...f.historial, { id: uid(), fecha: now, tipo: 'promovido', descripcion: `Promovido a núcleo ${nuevoNucleo.code}` }],
        updatedAt: now,
      }
      : f));

    const entry: CuadernoEntry = {
      id: uid(),
      date: now,
      text: `Fecundador ${fec.code} promovido a núcleo ${nuevoNucleo.code}. Reina en puesta desde ${fec.fechaPuesta || 'desconocido'}.`,
      type: 'breeding',
    };
    setCuadernoEntries(prev => [entry, ...prev]);

    try {
      addTransferRecord(user.uid, {
        tipo: 'fecundador_a_nucleo',
        entidadCodigo: fec.code,
        desdeApiarioId: apiaryId,
        hastaApiarioId: apiaryId,
        desdeApiarioNombre: apiaryName || 'Apiario',
        hastaApiarioNombre: apiaryName || 'Apiario',
        fecha: now,
      });
    } catch (error) {
      console.error('[FECUNDADORES] Error al registrar transferencia:', error);
    }

    pushToast('Fecundador promovido a núcleo', `${fec.code} → ${nuevoNucleo.code}`);
  };

  const handleShowFecundadorBreedingLot = (lotId: string) => {
    setCriaFocusLotId(lotId);
    navigateToSection('cria');
  };

  const handleTransfer = (hive: Hive, destApiaryId: string, motivo: string, fecha: string): boolean => {
    if (!user || !apiaryId) {
      pushToast('Error al transferir la colmena', undefined, 'error');
      return false;
    }
    if (!destApiaryId) {
      pushToast('Selecciona un apiario de destino', undefined, 'error');
      return false;
    }
    if (destApiaryId === apiaryId) {
      pushToast('El apiario destino debe ser diferente al actual', undefined, 'error');
      return false;
    }
    if (!fecha || Number.isNaN(fechaLocal(fecha).getTime())) {
      pushToast('La fecha del traslado no es válida', undefined, 'error');
      return false;
    }
    const dest = apiaries.find((a: any) => a.id === destApiaryId);
    if (!dest) {
      pushToast('Apiario de destino no encontrado', undefined, 'error');
      return false;
    }
    const src = apiaries.find((a: any) => a.id === apiaryId);
    const kind = hive.entityType === 'nucleo' ? 'nucleus' : 'hive';
    const motivoFinal = (motivo || '').trim() || 'Sin motivo especificado';

    try {
      const res = kind === 'hive'
        ? transferHiveToApiary({
          userId: user.uid,
          sourceApiaryId: apiaryId,
          sourceApiaryName: src?.name || apiaryName,
          destApiaryId,
          destApiaryName: dest.name || 'Apiario',
          entityId: hive.id,
          motivo: motivoFinal,
          fecha,
        })
        : transferNucleoToApiary({
          userId: user.uid,
          sourceApiaryId: apiaryId,
          sourceApiaryName: src?.name || apiaryName,
          destApiaryId,
          destApiaryName: dest.name || 'Apiario',
          entityId: hive.id,
          motivo: motivoFinal,
          fecha,
        });

      if (kind === 'hive') {
        setHives(prev => prev.filter(h => h.id !== hive.id));
        if (selectedId === hive.id) {
          setSelectedId("");
        }
      } else {
        setNuclei(prev => prev.filter(n => n.id !== hive.id));
        if (selectedNucleusId === hive.id) {
          setSelectedNucleusId(null);
        }
      }

      setInspections(prev => prev.filter(i => i.hiveId !== hive.id));
      setQueens(prev => prev.filter(q => q.hiveId !== hive.id));
      setQueenHistory(prev => prev.filter(h => h.hiveId !== hive.id));
      setCuadernoEntries(prev => [res.cuadernoEntry, ...prev]);

      const entityWord = kind === 'hive' ? 'Colmena' : 'Núcleo';
      const verb = kind === 'hive' ? 'transferida' : 'transferido';
      pushToast(`${entityWord} ${hive.code} ${verb} a ${dest.name || 'Apiario'}`, undefined, 'success');
      return true;
    } catch (error) {
      console.error('[TRANSFERS] Error al transferir:', error);
      pushToast('Error al transferir la colmena', undefined, 'error');
      return false;
    }
  };

  const handleTransferFecundador = (fecundador: Fecundador, destApiaryId: string, motivo: string, fecha: string): boolean => {
    if (!user || !apiaryId) {
      pushToast('Error al transferir el fecundador', undefined, 'error');
      return false;
    }
    if (!destApiaryId) {
      pushToast('Selecciona un apiario de destino', undefined, 'error');
      return false;
    }
    if (destApiaryId === apiaryId) {
      pushToast('El apiario destino debe ser diferente al actual', undefined, 'error');
      return false;
    }
    if (!fecha || Number.isNaN(fechaLocal(fecha).getTime())) {
      pushToast('La fecha del traslado no es válida', undefined, 'error');
      return false;
    }
    const dest = apiaries.find((a: any) => a.id === destApiaryId);
    if (!dest) {
      pushToast('Apiario de destino no encontrado', undefined, 'error');
      return false;
    }
    const src = apiaries.find((a: any) => a.id === apiaryId);
    const motivoFinal = (motivo || '').trim() || 'Sin motivo especificado';

    try {
      const res = transferFecundadorToApiary({
        userId: user.uid,
        sourceApiaryId: apiaryId,
        sourceApiaryName: src?.name || apiaryName,
        destApiaryId,
        destApiaryName: dest.name || 'Apiario',
        entityId: fecundador.id,
        motivo: motivoFinal,
        fecha,
      });

      setFecundadores(prev => prev.filter(f => f.id !== fecundador.id));
      setCuadernoEntries(prev => [res.cuadernoEntry, ...prev]);

      pushToast(`Fecundador ${fecundador.code} transferido a ${dest.name || 'Apiario'}`, `${fecundador.code} → ${res.code}`, 'success');
      return true;
    } catch (error) {
      console.error('[TRANSFERS] Error al transferir fecundador:', error);
      pushToast('Error al transferir el fecundador', undefined, 'error');
      return false;
    }
  };

  const analizarInspeccionConIA = async (inspection: Inspection, d: InspectionDraft) => {
    const isAdminUser = !!user && isEmailAdmin(user.email);
    if (!user || !isAdminUser || !navigator.onLine) { crumbFin(); return; }
    const referencias = collectInspectionPhotos(inspection).map((f) => f.data).filter(Boolean);
    const fotos = (await resolverFotosParaAnalisis(referencias, user.uid)).filter(Boolean);
    if (fotos.length === 0) { crumbFin(); return; }
    crumb('ia:inicio');
    const unidad = [...hives, ...nuclei].find((h) => h.id === inspection.hiveId);
    const tipo = unidad?.entityType === 'nucleo' ? 'Núcleo' : 'Colmena';
    const sujeto = `${tipo} ${unidad?.code ?? inspection.hiveId}`;
    const previa = inspections
      .filter((i) => i.hiveId === inspection.hiveId)
      .sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    const contexto = [
      `Registro de hoy: reina ${d.queenSeen ? 'vista' : 'NO vista'}${d.orphanColony ? ' (marcada como huérfana)' : ''}, cría ${d.brood} cuadros, miel ${d.honey} cuadros${d.honeyArc ? ' (+ reserva en arco)' : ''}, varroa ${d.varroa.toFixed(1)}%, temperamento ${d.calm}/3`,
      typeof d.framesMounted === 'number' ? `cuadros montados ${d.framesMounted}, con abejas ${d.framesWithBees ?? 0}, trabajados en el año ${d.framesWorked ?? 0}` : '',
      d.broodPattern ? `patrón de postura ${d.broodPattern}` : '',
      d.note && d.note !== 'Sin observaciones.' ? `nota del apicultor: ${d.note.slice(0, 200)}` : '',
      previa ? `Inspección anterior (${previa.date.slice(0, 10)}): cría ${previa.brood}, miel ${previa.honey}, varroa ${previa.varroa}%` : 'Sin inspecciones anteriores.',
    ].filter(Boolean).join('. ');
    const analisis = await analizarFotos({
      userId: user?.uid ?? '',
      sujeto,
      contexto,
      fotos,
      alFallar: (motivo) => pushToast('La IA no pudo revisar las fotos', motivo),
    });
    crumb('ia:fin');
    if (!analisis) { crumbFin(); return; }
    setInspections(prev => prev.map(i => (i.id === inspection.id ? { ...i, aiAnalysis: analisis } : i)));
    crumb('ia:aplicado');
    avisarHallazgos(`insp_${inspection.id}`, sujeto, analisis, inspection.hiveId);
    crumbFin();
  };

  const handleAnalizarInspeccion = async (inspectionId: string) => {
    const inspection = inspections.find((i) => i.id === inspectionId);
    if (!inspection) return;
    if (!user || !isEmailAdmin(user.email)) {
      pushToast('El análisis con IA solo está disponible para administradores');
      return;
    }
    if (!navigator.onLine) {
      pushToast('Conéctate a internet para analizar las fotos');
      return;
    }
    await analizarInspeccionConIA(inspection, inspection as unknown as InspectionDraft);
  };

  const handleInspection = (d: InspectionDraft) => {
    if (!user || !apiaryId || !scopeKey || loadedScope !== scopeKey) {
      throw new Error('Abre el apiario antes de guardar la inspección.');
    }
    crumbInicio();
    let status: HiveStatus;
    if (d.orphanColony) {
      status = 'sin_reina';
    } else if (d.varroa >= 3.0 || reservaMielBaja(d.honey, d.honeyArc)) {
      status = 'alerta';
    } else if ((d.varroa >= 1.5 && d.varroa <= 2.9) || !d.queenSeen || d.calm === 3) {
      status = 'revision';
    } else {
      status = 'saludable';
    }

    let note = d.note;
    if (status === 'sin_reina' && !note.includes('Colonia huérfana detectada')) {
      note = note.trim() ? `${note}\nColonia huérfana detectada` : 'Colonia huérfana detectada';
    }

    const inspection: Inspection = {
      id: uid(),
      hiveId: d.hiveId,
      date: new Date().toISOString(),
      queenSeen: d.queenSeen,
      brood: d.brood,
      honey: d.honey,
      varroa: d.varroa,
      calm: d.calm,
      note,
      photos: d.photos,
      framesMounted: d.framesMounted,
      framesWorked: d.framesWorked,
      framesWithBees: d.framesWithBees,
      broodPattern: d.broodPattern,
      hasSupers: d.hasSupers,
      honeyArc: d.honeyArc,
    };
    const recientes = [inspection, ...loadInspections(`_${user.uid}_${apiaryId}`)];
    if (!trySaveData('inspections', recientes, { userId: user.uid, apiaryId })) {
      crumbFin();
      throw new Error('No se pudo guardar la inspección en este dispositivo. Revisa el espacio disponible.');
    }
    setInspections(recientes);
    const aplicarEstado = (colonia: Hive) => colonia.id === d.hiveId
      ? { ...colonia, status, ...(status === 'sin_reina' ? { hasQueen: false } : {}), updatedAt: inspection.date }
      : colonia;
    setHives(prev => prev.map(aplicarEstado));
    setNuclei(prev => prev.map(aplicarEstado));
    setTasks(prev => completarVisitas(prev, inspection.hiveId, fechaLocal(inspection.date)));
    crumb('insp:guardado');
    setModalHive(null);
    setModalNucleus(null);
    pushToast(navigator.onLine ? "Inspección registrada" : "Inspección guardada sin conexión", `${unitLabel(d.hiveId)} · ${d.queenSeen ? "reina vista" : "sin ver reina"} · varroa ${d.varroa.toFixed(1)}% · Estado: ${HIVE_STATUS_LABELS[status]}`);

    void analizarInspeccionConIA(inspection, d).catch(() => crumbFin());

    if (status === 'alerta') {
      const motivo =
        d.varroa >= 3.0
          ? `varroa ${d.varroa.toFixed(1)}%`
          : `miel ${d.honey} cuadro${d.honey === 1 ? '' : 's'}`;
      const today = hoyLocal();
      setTasks(prev => {
        const alreadyPending = prev.some(
          t => t.hiveId === d.hiveId && !t.completed && t.title.startsWith('⚠️ Revisar')
        );
        if (alreadyPending) return prev;
        return [
          {
            id: uid(),
            title: `⚠️ Revisar ${unitLabel(d.hiveId)}: ${motivo}`,
            description: `Inspección del ${today} con estado de ALERTA. Prioriza el diagnóstico y el tratamiento.`,
            hiveId: d.hiveId,
            colmenaId: d.hiveId,
            dueDate: today,
            priority: 'alta',
            completed: false,
            createdAt: new Date().toISOString(),
          } as Task,
          ...prev,
        ];
      });
      setNotifications(prev => {
        const id = `alerta_${inspection.id}`;
        if (prev.some(n => n.id === id)) return prev;
        return [
          {
            id,
            type: 'alert',
            title: `Alerta en ${unitLabel(d.hiveId)}: ${motivo}`,
            description: `Inspección ${today} con estado ALERTA. Revisa la colmena y valora tratamiento.`,
            hiveId: d.hiveId,
            read: false,
            createdAt: new Date().toISOString(),
          } as Notification,
          ...prev,
        ].slice(0, 50);
      });
    }

  };

  const handleInspectNucleus = (id: string) => {
    setModalNucleus(id);
    pushToast("Inspección de núcleo", `${id}`);
  };

  const handleDeleteInspectionPhoto = (inspectionId: string, photoId: string) => {
    setInspections(prev => prev.map(i => {
      if (i.id !== inspectionId) return i;
      if (isStoragePhotoId(photoId)) {
        return { ...i, photos: (i.photos || []).filter(u => u !== photoId) };
      }
      return { ...i, fotos: (i.fotos || []).filter(p => p.id !== photoId) };
    }));
  };

  const handleDeleteInspection = (inspectionId: string) => {
    const target = inspections.find((i) => i.id === inspectionId);
    if (!target) return;
    setInspections((prev) => prev.filter((i) => i.id !== inspectionId));
    const detalle = [
      target.hiveId,
      fechaLocal(target.date).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' }),
    ].join(' · ');
    pushToast('Inspección eliminada', detalle);
  };

  const planAdmin = estadoPlan(estadoAdmins === 'loading' || (!!user && isEmailAdmin(user.email)));

  const permitirNuevaColonia = (): boolean => {
    if (puedeAgregarColonia(planAdmin, hives.length + nuclei.length)) return true;
    pushToast('Plan gratis', mensajeLimiteColonias, 'error');
    return false;
  };

  const handleAddNucleus = () => {
    if (!permitirNuevaColonia()) return;
    setShowAddNucleusModal(true);
  };

  const toggleTask = (id: string) => {
    const ahora = new Date().toISOString();
    setTasks(prev => prev.map(t => {
      if (t.id !== id) return t;
      const completed = !t.completed;
      return { ...t, completed, estado: completed ? 'completada' : 'pendiente', completedAt: completed ? ahora : undefined };
    }));
  };

  const handleDeleteTask = (id: string) => {
    console.log('🗑️ [APP] Eliminando tarea:', id);
    setTasks(prev => prev.filter(t => t.id !== id));
    console.log('🗑️ [APP] Tarea eliminada del estado, total tareas:', tasks.length - 1);
    pushToast("Tarea eliminada");
  };

  const handleSaveTask = (data: TaskFormData) => {
    console.log('[TASK] handleSaveTask: entrada con datos:', data);
    try {
      const title = data.title.trim();
      if (!title) {
        console.log('[TASK] Validación fallida: el título está vacío');
        pushToast("Error al crear la tarea", "El título es obligatorio");
        return false;
      }
      console.log('[TASK] Validación correcta, creando tarea:', title);

      const newTask: Task = {
        id: uid(),
        title,
        description: data.description?.trim() || undefined,
        dueDate: data.dueDate,
        priority: data.priority,
        tipo: data.tipo,
        recurrencia: data.tipo === 'recurrente' ? data.recurrencia : undefined,
        colmenaId: data.colmenaId || undefined,
        hiveId: data.colmenaId || undefined,
        asignado: data.asignado?.trim() || undefined,
        estado: 'pendiente',
        completed: false,
        createdAt: new Date().toISOString(),
      };

      setTasks(prev => {
        const next = [newTask, ...prev];
        console.log('[TASK] Tarea guardada en estado, total:', next.length);
        return next;
      });

      const lote = data.lote;
      if (!lote || lote.total <= 1) {
        if (newTask.colmenaId) {
          const colony = allColonies.find(c => c.id === newTask.colmenaId);
          addCuadernoEntry(`📋 Nueva tarea creada para ${colony ? `colmena ${colony.code}` : 'una colmena'}: ${title}`);
        }
        pushToast("Tarea creada", title);
      } else if (lote.indice === lote.total - 1) {

        addCuadernoEntry(`📋 ${lote.total} tareas creadas (una por colmena): ${title}`);
        pushToast(`${lote.total} tareas creadas`, title);
      }
      return true;
    } catch (error) {
      console.error('[TASK] Error al crear la tarea:', error);
      pushToast("Error al crear la tarea", String(error));
      return false;
    }
  };

  const addCalendarEvent = (eventData: { title: string; date: string; description: string }) => {
    const newEvent: CalendarEvent = {
      id: uid(),
      type: 'task',
      title: eventData.title,
      description: eventData.description,
      date: eventData.date,
      priority: 'high',
      completed: false,
      createdAt: new Date().toISOString(),
    };
    setEvents(prev => (prev.some(e => e.id === newEvent.id) ? prev : [...prev, newEvent]));
  };

  const deleteCalendarEvent = (pattern: string) => {
    setEvents(prev => prev.filter(e => e.title !== pattern));
  };

  const markNotificationAsRead = (id: string) => {
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, read: true } : n)));
  };

  const markAllNotificationsAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const handleNotificationClick = (notification?: Notification) => {

    if (notification?.type === 'ia_alert' && notification.hiveId) {
      const id = notification.hiveId;
      const esFecundador = fecundadores.some(f => f.id === id);
      const esNucleo = nuclei.some(n => n.id === id);
      const esColmena = hives.some(h => h.id === id);
      if (esFecundador || esNucleo || esColmena) {
        startTransition(() => {
          setActiveSection('colmenas');
          if (esFecundador) {
            setFocusAnchor('anchor-fecundadores');
            setFocusFecundadorId(id);
          } else if (esNucleo) {
            setFocusAnchor('anchor-nucleos');
            setSelectedNucleusId(id);
          } else {
            setFocusAnchor('anchor-colmenas');
            setSelectedId(id);
          }
        });
        return;
      }
    }
    navigateToSection('calendario');
  };

  const addCuadernoEntry = (text: string) => {
    const entry: CuadernoEntry = {
      id: uid(),
      date: new Date().toISOString(),
      text,
      type: 'breeding',
    };
    setCuadernoEntries(prev => [entry, ...prev]);
  };

  const allColonies = [...hives, ...nuclei];
  const getHiveCode = (hiveId: string) => allColonies.find(h => h.id === hiveId)?.code ?? '';

  const getColonyLabel = (id: string) => {
    const colony = allColonies.find(c => c.id === id);
    return colony ? `${colony.code}${colony.name ? ` · ${colony.name}` : ''}` : '—';
  };

  const getLotLabel = (id: string) => {
    const lot = breedingLots.find(l => l.id === id);
    return lot
      ? `Lote ${id.slice(-6).toUpperCase()} · ${lot.tipo}`
      : `Lote ${id.slice(-6).toUpperCase()}`;
  };

  const handleOpenRegisterQueen = (hive: Hive) => {
    setQueenModal({ open: true, hive, queen: null, mode: 'create' });
  };

  const handleOpenEditQueen = (queen: Queen) => {
    const hive = allColonies.find(h => h.id === queen.hiveId) ?? null;
    setQueenModal({ open: true, hive, queen, mode: 'edit' });
  };

  const handleOpenChangeQueen = (queen: Queen, hive: Hive) => {
    setQueenModal({ open: true, hive, queen, mode: 'change' });
  };

  const handleCloseQueenModal = () => {
    setQueenModal(prev => ({ ...prev, open: false }));
  };

  const handleQueenSubmit = (data: QueenFormData, reason?: QueenChangeReason) => {
    const { queen, mode, hive } = queenModal;
    const now = new Date().toISOString();
    const hiveId = queen?.hiveId || hive?.id;
    if (!hiveId) {
      handleCloseQueenModal();
      return;
    }

    if (mode === 'edit' && queen) {
      setQueens(prev => prev.map(q => q.id === queen.id ? { ...q, ...data } : q));
      pushToast('Reina actualizada', getHiveCode(hiveId));
    } else {
      const newQueen: Queen = {
        id: uid(),
        hiveId,
        ...data,
        estado: 'activa',
        createdAt: now,
      };
      if (mode === 'change' && queen) {
        setQueens(prev => [
          newQueen,
          ...prev.map(q => q.id === queen.id ? ({ ...q, estado: 'cambiada', fechaCambio: now } as Queen) : q),
        ]);
        setQueenHistory(prev => [{
          id: uid(),
          hiveId,
          queenId: newQueen.id,
          fecha: now,
          razon: reason ?? 'recambio',
        }, ...prev]);
        pushToast('Cambio de reina registrado', getHiveCode(hiveId));
      } else {
        setQueens(prev => [newQueen, ...prev]);
        pushToast(mode === 'change' ? 'Cambio de reina registrado' : 'Reina registrada', getHiveCode(hiveId));
      }
    }

    syncColonyHasQueen(hiveId);
    handleCloseQueenModal();
  };

  const handleMarkQueenLost = (queen: Queen, nota: string) => {
    const now = new Date().toISOString();
    setQueens(prev => prev.map(q => q.id === queen.id
      ? { ...q, estado: 'perdida', fechaCambio: now, notas: nota ? nota : q.notas }
      : q
    ));
    setQueenHistory(prev => [{
      id: uid(),
      hiveId: queen.hiveId,
      queenId: queen.id,
      fecha: now,
      razon: 'perdida',
      nota: nota || undefined,
    }, ...prev]);
    pushToast('Reina marcada como perdida', getHiveCode(queen.hiveId));
    setLostQueen(null);
  };

  const handleAssignQueenFromLot = (lotId: string, hiveId: string) => {
    const lot = breedingLots.find(l => l.id === lotId);
    if (!lot) return;
    const now = new Date().toISOString();
    const newQueen: Queen = {
      id: uid(),
      hiveId,
      fechaNacimiento: now.split('T')[0],
      origen: 'lote',
      loteId: lotId,
      colorAño: queenColorForYear(new Date().getFullYear()),
      caracteristicas: [],
      notas: 'Reina asignada desde lote de cría',
      estado: 'activa',
      createdAt: now,
    };
    setQueens(prev => [newQueen, ...prev]);
    syncColonyHasQueen(hiveId);
    pushToast('Reina asignada a colmena', getHiveCode(hiveId));
  };

  const handleAssignFecundadorQueen = (fec: Fecundador, destinoId: string) => {
    const now = new Date().toISOString();
    const nueva: Queen = {
      id: uid(),
      hiveId: destinoId,
      fechaNacimiento: fec.fechaNacimiento || now.split('T')[0],
      origen: fec.breedingLotId ? 'lote' : 'propia',
      loteId: fec.breedingLotId,
      colorAño: queenColorForYear(new Date().getFullYear()),
      caracteristicas: [],
      notas: `Reina asignada desde el fecundador ${fec.code}`,
      estado: 'activa',
      createdAt: now,
    };
    setQueens(prev => [nueva, ...prev]);
    syncColonyHasQueen(destinoId);
  };

  const breedingAlertCount = breedingLots.filter((lot) => {
    if (lot.estado !== 'enRealeras' && lot.estado !== 'enjauladas') return false;
    const days = differenceInDays(fechaLocal(lot.fechaEnjauladoEstimada), new Date());
    return days >= 0 && days <= 1;
  }).length;

  const oldQueenCount = queens.filter(q => q.estado === 'activa' && getQueenAlert(q)?.nivel === 'vieja').length;

  const navigateToSection = (section: ViewSection, anchorId: string | null = null) => {
    startTransition(() => {
      setActiveSection(section);
      setFocusAnchor(anchorId);
    });
    if (user?.uid) {
      saveLastView(section, user.uid);
      saveDashboardUltimaVista({ section }, user.uid);
    }

    if (
      section !== 'asistente-ia' &&
      section !== 'cajas-trampa' &&
      typeof window !== 'undefined' &&
      /^\/dashboard\/(asistente-ia|cajas-trampa)\/?$/.test(window.location.pathname)
    ) {
      window.history.replaceState(window.history.state, '', '/dashboard');
    }
  };

  useEffect(() => {
    if (activeSection !== 'asistente-ia' && iaFullscreen) setIaFullscreen(false);
  }, [activeSection, iaFullscreen]);

  const salirAsistente = () => {
    setIaFullscreen(false);
    navigateToSection('panel');
    navigate('/dashboard');
  };

  useEffect(() => {
    let cancelado = false;
    const precargar = () => {
      if (cancelado) return;
      void Promise.all([dashboardPanel.preload(), hivesSection.preload()]).catch(() => {
      });
    };

    const g = globalThis as {
      requestIdleCallback?: (cb: () => void) => number;
      cancelIdleCallback?: (h: number) => void;
    };
    const usaIdle = typeof g.requestIdleCallback === 'function';
    const id = usaIdle
      ? g.requestIdleCallback!(precargar)
      : (setTimeout(precargar, 1200) as unknown as number);
    return () => {
      cancelado = true;
      if (usaIdle) g.cancelIdleCallback?.(id);
      else clearTimeout(id);
    };
  }, []);

  const goToHiveAnchor = useCallback(
    (anchorId: string) => {
      navigateToSection('colmenas', anchorId);
    },
    [navigateToSection]
  );

  useEffect(() => {
    if (!user) return;

    if (initialSection) {
      startTransition(() => setActiveSection(initialSection));
      return;
    }
    const savedView = loadDashboardUltimaVista(user.uid);
    const saved =
      savedView && isViewSection(savedView.section) ? savedView.section : loadLastView(user.uid);
    startTransition(() => {
      setActiveSection(isViewSection(saved) ? saved : 'panel');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, initialSection]);

  const qrAtendidoRef = useRef(false);
  useEffect(() => {
    if (qrAtendidoRef.current || !user) return;
    const params = new URLSearchParams(window.location.search);
    const tieneQr = params.get('u') || params.get('c') || params.get('f');
    if (!tieneQr) return;
    if (hives.length === 0 && nuclei.length === 0 && fecundadores.length === 0) return; 
    const r = resolverUnidad(window.location.href, hives, nuclei, fecundadores);
    qrAtendidoRef.current = true;
    window.history.replaceState(null, '', window.location.pathname);
    if (!r) return;
    startTransition(() => {
      setActiveSection('colmenas');
      if (r.tipo === 'fecundador') {
        setFocusAnchor('anchor-fecundadores');
        setFocusFecundadorId(r.unidad.id);
      } else {
        setFocusAnchor(r.tipo === 'colmena' ? 'anchor-colmenas' : 'anchor-nucleos');
        if (r.tipo === 'colmena') setSelectedId(r.unidad.id);
        else setSelectedNucleusId(r.unidad.id);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, hives, nuclei, fecundadores]);

  const jumpTo = (id: string) => {
    if (id === 'asistente-ia') {
      navigateToSection('asistente-ia');
      navigate('/dashboard/asistente-ia');
      return;
    }

    if (id === 'cajas-trampa') {
      navigateToSection('cajas-trampa');
      navigate('/dashboard/cajas-trampa');
      return;
    }
    navigateToSection(id as ViewSection);
  };

  const consumeAnchor = useCallback(() => setFocusAnchor(null), []);
  const consumeFocusFecundador = useCallback(() => setFocusFecundadorId(null), []);

  const returnToSelection = () => {
    saveUltimaVista('/seleccionar', user?.uid);
    navigate('/seleccionar');
  };

  const handlePromoteTrapToNucleus = (box: TrapBox, capture: TrapCapture): string | null => {
    if (!user || !apiaryId) return null;
    const now = new Date().toISOString();
    const nuevoNucleo: Hive = {
      id: uidEntidad(),
      code: getNextNucleoCode(nuclei),
      name: box.name || 'Núcleo desde caja trampa',
      location: formatCoordinates(box.location.lat, box.location.lng),
      status: 'saludable',
      hasQueen: false,
      notes:
        [
          box.notes,
          capture.notes,
          `Capturado en caja trampa ${box.id} (${box.type}, ${capture.size})`,
        ]
          .filter(Boolean)
          .join('\n') || undefined,
      hiveType: apiaryHiveTypes.length ? hiveTypeLabel(apiaryHiveTypes[0]) : undefined,
      entityType: 'nucleo',
      createdAt: now,
      updatedAt: now,
    };
    setNuclei((prev) => sortByEntityCode([...prev, nuevoNucleo]));
    pushToast('Núcleo creado', `${nuevoNucleo.code} — ${nuevoNucleo.name}`);
    return nuevoNucleo.code;
  };

  return (
    <div className="relative min-h-screen pb-20 lg:pb-0">

      <SelectionBackdrop fixed />
      <LivingHive bees="desktop" />

      {!(activeSection === 'asistente-ia' && iaFullscreen) && (
        <ResponsiveHeader
          onNavigate={jumpTo}
          onSettings={() => setShowSettingsPage(true)}
          onHome={returnToSelection}
          onChangeSection={returnToSelection}
          onNavigateSubsection={goToHiveAnchor}
          activeSection={activeSection}
          notifications={notifications}
          onMarkAsRead={markNotificationAsRead}
          onMarkAllAsRead={markAllNotificationsAsRead}
          onNotificationClick={handleNotificationClick}
          inventoryAlertsCount={inventoryLowStockCount}
        />
      )}

      <div className="relative z-10">

        <main className="relative w-full space-y-12 sm:space-y-16 md:space-y-20 px-4 pb-10 pt-6 sm:px-6 lg:px-12 xl:px-16 sm:pt-8 md:pt-10">
          {activeSection === 'panel' && (
            <FadeInUp>
              <IntroHead temp={temp} wind={wind} activity={activity} apiaryName={apiaryName} apiaryLocation={apiaryLocation} apiaryHiveType={apiaryHiveTypes.map(hiveTypeLabel).join(' + ')} />
            </FadeInUp>
          )}

          {activeSection === 'panel' && (
              <section
                key="panel"
              >
                <SectionSuspense>
                <DashboardPanel
                  hives={hives}
                  tasks={tasks}
                  inspections={inspections}
                  harvests={harvests}
                  onNavigate={(section) => navigateToSection(section as ViewSection)}
                  onAddHive={() => { if (permitirNuevaColonia()) setShowAddHiveModal(true); }}
                  onAddInspection={() => setModalHive(selectedId || hives[0]?.id || null)}
                  onAddTask={() => {
                    navigateToSection('tareas');
                  }}
                  weather={realWeather ? {
                    temperature: realWeather.current.temperature,
                    wind: realWeather.current.windSpeed,
                    condition: getWeatherDescription(realWeather.current.weatherCode),
                    rainProbability: realWeather.daily[0]?.precipitationProbability ?? 0,
                    weatherCode: realWeather.current.weatherCode,
                    isDay: realWeather.current.isDay,
                  } : undefined}
                  weatherLoading={weatherLoading}
                  weatherError={weatherError}
                  weatherLastUpdated={weatherLastUpdated}
                  weatherUsingCache={weatherUsingCache}
                  onRetryWeather={retryWeather}
                  breedingAlerts={{
                    lotesProximosEnjaulado: breedingAlertCount,
                    onNavigate: () => navigateToSection('cria'),
                  }}
queenAlerts={{
                  reinasViejas: oldQueenCount,
                  onNavigate: () => navigateToSection('colmenas'),
                }}
                inventoryAlerts={inventoryAlerts}
                apiaryName={apiaryName}
                  apiaryLocation={apiaryLocation}
                  onChangeApiary={handleChangeApiary}
                  onCreateApiary={() => setShowCreateApiaryModal(true)}
                  onManageApiaries={() => setShowManageApiariesModal(true)}
                  apiaries={apiaries}
                  currentApiaryId={apiaryId}
                  onSelectApiary={(id) => {
                    if (id) {

                      saveLastActiveApiaryId(id, user?.uid);
                      navigate(`/dashboard/${id}`);
                    } else {
                      navigate('/dashboard');
                    }
                  }}
                  reminders={reminders}
                  polinizacionCount={new Set(polinizacionCodes).size}
                  polinizacionCodes={polinizacionCodes}
                />
                </SectionSuspense>
              </section>
            )}

            {activeSection === 'colmenas' && (
              <section
                key="colmenas"
              >
                <SectionSuspense>
                <HivesSection
                  hives={hives}
                  nuclei={nuclei}
                  apiaryHiveTypes={apiaryHiveTypes}
                  focusAnchor={focusAnchor}
                  polinizacionCodes={polinizacionCodes}
                  onAnchorConsumed={consumeAnchor}
                  selectedHiveId={selectedId}
                  selectedNucleusId={selectedNucleusId}
                  onSelectHive={setSelectedId}
                  onSelectNucleus={setSelectedNucleusId}
                  onScanFecundador={(id) => {
                    startTransition(() => {
                      setActiveSection('colmenas');
                      setFocusAnchor('anchor-fecundadores');
                      setFocusFecundadorId(id);
                    });
                  }}
                  focusFecundadorId={focusFecundadorId}
                  onFocusFecundadorConsumed={consumeFocusFecundador}
                  onAddHive={() => { if (permitirNuevaColonia()) setShowAddHiveModal(true); }}
                  onAddNucleus={handleAddNucleus}
                  onEditHive={(hive: Hive) => setEditingHive(hive)}
                  onEditNucleus={(nucleus: Hive) => setEditingNucleus(nucleus)}
                  onDeleteHive={deleteHive}
                  onDeleteNucleus={deleteNucleus}
                  onInspectHive={(id) => setModalHive(id)}
                  onInspectNucleus={handleInspectNucleus}
                  onShowToast={pushToastHives}
                  onUpdateHivePhotos={(id, fotos) => updateHive(id, { fotos })}
                  onUpdateNucleusPhotos={(id, fotos) => updateNucleus(id, { fotos })}
                  onUpdateEquipment={updateHiveEquipment}
                  onDeleteInspection={handleDeleteInspection}
                  onAnalyzeInspection={handleAnalizarInspeccion}
                  onDeleteInspectionPhoto={handleDeleteInspectionPhoto}
                  inspections={inspections}
                  nextHiveCode={nextHiveCode}
                  queens={queens}
                  onRegisterQueen={handleOpenRegisterQueen}
                  onEditQueen={handleOpenEditQueen}
                  onChangeQueen={handleOpenChangeQueen}
                  onMarkQueenLost={setLostQueen}
                  breedingLots={breedingLots}
                  onShowQueenLot={(loteId) => {
                    setCriaFocusLotId(loteId);
                    navigateToSection('cria');
                  }}
                  apiaries={apiaries}
                  currentApiaryId={apiaryId}
                  onConvertNucleus={handleConvertNucleus}
                  onTransfer={handleTransfer}
                  fecundadores={fecundadores}
                  onFecundadorToast={pushToast}
                  onAddFecundadorCuaderno={addCuadernoEntry}
                  onCreateFecundador={addFecundador}
                  onUpdateFecundador={updateFecundador}
                  onDeleteFecundador={deleteFecundador}
                  onPromoteFecundador={handlePromoteFecundador}
                  onAssignFecundadorQueen={handleAssignFecundadorQueen}
                  onShowFecundadorBreedingLot={handleShowFecundadorBreedingLot}
                  onTransferFecundador={handleTransferFecundador}
                />
                </SectionSuspense>
              </section>
            )}

            {activeSection === 'cria' && (
              <section
                key="cria"
              >
                <BreedingSection
                  hives={hives}
                  nuclei={nuclei}
                  breedingLots={breedingLots}
                  onUpdateLots={setBreedingLots}
                  onAddCalendarEvent={addCalendarEvent}
                  onDeleteCalendarEvent={deleteCalendarEvent}
                  onAddCuadernoEntry={addCuadernoEntry}
                  onShowToast={pushToast}
                  queens={queens}
                  focusLotId={criaFocusLotId}
                  onConsumeFocusLot={() => setCriaFocusLotId(null)}
                  onAssignQueenFromLot={handleAssignQueenFromLot}
                />
              </section>
            )}

            {activeSection === 'estadisticas' && (
              <section
                key="estadisticas"
              >
                <SectionHead
                  kicker="Análisis y métricas"
                  title="Estadísticas"
                  right={<p className="font-mono text-xs text-husk">datos en tiempo real</p>}
                />
                <StatsSection
                  hives={hives}
                  nuclei={nuclei}
                  fecundadores={fecundadores}
                  inspections={inspections}
                  tasks={tasks}
                  harvests={harvests}
                  breedingLots={breedingLots}
                  storageSuffix={user && apiaryId ? `_${user.uid}_${apiaryId}` : ''}
                />
              </section>
            )}

            {activeSection === 'calendario' && (
              <section
                key="calendario"
              >
                <SectionHead
                  kicker="Planificación y eventos"
                  title="Calendario"
                  right={<p className="font-mono text-xs text-husk">gestiona tus actividades</p>}
                />
                <CalendarSection
                  hives={hives}
                  events={events}
                  onEventsChange={setEvents}
                  recurringTasks={recurringTasks}
                  onRecurringTasksChange={setRecurringTasks}
                  floweringEntries={floweringEntries}
                  onFloweringEntriesChange={setFloweringEntries}
                  eventTemplates={eventTemplates}
                  onEventTemplatesChange={setEventTemplates}
                  breedingLots={breedingLots}
                  apiaries={apiaries}
                  apiaryName={apiaryName}
                  treatments={treatments}
                  onTreatmentsChange={setTreatments}
                  colonies={[...hives, ...nuclei]}
                />
              </section>
            )}

            {activeSection === 'produccion' && (
              <section
                key="produccion"
              >
                <SectionHead
                  kicker="Báscula y alzas"
                  title="Cosecha de miel"
                  right={<p className="font-mono text-xs text-husk">registro de producción</p>}
                />
                <Production
                  hives={hives}
                  suffix={user && apiaryId ? `_${user.uid}_${apiaryId}` : ''}
                  harvests={harvests}
                  onHarvestsChange={setHarvests}
                  tasks={tasks}
                  onTasksChange={setTasks}
                />
              </section>
            )}

            {activeSection === 'registro' && (
              <section
                key="registro"
              >
                <SectionHead
                  kicker="Diario del apicultor"
                  title="Cuaderno de Campo"
                  right={<p className="font-mono text-xs text-husk">notas del apiario</p>}
                />
                <CuadernoDiario
                  entries={cuadernoEntries}
                  colonias={allColonies}
                  onAdd={(n) =>
                    setCuadernoEntries(prev => [
                      { id: uid(), date: n.date, text: n.text, type: 'general', categoria: n.categoria, colonyId: n.colonyId },
                      ...prev,
                    ])
                  }
                  onDelete={(id) => setCuadernoEntries(prev => prev.filter(e => e.id !== id))}
                />
              </section>
            )}

            {activeSection === 'tareas' && (
              <section
                key="tareas"
              >
                <SectionHead
                  kicker="Gestión de pendientes"
                  title="Tareas"
                  right={<p className="font-mono text-xs text-husk">{pending} pendientes</p>}
                />
                <PlanInspecciones
                  key={scopeKey}
                  colonias={allColonies}
                  inspecciones={inspections}
                  tareas={tasks}
                  onInspeccionar={(colonia) => {
                    if (nuclei.some((nucleo) => nucleo.id === colonia.id)) setModalNucleus(colonia.id);
                    else setModalHive(colonia.id);
                  }}
                  onProgramar={(revisiones, fecha) => {
                    const ahora = new Date();
                    setTasks((prev) => agregarVisitas(prev, revisiones, fecha, ahora));
                  }}
                />
                <TasksSection tasks={tasks} hives={allColonies} onToggle={toggleTask} onSaveTask={handleSaveTask} onDelete={handleDeleteTask} />
              </section>
            )}

            {activeSection === 'comparador-colonias' && (
              <section key="comparador-colonias">
                <SectionHead kicker="Control de Colmenas" title="Comparador de colonias" />
                <SectionSuspense>
                  <ComparadorColonias
                    key={scopeKey}
                    colonias={allColonies}
                    inspecciones={inspections}
                    cosechas={harvests}
                    onAbrirFicha={(id) => {
                      setColoniaParaFicha(id);
                      navigateToSection('ficha-colonia');
                    }}
                  />
                </SectionSuspense>
              </section>
            )}

            {activeSection === 'ficha-colonia' && (
              <section key="ficha-colonia">
                <SectionHead kicker="Control de Colmenas" title="Ficha de colonia" />
                <SectionSuspense>
                  <FichaColonia
                    key={scopeKey}
                    colonias={allColonies}
                    coloniaInicial={coloniaParaFicha}
                    inspecciones={inspections}
                    tratamientos={treatments}
                    cosechas={harvests}
                    cambios={queenHistory}
                    notas={cuadernoEntries}
                    onInspeccionar={(colonia) => {
                      if (nuclei.some((nucleo) => nucleo.id === colonia.id)) setModalNucleus(colonia.id);
                      else setModalHive(colonia.id);
                    }}
                  />
                </SectionSuspense>
              </section>
            )}

            {activeSection === 'inventario' && (
              <section
                key="inventario"
              >
                <InventorySection items={inventory} onChange={setInventory} onShowToast={pushToast} />
              </section>
            )}

            {activeSection === 'transferencias' && (
              <section
                key="transferencias"
              >
                <SectionHead
                  kicker="Movimientos entre apiarios y promociones"
                  title="Historial de Transferencias"
                  right={<p className="font-mono text-xs text-husk">registros automáticos</p>}
                />
                <TransferHistorySection userId={user?.uid || ''} apiaries={apiaries} onShowToast={pushToast} />
              </section>
            )}

            {activeSection === 'polinizacion' && (
              <section
                key="polinizacion"
              >
                <PolinizacionSection userId={user?.uid || ''} hives={hives} onShowToast={pushToast} />
              </section>
            )}

            {activeSection === 'cajas-trampa' && (
              <section
                key="cajas-trampa"
              >
                <CajasTrampaSection
                  userId={user?.uid || ''}
                  apiaryId={apiaryId}
                  apiaryName={apiaryName}
                  apiaries={apiaries.map((a: Apiary) => ({ id: a.id, name: a.name }))}
                  onShowToast={pushToast}
                  onPromoteToNucleus={handlePromoteTrapToNucleus}
                />
              </section>
            )}

            {activeSection === 'asistente-ia' && (
              <section
                key="asistente-ia"
              >
                <SectionSuspense>
                <AsistenteIA
                  userId={user?.uid ?? ''}
                  apiaryName={apiaryName}
                  apiaryLocation={apiaryLocation}
                  apiaryHiveTypes={apiaryHiveTypes}
                  hives={hives}
                  nuclei={nuclei}
                  fecundadores={fecundadores}
                  inspections={inspections}
                  harvests={harvests}
                  datos={{ tasks, treatments, breedingLots, queens, events, floweringEntries, cuadernoEntries, inventory, polinizacion: polinizacionContratos }}
                  onShowToast={pushToast}
                  fullscreen={iaFullscreen}
                  onToggleFullscreen={() => setIaFullscreen((v) => !v)}
                  onExit={salirAsistente}
                />
                </SectionSuspense>
              </section>
            )}

        </main>
      </div>

      <InspectionModal
        open={modalHive !== null}
        hives={hives}
        inspections={inspections}
        initialHive={modalHive ?? selectedId}
        onClose={() => setModalHive(null)}
        onSubmit={handleInspection}
      />

      <InspectionModal
        open={modalNucleus !== null}
        hives={nuclei}
        inspections={inspections}
        initialHive={modalNucleus ?? (selectedNucleusId || '')}
        onClose={() => setModalNucleus(null)}
        onSubmit={handleInspection}
      />

      <AddHiveModal
        open={showAddHiveModal || editingHive !== null}
        hive={editingHive}
        existingCodes={hives.map(h => h.code)}
        existingLocations={hives.map(h => h.location || '')}
        apiaryHiveTypes={apiaryHiveTypes}
        entityType="colmena"
        onClose={() => {
          setShowAddHiveModal(false);
          setEditingHive(null);
        }}
        onSave={(hive) => {
          if (editingHive) {
            updateHive(editingHive.id, hive);
          } else {
            addHive(hive as Omit<Hive, 'id' | 'createdAt' | 'updatedAt'>);
          }
          setShowAddHiveModal(false);
          setEditingHive(null);
        }}
      />

      <AddHiveModal
        open={showAddNucleusModal || editingNucleus !== null}
        hive={editingNucleus}
        existingCodes={nuclei.map(n => n.code)}
        existingLocations={nuclei.map(n => n.location || '')}
        apiaryHiveTypes={apiaryHiveTypes}
        entityType="nucleo"
        onClose={() => {
          setShowAddNucleusModal(false);
          setEditingNucleus(null);
        }}
        onSave={(nucleus) => {
          if (editingNucleus) {
            updateNucleus(editingNucleus.id, nucleus);
          } else {
            addNucleus(nucleus as Omit<Hive, 'id' | 'createdAt' | 'updatedAt'>);
          }
          setShowAddNucleusModal(false);
          setEditingNucleus(null);
        }}
      />

      {showSettingsPage && (
        <SettingsPage onClose={() => setShowSettingsPage(false)} />
      )}

      <AnimatePresence>
        {queenModal.open && (
          <QueenForm
            open={queenModal.open}
            hive={queenModal.hive}
            queen={queenModal.queen}
            mode={queenModal.mode}
            breedingLots={breedingLots}
            getLotLabel={getLotLabel}
            onClose={handleCloseQueenModal}
            onSubmit={handleQueenSubmit}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {lostQueen && (
          <QueenLostModal
            queen={lostQueen}
            getColonyLabel={getColonyLabel}
            onClose={() => setLostQueen(null)}
            onConfirm={handleMarkQueenLost}
          />
        )}
      </AnimatePresence>

      <CreateApiaryModal
        open={showCreateApiaryModal}
        onClose={() => setShowCreateApiaryModal(false)}
        onCreated={handleApiaryCreated}
      />

      <ManageApiariesModal
        open={showManageApiariesModal}
        apiaries={apiaries}
        currentApiaryId={apiaryId}
        onClose={() => setShowManageApiariesModal(false)}
        onUpdate={handleUpdateApiary}
        onDelete={handleDeleteApiary}
      />

      <div className="fixed bottom-24 lg:bottom-5 right-5 z-[60] flex w-72 flex-col gap-2">
        <AnimatePresence>
          {toasts.map((t) => {
            const isError = t.type === 'error';
            return (
              <motion.div
                key={t.id}
                className={`card flex items-start gap-3 p-4 shadow-[0_16px_40px_rgba(0,0,0,.5)] ${isError ? 'border-coral/40' : 'border-honey/40'}`}
                variants={toastVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
              >
                <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${isError ? 'bg-coral text-cream' : 'bg-honey text-ink'}`}>
                  {isError ? (
                    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  ) : (
                    <IconCheck className="h-3.5 w-3.5" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className={`text-sm font-semibold ${isError ? 'text-coral' : 'text-cream'}`}>{t.title}</p>
                  {t.desc && <p className="mt-0.5 truncate font-mono text-[11px] text-husk">{t.desc}</p>}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}

