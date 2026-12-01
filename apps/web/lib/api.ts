/**
 * Cliente de la API de PULSO IA (FastAPI). Ver apps/backend/README.md → "Login desde la web".
 *
 * - Base URL desde NEXT_PUBLIC_API_URL. Si la variable existe pero está vacía, el panel queda en
 *   modo demo (mockContracts.ts) y no intenta conectarse.
 * - En desarrollo o en localhost las peticiones van al proxy de Next (/api/pulso/* y /auth/*, ver
 *   next.config.ts), del mismo origen: no dependen de que la API tenga localhost en CORS_ORIGINS.
 *   En producción se llama directo a NEXT_PUBLIC_API_URL.
 * - Access token (JWT, 15 min) en memoria y espejado en sessionStorage (muere al cerrar la
 *   pestaña; nunca en localStorage). El refresh token es una cookie httpOnly que pone la API.
 * - Cada petición lleva `Authorization: Bearer <token>`. Ante un 401 se intenta una vez
 *   POST /auth/refresh y se repite la petición.
 */

import type { Agreement, ContractAlert, TechSupport } from "@/data/mockContracts";

const DEFAULT_API_URL = "https://api.147-224-236-134.sslip.io";

const RAW_URL = process.env.NEXT_PUBLIC_API_URL;
/** `undefined` → valor por defecto; cadena vacía → API desactivada (solo demo). */
export const API_URL = (RAW_URL === undefined ? DEFAULT_API_URL : RAW_URL.trim()).replace(/\/+$/, "");
export const API_ENABLED = API_URL.length > 0;

const TOKEN_KEY = "pulso.access_token";

/** Prefijo del proxy de next.config.ts. */
const PROXY_BASE = "/api/pulso";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/** true en `next dev` (incluye red local y túneles) o al servir la app desde localhost. */
export function usesProxy(): boolean {
  if (process.env.NODE_ENV === "development") return true;
  return typeof window !== "undefined" && LOCAL_HOSTS.has(window.location.hostname);
}

/** URL final de `path`. Por el proxy, /auth/* va sin prefijo para que viaje la cookie (Path=/auth). */
function urlFor(path: string): string {
  if (!usesProxy()) return `${API_URL}${path}`;
  return path.startsWith("/auth/") ? path : `${PROXY_BASE}${path}`;
}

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
    throw new ApiError(
      0,
      usesProxy()
        ? "No se pudo contactar la API a través del proxy local. Revisa que el servidor de Next esté corriendo."
        : "No se pudo contactar la API. Revisa tu conexión o la configuración de CORS.",
    );
  }
}

let refreshing: Promise<boolean> | null = null;

/** Pide un access token nuevo con la cookie httpOnly de refresh. Comparte la promesa en curso. */
async function refresh(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const res = await rawFetch("/auth/refresh", { method: "POST" }, null);
      if (!res.ok) return false;
      const data = (await res.json()) as TokenOut;
      setToken(data.access_token);
      return true;
    } catch {
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!API_ENABLED) throw new ApiError(0, "La API no está configurada (NEXT_PUBLIC_API_URL vacía).");
  let res = await rawFetch(path, init);
  if (res.status === 401 && (await refresh())) res = await rawFetch(path, init);
  if (res.status === 401) setToken(null);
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
  } catch {
    setToken(null);
    return null;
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

export const getContractAlerts = (runId?: number) =>
  request<ContractAlert[]>(`/web/contract-alerts${runQuery(runId)}`);

export const getZonas = (runId?: number) => request<MapaZonas>(`/alertas/zonas${runQuery(runId)}`);

const contractPath = (clientCode: string) => `/web/contract-alerts/${encodeURIComponent(clientCode)}`;

/** Firma del analista sobre el texto exacto del WhatsApp. 409 si ese texto ya se aprobó. */
export const approveMessage = (clientCode: string, mensaje: string, runId?: number) =>
  post<Aprobacion>(`${contractPath(clientCode)}/aprobar`, { mensaje, runId });

export const registerAgreement = (clientCode: string, agreement: Agreement, runId?: number) =>
  post<ContractAlert>(`${contractPath(clientCode)}/acuerdo`, { ...agreement, runId });

/** La API exige driverConfirmed = true (si no, 422). */
export const registerTechSupport = (clientCode: string, support: TechSupport, runId?: number) =>
  post<ContractAlert>(`${contractPath(clientCode)}/soporte-tecnico`, { ...support, runId });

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
