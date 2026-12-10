export interface ThemeTokens {
  brand: { navy: string };
  action: { primary: string; hover: string; pressed: string; onPrimary: string };
  backgroundPalette: { canvas: string; surface: string; subtle: string };
  textPalette: { primary: string; secondary: string };
  borderPalette: { subtle: string; control: string };
  selection: { background: string; foreground: string };
  focus: { ring: string };
  disabled: { background: string; foreground: string };
  semantic: {
    success: { foreground: string; background: string };
    warning: { foreground: string; background: string };
    error: { foreground: string; background: string };
    information: { foreground: string; background: string };
  };
  mapBase: string;
  mapStreet: string;

  // Compatibility aliases used by existing screen components.
  primary: string;
  navy: string;
  canvas: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  success: string;
  error: string;
  warning: string;
  information: string;
  onPrimary: string;
}

const withAliases = (theme: Omit<ThemeTokens, "primary" | "navy" | "canvas" | "background" | "surface" | "text" | "muted" | "border" | "success" | "error" | "warning" | "information" | "onPrimary">): ThemeTokens => ({
  ...theme,
  primary: theme.action.primary,
  navy: theme.brand.navy,
  canvas: theme.backgroundPalette.canvas,
  background: theme.backgroundPalette.canvas,
  surface: theme.backgroundPalette.surface,
  text: theme.textPalette.primary,
  muted: theme.textPalette.secondary,
  border: theme.borderPalette.subtle,
  success: theme.semantic.success.foreground,
  error: theme.semantic.error.foreground,
  warning: theme.semantic.warning.foreground,
  information: theme.semantic.information.foreground,
  onPrimary: theme.action.onPrimary,
});

export const lightTheme: ThemeTokens = withAliases({
  brand: { navy: "#0B2B57" },
  action: { primary: "#087A3E", hover: "#066532", pressed: "#055329", onPrimary: "#FFFFFF" },
  backgroundPalette: { canvas: "#F5F8FA", surface: "#FFFFFF", subtle: "#EDF2F6" },
  textPalette: { primary: "#0B2B57", secondary: "#526174" },
  borderPalette: { subtle: "#D8E1E8", control: "#7C8B9D" },
  selection: { background: "#E9F7EF", foreground: "#087A3E" },
  focus: { ring: "#175CD3" },
  disabled: { background: "#E5EAF0", foreground: "#667588" },
  semantic: {
    success: { foreground: "#087A3E", background: "#E9F7EF" },
    warning: { foreground: "#8A5200", background: "#FFF4D6" },
    error: { foreground: "#B42318", background: "#FFF0EE" },
    information: { foreground: "#175CD3", background: "#EAF2FF" },
  },
  mapBase: "#EDF3F7",
  mapStreet: "#FFFFFF",
});

export const darkTheme: ThemeTokens = withAliases({
  brand: { navy: "#0B2B57" },
  action: { primary: "#4ADE80", hover: "#6EE79B", pressed: "#22C55E", onPrimary: "#052E16" },
  backgroundPalette: { canvas: "#0B1420", surface: "#132235", subtle: "#1B2E44" },
  textPalette: { primary: "#F4F7FB", secondary: "#B4C1D2" },
  borderPalette: { subtle: "#2A4058", control: "#71839A" },
  selection: { background: "#103523", foreground: "#4ADE80" },
  focus: { ring: "#93C5FD" },
  disabled: { background: "#233247", foreground: "#7D8FA6" },
  semantic: {
    success: { foreground: "#4ADE80", background: "#103523" },
    warning: { foreground: "#FACC15", background: "#352B12" },
    error: { foreground: "#FDA29B", background: "#3B2026" },
    information: { foreground: "#93C5FD", background: "#172E4D" },
  },
  mapBase: "#0B1420",
  mapStreet: "#1B2E44",
});

export type ThemePreference = "system" | "light" | "dark";

export const fontFamily = {
  regular: "LassoRoboto",
  medium: "LassoRobotoMedium",
  bold: "LassoRobotoBold",
} as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const radius = { sm: 12, md: 16, lg: 24, pill: 999 } as const;
