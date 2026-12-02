"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  CloudDownload,
  CloudUpload,
  History,
  Loader2,
} from "lucide-react";
import {
  ApiError,
  getPolicy,
  getPolicyVersions,
  publishPolicy,
  puede,
  simulatePolicy,
  type Simulacion,
  type Politica,
  type PoliticaVersion,
  type Usuario,
} from "@/lib/api";
import { fromServerPolicy, matchesServer, serverDiff, toServerPolicy } from "@/lib/legoPolicy";
import { DEFAULT_POLICY, policiesEqual, type LegoPolicyConfig } from "@/lib/risk";

type Props = {
  user: Usuario | null;
  policy: LegoPolicyConfig;
  onLoad: (next: LegoPolicyConfig) => void;
  /** Corrida cargada en el panel. Sin corrida no hay vista previa del servidor. */
  runId?: number;
  /** Datos en vivo: los controles de pesos y motos ya vienen desactivados, sin nota de simulación. */
  live?: boolean;
};

type Preview = { key: string; result: Simulacion | null; error: string | null };

type Status =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "error"; message: string }
  | { kind: "ready"; active: Politica; versions: PoliticaVersion[] };

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("es-PE", {
    dateStyle: "medium",
    timeStyle: "short",
  });

const errorText = (e: unknown) => (e instanceof ApiError ? e.message : "No se pudo contactar la API.");

async function fetchStatus(): Promise<Status> {
  try {
    const [active, versions] = await Promise.all([getPolicy(), getPolicyVersions()]);
    return { kind: "ready", active, versions };
  } catch (e) {
    return e instanceof ApiError && e.status === 404 ? { kind: "missing" } : { kind: "error", message: errorText(e) };
  }
}

const ROUNDING_LABEL: Record<Politica["rounding_rule"], string> = {
  ceil: "redondeo hacia arriba",
  floor: "redondeo hacia abajo",
  nearest: "redondeo al más cercano",
};

/** Versión activa de las Reglas Lego en el servidor y botón para publicar los controles actuales. */
export function PolicyPublishBar({ user, policy, onLoad, runId, live = false }: Props) {
  const [status, setStatus] = useState<Status>({ kind: "loading" });
  const [confirming, setConfirming] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [published, setPublished] = useState<number | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const canPublish = puede(user, "editarPoliticas");

  // Carga inicial: el estado se actualiza en el callback de la petición, no dentro del efecto.
  // Si nadie tocó los controles, arrancan en la versión publicada: así la vista no abre con
  // "cambios sin publicar" que nadie hizo.
  const untouched = policiesEqual(policy, DEFAULT_POLICY);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void fetchStatus().then((next) => {
      if (cancelled) return;
      setStatus(next);
      if (next.kind === "ready" && untouched) onLoad(fromServerPolicy(next.active, DEFAULT_POLICY));
    });
    return () => {
      cancelled = true;
    };
    // Solo al abrir la vista o cambiar de sesión: después, los controles son del usuario.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Cualquier cambio en los controles invalida la confirmación pendiente y el aviso de éxito.
  const [seenPolicy, setSeenPolicy] = useState(policy);
  if (seenPolicy !== policy) {
    setSeenPolicy(policy);
    setConfirming(false);
    setPublished(null);
  }

  const activePolicy = status.kind === "ready" ? status.active : null;
  const body = activePolicy ? toServerPolicy(policy, activePolicy) : null;
  const previewKey = body && runId !== undefined ? `${runId}:${JSON.stringify(body)}` : null;
  const [preview, setPreview] = useState<Preview | null>(null);

  // Vista previa con el motor del servidor: misma lógica que usará la cola al publicar. Espera a
  // que el usuario suelte el control (400 ms) y descarta respuestas de controles anteriores.
  useEffect(() => {
    if (!previewKey || !body || runId === undefined) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      simulatePolicy({ run_id: runId, ...body })
        .then((result) => !cancelled && setPreview({ key: previewKey, result, error: null }))
        .catch((e) => !cancelled && setPreview({ key: previewKey, result: null, error: errorText(e) }));
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // body se deriva de previewKey: incluirlo dispararía la consulta en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey]);

  if (!user) return null;

  const simulating = previewKey !== null && preview?.key !== previewKey;
  const sim = preview && preview.key === previewKey ? preview : null;

  async function publish() {
    if (status.kind !== "ready") return;
    setPublishing(true);
    setPublishError(null);
    try {
      const saved = await publishPolicy(toServerPolicy(policy, status.active));
      setStatus(await fetchStatus());
      setPublished(saved.version);
      setConfirming(false);
    } catch (e) {
      setPublishError(errorText(e));
    } finally {
      setPublishing(false);
    }
  }

  const active = status.kind === "ready" ? status.active : null;
  const versions = status.kind === "ready" ? status.versions : [];
  const author = versions.find((v) => v.policy_version_id === active?.policy_version_id)?.creado_por;
  const inSync = active ? matchesServer(policy, active) : false;
  const diff = active ? serverDiff(policy, active) : "distinta";

  return (
    <section aria-labelledby="politica-servidor-title" className="rounded-[12px] border border-line bg-white">
      <div className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
        <div className="min-w-0">
          <h2 id="politica-servidor-title" className="text-[15px] font-semibold text-ink">
            Política publicada en el servidor
          </h2>
          <div className="mt-0.5 text-[14px] text-ink-muted" aria-live="polite">
            {status.kind === "loading" && "Consultando la versión activa…"}
            {status.kind === "missing" &&
              "El servidor todavía no tiene la política base “cobranza-semanal”. Se crea al cargar la primera corrida del modelo; hasta entonces no se puede publicar."}
            {status.kind === "error" && <span className="text-danger">{status.message}</span>}
            {active && (
              <>
                Versión <span className="tabular font-semibold text-ink">{active.version}</span>
                {" · "}Top {Math.round(Number(active.prioritization_ratio) * 100)}% ({ROUNDING_LABEL[active.rounding_rule]})
                {" · "}horizonte {active.prediction_horizon_days} días{" · "}
                {active.rules.length} {active.rules.length === 1 ? "regla" : "reglas"}
                {" · "}
                {fmt(active.created_at)}
                {author ? ` por ${author}` : ""}
                {inSync ? (
                  <span className="ml-2 inline-flex items-center gap-1 text-ok">
                    <Check className="size-3.5" aria-hidden="true" /> Coincide con los controles
                  </span>
                ) : diff === "falta-caida" ? (
                  <span className="ml-2 text-ink-muted">
                    Mismos valores; la versión activa aún no tiene la regla de caída de actividad (
                    {String(policy.umbralCaidaActividadPct).replace("-", "−")} %)
                  </span>
                ) : (
                  <span className="ml-2 font-medium text-warn">Los controles tienen cambios sin publicar</span>
                )}
              </>
            )}
          </div>
        </div>

        {active && (
          <div className="flex flex-wrap gap-2">
            {versions.length > 1 && (
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                aria-expanded={showHistory}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-line bg-white px-4 text-[14px] font-semibold text-ink hover:border-line-strong hover:bg-surface"
              >
                <History className="size-4" aria-hidden="true" />
                Historial
              </button>
            )}
            <button
              type="button"
              onClick={() => onLoad(fromServerPolicy(active, policy))}
              disabled={inSync}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-line bg-white px-4 text-[14px] font-semibold text-ink hover:border-line-strong hover:bg-surface disabled:cursor-default disabled:opacity-50"
            >
              <CloudDownload className="size-4" aria-hidden="true" />
              Cargar versión activa
            </button>
            {canPublish && !confirming && (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                disabled={inSync}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-brand-blue px-4 text-[14px] font-semibold text-white hover:bg-blue-hover disabled:cursor-default disabled:opacity-50"
              >
                <CloudUpload className="size-4" aria-hidden="true" />
                Publicar versión {active.version + 1}
              </button>
            )}
          </div>
        )}
      </div>

      {active && canPublish && confirming && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-risk-high-bg px-5 py-3">
          <p className="text-[14px] text-ink">
            La versión {active.version + 1} reemplaza a la {active.version} y reordena la cola de todo el equipo. Se
            publican capacidad ({policy.capacidadTopPct}%), umbral de caída ({policy.umbralCaidaActividadPct}%) y sin
            señal ({policy.tratarSinSenalComoRiesgo ? "cuenta como riesgo" : "no suma riesgo"}
            ).
            {sim?.result &&
              ` En la corrida actual entran ${sim.result.entran.length} y salen ${sim.result.salen.length} contratos.`}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="inline-flex min-h-[44px] items-center rounded-[8px] border border-line bg-white px-4 text-[14px] font-semibold text-ink hover:bg-surface"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={publish}
              disabled={publishing}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-brand-blue px-4 text-[14px] font-semibold text-white hover:bg-blue-hover disabled:opacity-60"
            >
              <CloudUpload className="size-4" aria-hidden="true" />
              {publishing ? "Publicando…" : `Publicar versión ${active.version + 1}`}
            </button>
          </div>
        </div>
      )}

      {previewKey && (
        <div className="border-t border-line px-5 py-3 text-[14px]" aria-live="polite">
          {simulating && (
            <span className="inline-flex items-center gap-2 text-ink-muted">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Calculando la cola con el motor del servidor…
            </span>
          )}
          {sim?.error && <span className="text-danger">Vista previa no disponible: {sim.error}</span>}
          {sim?.result && <SimulationSummary sim={sim.result} />}
        </div>
      )}

      {publishError && (
        <p role="alert" className="flex items-start gap-2 border-t border-line px-5 py-3 text-[13px] text-danger">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {publishError}
        </p>
      )}
      {published !== null && (
        <p
          role="status"
          className="flex items-center gap-2 border-t border-line bg-risk-low-bg px-5 py-3 text-[13px] text-ok"
        >
          <Check className="size-4" aria-hidden="true" />
          Versión {published} publicada. La cola del servidor ya usa estas reglas.
        </p>
      )}

      {active && !live && (
        <p className="border-t border-line px-5 py-2.5 text-[12px] text-ink-muted">
          Los pesos movilidad/pagos son solo simulación: el puntaje del modelo ya
          combina ambas señales y el servidor no guarda esos ajustes.
        </p>
      )}

      {showHistory && versions.length > 1 && (
        <ol className="divide-y divide-line border-t border-line">
          {versions.map((v) => (
            <li key={v.policy_version_id} className="flex flex-wrap justify-between gap-2 px-5 py-2.5 text-[13px]">
              <span className="text-ink">
                <span className="tabular font-semibold">v{v.version}</span>
                {v.is_active && <span className="ml-2 text-ok">activa</span>}
                {" · "}Top {Math.round(Number(v.prioritization_ratio) * 100)}% · {v.rules.length}{" "}
                {v.rules.length === 1 ? "regla" : "reglas"}
              </span>
              <span className="text-ink-muted">
                {fmt(v.created_at)}
                {v.creado_por ? ` · ${v.creado_por}` : ""}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function CodeList({ codes, tone }: { codes: string[]; tone: "in" | "out" }) {
  const shown = codes.slice(0, 8);
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {shown.map((c) => (
        <span
          key={c}
          className={
            tone === "in"
              ? "tabular rounded-[4px] bg-risk-high-bg px-1.5 py-0.5 text-[12px] font-medium text-ink"
              : "tabular rounded-[4px] bg-surface px-1.5 py-0.5 text-[12px] font-medium text-ink-muted"
          }
        >
          {c}
        </span>
      ))}
      {codes.length > shown.length && (
        <span className="text-[12px] text-ink-muted">+{codes.length - shown.length}</span>
      )}
    </span>
  );
}

/** Lo que cambiaría en la cola real si se publican los controles actuales. */
function SimulationSummary({ sim }: { sim: Simulacion }) {
  const unchanged = sim.entran.length === 0 && sim.salen.length === 0;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-ink">
        <span className="font-semibold">Vista previa en el servidor:</span>{" "}
        <span className="tabular">
          {sim.priorizadas} de {sim.total}
        </span>{" "}
        contratos priorizados
        {unchanged && <span className="text-ink-muted"> · la cola no cambia frente a la versión activa</span>}
      </p>
      {sim.entran.length > 0 && (
        <p className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-medium text-danger">
            <ArrowUpRight className="size-4" aria-hidden="true" />
            Entran {sim.entran.length}
          </span>
          <CodeList codes={sim.entran} tone="in" />
        </p>
      )}
      {sim.salen.length > 0 && (
        <p className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-medium text-ok">
            <ArrowDownRight className="size-4" aria-hidden="true" />
            Salen {sim.salen.length}
          </span>
          <CodeList codes={sim.salen} tone="out" />
        </p>
      )}
    </div>
  );
}
