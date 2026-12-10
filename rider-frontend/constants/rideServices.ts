import type { MaterialCommunityIcons } from "@expo/vector-icons";
import type React from "react";
import { setSelectedSegment } from "@/redux/slice/RideSlice";
import { ScreenRouteNames } from "@/routes";

export type ExploreCategory = {
  id: string;
  label: string;
  translationKey: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  fallbackRideTypeId?: string;
  rideTypeTerms?: string[];
  segmentTerms?: string[];
};

export type ExploreGridItem =
  | ExploreCategory
  | { id: string; placeholder: true };

export const EXPLORE_RIDE_SERVICES: ExploreCategory[] = [
  {
    id: "daily",
    label: "Daily ride",
    translationKey: "dailyRide",
    icon: "car-outline",
    fallbackRideTypeId: "10",
    rideTypeTerms: ["daily"],
  },
  {
    id: "outstation",
    label: "Out station",
    translationKey: "outstation",
    icon: "bag-suitcase-outline",
    fallbackRideTypeId: "12",
    rideTypeTerms: ["outstation", "out station"],
  },
  {
    id: "pool",
    label: "Pool",
    translationKey: "pool",
    icon: "account-multiple-outline",
    fallbackRideTypeId: "20",
    rideTypeTerms: ["pool"],
  },
  {
    id: "bike",
    label: "Bike",
    translationKey: "bike",
    icon: "motorbike",
    fallbackRideTypeId: "10",
    segmentTerms: ["bike"],
  },
  {
    id: "auto",
    label: "Auto",
    translationKey: "auto",
    icon: "rickshaw",
    fallbackRideTypeId: "10",
    segmentTerms: ["auto"],
  },
  {
    id: "tempo-traveller",
    label: "Tempo traveller",
    translationKey: "tempoTraveller",
    icon: "van-passenger",
    fallbackRideTypeId: "10",
    segmentTerms: ["tempo", "traveller", "van"],
  },
  {
    id: "mini",
    label: "Mini",
    translationKey: "mini",
    icon: "car-hatchback",
    fallbackRideTypeId: "10",
    segmentTerms: ["mini"],
  },
  {
    id: "rental",
    label: "Rental",
    translationKey: "rental",
    icon: "clock-outline",
    fallbackRideTypeId: "11",
    rideTypeTerms: ["rental"],
  },
  {
    id: "corporate",
    label: "Corporate",
    translationKey: "corporate",
    icon: "briefcase-outline",
    fallbackRideTypeId: "10",
    rideTypeTerms: ["corporate"],
    segmentTerms: ["corporate"],
  },
];

export const PARCEL_SERVICE_CATEGORY: ExploreCategory = {
  id: "parcel",
  label: "Parcel & Logistics",
  translationKey: "parcelLogistics",
  icon: "package-variant",
};

export const EXPLORE_CATEGORIES: ExploreCategory[] = [
  ...EXPLORE_RIDE_SERVICES,
  PARCEL_SERVICE_CATEGORY,
];

export const EXPLORE_GRID_ITEMS: ExploreGridItem[] = [
  ...EXPLORE_RIDE_SERVICES,
  { id: "parcel-spacer-left", placeholder: true },
  PARCEL_SERVICE_CATEGORY,
  { id: "parcel-spacer-right", placeholder: true },
];

export function resolveExploreBookingParams(
  category: ExploreCategory,
  rideTypes: unknown,
  vehicleSegments: unknown,
): { rideType_id: string; segment_id?: string } {
  const safeRideTypes = Array.isArray(rideTypes) ? rideTypes : [];
  const safeSegments = Array.isArray(vehicleSegments) ? vehicleSegments : [];

  const matchedRideType = safeRideTypes.find((item: any) =>
    category.rideTypeTerms?.some((term) =>
      String(item?.name || "").toLowerCase().includes(term),
    ),
  );
  const matchedSegment = category.segmentTerms
    ? safeSegments.find((item: any) =>
        category.segmentTerms?.some((term) =>
          `${item?.name || ""} ${item?.taxiname || ""}`
            .toLowerCase()
            .includes(term),
        ),
      )
    : undefined;

  const rideTypeId =
    matchedRideType?.id ??
    matchedRideType?.rideType_id ??
    matchedRideType?._id ??
    category.fallbackRideTypeId ??
    "10";
  const segmentId =
    matchedSegment?.segment_id ?? matchedSegment?.id ?? matchedSegment?._id;

  return {
    rideType_id: String(rideTypeId),
    segment_id:
      segmentId === undefined || segmentId === null ? undefined : String(segmentId),
  };
}

export function openExploreService({
  category,
  dispatch,
  navigation,
  rideTypes,
  vehicleSegments,
}: {
  category: ExploreCategory;
  dispatch: (action: any) => void;
  navigation: { getParent?: () => any; navigate: (...args: any[]) => void };
  rideTypes: unknown;
  vehicleSegments: unknown;
}) {
  const targetNav = navigation.getParent?.() ?? navigation;
  if (category.id === "parcel") {
    targetNav.navigate(ScreenRouteNames.PARCEL_LOGISTICS_SCREEN);
    return;
  }

  const { rideType_id, segment_id } = resolveExploreBookingParams(
    category,
    rideTypes,
    vehicleSegments,
  );
  dispatch(setSelectedSegment({ selectedSegment: segment_id ?? null }));
  targetNav.navigate(ScreenRouteNames.RIDE_SEARCH, {
    rideType_id,
    segment_id,
  });
}
