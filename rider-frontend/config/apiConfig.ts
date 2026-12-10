export const BASE_API_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ||
  "http://10.0.2.2:3000/api/v1";

export const ENDPOINTS = {
  // Ride & Dispatch
  UPDATE_DRIVER_STATUS: "driver/me/status",
  RIDE_OTP_VERIFY: "driver/ride-otp-verify",
  GET_NEARBY_DRIVERS: "ride/getnearbydrivers",
  ESTIMATE_DESTINATION_CHANGE: "ride/estimateDestinationChange",
  REQUEST_RIDE_API: "ride/requestRide",
  RIDE_STATUS_API: "ride",
  CANCEL_RIDE: "ride/cancelRide",
  DESTINATION_CHANGE: "ride/destinationChange",
  CHECK_COUPON_STATUS: "ride/checkCouponStatus",

  // Auth, User, Catalog & Support
  SEND_OTP: "auth/otp/send",
  LOGIN: "auth/login",
  PASSWORD_LOGIN: "auth/password/login",
  PASSWORD_REGISTER: "auth/password/register",
  PASSWORD_ENROLL: "auth/password/enroll",
  REGISTER: "auth/register",
  TOKEN_REFRESH: "auth/token/refresh",
  LOGOUT: "auth/logout",
  STORAGE_UPLOAD: "storage/upload",
  GET_PROFILE: "consumer/profile",
  GET_USER_RIDE_HISTORY: "consumer/history",
  GET_SUPPORT_REASONS: "consumer/get-support-reasons",
  GET_VEHICLE_SEGMENTS: "consumer/get-vehicle-segment",
  ACTIVE_REGIONS: "consumer/active-region",
  SUBMIT_REVIEW: "consumer/review-ride",
  CREATE_SUPPORT_REQUEST: "consumer/create-support-request",
  GET_PROMOCODE: "consumer/get-promocode",
  UPDATE_PROFILE: "consumer/profile",
  GET_ADDRESS_SUGGESTIONS: "consumer/get-geocode",
  GEOCODE: "consumer/get-geocode",
  GET_REQUEST_TYPE: "provider/vehicles/get-request-type",
  CONFIG_BOOTSTRAP: "config/bootstrap",
};
