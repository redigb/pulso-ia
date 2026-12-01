/**
 * Fuente única de navegación de la landing (portada, menú flotante y ejes).
 * Las anclas heredadas (#resumen, #evidencia, #capacidades, #flujo, #metodologia) siguen existiendo en el DOM
 * para no romper enlaces externos, pero ya no se anuncian en la navegación.
 */
export type NavItem = {
  label: string;
  href: string;
  /** Id de la sección (solo anclas internas): lo usa el resaltado de sección activa. */
  section?: "solucion" | "tecnologia" | "impacto";
};

export const NAV_ITEMS: readonly NavItem[] = [
  { label: "Solución", href: "#solucion", section: "solucion" },
  { label: "Tecnología", href: "#tecnologia", section: "tecnologia" },
  { label: "Impacto", href: "#impacto", section: "impacto" },
  { label: "Panel Operativo", href: "/dashboard" },
];

/** Solo las anclas a secciones de la landing (sin el Panel Operativo). */
export const SECTION_ITEMS = NAV_ITEMS.filter(
  (i): i is NavItem & { section: NonNullable<NavItem["section"]> } => i.section !== undefined,
);

export const PANEL_ITEM = NAV_ITEMS.find((i) => i.href === "/dashboard")!;
