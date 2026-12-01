import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";

/**
 * Tipografías de las secciones bajo la portada (PULIDO_SOLUCION_TECNOLOGIA_IMPACTO.md §2).
 * Se exponen como variables y se aplican solo al `<main>` inferior: la portada y /dashboard siguen en Inter.
 */
export const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["500", "700"],
  display: "swap",
});
