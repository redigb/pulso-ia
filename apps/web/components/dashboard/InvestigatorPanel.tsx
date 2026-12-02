import { forwardRef } from "react";
import { AlertTriangle, Check, Search } from "lucide-react";
import type { LegoPolicyConfig, RankedContract } from "@/lib/risk";
import { cn } from "@/lib/utils";
import { RiskPill } from "./labels";
import { evidenceOf, investigatorTitle, nextStepOf, riskLevel } from "./presenters";

type Props = {
  item: RankedContract;
  policy: LegoPolicyConfig;
  onReview: () => void;
  onViewContract: () => void;
};

/** Resumen de la ficha para el contrato seleccionado (vista Resumen). */
export const InvestigatorPanel = forwardRef<HTMLHeadingElement, Props>(function InvestigatorPanel(
  { item, policy, onReview, onViewContract },
  headingRef,
) {
  const c = item.contract;
  const evidence = evidenceOf(item, policy);

  return (
    <section aria-labelledby="investigator-title" className="rounded-[12px] border border-line bg-white p-5">
      <header className="flex items-center justify-between gap-3">
        <h2 id="investigator-title" className="text-[17px] font-semibold text-ink">
          Ficha del contrato
        </h2>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-risk-mid-bg px-2.5 py-0.5 text-[12px] font-semibold text-ink">
          <span className="size-1.5 rounded-full bg-brand-blue" aria-hidden="true" />
          Revisión humana
        </span>
      </header>

      <div className="mt-4 flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[8px] bg-blue-soft text-brand-blue">
          <Search className="size-[18px]" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3 ref={headingRef} tabIndex={-1} className="text-[15px] font-semibold text-ink outline-none">
            {investigatorTitle(item, policy)}
          </h3>
          <p className="tabular mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-muted">
            <span className="font-semibold text-ink">{c.contractId}</span>
            <RiskPill level={riskLevel(item)} />
            <span>puntaje {item.finalRiskScore} / 100</span>
          </p>
        </div>
      </div>

      <p className="mt-4 max-w-[70ch] text-[14px] leading-[1.6] text-ink">{c.agentReason}</p>

      <p className="mt-4 rounded-[8px] border border-line bg-surface p-3 text-[13px] leading-[1.5] text-ink">
        <span className="font-semibold">Siguiente paso: </span>
        {nextStepOf(item)}
      </p>

      <ul className="mt-4 space-y-2" aria-label="Evidencia verificable">
        {evidence.map((e) => (
          <li key={e.text} className="flex items-start gap-2.5 text-[13px] leading-[1.45] text-ink">
            <span
              className={cn(
                "mt-px flex size-[18px] shrink-0 items-center justify-center rounded-full",
                e.ok ? "bg-risk-low-bg text-ok" : "bg-risk-high-bg text-warn",
              )}
            >
              {e.ok ? (
                <Check className="size-3" strokeWidth={3} aria-label="Verificado" />
              ) : (
                <AlertTriangle className="size-3" strokeWidth={2.5} aria-label="Atención" />
              )}
            </span>
            {e.text}
          </li>
        ))}
      </ul>

      <div className="mt-5 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onReview}
          className="inline-flex min-h-[44px] items-center justify-center rounded-[8px] bg-brand-blue px-3 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-blue-hover"
        >
          Revisar evidencia
        </button>
        <button
          type="button"
          onClick={onViewContract}
          className="inline-flex min-h-[44px] items-center justify-center rounded-[8px] border border-line bg-white px-3 text-[14px] font-semibold text-ink transition-colors duration-150 hover:border-line-strong hover:bg-surface"
        >
          Ver contrato
        </button>
      </div>
    </section>
  );
});
