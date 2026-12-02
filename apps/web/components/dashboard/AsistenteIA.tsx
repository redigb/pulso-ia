"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, Loader2, Send, ShieldCheck, Sparkles } from "lucide-react";
import { getEstadoAsistente, preguntarAsistente, type RespuestaAsistente, type TurnoAsistente } from "@/lib/api";
import { cn } from "@/lib/utils";

const MAX_PREGUNTAS = 6;
const SUGERENCIAS = ["¿Qué pesa más en su riesgo?", "¿El GPS cambia algo aquí?", "¿Cómo abordo la llamada preventiva?"];

/** **negrita** → <strong>; el resto, texto plano (nunca HTML del LLM). */
function Texto({ texto }: { texto: string }) {
  return (
    <div className="space-y-1 text-[14px] leading-[1.55] text-ink">
      {texto.split("\n").filter((l) => l.trim()).map((linea, i) => (
        <p key={i}>
          {linea.split(/(\*\*[^*]+\*\*)/g).map((parte, j) =>
            parte.startsWith("**") && parte.endsWith("**") ? <strong key={j}>{parte.slice(2, -2)}</strong> : parte.replace(/^\s*[*-]\s+/, "• "),
          )}
        </p>
      ))}
    </div>
  );
}

/** Chat por contrato: explica la predicción con la evidencia del modelo, sin datos que identifiquen. */
export function AsistenteIA({ clientCode }: { clientCode: string }) {
  const [iaExterna, setIaExterna] = useState<boolean | null>(null);
  const [turnos, setTurnos] = useState<TurnoAsistente[]>([]);
  const [ultima, setUltima] = useState<RespuestaAsistente | null>(null);
  const [pregunta, setPregunta] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const finRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    getEstadoAsistente().then((e) => setIaExterna(e.ia_externa)).catch(() => setIaExterna(false));
  }, []);

  useEffect(() => {
    finRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [turnos.length]);

  const hechas = turnos.filter((t) => t.rol === "analista").length;
  const agotado = hechas >= MAX_PREGUNTAS;

  const preguntar = async (texto: string | null) => {
    if (busy || agotado) return;
    setBusy(true);
    setError("");
    try {
      const r = await preguntarAsistente(clientCode, texto, turnos);
      setUltima(r);
      setTurnos((t) => [...t, { rol: "analista", texto: r.pregunta_enviada }, { rol: "asistente", texto: r.respuesta }]);
      setPregunta("");
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "El asistente no respondió. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const q = pregunta.trim();
    if (q) void preguntar(q);
  };

  return (
    <section
      aria-labelledby="asistente-title"
      className="rounded-[12px] border-2 border-brand-blue/30 bg-linear-to-b from-blue-soft to-white p-5 shadow-sm"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="asistente-title" className="flex items-center gap-2 text-[17px] font-semibold text-ink">
          <span className="flex size-8 items-center justify-center rounded-[8px] bg-brand-blue text-white">
            <Sparkles className="size-[18px]" aria-hidden="true" />
          </span>
          Asistente IA
        </h3>
        {iaExterna !== null && (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold",
              iaExterna ? "bg-brand-blue text-white" : "border border-line bg-surface text-ink-muted",
            )}
          >
            {iaExterna && <span className="size-1.5 animate-pulse rounded-full bg-brand-yellow" aria-hidden="true" />}
            {iaExterna ? "Gemini en vivo" : "Explicación local"}
          </span>
        )}
      </header>
      <p className="mt-2 text-[14px] leading-[1.5] text-ink">
        Pregúntale por qué este contrato tiene este riesgo y cómo abordarlo.
      </p>

      {turnos.length > 0 && (
        <ol className="mt-4 max-h-[440px] space-y-3 overflow-y-auto pr-1" aria-live="polite" aria-label="Conversación">
          {turnos.map((t, i) => (
            <li
              key={i}
              className={cn(
                "rounded-[10px] p-3",
                t.rol === "analista" ? "ml-8 bg-brand-blue text-[14px] text-white" : "mr-4 border border-line bg-white",
              )}
            >
              <p className={cn("mb-1 text-[11px] font-semibold tracking-wide uppercase", t.rol === "analista" ? "text-white/80" : "text-brand-blue")}>
                {t.rol === "analista" ? "Tú" : "Asistente"}
              </p>
              {t.rol === "analista" ? <p>{t.texto}</p> : <Texto texto={t.texto} />}
            </li>
          ))}
          {busy && (
            <li className="mr-4 flex items-center gap-2 rounded-[10px] border border-line bg-white p-3 text-[13px] text-ink-muted">
              <Loader2 className="size-4 animate-spin text-brand-blue" aria-hidden="true" />
              Analizando la evidencia del modelo…
            </li>
          )}
          <li ref={finRef} aria-hidden="true" />
        </ol>
      )}

      {error && (
        <p role="alert" className="mt-3 flex items-start gap-2 text-[13px] text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      {!agotado && (
        <>
          {turnos.length === 0 && (
            <button
              type="button"
              onClick={() => preguntar(null)}
              disabled={busy}
              aria-busy={busy || undefined}
              className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-brand-blue px-4 text-[15px] font-semibold text-white shadow-sm transition-colors duration-150 hover:bg-blue-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Sparkles className="size-4" aria-hidden="true" />}
              {busy ? "Analizando la evidencia…" : "Explicar este riesgo con IA"}
            </button>
          )}
          <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Preguntas sugeridas">
            {SUGERENCIAS.map((s) => (
              <button
                key={s}
                type="button"
                disabled={busy}
                onClick={() => preguntar(s)}
                className="rounded-full border border-brand-blue/30 bg-white px-3 py-1 text-[12px] font-medium text-brand-blue hover:bg-blue-soft disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
          <form onSubmit={enviar} className="mt-3 flex gap-2">
            <label htmlFor="asistente-pregunta" className="sr-only">
              Tu pregunta sobre este contrato
            </label>
            <input
              id="asistente-pregunta"
              value={pregunta}
              onChange={(e) => setPregunta(e.target.value)}
              maxLength={400}
              disabled={busy}
              placeholder="Escribe tu pregunta sobre este riesgo…"
              className="min-h-[44px] flex-1 rounded-[8px] border border-line bg-white px-3 text-[14px] text-ink focus-visible:border-brand-blue"
            />
            <button
              type="submit"
              disabled={busy || !pregunta.trim()}
              aria-label="Enviar pregunta"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-brand-blue px-4 text-[14px] font-semibold text-white hover:bg-blue-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}
            </button>
          </form>
        </>
      )}
      {agotado && (
        <p className="mt-3 text-[13px] text-ink-muted">Llegaste a {MAX_PREGUNTAS} preguntas para este contrato.</p>
      )}

      <p className="mt-4 flex items-start gap-2 border-t border-line pt-3 text-[12px] leading-[1.5] text-ink-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden="true" />
        Solo viajan cifras del modelo: nunca el código del cliente, la placa, la zona ni tus notas. Lo que parezca un
        identificador se tacha antes de salir. La decisión es tuya.
      </p>

      {ultima && (
        <details className="mt-3 rounded-[8px] border border-line bg-white p-3 text-[13px]">
          <summary className="cursor-pointer font-semibold text-ink">Ver exactamente qué datos se enviaron</summary>
          <pre className="mt-2 max-h-[260px] overflow-auto text-[12px] leading-[1.45] whitespace-pre-wrap text-ink">
            {JSON.stringify(ultima.datos_enviados, null, 2)}
          </pre>
        </details>
      )}
    </section>
  );
}
