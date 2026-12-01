"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";
import { PulseLogo } from "@/components/brand/PulseLogo";
import { MIN_PASSWORD, activateAccount, getInvitation, type InvitacionInfo } from "@/lib/api";

const inputCls =
  "mt-1.5 min-h-[44px] w-full rounded-[8px] border border-line bg-white px-3 text-[14px] text-ink focus-visible:border-brand-blue aria-[invalid=true]:border-danger";

const describe = (e: unknown) => (e instanceof Error && e.message ? e.message : "Error inesperado de la API.");

type State =
  | { step: "checking" }
  | { step: "invalid"; message: string }
  | { step: "form"; token: string; info: InvitacionInfo };

/**
 * /activar#<token>: el admin comparte este enlace al crear la cuenta o restablecer la clave.
 * El token viaja en el fragmento (#), que el navegador no envía a ningún servidor; lo leemos y lo
 * borramos de la barra de direcciones para que no quede en el historial.
 */
export function ActivateAccount() {
  const router = useRouter();
  const [state, setState] = useState<State>({ step: "checking" });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const token = window.location.hash.slice(1).trim();
    if (token) window.history.replaceState(null, "", window.location.pathname);
    const check =
      token.length < 20
        ? Promise.reject(new Error("El enlace está incompleto. Pide a tu administrador uno nuevo."))
        : getInvitation(token);
    check
      .then((info) => setState({ step: "form", token, info }))
      .catch((e) => setState({ step: "invalid", message: describe(e) }));
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (state.step !== "form") return;
    if (password.length < MIN_PASSWORD) return setError(`La contraseña necesita al menos ${MIN_PASSWORD} caracteres.`);
    if (password !== confirm) return setError("Las contraseñas no coinciden.");
    setBusy(true);
    setError("");
    try {
      await activateAccount(state.token, password);
      router.replace("/dashboard");
    } catch (err) {
      setError(describe(err));
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-svh items-center justify-center bg-surface px-4 py-10">
      <div className="w-full max-w-[420px] rounded-[12px] border border-line bg-white p-6 shadow-sm">
        <PulseLogo variant="light" />

        {state.step === "checking" && (
          <p role="status" className="mt-8 flex items-center gap-2 text-[14px] text-ink-muted">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Validando tu enlace…
          </p>
        )}

        {state.step === "invalid" && (
          <div className="mt-8">
            <h1 className="text-[20px] font-semibold text-ink">No pudimos usar este enlace</h1>
            <p role="alert" className="mt-2 flex items-start gap-2 text-[14px] text-danger">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {state.message}
            </p>
            <p className="mt-3 text-[13px] text-ink-muted">
              Los enlaces sirven una sola vez y vencen. Pide uno nuevo a quien administra el panel.
            </p>
          </div>
        )}

        {state.step === "form" && (
          <form onSubmit={submit} noValidate className="mt-8 space-y-4">
            <div>
              <h1 className="text-[20px] font-semibold text-ink">
                {state.info.tipo === "activacion" ? "Activa tu cuenta" : "Elige una nueva contraseña"}
              </h1>
              <p className="mt-1 text-[14px] text-ink-muted">
                Hola, {state.info.nombre}. Entrarás como <span className="font-medium text-ink">{state.info.email}</span>.
              </p>
            </div>
            {/* Campo de usuario oculto para que el gestor de contraseñas asocie la clave al correo. */}
            <input type="email" autoComplete="username" value={state.info.email} readOnly hidden />
            <div>
              <label htmlFor="act-pass" className="text-[14px] font-medium text-ink">
                Contraseña
              </label>
              <input
                id="act-pass"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby="act-pass-hint"
                className={inputCls}
              />
              <p id="act-pass-hint" className="mt-1 text-[12px] text-ink-muted">
                Al menos {MIN_PASSWORD} caracteres y que no contenga tu correo.
              </p>
            </div>
            <div>
              <label htmlFor="act-confirm" className="text-[14px] font-medium text-ink">
                Repite la contraseña
              </label>
              <input
                id="act-confirm"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                aria-invalid={Boolean(confirm) && confirm !== password}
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
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[8px] bg-brand-blue px-4 text-[14px] font-semibold text-white hover:bg-blue-hover disabled:opacity-60"
            >
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              Guardar y entrar
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
