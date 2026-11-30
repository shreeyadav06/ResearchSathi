import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ResearchSathi",
    short_name: "ResearchSathi",
    description: "Multilingual Academic Research Assistant & LaTeX Synthesis Studio",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0b0b0c",
    icons: [
      {
        src: "/mascot-panda.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
