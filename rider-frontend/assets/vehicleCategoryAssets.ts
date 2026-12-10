import { IMAGES } from "./images";

type VehicleImage = typeof IMAGES.BIKE;

const categoryImages: Record<string, VehicleImage> = {
  bike: IMAGES.BIKE,
  scooter: IMAGES.BIKE,
  auto: IMAGES.AUTO,
  "three wheeler": IMAGES.AUTO,
  mini: IMAGES.CAB,
  hatchback: IMAGES.CAB,
  sedan: IMAGES.DAILY_RIDE,
  daily: IMAGES.DAILY_RIDE,
  "daily ride": IMAGES.DAILY_RIDE,
  pool: IMAGES.POOL_RIDE,
  "pool ride": IMAGES.POOL_RIDE,
  rental: IMAGES.RENTAL_RIDE,
  outstation: IMAGES.OUTSTATION_RIDE,
  suv: IMAGES.OUTSTATION_RIDE,
  "one way": IMAGES.ONEWAY_RIDE,
  oneway: IMAGES.ONEWAY_RIDE,
  corporate: IMAGES.CORPORATE_RIDE,
  parcel: IMAGES.PARCEL_RIDE,
  delivery: IMAGES.PARCEL_RIDE,
};

export const getVehicleCategoryAsset = (
  identifier?: string | number | null,
  displayName?: string | null,
): VehicleImage => {
  const id = String(identifier ?? "").trim().toLowerCase();
  const text = `${id} ${displayName ?? ""}`.toLowerCase().replace(/[-_]+/g, " ").trim();

  if (/\b(parcel|delivery|logistics)\b/.test(text)) return categoryImages.parcel;
  if (/\bcorporate\b/.test(text)) return categoryImages.corporate;
  if (/\b(one way|oneway)\b/.test(text)) return categoryImages["one way"];
  if (id === "12" || /\b(outstation|intercity|suv)\b/.test(text)) return categoryImages.outstation;
  if (id === "11" || /\brental\b/.test(text)) return categoryImages.rental;
  if (id === "20" || /\bpool\b/.test(text)) return categoryImages.pool;
  if (id === "10" || /\b(daily|sedan|standard)\b/.test(text)) return categoryImages.daily;
  if (/\b(bike|motorcycle|scooter)\b/.test(text)) return categoryImages.bike;
  if (/\b(auto|three wheeler|tuk tuk)\b/.test(text)) return categoryImages.auto;
  if (/\b(mini|hatchback)\b/.test(text)) return categoryImages.mini;
  return IMAGES.DAILY_RIDE;
};
