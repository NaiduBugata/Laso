export type ParcelVehicleType =
  | "bike"
  | "auto"
  | "mini_car"
  | "sedan"
  | "suv"
  | "cargo_van"
  | "mini_truck"
  | "truck";

export type ParcelSize = "small" | "medium" | "large" | "extra_large";

export interface ParcelVehicleDimensionsCm {
  length: number;
  width: number;
  height: number;
}

export interface ParcelVehicleCapacity {
  name: string;
  maxWeightKg: number;
  maxQuantity: number;
  dimensionsCm: ParcelVehicleDimensionsCm;
  maxCargoVolumeCm3: number;
  maxParcelSize: ParcelSize;
  internationalEligible: boolean;
}

export const PARCEL_SIZE_RANK: Record<ParcelSize, number> = {
  small: 0,
  medium: 1,
  large: 2,
  extra_large: 3,
};

export const PARCEL_SIZE_DIMENSIONS_CM: Record<
  ParcelSize,
  ParcelVehicleDimensionsCm
> = {
  small: { length: 40, width: 30, height: 30 },
  medium: { length: 60, width: 50, height: 50 },
  large: { length: 120, width: 80, height: 60 },
  extra_large: { length: 400, width: 200, height: 200 },
};

// Cargo-volume values are configurable local estimates, not certified vehicle capacities.
export const PARCEL_VEHICLE_CAPACITIES: Record<
  ParcelVehicleType,
  ParcelVehicleCapacity
> = {
  bike: {
    name: "Bike",
    maxWeightKg: 5,
    maxQuantity: 2,
    dimensionsCm: { length: 40, width: 30, height: 30 },
    maxCargoVolumeCm3: 80000,
    maxParcelSize: "small",
    internationalEligible: false,
  },
  auto: {
    name: "Auto",
    maxWeightKg: 30,
    maxQuantity: 5,
    dimensionsCm: { length: 60, width: 50, height: 50 },
    maxCargoVolumeCm3: 400000,
    maxParcelSize: "medium",
    internationalEligible: false,
  },
  mini_car: {
    name: "Mini Car",
    maxWeightKg: 50,
    maxQuantity: 8,
    dimensionsCm: { length: 80, width: 50, height: 50 },
    maxCargoVolumeCm3: 600000,
    maxParcelSize: "large",
    internationalEligible: false,
  },
  sedan: {
    name: "Sedan",
    maxWeightKg: 80,
    maxQuantity: 10,
    dimensionsCm: { length: 100, width: 60, height: 50 },
    maxCargoVolumeCm3: 800000,
    maxParcelSize: "large",
    internationalEligible: false,
  },
  suv: {
    name: "SUV",
    maxWeightKg: 150,
    maxQuantity: 15,
    dimensionsCm: { length: 120, width: 80, height: 60 },
    maxCargoVolumeCm3: 1800000,
    maxParcelSize: "large",
    internationalEligible: false,
  },
  cargo_van: {
    name: "Cargo Van",
    maxWeightKg: 500,
    maxQuantity: 25,
    dimensionsCm: { length: 180, width: 120, height: 120 },
    maxCargoVolumeCm3: 6000000,
    maxParcelSize: "extra_large",
    internationalEligible: true,
  },
  mini_truck: {
    name: "Mini Truck",
    maxWeightKg: 1000,
    maxQuantity: 50,
    dimensionsCm: { length: 240, width: 150, height: 150 },
    maxCargoVolumeCm3: 12000000,
    maxParcelSize: "extra_large",
    internationalEligible: true,
  },
  truck: {
    name: "Truck",
    maxWeightKg: 5000,
    maxQuantity: 100,
    dimensionsCm: { length: 400, width: 200, height: 200 },
    maxCargoVolumeCm3: 30000000,
    maxParcelSize: "extra_large",
    internationalEligible: true,
  },
};

export const PARCEL_DISTANCE_THRESHOLDS_KM = {
  localMaximum: 40,
  intercityMaximum: 300,
};

export const PARCEL_VEHICLE_ORDER: ParcelVehicleType[] = [
  "bike",
  "auto",
  "mini_car",
  "sedan",
  "suv",
  "cargo_van",
  "mini_truck",
  "truck",
];
