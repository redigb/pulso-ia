import { PulseLogo } from "@/components/brand/PulseLogo";
import { ClosingBannerSection } from "@/components/landing/ClosingBannerSection";
import { EvidenceBentoSection } from "@/components/landing/EvidenceBentoSection";
import { FloatingNav } from "@/components/landing/FloatingNav";
import { FlowBentoSection } from "@/components/landing/FlowBentoSection";
import { HeroEditorial } from "@/components/landing/HeroEditorial";
import { TelemetryRibbon } from "@/components/landing/TelemetryRibbon";

export default function Home() {
  return (
    <div id="top" className="flex min-h-screen flex-1 flex-col bg-[#F4F7FB] text-[#101F50]">
      {/* Menú flotante azul con blur (visible cuando scrollY > 85vh) */}
      <FloatingNav />

      {/* Portada Hero 100vh — no modificar */}
      <HeroEditorial />

      {/* Flujo Bento inferior. `resumen` conserva el ancla de la navegación de la portada. */}
      <main
        id="resumen"
        className="flex-1 scroll-mt-28 space-y-8 bg-[#F4F7FB] px-4 py-12 sm:space-y-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20"
      >
        <EvidenceBentoSection />
        <TelemetryRibbon />
        <FlowBentoSection />
        <ClosingBannerSection />
      </main>

      <footer className="border-t border-[#DCE4EF]">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <PulseLogo variant="light" />
          <div className="max-w-[72ch] space-y-1 text-[13px] text-pretty text-ink-muted md:text-right">
            <p>Datos simulados con fines de demostración. Ningún contrato corresponde a una persona real.</p>
            <p>Ninguna acción se ejecuta sin revisión humana. Hack[CIS] UNI 2026.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
