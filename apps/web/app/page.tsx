import { FloatingNav } from "@/components/landing/FloatingNav";
import { FooterSection } from "@/components/landing/FooterSection";
import { HeroEditorial } from "@/components/landing/HeroEditorial";
import { ImpactSection } from "@/components/landing/ImpactSection";
import { ScrollReveal } from "@/components/landing/ScrollReveal";
import { jakarta, jetbrains } from "@/components/landing/sectionFonts";
import { SolutionSection } from "@/components/landing/SolutionSection";
import { TechnologySection } from "@/components/landing/TechnologySection";
import { TelemetryRibbon } from "@/components/landing/TelemetryRibbon";
import { getPublicStats } from "@/lib/publicStats";

export default async function Home() {
  // Cifras agregadas del último corte (GET /publico/resumen, cacheado); null → textos fijos.
  const stats = await getPublicStats();
  return (
    <div id="top" className="flex min-h-screen flex-1 flex-col bg-[#F4F7FB] text-[#101F50]">
      {/* Portada Hero 100vh — no modificar */}
      <HeroEditorial />

      {/* Menú azul anclado bajo la portada: en el flujo normal y sticky top-4 al hacer scroll.
          Es hijo directo del contenedor raíz, así acompaña todo el recorrido hasta el footer. */}
      <FloatingNav />

      {/* Solución · Tecnología · Impacto. `resumen` conserva el ancla de la navegación de la portada.
          Un solo ritmo vertical (space-y) entre bloques claros; la cinta cierra el lienzo claro y
          el Impacto abre el tramo navy que continúa sin costura en el Footer. */}
      <ScrollReveal
        as="main"
        id="resumen"
        className={`${jakarta.variable} ${jetbrains.variable} font-display flex flex-1 scroll-mt-36 flex-col overflow-x-clip md:scroll-mt-28`}
      >
        {/* La Solución arranca directo bajo el menú (pt-14): sin tarjetas de ejes que repitan el navbar. */}
        <div className="px-canvas space-y-20 px-4 pt-14 pb-16 sm:px-6 sm:pb-20 lg:space-y-28 lg:px-8 lg:pb-24">
          <SolutionSection />
          <TechnologySection />
        </div>

        {/* Separador técnico justo antes de 03 · El Impacto */}
        <TelemetryRibbon stats={stats} />

        <div className="bg-[#F4F7FB] pt-16 sm:pt-20 lg:pt-24">
          <ImpactSection stats={stats} />
        </div>
      </ScrollReveal>

      <FooterSection />
    </div>
  );
}
