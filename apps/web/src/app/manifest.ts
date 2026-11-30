import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ResearchSathi",
    short_name: "ResearchSathi",
    description: "Multilingual Academic Research Assistant & LaTeX Synthesis Studio",
    start_url: "/",
    display: "standalone",
    background_color: "#D9C9A5",
    theme_color: "#EEE4D1",
    icons: [
      {
        src: "/icons/favicon-32.png",
        sizes: "32x32",
        type: "image/png",
      },
      {
        src: "/icons/apple-touch-icon-180.png",
        sizes: "180x180",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/favicon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
