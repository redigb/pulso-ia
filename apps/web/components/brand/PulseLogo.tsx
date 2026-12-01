import { useId } from "react";
import { cn } from "@/lib/utils";

type PulseLogoProps = {
  variant?: "light" | "dark";
  /** Solo el isotipo (mínimo 24px). */
  iconOnly?: boolean;
  className?: string;
};

/**
 * Firma oficial PULSE AI: isotipo de pulso/ruta + wordmark + subtítulo.
 * Claro: trazo #0069D9 → #00DCEB. Oscuro (sobre #101F50): blanco → cyan.
 * El punto superior siempre en #FFD000. No estirar, rotar ni recolorear.
 */
export function PulseLogo({ variant = "light", iconOnly = false, className }: PulseLogoProps) {
  const gid = useId().replace(/:/g, "");
  const dark = variant === "dark";

  const mark = (
    <svg
      viewBox="0 0 32 32"
      width={iconOnly ? 28 : 30}
      height={iconOnly ? 28 : 30}
      className="size-[30px] min-h-6 min-w-6 shrink-0"
      aria-hidden={iconOnly ? undefined : true}
      role={iconOnly ? "img" : undefined}
      aria-label={iconOnly ? "PULSE AI" : undefined}
    >
      <defs>
        <linearGradient id={`pulse-${gid}`} x1="2" y1="24" x2="30" y2="8" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={dark ? "#FFFFFF" : "#0069D9"} />
          <stop offset="1" stopColor="#00DCEB" />
        </linearGradient>
      </defs>
      <path
        d="M2.5 21.5h6.2l3.1-8.3 4.7 13.3 3.6-9.6h3.4c1.9 0 3.3-1.2 4-3"
        fill="none"
        stroke={`url(#pulse-${gid})`}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="27.6" cy="6.6" r="2.9" fill="#FFD000" />
    </svg>
  );

  if (iconOnly) return <span className={cn("inline-flex", className)}>{mark}</span>;

  return (
    <span className={cn("inline-flex min-w-[144px] items-center gap-2", className)}>
      {mark}
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "text-[17px] font-bold tracking-[-0.01em] whitespace-nowrap",
            dark ? "text-white" : "text-brand-navy",
          )}
        >
          PULSE AI
        </span>
        <span
          className={cn(
            "mt-1 text-[8.5px] font-medium tracking-[0.01em] whitespace-nowrap",
            dark ? "text-navy-ink" : "text-ink-muted",
          )}
        >
          — Adaptive Financial Intelligence —
        </span>
      </span>
    </span>
  );
}
