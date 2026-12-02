"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Sparkles, Volume2, VolumeX, X } from "lucide-react";
import { ROL_LABEL, type Rol, type Usuario } from "@/lib/api";
import { cn } from "@/lib/utils";
import { VIEW_LABEL, visibleViews, type DashboardView } from "./Sidebar";

/**
 * Recorrido guiado del primer ingreso. Una tarjeta por vista que el ROL puede ver (lo que no ve no
 * se explica), con para qué sirve, cómo se usa y qué mide. El resto de la pantalla se oscurece y la
 * vista explicada se resalta en el menú; detrás, el panel ya muestra esa vista.
 *
 * - Continuar / Atrás / Saltar recorrido; teclado: → o Enter avanza, ← retrocede, Esc salta.
 * - Botón de sonido: lee la tarjeta con la voz del navegador (Web Speech API, sin servicios externos).
 * - Se recuerda por usuario en este navegador (localStorage); Configuración permite verlo otra vez.
 */

type Paso = {
  view?: DashboardView;
  titulo: string;
  sirve: string;
  uso: string;
  mide: string;
  /** Rótulos propios (bienvenida y rutina); por defecto: para qué sirve, cómo se usa, qué mide. */
  etiquetas?: [string, string, string];
};

/** Lo que hace cada rol y su rutina: abre y cierra el recorrido. */
const GUIA_ROL: Record<string, { trabajo: string; rutina: [string, string, string] }> = {
  analista: {
    trabajo: "Tu trabajo es contactar a tiempo a los clientes con más riesgo y registrar cada gestión.",
    rutina: [
      "Abre Cuotas por vencer y el Resumen: ahí está lo que vence esta semana y el top 20 %.",
      "Trabaja cada contrato desde su ficha: aprueba el mensaje, registra un acuerdo o pide soporte técnico.",
      "Cada mañana revisa la Agenda y cierra los acuerdos que vencen hoy.",
    ],
  },
  supervisor: {
    trabajo: "Tu trabajo es decidir qué atiende el equipo cada semana y seguir sus resultados.",
    rutina: [
      "Mira el Resumen y el Mapa por zonas para entender dónde está el riesgo.",
      "Ajusta y publica las Reglas Lego cuando cambie la capacidad del equipo.",
      "Sigue en la Agenda los acuerdos de cada analista; usa Modelo y entregables para explicar los resultados.",
    ],
  },
  admin: {
    trabajo: "Tu trabajo es dar acceso al equipo y cuidar la configuración del panel, además de supervisar.",
    rutina: [
      "En Usuarios y roles crea una cuenta por persona y comparte su enlace por un canal privado.",
      "Revisa las Reglas de priorización y el Resumen como un supervisor.",
      "Si alguien queda bloqueado o cambia de puesto, desbloquéalo o cambia su rol desde Usuarios.",
    ],
  },
};

const PASOS: Partial<Record<DashboardView, Omit<Paso, "view" | "titulo">>> = {
  resumen: {
    sirve: "Es la foto de la semana: qué contratos conviene atender primero.",
    uso: "Revisa la tabla de contratos prioritarios y toca uno para ver su evidencia.",
    mide: "Contratos evaluados, priorizados (el top 20 %) y cobertura GPS de los últimos 7 días.",
  },
  risk: {
    sirve: "El ranking completo de la cartera por contrato.",
    uso: "Filtra por nivel, top 20 % o sin señal GPS, y busca por contrato o placa.",
    mide: "La probabilidad de que una cuota de las próximas 2 semanas se pague con 7 o más días de atraso.",
  },
  cuotas: {
    sirve: "Dice qué cuota va a fallar y cuándo, para actuar antes del vencimiento.",
    uso: "Toca un día para ver sus cuotas, o filtra por clientes al día y top 20 %.",
    mide: "La probabilidad de pagar con 7 o más días de atraso o seguir impaga al 30 de noviembre.",
  },
  zones: {
    sirve: "Muestra dónde opera la cartera de día, en zonas de unos 11 km.",
    uso: "Cambia de capa y toca una zona (o pasa el mouse) para ver su detalle.",
    mide: "Riesgo promedio, alertas priorizadas, contratos sin señal GPS y caída de actividad. Nunca la ubicación real de un vehículo.",
  },
  investigator: {
    sirve: "Aquí se trabaja cada contrato: evidencia, motivo del riesgo y siguiente acción.",
    uso: "Elige un contrato y usa las pestañas: evidencia y mensaje, movilidad del vehículo, o acuerdo y apoyo técnico.",
    mide: "Lo que más sube el riesgo según el modelo. Nada se envía sin tu aprobación.",
  },
  policy: {
    sirve: "Ajusta las Reglas Lego que ordenan la cola, sin volver a correr el modelo.",
    uso: "Mueve los controles, mira la vista previa y publica una versión nueva.",
    mide: "Qué contratos entran y salen de la cola frente a la política activa.",
  },
  model: {
    sirve: "Explica qué predice cada entregable del reto y cómo rindió.",
    uso: "Consúltala antes de una presentación o si alguien pregunta por el modelo.",
    mide: "El Recall@20 %: cuántos atrasos reales caen dentro del top 20 %.",
  },
  agenda: {
    sirve: "Los seguimientos de los acuerdos de pago que registró el equipo.",
    uso: "Marca cada acuerdo como cumplido o incumplido, reprográmalo, o abre la ficha del contrato para registrar un contacto nuevo.",
    mide: "Los seguimientos que vencen en los próximos 7 o 30 días.",
  },
  users: {
    sirve: "Da acceso al equipo y define qué puede hacer cada persona.",
    uso: "Crea la cuenta, copia el enlace de un solo uso y compártelo por un canal privado.",
    mide: "El estado de cada cuenta y sus últimos accesos.",
  },
  config: {
    sirve: "El corte del modelo que estás viendo y tu sesión.",
    uso: "Cambia de corte, restaura la política base o vuelve a ver este recorrido.",
    mide: "De dónde vienen los datos del panel.",
  },
};

const clave = (u: Usuario) => `pulso.recorrido.v1.${u.id}`;

/** ¿Este usuario ya vio (o saltó) el recorrido en este navegador? */
export function recorridoVisto(u: Usuario): boolean {
  try {
    return window.localStorage.getItem(clave(u)) === "1";
  } catch {
    return true; // sin almacenamiento disponible: no insistir en cada visita
  }
}

function marcarVisto(u: Usuario) {
  try {
    window.localStorage.setItem(clave(u), "1");
  } catch {
    /* almacenamiento bloqueado: el recorrido volverá a ofrecerse */
  }
}

const vozDisponible = () => typeof window !== "undefined" && "speechSynthesis" in window;

function leer(texto: string) {
  if (!vozDisponible()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(texto);
  const voces = synth.getVoices();
  const voz = voces.find((v) => v.lang === "es-PE") ?? voces.find((v) => v.lang.startsWith("es"));
  if (voz) u.voice = voz;
  u.lang = voz?.lang ?? "es-PE";
  u.rate = 1;
  synth.speak(u);
}

const callar = () => {
  if (vozDisponible()) window.speechSynthesis.cancel();
};

type Rect = { x: number; y: number; w: number; h: number };

export function OnboardingTour({
  user,
  onNavigate,
  onClose,
}: {
  user: Usuario;
  onNavigate: (v: DashboardView) => void;
  onClose: () => void;
}) {
  const rol = ROL_LABEL[user.rol as Rol] ?? user.rol;
  const nombre = user.nombre.split(/\s+/)[0] || user.nombre;

  const guia = GUIA_ROL[user.rol] ?? GUIA_ROL.analista;
  const pasos = useMemo<Paso[]>(() => {
    const vistas = visibleViews(user).filter((v) => PASOS[v]);
    return [
      {
        titulo: `Hola, ${nombre}`,
        sirve: `Pulso IA anticipa qué contratos y qué cuotas se van a atrasar, para actuar antes del vencimiento.`,
        uso: guia.trabajo,
        mide: `En un minuto te mostramos las ${vistas.length} vistas que tu rol de ${rol.toLowerCase()} usa. El resto no aparece en tu menú.`,
        etiquetas: ["Qué es", `Tu rol: ${rol.toLowerCase()}`, "Qué verás"],
      },
      ...vistas.map((v) => ({ view: v, titulo: VIEW_LABEL[v], ...PASOS[v]! })),
      {
        titulo: "Tu rutina",
        sirve: guia.rutina[0],
        uso: guia.rutina[1],
        mide: guia.rutina[2],
        etiquetas: ["1 · Primero", "2 · Después", "3 · Cada día"],
      },
    ];
  }, [user, nombre, rol, guia]);

  const [i, setI] = useState(0);
  const [sonido, setSonido] = useState(false);
  const [rect, setRect] = useState<Rect | null>(null);
  const continuarRef = useRef<HTMLButtonElement>(null);
  const paso = pasos[i];
  const ultimo = i === pasos.length - 1;
  const conVoz = vozDisponible();

  const [e1, e2, e3] = paso.etiquetas ?? ["Para qué sirve", "Cómo se usa", "Qué mide"];
  const texto = `${paso.titulo}. ${e1}: ${paso.sirve} ${e2}: ${paso.uso} ${e3}: ${paso.mide}`;

  const cerrar = useCallback(() => {
    callar();
    marcarVisto(user);
    onNavigate("resumen");
    onClose();
  }, [user, onNavigate, onClose]);

  const ir = useCallback(
    (n: number) => {
      if (n >= pasos.length) return cerrar();
      setI(Math.max(0, n));
    },
    [pasos.length, cerrar],
  );

  // El panel detrás muestra la vista que se explica.
  useEffect(() => {
    if (paso.view) onNavigate(paso.view);
  }, [paso.view, onNavigate]);

  // Resalta el botón de la vista en el menú (lateral en escritorio, barra inferior en celular).
  useLayoutEffect(() => {
    const medir = () => {
      const el = paso.view
        ? [...document.querySelectorAll<HTMLElement>(`[data-tour="nav-${paso.view}"], [data-tour="tab-${paso.view}"]`)].find(
            (e) => e.getBoundingClientRect().width > 0,
          )
        : undefined;
      const r = el?.getBoundingClientRect();
      setRect(r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null);
    };
    const raf = requestAnimationFrame(medir);
    window.addEventListener("resize", medir);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", medir);
    };
  }, [paso.view, i]);

  // Lee cada tarjeta mientras el sonido esté encendido.
  useEffect(() => {
    if (sonido) leer(texto);
    return callar;
  }, [sonido, texto]);

  useEffect(() => {
    continuarRef.current?.focus();
  }, [i]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") cerrar();
      else if (e.key === "ArrowRight") ir(i + 1);
      else if (e.key === "ArrowLeft") ir(i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [i, ir, cerrar]);

  // Tarjeta al lado del botón resaltado; sin botón visible (bienvenida), al centro.
  const PAD = 6;
  const tarjeta: React.CSSProperties = rect
    ? rect.x < 300 && rect.y < window.innerHeight - 120
      ? { left: rect.x + rect.w + 20, top: Math.min(Math.max(16, rect.y - 40), window.innerHeight - 440) }
      : { left: 16, right: 16, bottom: window.innerHeight - rect.y + 16, margin: "0 auto", maxWidth: 420 }
    : { left: 0, right: 0, top: "50%", transform: "translateY(-50%)", margin: "0 auto" };

  return (
    <div className="fixed inset-0 z-[60]" role="presentation">
      {/* Fondo oscurecido: con un hueco sobre el botón de la vista, o entero en la bienvenida. */}
      {rect ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-[10px] ring-2 ring-brand-cyan motion-safe:transition-all motion-safe:duration-300"
          style={{
            left: rect.x - PAD,
            top: rect.y - PAD,
            width: rect.w + PAD * 2,
            height: rect.h + PAD * 2,
            boxShadow: "0 0 0 9999px rgb(10 18 48 / 0.62)",
          }}
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-[rgb(10_18_48/0.62)]" />
      )}
      {/* Captura los clics fuera de la tarjeta: el panel no se usa mientras dura el recorrido. */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />

      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="recorrido-titulo"
        aria-describedby="recorrido-cuerpo"
        className="absolute w-[min(400px,calc(100vw-32px))] rounded-[14px] border border-line bg-white p-5 shadow-[0_24px_60px_-20px_rgb(10_18_48/0.55)] motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95"
        style={tarjeta}
        key={i}
      >
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="tabular text-[12px] font-semibold tracking-wide text-brand-blue uppercase">
              {i === 0 ? "Bienvenida" : ultimo ? "Para terminar" : `Vista ${i} de ${pasos.length - 2}`} · {rol}
            </p>
            <h2 id="recorrido-titulo" className="mt-1 flex items-center gap-2 text-[19px] font-bold text-ink">
              {i === 0 && <Sparkles className="size-[18px] shrink-0 text-brand-blue" aria-hidden="true" />}
              {paso.titulo}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {conVoz && (
              <button
                type="button"
                onClick={() => setSonido((s) => !s)}
                aria-pressed={sonido}
                aria-label={sonido ? "Dejar de leer en voz alta" : "Leer en voz alta"}
                title={sonido ? "Dejar de leer en voz alta" : "Leer en voz alta"}
                className={cn(
                  "inline-flex size-9 items-center justify-center rounded-full border transition-colors",
                  sonido ? "border-brand-blue bg-blue-soft text-brand-blue" : "border-line text-ink-muted hover:text-ink",
                )}
              >
                {sonido ? <Volume2 className="size-[18px]" aria-hidden="true" /> : <VolumeX className="size-[18px]" aria-hidden="true" />}
              </button>
            )}
            <button
              type="button"
              onClick={cerrar}
              aria-label="Saltar recorrido"
              title="Saltar recorrido"
              className="inline-flex size-9 items-center justify-center rounded-full text-ink-muted hover:bg-surface hover:text-ink"
            >
              <X className="size-[18px]" aria-hidden="true" />
            </button>
          </div>
        </header>

        <dl id="recorrido-cuerpo" className="mt-4 space-y-3 text-[14px] leading-[1.5]">
          <Fila etiqueta={paso.etiquetas?.[0] ?? "Para qué sirve"} texto={paso.sirve} />
          <Fila etiqueta={paso.etiquetas?.[1] ?? "Cómo se usa"} texto={paso.uso} />
          <Fila etiqueta={paso.etiquetas?.[2] ?? "Qué mide"} texto={paso.mide} />
        </dl>

        {ultimo && (
          <p className="mt-4 rounded-[8px] bg-surface px-3 py-2 text-[13px] text-ink-muted">
            Puedes repetir este recorrido cuando quieras desde Configuración.
          </p>
        )}

        <div className="mt-5 flex items-center gap-1.5" aria-hidden="true">
          {pasos.map((_, k) => (
            <span
              key={k}
              className={cn(
                "h-1.5 rounded-full motion-safe:transition-all",
                k === i ? "w-5 bg-brand-blue" : k < i ? "w-1.5 bg-brand-blue/50" : "w-1.5 bg-track",
              )}
            />
          ))}
        </div>

        <footer className="mt-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={cerrar}
            className="min-h-[40px] rounded-[8px] px-2 text-[13px] font-semibold text-ink-muted hover:text-ink"
          >
            {ultimo ? (
              "Cerrar"
            ) : (
              <>
                <span className="sm:hidden">Saltar</span>
                <span className="hidden sm:inline">Saltar recorrido</span>
              </>
            )}
          </button>
          <div className="flex items-center gap-2">
            {i > 0 && (
              <button
                type="button"
                onClick={() => ir(i - 1)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-line bg-white px-3 text-[14px] font-semibold text-ink hover:bg-surface"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                Atrás
              </button>
            )}
            <button
              ref={continuarRef}
              type="button"
              onClick={() => ir(i + 1)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] bg-brand-blue px-4 text-[14px] font-semibold text-white hover:bg-blue-hover"
            >
              {i === 0 ? "Empezar" : ultimo ? "Terminar" : "Continuar"}
              {!ultimo && <ArrowRight className="size-4" aria-hidden="true" />}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}

function Fila({ etiqueta, texto }: { etiqueta: string; texto: string }) {
  return (
    <div>
      <dt className="text-[12px] font-semibold tracking-wide text-ink-muted uppercase">{etiqueta}</dt>
      <dd className="mt-0.5 text-ink">{texto}</dd>
    </div>
  );
}
