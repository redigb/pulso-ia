"use client";

import { Fragment, useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Unlock,
  UserPlus,
} from "lucide-react";
import {
  ROL_LABEL,
  closeUserSessions,
  createUser,
  getUserAccess,
  invitationLink,
  listUsers,
  resetUser,
  unlockUser,
  updateUser,
  type Acceso,
  type EstadoUsuario,
  type InvitacionEmitida,
  type Rol,
  type Usuario,
  type UsuarioAdmin,
} from "@/lib/api";
import { cn } from "@/lib/utils";

const ROLES: Rol[] = ["analista", "supervisor", "admin"];

const ROL_HINT: Record<Rol, string> = {
  analista: "Trabaja la cola: ficha, mensajes y gestiones.",
  supervisor: "Lo del analista y además guarda Reglas Lego.",
  admin: "Todo lo anterior y administra usuarios.",
};

const ESTADO_META: Record<EstadoUsuario, { label: string; cls: string }> = {
  activo: { label: "Activo", cls: "bg-risk-low-bg text-ok" },
  pendiente: { label: "Pendiente", cls: "bg-risk-mid-bg text-brand-blue" },
  bloqueado: { label: "Bloqueado", cls: "bg-risk-high-bg text-warn" },
  desactivado: { label: "Desactivado", cls: "bg-surface text-ink-muted" },
};

const inputCls =
  "mt-1.5 min-h-[44px] w-full rounded-[8px] border border-line bg-white px-3 text-[14px] text-ink focus-visible:border-brand-blue aria-[invalid=true]:border-danger";

const btnCls =
  "inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border border-line bg-white px-2.5 text-[13px] font-semibold text-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50";

const describe = (e: unknown) => (e instanceof Error && e.message ? e.message : "Error inesperado de la API.");

function fecha(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("es-PE", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/** Enlace de un solo uso: se muestra una vez, con botón de copiar. */
function InvitationNotice({
  name,
  invitation,
  onClose,
}: {
  name: string;
  invitation: InvitacionEmitida;
  onClose: () => void;
}) {
  const link = invitationLink(invitation.token);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <section role="status" className="rounded-[12px] border border-brand-blue/30 bg-risk-mid-bg p-5">
      <p className="text-[15px] font-semibold text-ink">
        {invitation.tipo === "activacion" ? "Cuenta creada" : "Clave restablecida"} · {name}
      </p>
      <p className="mt-1 text-[13px] text-ink-muted">
        Comparte este enlace por un canal privado. Sirve una sola vez, vence el {fecha(invitation.expira_en)} y no se
        vuelve a mostrar.
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          readOnly
          value={link}
          aria-label="Enlace de activación"
          className={cn(inputCls, "mt-0 font-mono text-[12px]")}
          onFocus={(e) => e.target.select()}
        />
        <button type="button" onClick={copy} className={cn(btnCls, "min-h-[44px] justify-center px-4")}>
          {copied ? (
            <Check className="size-4 text-ok" aria-hidden="true" />
          ) : (
            <Copy className="size-4" aria-hidden="true" />
          )}
          {copied ? "Copiado" : "Copiar"}
        </button>
        <button type="button" onClick={onClose} className={cn(btnCls, "min-h-[44px] justify-center px-4")}>
          Listo
        </button>
      </div>
    </section>
  );
}

function NewUserForm({ onCreated }: { onCreated: (u: UsuarioAdmin, inv: InvitacionEmitida) => void }) {
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [rol, setRol] = useState<Rol>("analista");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (nombre.trim().length < 2 || !email.includes("@")) {
      setError("Escribe el nombre y un correo válido.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await createUser({
        nombre: nombre.trim(),
        email: email.trim(),
        rol,
      });
      onCreated(res.usuario, res.invitacion);
      setNombre("");
      setEmail("");
      setRol("analista");
    } catch (err) {
      setError(describe(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="nuevo-usuario" className="rounded-[12px] border border-line bg-white p-5">
      <h2 id="nuevo-usuario" className="text-[17px] font-semibold text-ink">
        Invitar a una persona
      </h2>
      <p className="mt-1 text-[13px] text-ink-muted">
        La cuenta se crea sin clave. Recibirás un enlace para que la persona elija la suya.
      </p>
      <form onSubmit={submit} noValidate className="mt-4 grid gap-4 md:grid-cols-[1fr_1fr_200px_auto] md:items-end">
        <div>
          <label htmlFor="nu-nombre" className="text-[14px] font-medium text-ink">
            Nombre
          </label>
          <input
            id="nu-nombre"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            autoComplete="off"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="nu-email" className="text-[14px] font-medium text-ink">
            Correo
          </label>
          <input
            id="nu-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="off"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="nu-rol" className="text-[14px] font-medium text-ink">
            Rol
          </label>
          <select id="nu-rol" value={rol} onChange={(e) => setRol(e.target.value as Rol)} className={inputCls}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROL_LABEL[r]}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[8px] bg-brand-blue px-4 text-[14px] font-semibold text-white hover:bg-blue-hover disabled:opacity-60"
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <UserPlus className="size-4" aria-hidden="true" />
          )}
          Crear e invitar
        </button>
      </form>
      <p className="mt-2 text-[12px] text-ink-muted">{ROL_HINT[rol]}</p>
      {error && (
        <p role="alert" className="mt-3 flex items-start gap-2 text-[13px] text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </section>
  );
}

const ACCESO_META: Record<Acceso["resultado"], { label: string; cls: string }> = {
  exitoso: { label: "Ingreso", cls: "text-ok" },
  activacion: { label: "Activó su cuenta", cls: "text-brand-blue" },
  clave_incorrecta: { label: "Clave incorrecta", cls: "text-warn" },
  bloqueado: { label: "Cuenta bloqueada", cls: "text-danger" },
  inactivo: { label: "Cuenta inactiva", cls: "text-ink-muted" },
};

/** "Chrome en Windows" a partir del user agent: suficiente para reconocer un acceso extraño. */
function device(ua: string | null): string {
  if (!ua) return "Dispositivo desconocido";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : /curl|python|httpx|PostmanRuntime/i.test(ua)
              ? "Script"
              : "Navegador";
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad/.test(ua)
        ? "iOS"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "";
  return os ? `${browser} en ${os}` : browser;
}

/** Últimos accesos de una cuenta (GET /usuarios/{id}/accesos): para revisar intentos fallidos y bloqueos. */
function AccessHistory({ user }: { user: UsuarioAdmin }) {
  const [state, setState] = useState<{ items: Acceso[] | null; error: string }>({ items: null, error: "" });

  useEffect(() => {
    let cancelled = false;
    getUserAccess(user.id, 15)
      .then((items) => !cancelled && setState({ items, error: "" }))
      .catch((e) => !cancelled && setState({ items: null, error: describe(e) }));
    return () => {
      cancelled = true;
    };
  }, [user.id]);

  if (state.error) return <p className="text-[13px] text-danger">{state.error}</p>;
  if (!state.items)
    return (
      <p className="flex items-center gap-2 text-[13px] text-ink-muted">
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        Cargando accesos…
      </p>
    );
  if (state.items.length === 0)
    return <p className="text-[13px] text-ink-muted">Todavía no hay accesos registrados.</p>;

  const failed = state.items.filter((a) => a.resultado === "clave_incorrecta" || a.resultado === "bloqueado").length;
  return (
    <div>
      <p className="mb-2 flex items-center gap-1.5 text-[13px] text-ink-muted">
        <ShieldCheck className="size-4" aria-hidden="true" />
        Últimos {state.items.length} intentos ·{" "}
        {failed ? <span className="font-semibold text-warn">{failed} {failed === 1 ? "fallido" : "fallidos"}</span> : "ninguno fallido"}
        {user.ultima_ip && <> · última IP {user.ultima_ip}</>}
      </p>
      <ol className="grid gap-1 text-[13px] sm:grid-cols-2">
        {state.items.map((a, i) => {
          const meta = ACCESO_META[a.resultado];
          return (
            <li
              key={`${a.creado_en}-${i}`}
              className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-[6px] bg-white px-3 py-1.5"
            >
              <span className={cn("font-semibold", meta.cls)}>{meta.label}</span>
              <span className="tabular text-ink-muted">{fecha(a.creado_en)}</span>
              <span className="w-full text-[12px] text-ink-muted">
                {device(a.user_agent)}
                {a.ip ? ` · ${a.ip}` : ""}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function UsersPanel({ me }: { me: Usuario }) {
  const [users, setUsers] = useState<UsuarioAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<{
    name: string;
    invitation: InvitacionEmitida;
  } | null>(null);
  const [openAccess, setOpenAccess] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setUsers(await listUsers());
    } catch (e) {
      setError(describe(e));
    } finally {
      setLoading(false);
    }
  }, []);

  // Carga inicial: el estado se actualiza en el callback de la petición, no dentro del efecto.
  useEffect(() => {
    let cancelled = false;
    listUsers()
      .then((list) => !cancelled && setUsers(list))
      .catch((e) => !cancelled && setError(describe(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const replace = (u: UsuarioAdmin) => setUsers((prev) => prev.map((x) => (x.id === u.id ? u : x)));

  /** Ejecuta una acción sobre una fila; los errores (403, 409, 422) se muestran arriba de la tabla. */
  const run = async (id: number, fn: () => Promise<void>) => {
    setBusyId(id);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(describe(e));
    } finally {
      setBusyId(null);
    }
  };

  const changeRole = (u: UsuarioAdmin, rol: Rol) => run(u.id, async () => replace(await updateUser(u.id, { rol })));

  const toggleActive = (u: UsuarioAdmin) => {
    const activar = u.estado === "desactivado";
    if (!activar && !window.confirm(`¿Desactivar a ${u.nombre}? Se cerrarán sus sesiones y no podrá entrar.`)) return;
    return run(u.id, async () => replace(await updateUser(u.id, { activo: activar })));
  };

  const reset = (u: UsuarioAdmin) => {
    if (!window.confirm(`¿Restablecer la clave de ${u.nombre}? Su clave actual dejará de funcionar.`)) return;
    return run(u.id, async () => {
      const invitation = await resetUser(u.id);
      setNotice({ name: u.nombre, invitation });
      await load();
    });
  };

  const closeSessions = (u: UsuarioAdmin) => {
    if (!window.confirm(`¿Cerrar todas las sesiones de ${u.nombre}?`)) return;
    return run(u.id, async () => {
      await closeUserSessions(u.id);
      await load();
    });
  };

  const unlock = (u: UsuarioAdmin) => run(u.id, async () => replace(await unlockUser(u.id)));

  return (
    <div className="flex flex-col gap-4">
      {notice && <InvitationNotice name={notice.name} invitation={notice.invitation} onClose={() => setNotice(null)} />}

      <NewUserForm
        onCreated={(u, invitation) => {
          setUsers((prev) => [...prev, u]);
          setNotice({ name: u.nombre, invitation });
        }}
      />

      <section aria-labelledby="equipo-title" className="rounded-[12px] border border-line bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 id="equipo-title" className="text-[17px] font-semibold text-ink">
              Equipo
            </h2>
            <p className="tabular text-[13px] text-ink-muted">
              {users.length} {users.length === 1 ? "cuenta" : "cuentas"} · {users.filter((u) => u.en_linea).length} en
              línea
            </p>
          </div>
          <button type="button" onClick={() => void load()} disabled={loading} className={btnCls}>
            <RefreshCw className={cn("size-3.5", loading && "animate-spin")} aria-hidden="true" />
            Actualizar
          </button>
        </div>

        {error && (
          <p role="alert" className="flex items-start gap-2 border-b border-line px-5 py-3 text-[13px] text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[14px]">
            <thead>
              <tr className="border-b border-line text-[12px] font-semibold tracking-wide text-ink-muted uppercase">
                <th className="px-5 py-3">Persona</th>
                <th className="px-3 py-3">Rol</th>
                <th className="px-3 py-3">Estado</th>
                <th className="px-3 py-3">Último acceso</th>
                <th className="px-5 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading && users.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-ink-muted">
                    <Loader2 className="mr-2 inline size-4 animate-spin" aria-hidden="true" />
                    Cargando equipo…
                  </td>
                </tr>
              )}
              {users.map((u) => {
                const self = u.id === me.id;
                const busy = busyId === u.id;
                const meta = ESTADO_META[u.estado];
                return (
                  <Fragment key={u.id}>
                    <tr className={cn("border-b border-line", openAccess === u.id && "border-b-0 bg-surface/60")}>
                      <td className="px-5 py-3">
                        <span className="flex items-center gap-2 font-semibold text-ink">
                          <span
                            className={cn("size-2 shrink-0 rounded-full", u.en_linea ? "bg-ok" : "bg-line-strong")}
                            aria-label={u.en_linea ? "En línea" : "Sin conexión"}
                            role="img"
                          />
                          {u.nombre}
                          {self && <span className="text-[12px] font-normal text-ink-muted">(tú)</span>}
                        </span>
                        <span className="block pl-4 text-[13px] text-ink-muted">{u.email}</span>
                      </td>
                      <td className="px-3 py-3">
                        <label className="sr-only" htmlFor={`rol-${u.id}`}>
                          Rol de {u.nombre}
                        </label>
                        <select
                          id={`rol-${u.id}`}
                          value={u.rol}
                          disabled={self || busy}
                          title={self ? "No puedes cambiar tu propio rol" : undefined}
                          onChange={(e) => void changeRole(u, e.target.value as Rol)}
                          className="min-h-[36px] rounded-[6px] border border-line bg-white px-2 text-[13px] text-ink disabled:opacity-60"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROL_LABEL[r]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={cn("inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold", meta.cls)}
                        >
                          {meta.label}
                        </span>
                        {u.estado === "pendiente" && u.invitacion_vence && (
                          <span className="block text-[12px] text-ink-muted">
                            enlace vence {fecha(u.invitacion_vence)}
                          </span>
                        )}
                      </td>
                      <td className="tabular px-3 py-3 text-[13px] text-ink-muted">{fecha(u.ultimo_login)}</td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {u.estado === "bloqueado" && (
                            <button type="button" disabled={busy} onClick={() => void unlock(u)} className={btnCls}>
                              <Unlock className="size-3.5" aria-hidden="true" />
                              Desbloquear
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy || u.estado === "desactivado"}
                            onClick={() => void reset(u)}
                            className={btnCls}
                            title={
                              u.estado === "desactivado"
                                ? "Reactiva la cuenta antes de restablecer la clave"
                                : undefined
                            }
                          >
                            <KeyRound className="size-3.5" aria-hidden="true" />
                            {u.estado === "pendiente" ? "Nuevo enlace" : "Restablecer clave"}
                          </button>
                          {!self && u.en_linea && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void closeSessions(u)}
                              className={btnCls}
                            >
                              <LogOut className="size-3.5" aria-hidden="true" />
                              Cerrar sesiones
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setOpenAccess((id) => (id === u.id ? null : u.id))}
                            aria-expanded={openAccess === u.id}
                            aria-controls={`accesos-${u.id}`}
                            className={btnCls}
                          >
                            Accesos
                            <ChevronDown
                              className={cn(
                                "size-3.5 transition-transform duration-150",
                                openAccess === u.id && "rotate-180",
                              )}
                              aria-hidden="true"
                            />
                          </button>
                          {!self && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void toggleActive(u)}
                              className={cn(btnCls, u.estado !== "desactivado" && "text-danger")}
                            >
                              {u.estado === "desactivado" ? "Reactivar" : "Desactivar"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {openAccess === u.id && (
                      <tr id={`accesos-${u.id}`} className="border-b border-line bg-surface/60">
                        <td colSpan={5} className="px-5 pt-1 pb-4">
                          <AccessHistory user={u} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
