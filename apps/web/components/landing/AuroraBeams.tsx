/**
 * Haces de luz sedosos sobre Midnight Navy (#101F50).
 * Cintas en degradado Signal Blue (#0069D9) → Cyan Telemetry (#00DCEB), desenfocadas y en deriva lenta.
 * 100 % CSS (`.aurora*` en globals.css): solo se anima `transform`, así que corre en el compositor a 60 FPS
 * sin JS ni re-pintado. Con `prefers-reduced-motion` los haces quedan quietos.
 *
 * Debe vivir dentro de un contenedor `relative overflow-hidden`; no captura eventos ni lo lee el lector de pantalla.
 */
export function AuroraBeams({ variant }: { variant: "hero" | "banner" }) {
  return (
    <div aria-hidden="true" className={`aurora aurora--${variant}`}>
      <span className="aurora__beam aurora__beam--a" />
      <span className="aurora__beam aurora__beam--b" />
      <span className="aurora__beam aurora__beam--c" />
    </div>
  );
}
