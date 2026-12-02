import { useId } from "react";
import { Montserrat } from "next/font/google";
import { cn } from "@/lib/utils";

/**
 * Isologo oficial Pulso IA — "el pulso se vuelve ruta".
 * Cinta azul→cian (lazo + pico) que sigue de largo como carretera bajo el nombre,
 * sol amarillo como alerta anticipada y wordmark en Montserrat ExtraBold (geométrica, como el logo original).
 * Fuente de diseño: lienzo "Pulso IA — Imagotipo refinado", página "Logos finales".
 *
 * Layouts:
 *  - full       escritorio / hero / presentaciones (con descriptor, animable)
 *  - compact    navbar web, tablet, sidebar del dashboard
 *  - mobile     header de app en pantallas < 640px
 *  - stacked    splash, redes, pantallas de acceso
 *  - icon       solo el símbolo (app, avatar). `iconOnly` es un alias.
 *  - responsive (por defecto) mobile < 640px, compact desde 640px
 *
 * No estirar, rotar ni recolorear el símbolo. Sin fondo: el contenedor pone el fondo.
 */

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["600", "800"],
  display: "swap",
});

type Layout = "full" | "compact" | "mobile" | "stacked" | "icon" | "responsive";

type PulseLogoProps = {
  /** "light": para fondos claros (texto navy). "dark": para fondos oscuros (texto blanco). */
  variant?: "light" | "dark";
  layout?: Layout;
  /** Alias de layout="icon". */
  iconOnly?: boolean;
  /** Solo en layout="full": dibuja la ruta, aparece el nombre y el sol late. */
  animated?: boolean;
  className?: string;
};

const SUN = "#FFC800";
const ROUTE_LONG = "M46 54H30L16 82H42L60 18L76 82H418";
const ROUTE_SHORT = "M46 54H30L16 82H42L60 18L76 82H100";
const INNER_PULSE = "M40 54H30L16 82H42L60 18L76 82H100";
const INNER_LANE = "M110 82H410";
const DESCRIPTOR = "Inteligencia Financiera Adaptativa";

function palette(dark: boolean) {
  return {
    ink: dark ? "#FFFFFF" : "#101F50",
    ia: dark ? "#00DCEB" : "#0069D9",
    desc: dark ? "#B8C7E0" : "#101F50",
  };
}

function RouteGradient({ id, wide }: { id: string; wide: boolean }) {
  return wide ? (
    <linearGradient id={id} x1="12" y1="80" x2="420" y2="80" gradientUnits="userSpaceOnUse">
      <stop offset="0" stopColor="#1D4BFF" />
      <stop offset="0.2" stopColor="#0A8BF0" />
      <stop offset="0.5" stopColor="#00C2EE" />
      <stop offset="1" stopColor="#00DCEB" />
    </linearGradient>
  ) : (
    <linearGradient id={id} x1="10" y1="80" x2="104" y2="30" gradientUnits="userSpaceOnUse">
      <stop offset="0" stopColor="#1D4BFF" />
      <stop offset="0.5" stopColor="#0A8BF0" />
      <stop offset="1" stopColor="#00DCEB" />
    </linearGradient>
  );
}

function Wordmark({
  dark,
  x,
  y,
  size,
  length,
  tracking,
  anchor,
}: {
  dark: boolean;
  x: number;
  y: number;
  size: number;
  length?: number;
  tracking?: number;
  anchor?: "middle";
}) {
  const c = palette(dark);
  return (
    <text
      x={x}
      y={y}
      textLength={length}
      lengthAdjust={length ? "spacing" : undefined}
      textAnchor={anchor}
      fontSize={size}
      fontWeight={800}
      letterSpacing={tracking}
      fill={c.ink}
      style={{ fontFamily: montserrat.style.fontFamily }}
    >
      PULSO
      <tspan fill={c.ia} dx={size * 0.22}>
        IA
      </tspan>
    </text>
  );
}

function Descriptor({ dark, x, y, size, length, anchor }: { dark: boolean; x: number; y: number; size: number; length?: number; anchor?: "middle" }) {
  return (
    <text
      x={x}
      y={y}
      textLength={length}
      lengthAdjust={length ? "spacing" : undefined}
      textAnchor={anchor}
      fontSize={size}
      fontWeight={600}
      fill={palette(dark).desc}
      style={{ fontFamily: montserrat.style.fontFamily }}
    >
      {DESCRIPTOR}
    </text>
  );
}

function svgProps(viewBox: string, decorative: boolean, label: string, className: string) {
  return {
    viewBox,
    className,
    role: decorative ? undefined : ("img" as const),
    "aria-label": decorative ? undefined : label,
    "aria-hidden": decorative ? true : undefined,
    focusable: "false" as const,
  };
}

/** Escritorio: ruta larga + nombre + descriptor. 432×124. */
function FullLogo({ dark, animated, uid, className }: { dark: boolean; animated: boolean; uid: string; className: string }) {
  return (
    <svg {...svgProps("0 0 432 124", false, `Pulso IA, ${DESCRIPTOR}`, cn(animated && "pulso-anim", className))}>
      <defs>
        <RouteGradient id={`g-${uid}`} wide />
        <mask id={`m-${uid}`} maskUnits="userSpaceOnUse" x="-10" y="-10" width="460" height="150">
          <rect x="-10" y="-10" width="460" height="150" fill="#fff" />
          <path d={INNER_PULSE} fill="none" stroke="#000" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d={INNER_LANE} fill="none" stroke="#000" strokeWidth="3.4" strokeDasharray="9 7" strokeLinecap="round" />
        </mask>
      </defs>
      <path
        className="pulso-ruta"
        d={ROUTE_LONG}
        fill="none"
        stroke={`url(#g-${uid})`}
        strokeWidth="16"
        strokeLinecap="round"
        strokeLinejoin="round"
        mask={`url(#m-${uid})`}
      />
      <circle className="pulso-sol" cx="92" cy="22" r="11" fill={SUN} />
      <g className="pulso-nombre">
        <Wordmark dark={dark} x={118} y={66} size={60} length={300} tracking={-0.5} />
        <rect x="118" y="105" width="16" height="4.5" rx="2.25" fill={SUN} />
        <Descriptor dark={dark} x={142} y={112} size={12} length={252} />
        <rect x="402" y="105" width="16" height="4.5" rx="2.25" fill={SUN} />
      </g>
    </svg>
  );
}

/** Web / tablet / sidebar: ruta larga + nombre, sin descriptor. 432×96. */
function CompactLogo({ dark, uid, className }: { dark: boolean; uid: string; className: string }) {
  return (
    <svg {...svgProps("0 0 432 96", false, "Pulso IA", className)}>
      <defs>
        <RouteGradient id={`g-${uid}`} wide />
        <mask id={`m-${uid}`} maskUnits="userSpaceOnUse" x="-10" y="-10" width="460" height="130">
          <rect x="-10" y="-10" width="460" height="130" fill="#fff" />
          <path d={INNER_PULSE} fill="none" stroke="#000" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d={INNER_LANE} fill="none" stroke="#000" strokeWidth="3.6" strokeDasharray="10 8" strokeLinecap="round" />
        </mask>
      </defs>
      <path d={ROUTE_LONG} fill="none" stroke={`url(#g-${uid})`} strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" mask={`url(#m-${uid})`} />
      <circle cx="92" cy="22" r="11" fill={SUN} />
      <Wordmark dark={dark} x={118} y={66} size={60} length={300} tracking={-0.5} />
    </svg>
  );
}

/** Móvil: símbolo corto y grueso + nombre al lado, sin carril. 412×100. */
function MobileLogo({ dark, uid, className }: { dark: boolean; uid: string; className: string }) {
  return (
    <svg {...svgProps("0 0 412 100", false, "Pulso IA", className)}>
      <defs>
        <RouteGradient id={`g-${uid}`} wide={false} />
      </defs>
      <path d={ROUTE_SHORT} fill="none" stroke={`url(#g-${uid})`} strokeWidth="18" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="92" cy="22" r="12" fill={SUN} />
      <Wordmark dark={dark} x={122} y={72} size={56} length={284} tracking={-0.5} />
    </svg>
  );
}

/** Vertical: símbolo arriba, nombre y descriptor centrados. 320×230. */
function StackedLogo({ dark, uid, className }: { dark: boolean; uid: string; className: string }) {
  return (
    <svg {...svgProps("0 0 320 230", false, `Pulso IA, ${DESCRIPTOR}`, className)}>
      <defs>
        <RouteGradient id={`g-${uid}`} wide={false} />
        <mask id={`m-${uid}`} maskUnits="userSpaceOnUse" x="-10" y="-10" width="140" height="120">
          <rect x="-10" y="-10" width="140" height="120" fill="#fff" />
          <path d="M40 54H30L16 82H42L60 18L76 82H96" fill="none" stroke="#000" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        </mask>
      </defs>
      <g transform="translate(94 6) scale(1.2)">
        <path d={ROUTE_SHORT} fill="none" stroke={`url(#g-${uid})`} strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" mask={`url(#m-${uid})`} />
        <circle cx="92" cy="22" r="11" fill={SUN} />
      </g>
      <Wordmark dark={dark} x={160} y={176} size={50} anchor="middle" />
      <rect x="6" y="203" width="16" height="4.5" rx="2.25" fill={SUN} />
      <Descriptor dark={dark} x={160} y={210} size={12.5} anchor="middle" />
      <rect x="298" y="203" width="16" height="4.5" rx="2.25" fill={SUN} />
    </svg>
  );
}

/** Solo símbolo. 104×100. */
function IconLogo({ uid, className, decorative }: { uid: string; className: string; decorative: boolean }) {
  return (
    <svg {...svgProps("4 2 104 100", decorative, "Pulso IA", className)}>
      <defs>
        <RouteGradient id={`g-${uid}`} wide={false} />
        <mask id={`m-${uid}`} maskUnits="userSpaceOnUse" x="-10" y="-10" width="140" height="130">
          <rect x="-10" y="-10" width="140" height="130" fill="#fff" />
          <path d="M40 54H30L16 82H42L60 18L76 82H96" fill="none" stroke="#000" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        </mask>
      </defs>
      <path d={ROUTE_SHORT} fill="none" stroke={`url(#g-${uid})`} strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" mask={`url(#m-${uid})`} />
      <circle cx="92" cy="22" r="11" fill={SUN} />
    </svg>
  );
}

export function PulseLogo({ variant = "light", layout = "responsive", iconOnly = false, animated = false, className }: PulseLogoProps) {
  const uid = useId().replace(/:/g, "");
  const dark = variant === "dark";
  const mode: Layout = iconOnly ? "icon" : layout;

  switch (mode) {
    case "full":
      return (
        <span className={cn("flex w-full max-w-[560px]", className)}>
          <FullLogo dark={dark} animated={animated} uid={uid} className="h-auto w-full" />
        </span>
      );
    case "compact":
      return (
        <span className={cn("inline-flex", className)}>
          <CompactLogo dark={dark} uid={uid} className="h-9 w-auto" />
        </span>
      );
    case "mobile":
      return (
        <span className={cn("inline-flex", className)}>
          <MobileLogo dark={dark} uid={uid} className="h-8 w-auto" />
        </span>
      );
    case "stacked":
      return (
        <span className={cn("flex w-full max-w-[280px]", className)}>
          <StackedLogo dark={dark} uid={uid} className="h-auto w-full" />
        </span>
      );
    case "icon":
      return (
        <span className={cn("inline-flex", className)}>
          <IconLogo uid={uid} className="size-8 min-h-6 min-w-6" decorative={false} />
        </span>
      );
    default:
      return (
        <span className={cn("inline-flex items-center", className)}>
          <MobileLogo dark={dark} uid={`${uid}m`} className="h-8 w-auto sm:hidden" />
          <CompactLogo dark={dark} uid={`${uid}c`} className="hidden h-9 w-auto sm:block" />
        </span>
      );
  }
}
