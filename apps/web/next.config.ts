import type { NextConfig } from "next";

/**
 * Destino del proxy de la API. En local el navegador habla con el propio Next (mismo origen) y
 * Next reenvía al servidor: así no hace falta que la API tenga localhost en CORS_ORIGINS.
 * API_PROXY_TARGET permite apuntar el proxy a otra API sin tocar la URL pública.
 */
const API_PROXY_TARGET = (
  process.env.API_PROXY_TARGET ||
  process.env.NEXT_PUBLIC_API_URL ||
  "https://api.147-224-236-134.sslip.io"
).replace(/\/+$/, "");

const nextConfig: NextConfig = {
  // Permite abrir el servidor de desarrollo desde la red local (p. ej. un móvil en la misma Wi-Fi).
  // Sin esto, Next bloquea los recursos /_next pedidos desde otra IP y la página no hidrata.
  allowedDevOrigins: ["192.168.1.*", "localhost", "*.trycloudflare.com"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [
      // Proxy general de la API (lib/api.ts lo usa en desarrollo y en localhost).
      { source: "/api/pulso/:path*", destination: `${API_PROXY_TARGET}/:path*` },
      // /auth/* va sin prefijo: la cookie httpOnly de refresh usa Path=/auth y el navegador
      // solo la envía a rutas bajo /auth (refresh y logout). La app no tiene páginas en /auth.
      { source: "/auth/:path*", destination: `${API_PROXY_TARGET}/auth/:path*` },
    ];
  },
};

export default nextConfig;
