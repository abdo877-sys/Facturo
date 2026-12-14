/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Bleu Facturo : actions principales et couleur par défaut des factures.
        brand: {
          50: "#eef4ff", 100: "#d9e6ff", 200: "#bcd3ff", 300: "#8eb6ff", 400: "#598dff",
          500: "#3366ff", 600: "#1c47f5", 700: "#1535e1", 800: "#182eb6", 900: "#1a2d8f", 950: "#141d57",
        },
        // Bleu nuit du port : barre latérale et textes forts.
        port: { 950: "#0a1b2b", 900: "#0f2a3f", 800: "#173a55", 700: "#24506f", 600: "#3a6788" },
        // Turquoise du golfe de Tadjourah : encaissements, succès.
        lagoon: { 50: "#e8f8f6", 100: "#c8efea", 500: "#14a394", 600: "#0f8a7d", 700: "#0c6f65" },
        // Sel du lac Assal : fonds de page.
        salt: { 50: "#f7f8fa", 100: "#eef1f5", 200: "#e2e7ee", 300: "#cdd5df" },
        coral: { 50: "#fff1f0", 100: "#ffdcd8", 500: "#e5484d", 600: "#cd2b31", 700: "#a71e24" },
        amber: { 50: "#fff8e6", 100: "#ffefc2", 500: "#e8a317", 600: "#c4850a", 700: "#9a6604" },
      },
      fontFamily: {
        sans: ["var(--font-manrope)", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
      boxShadow: {
        paper: "0 1px 0 rgba(15,42,63,.04), 0 12px 32px -12px rgba(15,42,63,.18)",
        panel: "0 1px 2px rgba(15,42,63,.06)",
      },
    },
  },
  plugins: [],
};
