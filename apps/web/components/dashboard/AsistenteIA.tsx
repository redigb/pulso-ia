"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, Loader2, Send, ShieldCheck, Sparkles } from "lucide-react";
import { getEstadoAsistente, preguntarAsistente, type RespuestaAsistente, type TurnoAsistente } from "@/lib/api";
import { cn } from "@/lib/utils";

const MAX_PREGUNTAS = 6;
const SUGERENCIAS = ["¿Qué pesa más en su riesgo?", "¿El GPS cambia algo aquí?", "¿Cómo abordo la llamada preventiva?"];

/**
 * Aportes del modelo en log-odds ("(+2.09)") → palabras que un gestor entiende. El servidor ya le pide
 * a Gemini que no los muestre; esto cubre respuestas anteriores o un modelo que no obedezca.
 */
function pesoLegible(texto: string): string {
  // "(+2.09)", "(−0.21)", "(peso: 2.093)", "(aporte 0.71)". No toca "(98.5%)" ni "(puesto 1 de 492)".
  const patron =
    /\(\s*(?:(?:peso|aporte|contribuci[oó]n|valor|log-odds)\s*:?\s*([+\-−]?\s?\d+(?:[.,]\d+)?)|([+\-−]\s?\d+(?:[.,]\d+)?))\s*\)/gi;
  return texto.replace(patron, (_, conEtiqueta: string | undefined, conSigno: string | undefined) => {
    const num = conEtiqueta ?? conSigno ?? "";
    const v = Number(num.replace(/[\s−]/g, (c) => (c === "−" ? "-" : "")).replace(",", "."));
    if (!Number.isFinite(v)) return "";
    const fuerza = Math.abs(v) >= 1.5 ? "mucho" : Math.abs(v) >= 0.5 ? "bastante" : "poco";
    return v >= 0 ? `(sube ${fuerza})` : `(baja ${fuerza})`;
  });
}

/** **negrita** → <strong>; el resto, texto plano (nunca HTML del LLM). */
function Texto({ texto }: { texto: string }) {
  return (
    <div className="space-y-1 text-[14px] leading-[1.55] text-ink">
      {pesoLegible(texto).split("\n").filter((l) => l.trim()).map((linea, i) => (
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
    <section aria-labelledby="asistente-title" className="rounded-[12px] border border-line bg-white p-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="asistente-title" className="flex items-center gap-2 text-[17px] font-semibold text-ink">
          <Sparkles className="size-[18px] text-brand-blue" aria-hidden="true" />
          Pregúntale al asistente
        </h3>
        {iaExterna !== null && (
          <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[12px] font-semibold text-ink-muted">
            {iaExterna ? "IA: Gemini" : "Explicación local (sin IA externa)"}
          </span>
        )}
      </header>
      <p className="mt-2 flex items-start gap-2 text-[13px] leading-[1.5] text-ink-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden="true" />
        Solo se envían las cifras del modelo. Nunca el código del cliente, la placa, la zona ni tus notas, y los
        identificadores que escribas se tachan antes de salir. La decisión es tuya.
      </p>

      {turnos.length === 0 ? (
        <button
          type="button"
          onClick={() => preguntar(null)}
          disabled={busy}
          aria-busy={busy || undefined}
          className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-brand-blue px-4 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-blue-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Sparkles className="size-4" aria-hidden="true" />}
          Explicar este riesgo
        </button>
      ) : (
        <ol className="mt-4 max-h-[420px] space-y-3 overflow-y-auto pr-1" aria-live="polite" aria-label="Conversación">
          {turnos.map((t, i) => (
            <li
              key={i}
              className={cn(
                "rounded-[10px] p-3",
                t.rol === "analista" ? "ml-8 bg-blue-soft text-[14px] text-ink" : "mr-8 border border-line bg-surface",
              )}
            >
              <p className="mb-1 text-[11px] font-semibold tracking-wide text-ink-muted uppercase">
                {t.rol === "analista" ? "Tú" : "Asistente"}
              </p>
              {t.rol === "analista" ? <p>{t.texto}</p> : <Texto texto={t.texto} />}
            </li>
          ))}
          <li ref={finRef} aria-hidden="true" />
        </ol>
      )}

      {error && (
        <p role="alert" className="mt-3 flex items-start gap-2 text-[13px] text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      {turnos.length > 0 && !agotado && (
        <>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {SUGERENCIAS.map((s) => (
              <button
                key={s}
                type="button"
                disabled={busy}
                onClick={() => preguntar(s)}
                className="rounded-full border border-line bg-white px-3 py-1 text-[12px] font-medium text-ink hover:bg-surface disabled:opacity-50"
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
              placeholder="Pregunta sobre este riesgo…"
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

      {ultima && (
        <details className="mt-4 rounded-[8px] border border-line bg-surface p-3 text-[13px]">
          <summary className="cursor-pointer font-semibold text-ink">Ver exactamente qué datos se enviaron</summary>
          <pre className="mt-2 max-h-[260px] overflow-auto text-[12px] leading-[1.45] whitespace-pre-wrap text-ink">
            {JSON.stringify(ultima.datos_enviados, null, 2)}
          </pre>
        </details>
      )}
    </section>
  );
}
