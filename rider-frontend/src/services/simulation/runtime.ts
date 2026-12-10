export const LASO_SIMULATION_MODE =
  process.env.EXPO_PUBLIC_LASO_SIMULATION_MODE === "true";

export const LASO_DEMO_AUTH_ENABLED =
  LASO_SIMULATION_MODE && process.env.EXPO_PUBLIC_LASO_DEMO_AUTH === "true";

const AUTH_ENDPOINTS = new Set([
  "consumer/send_otp",
  "consumer/login",
  "auth/otp/send",
  "auth/otp/verify",
  "auth/register",
  "auth/login",
  "auth/password/register",
  "auth/password/login",
]);

export const isAuthenticationEndpoint = (url: string): boolean => {
  const path = url.split("?")[0].replace(/^\/+|\/+$/g, "").toLowerCase();
  return AUTH_ENDPOINTS.has(path);
};
