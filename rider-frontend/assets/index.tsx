const FONTS = {
    ROBOTO_REGULAR: "Roboto-Regular", // This matches the loaded font family name
    ROBOTO_MEDIUM: "Roboto-Medium", // This matches the loaded font family name
    ROBOTO_BOLD: "Roboto-Bold", // This matches the loaded font family name
    ROBOTO_LIGHT: "Roboto-Light", // This matches the loaded font family name
    ROBOTO_THIN: "Roboto-Thin", // This matches the loaded font family name
    // Add other fonts as needed
  };

// Font weight mapping for consistent Roboto usage
const ROBOTO_FONTS = {
  regular: {
    fontFamily: "Roboto-Regular",
    fontWeight: "400" as const,
  },
  medium: {
    fontFamily: "Roboto-Medium", 
    fontWeight: "500" as const,
  },
  semibold: {
    fontFamily: "Roboto-Medium", // Use Medium for semibold weight
    fontWeight: "600" as const,
  },
  bold: {
    fontFamily: "Roboto-Medium", // Use exact same font that works for semibold
    fontWeight: "700" as const,
  },
};
  
export { FONTS, ROBOTO_FONTS };
