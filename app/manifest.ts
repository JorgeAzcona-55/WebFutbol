import type { MetadataRoute } from "next";

// Lets the phone use the logo when the site is saved on the home screen.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Santo Domingo Juventud",
    short_name: "Juventud",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1e40af",
    icons: [
      { src: "/escudos/logo.png", sizes: "192x192", type: "image/png" },
      { src: "/escudos/logo.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
