"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Check, ChevronDown, Menu, RotateCcw, ScanSearch } from "lucide-react";
import { PulseLogo } from "@/components/brand/PulseLogo";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { Agreement, TechSupport } from "@/data/mockContracts";
import {
  DEFAULT_POLICY,
  computePolicyRanking,
  policiesEqual,
  type LegoPolicyConfig,
} from "@/lib/risk";
import { puede } from "@/lib/api";
import { cn } from "@/lib/utils";
import { AlertsList, type AlertFilter } from "./AlertsList";
import { ApiConnectionBar } from "./ApiConnection";
import { ConnectGate } from "./ConnectGate";
import { ContractRecord } from "./ContractRecord";
import { DataUnavailable } from "./DataUnavailable";
import { AgentExplainer, ContractProfile, ManagerActions, MobilityFootprint } from "./ContractDetail";
import { InvestigatorPanel } from "./InvestigatorPanel";
import { KpiRow, type Period } from "./KpiRow";
import { LegoRulesPanel } from "./LegoRulesPanel";
import { PolicyPublishBar } from "./PolicyPublishBar";
import { RISK_META, asProbability, evidenceOf, investigatorTitle, portfolioSeries, riskLevel } from "./presenters";
import { PriorityTable } from "./PriorityTable";
import { RiskDistribution } from "./RiskDistribution";
import { MobileTabBar, SidebarNav, VIEW_LABEL, type DashboardView } from "./Sidebar";
import { AgendaPanel } from "./AgendaPanel";
import { CuotasPanel } from "./CuotasPanel";
import { ModelPanel } from "./ModelPanel";
import { UsersPanel } from "./UsersPanel";
import { useDashboardData } from "./useDashboardData";
import { ZoneMap } from "./ZoneMap";

const VIEW_INTRO: Record<DashboardView, string> = {
  resumen: "",
  risk: "Ranking por contrato (E1, horizonte de 14 días) con el corte de capacidad de la política activa.",
  cuotas:
    "E2: qué cuota va a fallar y cuándo. Probabilidad de pagar con 7+ días de atraso o seguir impaga al 30/11, empezando por quienes hoy pagan bien.",
  zones: "Dónde opera la cartera de día: un círculo por zona de ~11 km con sus alertas priorizadas.",
  mobility: "Huella semanal del vehículo: kilómetros, meta y cobertura GPS hasta el corte.",
  investigator: "Evidencia, explicación y siguiente acción del contrato. Todo pasa por revisión humana.",
  policy: "Ajusta las Reglas Lego y mira cómo cambian el ranking y la distribución al instante.",
  model: "Qué predice cada entregable del reto, cómo rindió en test (Recall@20%) y qué falta confirmar.",
  agenda: "Acuerdos de pago por revisar y registro de cada contacto con el cliente.",
  users: "Invita a tu equipo y define qué puede hacer cada persona. Los cambios aplican al instante.",
  config: "Corte del modelo, política activa y sesión.",
};

export function OperationsDashboard() {
  const data = useDashboardData();
  const { contracts, engineCut: cut } = data;
  // Aprobaciones firmadas en esta sesión, por corrida.
  const [approved, setApproved] = useState<Set<string>>(() => new Set());
  const [policy, setPolicy] = useState<LegoPolicyConfig>(DEFAULT_POLICY);
  const [period, setPeriod] = useState<Period>("semana");
  const [requestedView, setView] = useState<DashboardView>("resumen");
  // Si el rol no permite la vista (p. ej. se cerró la sesión del admin y entró un analista), volvemos al resumen.
  const view: DashboardView =
    (requestedView === "users" && !puede(data.user, "gestionarUsuarios")) ||
    (requestedView === "agenda" && !puede(data.user, "operar"))
      ? "resumen"
      : requestedView;
  const [filter, setFilter] = useState<AlertFilter>("todos");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [focusTarget, setFocusTarget] = useState<{ el: "panel" | "profile"; tick: number } | null>(null);

  const panelRef = useRef<HTMLHeadingElement>(null);
  const profileRef = useRef<HTMLHeadingElement>(null);

  const ranked = useMemo(() => computePolicyRanking(contracts, policy, cut), [contracts, policy, cut]);
  const series = useMemo(() => portfolioSeries(contracts, policy, cut), [contracts, policy, cut]);
  const prioritized = ranked.filter((r) => r.inTop).length;
  const movedCount = ranked.filter((r) => r.rankDelta !== 0).length;
  const activeId = selectedId ?? ranked[0]?.contract.contractId ?? null;
  const selected = ranked.find((r) => r.contract.contractId === activeId) ?? ranked[0];
  const cutWeek = data.cut;
  const approvalKey = (id: string) => `${data.dataKey}:${id}`;
  const isApproved = (id: string) =>
    approved.has(approvalKey(id)) ||
    contracts.find((c) => c.contractId === id)?.workflowStatus === "MENSAJE_APROBADO";

  // Foco y desplazamiento al panel pedido, después de que la vista se renderiza.
  useEffect(() => {
    if (!focusTarget) return;
    const id = requestAnimationFrame(() => {
      const el = focusTarget.el === "panel" ? panelRef.current : profileRef.current;
      if (!el) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    });
    return () => cancelAnimationFrame(id);
  }, [focusTarget]);

  const focus = (el: "panel" | "profile") => setFocusTarget((f) => ({ el, tick: (f?.tick ?? 0) + 1 }));

  const navigate = (v: DashboardView) => {
    setView(v);
    setMenuOpen(false);
    window.scrollTo({ top: 0 });
  };

  const openContract = (id: string, v: DashboardView) => {
    setSelectedId(id);
    setView(v);
    focus("profile");
  };

  const selectOnSummary = (id: string) => {
    setSelectedId(id);
    // En pantallas estrechas el panel queda debajo de la tabla: lo traemos a la vista.
    if (!window.matchMedia("(min-width: 1280px)").matches) focus("panel");
  };

  const onApprove = async (draft: string) => {
    const contract = selected.contract;
    await data.actions.approve(contract, draft);
    setApproved((prev) => new Set(prev).add(approvalKey(contract.contractId)));
  };

  const subtitle = (
    <p className="tabular mt-1 flex items-center gap-2 text-[14px] text-ink-muted">
      <span className="size-2 rounded-full bg-brand-cyan" aria-hidden="true" />
      Datos en vivo · corte {cutWeek.label} · {cutWeek.date} · {contracts.length} contratos · E1 por contrato, horizonte
      de 14 días
    </p>
  );

  const picker = (v: DashboardView) => (
    <ContractPicker
      ranked={ranked}
      value={selected.contract.contractId}
      onChange={(id) => openContract(id, v)}
    />
  );

  /** Vistas que solo existen con una corrida del modelo cargada. */
  const needsRun =
    view === "resumen" || view === "risk" || view === "zones" || view === "mobility" || view === "investigator";
  const unavailable =
    data.status === "ready" ? null : (
      <DataUnavailable
        status={data.status === "anon" ? "loading" : data.status}
        reason={data.error}
        busy={data.loading}
        onRetry={data.retry}
        onAgenda={puede(data.user, "operar") ? () => navigate("agenda") : undefined}
        onModel={() => navigate("model")}
        shape={view === "risk" ? "table" : view === "zones" ? "map" : view === "resumen" ? "dashboard" : "detail"}
      />
    );

  let content: ReactNode;
  if (unavailable && needsRun) {
    content = (
      <>
        <ViewHeader title={view === "resumen" ? "Resumen semanal" : VIEW_LABEL[view]} subtitle={<Intro view={view} />} />
        {unavailable}
      </>
    );
  } else if (!selected && needsRun) {
    content = (
      <>
        <ViewHeader title={VIEW_LABEL[view]} subtitle={subtitle} />
        <section className="rounded-[12px] border border-line bg-white px-6 py-12 text-center">
          <p className="text-[17px] font-semibold text-ink">Este corte no tiene contratos evaluados</p>
          <p className="mx-auto mt-1 max-w-[52ch] text-[14px] text-ink-muted">
            La corrida no trae predicciones para ningún contrato. Elige otro corte en Configuración.
          </p>
          <button
            type="button"
            onClick={() => navigate("config")}
            className="mt-5 inline-flex min-h-[44px] items-center rounded-[8px] bg-brand-blue px-4 text-[14px] font-semibold text-white hover:bg-blue-hover"
          >
            Elegir otro corte
          </button>
        </section>
      </>
    );
  } else switch (view) {
    case "resumen":
      content = (
        <>
          <ViewHeader
            title="Resumen semanal"
            subtitle={subtitle}
            actions={
              <>
                <PeriodSelector value={period} onChange={setPeriod} />
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(ranked[0].contract.contractId);
                    focus("panel");
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-brand-blue px-4 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-blue-hover"
                >
                  <ScanSearch className="size-4" aria-hidden="true" />
                  Investigar alerta
                </button>
              </>
            }
          />
          <KpiRow ranked={ranked} series={series} topPct={policy.capacidadTopPct} period={period} />
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,62fr)_minmax(0,38fr)]">
            <PriorityTable
              ranked={ranked}
              policy={policy}
              selectedId={selected.contract.contractId}
              onSelect={selectOnSummary}
              onSeeAll={() => navigate("risk")}
            />
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-1">
              <InvestigatorPanel
                key={selected.contract.contractId}
                ref={panelRef}
                item={selected}
                policy={policy}
                onReview={() => openContract(selected.contract.contractId, "investigator")}
                onViewContract={() => openContract(selected.contract.contractId, "mobility")}
              />
              <RiskDistribution ranked={ranked} />
            </div>
          </div>
        </>
      );
      break;

    case "risk":
      content = (
        <>
          <ViewHeader title={VIEW_LABEL.risk} subtitle={<Intro view="risk" />} />
          <AlertsList
            ranked={ranked}
            policy={policy}
            filter={filter}
            query={query}
            selectedId={selected.contract.contractId}
            onFilter={setFilter}
            onQuery={setQuery}
            onSelect={(id) => openContract(id, "investigator")}
          />
        </>
      );
      break;

    case "zones":
      content = (
        <>
          <ViewHeader title={VIEW_LABEL.zones} subtitle={<Intro view="zones" />} />
          {data.zones ? (
            <ZoneMap map={data.zones} loading={data.loading} />
          ) : (
            <DataUnavailable
              status="error"
              reason="El mapa por zonas no respondió para este corte."
              busy={data.loading}
              onRetry={data.retry}
              shape="map"
            />
          )}
        </>
      );
      break;

    case "mobility":
      content = (
        <>
          <ViewHeader title={VIEW_LABEL.mobility} subtitle={<Intro view="mobility" />} actions={picker("mobility")} />
          <ContractProfile ref={profileRef} item={selected} topPct={policy.capacidadTopPct} />
          <MobilityFootprint item={selected} />
        </>
      );
      break;

    case "investigator":
      content = (
        <>
          <ViewHeader
            title={VIEW_LABEL.investigator}
            subtitle={<Intro view="investigator" />}
            actions={picker("investigator")}
          />
          <ContractProfile ref={profileRef} item={selected} topPct={policy.capacidadTopPct} />
          <div className="grid items-start gap-4 xl:grid-cols-2">
            <div className="space-y-4">
              <EvidenceCard item={selected} policy={policy} />
              <AgentExplainer
                key={selected.contract.contractId}
                item={selected}
                approved={isApproved(selected.contract.contractId)}
                isCurrentCut={data.isLatestCut}
                diagnosisCut={data.diagnosisCut}
                onApprove={onApprove}
              />
            </div>
            <ManagerActions
              // Al cerrar un soporte o un acuerdo desde el expediente, el formulario vuelve a quedar libre.
              key={`${selected.contract.contractId}-actions-${Boolean(selected.contract.agreement)}-${Boolean(selected.contract.techSupport)}`}
              item={selected}
              onAgreement={(agreement: Agreement) => data.actions.agreement(selected.contract, agreement)}
              onTechSupport={(techSupport: TechSupport) => data.actions.techSupport(selected.contract, techSupport)}
            />
          </div>
          <ContractRecord
            key={`${data.dataKey}:${selected.contract.contractId}`}
            contract={selected.contract}
            runId={data.runId}
            onClosed={() => data.actions.closed(selected.contract)}
          />
        </>
      );
      break;

    case "policy":
      content = (
        <>
          <ViewHeader
            title={VIEW_LABEL.policy}
            subtitle={
              <>
                <Intro view="policy" />
                {data.user && !puede(data.user, "editarPoliticas") && (
                  <p className="mt-1 text-[13px] font-medium text-warn">
                    Tu rol puede simular reglas, pero solo un supervisor o administrador puede publicarlas.
                  </p>
                )}
              </>
            }
          />
          <LegoRulesPanel
            id="reglas-lego"
            policy={policy}
            total={contracts.length}
            movedCount={movedCount}
            onChange={setPolicy}
          />
          <PolicyPublishBar user={data.user} policy={policy} onLoad={setPolicy} runId={data.runId} />
          {unavailable ??
            (selected && (
              <>
                <KpiRow ranked={ranked} series={series} topPct={policy.capacidadTopPct} period={period} />
                <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,62fr)_minmax(0,38fr)]">
                  <PriorityTable
                    ranked={ranked}
                    policy={policy}
                    selectedId={selected.contract.contractId}
                    limit={Math.max(5, prioritized)}
                    title="Ranking con la política activa"
                    onSelect={(id) => openContract(id, "investigator")}
                    onSeeAll={() => navigate("risk")}
                  />
                  <RiskDistribution ranked={ranked} />
                </div>
              </>
            ))}
        </>
      );
      break;

    case "agenda":
      content = (
        <>
          <ViewHeader title={VIEW_LABEL.agenda} subtitle={<Intro view="agenda" />} />
          {data.user && <AgendaPanel me={data.user} />}
        </>
      );
      break;

    case "users":
      content = (
        <>
          <ViewHeader title={VIEW_LABEL.users} subtitle={<Intro view="users" />} />
          {data.user && <UsersPanel me={data.user} />}
        </>
      );
      break;

    case "cuotas":
      content = (
        <>
          <ViewHeader title={VIEW_LABEL.cuotas} subtitle={<Intro view="cuotas" />} />
          {data.user && (
            <CuotasPanel
              canOpen={(id) => contracts.some((c) => c.contractId === id)}
              onOpenContract={(id) => openContract(id, "investigator")}
            />
          )}
        </>
      );
      break;

    case "model":
      content = (
        <>
          <ViewHeader title={VIEW_LABEL.model} subtitle={<Intro view="model" />} />
          <ModelPanel />
        </>
      );
      break;

    case "config":
      content = (
        <>
          <ViewHeader title={VIEW_LABEL.config} subtitle={<Intro view="config" />} />
          <section className="max-w-[720px] divide-y divide-line rounded-[12px] border border-line bg-white">
            <SettingRow
              title="Semana de corte"
              hint="El motor solo usa datos iguales o anteriores a esta semana."
              control={
                <label className="relative block w-full sm:w-auto">
                  <span className="sr-only">Semana de corte</span>
                  <select
                    value={cutWeek.id}
                    disabled={data.loading || data.cuts.length === 0}
                    onChange={(e) => data.selectCut(e.target.value)}
                    className="tabular min-h-[44px] w-full appearance-none rounded-[8px] border border-line bg-white pr-9 pl-3 sm:w-auto text-[14px] text-ink hover:border-line-strong focus-visible:border-brand-blue"
                  >
                    {data.cuts.length === 0 && <option value="">Sin cortes publicados</option>}
                    {data.cuts.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.label} · {w.date}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-muted"
                    aria-hidden="true"
                  />
                </label>
              }
            />
            <SettingRow
              title="Política activa"
              hint={
                policiesEqual(policy, DEFAULT_POLICY)
                  ? "Política base. Se ajusta en Policy Lab."
                  : "Política modificada en Policy Lab durante esta sesión."
              }
              control={
                <button
                  type="button"
                  disabled={policiesEqual(policy, DEFAULT_POLICY)}
                  onClick={() => setPolicy(DEFAULT_POLICY)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-line bg-white px-4 text-[14px] font-semibold text-ink hover:bg-surface disabled:opacity-50"
                >
                  <RotateCcw className="size-4" aria-hidden="true" />
                  Restaurar base
                </button>
              }
            />
            <SettingRow
              title="Entregable del panel"
              hint="E1 · un riesgo por contrato: la cuota de las próximas 2 semanas vence sin cubrirse. Top 20 % redondeado hacia arriba (k = 99 de 492), pendiente de confirmar con Millennium. E2 (por cuota) está en Cuotas por vencer."
              control={
                <button
                  type="button"
                  onClick={() => navigate("model")}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-line bg-white px-4 text-[14px] font-semibold text-ink hover:bg-surface"
                >
                  Ver entregables
                </button>
              }
            />
            <SettingRow
              title="Fuente de datos"
              hint={
                data.ready
                  ? `${contracts.length} contratos en la corrida ${cutWeek.label}. Sesión de ${data.user?.nombre ?? "—"}.`
                  : data.status === "no-cut"
                    ? "Conectado al servidor. Aún no hay corridas del modelo publicadas."
                    : data.status === "error"
                      ? `El servidor no respondió: ${data.error || "motivo desconocido"}.`
                      : "Cargando datos del servidor…"
              }
            />
            <SettingRow
              title="Envío de mensajes"
              hint="Ningún mensaje sale sin la aprobación de un analista."
            />
          </section>
        </>
      );
      break;
  }

  // Sin sesión: pantalla de acceso. El panel nunca se muestra con datos inventados.
  if (data.status === "anon" || !data.user) {
    return <ConnectGate busy={data.restoring || data.loading} error={data.error} onLogin={data.login} />;
  }

  return (
    <div className="min-h-svh bg-surface lg:pl-[248px]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] bg-brand-navy lg:block" aria-label="Navegación del panel">
        <SidebarNav view={view} prioritized={prioritized} onNavigate={navigate} user={data.user} onLogout={() => void data.logout()} />
      </aside>

      {/* Barra superior móvil */}
      <header
        className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-white px-4 lg:hidden"
        style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
      >
        <PulseLogo variant="light" />
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Abrir menú del panel"
          className="inline-flex size-11 items-center justify-center rounded-[8px] border border-line bg-white text-ink"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
      </header>

      <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pt-8 lg:pb-10">
        <ApiConnectionBar
          status={data.status}
          user={data.user}
          loading={data.loading}
          error={data.error}
          cutLabel={data.ready ? `${cutWeek.label} · ${cutWeek.date}` : undefined}
          onLogout={() => void data.logout()}
          onRetry={data.retry}
        />
        {content}
      </main>

      <MobileTabBar view={view} prioritized={prioritized} onNavigate={navigate} />

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-[280px] max-w-[85vw] border-white/10 bg-brand-navy p-0 text-white lg:hidden">
          <SheetTitle className="sr-only">Menú del panel</SheetTitle>
          <SheetDescription className="sr-only">Vistas de cartera y sistema.</SheetDescription>
          <SidebarNav view={view} prioritized={prioritized} onNavigate={navigate} user={data.user} onLogout={() => void data.logout()} />
        </SheetContent>
      </Sheet>
    </div>
  );
}

function ViewHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <h1 className="text-[28px] leading-tight font-bold tracking-[-0.02em] text-ink sm:text-[32px]">{title}</h1>
        {subtitle}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}

function Intro({ view }: { view: DashboardView }) {
  return <p className="mt-1 max-w-[70ch] text-[14px] text-ink-muted">{VIEW_INTRO[view]}</p>;
}

function PeriodSelector({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  const options: { id: Period; label: string; disabled?: boolean; title?: string }[] = [
    { id: "semana", label: "Semana", title: "Compara con la semana anterior" },
    { id: "mes", label: "Mes", title: "Compara con 4 semanas atrás" },
    { id: "trimestre", label: "Trimestre", disabled: true, title: "Requiere 13 semanas de historial" },
  ];
  return (
    <div role="group" aria-label="Periodo de comparación" className="flex rounded-[8px] border border-line bg-white p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          disabled={o.disabled}
          title={o.title}
          onClick={() => onChange(o.id)}
          className={cn(
            "min-h-[36px] rounded-[6px] px-3.5 text-[14px] font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:text-ink-muted/60",
            value === o.id ? "bg-brand-navy text-white" : "text-ink-muted enabled:hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ContractPicker({
  ranked,
  value,
  onChange,
}: {
  ranked: ReturnType<typeof computePolicyRanking>;
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <label className="relative block w-full md:w-auto">
      <span className="sr-only">Contrato</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="tabular min-h-[44px] w-full appearance-none rounded-[8px] border border-line bg-white pr-10 pl-3 text-[14px] font-medium text-ink hover:border-line-strong focus-visible:border-brand-blue md:w-[300px]"
      >
        {ranked.map((r) => (
          <option key={r.contract.contractId} value={r.contract.contractId}>
            #{r.rank} · {r.contract.contractId} · {RISK_META[riskLevel(r)].label} · {asProbability(r.finalRiskScore)}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-muted"
        aria-hidden="true"
      />
    </label>
  );
}

function EvidenceCard({ item, policy }: { item: ReturnType<typeof computePolicyRanking>[number]; policy: LegoPolicyConfig }) {
  const evidence = evidenceOf(item, policy);
  return (
    <section aria-labelledby="evidencia-title" className="rounded-[12px] border border-line bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 id="evidencia-title" className="text-[17px] font-semibold text-ink">
          {investigatorTitle(item, policy)}
        </h3>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-risk-mid-bg px-2.5 py-0.5 text-[12px] font-semibold text-ink">
          <span className="size-1.5 rounded-full bg-brand-blue" aria-hidden="true" />
          Revisión humana
        </span>
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2" aria-label="Evidencia verificable">
        {evidence.map((e) => (
          <li
            key={e.text}
            className={cn(
              "flex items-start gap-2 rounded-[8px] px-3 py-2 text-[13px] leading-[1.45] text-ink",
              e.ok ? "bg-risk-low-bg" : "bg-risk-high-bg",
            )}
          >
            {e.ok ? (
              <Check className="mt-0.5 size-3.5 shrink-0 text-ok" strokeWidth={3} aria-label="Verificado" />
            ) : (
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warn" strokeWidth={2.5} aria-label="Atención" />
            )}
            {e.text}
          </li>
        ))}
      </ul>
    </section>
  );
}

function SettingRow({ title, hint, control }: { title: string; hint: string; control?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-[15px] font-semibold text-ink">{title}</p>
        <p className="mt-0.5 max-w-[56ch] text-[13px] text-ink-muted">{hint}</p>
      </div>
      {control}
    </div>
  );
}
