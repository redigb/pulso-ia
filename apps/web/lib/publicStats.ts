import { cacheLife } from "next/cache";

/**
 * Cifras agregadas de la corrida vigente para la landing pública: GET /publico/resumen.
 * Es el único dato de negocio que la API entrega sin login y no trae códigos, placas ni
 * coordenadas (apps/backend/app/modulos/publico). Se pide desde el servidor de Next y se cachea:
 * la corrida cambia una vez por semana. Si la API no responde, devuelve `null` y la landing
 * muestra sus textos de siempre.
 */

export interface PublicStats {
  cutoff_at: string;
  /** Último día con datos (YYYY-MM-DD, hora de Lima). */
  fecha_corte: string;
  semanas_analizadas: number;
  contratos: number;
  priorizadas: number;
  ratio_priorizacion: number;
  niveles: { low: number; medium: number; high: number };
  senal: { normal: number; sin_senal: number; caida_actividad: number; sin_datos: number };
  zonas_monitoreadas: number;
}

const API_TARGET = (
  process.env.API_PROXY_TARGET ||
  process.env.NEXT_PUBLIC_API_URL ||
  "https://api.147-224-236-134.sslip.io"
).replace(/\/+$/, "");

function isPublicStats(d: unknown): d is PublicStats {
  const s = d as PublicStats;
  return (
    typeof s?.fecha_corte === "string" &&
    Number.isFinite(s.contratos) &&
    Number.isFinite(s.priorizadas) &&
    Number.isFinite(s.ratio_priorizacion) &&
    typeof s.niveles === "object" &&
    typeof s.senal === "object"
  );
}

export async function getPublicStats(): Promise<PublicStats | null> {
  "use cache";
  try {
    const res = await fetch(`${API_TARGET}/publico/resumen`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: unknown = await res.json();
    if (!isPublicStats(data) || data.contratos <= 0) throw new Error("respuesta inesperada");
    cacheLife("hours");
    return data;
  } catch {
    // Reintentar pronto: un fallo no debe dejar la landing sin datos durante una hora.
    cacheLife("minutes");
    return null;
  }
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "2026-11-29" → "29 nov 2026" sin depender de la zona horaria del servidor. */
export function formatFechaCorte(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MESES[m - 1] ?? ""} ${y}`;
}

export const formatInt = (n: number) => new Intl.NumberFormat("es-PE").format(n);

export const formatPct = (ratio: number) => `${Math.round(ratio * 100)}`;
