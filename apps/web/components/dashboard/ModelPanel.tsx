import { CircleAlert, ShieldCheck } from "lucide-react";
import {
  DATOS_GPS,
  ENTREGABLES,
  HUELLAS_GPS,
  METRICA_OFICIAL,
  MODELO,
  DECISIONES_MODELO,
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
          {inPanel ? (e.id === "E1" ? "Ranking y alertas" : "Cuotas por vencer") : "Se entrega como CSV oficial"}
        </span>
      </header>

      <p className="text-[14px] leading-[1.5] text-ink">
        <span className="font-semibold">Positivo: </span>
        {e.etiqueta}
      </p>
      <p className="text-[14px] leading-[1.5] text-ink-muted">{e.informacion}</p>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Fact label="Filas" value={formatInt(e.filas)} />
        <Fact label="Top 20 % (k)" value={formatInt(e.k)} />
        <Fact label="AUC" value={e.auc.toLocaleString("es-PE", { minimumFractionDigits: 2 })} />
        <Fact label={e.techo !== null ? "Techo posible" : "Rango entre cortes"} value={e.techo !== null ? `${pct(e.techo)} %` : e.rango ?? "—"} />
      </dl>

      <div>
        <p className="tabular text-[30px] leading-none font-bold tracking-[-0.02em] text-ink">
          {pct(e.recallTest)}
          <span className="ml-1.5 text-[14px] font-semibold text-ink-muted">% {METRICA_OFICIAL} · {e.validacion}</span>
        </p>
        <div
          role="img"
          aria-label={e.techo !== null ? `${pct(e.recallTest)} % de un techo de ${pct(e.techo)} %` : `${pct(e.recallTest)} % de las cuotas atrasadas`}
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
    { value: String(VALIDACION.cortesSimulados), label: "Cortes simulados", note: `Cada lunes, ${VALIDACION.periodoCortes}` },
    { value: String(VALIDACION.cortesPrueba), label: "Cortes de prueba", note: "Con embargo: solo etiquetas conocidas el día anterior" },
    { value: formatInt(VALIDACION.cuotasBacktest), label: "Cuotas evaluadas", note: "Backtest del Entregable 2" },
    { value: `${pct(VALIDACION.atrasosNuevos, 0)} %`, label: "Atrasos de clientes nuevos", note: "Nunca se habían atrasado: los delata el deterioro leve" },
  ];

  return (
    <div className="space-y-6">
      <p className="flex items-start gap-2 rounded-[12px] border border-line bg-blue-soft px-4 py-3 text-[14px] leading-[1.5] text-ink">
        <CircleAlert className="mt-0.5 size-4 shrink-0 text-brand-blue" aria-hidden="true" />
        <span>
          La cola de alertas, la ficha y las Reglas de priorización trabajan con <strong>E1 (un riesgo por contrato)</strong>; las{" "}
          {formatInt(e2.filas)} cuotas de <strong>E2</strong> están en Cuotas por vencer. Los Recall de E1 y E2 no se
          comparan: miden objetivos distintos.
        </span>
      </p>

      <div className="grid gap-4 xl:grid-cols-2">
        <DeliverableCard e={e1} inPanel />
        <DeliverableCard e={e2} inPanel />
      </div>

      <section aria-labelledby="validacion-title" className="rounded-[12px] border border-line bg-white p-5">
        <h2 id="validacion-title" className="flex items-center gap-2 text-[17px] font-semibold text-ink">
          <ShieldCheck className="size-[18px] text-brand-blue" aria-hidden="true" />
          Validación sin fuga
        </h2>
        <p className="mt-1 text-[13px] text-ink-muted">
          Se reconstruye lo que se sabía cada lunes (solo pagos hasta el domingo anterior). Una cuota entra a
          entrenamiento solo si su etiqueta ya era observable; nunca se rellena con 0.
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
            <Fact label="Algoritmo" value={MODELO.algoritmo} />
            <Fact label="Datos del puntaje" value={MODELO.datos} />
            <Fact label="Variable más pesada" value={MODELO.variableClave} />
            <Fact label="Contratos · cuotas" value={`${formatInt(DATOS_GPS.contratos)} · ${formatInt(DATOS_GPS.cuotas)}`} />
          </dl>
          <p className="mt-3 text-[13px] text-ink-muted">{MODELO.porQue}</p>
          <p className="mt-2 text-[13px] text-ink-muted">
            GPS ({DATOS_GPS.historico} + {DATOS_GPS.incremental}): {DATOS_GPS.uso}
          </p>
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

        <section aria-labelledby="decisiones-title" className="rounded-[12px] border border-line bg-white p-5">
          <h2 id="decisiones-title" className="text-[17px] font-semibold text-ink">
            Decisiones del modelo y su respaldo
          </h2>
          <ul className="mt-4 space-y-3">
            {DECISIONES_MODELO.map((d) => (
              <li key={d.decision} className="flex items-start gap-2.5 text-[13px] leading-[1.5]">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden="true" />
                <span>
                  <span className="font-semibold text-ink">{d.decision}. </span>
                  <span className="text-ink-muted">{d.respaldo}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
