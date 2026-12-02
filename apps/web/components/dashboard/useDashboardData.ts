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

/** Opción del selector de corte: cada corte es una corrida (`runId`) de GET /cortes. */
export interface CutOption extends WeekOption {
  runId?: number;
}

/**
 * En qué punto está el panel. Con sesión nunca se muestran datos inventados: si algo no cargó, la
 * vista lo dice y ofrece cómo seguir. La única excepción es el modo demo, que el usuario elige y
 * que se rotula como datos ficticios en todo momento.
 *   anon     → sin sesión: pantalla de acceso.
 *   loading  → con sesión, pidiendo cortes o la corrida.
 *   no-cut   → con sesión, pero el servidor todavía no publica ninguna corrida del modelo.
 *   error    → con sesión, la API no respondió (caída, red, 5xx) y no hay datos que mostrar.
 *   ready    → corrida cargada.
 */
export type DataStatus = "anon" | "loading" | "no-cut" | "error" | "ready";

const NO_CUT: CutOption = { id: "", label: "—", date: "—" };

/** Usuario del modo demo: supervisor, para recorrer ranking, ficha, reglas y modelo. */
export const DEMO_USER: Usuario = { id: -1, email: "demo@pulso.local", nombre: "Demo", rol: "supervisor" };

/** Cortes de la demo, del más reciente al más antiguo (como GET /cortes). */
const DEMO_CUTS: CutOption[] = [...WEEKS].reverse();

const describe = (e: unknown) => (e instanceof Error && e.message ? e.message : "Error inesperado de la API.");

export function useDashboardData() {
  const [user, setUser] = useState<Usuario | null>(null);
  const [status, setStatus] = useState<DataStatus>("anon");
  const [cuts, setCuts] = useState<CutOption[]>([]);
  const [cutId, setCutId] = useState<string>("");
  const [contracts, setContracts] = useState<ContractAlert[]>([]);
  const [zones, setZones] = useState<MapaZonas | null>(null);
  /** Petición en curso (también al cambiar de corte con datos ya cargados). */
  const [loading, setLoading] = useState(false);
  /** Motivo del último fallo, para el aviso de la vista. */
  const [error, setError] = useState("");
  /** Retomando una sesión guardada en la pestaña (al montar). */
  const [restoring, setRestoring] = useState(false);
  /** Modo demo: datos ficticios locales, sin servidor. Siempre se avisa en pantalla. */
  const [demo, setDemo] = useState(false);
  const request = useRef(0);
  const hasData = useRef(false);

  const signOut = useCallback((message = "") => {
    request.current++;
    hasData.current = false;
    setDemo(false);
    setUser(null);
    setStatus("anon");
    setCuts([]);
    setCutId("");
    setContracts([]);
    setZones(null);
    setLoading(false);
    setError(message);
  }, []);

  /** Un fallo de la API. El 401 lo resuelve el evento de sesión vencida (más abajo). */
  const fail = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 401) return;
    setError(describe(e));
    // Con datos ya cargados se siguen mostrando (el aviso va en la barra); sin datos, la vista
    // muestra el esqueleto con el motivo.
    if (!hasData.current) setStatus("error");
  }, []);

  const loadRun = useCallback(
    async (runId: number) => {
      const id = ++request.current;
      setLoading(true);
      setError("");
      try {
        const [alerts, zoneMap] = await Promise.all([
          api.getContractAlerts(runId),
          // El mapa es secundario: si falla, el panel sigue con los contratos y el mapa avisa.
          api.getZonas(runId).catch(() => null),
        ]);
        if (id !== request.current) return;
        hasData.current = true;
        setContracts(alerts);
        setZones(zoneMap);
        setStatus("ready");
      } catch (e) {
        if (id === request.current) fail(e);
      } finally {
        if (id === request.current) setLoading(false);
      }
    },
    [fail],
  );

  /** Con sesión iniciada: trae los cortes y carga el más reciente. */
  const goLive = useCallback(
    async (nextUser: Usuario) => {
      setUser(nextUser);
      if (!hasData.current) setStatus("loading");
      setLoading(true);
      setError("");
      try {
        const cortes = await api.getCortes();
        if (cortes.length === 0) {
          hasData.current = false;
          setCuts([]);
          setContracts([]);
          setZones(null);
          setStatus("no-cut");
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
        await loadRun(options[0].runId!);
      } catch (e) {
        setLoading(false);
        fail(e);
      }
    },
    [loadRun, fail],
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
      } catch (e) {
        if (!cancelled) setError(`No se pudo recuperar tu sesión: ${describe(e)}`);
      } finally {
        if (!cancelled) setRestoring(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [goLive]);

  // Cualquier petición que termine en 401 sin poder renovar avisa por este evento: volvemos al
  // acceso con un mensaje claro, en vez de seguir mostrando "Conectado" con una sesión muerta.
  useEffect(() => {
    const onExpired = () => signOut("Tu sesión expiró. Inicia sesión de nuevo para seguir.");
    window.addEventListener(api.SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(api.SESSION_EXPIRED_EVENT, onExpired);
  }, [signOut]);

  // Con sesión: comprobarla al volver a la pestaña y cada 4 min mientras está visible. /auth/me
  // renueva el access token si venció y marca actividad (el "en línea" del panel de usuarios).
  const signedIn = user !== null;
  useEffect(() => {
    if (!signedIn) return;
    let last = Date.now();
    const check = () => {
      // focus y visibilitychange llegan juntos al volver: una sola consulta cada 30 s como máximo.
      if (document.visibilityState !== "visible" || Date.now() - last < 30_000) return;
      last = Date.now();
      void api.me().catch(() => undefined);
    };
    const timer = window.setInterval(check, 4 * 60_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [signedIn]);

  // Sin corrida publicada: se vuelve a preguntar cada 2 min, así el panel se llena solo cuando
  // el equipo de modelo publique el primer corte.
  useEffect(() => {
    if (status !== "no-cut" || !user) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void goLive(user);
    }, 2 * 60_000);
    return () => window.clearInterval(timer);
  }, [status, user, goLive]);

  /** Entra sin servidor con la cartera ficticia de data/mockContracts.ts. */
  const enterDemo = useCallback(() => {
    request.current++;
    hasData.current = true;
    setDemo(true);
    setUser(DEMO_USER);
    setCuts(DEMO_CUTS);
    setCutId(DEMO_CUTS[0].id);
    setContracts(structuredClone(mockContracts));
    setZones(structuredClone(mockZoneMap));
    setLoading(false);
    setError("");
    setStatus("ready");
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const u = await api.login(email, password); // los errores los muestra el formulario
      await goLive(u);
    },
    [goLive],
  );

  const logout = useCallback(async () => {
    if (!demo) await api.logout().catch(() => undefined);
    signOut();
  }, [demo, signOut]);

  const selectCut = useCallback(
    (id: string) => {
      setCutId(id);
      if (demo) return; // la demo recalcula el ranking con el corte elegido, sin red
      const runId = cuts.find((c) => c.id === id)?.runId;
      if (runId !== undefined) void loadRun(runId);
    },
    [demo, cuts, loadRun],
  );

  const retry = useCallback(() => {
    if (demo) return;
    const runId = cuts.find((c) => c.id === cutId)?.runId;
    if (status === "ready" && runId !== undefined) void loadRun(runId);
    else if (user) void goLive(user);
  }, [demo, status, cuts, cutId, user, loadRun, goLive]);

  const ready = status === "ready";
  const cut = cuts.find((c) => c.id === cutId) ?? cuts[0] ?? NO_CUT;
  const runId = ready ? cut.runId : undefined;
  // El motor corre sobre la última semana del historial que devolvió la corrida; en la demo,
  // sobre el corte elegido (el historial ficticio cubre varias semanas).
  const engineCut: WeekId = demo ? cut.id : (portfolioWeeks(contracts).at(-1) ?? cut.label);
  const isLatestCut = !demo || cut.id === DEMO_CUTS[0].id;

  const patch = (id: string, next: Partial<ContractAlert>) =>
    setContracts((prev) => prev.map((c) => (c.contractId === id ? { ...c, ...next } : c)));
  const replace = (next: ContractAlert) =>
    setContracts((prev) => prev.map((c) => (c.contractId === next.contractId ? next : c)));

  /** Acciones de la demo: solo cambian el estado local (nada se guarda ni se envía). */
  const demoActions = {
    async approve(contract: ContractAlert, draft: string) {
      patch(contract.contractId, { whatsappDraft: draft, workflowStatus: "MENSAJE_APROBADO" });
    },
    async agreement(contract: ContractAlert, agreement: Agreement) {
      patch(contract.contractId, { agreement, workflowStatus: "ACUERDO" });
    },
    async techSupport(contract: ContractAlert, support: TechSupport) {
      if (!support.driverConfirmed) throw new Error("Confirma la avería con el conductor antes de derivar al taller.");
      patch(contract.contractId, { techSupport: support, workflowStatus: "SOPORTE_TECNICO" });
    },
    async closed() {},
  };

  /** Acciones de la ficha: van a la API y reemplazan el contrato con lo que devuelve. */
  const apiActions = {
    async approve(contract: ContractAlert, draft: string) {
      try {
        const res = await api.approveMessage(contract.contractId, draft, runId);
        replace(res.contract);
      } catch (e) {
        // 409: ese texto exacto ya estaba firmado para el contrato en esta corrida.
        if (e instanceof ApiError && e.status === 409) {
          patch(contract.contractId, { whatsappDraft: draft });
          return;
        }
        throw e;
      }
    },
    async agreement(contract: ContractAlert, agreement: Agreement) {
      replace(await api.registerAgreement(contract.contractId, agreement, runId));
    },
    async techSupport(contract: ContractAlert, support: TechSupport) {
      if (!support.driverConfirmed) throw new Error("Confirma la avería con el conductor antes de derivar al taller.");
      replace(await api.registerTechSupport(contract.contractId, support, runId));
    },
    /**
     * Tras cerrar un soporte o un acuerdo desde el expediente: trae el contrato otra vez
     * (GET /web/contract-alerts/{code}) para que el estado del flujo lo decida el servidor.
     */
    async closed(contract: ContractAlert) {
      try {
        replace(await api.getContractAlert(contract.contractId, runId));
      } catch {
        // El cierre ya quedó guardado; el estado se corrige en la próxima carga de la corrida.
      }
    },
  };

  const actions = demo ? demoActions : apiActions;

  return {
    status,
    demo,
    ready,
    user,
    cuts,
    cut,
    engineCut,
    /** El diagnóstico del agente corresponde al corte cargado. */
    isLatestCut,
    diagnosisCut: cut.label,
    /** Cambia con la corrida cargada: para limpiar estado local. */
    dataKey: demo ? "demo" : `run-${runId ?? "none"}`,
    runId,
    contracts,
    zones,
    loading,
    restoring,
    error,
    login,
    enterDemo,
    logout,
    selectCut,
    retry,
    actions,
  };
}
