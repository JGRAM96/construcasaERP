import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./demo-data/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        "tuvia-primary": "#1E3A8A",
        "tuvia-secondary": "#10B981",
        "tuvia-dark": "#1F2937",
        "tuvia-light": "#F3F4F6",
      },
      animation: {
        "fade-up": "fadeUp 0.6s ease-out forwards",
        "fade-in": "fadeIn 0.5s ease-out forwards",
        /** Demo / transiciones ligeras (<400ms). */
        "fade-in-soft": "fadeIn 0.32s ease-out forwards",
        "bar-rise": "barRise 0.8s ease-out forwards",
        "pulse-soft": "pulseSoft 3s ease-in-out infinite",
        shimmer: "shimmer 3.5s ease-in-out infinite",
        float: "float 6s ease-in-out infinite",
      },
      keyframes: {
        fadeUp: {
          "0%": { opacity: "0", transform: "translateY(16px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-6px)" },
        },
        barRise: {
          "0%": { opacity: "0", transform: "scaleY(0.2)" },
          "100%": { opacity: "1", transform: "scaleY(1)" },
        },
        pulseSoft: {
          "0%, 100%": { opacity: "0.72", transform: "scale(1)" },
          "50%": { opacity: "1", transform: "scale(1.03)" },
        },
        shimmer: {
          "0%": { transform: "translateX(-35%)", opacity: "0" },
          "45%, 55%": { opacity: "0.45" },
          "100%": { transform: "translateX(135%)", opacity: "0" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
