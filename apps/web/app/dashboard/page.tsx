import type { Metadata } from "next";
import { OperationsDashboard } from "@/components/dashboard/OperationsDashboard";

export const metadata: Metadata = {
  title: "Panel operativo",
  description: "Cola semanal de cobranza preventiva con Reglas Lego en vivo y Agente explicador.",
};

export default function DashboardPage() {
  return <OperationsDashboard />;
}
