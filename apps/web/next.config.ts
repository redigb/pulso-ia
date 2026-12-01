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
      // Proxy de la API: el navegador solo habla con este origen y Next reenvía a la API. Es el
      // mismo esquema del despliegue (apps/backend/README.md → rewrite /api/*): la cookie httpOnly
      // de refresh usa COOKIE_PATH=/api/auth y viaja sola a /api/auth/refresh y /api/auth/logout.
      { source: "/api/:path*", destination: `${API_PROXY_TARGET}/:path*` },
    ];
  },
};

export default nextConfig;
