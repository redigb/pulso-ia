"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, Loader2, LogOut, RefreshCw, XIcon } from "lucide-react";
import { Dialog } from "radix-ui";
import { ROL_LABEL, type Rol, type Usuario } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { DataStatus } from "./useDashboardData";

type BarProps = {
  status: DataStatus;
  user: Usuario | null;
  loading: boolean;
  error: string;
  /** Corte cargado, p. ej. "S48 · 29 Nov 2026". */
  cutLabel?: string;
  onLogout: () => void;
  onRetry: () => void;
};

const STATUS_TEXT: Record<Exclude<DataStatus, "anon">, string> = {
  loading: "Cargando datos del servidor…",
  "no-cut": "Conectado · esperando el primer corte del modelo",
  error: "Conectado · el servidor no respondió",
  ready: "Datos en vivo",
};

/** Franja discreta sobre el contenido: sesión, estado de los datos y salida. */
export function ApiConnectionBar({ status, user, loading, error, cutLabel, onLogout, onRetry }: BarProps) {
  if (status === "anon") return null;
  const ready = status === "ready";
  // Con datos cargados, un fallo posterior (p. ej. al cambiar de corte) se avisa aquí.
  const inlineError = ready && error;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[10px] border px-4 py-2 text-[13px]",
        inlineError || status === "error" ? "border-danger/30 bg-white" : "border-line bg-white",
      )}
    >
      <p className="flex min-w-0 items-center gap-2 text-ink-muted" role="status">
        <span
          className={cn(
            "size-2 shrink-0 rounded-full",
            ready ? "bg-ok" : status === "error" ? "bg-danger" : "bg-brand-cyan motion-safe:animate-pulse",
          )}
          aria-hidden="true"
        />
        <span className="truncate">
          {STATUS_TEXT[status]}
          {ready && cutLabel && <> · corte {cutLabel}</>}
          {user && (
            <>
              {" · "}
              <span className="font-semibold text-ink">{user.nombre}</span>
              {" · "}
              {ROL_LABEL[user.rol as Rol] ?? user.rol}
            </>
          )}
        </span>
        {loading && <Loader2 className="size-3.5 shrink-0 animate-spin text-ink-muted" aria-label="Cargando" />}
      </p>

      <div className="flex items-center gap-2">
        {inlineError && (
          <span className="flex items-center gap-1.5 text-danger">
            <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="max-w-[40ch] truncate" title={error}>
              {error}
            </span>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-[6px] px-2 font-semibold text-ink hover:bg-surface"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Reintentar
            </button>
          </span>
        )}
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[6px] border border-line bg-white px-2.5 font-semibold text-ink hover:bg-surface"
        >
          <LogOut className="size-3.5" aria-hidden="true" />
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}

const inputCls =
  "mt-1.5 min-h-[44px] w-full rounded-[8px] border border-line bg-white px-3 text-[14px] text-ink focus-visible:border-brand-blue aria-[invalid=true]:border-danger";

export function LoginDialog({
  open,
  onOpenChange,
  onLogin,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLogin: (email: string, password: string) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Escribe tu correo y tu contraseña.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onLogin(email.trim(), password);
      setPassword("");
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "No se pudo iniciar sesión.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-brand-navy/40 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-32px)] max-w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-[12px] border border-line bg-white p-6 shadow-lg data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0">
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-[18px] font-semibold text-ink">Iniciar sesión</Dialog.Title>
              <Dialog.Description className="mt-1 text-[13px] text-ink-muted">
                Usa tu cuenta del equipo. Verás las vistas que permite tu rol; si aún no tienes cuenta, pide una invitación al administrador.
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Cerrar"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-[8px] text-ink-muted hover:bg-surface"
            >
              <XIcon className="size-4" aria-hidden="true" />
            </Dialog.Close>
          </div>

          <form onSubmit={submit} noValidate className="mt-5 space-y-4">
            <div>
              <label htmlFor="login-email" className="text-[14px] font-medium text-ink">
                Correo
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={Boolean(error) && !email.trim()}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="login-password" className="text-[14px] font-medium text-ink">
                Contraseña
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(error) && !password}
                className={inputCls}
              />
            </div>
            {error && (
              <p role="alert" className="flex items-start gap-2 text-[13px] text-danger">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[8px] bg-brand-blue px-4 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-blue-hover disabled:opacity-60"
            >
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              Iniciar sesión
            </button>
            <p className="text-[12px] text-ink-muted">
              El token de acceso se guarda solo en esta pestaña y se borra al cerrar sesión.
            </p>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
