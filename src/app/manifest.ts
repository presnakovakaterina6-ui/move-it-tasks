import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MOVE it · задачи",
    short_name: "MOVE it",
    description: "Задачи команды MOVE it",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f2eb",
    theme_color: "#f5f2eb",
    lang: "ru",
    icons: [
      { src: "/icon.svg", type: "image/svg+xml", sizes: "any" },
      { src: "/pwa-icon/192", type: "image/png", sizes: "192x192" },
      { src: "/pwa-icon/512", type: "image/png", sizes: "512x512" },
      { src: "/pwa-icon/maskable-512", type: "image/png", sizes: "512x512", purpose: "maskable" },
    ],
  };
}
