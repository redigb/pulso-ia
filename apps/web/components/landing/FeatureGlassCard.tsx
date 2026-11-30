import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Props = {
  as?: "article" | "li" | "div";
  className?: string;
  children: ReactNode;
};

/**
 * Tarjeta de vidrio adaptativa: su superficie, borde y tinta salen de las variables
 * que la página interpola con el scroll, así pasa de vidrio nocturno a vidrio claro sin saltos.
 */
export function FeatureGlassCard({ as: Tag = "article", className, children }: Props) {
  return (
    <Tag
      className={cn(
        "glass-card group relative rounded-2xl p-6 sm:p-7",
        "backdrop-blur-xl backdrop-saturate-150",
        "bg-(--card-glass-bg) text-(--fg-primary)",
        "border border-(--glass-border)",
        "shadow-[0_16px_40px_-14px_var(--card-shadow),inset_0_1px_0_0_var(--glass-specular)]",
        className,
      )}
    >
      {children}
    </Tag>
  );
}
