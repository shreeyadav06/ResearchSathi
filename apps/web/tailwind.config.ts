import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: "#000000",
        secondary: "#333333",
        tertiary: "#777777",
        turq: {
          DEFAULT: "#61dce2",
          50: "#b0edf0",
          25: "#d7f6f8",
        },
        green: {
          DEFAULT: "#8add8a",
          50: "#c4eec4",
          25: "#e2f6e2",
        },
        lavender: {
          DEFAULT: "#a49edb",
          50: "#d1ceed",
          25: "#e8e7f6",
        },
        peach: {
          DEFAULT: "#f2af97",
          50: "#f8d7cb",
          25: "#fcebe5",
        },
        grey: {
          primary: "#201d1d",
          secondary: "#686d79",
          tertiary: "#8a92a1",
          bg1: "#f9fafa",
          bg0: "#ffffff",
        },
        ui: {
          bg: "#f2f2f2",
          hover: "#e8e8e8",
          nested: "#e6e6e6",
        },
      },
      fontFamily: {
        sans: ["'Plus Jakarta Sans'", "system-ui", "-apple-system", "sans-serif"],
      },
      boxShadow: {
        "rr-s": "0px 2px 3px rgba(169, 179, 198, 0.3), 0px 1px 3px rgba(169, 179, 198, 0.5)",
        "rr-m": "0px 1px 6px rgba(169, 179, 198, 0.3), 0px 6px 10px rgba(169, 179, 198, 0.5)",
        "rr-l": "0px 3px 12px rgba(169, 179, 198, 0.3), 0px 12px 18px rgba(169, 179, 198, 0.5)",
      },
      height: {
        header: "46px",
      },
      spacing: {
        header: "46px",
      },
      borderRadius: {
        pill: "48px",
      },
    },
  },
  plugins: [],
};

export default config;

