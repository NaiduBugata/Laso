import type { LanguageCode } from "../localization";

export type RideStatus =
  | "requested"
  | "accepted"
  | "arrived"
  | "in_progress"
  | "payment_pending"
  | "completed"
  | "rejected"
  | "cancelled"
  | "expired"
  | "no_show";

export type RegistrationStatus = "in_progress" | "pending" | "approved" | "rejected";
export type SimulationScenario = "normal" | "no_requests" | "service_error";
export type VehicleCategory = "Bike" | "Auto" | "LaSO Mini" | "LaSO Sedan";
export type DocumentKey =
  | "profilePhoto"
  | "drivingLicence"
  | "aadhaar"
  | "pan"
  | "vehicleRC"
  | "insurance"
  | "vehiclePhotos";

export interface Coordinate {
  latitude: number;
  longitude: number;
}

export interface DriverDocuments {
  profilePhoto: boolean;
  drivingLicence: boolean;
  aadhaar: boolean;
  pan: boolean;
  vehicleRC: boolean;
  insurance: boolean;
  vehiclePhotos: boolean;
}

export interface DriverProfile {
  name: string;
  phoneSuffix: string;
  city: string;
  rating: number;
  completedRides: number;
  acceptanceRate: number;
  cancellationRate: number;
  registrationStatus: RegistrationStatus;
  verificationReason: string | null;
  documents: DriverDocuments;
  vehicleCategory: VehicleCategory;
  vehicleModel: string;
  registrationNumber: string;
  bankAccountLastFour: string;
}

export interface Passenger {
  name: string;
  rating: number;
  maskedPhone: string;
}

export interface DriverRide {
  id: string;
  userCompatibleId: string;
  status: RideStatus;
  userStatusCode: number;
  requestedAt: number;
  expiresAt: number;
  acceptedAt?: number;
  arrivedAt?: number;
  startedAt?: number;
  completedAt?: number;
  durationSeconds: number;
  passenger: Passenger;
  pickup: { address: string; coordinates: Coordinate };
  destination: { address: string; coordinates: Coordinate };
  vehicleCategory: VehicleCategory;
  distanceKm: number;
  etaMinutes: number;
  fare: number;
  commission: number;
  incentive: number;
  driverEarning: number;
  otp: string;
  paymentMethod: "cash" | "online";
  paymentStatus: "pending" | "confirmed";
  passengerRating?: number;
  cancellationReason?: string;
  scheduledLabel?: string;
  demo: true;
}

export interface ScheduledRide {
  id: string;
  label: string;
  pickup: string;
  destination: string;
  vehicleCategory: VehicleCategory;
  estimatedFare: number;
  status: "scheduled" | "dispatched" | "cancelled";
}

export interface DriverTransaction {
  id: string;
  kind: "ride_earning" | "withdrawal" | "incentive";
  title: string;
  amount: number;
  createdAt: number;
  status: "paid" | "processing" | "rejected";
  rideId?: string;
}

export interface DriverNotification {
  id: string;
  title: string;
  message: string;
  createdAt: number;
  read: boolean;
}

export interface SupportTicket {
  id: string;
  category: string;
  message: string;
  createdAt: number;
  status: "received";
  demo: true;
}

export interface DriverSettings {
  darkMode: boolean;
  themePreference: "system" | "light" | "dark";
  language: LanguageCode;
  latencyMs: number;
  scenario: SimulationScenario;
}

export interface DriverState {
  sessionActive: boolean;
  profile: DriverProfile;
  isOnline: boolean;
  currentRide: DriverRide | null;
  rideHistory: DriverRide[];
  scheduledRides: ScheduledRide[];
  walletBalance: number;
  transactions: DriverTransaction[];
  notifications: DriverNotification[];
  supportTickets: SupportTicket[];
  settings: DriverSettings;
  requestSequence: number;
}

export const USER_RIDE_STATUS = {
  requested: 12,
  accepted: 14,
  arrived: 15,
  in_progress: 16,
  completed: 18,
  cancelledByPassenger: 10,
  cancelledByDriver: 11,
  noDriverAvailable: 20,
} as const;

export const DEMO_LOGIN_OTP = "2468";
export const SHARED_RIDE_OTP = "4826";
