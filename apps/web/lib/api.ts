/**
 * Cliente de la API de PULSO IA (FastAPI). Ver apps/backend/README.md → "Login desde la web".
 *
 * - Todas las peticiones van al mismo origen bajo /api/* y Next las reenvía a la API (rewrite de
 *   next.config.ts, destino NEXT_PUBLIC_API_URL). Igual en desarrollo y en producción: no depende
 *   de CORS y la cookie de refresh es del propio sitio.
 * - La API pone el refresh token en una cookie httpOnly con Path=/api/auth (COOKIE_PATH), así el
 *   navegador solo la envía a /api/auth/refresh y /api/auth/logout.
 * - Access token (JWT, 15 min) en memoria y espejado en sessionStorage (muere al cerrar la
 *   pestaña; nunca en localStorage). Cada petición lleva `Authorization: Bearer <token>`. Ante un
 *   401 se intenta una vez POST /auth/refresh y se repite la petición.
 * - NEXT_PUBLIC_API_URL vacía desactiva la API: el panel lo explica en vez de cargar datos.
 */

import type { Agreement, ContractAlert, TechSupport } from "@/data/mockContracts";

const DEFAULT_API_URL = "https://api.147-224-236-134.sslip.io";

const RAW_URL = process.env.NEXT_PUBLIC_API_URL;
/** `undefined` → valor por defecto; cadena vacía → API desactivada. */
export const API_URL = (RAW_URL === undefined ? DEFAULT_API_URL : RAW_URL.trim()).replace(/\/+$/, "");
export const API_ENABLED = API_URL.length > 0;

const TOKEN_KEY = "pulso.access_token";

/** Prefijo del rewrite de next.config.ts. */
const PROXY_BASE = "/api";

const urlFor = (path: string) => `${PROXY_BASE}${path}`;

// --- Tipos de la API --------------------------------------------------------------------------

export interface Usuario {
  id: number;
  email: string;
  nombre: string;
  rol: string;
}

interface TokenOut {
  access_token: string;
  token_type?: string;
  expira_en_segundos: number;
  usuario: Usuario;
}

export interface Corte {
  run_id: number;
  cutoff_at: string;
  /** Último día con datos (YYYY-MM-DD). */
  fecha_corte: string;
  contratos: number;
}

export interface Zona {
  zona_id: string;
  centro_lat: number;
  centro_lng: number;
  contratos: number;
  priorizadas: number;
  /** Puntaje promedio de la zona, en [0, 1]. */
  riesgo_promedio: number;
  /** Contratos con cobertura GPS < 50 % o sin datos (no es inactividad). Opcional: API anterior. */
  sin_senal?: number;
  /** Contratos con km de 7 días < 60 % de su promedio de 28. */
  caida_actividad?: number;
}

export interface MapaZonas {
  run_id: number;
  cutoff_at: string;
  zonas: Zona[];
  otras_zonas: { contratos: number; priorizadas: number };
  min_contratos_por_zona: number;
  tamano_celda_km: number;
}

export interface Aprobacion {
  id: number;
  clientCode: string;
  runId: number;
  mensajeHash: string;
  creadoEn: string;
  contract: ContractAlert;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// --- Token ------------------------------------------------------------------------------------

let accessToken: string | null = null;

function readStoredToken(): string | null {
  if (accessToken) return accessToken;
  if (typeof window === "undefined") return null;
  try {
    accessToken = window.sessionStorage.getItem(TOKEN_KEY);
  } catch {
    accessToken = null;
  }
  return accessToken;
}

function setToken(token: string | null) {
  accessToken = token;
  if (typeof window === "undefined") return;
  try {
    if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
    else window.sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // sessionStorage bloqueado (modo privado estricto): el token vive solo en memoria.
  }
}

export function hasStoredSession(): boolean {
  return API_ENABLED && Boolean(readStoredToken());
}

// --- Núcleo -----------------------------------------------------------------------------------

async function errorFrom(res: Response): Promise<ApiError> {
  let message = `La API respondió ${res.status}.`;
  try {
    const body = (await res.json()) as { detail?: unknown };
    if (typeof body.detail === "string") message = body.detail;
    else if (Array.isArray(body.detail)) {
      // 422 de FastAPI: [{loc, msg, type}, ...]
      message = body.detail
        .map((d: { loc?: unknown[]; msg?: string }) => {
          const field = Array.isArray(d.loc) ? d.loc.filter((x) => x !== "body").join(".") : "";
          return field ? `${field}: ${d.msg}` : d.msg;
        })
        .join(" · ");
    }
  } catch {
    // cuerpo vacío o no JSON
  }
  return new ApiError(res.status, message);
}

async function rawFetch(path: string, init: RequestInit = {}, token = readStoredToken()): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  try {
    return await fetch(urlFor(path), { ...init, headers, credentials: "include" });
  } catch {
    throw new ApiError(0, "No se pudo contactar el servidor. Revisa tu conexión e inténtalo de nuevo.");
  }
}

let refreshing: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  try {
    const res = await rawFetch("/auth/refresh", { method: "POST" }, null);
    if (!res.ok) return false;
    const data = (await res.json()) as TokenOut;
    setToken(data.access_token);
    return true;
  } catch {
    return false;
  }
}

/**
 * Pide un access token nuevo con la cookie httpOnly de refresh. Comparte la promesa en curso.
 * La API rota el refresh token en cada uso: si otra pestaña lo renovó al mismo tiempo, nuestro
 * intento llega con la cookie vieja y falla. Por eso se reintenta una vez, ya con la cookie nueva.
 */
async function refresh(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      if (await tryRefresh()) return true;
      await new Promise((r) => setTimeout(r, 400));
      return await tryRefresh();
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/** Se emite en `window` cuando la sesión terminó (401 que ni el refresh pudo salvar). */
export const SESSION_EXPIRED_EVENT = "pulso:session-expired";

function notifySessionExpired() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!API_ENABLED) throw new ApiError(0, "La API no está configurada (NEXT_PUBLIC_API_URL vacía).");
  const hadSession = Boolean(readStoredToken());
  let res = await rawFetch(path, init);
  if (res.status === 401 && (await refresh())) res = await rawFetch(path, init);
  if (res.status === 401) {
    setToken(null);
    if (hadSession) notifySessionExpired();
  }
  if (!res.ok) throw await errorFrom(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

// --- Autenticación ----------------------------------------------------------------------------

export async function login(email: string, password: string): Promise<Usuario> {
  if (!API_ENABLED) throw new ApiError(0, "La API no está configurada (NEXT_PUBLIC_API_URL vacía).");
  const res = await rawFetch("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }, null);
  if (!res.ok) throw await errorFrom(res);
  const data = (await res.json()) as TokenOut;
  setToken(data.access_token);
  return data.usuario;
}

export const me = () => request<Usuario>("/auth/me");

/** Recupera la sesión al recargar la pestaña. Sin token guardado no toca la red (modo demo);
 *  si el token venció, `me()` lo renueva con la cookie de refresh. */
export async function restoreSession(): Promise<Usuario | null> {
  if (!API_ENABLED || !readStoredToken()) return null;
  try {
    return await me();
  } catch (e) {
    // 401: la sesión terminó (request ya borró el token). Otro error (red caída, 5xx): la sesión
    // puede seguir viva, así que se conserva el token y se informa el motivo.
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  }
}

export async function logout(): Promise<void> {
  try {
    if (API_ENABLED && readStoredToken()) await rawFetch("/auth/logout", { method: "POST" });
  } finally {
    setToken(null);
  }
}

// --- Datos ------------------------------------------------------------------------------------

/** Semanas disponibles, de la más reciente a la más antigua. */
export async function getCortes(): Promise<Corte[]> {
  const cortes = await request<Corte[]>("/cortes");
  return [...cortes].sort((a, b) => b.fecha_corte.localeCompare(a.fecha_corte));
}

const runQuery = (runId?: number) => (runId === undefined ? "" : `?run_id=${encodeURIComponent(runId)}`);

/**
 * Contratos de la corrida con la salida del servidor (`model`: probabilidad, puntaje, rank,
 * exclusiones de la política). Si la API es anterior y no trae `model`, se completa con
 * GET /alertas (la misma priorización del servidor), así el panel nunca recalcula el riesgo con
 * la fórmula de la demo.
 */
/**
 * El alias camelCase del servidor convierte `gps_coverage_7d` en `gpsCoverage7D` (D mayúscula).
 * Sin esto la ficha no veía la cobertura del modelo: mostraba la de la última semana (otro número
 * que la etiqueta "GPS N% cobertura") y la columna Δ actividad quedaba vacía.
 */
function normalizarModelo(c: ContractAlert): ContractAlert {
  if (!c.model) return c;
  const m = c.model as ContractAlert["model"] & { gpsCoverage7D?: number; distanceRatio7D28D?: number };
  return {
    ...c,
    model: {
      ...m,
      gpsCoverage7d: m.gpsCoverage7d ?? m.gpsCoverage7D ?? undefined,
      distanceRatio7d28d: m.distanceRatio7d28d ?? m.distanceRatio7D28D ?? undefined,
    },
  };
}

export async function getContractAlerts(runId?: number): Promise<ContractAlert[]> {
  let list = (await request<ContractAlert[]>(`/web/contract-alerts${runQuery(runId)}`)).map(normalizarModelo);
  // Si todos los contratos traen la misma razón km 7d/28d (p. ej. 1.0 de relleno), no es una medición:
  // se trata como "sin dato" para no mostrar "0 %" de cambio en toda la cartera.
  const razones = new Set(list.map((c) => c.model?.distanceRatio7d28d).filter((r) => r != null));
  if (list.length > 1 && razones.size === 1) {
    list = list.map((c) => (c.model ? { ...c, model: { ...c.model, distanceRatio7d28d: undefined } } : c));
  }
  if (list.length === 0 || list.every((c) => c.model)) return list;

  const byCode = new Map<string, AlertaServidor>();
  for (let offset = 0; ; offset += 500) {
    const page = await request<{ total: number; items: AlertaServidor[] }>(
      `/alertas?solo_priorizadas=false&limite=500&offset=${offset}${runId === undefined ? "" : `&run_id=${encodeURIComponent(runId)}`}`,
    );
    for (const a of page.items) byCode.set(a.client_code, a);
    if (page.items.length < 500 || offset + 500 >= page.total) break;
  }
  return list.map((c) => {
    const a = byCode.get(c.contractId);
    if (c.model || !a) return c;
    // API anterior: el motivo llega con nombres de variables y coeficientes; se pasa a palabras.
    const legible = (v: string) => v.replace(/^sin_dato:/, "sin dato de ").replace(/_/g, " ").trim();
    const suben = Object.entries(a.feature_contributions ?? {})
      .map(([k, v]) => [k, Number(v)] as const)
      .filter(([, v]) => v > 0)
      .sort((x, y) => y[1] - x[1])
      .slice(0, 3)
      .map(([k]) => legible(k));
    const lista = suben.length <= 1 ? suben.join("") : `${suben.slice(0, -1).join(", ")} y ${suben[suben.length - 1]}`;
    const crudo = /^Motivo del modelo:/.test(c.agentReason);
    const tagCrudo = (t: string) => /^[a-z_:]+ [+-]\d/.test(t);
    const level = a.risk_level === "low" || a.risk_level === "medium" || a.risk_level === "high" ? a.risk_level : undefined;
    return {
      ...c,
      agentReason: crudo
        ? suben.length
          ? `Lo que más sube el riesgo según el modelo: ${lista}.`
          : "El modelo no encontró señales que suban el riesgo en este corte."
        : c.agentReason,
      agentEvidenceTags: [
        ...suben.filter(() => c.agentEvidenceTags.some(tagCrudo)).map((s) => s.charAt(0).toUpperCase() + s.slice(1)),
        ...c.agentEvidenceTags.filter((t) => !tagCrudo(t)),
        ...(a.estado_cartera === "en_mora" ? ["Ya en mora: en gestión"] : []),
      ],
      model: {
        probability: a.final_probability,
        score: a.puntaje,
        rank: a.rank,
        prioritized: a.priorizada,
        excluded: a.excluida,
        rulesApplied: a.reglas_aplicadas,
        riskLevel: level,
        portfolioStatus: a.estado_cartera ?? undefined,
        signalState: a.estado_senal,
        gpsCoverage7d: a.gps_coverage_7d ?? undefined,
        distanceRatio7d28d: a.distance_ratio_7d_28d ?? undefined,
      },
    };
  });
}

export const getZonas = (runId?: number) => request<MapaZonas>(`/alertas/zonas${runQuery(runId)}`);

// --- Asistente que explica la predicción (POST /asistente/contratos/{codigo}) ------------------

export interface TurnoAsistente {
  rol: "analista" | "asistente";
  texto: string;
}

export interface RespuestaAsistente {
  respuesta: string;
  /** gemini = LLM externo; local = explicación armada en el servidor (sin clave o si Gemini falla). */
  fuente: "gemini" | "local";
  pregunta_enviada: string;
  /** Exactamente lo que salió hacia el LLM: cifras del modelo, sin código, placa ni zona. */
  datos_enviados: Record<string, unknown>;
}

export const getEstadoAsistente = () => request<{ ia_externa: boolean }>("/asistente/estado");

export const preguntarAsistente = (clientCode: string, pregunta: string | null, historial: TurnoAsistente[]) =>
  post<RespuestaAsistente>(`/asistente/contratos/${encodeURIComponent(clientCode)}`, {
    pregunta: pregunta?.slice(0, 400) || null,
    historial: historial.slice(-6).map((t) => ({ ...t, texto: t.texto.slice(0, 2000) })),
  });

// --- Entregable 2: riesgo por cuota (GET /alertas/cuotas) ---------------------------------------

export type EstadoPago = "pagada_a_tiempo" | "pagada_con_atraso" | "pago_parcial" | "sin_pago" | "sin_dato";

export interface CuotaEnRiesgo {
  client_code: string;
  vehicle_code: string;
  installment_number: number;
  /** YYYY-MM-DD */
  due_date: string;
  probability: number;
  risk_level: "low" | "medium" | "high" | null;
  /** 1 = la cuota más riesgosa de la corrida. */
  risk_rank: number | null;
  /** Entra en el top 20 %. */
  is_prioritized: boolean;
  feature_contributions: Record<string, unknown>;
  estado_pago: EstadoPago;
  delay_days: number | null;
  /** El contrato ya tiene una cuota vencida hace 7+ días sin completar. */
  en_mora: boolean;
  ultima_gestion_en: string | null;
  ultima_gestion_resultado: string | null;
}

export interface ListaCuotas {
  run_id: number;
  cutoff_at: string;
  fecha_corte: string;
  total: number;
  priorizadas: number;
  /** Cuotas de contratos sin mora: donde está la prevención. */
  al_dia: number;
  por_dia: { fecha: string; cuotas: number; priorizadas: number }[];
  filtradas: number;
  items: CuotaEnRiesgo[];
}

export interface FiltroCuotas {
  runId?: number;
  soloAlDia?: boolean;
  soloTop?: boolean;
  /** YYYY-MM-DD: solo las que vencen ese día. */
  dia?: string | null;
  buscar?: string;
  limite?: number;
  offset?: number;
}

/** Una página de cuotas, filtrada en el servidor. Los totales y `por_dia` son de toda la corrida. */
export function getCuotas(f: FiltroCuotas = {}) {
  const p = new URLSearchParams({ limite: String(f.limite ?? 50), offset: String(f.offset ?? 0) });
  if (f.runId !== undefined) p.set("run_id", String(f.runId));
  if (f.soloAlDia) p.set("solo_al_dia", "true");
  if (f.soloTop) p.set("solo_priorizadas", "true");
  if (f.dia) {
    p.set("desde", f.dia);
    p.set("hasta", f.dia);
  }
  const q = f.buscar?.trim();
  if (q) p.set("buscar", q.slice(0, 20));
  return request<ListaCuotas>(`/alertas/cuotas?${p}`);
}

const contractPath = (clientCode: string) => `/web/contract-alerts/${encodeURIComponent(clientCode)}`;

/** Firma del analista sobre el texto exacto del WhatsApp. 409 si ese texto ya se aprobó. */
export const approveMessage = (clientCode: string, mensaje: string, runId?: number) =>
  post<Aprobacion>(`${contractPath(clientCode)}/aprobar`, { mensaje, runId });

export const registerAgreement = (clientCode: string, agreement: Agreement, runId?: number) =>
  post<ContractAlert>(`${contractPath(clientCode)}/acuerdo`, { ...agreement, runId });

/** La API exige driverConfirmed = true (si no, 422). */
export const registerTechSupport = (clientCode: string, support: TechSupport, runId?: number) =>
  post<ContractAlert>(`${contractPath(clientCode)}/soporte-tecnico`, { ...support, runId });

// --- Cobranza: gestiones, acuerdos y agenda ---------------------------------------------------
// No dependen de una corrida del modelo: basta con que el contrato exista en risk.contracts.

export type Canal = "llamada" | "whatsapp" | "sms" | "visita" | "otro";
export type ResultadoGestion = "contactado" | "no_contesta" | "acuerdo" | "averia_confirmada" | "rechaza" | "otro";
export type TipoAcuerdo = "pago_total" | "pago_parcial" | "reprogramacion" | "otro";
export type EstadoAcuerdo = "pendiente" | "cumplido" | "incumplido" | "cancelado";

export const CANAL_LABEL: Record<Canal, string> = {
  llamada: "Llamada",
  whatsapp: "WhatsApp",
  sms: "SMS",
  visita: "Visita",
  otro: "Otro",
};

export const RESULTADO_LABEL: Record<ResultadoGestion, string> = {
  contactado: "Contactado",
  no_contesta: "No contesta",
  acuerdo: "Acuerdo de pago",
  averia_confirmada: "Avería confirmada",
  rechaza: "Rechaza",
  otro: "Otro",
};

export const TIPO_ACUERDO_LABEL: Record<TipoAcuerdo, string> = {
  pago_total: "Pago total",
  pago_parcial: "Pago parcial",
  reprogramacion: "Reprogramación",
  otro: "Otro",
};

export interface GestionIn {
  client_code: string;
  prediction_id?: number | null;
  canal: Canal;
  resultado: ResultadoGestion;
  comentario?: string | null;
  /** Obligatorio si resultado = "acuerdo"; prohibido en otro caso. */
  acuerdo?: {
    tipo: TipoAcuerdo;
    monto?: number | null;
    fecha_compromiso?: string | null;
    fecha_seguimiento: string;
    detalle?: string | null;
  } | null;
  /** Solo si resultado = "averia_confirmada". */
  soporte?: { descripcion: string } | null;
}

export interface GestionOut {
  id: number;
  client_code: string;
  canal: Canal;
  resultado: ResultadoGestion;
  comentario: string | null;
  creado_en: string;
  acuerdo: { id: number; fecha_seguimiento: string; estado: EstadoAcuerdo } | null;
  soporte: { id: number; estado: string } | null;
}

/** Un acuerdo pendiente en la agenda. El analista solo recibe los suyos (lo filtra el backend). */
export interface Seguimiento {
  id: number;
  client_code: string;
  vehicle_code: string;
  tipo: TipoAcuerdo;
  /** Decimal serializado por FastAPI como texto. */
  monto: string | number | null;
  fecha_compromiso: string | null;
  fecha_seguimiento: string;
  vencido: boolean;
  detalle: string | null;
  gestion_id: number;
  gestor: string;
}

export const registerGestion = (body: GestionIn) => post<GestionOut>("/gestiones", body);

export function getSeguimientos(opts: { desde?: string; hasta?: string; incluirVencidos?: boolean } = {}) {
  const q = new URLSearchParams();
  if (opts.desde) q.set("desde", opts.desde);
  if (opts.hasta) q.set("hasta", opts.hasta);
  q.set("incluir_vencidos", String(opts.incluirVencidos ?? true));
  return request<Seguimiento[]>(`/seguimientos?${q}`);
}

/** Cerrar (cumplido / incumplido / cancelado) o reprogramar. El analista solo edita los suyos (403). */
export const updateAcuerdo = (
  id: number,
  body: { estado?: EstadoAcuerdo; fecha_seguimiento?: string; detalle?: string },
) => request<{ id: number; estado: EstadoAcuerdo; fecha_seguimiento: string }>(`/acuerdos/${encodeURIComponent(id)}`, {
  method: "PATCH",
  body: JSON.stringify(body),
});

/** Fecha de hoy en Lima (YYYY-MM-DD): el backend valida fechas contra ese día. */
export function todayLima(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(d);
}

// --- Políticas (Reglas Lego) ------------------------------------------------------------------

/** Única política que usa la cola semanal (seed y migraciones del backend). */
export const POLICY_NAME = "cobranza-semanal";

export type CampoRegla =
  | "final_probability"
  | "financial_probability"
  | "mobility_probability"
  | "evidence_quality"
  | "gps_coverage_7d"
  | "distance_ratio_7d_28d"
  | "estado_senal"
  | "risk_level"
  | "ultima_gestion_resultado"
  | "soporte_estado";

/** Pieza "si <campo> <op> <valor> entonces <ajuste | excluir>" (politicas/reglas.py). */
export interface Regla {
  nombre: string;
  campo: CampoRegla;
  op: "eq" | "ne" | "lt" | "lte" | "gt" | "gte" | "in";
  valor: number | string | (number | string)[];
  ajuste?: number;
  excluir?: boolean;
  activa?: boolean;
}

export interface Politica {
  policy_version_id: number;
  policy_name: string;
  version: number;
  prioritization_ratio: number;
  rounding_rule: "floor" | "ceil" | "nearest";
  prediction_horizon_days: number;
  target_definition_version: string;
  rules: Regla[];
  is_active: boolean;
  effective_from: string | null;
  created_at: string;
  created_by: number | null;
}

export interface PoliticaVersion extends Politica {
  creado_por: string | null;
}

const policyPath = (name: string) => `/politicas/${encodeURIComponent(name)}`;

/** 404 si la política aún no existe en la base (la crea quien carga el modelo). */
export const getPolicy = (name = POLICY_NAME) => request<Politica>(policyPath(name));

export const getPolicyVersions = (name = POLICY_NAME) =>
  request<PoliticaVersion[]>(`${policyPath(name)}/versiones`);

/** Guarda una versión nueva y la deja activa. Solo supervisor y admin (403 para analista). */
export const publishPolicy = (
  body: { prioritization_ratio?: number; rounding_rule?: Politica["rounding_rule"]; rules: Regla[] },
  name = POLICY_NAME,
) => post<Politica>(policyPath(name), body);

/** Una fila de cobranza.alertas después de aplicar las reglas (alertas/schemas.py → Alerta). */
export interface AlertaServidor {
  prediction_id: number;
  run_id: number;
  fecha_corte: string;
  client_code: string;
  vehicle_code: string;
  final_probability: number;
  financial_probability: number | null;
  mobility_probability: number | null;
  risk_level: string | null;
  risk_rank: number | null;
  evidence_quality: number | null;
  gps_coverage_7d: number | null;
  distance_ratio_7d_28d: number | null;
  estado_senal: "normal" | "sin_senal" | "caida_actividad" | "sin_datos";
  ultima_gestion_resultado: string | null;
  soporte_estado: string | null;
  estado_cartera?: "al_dia" | "en_mora" | null;
  feature_contributions?: Record<string, number>;
  puntaje: number;
  reglas_aplicadas: string[];
  excluida: boolean;
  rank: number;
  priorizada: boolean;
}

export interface Simulacion {
  run_id: number;
  cutoff_at: string;
  total: number;
  priorizadas: number;
  /** client_code que pasan a priorizarse / dejan de priorizarse frente a la política activa. */
  entran: string[];
  salen: string[];
  items: AlertaServidor[];
}

/** Ranking de la corrida con estas reglas, sin guardar nada. Lo puede pedir cualquier rol. */
export const simulatePolicy = (body: {
  run_id?: number;
  prioritization_ratio?: number;
  rules: Regla[];
}) => post<Simulacion>("/alertas/simular", body);

// --- Ficha del contrato -----------------------------------------------------------------------

export type EstadoSoporte = "solicitado" | "en_atencion" | "resuelto" | "descartado";

export const ESTADO_SOPORTE_LABEL: Record<EstadoSoporte, string> = {
  solicitado: "Solicitado",
  en_atencion: "En atención",
  resuelto: "Resuelto",
  descartado: "Descartado",
};

export const ESTADO_ACUERDO_LABEL: Record<EstadoAcuerdo, string> = {
  pendiente: "Pendiente",
  cumplido: "Cumplido",
  incumplido: "Incumplido",
  cancelado: "Cancelado",
};

export interface SoporteServidor {
  id: number;
  descripcion: string;
  estado: EstadoSoporte;
  creado_en: string;
  resuelto_en: string | null;
}

export interface AcuerdoServidor {
  id: number;
  tipo: TipoAcuerdo;
  monto: string | number | null;
  fecha_compromiso: string | null;
  fecha_seguimiento: string;
  estado: EstadoAcuerdo;
  detalle: string | null;
}

export interface GestionFicha {
  id: number;
  client_code: string;
  canal: Canal;
  resultado: ResultadoGestion;
  comentario: string | null;
  creado_en: string;
  acuerdo: AcuerdoServidor | null;
  soporte: SoporteServidor | null;
  gestor: string;
}

export interface Cuota {
  installment_number: number;
  due_date: string;
  payment_count: number;
  first_payment_date: string | null;
  completed_date: string | null;
  delay_days: number | null;
  payment_comment: string | null;
}

export interface IndicadoresGps {
  dias_con_datos: number;
  km_por_dia: number | null;
  km_por_dia_ultimos_7: number | null;
  km_por_dia_previos_21: number | null;
  minutos_manejo_por_dia: number | null;
  cobertura_promedio: number | null;
  dias_casi_sin_senal: number;
  eventos_manipulacion: number;
  eventos_fuera_de_linea: number;
  eventos_exceso_velocidad: number;
}

export interface Ficha {
  contrato: { client_code: string; vehicle_code: string };
  corrida: { run_id: number; cutoff_at: string; total: number; priorizadas: number };
  alerta: AlertaServidor | null;
  /** Cortes anteriores, del más reciente al más antiguo. */
  historial: Omit<AlertaServidor, "puntaje" | "reglas_aplicadas" | "excluida" | "rank" | "priorizada">[];
  cuotas: Cuota[];
  gestiones: GestionFicha[];
  gps: IndicadoresGps;
  serie_gps: { fecha: string; km: number | null; cobertura: number | null }[];
}

export const getFicha = (clientCode: string, runId?: number) =>
  request<Ficha>(`/contratos/${encodeURIComponent(clientCode)}${runQuery(runId)}`);

/** Un solo contrato en el formato del panel: para refrescarlo tras un cambio sin recargar la corrida. */
export const getContractAlert = (clientCode: string, runId?: number) =>
  request<ContractAlert>(`${contractPath(clientCode)}${runQuery(runId)}`);

/** El analista solo edita los soportes de sus gestiones (403). */
export const updateSoporte = (id: number, estado: EstadoSoporte) =>
  request<SoporteServidor & { client_code: string }>(`/soportes/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ estado }),
  });

// --- Roles ------------------------------------------------------------------------------------

export type Rol = "admin" | "supervisor" | "analista";

export const ROL_LABEL: Record<Rol, string> = {
  admin: "Administrador",
  supervisor: "Supervisor",
  analista: "Analista",
};

/** Lo que cada rol puede hacer. Refleja deps.py del backend (Admin, Supervisor, UsuarioActual):
 *  la web solo oculta lo que el servidor de todos modos rechazaría con 403. */
export const PERMISOS = {
  /** Ver alertas, ficha, mapa; aprobar mensajes y registrar gestiones. */
  operar: ["admin", "supervisor", "analista"],
  /** Guardar una nueva versión de las Reglas Lego (POST /politicas/{nombre}). */
  editarPoliticas: ["admin", "supervisor"],
  /** Vistas de gestión (Policy Lab, Modelo y entregables): el analista no las necesita para operar. */
  supervisar: ["admin", "supervisor"],
  /** /usuarios/*: crear, cambiar rol, desactivar, restablecer, cerrar sesiones. */
  gestionarUsuarios: ["admin"],
} as const satisfies Record<string, readonly Rol[]>;

export type Permiso = keyof typeof PERMISOS;

export function puede(user: Pick<Usuario, "rol"> | null | undefined, permiso: Permiso): boolean {
  return Boolean(user && (PERMISOS[permiso] as readonly string[]).includes(user.rol));
}

// --- Usuarios (solo admin) --------------------------------------------------------------------

export type EstadoUsuario = "activo" | "pendiente" | "bloqueado" | "desactivado";

export interface UsuarioAdmin {
  id: number;
  email: string;
  nombre: string;
  rol: Rol;
  estado: EstadoUsuario;
  ultimo_login: string | null;
  creado_en: string;
  en_linea: boolean;
  ultima_actividad: string | null;
  ultima_ip: string | null;
  invitacion_vence: string | null;
}

export interface Acceso {
  creado_en: string;
  resultado: "exitoso" | "activacion" | "clave_incorrecta" | "bloqueado" | "inactivo";
  ip: string | null;
  user_agent: string | null;
}

/** El token se muestra UNA sola vez; el enlace es <web>/activar#<token>. */
export interface InvitacionEmitida {
  token: string;
  tipo: "activacion" | "restablecer";
  expira_en: string;
}

export interface InvitacionInfo {
  email: string;
  nombre: string;
  /** Rol con el que entrará (opcional: API anterior). */
  rol?: string;
  tipo: "activacion" | "restablecer";
  expira_en: string;
}

const userPath = (id: number) => `/usuarios/${encodeURIComponent(id)}`;

export const listUsers = () => request<UsuarioAdmin[]>("/usuarios");

export const createUser = (body: { email: string; nombre: string; rol: Rol }) =>
  post<{ usuario: UsuarioAdmin; invitacion: InvitacionEmitida }>("/usuarios", body);

export const updateUser = (id: number, body: { nombre?: string; rol?: Rol; activo?: boolean }) =>
  request<UsuarioAdmin>(userPath(id), { method: "PATCH", body: JSON.stringify(body) });

export const resetUser = (id: number) => post<InvitacionEmitida>(`${userPath(id)}/restablecer`);

export const closeUserSessions = (id: number) => post<void>(`${userPath(id)}/cerrar-sesiones`);

export const unlockUser = (id: number) => post<UsuarioAdmin>(`${userPath(id)}/desbloquear`);

export const getUserAccess = (id: number, limite = 20) =>
  request<Acceso[]>(`${userPath(id)}/accesos?limite=${limite}`);

/** Enlace que el admin comparte con la persona. El token va en el fragmento (#): no viaja al servidor. */
/**
 * Enlace de activación. NEXT_PUBLIC_SITE_URL fija el dominio público (así un enlace creado desde
 * un entorno local apunta igual al sitio real); sin ella, el dominio desde el que se crea.
 */
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
export const invitationLink = (token: string) =>
  `${SITE_URL || (typeof window === "undefined" ? "" : window.location.origin)}/activar#${token}`;

// --- Activación de cuenta (sin sesión) --------------------------------------------------------

/** Valida el enlace antes de pedir la clave. 404 si venció o ya se usó. */
export async function getInvitation(token: string): Promise<InvitacionInfo> {
  if (!API_ENABLED) throw new ApiError(0, "La API no está configurada (NEXT_PUBLIC_API_URL vacía).");
  const res = await rawFetch("/auth/invitacion", { method: "POST", body: JSON.stringify({ token }) }, null);
  if (!res.ok) throw await errorFrom(res);
  return (await res.json()) as InvitacionInfo;
}

/** Elige la clave con el enlace (un solo uso). Deja la sesión iniciada en esta pestaña. */
export async function activateAccount(token: string, password: string): Promise<Usuario> {
  if (!API_ENABLED) throw new ApiError(0, "La API no está configurada (NEXT_PUBLIC_API_URL vacía).");
  const res = await rawFetch("/auth/activar", { method: "POST", body: JSON.stringify({ token, password }) }, null);
  if (!res.ok) throw await errorFrom(res);
  const data = (await res.json()) as TokenOut;
  setToken(data.access_token);
  return data.usuario;
}

/** Mínimo que exige el backend (core/security.py → LARGO_MINIMO_PASSWORD). */
export const MIN_PASSWORD = 10;

// --- Utilidades -------------------------------------------------------------------------------

/** "2026-11-29" → "S48" (semana ISO), igual que las semanas de weeklyActivityHistory. */
export function isoWeekLabel(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `S${String(week).padStart(2, "0")}`;
}

const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

/** "2026-11-29" → "29 Nov 2026", el formato de WEEKS en mockContracts.ts. */
export function shortDate(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
