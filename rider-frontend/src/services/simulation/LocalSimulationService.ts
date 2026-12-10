import { storage } from "@/config/storage/mmkvStorage";
import {
  COUNTRY_PHONE_OPTIONS,
  DEFAULT_COUNTRY_ISO2,
  splitPhoneNumberForInput,
  validateMobileNumber,
} from "@/src/services/phone/countryPhoneService";
import {
  PARCEL_DISTANCE_THRESHOLDS_KM,
  PARCEL_SIZE_DIMENSIONS_CM,
  PARCEL_SIZE_RANK,
  PARCEL_VEHICLE_CAPACITIES,
  PARCEL_VEHICLE_ORDER,
  type ParcelSize,
  type ParcelVehicleType,
} from "@/src/services/simulation/parcelVehicleConfig";

type HttpMethod = "GET" | "POST";
type SimulationScenario = "normal" | "no-drivers" | "network-error";

interface SimulationRide {
  _id: string;
  userId: string;
  driver_info: Record<string, any>;
  source: Record<string, any>;
  destination: Record<string, any>;
  cabType: string;
  status: number;
  startedAt?: number;
  assignedAt?: number;
  completedAt?: number;
  driverAssignmentDeadlineAt: number;
  vehicleSegmentId: string;
  request_type?: number;
  payment_type: string;
  fareEstimate: Record<string, any>;
  otp: string;
  poolGroup: null;
  headerInfo: string;
  createdAt: number;
  review?: Record<string, any>;
  cancellationReason?: string;
}

interface SimulationState {
  profile: Record<string, any>;
  rides: SimulationRide[];
  parcels: LocalParcelDelivery[];
  profileData: LocalProfileData;
  notifications: Array<Record<string, any>>;
  supportRequests: Array<Record<string, any>>;
  savedPlaces: Array<Record<string, any>>;
  walletBalance: number;
  transactions: Array<Record<string, any>>;
}

export type ParcelWorkflowStatus =
  | "searching"
  | "driver_assigned"
  | "picked_up"
  | "in_transit"
  | "delivered"
  | "cancelled";

export type ParcelDeliveryScope =
  | "local"
  | "intercity"
  | "long_distance_domestic"
  | "international";

export type { ParcelVehicleType } from "@/src/services/simulation/parcelVehicleConfig";
export { PARCEL_VEHICLE_CAPACITIES } from "@/src/services/simulation/parcelVehicleConfig";

export interface ParcelDimensionsCm {
  length: number;
  width: number;
  height: number;
}

export interface ParcelShipmentEntry {
  id: string;
  category: string;
  description: string;
  quantity: number;
  weightPerParcelKg: number;
  size: ParcelSize;
  dimensionsCm: ParcelDimensionsCm;
  specialHandlingInstructions: string;
}

export interface ParcelShipmentTotals {
  quantity: number;
  totalWeightKg: number;
  totalVolumeCm3: number;
}

export interface ParcelFareBreakdown {
  distanceKm: number;
  baseCharge: number;
  vehicleCharge: number;
  distanceCharge: number;
  weightCharge: number;
  additionalItemCharge: number;
  volumeCharge: number;
  distanceScopeSurcharge: number;
  internationalSurcharge: number;
  total: number;
}

const normalizeCountryName = (value: string) =>
  value.toLowerCase().replace(/[^a-z]/g, "");
const parcelCountryAliases: Record<string, string> = {
  usa: "US",
  unitedstatesofamerica: "US",
  uk: "GB",
  greatbritain: "GB",
  russia: "RU",
  southkorea: "KR",
  northkorea: "KP",
  ivorycoast: "CI",
  cotedivoire: "CI",
  easttimor: "TL",
  macau: "MO",
  palestine: "PS",
};
const parcelCountryNames = COUNTRY_PHONE_OPTIONS.map((option) => ({
  iso2: option.isoAlpha2,
  normalizedName: normalizeCountryName(option.name.replace(" (obsolete)", "")),
}));

export const calculateParcelShipmentTotals = (
  entries: ParcelShipmentEntry[],
): ParcelShipmentTotals =>
  entries.reduce(
    (totals, entry) => ({
      quantity: totals.quantity + entry.quantity,
      totalWeightKg:
        totals.totalWeightKg + entry.quantity * entry.weightPerParcelKg,
      totalVolumeCm3:
        totals.totalVolumeCm3 +
        entry.quantity *
          entry.dimensionsCm.length *
          entry.dimensionsCm.width *
          entry.dimensionsCm.height,
    }),
    { quantity: 0, totalWeightKg: 0, totalVolumeCm3: 0 },
  );

export const assessParcelVehicleCapacity = (
  vehicleType: ParcelVehicleType,
  entries: ParcelShipmentEntry[],
  deliveryScope: ParcelDeliveryScope,
): { eligible: boolean; messages: string[]; totals: ParcelShipmentTotals } => {
  const capacity = PARCEL_VEHICLE_CAPACITIES[vehicleType];
  const totals = calculateParcelShipmentTotals(entries);
  const messages: string[] = [];
  if (totals.quantity > capacity.maxQuantity) {
    messages.push(`${capacity.name} capacity is up to ${capacity.maxQuantity} items.`);
  }
  if (totals.totalWeightKg > capacity.maxWeightKg) {
    messages.push(`${capacity.name} capacity is up to ${capacity.maxWeightKg} kg.`);
  }
  if (totals.totalVolumeCm3 > capacity.maxCargoVolumeCm3) {
    messages.push(
      `${capacity.name} cargo volume is limited to ${Math.round(capacity.maxCargoVolumeCm3 / 1000)} litres.`,
    );
  }
  if (deliveryScope === "international" && !capacity.internationalEligible) {
    messages.push("International shipments require International Logistics cargo vehicles.");
  }
  entries.forEach((entry, index) => {
    if (PARCEL_SIZE_RANK[entry.size] > PARCEL_SIZE_RANK[capacity.maxParcelSize]) {
      messages.push(`${capacity.name} cannot carry ${entry.size.replace("_", " ")} parcels.`);
    }
    if (entry.dimensionsCm.length > capacity.dimensionsCm.length) {
      messages.push(`Parcel ${index + 1} length exceeds ${capacity.dimensionsCm.length} cm for ${capacity.name}.`);
    }
    if (entry.dimensionsCm.width > capacity.dimensionsCm.width) {
      messages.push(`Parcel ${index + 1} width exceeds ${capacity.dimensionsCm.width} cm for ${capacity.name}.`);
    }
    if (entry.dimensionsCm.height > capacity.dimensionsCm.height) {
      messages.push(`Parcel ${index + 1} height exceeds ${capacity.dimensionsCm.height} cm for ${capacity.name}.`);
    }
  });
  return { eligible: messages.length === 0, messages, totals };
};

export const recommendParcelVehicle = (
  entries: ParcelShipmentEntry[],
  deliveryScope: ParcelDeliveryScope,
): ParcelVehicleType | null =>
  PARCEL_VEHICLE_ORDER.find(
    (vehicleType) =>
      assessParcelVehicleCapacity(vehicleType, entries, deliveryScope).eligible,
  ) || null;

export const getParcelCountryCode = (country?: string, address?: string): string | null => {
  const countryValue = (country || "").trim();
  const countryCode = countryValue.toUpperCase();
  if (/^[A-Z]{2}$/.test(countryCode)) return countryCode;

  const exactName = parcelCountryNames.find(
    ({ normalizedName }) =>
      normalizedName === normalizeCountryName(countryValue),
  );
  if (exactName) return exactName.iso2;
  const countryAlias = parcelCountryAliases[normalizeCountryName(countryValue)];
  if (countryAlias) return countryAlias;

  const value = normalizeCountryName(`${countryValue} ${address || ""}`);
  const countryMatch = parcelCountryNames
    .filter(({ normalizedName }) => normalizedName.length > 3)
    .sort((left, right) => right.normalizedName.length - left.normalizedName.length)
    .find(({ normalizedName }) => value.includes(normalizedName));
  if (countryMatch) return countryMatch.iso2;
  const aliasMatch = Object.entries(parcelCountryAliases).find(([alias]) =>
    alias.length > 3 && value.includes(alias),
  );
  return aliasMatch?.[1] || null;
};

export const classifyParcelDelivery = (
  pickup: LocalParcelDelivery["pickup"],
  destination: LocalParcelDelivery["destination"],
  pickupCountryCode: string,
  destinationCountryCode: string,
): ParcelDeliveryScope => {
  if (pickupCountryCode !== destinationCountryCode) return "international";
  const distanceKm = Math.max(
    1.2,
    haversineKm(
      [pickup.latitude, pickup.longitude],
      [destination.latitude, destination.longitude],
    ) * 1.35,
  );
  if (distanceKm <= PARCEL_DISTANCE_THRESHOLDS_KM.localMaximum) return "local";
  if (distanceKm <= PARCEL_DISTANCE_THRESHOLDS_KM.intercityMaximum) return "intercity";
  return "long_distance_domestic";
};

const VEHICLE_FARE_RATES: Record<
  ParcelVehicleType,
  { fixed: number; perKm: number }
> = {
  bike: { fixed: 0, perKm: 13 },
  auto: { fixed: 10, perKm: 15 },
  mini_car: { fixed: 20, perKm: 17 },
  sedan: { fixed: 30, perKm: 19 },
  suv: { fixed: 45, perKm: 22 },
  cargo_van: { fixed: 70, perKm: 26 },
  mini_truck: { fixed: 100, perKm: 32 },
  truck: { fixed: 150, perKm: 40 },
};

export const calculateParcelFareBreakdown = (
  pickup: LocalParcelDelivery["pickup"],
  destination: LocalParcelDelivery["destination"],
  vehicleType: ParcelVehicleType,
  entries: ParcelShipmentEntry[],
  deliveryScope: ParcelDeliveryScope,
): ParcelFareBreakdown => {
  const distanceKm = Math.max(
    1.2,
    haversineKm(
      [pickup.latitude, pickup.longitude],
      [destination.latitude, destination.longitude],
    ) * 1.35,
  );
  const baseCharge = 45;
  const totals = calculateParcelShipmentTotals(entries);
  const vehicleCharge = VEHICLE_FARE_RATES[vehicleType].fixed;
  const distanceCharge = Math.round(
    distanceKm * VEHICLE_FARE_RATES[vehicleType].perKm,
  );
  const weightCharge = Math.round(totals.totalWeightKg * 5);
  const additionalItemCharge = Math.max(0, totals.quantity - 1) * 10;
  const volumeCharge = Math.round((totals.totalVolumeCm3 / 1000) * 0.5);
  const distanceScopeSurcharge =
    deliveryScope === "long_distance_domestic"
      ? Math.round(distanceKm * 2)
      : deliveryScope === "intercity"
        ? Math.round(distanceKm)
        : 0;
  const internationalSurcharge =
    deliveryScope === "international" ? Math.round(100 + distanceKm * 12) : 0;

  return {
    distanceKm,
    baseCharge,
    vehicleCharge,
    distanceCharge,
    weightCharge,
    additionalItemCharge,
    volumeCharge,
    distanceScopeSurcharge,
    internationalSurcharge,
    total:
      baseCharge +
      vehicleCharge +
      distanceCharge +
      weightCharge +
      additionalItemCharge +
      volumeCharge +
      distanceScopeSurcharge +
      internationalSurcharge,
  };
};

export interface LocalParcelDelivery {
  id: string;
  userId: string;
  senderName: string;
  senderMobile: string;
  senderCountryCode?: string;
  senderCountryIso2?: string;
  recipientName: string;
  recipientMobile: string;
  recipientCountryCode?: string;
  recipientCountryIso2?: string;
  pickup: { address: string; latitude: number; longitude: number };
  destination: { address: string; latitude: number; longitude: number };
  category: string;
  shipmentEntries: ParcelShipmentEntry[];
  quantity: number;
  weightKg: number;
  totalVolumeCm3: number;
  dimensionsCm: ParcelDimensionsCm;
  pickupCountryCode: string | null;
  destinationCountryCode: string | null;
  deliveryScope: ParcelDeliveryScope;
  fareBreakdown: ParcelFareBreakdown;
  description: string;
  instructions: string;
  customsInformation: string;
  idempotencyKey: string;
  vehicleType: ParcelVehicleType;
  vehicleSegmentId: string;
  vehicleName: string;
  estimatedCharge: number;
  paymentMethod: "cash" | "wallet";
  estimatedDeliveryMinutes: number;
  status: ParcelWorkflowStatus;
  driver_info?: Record<string, any>;
  createdAt: number;
  driverAssignmentDeadlineAt: number;
  assignedAt?: number;
  deliveredAt?: number;
  cancelledAt?: number;
  statusHistory: Array<{ status: ParcelWorkflowStatus; updatedAt: number }>;
}

export interface LocalProfileData {
  emergencyContacts: Array<{
    id: string;
    name: string;
    mobile: string;
    countryCode?: string;
    countryIso2?: string;
  }>;
  paymentMethods: Array<{ id: string; label: string; type: string; selected?: boolean }>;
  claims: Array<{ id: string; subject: string; description: string; rideId?: string; createdAt: number; status: string }>;
  rewardPoints: number;
  coins: number;
  ridePassExpiresAt: number | null;
  notificationPreferences: {
    rideUpdates: boolean;
    deliveryUpdates: boolean;
    safetyAlerts: boolean;
    offers: boolean;
  };
}

export interface CreateLocalParcelInput {
  senderName: string;
  senderMobile: string;
  senderCountryCode?: string;
  senderCountryIso2?: string;
  recipientName: string;
  recipientMobile: string;
  recipientCountryCode?: string;
  recipientCountryIso2?: string;
  pickup: LocalParcelDelivery["pickup"];
  destination: LocalParcelDelivery["destination"];
  shipmentEntries: ParcelShipmentEntry[];
  customsInformation: string;
  idempotencyKey: string;
  pickupCountryCode?: string | null;
  destinationCountryCode?: string | null;
  deliveryScope: ParcelDeliveryScope;
  vehicleType: ParcelVehicleType;
  paymentMethod: LocalParcelDelivery["paymentMethod"];
}

interface DriverAllocationResult {
  success: boolean;
  message: string;
  data?: SimulationRide & { rideId: string; demo: true };
}

export interface SimulatedPlace {
  place_id: string;
  description: string;
  structured_formatting: {
    main_text: string;
    secondary_text: string;
  };
}

const STORAGE_KEY = "laso.simulation.v1";
const SCENARIO_KEY = "laso.simulation.scenario";
const LATENCY_KEY = "laso.simulation.latency";
const DEFAULT_LATENCY_MS = 180;
export const DEMO_LOCATION = {
  latitude: 26.9124,
  longitude: 75.7873,
  address: "C-Scheme, Jaipur, Rajasthan · Demo location",
  city: "Jaipur",
};
const DEFAULT_CENTER = DEMO_LOCATION;

const VEHICLES = [
  { segment_id: "laso-bike", _id: "laso-bike", name: "Bike", taxiname: "Bike", baseFare: 30, perKm: 8, eta: "3 min", request_type: [10, 20], image: null, icon: null },
  { segment_id: "laso-auto", _id: "laso-auto", name: "Auto", taxiname: "Auto", baseFare: 45, perKm: 12, eta: "5 min", request_type: [10, 20], image: null, icon: null },
  { segment_id: "laso-mini", _id: "laso-mini", name: "Mini", taxiname: "LASO Mini", baseFare: 65, perKm: 15, eta: "6 min", request_type: [10, 11, 12], image: null, icon: null },
  { segment_id: "laso-sedan", _id: "laso-sedan", name: "Sedan", taxiname: "LASO Sedan", baseFare: 90, perKm: 19, eta: "8 min", request_type: [10, 11, 12], image: null, icon: null },
];

const createDefaultState = (): SimulationState => ({
  profile: {
    name: "LASO Guest",
    email: "",
    mobile: "",
    normalizedMobileNumber: "",
    countryCode: "",
    country_code: "",
    countryIso2: "",
    avatar: null,
    wallet_balance: 500,
  },
  rides: [],
  parcels: [],
  profileData: {
    emergencyContacts: [],
    paymentMethods: [{ id: "cash", label: "Cash", type: "cash", selected: true }],
    claims: [],
    rewardPoints: 0,
    coins: 0,
    ridePassExpiresAt: null,
    notificationPreferences: {
      rideUpdates: true,
      deliveryUpdates: true,
      safetyAlerts: true,
      offers: false,
    },
  },
  notifications: [
    { id: "welcome", title: "Welcome to LASO", body: "Your local ride and delivery updates will appear here.", createdAt: Date.now(), read: false },
  ],
  supportRequests: [],
  savedPlaces: [
    { id: "home", name: "Home", address: "C-Scheme, Jaipur, Rajasthan", coordinates: [26.9124, 75.7873] },
    { id: "work", name: "Work", address: "MI Road, Jaipur, Rajasthan", coordinates: [26.9196, 75.8011] },
  ],
  walletBalance: 500,
  transactions: [],
});

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const normalizeStoredParcel = (parcel: LocalParcelDelivery): LocalParcelDelivery => {
  const estimatedCharge = Number(parcel.estimatedCharge) || 0;
  const quantity =
    Number.isInteger(parcel.quantity) && parcel.quantity > 0
      ? parcel.quantity
      : 1;
  const dimensionsCm = parcel.dimensionsCm || {
    length: 10,
    width: 10,
    height: 10,
  };
  const sizeOrder: ParcelSize[] = [
    "small",
    "medium",
    "large",
    "extra_large",
  ];
  const inferredSize =
    sizeOrder.find((size) =>
      (Object.keys(dimensionsCm) as Array<keyof ParcelDimensionsCm>).every(
        (dimension) =>
          dimensionsCm[dimension] <=
          PARCEL_SIZE_DIMENSIONS_CM[size][dimension],
      ),
    ) || "extra_large";
  const legacyWeight = Number(parcel.weightKg) || 1;
  const legacyEntry: ParcelShipmentEntry = {
    id: `${parcel.id}-item-1`,
    category: parcel.category || "Others",
    description: parcel.description || "Existing parcel",
    quantity,
    weightPerParcelKg: legacyWeight / quantity,
    size: inferredSize,
    dimensionsCm,
    specialHandlingInstructions: parcel.instructions || "",
  };
  const storedEntries = (parcel as Partial<LocalParcelDelivery>)
    .shipmentEntries;
  const shipmentEntries =
    Array.isArray(storedEntries) && storedEntries.length > 0
      ? storedEntries
      : [legacyEntry];
  const pickupCountryCode =
    parcel.pickupCountryCode ??
    getParcelCountryCode(undefined, parcel.pickup?.address);
  const destinationCountryCode =
    parcel.destinationCountryCode ??
    getParcelCountryCode(undefined, parcel.destination?.address);
  const storedScope = parcel.deliveryScope as string | undefined;
  const deliveryScope: ParcelDeliveryScope =
    storedScope === "international"
      ? "international"
      : storedScope === "local" ||
          storedScope === "intercity" ||
          storedScope === "long_distance_domestic"
        ? storedScope
        : pickupCountryCode && destinationCountryCode
          ? classifyParcelDelivery(
              parcel.pickup,
              parcel.destination,
              pickupCountryCode,
              destinationCountryCode,
            )
          : "local";
  const storedVehicleType = parcel.vehicleType as string;
  const vehicleType: ParcelVehicleType =
    storedVehicleType === "cargo"
      ? "cargo_van"
      : Object.prototype.hasOwnProperty.call(
            PARCEL_VEHICLE_CAPACITIES,
            storedVehicleType,
          )
        ? (storedVehicleType as ParcelVehicleType)
        : "bike";
  const totals = calculateParcelShipmentTotals(shipmentEntries);
  const fareBreakdown = parcel.fareBreakdown || {
    distanceKm: 0,
    baseCharge: estimatedCharge,
    vehicleCharge: 0,
    distanceCharge: 0,
    weightCharge: 0,
    additionalItemCharge: 0,
    volumeCharge: 0,
    distanceScopeSurcharge: 0,
    internationalSurcharge: 0,
    total: estimatedCharge,
  };
  return {
    ...parcel,
    shipmentEntries,
    category:
      parcel.category || shipmentEntries.map((entry) => entry.category).join(", "),
    quantity: totals.quantity,
    weightKg: totals.totalWeightKg,
    totalVolumeCm3: Number(parcel.totalVolumeCm3) || totals.totalVolumeCm3,
    dimensionsCm,
    pickupCountryCode,
    destinationCountryCode,
    deliveryScope,
    fareBreakdown: {
      ...fareBreakdown,
      vehicleCharge: fareBreakdown.vehicleCharge || 0,
      volumeCharge: fareBreakdown.volumeCharge || 0,
      distanceScopeSurcharge: fareBreakdown.distanceScopeSurcharge || 0,
    },
    customsInformation: parcel.customsInformation || "",
    idempotencyKey: parcel.idempotencyKey || parcel.id,
    vehicleType,
    vehicleName:
      PARCEL_VEHICLE_CAPACITIES[vehicleType]?.name || parcel.vehicleName,
    statusHistory: Array.isArray(parcel.statusHistory)
      ? parcel.statusHistory
      : [
          {
            status: parcel.status || "searching",
            updatedAt: parcel.createdAt || Date.now(),
          },
        ],
  };
};

const readState = (): SimulationState => {
  try {
    const stored = storage.getString(STORAGE_KEY);
    if (!stored) return createDefaultState();
    const parsed = JSON.parse(stored) as Partial<SimulationState>;
    const defaults = createDefaultState();
    const state: SimulationState = {
      ...defaults,
      ...parsed,
      profile: { ...defaults.profile, ...parsed.profile },
      rides: Array.isArray(parsed.rides) ? parsed.rides : [],
      parcels: Array.isArray(parsed.parcels)
        ? parsed.parcels.map(normalizeStoredParcel)
        : [],
      profileData: {
        ...defaults.profileData,
        ...parsed.profileData,
        emergencyContacts: Array.isArray(parsed.profileData?.emergencyContacts)
          ? parsed.profileData.emergencyContacts
          : defaults.profileData.emergencyContacts,
        paymentMethods: Array.isArray(parsed.profileData?.paymentMethods)
          ? parsed.profileData.paymentMethods
          : defaults.profileData.paymentMethods,
        claims: Array.isArray(parsed.profileData?.claims)
          ? parsed.profileData.claims
          : defaults.profileData.claims,
        notificationPreferences: {
          ...defaults.profileData.notificationPreferences,
          ...parsed.profileData?.notificationPreferences,
        },
      },
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      supportRequests: Array.isArray(parsed.supportRequests) ? parsed.supportRequests : [],
      savedPlaces: Array.isArray(parsed.savedPlaces) ? parsed.savedPlaces : defaults.savedPlaces,
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
    };
    const now = Date.now();
    let completedRide = false;
    let completedParcel = false;
    state.rides.forEach((ride) => {
      if (
        ride.assignedAt &&
        [14, 15, 16].includes(ride.status) &&
        now - ride.assignedAt >= 10000
      ) {
        ride.status = 18;
        ride.completedAt = ride.completedAt || ride.assignedAt + 10000;
        state.notifications.unshift({
          id: `ride-completed-${ride._id}`,
          title: "Ride complete",
          body: "Your local ride has been added to ride history. No payment was processed.",
          createdAt: ride.completedAt,
          read: false,
          rideId: ride._id,
        });
        completedRide = true;
      }
    });
    state.parcels.forEach((parcel) => {
      const currentStatus = parcel.statusHistory[parcel.statusHistory.length - 1];
      if (
        parcel.status === "in_transit" &&
        currentStatus?.status === "in_transit" &&
        now - currentStatus.updatedAt >= 10000
      ) {
        parcel.status = "delivered";
        parcel.deliveredAt = currentStatus.updatedAt + 10000;
        parcel.statusHistory.push({
          status: "delivered",
          updatedAt: parcel.deliveredAt,
        });
        if (
          !state.notifications.some(
            (notification) =>
              notification.id === `parcel-status-${parcel.id}-delivered`,
          )
        ) {
          state.notifications.unshift({
            id: `parcel-status-${parcel.id}-delivered`,
            title: "Parcel delivered",
            body: "Your local parcel delivery has been added to logistics history. No payment was processed.",
            createdAt: parcel.deliveredAt,
            read: false,
            parcelId: parcel.id,
          });
        }
        completedParcel = true;
      }
    });
    if (completedRide || completedParcel) writeState(state);
    return state;
  } catch (error) {
    throw new Error(`Could not load LASO demo data: ${String(error)}`);
  }
};

const writeState = (state: SimulationState): void => {
  try {
    storage.set(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    throw new Error(`Could not persist LASO demo data: ${String(error)}`);
  }
};

const matchesNormalizedPhone = (
  profile: Record<string, any>,
  normalizedMobileNumber: string,
): boolean => {
  const savedNumber = String(
    profile.normalizedMobileNumber || profile.mobile || "",
  ).trim();
  if (!savedNumber) return false;
  if (savedNumber === normalizedMobileNumber) return true;

  const countryCode = String(profile.countryCode || profile.country_code || "");
  const countryCodeDigits = countryCode.replace(/\D/g, "");
  const numberWithCountryCode =
    savedNumber.startsWith("+") ||
    !countryCodeDigits ||
    savedNumber.replace(/\D/g, "").startsWith(countryCodeDigits)
      ? savedNumber
      : `+${countryCodeDigits}${savedNumber}`;
  const parts = splitPhoneNumberForInput(
    numberWithCountryCode,
    String(profile.countryIso2 || DEFAULT_COUNTRY_ISO2),
  );
  const phone = validateMobileNumber(parts.nationalNumber, parts.countryIso2);
  return phone.valid && phone.e164 === normalizedMobileNumber;
};

const normalizeUrl = (url: string): string => {
  const path = url.split("?")[0].split("#")[0];
  const normalizedPath = path.replace(/^\/+|\/+$/g, "");
  const rideActionPath = normalizedPath.match(
    /^ride\/(?:getnearbydrivers|requestride|cancelride|checkcouponstatus|estimatedestinationchange|destinationchange)$/i
  );
  if (rideActionPath) return normalizedPath.toLowerCase();

  const rideStatusPath = normalizedPath.match(/^ride\/([^/]+)$/i);
  return rideStatusPath
    ? `ride/${rideStatusPath[1]}`
    : normalizedPath.toLowerCase();
};

const haversineKm = (a: [number, number], b: [number, number]): number => {
  const radians = (value: number) => (value * Math.PI) / 180;
  const dLat = radians(b[0] - a[0]);
  const dLon = radians(b[1] - a[1]);
  const lat1 = radians(a[0]);
  const lat2 = radians(b[0]);
  const value = Math.sin(dLat / 2) ** 2 + Math.sin(dLon / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
};

const encodePolyline = (coordinates: Array<[number, number]>): string => {
  let lastLat = 0;
  let lastLng = 0;
  let encoded = "";
  const encodeValue = (value: number) => {
    let current = value < 0 ? ~(value << 1) : value << 1;
    while (current >= 0x20) {
      encoded += String.fromCharCode((0x20 | (current & 0x1f)) + 63);
      current >>= 5;
    }
    encoded += String.fromCharCode(current + 63);
  };
  coordinates.forEach(([latitude, longitude]) => {
    const lat = Math.round(latitude * 1e5);
    const lng = Math.round(longitude * 1e5);
    encodeValue(lat - lastLat);
    encodeValue(lng - lastLng);
    lastLat = lat;
    lastLng = lng;
  });
  return encoded;
};

const placeDetails = (place: SimulatedPlace) => {
  const hash = Array.from(place.place_id).reduce(
    (value, character) => (value * 31 + character.charCodeAt(0)) >>> 0,
    7,
  );
  const latitude = DEFAULT_CENTER.latitude + ((hash % 401) - 200) / 10000;
  const longitude = DEFAULT_CENTER.longitude + ((Math.floor(hash / 401) % 401) - 200) / 10000;
  return {
    place_id: place.place_id,
    formatted_address: place.description,
    geometry: { location: { lat: latitude, lng: longitude } },
    address_components: [
      { long_name: "Jaipur", short_name: "Jaipur", types: ["locality"] },
      { long_name: "Rajasthan", short_name: "RJ", types: ["administrative_area_level_1"] },
    ],
  };
};

const searchPlaces = (query: string): SimulatedPlace[] => {
  const term = query.trim();
  if (!term) return [];
  const candidates = [
    `${term}, Jaipur, Rajasthan`,
    `${term} Road, Jaipur, Rajasthan`,
    `${term} Market, Jaipur, Rajasthan`,
  ];
  return candidates.map((description, index) => {
    const mainText = description.split(",")[0];
    return {
      place_id: `laso-place-${mainText.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${index}`,
      description,
      structured_formatting: { main_text: mainText, secondary_text: "Jaipur, Rajasthan · Demo location" },
    };
  });
};

const currentRide = (ride: SimulationRide): SimulationRide => {
  const now = Date.now();
  const elapsed = now - (ride.assignedAt ?? ride.createdAt);
  let status = ride.status;
  if (
    ride.assignedAt &&
    [14, 15, 16].includes(status) &&
    elapsed >= 10000
  ) {
    status = 18;
  } else if (status === 14 && ride.assignedAt && elapsed >= 5000) {
    status = 15;
  }

  const start = ride.source.coordinates as [number, number];
  const end = ride.destination.coordinates as [number, number];
  const progress = status === 16 || status === 18
    ? Math.min(1, Math.max(0, (now - (ride.startedAt ?? ride.assignedAt ?? ride.createdAt)) / 10000))
    : Math.min(1, Math.max(0, elapsed / 10000));
  const origin = status === 16 || status === 18
    ? start
    : [start[0] + 0.004, start[1] - 0.006] as [number, number];
  const destination = status === 16 || status === 18 ? end : start;
  const latitude = origin[0] + (destination[0] - origin[0]) * progress;
  const longitude = origin[1] + (destination[1] - origin[1]) * progress;
  return {
    ...ride,
    status,
    driver_location: {
      coordinates: [longitude, latitude],
      latitude,
      longitude,
      timestamp: Date.now(),
    },
    ...(status === 18
      ? {
          completedAt: ride.completedAt || now,
          fare: {
            total: ride.fareEstimate.estimated_total_fare,
            totalFare: ride.fareEstimate.estimated_total_fare,
            actualDistance: ride.fareEstimate.estimated_total_distance,
            actualDuration: ride.fareEstimate.estimated_total_time,
          },
        }
      : {}),
  } as SimulationRide;
};

const getRideHistory = (state: SimulationState) => {
  let changed = false;
  const completed = state.rides
    .map((ride) => {
      const updatedRide = currentRide(ride);
      if (updatedRide.status === 18 && ride.status !== 18) {
        ride.status = 18;
        ride.completedAt = updatedRide.completedAt || Date.now();
        state.notifications.unshift({
          id: `ride-completed-${ride._id}`,
          title: "Ride complete",
          body: "Your local ride has been added to ride history. No payment was processed.",
          createdAt: ride.completedAt,
          read: false,
          rideId: ride._id,
        });
        changed = true;
      }
      return updatedRide;
    })
    .filter((ride) => ride.status === 18)
    .reverse()
    .map((ride) => {
      const distanceKm = Number.parseFloat(String(ride.fareEstimate.estimated_total_distance)) || 0;
      const durationMinutes = Number.parseFloat(String(ride.fareEstimate.estimated_total_time)) || 0;
      const fare = Number(ride.fareEstimate.estimated_total_fare) || 0;
      const vehicle = VEHICLES.find((item) => item.segment_id === ride.vehicleSegmentId);
      return {
        id: ride._id,
        route_path: "",
        source: {
          address: ride.source.address || "",
          coordinates: {
            latitude: ride.source.coordinates[0],
            longitude: ride.source.coordinates[1],
          },
        },
        destination: {
          address: ride.destination.address || "",
          coordinates: {
            latitude: ride.destination.coordinates[0],
            longitude: ride.destination.coordinates[1],
          },
        },
        vehicle_details: {
          name: ride.cabType,
          number: ride.driver_info?.vehicleDetails?.vehicleNum || "",
          color: ride.driver_info?.vehicleDetails?.vehicleColor || "",
          segment_name: ride.vehicleSegmentId,
          segment_image: "",
        },
        status: "Completed",
        payment_mode: ride.payment_type,
        fare_estimate: {
          total_distance: ride.fareEstimate.estimated_total_distance,
          total_time: ride.fareEstimate.estimated_total_time,
          total_payment: String(fare),
        },
        fare_details: {
          actual_time_taken: String(Math.round(durationMinutes)),
          actual_distance_covered: String(Math.round(distanceKm * 1000)),
          base_fare: String(vehicle?.baseFare ?? 0),
          total_fare: String(fare),
          platform_fee: "0",
          driver_cut: "0",
        },
        created_on: new Date(ride.createdAt).toISOString(),
      };
    });

  if (changed) writeState(state);
  return {
    status: true,
    data: { data: completed, current_page: 1, last_page: 1, total: completed.length },
  };
};

const fareEstimates = (
  source: [number, number],
  destination: [number, number],
  requestType = 10,
) => {
  const distance = Math.max(1.2, haversineKm(source, destination) * 1.35);
  const durationMinutes = Math.max(5, Math.round(distance * 3.2));
  return VEHICLES.filter((vehicle) => vehicle.request_type.includes(requestType)).map((vehicle) => {
    const fare = Math.round(vehicle.baseFare + distance * vehicle.perKm);
    return {
      ...vehicle,
      estimated_total_fare: fare,
      airport_charges: 0,
      distance: `${distance.toFixed(1)} km`,
      duration: `${durationMinutes} min`,
      additionalCharges: [],
      isNightRate: false,
      overview_polyline: encodePolyline([source, destination]),
      company: "LASO Demo",
      eta: { distance: `${distance.toFixed(1)} km`, duration: vehicle.eta },
    };
  });
};

const mockDrivers = (source: [number, number], requestType = 10) => [
  {
    _id: "demo-driver-1",
    name: "Aarav",
    active_vehicle_segment: "laso-mini",
    location: { type: "Point", coordinates: [source[1] - 0.006, source[0] + 0.004] },
    heading: 120,
    request_type: [10, 11, 12],
  },
  {
    _id: "demo-driver-2",
    name: "Meera",
    active_vehicle_segment: "laso-auto",
    location: { type: "Point", coordinates: [source[1] + 0.008, source[0] - 0.005] },
    heading: 35,
    request_type: [10, 20],
  },
  {
    _id: "demo-driver-3",
    name: "Pema",
    active_vehicle_segment: "laso-bike",
    location: { type: "Point", coordinates: [source[1] - 0.004, source[0] - 0.003] },
    heading: 80,
    request_type: [10, 20],
  },
  {
    _id: "demo-driver-4",
    name: "Sonam",
    active_vehicle_segment: "laso-sedan",
    location: { type: "Point", coordinates: [source[1] + 0.005, source[0] + 0.006] },
    heading: 200,
    request_type: [10, 11, 12],
  },
].filter((driver) => driver.request_type.includes(requestType));

interface DemoDriver {
  name: string;
  initials: string;
  vehicleCompany: string;
  vehicleModel: string;
  vehicleNumber: string;
  vehicleColor: string;
  rating: number;
  arrivalEtaMinutes: number;
}

const DEMO_DRIVERS_BY_SEGMENT: Record<string, DemoDriver[]> = {
  "laso-bike": [{
    name: "Pema Dorji",
    initials: "PD",
    vehicleCompany: "Honda",
    vehicleModel: "Dio",
    vehicleNumber: "DEMO-BT-004",
    vehicleColor: "Red",
    rating: 4.7,
    arrivalEtaMinutes: 2,
  }],
  "laso-auto": [{
    name: "LASO Demo Driver",
    initials: "LD",
    vehicleCompany: "LASO",
    vehicleModel: "Demo Auto",
    vehicleNumber: "DEMO-BT-AUTO",
    vehicleColor: "Blue",
    rating: 4.8,
    arrivalEtaMinutes: 4,
  }],
  "laso-mini": [{
    name: "Tashi Dorji",
    initials: "TD",
    vehicleCompany: "Toyota",
    vehicleModel: "Glanza",
    vehicleNumber: "DEMO-BT-001",
    vehicleColor: "Silver",
    rating: 4.9,
    arrivalEtaMinutes: 3,
  }],
  "laso-sedan": [
    {
      name: "Sonam Wangchuk",
      initials: "SW",
      vehicleCompany: "Hyundai",
      vehicleModel: "Grand i10",
      vehicleNumber: "DEMO-BT-002",
      vehicleColor: "White",
      rating: 4.8,
      arrivalEtaMinutes: 4,
    },
    {
      name: "Karma Tshering",
      initials: "KT",
      vehicleCompany: "Toyota",
      vehicleModel: "Innova",
      vehicleNumber: "DEMO-BT-003",
      vehicleColor: "Black",
      rating: 4.9,
      arrivalEtaMinutes: 5,
    },
  ],
  "laso-parcel-bike": [{
    name: "Karma Dorji",
    initials: "KD",
    vehicleCompany: "Honda",
    vehicleModel: "Delivery Scooter",
    vehicleNumber: "DEMO-BT-P01",
    vehicleColor: "White",
    rating: 4.8,
    arrivalEtaMinutes: 3,
  }],
  "laso-parcel-cargo": [{
    name: "Sonam Dorji",
    initials: "SD",
    vehicleCompany: "LASO",
    vehicleModel: "Cargo Van",
    vehicleNumber: "DEMO-BT-P02",
    vehicleColor: "White",
    rating: 4.9,
    arrivalEtaMinutes: 5,
  }],
};

const createDemoDriverInfo = (ride: SimulationRide): Record<string, any> => {
  const drivers = DEMO_DRIVERS_BY_SEGMENT[ride.vehicleSegmentId] || [];
  const driver = drivers.length
    ? drivers[ride._id.length % drivers.length]
    : {
    name: "LASO Demo Driver",
    initials: "LD",
    vehicleCompany: "LASO",
    vehicleModel: ride.cabType,
    vehicleNumber: "DEMO-LASO",
    vehicleColor: "Blue",
    rating: 4.8,
    arrivalEtaMinutes: 4,
  };
  const vehicleName = driver.vehicleModel;
  return {
    _id: `demo-driver-${ride._id}`,
    name: driver.name,
    mobile: "",
    countryCode: "",
    image: null,
    avatar: null,
    avatarInitials: driver.initials,
    isFictionalDemo: true,
    rating: driver.rating,
    totalRating: driver.rating,
    arrivalEtaMinutes: driver.arrivalEtaMinutes,
    vehicleDetails: {
      vehicleSegmentId: ride.vehicleSegmentId,
      vehicleNum: driver.vehicleNumber,
      vehicleModel: vehicleName,
      vehicleCompany: driver.vehicleCompany,
      vehicleColor: driver.vehicleColor,
      vehicleImages: {},
    },
    vehicle_details: {
      vehicleName: `${driver.vehicleCompany} ${vehicleName}`,
      numberPlate: driver.vehicleNumber,
      color: driver.vehicleColor,
    },
  };
};

const supportReasons = {
  "1": { "101": "Changed my mind", "102": "Pickup details are incorrect", "103": "Driver took too long" },
  "2": { "201": "Driver did not arrive", "202": "Vehicle issue", "203": "Safety concern" },
  "3": { "301": "Payment question", "302": "Lost item", "303": "Other" },
};

export const LocalSimulationService = {
  getPlaceSuggestions(query: string): SimulatedPlace[] {
    return searchPlaces(query);
  },

  getSnapshot(): SimulationState {
    return readState();
  },

  hasLocalAccount(normalizedMobileNumber: string): boolean {
    const profile = readState().profile;
    return (
      profile.account_type === "Local" &&
      matchesNormalizedPhone(profile, normalizedMobileNumber)
    );
  },

  setDemoProfile(phoneNumber = "", profile: Record<string, any> = {}): void {
    const state = readState();
    const sameAccount = matchesNormalizedPhone(state.profile, phoneNumber);
    state.profile = {
      ...(sameAccount ? state.profile : createDefaultState().profile),
      ...profile,
      _id: sameAccount ? state.profile._id : `laso-user-${phoneNumber.replace(/\D/g, "") || "guest"}`,
      name: profile.name || (sameAccount ? state.profile.name : "LASO User"),
      role: "Consumer",
      account_type: "Local",
      email: profile.email ?? (sameAccount ? state.profile.email : ""),
      mobile: phoneNumber,
      normalizedMobileNumber: phoneNumber,
      countryCode: profile.countryCode ?? (sameAccount ? state.profile.countryCode : ""),
      country_code: profile.countryCode ?? (sameAccount ? state.profile.country_code : ""),
      countryIso2: profile.countryIso2 ?? (sameAccount ? state.profile.countryIso2 : ""),
      avatar: profile.avatar ?? profile.profile_image ?? (sameAccount ? state.profile.avatar : null),
      profile_image: profile.profile_image ?? profile.avatar ?? (sameAccount ? state.profile.profile_image : null),
      is_demo: true,
    };
    writeState(state);
  },

  updateProfile(profile: Record<string, any>): Record<string, any> {
    const state = readState();
    state.profile = { ...state.profile, ...profile, updatedAt: Date.now() };
    writeState(state);
    return state.profile;
  },

  updateProfileData(patch: Partial<LocalProfileData>): LocalProfileData {
    const state = readState();
    state.profileData = { ...state.profileData, ...patch };
    writeState(state);
    return state.profileData;
  },

  saveRideReview(rideId: string, rating: number, comment = ""): void {
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new Error("Choose a rating from 1 to 5.");
    }
    const state = readState();
    const ride = state.rides.find((entry) => entry._id === rideId);
    if (!ride || currentRide(ride).status !== 18) {
      throw new Error("Only completed local rides can be rated.");
    }
    ride.review = { ...(ride.review || {}), rating, review: comment, createdAt: Date.now() };
    writeState(state);
  },

  createParcelDelivery(input: CreateLocalParcelInput): LocalParcelDelivery {
    const requiredText = [
      input.senderName,
      input.senderMobile,
      input.recipientName,
      input.recipientMobile,
      input.pickup?.address,
      input.destination?.address,
      input.idempotencyKey,
    ];
    if (requiredText.some((value) => !String(value || "").trim())) {
      throw new Error("Complete the sender, recipient, and location information.");
    }
    if (!Array.isArray(input.shipmentEntries) || input.shipmentEntries.length === 0) {
      throw new Error("Add at least one parcel entry.");
    }
    const allowedCategories = new Set([
      "Documents",
      "Food",
      "Clothing",
      "Electronics",
      "Household Items",
      "Commercial Goods",
      "Others",
    ]);
    input.shipmentEntries.forEach((entry, index) => {
      if (!allowedCategories.has(entry.category) || !entry.description.trim()) {
        throw new Error(`Complete the category and description for parcel ${index + 1}.`);
      }
      if (!Number.isInteger(entry.quantity) || entry.quantity < 1) {
        throw new Error(`Enter a valid quantity for parcel ${index + 1}.`);
      }
      if (
        !Number.isFinite(entry.weightPerParcelKg) ||
        entry.weightPerParcelKg <= 0 ||
        entry.weightPerParcelKg > 5000
      ) {
        throw new Error(`Enter a valid per-parcel weight for parcel ${index + 1}.`);
      }
      const sizeDimensions = PARCEL_SIZE_DIMENSIONS_CM[entry.size];
      if (
        !sizeDimensions ||
        [entry.dimensionsCm.length, entry.dimensionsCm.width, entry.dimensionsCm.height].some(
          (value) => !Number.isFinite(value) || value <= 0,
        ) ||
        entry.dimensionsCm.length > sizeDimensions.length ||
        entry.dimensionsCm.width > sizeDimensions.width ||
        entry.dimensionsCm.height > sizeDimensions.height
      ) {
        throw new Error(`Enter dimensions that fit the selected size for parcel ${index + 1}.`);
      }
    });
    const totals = calculateParcelShipmentTotals(input.shipmentEntries);
    if (totals.quantity > PARCEL_VEHICLE_CAPACITIES.truck.maxQuantity) {
      throw new Error("The shipment cannot contain more than 100 parcels.");
    }
    if (
      input.deliveryScope !== "local" &&
      input.deliveryScope !== "intercity" &&
      input.deliveryScope !== "long_distance_domestic" &&
      input.deliveryScope !== "international"
    ) {
      throw new Error("The delivery area could not be determined.");
    }
    if (
      input.deliveryScope === "international" &&
      !input.customsInformation.trim()
    ) {
      throw new Error("Enter the customs and declared-contents information.");
    }
    const senderPhone = validateMobileNumber(
      input.senderMobile,
      input.senderCountryIso2 || "",
    );
    const recipientPhone = validateMobileNumber(
      input.recipientMobile,
      input.recipientCountryIso2 || "",
    );
    if (
      !senderPhone.valid ||
      senderPhone.e164 !== input.senderMobile ||
      !recipientPhone.valid ||
      recipientPhone.e164 !== input.recipientMobile
    ) {
      throw new Error("Enter valid international mobile numbers for the sender and recipient.");
    }
    const coordinates = [
      input.pickup?.latitude,
      input.pickup?.longitude,
      input.destination?.latitude,
      input.destination?.longitude,
    ];
    if (coordinates.some((value) => !Number.isFinite(value))) {
      throw new Error("Select both pickup and delivery locations on the map.");
    }
    const pickupCountryCode = input.pickupCountryCode || null;
    const destinationCountryCode = input.destinationCountryCode || null;
    if (!pickupCountryCode || !destinationCountryCode) {
      throw new Error("The countries for both map locations must be identified.");
    }
    const detectedScope = classifyParcelDelivery(
      input.pickup,
      input.destination,
      pickupCountryCode,
      destinationCountryCode,
    );
    if (detectedScope !== input.deliveryScope) {
      throw new Error("The delivery classification changed. Review the selected locations.");
    }
    const state = readState();
    const existing = state.parcels.find(
      (parcel) => parcel.idempotencyKey === input.idempotencyKey,
    );
    if (existing) return existing;
    const capacity = assessParcelVehicleCapacity(
      input.vehicleType,
      input.shipmentEntries,
      input.deliveryScope,
    );
    if (!capacity.eligible) throw new Error(capacity.messages.join(" "));
    const fareBreakdown = calculateParcelFareBreakdown(
      input.pickup,
      input.destination,
      input.vehicleType,
      input.shipmentEntries,
      input.deliveryScope,
    );
    const createdAt = Date.now();
    const vehicleType = input.vehicleType;
    const shipmentEntries = input.shipmentEntries.map((entry) => ({
      ...entry,
      description: entry.description.trim(),
      specialHandlingInstructions: entry.specialHandlingInstructions.trim(),
      dimensionsCm: { ...entry.dimensionsCm },
    }));
    const maxDimensions = {
      length: Math.max(...shipmentEntries.map((entry) => entry.dimensionsCm.length)),
      width: Math.max(...shipmentEntries.map((entry) => entry.dimensionsCm.width)),
      height: Math.max(...shipmentEntries.map((entry) => entry.dimensionsCm.height)),
    };
    const category = Array.from(
      new Set(shipmentEntries.map((entry) => entry.category)),
    ).join(", ");
    const description = shipmentEntries
      .map((entry) => `${entry.description} (×${entry.quantity})`)
      .join("; ");
    const instructions = shipmentEntries
      .map((entry) => entry.specialHandlingInstructions)
      .filter(Boolean)
      .join("; ");
    const capacityConfig = PARCEL_VEHICLE_CAPACITIES[vehicleType];
    const parcel: LocalParcelDelivery = {
      id: `parcel-${createdAt.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      userId: String(state.profile._id || state.profile.mobile || "local-user"),
      senderName: input.senderName.trim(),
      senderMobile: input.senderMobile.trim(),
      senderCountryCode: input.senderCountryCode,
      senderCountryIso2: input.senderCountryIso2,
      recipientName: input.recipientName.trim(),
      recipientMobile: input.recipientMobile.trim(),
      recipientCountryCode: input.recipientCountryCode,
      recipientCountryIso2: input.recipientCountryIso2,
      pickup: { ...input.pickup, address: input.pickup.address.trim() },
      destination: { ...input.destination, address: input.destination.address.trim() },
      category,
      shipmentEntries,
      quantity: totals.quantity,
      weightKg: totals.totalWeightKg,
      totalVolumeCm3: totals.totalVolumeCm3,
      dimensionsCm: maxDimensions,
      pickupCountryCode,
      destinationCountryCode,
      deliveryScope: input.deliveryScope,
      fareBreakdown,
      description,
      instructions,
      customsInformation: input.customsInformation.trim(),
      idempotencyKey: input.idempotencyKey,
      vehicleType,
      vehicleSegmentId: `laso-parcel-${vehicleType}`,
      vehicleName: capacityConfig.name,
      estimatedCharge: fareBreakdown.total,
      paymentMethod: input.paymentMethod,
      estimatedDeliveryMinutes: Math.max(15, Math.round(fareBreakdown.distanceKm * 3.2)),
      status: "searching",
      createdAt,
      driverAssignmentDeadlineAt: createdAt + 15000,
      statusHistory: [{ status: "searching", updatedAt: createdAt }],
    };
    state.parcels.unshift(parcel);
    state.notifications.unshift({
      id: `parcel-created-${parcel.id}`,
      title: "Delivery request received",
      body: `Your parcel from ${parcel.pickup.address} is being matched locally.`,
      createdAt,
      read: false,
      parcelId: parcel.id,
    });
    writeState(state);
    return parcel;
  },

  allocateParcelDriver(parcelId: string): { success: boolean; message: string; data?: LocalParcelDelivery } {
    const state = readState();
    const parcel = state.parcels.find((entry) => entry.id === parcelId);
    if (!parcel) return { success: false, message: "Delivery request not found." };
    if (parcel.status !== "searching") {
      return { success: parcel.status !== "cancelled", message: "Delivery matching is no longer active.", data: parcel };
    }
    const capacity = assessParcelVehicleCapacity(
      parcel.vehicleType,
      parcel.shipmentEntries,
      parcel.deliveryScope,
    );
    if (!capacity.eligible) {
      return { success: false, message: capacity.messages.join(" ") };
    }
    if (Date.now() < parcel.driverAssignmentDeadlineAt) {
      return { success: false, message: "Driver matching is still in progress." };
    }
    if (storage.getString(SCENARIO_KEY) === "no-drivers") {
      return { success: false, message: "No delivery driver is available right now." };
    }

    const driverRide = {
      _id: parcel.id,
      vehicleSegmentId: parcel.vehicleSegmentId,
      cabType: parcel.vehicleName,
    } as SimulationRide;
    parcel.driver_info = createDemoDriverInfo(driverRide);
    parcel.status = "driver_assigned";
    parcel.assignedAt = Date.now();
    parcel.statusHistory.push({ status: parcel.status, updatedAt: parcel.assignedAt });
    state.notifications.unshift({
      id: `parcel-driver-${parcel.id}`,
      title: "Delivery driver matched",
      body: `A local ${parcel.vehicleName.toLowerCase()} has been assigned to your delivery.`,
      createdAt: parcel.assignedAt,
      read: false,
      parcelId: parcel.id,
    });
    writeState(state);
    return { success: true, message: "Local delivery driver matched.", data: parcel };
  },

  transitionParcel(
    parcelId: string,
    nextStatus: ParcelWorkflowStatus,
  ): LocalParcelDelivery {
    const state = readState();
    const parcel = state.parcels.find((entry) => entry.id === parcelId);
    if (!parcel) throw new Error("Delivery request not found.");
    if (parcel.status === nextStatus) return parcel;

    const allowedTransitions: Record<ParcelWorkflowStatus, ParcelWorkflowStatus[]> = {
      searching: ["cancelled"],
      driver_assigned: ["picked_up", "cancelled"],
      picked_up: ["in_transit"],
      in_transit: ["delivered"],
      delivered: [],
      cancelled: [],
    };
    if (!allowedTransitions[parcel.status].includes(nextStatus)) {
      throw new Error("This delivery status cannot be changed from its current stage.");
    }
    parcel.status = nextStatus;
    const updatedAt = Date.now();
    parcel.statusHistory.push({ status: nextStatus, updatedAt });
    if (nextStatus === "delivered") parcel.deliveredAt = updatedAt;
    if (nextStatus === "cancelled") parcel.cancelledAt = updatedAt;
    state.notifications.unshift({
      id: `parcel-status-${parcel.id}-${nextStatus}`,
      title: nextStatus === "delivered" ? "Parcel delivered" : "Delivery updated",
      body: `Your delivery is now ${nextStatus.replace(/_/g, " ")}.`,
      createdAt: updatedAt,
      read: false,
      parcelId: parcel.id,
    });
    writeState(state);
    return parcel;
  },

  clearDemoProfile(): void {
    const state = readState();
    state.profile = {
      ...state.profile,
      is_demo: false,
    };
    writeState(state);
  },

  getDriverAssignmentDeadline(rideId: string): number | undefined {
    return readState().rides.find((ride) => ride._id === rideId)
      ?.driverAssignmentDeadlineAt;
  },

  allocateDriver(rideId: string): DriverAllocationResult {
    const state = readState();
    const ride = state.rides.find((entry) => entry._id === rideId);
    if (!ride) {
      return { success: false, message: "Ride not found." };
    }
    if (ride.status === 10 || ride.status === 11) {
      return { success: false, message: "The ride was cancelled before matching." };
    }
    if (ride.assignedAt) {
      return {
        success: true,
        message: "A local driver is already assigned.",
        data: { ...currentRide(ride), rideId: ride._id, demo: true },
      };
    }
    if (Date.now() < ride.driverAssignmentDeadlineAt) {
      return { success: false, message: "The driver-matching window is still in progress." };
    }

    ride.driver_info = createDemoDriverInfo(ride);
    ride.assignedAt = Date.now();
    ride.status = 14;
    ride.headerInfo = "Driver matched · no payment processed";
    state.notifications.unshift({
      id: `driver-assigned-${ride._id}`,
      title: "Driver matched",
      body: "A local driver profile was assigned to your ride.",
      createdAt: ride.assignedAt,
      read: false,
      rideId: ride._id,
    });
    writeState(state);
    return {
      success: true,
      message: "A local driver was matched.",
      data: { ...currentRide(ride), rideId: ride._id, demo: true },
    };
  },

  completeRide(rideId: string): DriverAllocationResult {
    const state = readState();
    const ride = state.rides.find((entry) => entry._id === rideId);
    if (!ride) return { success: false, message: "Ride not found." };
    if ([10, 11].includes(ride.status)) {
      return { success: false, message: "A cancelled ride cannot be completed." };
    }
    if (!ride.assignedAt) {
      return { success: false, message: "A driver must be matched before the ride can complete." };
    }
    if (Date.now() < ride.assignedAt + 10000) {
      return { success: false, message: "The ride is still in progress." };
    }

    if (ride.status !== 18) {
      ride.status = 18;
      ride.completedAt = Date.now();
      state.notifications.unshift({
        id: `ride-completed-${ride._id}`,
        title: "Ride complete",
        body: "Your local ride has been added to ride history. No payment was processed.",
        createdAt: ride.completedAt,
        read: false,
        rideId: ride._id,
      });
      writeState(state);
    }

    return {
      success: true,
      message: "The local ride is complete.",
      data: { ...currentRide(ride), rideId: ride._id, demo: true },
    };
  },

  markNotificationRead(notificationId: string): void {
    const state = readState();
    state.notifications = state.notifications.map((item) =>
      item.id === notificationId ? { ...item, read: true } : item
    );
    writeState(state);
  },

  addWalletTransaction(type: "credit" | "debit", amount: number, description: string): void {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("Demo wallet amount must be greater than zero.");
    }
    const state = readState();
    if (type === "debit" && amount > state.walletBalance) {
      throw new Error("Demo wallet balance is too low for this transaction.");
    }
    state.walletBalance += type === "credit" ? amount : -amount;
    state.profile.wallet_balance = state.walletBalance;
    state.transactions.unshift({
      id: `tx-${Date.now()}`,
      type,
      amount,
      description,
      createdAt: Date.now(),
      demo: true,
    });
    writeState(state);
  },

  setScenario(scenario: SimulationScenario): void {
    storage.set(SCENARIO_KEY, scenario);
  },

  setLatency(milliseconds: number): void {
    if (!Number.isFinite(milliseconds) || milliseconds < 0 || milliseconds > 10000) {
      throw new Error("Simulation latency must be between 0 and 10000 milliseconds.");
    }
    storage.set(LATENCY_KEY, milliseconds);
  },

  reset(): void {
    storage.delete(STORAGE_KEY);
    storage.delete(SCENARIO_KEY);
  },

  async request(method: HttpMethod, rawUrl: string, payload: any = {}): Promise<any> {
    const latency = storage.getNumber(LATENCY_KEY) ?? DEFAULT_LATENCY_MS;
    await wait(latency);
    const scenario = (storage.getString(SCENARIO_KEY) || "normal") as SimulationScenario;
    if (scenario === "network-error") {
      throw new Error("LASO demo scenario: simulated local service unavailable.");
    }

    const url = normalizeUrl(rawUrl);
    const requestData = normalizePayload(payload);
    const state = readState();

    if (url.startsWith("consumer/history")) {
      return getRideHistory(state);
    }

    if (method === "GET") {
      if (url === "provider/vehicles/get-request-type") {
        return [
          { id: 10, name: "Daily Ride", image: null },
          { id: 20, name: "Pool Ride", image: null },
          { id: 11, name: "Rental", image: null },
          { id: 12, name: "Outstation", image: null },
        ];
      }
      if (url === "consumer/active-region") {
        return {
          status: true,
          data: [{
            id: "laso-demo-region",
            name: "Worldwide demo area",
            status: {
              bound_type: "circle",
              bounds: JSON.stringify({ center: { latitude: 0, longitude: 0 }, radius: 21000000 }),
            },
          }],
        };
      }
      if (url === "consumer/get-vehicle-segment") return { status: true, data: VEHICLES };
      if (url.startsWith("consumer/get-support-reasons/")) {
        const type = url.split("/").pop() || "1";
        return { status: true, data: (supportReasons as Record<string, any>)[type] || supportReasons["3"] };
      }
      if (url === "consumer/profile") return { status: true, data: state.profile };
      if (url === "consumer/get-promocode") {
        return { status: true, data: [{ id: "LASO10", code: "LASO10", name: "LASO10", discount: 10, discount_type: 2, description: "10% off your demo ride" }] };
      }
      const rideId = url.match(/^ride\/([^/]+)$/)?.[1];
      if (rideId) {
        const ride = state.rides.find((entry) => entry._id === rideId);
        if (!ride) return { success: false, message: "Demo ride not found." };
        const updatedRide = currentRide(ride);
        if (updatedRide.status !== ride.status) {
          ride.status = updatedRide.status;
          if (ride.status === 18 && ride.payment_type === "wallet" && !ride.review?.walletSettled) {
            const amount = Number(ride.fareEstimate.estimated_total_fare) || 0;
            if (state.walletBalance >= amount) {
              state.walletBalance -= amount;
              state.profile.wallet_balance = state.walletBalance;
              state.transactions.unshift({
                id: `ride-payment-${ride._id}`,
                type: "debit",
                amount,
                description: "Demo ride payment",
                createdAt: Date.now(),
                demo: true,
              });
              ride.review = { ...(ride.review || {}), walletSettled: true };
            } else {
              ride.payment_type = "cash";
              state.notifications.unshift({
                id: `wallet-low-${ride._id}`,
                title: "Demo wallet balance too low",
                body: "This demo trip is marked as cash; no payment was collected.",
                createdAt: Date.now(),
                read: false,
              });
            }
          }
          writeState(state);
        }
        return { success: true, rideDetails: updatedRide };
      }
    }

    if (url === "consumer/get-geocode" && method === "POST") {
      if (String(requestData.action || "").toLowerCase() === "direction") {
        const origin = parseCoordinates(requestData.origin);
        const destination = parseCoordinates(requestData.destination);
        const distanceKm = Math.max(1.2, haversineKm(origin, destination) * 1.35);
        const minutes = Math.max(5, Math.round(distanceKm * 3.2));
        const points: Array<[number, number]> = [origin, destination];
        return {
          status: true,
          data: { routes: [{ overview_polyline: { points: encodePolyline(points) }, legs: [{ distance: { text: `${distanceKm.toFixed(1)} km`, value: distanceKm * 1000 }, duration: { text: `${minutes} mins`, value: minutes * 60 } }] }] },
        };
      }
      if (String(requestData.action || "").toLowerCase() === "autocomplete") {
        return { status: true, data: searchPlaces(requestData.address || requestData.input || "") };
      }
      const query = requestData.place_id
        ? searchPlaces(requestData.place_id.replace(/^laso-place-/, "").replace(/-\d+$/, "").replace(/-/g, " "))[0]
        : null;
      const location = parseCoordinates(requestData.latlang || requestData.latlng);
      const result = query
        ? placeDetails(query)
        : {
            formatted_address: `Near ${location[0].toFixed(4)}, ${location[1].toFixed(4)}, Jaipur, Rajasthan · Demo location`,
            geometry: { location: { lat: location[0] || DEFAULT_CENTER.latitude, lng: location[1] || DEFAULT_CENTER.longitude } },
            address_components: [
              { long_name: "Jaipur", short_name: "Jaipur", types: ["locality", "administrative_area_level_2"] },
              { long_name: "Rajasthan", short_name: "RJ", types: ["administrative_area_level_1"] },
            ],
          };
      return { status: true, data: [result], results: [result] };
    }

    if (method === "POST") {
      if (url === "consumer/check-version") {
        throw new Error("Remote version checks are removed from LASO simulation.");
      }
      if (url === "ride/getnearbydrivers") {
        const source: [number, number] = [requestData.source?.latitude || DEFAULT_CENTER.latitude, requestData.source?.longitude || DEFAULT_CENTER.longitude];
        const requestType = Number(requestData.request_type) || 10;
        return {
          success: true,
          drivers: scenario === "no-drivers" ? [] : mockDrivers(source, requestType),
          fare_estimates: fareEstimates(
            source,
            [requestData.destination?.latitude || source[0] + 0.02, requestData.destination?.longitude || source[1] + 0.02],
            requestType,
          ),
          demo: true,
        };
      }
      if (url === "ride/requestride") {
        if (scenario === "no-drivers") return { success: false, message: "No demo drivers are available. Retry or choose a different pickup." };
        const requestType = Number(requestData.request_type) || 10;
        const segment = VEHICLES.find((item) => item.segment_id === requestData.cab_id);
        if (!segment || !segment.request_type.includes(requestType)) {
          return { success: false, message: "The selected vehicle is not available for this ride category." };
        }
        const id = `LASO-DEMO-${Date.now().toString(36).toUpperCase()}`;
        const sourceCoordinates = requestData.source?.coordinates || [DEFAULT_CENTER.latitude, DEFAULT_CENTER.longitude];
        const destinationCoordinates = requestData.destination?.coordinates || [DEFAULT_CENTER.latitude + 0.02, DEFAULT_CENTER.longitude + 0.02];
        const distance = Math.max(1.2, haversineKm(sourceCoordinates, destinationCoordinates) * 1.35);
        const fare = Math.round(segment.baseFare + distance * segment.perKm);
        const ride: SimulationRide = {
          _id: id,
          userId: "LASO-DEMO-USER",
          driver_info: {},
          source: { type: "Point", coordinates: sourceCoordinates, address: requestData.source?.address || "Demo pickup" },
          destination: { type: "Point", coordinates: destinationCoordinates, address: requestData.destination?.address || "Demo destination" },
          cabType: segment.taxiname,
          vehicleSegmentId: segment.segment_id,
          request_type: requestType,
          status: 12,
          driverAssignmentDeadlineAt: Date.now() + 15000,
          payment_type: requestData.payment_type || "cash",
          fareEstimate: { estimated_total_fare: fare, estimated_total_distance: `${distance.toFixed(1)} km`, estimated_total_time: `${Math.round(distance * 3.2)} mins` },
          otp: "4826",
          poolGroup: null,
          headerInfo: "Finding a driver · no payment processed",
          createdAt: Date.now(),
        };
        state.rides.push(ride);
        state.notifications.unshift({ id: `ride-${id}`, title: "Ride request received", body: "A driver is being matched for your ride.", createdAt: Date.now(), read: false, rideId: id });
        writeState(state);
        return {
          success: true,
          message: "Demo ride requested",
          data: { ...currentRide(ride), rideId: id, demo: true },
          demo: true,
        };
      }
      if (url === "ride/cancelride") {
        const rideId = requestData.rideId || requestData.ride_id || requestData._id;
        const ride = state.rides.find((entry) => entry._id === rideId);
        if (ride) {
          ride.status = 10;
          ride.cancellationReason = requestData.reason || requestData.reasonText || "Rider cancelled demo ride";
          writeState(state);
        }
        return { success: !!ride, message: "Demo ride cancelled", status: 10, demo: true };
      }
      if (url === "ride/checkcouponstatus") {
        const valid = String(requestData.coupon_id || "").toUpperCase().includes("LASO");
        return { valid, discount: 10, discount_type: 2, message: valid ? "Demo discount applied" : "Enter a LASO demo coupon." };
      }
      if (url === "ride/estimatedestinationchange") {
        const source = requestData.source?.coordinates || [DEFAULT_CENTER.latitude, DEFAULT_CENTER.longitude];
        const destination = requestData.destination?.coordinates || [DEFAULT_CENTER.latitude + 0.02, DEFAULT_CENTER.longitude + 0.02];
        const estimate = fareEstimates(source, destination)[2] || fareEstimates(source, destination)[0];
        return { success: true, data: estimate, demo: true };
      }
      if (url === "ride/destinationchange") {
        const ride = state.rides.find((entry) => entry._id === (requestData.rideId || requestData.ride_id));
        if (!ride) return { success: false, message: "Demo ride not found." };
        ride.destination = requestData.destination || ride.destination;
        writeState(state);
        return { success: true, message: "Demo destination updated", data: currentRide(ride), demo: true };
      }
      if (url === "consumer/profile") {
        state.profile = { ...state.profile, ...requestData, updatedAt: Date.now() };
        writeState(state);
        return { status: true, message: "Demo profile saved locally", data: state.profile, demo: true };
      }
      if (url === "consumer/review-ride") {
        const ride = state.rides.find((entry) => entry._id === (requestData.rideId || requestData.ride_id));
        if (ride) ride.review = { rating: requestData.rating, review: requestData.review || requestData.comment, createdAt: Date.now() };
        writeState(state);
        return { status: true, message: "Demo rating saved locally", data: ride?.review || requestData, demo: true };
      }
      if (url === "consumer/create-support-request") {
        const item = { id: `support-${Date.now()}`, ...requestData, status: "received", createdAt: Date.now(), demo: true };
        state.supportRequests.unshift(item);
        writeState(state);
        return { status: true, message: "Demo support request saved on this device", data: item, demo: true };
      }
      if (url === "driver/ride-otp-verify") {
        const ride = state.rides.find((entry) => entry._id === (requestData.rideId || requestData.ride_id));
        const status = ride ? currentRide(ride).status : null;
        const valid = !!ride
          && status === 15
          && String(requestData.otp || requestData.ride_otp || "") === ride.otp;
        if (ride && status === 15) ride.status = 15;
        if (valid && ride) {
          ride.status = 16;
          ride.startedAt = Date.now();
        }
        writeState(state);
        const message = valid
          ? "Demo trip started"
          : status !== 15
            ? "The demo driver has not arrived yet."
            : "Demo trip OTP did not match.";
        return { success: valid, message, data: ride ? currentRide(ride) : null, demo: true };
      }
      if (url === "driver/updateonlinestatus") return { success: true, data: { online: !!requestData.status }, demo: true };
    }

    throw new Error(`LASO simulation has no local handler for ${method} ${rawUrl}. No network request was made.`);
  },
};

function parseCoordinates(value: unknown): [number, number] {
  if (typeof value !== "string") return [DEFAULT_CENTER.latitude, DEFAULT_CENTER.longitude];
  const [latitude, longitude] = value.split(",").map(Number);
  return Number.isFinite(latitude) && Number.isFinite(longitude)
    ? [latitude, longitude]
    : [DEFAULT_CENTER.latitude, DEFAULT_CENTER.longitude];
}

function normalizePayload(payload: any): Record<string, any> {
  if (!payload || typeof payload !== "object") return {};
  if (Array.isArray(payload._parts)) {
    return payload._parts.reduce((result: Record<string, any>, part: [string, any]) => {
      result[part[0]] = part[1];
      return result;
    }, {});
  }
  return payload;
}
