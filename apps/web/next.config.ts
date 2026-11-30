import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Permite abrir el servidor de desarrollo desde la red local (p. ej. un móvil en la misma Wi-Fi).
  // Sin esto, Next bloquea los recursos /_next pedidos desde otra IP y la página no hidrata.
  allowedDevOrigins: ["192.168.1.*", "localhost", "*.trycloudflare.com"],  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
