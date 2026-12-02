"use client";

import { useEffect, useState } from "react";
import { ArrowRight, ChevronDown, Lock } from "lucide-react";
import { ROL_LABEL, type Rol, type Usuario } from "@/lib/api";
import { ENTREGABLES, METRICA_OFICIAL, pct } from "@/lib/modelFacts";
import { cn } from "@/lib/utils";
import { VIEW_LABEL, canSee, type DashboardView } from "./Sidebar";

type Paso = { texto: string; vista: DashboardView; boton: string };

/**
 * Qué hace cada rol en el panel. Refleja PERMISOS (lib/api.ts): si cambia un permiso, se cambia
 * también aquí para que la guía no prometa algo que el servidor rechaza.
 */
const GUIA: Record<Rol, { foco: string; pasos: Paso[]; noHace: string }> = {
  analista: {
    foco: "Trabajas la cola: contactas a los clientes priorizados y registras cada gestión.",
    pasos: [
      { texto: "Elige a quién contactar en las cuotas que vencen y en el ranking.", vista: "cuotas", boton: "Ver cuotas" },
      { texto: "En la ficha, revisa la evidencia, aprueba el WhatsApp o registra el contacto.", vista: "investigator", boton: "Abrir ficha" },
      { texto: "Revisa tus acuerdos de pago: cumplió, no cumplió o reprogramar.", vista: "agenda", boton: "Mi agenda" },
    ],
    noHace: "Las reglas de la cola y el modelo los ajusta tu supervisor; los usuarios, el administrador.",
  },
  supervisor: {
    foco: "Decides cómo se ordena la cola y vigilas que el equipo la trabaje.",
    pasos: [
      { texto: "Mira cuántas tareas siguen abiertas en el top 20 % y en qué zonas.", vista: "zones", boton: "Ver zonas" },
      { texto: "Ajusta las Reglas Lego, revisa quién entra y sale, y publica.", vista: "policy", boton: "Abrir reglas" },
      { texto: "Revisa los acuerdos de todo el equipo y los vencidos.", vista: "agenda", boton: "Agenda del equipo" },
    ],
    noHace: "También puedes operar contratos como un analista. Crear usuarios y cambiar roles es del administrador.",
  },
  admin: {
    foco: "Tienes todo lo del supervisor y además gestionas quién entra al panel.",
    pasos: [
      { texto: "Invita al equipo y asigna su rol: analista o supervisor.", vista: "users", boton: "Usuarios y roles" },
      { texto: "Publica las Reglas Lego que usará la cola de todos.", vista: "policy", boton: "Abrir reglas" },
      { texto: "Consulta los resultados del modelo antes de presentar.", vista: "model", boton: "Ver modelo" },
    ],
    noHace: "Ningún rol envía mensajes automáticos: cada WhatsApp lo aprueba una persona.",
  },
};

/** Tarjeta del Resumen: qué hace el rol de la sesión hoy, con atajos a sus vistas. */
export function RoleGuide({ user, onNavigate }: { user: Usuario; onNavigate: (v: DashboardView) => void }) {
  const rol: Rol = user.rol === "admin" || user.rol === "supervisor" ? user.rol : "analista";
  const guia = GUIA[rol];
  const pasos = guia.pasos.filter((p) => canSee(p.vista, user));
  const { open, setOpen } = useGuiaAbierta(user.id);
  return (
    <section aria-labelledby="rol-title" className="rounded-[12px] border border-line bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="rol-title" className="text-[17px] font-semibold text-ink">
          Tu trabajo como {ROL_LABEL[rol].toLowerCase()}
        </h2>
        <div className="flex items-center gap-2">
          <span className="hidden sm:block">
            <RolChips actual={rol} />
          </span>
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls="rol-guia"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-[8px] px-2 text-[13px] font-semibold text-brand-blue hover:bg-surface"
          >
            {open ? "Ocultar guía" : "Ver guía"}
            <ChevronDown className={cn("size-4 transition-transform duration-150", open && "rotate-180")} aria-hidden="true" />
          </button>
        </div>
      </div>
      <p className="mt-1 text-[14px] text-ink-muted">{guia.foco}</p>
      <div id="rol-guia" hidden={!open}>
      <ol className="mt-4 grid gap-3 md:grid-cols-3">
        {pasos.map((p, i) => (
          <li key={p.vista} className="flex flex-col justify-between gap-3 rounded-[8px] border border-line bg-surface p-3">
            <p className="flex gap-2 text-[14px] leading-[1.45] text-ink">
              <span className="tabular flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-navy text-[12px] font-bold text-white">
                {i + 1}
              </span>
              {p.texto}
            </p>
            <button
              type="button"
              onClick={() => onNavigate(p.vista)}
              aria-label={`${p.boton}: ir a ${VIEW_LABEL[p.vista]}`}
              className="inline-flex min-h-[40px] items-center gap-1.5 self-start rounded-[8px] px-2 text-[14px] font-semibold text-brand-blue hover:underline hover:underline-offset-4"
            >
              {p.boton}
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
      <p className="mt-3 flex items-start gap-2 text-[13px] text-ink-muted">
        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        {guia.noHace}
      </p>
      </div>
    </section>
  );
}

/**
 * La guía se abre completa la primera vez que el usuario entra en este navegador. Después (y siempre en
 * móvil, donde empuja los KPI fuera de la pantalla) queda plegada en una línea con "Ver guía".
 */
function useGuiaAbierta(userId: number) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const clave = `pulso.guia-rol.v1.${userId}`;
    try {
      const vista = window.localStorage.getItem(clave) === "1";
      window.localStorage.setItem(clave, "1");
      const movil = window.matchMedia("(max-width: 767px)").matches;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- preferencia guardada en el navegador: solo existe en el cliente
      if (vista || movil) setOpen(false);
    } catch {
      /* sin localStorage (modo privado estricto): la guía queda abierta */
    }
  }, [userId]);
  return { open, setOpen };
}

/** Los tres roles, con el de la sesión resaltado: deja ver de un vistazo quién hace qué. */
function RolChips({ actual }: { actual: Rol }) {
  const roles: Rol[] = ["analista", "supervisor", "admin"];
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Roles del equipo">
      {roles.map((r) => (
        <li
          key={r}
          aria-current={r === actual ? "true" : undefined}
          title={RESUMEN_ROL[r]}
          className={cn(
            "rounded-full px-2.5 py-0.5 text-[12px] font-semibold",
            r === actual ? "bg-brand-navy text-white" : "border border-line text-ink-muted",
          )}
        >
          {ROL_LABEL[r]}
        </li>
      ))}
    </ul>
  );
}

const RESUMEN_ROL: Record<Rol, string> = {
  analista: "Contacta clientes, aprueba mensajes y registra acuerdos",
  supervisor: "Todo lo del analista + Reglas Lego y modelo",
  admin: "Todo lo del supervisor + usuarios y roles",
};

/**
 * Qué tan bien prioriza el modelo (Recall@20 % en test), con E1 y E2 juntos y sin mezclarlos:
 * cada uno dice en qué vista se usa. Cifras de lib/modelFacts (única fuente).
 */
export function ModelResultCard({ onModel }: { onModel?: () => void }) {
  return (
    <section aria-labelledby="resultado-title" className="rounded-[12px] border border-line bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="resultado-title" className="text-[17px] font-semibold text-ink">
          Qué tan bien prioriza el modelo
        </h2>
        {onModel && (
          <button
            type="button"
            onClick={onModel}
            className="inline-flex min-h-[40px] items-center rounded-[8px] px-2 text-[14px] font-semibold text-brand-blue hover:underline hover:underline-offset-4"
          >
            Ver detalle
          </button>
        )}
      </div>
      <p className="mt-1 text-[13px] text-ink-muted">
        {METRICA_OFICIAL} en test: de cada 100 atrasos reales, cuántos caen dentro del top 20 % que el equipo revisa.
      </p>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        {ENTREGABLES.map((e) => (
          <div key={e.id}>
            <dt className="text-[13px] text-ink-muted">
              <span className="font-semibold text-ink">{e.id}</span> · {e.nombre.toLowerCase()} ·{" "}
              {e.id === "E1" ? "este Resumen y el ranking" : "Cuotas por vencer"}
            </dt>
            <dd className="tabular mt-1 text-[28px] leading-none font-bold text-ink">
              {pct(e.recallTest)}
              <span className="text-[15px] font-semibold text-ink-muted"> %</span>
            </dd>
            <dd className="mt-2 h-1.5 overflow-hidden rounded-full bg-track" aria-hidden="true">
              <span className="block h-full rounded-full bg-brand-blue" style={{ width: `${e.recallTest * 100}%` }} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
