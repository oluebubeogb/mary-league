import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mary League Girls Association of Nigeria",
    short_name: "Mary League",
    description: "Pray the rosary in English, Igbo, Yoruba and Hausa; news, events and galleries from every parish.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#2F62B0",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "Pray the rosary", url: "/rosary", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] }],
  };
}
