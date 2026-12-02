"use client";

import type { ComponentType, SVGProps } from "react";
import { DropdownMenu } from "radix-ui";
import { BrainCircuit, CalendarCheck, CalendarClock, ChevronsUpDown, FlaskConical, LayoutDashboard, LogOut, Map as MapIcon, Radar, ScanSearch, Settings, Users } from "lucide-react";
import { PulseLogo } from "@/components/brand/PulseLogo";
import { ROL_LABEL, puede, type Permiso, type Rol } from "@/lib/api";
import { cn } from "@/lib/utils";

export type DashboardView = "resumen" | "risk" | "cuotas" | "zones" | "investigator" | "policy" | "model" | "agenda" | "users" | "config";

type NavItem = {
  id: DashboardView;
  label: string;
  /** Texto del menú lateral cuando el título completo no cabe junto al contador. */
  nav?: string;
  short: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  /** Solo se muestra con sesión en vivo y si el rol tiene este permiso. */
  permiso?: Permiso;
};

export const PORTFOLIO_NAV: NavItem[] = [
  { id: "resumen", label: "Resumen", short: "Resumen", icon: LayoutDashboard },
  { id: "risk", label: "Contratos en riesgo", nav: "En riesgo", short: "Contratos", icon: Radar },
  { id: "cuotas", label: "Cuotas por vencer", short: "Cuotas", icon: CalendarClock },
  { id: "zones", label: "Mapa por zonas", short: "Zonas", icon: MapIcon },
  { id: "investigator", label: "Ficha del contrato", short: "Ficha", icon: ScanSearch },
  { id: "policy", label: "Reglas de priorización", short: "Reglas", icon: FlaskConical, permiso: "supervisar" },
  { id: "agenda", label: "Agenda de cobranza", short: "Agenda", icon: CalendarCheck, permiso: "operar" },
];

export const SYSTEM_NAV: NavItem[] = [
  { id: "model", label: "Modelo y entregables", short: "Modelo", icon: BrainCircuit, permiso: "supervisar" },
  { id: "users", label: "Usuarios y roles", short: "Usuarios", icon: Users, permiso: "gestionarUsuarios" },
  { id: "config", label: "Configuración", short: "Ajustes", icon: Settings },
];

/** Vistas visibles para el usuario: las que piden permiso solo aparecen si su rol lo tiene. */
export const visibleNav = (items: NavItem[], user: SidebarUser) =>
  items.filter((n) => !n.permiso || puede(user, n.permiso));

/** ¿El rol puede abrir esta vista? Una vista sin permiso vuelve al resumen. */
export function canSee(view: DashboardView, user: SidebarUser): boolean {
  const item = [...PORTFOLIO_NAV, ...SYSTEM_NAV].find((n) => n.id === view);
  return !item?.permiso || puede(user, item.permiso);
}

/** Vistas visibles para el rol, en el orden del menú (para el recorrido guiado). */
export const visibleViews = (user: SidebarUser): DashboardView[] =>
  [...PORTFOLIO_NAV, ...SYSTEM_NAV].filter((n) => !n.permiso || puede(user, n.permiso)).map((n) => n.id);

export const VIEW_LABEL: Record<DashboardView, string> = Object.fromEntries(
  [...PORTFOLIO_NAV, ...SYSTEM_NAV].map((n) => [n.id, n.label]),
) as Record<DashboardView, string>;

/** Barra inferior del celular: el analista opera (cuotas y agenda); supervisor y admin, además, ajustan reglas. */
const mobileNav = (user: SidebarUser): DashboardView[] =>
  puede(user, "supervisar") ? ["resumen", "risk", "cuotas", "policy"] : ["resumen", "risk", "cuotas", "agenda"];

type Props = {
  view: DashboardView;
  prioritized: number;
  onNavigate: (v: DashboardView) => void;
};

/** Alcance de cada rol en una línea, visible siempre bajo el nombre del usuario. */
const ROL_ALCANCE: Record<Rol, string> = {
  analista: "Opera contratos y su agenda",
  supervisor: "Opera, ajusta reglas y ve al equipo",
  admin: "Todo, más usuarios y roles",
};

/** Usuario de la sesión. */
export type SidebarUser = { nombre: string; rol: string } | null;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

function NavButton({
  item,
  active,
  badge,
  onClick,
}: {
  item: NavItem;
  active: boolean;
  badge?: number;
  onClick: () => void;
}) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      data-tour={`nav-${item.id}`}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-[44px] w-full items-center gap-3 rounded-[8px] border px-3 text-left text-[14px] font-medium transition-colors duration-150 focus-visible:outline-brand-cyan",
        active
          ? "border-white/10 bg-navy-2 text-white"
          : "border-transparent text-navy-ink hover:bg-white/5 hover:text-white",
      )}
    >
      <Icon className={cn("size-[18px] shrink-0", active ? "text-brand-cyan" : "text-navy-ink")} aria-hidden="true" />
      <span className="flex-1 truncate" title={item.nav ? item.label : undefined}>
        {item.nav ?? item.label}
        {item.nav && <span className="sr-only"> ({item.label})</span>}
      </span>
      {badge !== undefined && badge > 0 && (
        <span className="tabular rounded-full bg-brand-yellow px-2 py-0.5 text-[12px] font-bold text-brand-navy">
          {badge}
          <span className="sr-only"> priorizados</span>
        </span>
      )}
    </button>
  );
}

export function SidebarNav({
  view,
  prioritized,
  onNavigate,
  user = null,
  onLogout,
}: Props & { user?: SidebarUser; onLogout?: () => void }) {
  const name = user?.nombre ?? "—";
  const role = user ? (ROL_LABEL[user.rol as Rol] ?? user.rol) : "";
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pt-6 pb-8">
        <button
          type="button"
          onClick={() => onNavigate("resumen")}
          aria-label="Pulso IA, ir al resumen"
          className="inline-flex rounded-[8px] focus-visible:outline-brand-cyan"
        >
          <PulseLogo variant="dark" />
        </button>
      </div>

      <nav aria-label="Panel" className="flex-1 space-y-7 overflow-y-auto px-3">
        <div>
          <p className="px-3 pb-2 text-[11px] font-semibold tracking-wider text-navy-ink/80 uppercase">Cartera</p>
          <ul className="space-y-1">
            {visibleNav(PORTFOLIO_NAV, user).map((item) => (
              <li key={item.id}>
                <NavButton
                  item={item}
                  active={view === item.id}
                  badge={item.id === "risk" ? prioritized : undefined}
                  onClick={() => onNavigate(item.id)}
                />
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="px-3 pb-2 text-[11px] font-semibold tracking-wider text-navy-ink/80 uppercase">Sistema</p>
          <ul className="space-y-1">
            {visibleNav(SYSTEM_NAV, user).map((item) => (
              <li key={item.id}>
                <NavButton item={item} active={view === item.id} onClick={() => onNavigate(item.id)} />
              </li>
            ))}
          </ul>
        </div>
      </nav>

      <div className="mx-3 mt-6 mb-4 border-t border-white/10 pt-3">
        <DropdownMenu.Root>
          <DropdownMenu.Trigger
            disabled={!user}
            aria-label="Menú de la cuenta"
            className="flex w-full items-center gap-3 rounded-[8px] px-2 py-2 text-left transition-colors hover:bg-white/5 focus-visible:outline-brand-cyan data-[state=open]:bg-white/5"
          >
            <span
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#00A8E8] text-[13px] font-bold text-brand-navy"
              aria-hidden="true"
            >
              {initials(name) || "?"}
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[14px] font-semibold text-white">{name}</span>
              <span className="block truncate text-[12px] text-navy-ink first-letter:uppercase">{role}</span>
              {user && ROL_ALCANCE[user.rol as Rol] && (
                <span className="mt-0.5 block text-[11px] leading-snug text-navy-ink/80">{ROL_ALCANCE[user.rol as Rol]}</span>
              )}
            </span>
            {user && <ChevronsUpDown className="size-4 shrink-0 text-navy-ink" aria-hidden="true" />}
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              side="top"
              align="start"
              sideOffset={8}
              className="z-50 min-w-[210px] rounded-[10px] border border-line bg-white p-1 text-[14px] text-ink shadow-lg"
            >
              <DropdownMenu.Label className="px-3 py-2 text-[12px] text-ink-muted">
                {name} · {role}
              </DropdownMenu.Label>
              <DropdownMenu.Separator className="my-1 h-px bg-line" />
              <DropdownMenu.Item
                onSelect={() => onLogout?.()}
                className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[6px] px-3 font-semibold outline-none data-[highlighted]:bg-surface"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Cerrar sesión
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </div>
  );
}

/** Barra inferior fija en móvil: 4 vistas principales. */
export function MobileTabBar({ view, prioritized, onNavigate, user = null }: Props & { user?: SidebarUser }) {
  const ids = mobileNav(user);
  const items = ids.map((id) => PORTFOLIO_NAV.find((n) => n.id === id)!).filter(Boolean);
  return (
    <nav
      aria-label="Panel"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-brand-navy lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <ul className="grid grid-cols-4">
        {items.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onNavigate(item.id)}
                data-tour={`tab-${item.id}`}
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
                className={cn(
                  "relative flex min-h-[56px] w-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors duration-150 focus-visible:-outline-offset-2 focus-visible:outline-brand-cyan",
                  active ? "text-white" : "text-navy-ink",
                )}
              >
                {active && <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-brand-cyan" aria-hidden="true" />}
                <span className="relative">
                  <Icon className={cn("size-5", active && "text-brand-cyan")} aria-hidden="true" />
                  {item.id === "risk" && prioritized > 0 && (
                    <span className="tabular absolute -top-1.5 -right-3 rounded-full bg-brand-yellow px-1 text-[10px] leading-4 font-bold text-brand-navy">
                      {prioritized}
                    </span>
                  )}
                </span>
                {item.short}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
