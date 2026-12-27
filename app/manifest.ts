import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SOYO × Yume · Home Media & Reader",
    short_name: "SOYO",
    description:
      "Stream your local media library & private Yume archive on any device.",
    start_url: "/",
    display: "standalone",
    background_color: "#f2ebdc",
    theme_color: "#23201c",
    icons: [
      { src: "/icon-192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icon-512",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
    shortcuts: [
      {
        name: "Local Library",
        short_name: "Library",
        url: "/browse",
        icons: [{ src: "/icon-192", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Yume Archive",
        short_name: "Yume",
        url: "/yume",
        icons: [{ src: "/icon-192", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
