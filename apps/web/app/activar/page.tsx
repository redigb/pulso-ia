import type { Metadata } from "next";
import { ActivateAccount } from "@/components/auth/ActivateAccount";

export const metadata: Metadata = {
  title: "Activar cuenta",
  description: "Elige tu contraseña para entrar al panel de cobranza preventiva.",
  robots: { index: false, follow: false },
};

export default function ActivarPage() {
  return <ActivateAccount />;
}
