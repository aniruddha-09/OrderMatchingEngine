import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["IBM Plex Sans", "ui-sans-serif", "system-ui"],
        mono: ["IBM Plex Mono", "ui-monospace", "SFMono-Regular"],
      },
      colors: {
        bid: "#0ecb81",
        ask: "#f6465d",
        ink: {
          950: "#07090d",
          900: "#0c1017",
          800: "#121821",
          700: "#1a2230",
          600: "#243044",
        },
      },
    },
  },
  plugins: [],
};

export default config;
