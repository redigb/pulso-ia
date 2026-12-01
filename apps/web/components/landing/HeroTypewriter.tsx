import type { CSSProperties } from "react";

/**
 * Titular de la portada · fase 2: "Actúa con evidencia." se escribe letra por letra con un cursor fino #FFD000.
 * 100 % CSS (`.tw-*` en globals.css): cada letra tiene su `--tw-at` y comparte reloj con la fase 1 (`.he-lead`),
 * así la escritura nunca se desfasa aunque la hidratación llegue tarde. Sin JS, el texto se ve completo.
 * CLS = 0: las letras pendientes solo están `visibility: hidden` (ocupan su sitio) y el cursor es un
 * pseudo-elemento absoluto, fuera del flujo. El lector de pantalla recibe la frase completa.
 */

const LINES = [
  { text: "Actúa con", accent: false },
  { text: "evidencia.", accent: true },
];
const CHARS = LINES.flatMap((l) => Array.from(l.text));
const STARTS = LINES.map((_, i) => LINES.slice(0, i).reduce((n, l) => n + l.text.length, 0));

/** Arranca a los 420 ms, justo cuando "Anticipa el riesgo." termina de asentarse (he-lead, 450 ms). */
const START_MS = 420;
/** Ritmo humano: pausa en el espacio y en el salto de línea, ligera variación entre letras. */
const AT = (() => {
  const at: number[] = [];
  let t = START_MS;
  CHARS.forEach((ch, i) => {
    t += ch === " " ? 120 : i === STARTS[1] ? 160 : 52 + ((i * 37) % 3) * 9;
    at.push(t);
  });
  return at;
})();
/** Tras la última letra el cursor parpadea un rato y se retira. */
const LINGER_MS = 2600;

const charStyle = (g: number) =>
  ({
    "--tw-at": `${AT[g]}ms`,
    "--tw-dur": `${g < CHARS.length - 1 ? AT[g + 1] - AT[g] : LINGER_MS}ms`,
  }) as CSSProperties;

export function HeroTypewriter({ lineClass }: { lineClass: string }) {
  return (
    <>
      <span className="sr-only">Actúa con evidencia.</span>
      {LINES.map((line, li) => (
        <span key={line.text} aria-hidden="true" className="-mb-[0.12em] block pb-[0.12em]">
          <span className={`${lineClass} ${line.accent ? "text-[#00DCEB]" : ""}`}>
            {Array.from(line.text).map((ch, j) => {
              const g = STARTS[li] + j;
              return (
                <span key={g} className={`tw-char ${g === 0 ? "tw-first" : ""}`} style={charStyle(g)}>
                  {ch}
                </span>
              );
            })}
          </span>
        </span>
      ))}
    </>
  );
}
