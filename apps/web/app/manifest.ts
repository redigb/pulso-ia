import type { MetadataRoute } from "next";

/** Manifest para "Agregar a pantalla de inicio" en móvil: nombre corto, colores de marca e ícono Pulso IA. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pulso IA · Cobranza preventiva con IA",
    short_name: "Pulso IA",
    description: "Inteligencia financiera adaptativa: prioriza la cartera antes del atraso.",
    start_url: "/",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#101F50",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
