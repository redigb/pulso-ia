import { CircleAlert, ShieldCheck } from "lucide-react";
import {
  DATOS_GPS,
  ENTREGABLES,
  HUELLAS_GPS,
  METRICA_OFICIAL,
  PENDIENTES_SPONSOR,
  VALIDACION,
  pct,
  type Entregable,
} from "@/lib/modelFacts";
import { cn } from "@/lib/utils";
import { formatInt } from "./presenters";

/**
 * Modelo y entregables: qué predice cada entregable del reto, cómo rindió en test y qué está pendiente.
 * No depende de una corrida: son los resultados del reporte de ML (lib/modelFacts).
 */

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[12px] tracking-wide text-ink-muted uppercase">{label}</dt>
      <dd className="tabular mt-0.5 text-[14px] font-semibold text-ink">{value}</dd>
    </div>
  );
}

function DeliverableCard({ e, inPanel }: { e: Entregable; inPanel: boolean }) {
  return (
    <section aria-labelledby={`ent-${e.id}`} className="flex flex-col gap-4 rounded-[12px] border border-line bg-white p-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`ent-${e.id}`} className="text-[17px] font-semibold text-ink">
          {e.id} · {e.nombre}
        </h2>
        <span
          className={cn(
            "rounded-full px-2.5 py-0.5 text-[12px] font-semibold",
            inPanel ? "bg-blue-soft text-brand-blue" : "bg-track text-ink-muted",
          )}
        >
          {inPanel ? "Lo que ves en este panel" : "Se entrega como CSV oficial"}
        </span>
      </header>

      <p className="text-[14px] leading-[1.5] text-ink">
        <span className="font-semibold">Positivo: </span>
        {e.etiqueta}
      </p>
      <p className="text-[14px] leading-[1.5] text-ink-muted">{e.informacion}</p>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Fact label="Filas" value={formatInt(e.filas)} />
        <Fact label="Prevalencia" value={e.prevalencia} />
        <Fact label="Top 20 % (k)" value={formatInt(e.k)} />
        <Fact label="Techo posible" value={`${pct(e.techo)} %`} />
      </dl>

      <div>
        <p className="tabular text-[30px] leading-none font-bold tracking-[-0.02em] text-ink">
          {pct(e.recallTest)}
          <span className="ml-1.5 text-[14px] font-semibold text-ink-muted">% {METRICA_OFICIAL} en test</span>
        </p>
        <div
          role="img"
          aria-label={`${pct(e.recallTest)} % de un techo de ${pct(e.techo)} %`}
          className="mt-3 h-2 w-full overflow-hidden rounded-full bg-track"
        >
          <span className="block h-full rounded-full bg-brand-blue" style={{ width: `${e.recallTest * 100}%` }} />
        </div>
        <p className="mt-3 text-[13px] leading-[1.5] text-ink-muted">{e.lectura}</p>
      </div>
    </section>
  );
}

export function ModelPanel() {
  const [e1, e2] = ENTREGABLES;
  const checks = [
    { value: formatInt(VALIDACION.antiFugaChecks), label: "Comprobaciones anti-fuga", note: `${VALIDACION.antiFugaDiscrepancias} discrepancias (cliente × corte)` },
    { value: String(VALIDACION.violacionesTargetE2), label: "Violaciones de la regla E2", note: "Target fiel a ≥7 días o impaga al 30/11" },
    { value: String(VALIDACION.foldsWalkForward), label: "Folds walk-forward", note: "Purga del horizonte; el último corte es test" },
    { value: String(VALIDACION.pruebas), label: "Pruebas automáticas", note: "Incluye invariancia de E1 ante GPS de nov" },
  ];

  return (
    <div className="space-y-6">
      <p className="flex items-start gap-2 rounded-[12px] border border-line bg-blue-soft px-4 py-3 text-[14px] leading-[1.5] text-ink">
        <CircleAlert className="mt-0.5 size-4 shrink-0 text-brand-blue" aria-hidden="true" />
        <span>
          La cola de alertas, la ficha y el Policy Lab trabajan con <strong>E1 (un riesgo por contrato)</strong>. E2 (un
          riesgo por cuota) se entrega como CSV oficial de {formatInt(e2.filas)} filas y todavía no se carga en el panel. Los
          Recall de E1 y E2 no se comparan: miden objetivos distintos.
        </span>
      </p>

      <div className="grid gap-4 xl:grid-cols-2">
        <DeliverableCard e={e1} inPanel />
        <DeliverableCard e={e2} inPanel={false} />
      </div>

      <section aria-labelledby="validacion-title" className="rounded-[12px] border border-line bg-white p-5">
        <h2 id="validacion-title" className="flex items-center gap-2 text-[17px] font-semibold text-ink">
          <ShieldCheck className="size-[18px] text-brand-blue" aria-hidden="true" />
          Validación sin fuga
        </h2>
        <p className="mt-1 text-[13px] text-ink-muted">
          Cada corte usa solo hechos conocidos antes de su fecha. Las etiquetas sin horizonte maduro quedan censuradas:
          nunca se rellenan con 0.
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {checks.map((c) => (
            <div key={c.label}>
              <dd className="tabular text-[24px] font-bold text-ink">{c.value}</dd>
              <dt className="text-[13px] font-semibold text-ink">{c.label}</dt>
              <dd className="text-[12px] text-ink-muted">{c.note}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <section aria-labelledby="datos-title" className="rounded-[12px] border border-line bg-white p-5">
          <h2 id="datos-title" className="text-[17px] font-semibold text-ink">
            Datos del modelo
          </h2>
          <dl className="mt-4 grid grid-cols-2 gap-3">
            <Fact label="Puntos GPS" value={DATOS_GPS.puntos} />
            <Fact label="Cobertura efectiva" value={`${pct(DATOS_GPS.cobertura, 0)} %`} />
            <Fact label="GPS histórico" value={DATOS_GPS.historico} />
            <Fact label="Contratos · cuotas" value={`${formatInt(DATOS_GPS.contratos)} · ${formatInt(DATOS_GPS.cuotas)}`} />
          </dl>
          <p className="mt-3 text-[13px] text-ink-muted">Semana adicional para E2: {DATOS_GPS.incremental}.</p>
          <ul className="mt-4 space-y-2 border-t border-line pt-4">
            {HUELLAS_GPS.map((h) => (
              <li key={h.nombre} className="text-[13px] leading-[1.5]">
                <span className="font-semibold text-ink">{h.nombre}: </span>
                <span className="text-ink-muted">{h.detalle}</span>
              </li>
            ))}
            <li className="text-[13px] leading-[1.5]">
              <span className="font-semibold text-ink">Privacidad: </span>
              <span className="text-ink-muted">sin coordenadas, direcciones, geocercas, nombres de conductor ni texto libre.</span>
            </li>
          </ul>
        </section>

        <section aria-labelledby="pendientes-title" className="rounded-[12px] border border-line bg-white p-5">
          <h2 id="pendientes-title" className="text-[17px] font-semibold text-ink">
            Por confirmar con Millennium
          </h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-[13px] leading-[1.5] text-ink-muted marker:text-line-strong">
            {PENDIENTES_SPONSOR.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
