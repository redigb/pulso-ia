"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  WEEKS,
  mockContracts,
  mockZoneMap,
  type Agreement,
  type ContractAlert,
  type TechSupport,
  type WeekId,
  type WeekOption,
} from "@/data/mockContracts";
import * as api from "@/lib/api";
import { ApiError, type MapaZonas, type Usuario } from "@/lib/api";
import { portfolioWeeks } from "@/lib/risk";
import type { DataMode } from "./ApiConnection";

/** Opción del selector de corte. En vivo, cada corte es una corrida (`runId`) de GET /cortes. */
export interface CutOption extends WeekOption {
  runId?: number;
}

const DEMO_CUTS: CutOption[] = WEEKS.slice(-3).reverse();
const DEMO_LATEST = WEEKS[WEEKS.length - 1].id;

const describe = (e: unknown) => (e instanceof Error && e.message ? e.message : "Error inesperado de la API.");

/**
 * Fuente de datos del panel. Arranca siempre en demo (mockContracts.ts); pasa a "live" solo cuando
 * hay sesión y la API devolvió los contratos. Si la API falla, el panel sigue con lo último que tenía.
 */
export function useDashboardData() {
  const [mode, setMode] = useState<DataMode>("demo");
  const [user, setUser] = useState<Usuario | null>(null);
  const [cuts, setCuts] = useState<CutOption[]>(DEMO_CUTS);
  const [cutId, setCutId] = useState<string>(DEMO_LATEST);
  const [contracts, setContracts] = useState<ContractAlert[]>(mockContracts);
  const [zones, setZones] = useState<MapaZonas>(mockZoneMap);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  /** Sesión válida, pero el servidor aún no publica cortes: el panel sigue con la demo. */
  const [awaitingCut, setAwaitingCut] = useState(false);
  /** Retomando una sesión guardada en la pestaña (al montar). */
  const [restoring, setRestoring] = useState(false);
  const request = useRef(0);

  const resetToDemo = useCallback((message = "") => {
    request.current++;
    setMode("demo");
    setAwaitingCut(false);
    setUser(null);
    setCuts(DEMO_CUTS);
    setCutId(DEMO_LATEST);
    setContracts(mockContracts);
    setZones(mockZoneMap);
    setLoading(false);
    setError(message);
  }, []);

  /** Un 401 que ni el refresh pudo salvar: la sesión terminó, volvemos a la demo. */
  const handleFailure = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) {
        resetToDemo("Tu sesión terminó. Vuelve a conectar la API.");
        return true;
      }
      setError(describe(e));
      return false;
    },
    [resetToDemo],
  );

  const loadRun = useCallback(
    async (runId: number, nextUser?: Usuario) => {
      const id = ++request.current;
      setLoading(true);
      setError("");
      try {
        const [alerts, zoneMap] = await Promise.all([
          api.getContractAlerts(runId),
          // El mapa es secundario: si falla, el panel sigue con los contratos.
          api.getZonas(runId).catch(() => null),
        ]);
        if (id !== request.current) return;
        setContracts(alerts);
        setZones(zoneMap ?? { ...mockZoneMap, run_id: runId, zonas: [], otras_zonas: { contratos: 0, priorizadas: 0 } });
        setMode("live");
        setAwaitingCut(false);
        if (nextUser) setUser(nextUser);
        if (!zoneMap) setError("No se pudo cargar el mapa por zonas.");
      } catch (e) {
        if (id === request.current) handleFailure(e);
      } finally {
        if (id === request.current) setLoading(false);
      }
    },
    [handleFailure],
  );

  /** Con sesión iniciada: trae los cortes y carga el más reciente. */
  const goLive = useCallback(
    async (nextUser: Usuario) => {
      setLoading(true);
      setError("");
      try {
        const cortes = await api.getCortes();
        if (cortes.length === 0) {
          // Sesión válida sin corridas publicadas: entra al panel con la demo mientras tanto.
          setUser(nextUser);
          setAwaitingCut(true);
          setLoading(false);
          return;
        }
        const options: CutOption[] = cortes.map((c) => ({
          id: `run-${c.run_id}`,
          label: api.isoWeekLabel(c.fecha_corte),
          date: api.shortDate(c.fecha_corte),
          runId: c.run_id,
        }));
        setCuts(options);
        setCutId(options[0].id);
        await loadRun(options[0].runId!, nextUser);
      } catch (e) {
        setLoading(false);
        handleFailure(e);
      }
    },
    [loadRun, handleFailure],
  );

  // Al montar: si la pestaña ya tenía sesión, la retomamos. Sin token, ni se toca la red.
  useEffect(() => {
    if (!api.hasStoredSession()) return;
    let cancelled = false;
    void (async () => {
      setRestoring(true);
      try {
        const restored = await api.restoreSession();
        if (!cancelled && restored) await goLive(restored);
      } finally {
        if (!cancelled) setRestoring(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [goLive]);

  const login = useCallback(
    async (email: string, password: string) => {
      const u = await api.login(email, password); // los errores los muestra el modal
      await goLive(u);
    },
    [goLive],
  );

  const logout = useCallback(async () => {
    await api.logout().catch(() => undefined);
    resetToDemo();
  }, [resetToDemo]);

  const selectCut = useCallback(
    (id: string) => {
      setCutId(id);
      const runId = cuts.find((c) => c.id === id)?.runId;
      if (mode === "live" && runId !== undefined) void loadRun(runId);
    },
    [cuts, mode, loadRun],
  );

  const retry = useCallback(() => {
    if (mode === "live") {
      const runId = cuts.find((c) => c.id === cutId)?.runId;
      if (runId !== undefined) void loadRun(runId);
    } else if (user) {
      void goLive(user);
    } else {
      setError("");
    }
  }, [mode, cuts, cutId, user, loadRun, goLive]);

  const live = mode === "live";
  const cut = cuts.find((c) => c.id === cutId) ?? cuts[0];
  const runId = live ? cut.runId : undefined;
  // En vivo el motor corre sobre la última semana del historial que devolvió la corrida.
  const engineCut: WeekId = live ? (portfolioWeeks(contracts).at(-1) ?? cut.label) : cut.id;

  const patch = (id: string, next: Partial<ContractAlert>) =>
    setContracts((prev) => prev.map((c) => (c.contractId === id ? { ...c, ...next } : c)));
  const replace = (next: ContractAlert) =>
    setContracts((prev) => prev.map((c) => (c.contractId === next.contractId ? next : c)));

  /** Acciones de la ficha: en vivo van a la API y reemplazan el contrato con lo que devuelve. */
  const actions = {
    async approve(contract: ContractAlert, draft: string) {
      if (!live) {
        patch(contract.contractId, {
          whatsappDraft: draft,
          workflowStatus: contract.workflowStatus === "PENDIENTE" ? "MENSAJE_APROBADO" : contract.workflowStatus,
        });
        return;
      }
      try {
        const res = await api.approveMessage(contract.contractId, draft, runId);
        replace(res.contract);
      } catch (e) {
        // 409: ese texto exacto ya estaba firmado para el contrato en esta corrida.
        if (e instanceof ApiError && e.status === 409) {
          patch(contract.contractId, { whatsappDraft: draft });
          return;
        }
        if (e instanceof ApiError && e.status === 401) handleFailure(e);
        throw e;
      }
    },
    async agreement(contract: ContractAlert, agreement: Agreement) {
      if (!live) return patch(contract.contractId, { agreement, workflowStatus: "ACUERDO" });
      try {
        replace(await api.registerAgreement(contract.contractId, agreement, runId));
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) handleFailure(e);
        throw e;
      }
    },
    async techSupport(contract: ContractAlert, support: TechSupport) {
      if (!support.driverConfirmed) throw new Error("Confirma la avería con el conductor antes de derivar al taller.");
      if (!live) return patch(contract.contractId, { techSupport: support, workflowStatus: "SOPORTE_TECNICO" });
      try {
        replace(await api.registerTechSupport(contract.contractId, support, runId));
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) handleFailure(e);
        throw e;
      }
    },
  };

  return {
    mode,
    live,
    user,
    cuts,
    cut,
    engineCut,
    /** El diagnóstico del agente corresponde al corte más reciente (en vivo, al corte cargado). */
    isLatestCut: live || cut.id === DEMO_LATEST,
    diagnosisCut: live ? cut.label : DEMO_LATEST,
    /** Cambia cuando cambia la fuente de datos (demo o corrida): para limpiar estado local. */
    dataKey: live ? `run-${runId}` : "demo",
    contracts,
    zones,
    loading,
    restoring,
    awaitingCut,
    error,
    login,
    logout,
    selectCut,
    retry,
    actions,
  };
}
