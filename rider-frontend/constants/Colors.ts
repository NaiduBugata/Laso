type SemanticTokens = {
  brand: {
    navy: string;
  };
  action: {
    primary: string;
    hover: string;
    pressed: string;
    onPrimary: string;
  };
  background: {
    canvas: string;
    surface: string;
    subtle: string;
  };
  text: {
    primary: string;
    secondary: string;
  };
  border: {
    subtle: string;
    control: string;
  };
  selection: {
    background: string;
    foreground: string;
  };
  focus: {
    ring: string;
  };
  disabled: {
    background: string;
    foreground: string;
  };
  semantic: {
    success: { foreground: string; background: string };
    warning: { foreground: string; background: string };
    error: { foreground: string; background: string };
    information: { foreground: string; background: string };
  };
  map: {
    route: string;
    pickup: string;
    destination: string;
    surface: string;
    text: string;
  };
  navigation: {
    active: string;
    inactive: string;
    background: string;
    border: string;
  };
  typography: {
    size: {
      heading: number;
      section: number;
      emphasis: number;
      body: number;
      button: number;
      supporting: number;
      caption: number;
    };
    lineHeight: {
      heading: number;
      section: number;
      emphasis: number;
      body: number;
      button: number;
      supporting: number;
      caption: number;
    };
    weight: {
      regular: "400";
      medium: "500";
      semibold: "600";
      bold: "700";
    };
  };
  spacing: {
    unit: number;
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
  };
  radius: {
    control: number;
    card: number;
    sheet: number;
  };
};

type ThemeTokens = {
  tokens: SemanticTokens;
  primary: string;
  secondary: string;
  tertiary: string;
  lightBlack: string;
  gray: string;
  textColor: string;
  secondary_gray: string;
  liteGray: string;
  border: string;
  divider: string;
  surfaceSecondary: string;
  textPrimary: string;
  textSecondary: string;
  iconPrimary: string;
  iconSecondary: string;
  primaryLight: string;
  primaryDark: string;
  white: string;
  backgroundColor: string;
  background: string;
  tint: string;
  icon: string;
  tabIconDefault: string;
  tabIconSelected: string;
  success: string;
  error: string;
  warning: string;
  lightBlue: string;
  googleGreen: string;
  googleRed: string;
  googleYellow: string;
  text: string;
};

const makeTheme = (mode: "light" | "dark"): ThemeTokens => {
  const isDark = mode === "dark";
  const brandNavy = "#0B2B57";
  const actionPrimary = isDark ? "#4ADE80" : "#087A3E";
  const canvas = isDark ? "#0B1420" : "#F5F8FA";
  const surface = isDark ? "#132235" : "#FFFFFF";
  const subtle = isDark ? "#1B2E44" : "#EDF2F6";
  const primaryText = isDark ? "#F4F7FB" : brandNavy;
  const secondaryText = isDark ? "#B4C1D2" : "#526174";
  const borderSubtle = isDark ? "#2A4058" : "#D8E1E8";
  const selectionBackground = isDark ? "#103523" : "#E9F7EF";
  const focusRing = isDark ? "#93C5FD" : "#175CD3";
  const disabledBackground = isDark ? "#233247" : "#E5EAF0";
  const disabledForeground = isDark ? "#7D8FA6" : "#667588";
  const successBackground = selectionBackground;
  const successForeground = actionPrimary;
  const warningForeground = isDark ? "#FACC15" : "#8A5200";
  const warningBackground = isDark ? "#352B12" : "#FFF4D6";
  const errorForeground = isDark ? "#FDA29B" : "#B42318";
  const errorBackground = isDark ? "#3B2026" : "#FFF0EE";
  const informationForeground = focusRing;
  const informationBackground = isDark ? "#172E4D" : "#EAF2FF";
  const navigationActive = isDark ? actionPrimary : brandNavy;

  return {
    tokens: {
      brand: { navy: brandNavy },
      action: {
        primary: actionPrimary,
        hover: isDark ? "#6EE79B" : "#066532",
        pressed: isDark ? "#22C55E" : "#055329",
        onPrimary: isDark ? "#052E16" : "#FFFFFF",
      },
      background: { canvas, surface, subtle },
      text: { primary: primaryText, secondary: secondaryText },
      border: {
        subtle: borderSubtle,
        control: isDark ? "#71839A" : "#7C8B9D",
      },
      selection: {
        background: selectionBackground,
        foreground: actionPrimary,
      },
      focus: { ring: focusRing },
      disabled: {
        background: disabledBackground,
        foreground: disabledForeground,
      },
      semantic: {
        success: { foreground: successForeground, background: successBackground },
        warning: { foreground: warningForeground, background: warningBackground },
        error: { foreground: errorForeground, background: errorBackground },
        information: {
          foreground: informationForeground,
          background: informationBackground,
        },
      },
      map: {
        route: isDark ? "#93C5FD" : brandNavy,
        pickup: actionPrimary,
        destination: isDark ? "#F4F7FB" : brandNavy,
        surface,
        text: primaryText,
      },
      navigation: {
        active: navigationActive,
        inactive: secondaryText,
        background: surface,
        border: borderSubtle,
      },
      typography: {
        size: {
          heading: 28,
          section: 22,
          emphasis: 24,
          body: 16,
          button: 16,
          supporting: 14,
          caption: 12,
        },
        lineHeight: {
          heading: 34,
          section: 28,
          emphasis: 30,
          body: 24,
          button: 20,
          supporting: 20,
          caption: 16,
        },
        weight: { regular: "400", medium: "500", semibold: "600", bold: "700" },
      },
      spacing: { unit: 4, xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
      radius: { control: 12, card: 16, sheet: 24 },
    },
    primary: actionPrimary,
    secondary: brandNavy,
    tertiary: secondaryText,
    lightBlack: primaryText,
    gray: surface,
    textColor: primaryText,
    secondary_gray: secondaryText,
    liteGray: borderSubtle,
    border: borderSubtle,
    divider: borderSubtle,
    surfaceSecondary: subtle,
    textPrimary: primaryText,
    textSecondary: secondaryText,
    iconPrimary: actionPrimary,
    iconSecondary: secondaryText,
    primaryLight: selectionBackground,
    primaryDark: isDark ? "#22C55E" : "#055329",
    white: "#FFFFFF",
    backgroundColor: canvas,
    background: canvas,
    tint: navigationActive,
    icon: primaryText,
    tabIconDefault: secondaryText,
    tabIconSelected: navigationActive,
    success: successForeground,
    error: errorForeground,
    warning: warningForeground,
    lightBlue: selectionBackground,
    googleGreen: "#0F9D58",
    googleRed: "#DB4437",
    googleYellow: "#F1D302",
    text: primaryText,
  };
};

export const Colors = {
  light: makeTheme("light"),
  dark: makeTheme("dark"),
} satisfies Record<"light" | "dark", ThemeTokens>;

export type AppTheme = (typeof Colors)["light"];
