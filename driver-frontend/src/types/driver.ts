import { LanguageCode } from "../localization";

export type KycStatus =
  | "not_submitted"
  | "pending"
  | "in_review"
  | "under_review"
  | "approved"
  | "rejected"
  | "suspended"
  | "expired";

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface DriverVehicleItem {
  id: string;
  categorySlug: string;
  countryCode: string;
  plateNumber: string;
  makeModel: string;
  color: string;
  year?: number;
  passengerCapacity?: number;
  cargoWeightKg?: number;
  cargoVolumeLiters?: number;
  inspectionStatus: "pending" | "approved" | "rejected" | string;
  rejectionReason?: string;
  eligibleRegionSlugs: string[];
  active?: boolean;
}

export interface DriverDocumentItem {
  id: string;
  docType: string;
  documentNumber?: string;
  fileKey: string;
  viewUrl?: string;
  status: "pending" | "approved" | "rejected" | "expired" | string;
  expiryDate?: string;
  rejectionReason?: string;
}

export interface KycRequirementItem {
  docType: string;
  label: string;
  required: boolean;
  requiresExpiry?: boolean;
  scope?: string;
  description?: string;
}

export interface DriverProfileData {
  id: string;
  fullName: string;
  phone: string;
  phoneSuffix: string;
  countryCode: "BT" | "IN" | string;
  email?: string;
  avatarUrl?: string;
  city: string;
  serviceRegionSlug: string;
  kycStatus: KycStatus;
  outstationKycStatus: KycStatus;
  kycRejectionReason?: string;
  rating: number;
  completedRides: number;
  acceptanceRate: number;
  cancellationRate: number;
  onlineStatus: "online" | "offline" | "reserved" | "on_trip" | string;
  available: boolean;
  activeVehicleId?: string;
  activeVehicleCategorySlug?: string;
  bankAccountLast4?: string;
  currencyCode: string;
}

export interface ChatMessageItem {
  id: string;
  senderType: "rider" | "driver" | "system" | string;
  body: string;
  createdAt: number;
}

export interface LiveRideData {
  rideId: string;
  publicId: string;
  status:
    | "SEARCHING"
    | "DRIVER_ASSIGNED"
    | "DRIVER_ARRIVED"
    | "STARTED"
    | "COMPLETED"
    | "CANCELLED"
    | string;
  statusCode?: number;
  passengerName: string;
  passengerRating: number;
  pickupAddress: string;
  pickupCoords: GeoPoint | null;
  destinationAddress: string;
  destinationCoords: GeoPoint | null;
  encodedPolyline?: string | null;
  vehicleCategory: string;
  distanceKm: number;
  durationMinutes: number;
  estimatedFareMajor: number;
  finalFareMajor: number;
  currencyCode: string;
  paymentMethod: string;
  passengerRated?: number;
  createdAt: number;
  completedAt?: number;
  messages: ChatMessageItem[];
}

export interface LiveParcelData {
  id: string;
  publicId: string;
  status:
    | "CREATED"
    | "SEARCHING"
    | "MATCHED"
    | "PICKED_UP"
    | "IN_TRANSIT"
    | "DELIVERED"
    | "FAILED"
    | "CANCELLED"
    | string;
  senderName: string;
  receiverName: string;
  pickupAddress: string;
  dropoffAddress: string;
  pickupCoords: GeoPoint | null;
  dropoffCoords: GeoPoint | null;
  parcelCount: number;
  totalWeightKg: number;
  category: string;
  fareMajor: number;
  currencyCode: string;
  paymentMethod: string;
  podPhotoKeys: string[];
  createdAt: number;
}

export interface DriverNotificationItem {
  id: string;
  title: string;
  message: string;
  createdAt: number;
  read: boolean;
  type?: string;
}

export interface SupportTicketItem {
  id: string;
  subject: string;
  category: string;
  description: string;
  status: string;
  createdAt: number;
}

export interface DriverTransactionItem {
  id: string;
  kind: "ride_earning" | "parcel_earning" | "withdrawal" | "commission" | "incentive" | string;
  title: string;
  amountMajor: number;
  currencyCode: string;
  createdAt: number;
  status: string;
}

export interface EarningsPeriodData {
  period: "daily" | "weekly" | "monthly" | "all";
  tripCount: number;
  grossMajor: number;
  commissionMajor: number;
  incentivesMajor: number;
  netMajor: number;
  currencyCode: string;
}

export interface WalletData {
  balanceMajor: number;
  currencyCode: string;
  commissionOwedMajor: number;
  totalEarnedMajor: number;
  totalWithdrawnMajor: number;
}

export interface AppPreferences {
  themePreference: "system" | "light" | "dark";
  language: LanguageCode;
}

export const ALL_VEHICLE_CATEGORIES = [
  { slug: "laso-bike", label: "Bike", scope: "Urban 2-wheeler / Small parcel" },
  { slug: "laso-auto", label: "Auto", scope: "City 3-wheeler" },
  { slug: "laso-mini", label: "Mini", scope: "Compact hatchback" },
  { slug: "laso-sedan", label: "Sedan", scope: "Standard sedan" },
  { slug: "laso-prime-sedan", label: "Prime Sedan", scope: "Executive sedan" },
  { slug: "laso-suv", label: "SUV", scope: "6-seater family SUV" },
  { slug: "laso-prime-suv", label: "Prime SUV", scope: "Premium 6-7 seater SUV" },
  { slug: "laso-tempo", label: "Tempo Traveller", scope: "Group passenger van" },
  { slug: "cargo_van", label: "Cargo Van", scope: "Covered logistics van" },
  { slug: "mini_truck", label: "Mini Truck", scope: "Medium freight transport" },
  { slug: "truck", label: "Truck", scope: "Heavy commercial cargo" },
] as const;

export function formatMoney(amountMajor: number, currencyCode = "BTN"): string {
  const safe = Number.isFinite(amountMajor) ? amountMajor : 0;
  const code = String(currencyCode || "BTN").toUpperCase();
  const formatted = safe.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (code === "INR") return `₹${formatted}`;
  if (code === "BTN") return `Nu. ${formatted}`;
  return `${code} ${formatted}`;
}

export function extractGeoPoint(value: any): GeoPoint | null {
  if (!value) return null;
  if (typeof value.latitude === "number" && typeof value.longitude === "number") {
    return { latitude: value.latitude, longitude: value.longitude };
  }
  if (typeof value.lat === "number" && typeof value.lng === "number") {
    return { latitude: value.lat, longitude: value.lng };
  }
  if (Array.isArray(value.coordinates) && value.coordinates.length >= 2) {
    return { latitude: Number(value.coordinates[1]), longitude: Number(value.coordinates[0]) };
  }
  if (value.location) return extractGeoPoint(value.location);
  return null;
}
