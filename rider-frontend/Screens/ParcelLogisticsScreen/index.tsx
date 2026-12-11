import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { useSelector } from "react-redux";
import {
  fetchSavedPlaces,
  SavedPlaceItem,
  savedPlaceToMapLocation,
} from "@/src/services/savedPlacesService";
import { RootState } from "@/redux/store";
import HeaderWithBack from "@/components/Header/HeaderWithBack";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Colors } from "@/constants";
import {
  assessParcelVehicleCapacity,
  calculateParcelShipmentTotals,
  calculateParcelFareBreakdown,
  classifyParcelDelivery,
  getParcelCountryCode,
  LocalParcelDelivery,
  LocalSimulationService,
  ParcelDeliveryScope,
  ParcelShipmentEntry,
  ParcelVehicleType,
  recommendParcelVehicle,
} from "@/src/services/simulation/LocalSimulationService";
import {
  PARCEL_SIZE_DIMENSIONS_CM,
  PARCEL_VEHICLE_CAPACITIES,
  PARCEL_VEHICLE_ORDER,
  type ParcelSize,
} from "@/src/services/simulation/parcelVehicleConfig";
import {
  getDeviceLocation,
} from "@/src/services/maps/locationService";
import { MapLocation } from "@/src/services/maps/mapTypes";
import { ScreenRouteNames } from "@/routes";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth } from "@/utils/scalingUtils";
import { useAppTheme } from "@/hooks/useAppTheme";
import InternationalPhoneInput from "@/components/InternationalPhoneInput";
import { getReq, postReq } from "@/config/apiService";
import { SocketService } from "@/src/services/socket/SocketService";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import { formatZoneMoney, toMajorUnits } from "@/utils/money";
import {
  DEFAULT_COUNTRY_ISO2,
  splitPhoneNumberForInput,
  validateMobileNumber,
} from "@/src/services/phone/countryPhoneService";

type ParcelStep = "form" | "details" | "searching" | "no-driver" | "driver_assigned" | "picked_up" | "in_transit" | "delivered" | "cancelled";

const getStepForParcel = (parcel: LocalParcelDelivery): ParcelStep => {
  const s = String(parcel.status || "searching");
  if (s === "created" || s === "searching") return "searching";
  if (s === "matched") return "driver_assigned";
  return s as ParcelStep;
};

const mapBackendParcelToUi = (b: any): LocalParcelDelivery & { pickupOtp?: string; deliveryOtp?: string; currencyCode?: string } => {
  const currencyCode = String(b.currencyCode || "BTN");
  const fb = b.fareBreakdown || {};
  const entries = Array.isArray(b.shipmentEntries)
    ? b.shipmentEntries.map((e: any, idx: number) => ({
        id: String(e.id || `entry-${idx}`),
        category: String(e.label || "Parcel").split(" · ")[0] || "Parcel",
        description: String(e.label || ""),
        quantity: Number(e.quantity || 1),
        weightPerParcelKg: Number(e.weightKg || 1),
        size: (e.size || "small") as ParcelSize,
        dimensionsCm: {
          length: Number(e.lengthCm || 20),
          width: Number(e.widthCm || 15),
          height: Number(e.heightCm || 10),
        },
        specialHandlingInstructions: "",
      }))
    : [];

  return {
    id: String(b.id || b._id || b.publicId),
    userId: String(b.userId || ""),
    status: (b.status || "searching") as LocalParcelDelivery["status"],
    createdAt: b.createdAt ? new Date(b.createdAt).getTime() : Date.now(),
    driverAssignmentDeadlineAt: Date.now() + 15000,
    senderName: String(b.senderName || ""),
    senderMobile: String(b.senderPhoneE164 || ""),
    senderCountryCode: "",
    senderCountryIso2: "BT",
    recipientName: String(b.recipientName || ""),
    recipientMobile: String(b.recipientPhoneE164 || ""),
    recipientCountryCode: "",
    recipientCountryIso2: "BT",
    pickup: {
      address: String(b.pickup?.address || ""),
      latitude: Number(b.pickup?.latitude || 0),
      longitude: Number(b.pickup?.longitude || 0),
    },
    destination: {
      address: String(b.destination?.address || ""),
      latitude: Number(b.destination?.latitude || 0),
      longitude: Number(b.destination?.longitude || 0),
    },
    category: entries.map((e: any) => e.category).join(", ") || "Parcel",
    description: entries.map((e: any) => e.description).join("; "),
    instructions: String(b.specialHandling || ""),
    weightKg: Number(b.totalWeightKg || 0),
    quantity: Number(b.quantity || 1),
    totalVolumeCm3: Number(b.totalVolumeCm3 || 0),
    dimensionsCm: entries[0]?.dimensionsCm || { length: 20, width: 15, height: 10 },
    shipmentEntries: entries,
    customsInformation: b.customsInformation || "",
    idempotencyKey: b.publicId || String(b.id || ""),
    pickupCountryCode: "BT",
    destinationCountryCode: "BT",
    deliveryScope: (b.distanceScope || "local") as ParcelDeliveryScope,
    vehicleType: (b.vehicleType || "bike") as ParcelVehicleType,
    vehicleSegmentId: String(b.vehicleCategorySlug || b.vehicleType || "bike"),
    vehicleName: PARCEL_VEHICLE_CAPACITIES[(b.vehicleType as ParcelVehicleType) || "bike"]?.name || String(b.vehicleType || "Bike"),
    paymentMethod: (b.paymentMethod === "wallet" ? "wallet" : "cash"),
    estimatedCharge: toMajorUnits(Number(b.totalFareMinor || 0), currencyCode),
    estimatedDeliveryMinutes: Math.max(15, Math.round(Number(fb.distanceKm || 5) * 4)),
    fareBreakdown: {
      baseCharge: toMajorUnits(Number(fb.baseMinor || 0), currencyCode),
      vehicleCharge: toMajorUnits(Number(fb.vehicleMinor || 0), currencyCode),
      distanceCharge: toMajorUnits(Number(fb.distanceMinor || 0), currencyCode),
      weightCharge: toMajorUnits(Number(fb.weightMinor || 0), currencyCode),
      additionalItemCharge: 0,
      volumeCharge: toMajorUnits(Number(fb.volumeMinor || 0), currencyCode),
      distanceScopeSurcharge: 0,
      internationalSurcharge: toMajorUnits(Number(fb.internationalMinor || 0), currencyCode),
      distanceKm: Number(fb.distanceKm || 0),
      total: toMajorUnits(Number(b.totalFareMinor || 0), currencyCode),
    },
    pickupOtp: b.pickupOtp,
    deliveryOtp: b.deliveryOtp,
    statusHistory: Array.isArray(b.statusHistory) ? b.statusHistory : [],
    driver_info: b.driver
      ? {
          _id: String(b.driver._id || b.driverId || ""),
          name: String(b.driver.fullName || b.driver.name || "Courier"),
          avatarInitials: String(b.driver.fullName || "C")
            .split(/\s+/)
            .map((w: string) => w[0])
            .join("")
            .slice(0, 2)
            .toUpperCase(),
          mobile: String(b.driver.phoneE164 || ""),
          rating: Number(b.driver.ratingAverage || 5),
        }
      : undefined,
    currencyCode,
  };
};

const PARCEL_CATEGORIES = [
  "Documents",
  "Food",
  "Clothing",
  "Electronics",
  "Household Items",
  "Commercial Goods",
  "Others",
] as const;
const PARCEL_SIZES: ParcelSize[] = [
  "small",
  "medium",
  "large",
  "extra_large",
];
type IoniconName = keyof typeof Ionicons.glyphMap;
const VEHICLE_ICON_NAMES: Record<ParcelVehicleType, IoniconName> = {
  bike: "bicycle-outline",
  auto: "bus-outline",
  mini_car: "car-sport-outline",
  sedan: "car-sport-outline",
  suv: "car-sport-outline",
  cargo_van: "bus-outline",
  mini_truck: "cube-outline",
  truck: "cube-outline",
};

const vehicleIconForType = (vehicleType: ParcelVehicleType): IoniconName =>
  VEHICLE_ICON_NAMES[vehicleType];

interface ParcelEntryDraft {
  id: string;
  category: string;
  description: string;
  quantity: string;
  weightPerParcelKg: string;
  size: ParcelSize | "";
  dimensionsCm: { length: string; width: string; height: string };
  specialHandlingInstructions: string;
}

const createParcelDraft = (): ParcelEntryDraft => ({
  id: `parcel-entry-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
  category: "",
  description: "",
  quantity: "",
  weightPerParcelKg: "",
  size: "",
  dimensionsCm: { length: "", width: "", height: "" },
  specialHandlingInstructions: "",
});

const parseParcelDrafts = (
  drafts: ParcelEntryDraft[],
): ParcelShipmentEntry[] | null => {
  if (
    drafts.length === 0 ||
    drafts.some(
      (draft) =>
        !draft.category ||
        !draft.description.trim() ||
        !draft.quantity.trim() ||
        !draft.weightPerParcelKg.trim() ||
        !draft.size ||
        !draft.dimensionsCm.length.trim() ||
        !draft.dimensionsCm.width.trim() ||
        !draft.dimensionsCm.height.trim(),
    )
  ) {
    return null;
  }
  const entries = drafts.map((draft) => ({
    id: draft.id,
    category: draft.category,
    description: draft.description.trim(),
    quantity: Number(draft.quantity),
    weightPerParcelKg: Number(draft.weightPerParcelKg),
    size: draft.size as ParcelSize,
    dimensionsCm: {
      length: Number(draft.dimensionsCm.length),
      width: Number(draft.dimensionsCm.width),
      height: Number(draft.dimensionsCm.height),
    },
    specialHandlingInstructions: draft.specialHandlingInstructions.trim(),
  }));
  if (
    entries.some(
      (entry) =>
        !Number.isInteger(entry.quantity) ||
        entry.quantity < 1 ||
        !Number.isFinite(entry.weightPerParcelKg) ||
        entry.weightPerParcelKg <= 0 ||
        Object.values(entry.dimensionsCm).some(
          (dimension) => !Number.isFinite(dimension) || dimension <= 0,
        ) ||
        entry.dimensionsCm.length >
          PARCEL_SIZE_DIMENSIONS_CM[entry.size].length ||
        entry.dimensionsCm.width >
          PARCEL_SIZE_DIMENSIONS_CM[entry.size].width ||
        entry.dimensionsCm.height >
          PARCEL_SIZE_DIMENSIONS_CM[entry.size].height,
    )
  ) {
    return null;
  }
  return entries;
};

const createIdempotencyKey = () =>
  `parcel-request-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

type ParcelInputColors = Pick<
  ReturnType<typeof useAppTheme>["colors"],
  "text" | "border" | "surfaceSecondary" | "secondary_gray"
>;

const ParcelInput = ({
  label,
  value,
  onChangeText,
  keyboardType,
  multiline,
  colors,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: "default" | "phone-pad" | "decimal-pad";
  multiline?: boolean;
  colors: ParcelInputColors;
}) => (
  <TextInput
    value={value}
    onChangeText={onChangeText}
    placeholder={label}
    placeholderTextColor={colors.secondary_gray}
    keyboardType={keyboardType}
    multiline={multiline}
    style={[
      styles.input,
      multiline && styles.multiline,
      {
        color: colors.text,
        borderColor: colors.border,
        backgroundColor: colors.surfaceSecondary,
      },
    ]}
  />
);

const ParcelLogisticsScreen = () => {
  const navigation = useNavigation<any>();
  const { params } = useRoute<any>();
  const { colors } = useAppTheme();
  const { userData } = useSelector((state: RootState) => state.auth);
  const initialSnapshot = LASO_SIMULATION_MODE
    ? LocalSimulationService.getSnapshot()
    : { profile: {} as any, parcels: [] };
  const rawSenderPhone =
    userData?.normalizedMobileNumber ||
    userData?.mobile ||
    initialSnapshot.profile.normalizedMobileNumber ||
    initialSnapshot.profile.mobile ||
    "";
  const storedCountryCode =
    userData?.countryCode ||
    initialSnapshot.profile.countryCode ||
    "";
  const senderPhoneValue = String(rawSenderPhone);
  const storedSenderPhone =
    senderPhoneValue.startsWith("+") ||
    !storedCountryCode ||
    senderPhoneValue.replace(/\D/g, "").startsWith(storedCountryCode.replace(/\D/g, ""))
      ? senderPhoneValue
      : `${storedCountryCode}${senderPhoneValue}`;
  const storedSenderCountry =
    userData?.countryIso2 ||
    initialSnapshot.profile.countryIso2 ||
    DEFAULT_COUNTRY_ISO2;
  const initialSenderPhone = splitPhoneNumberForInput(
    String(storedSenderPhone),
    String(storedSenderCountry),
  );
  const [pickup, setPickup] = useState<MapLocation | null>(null);
  const [destination, setDestination] = useState<MapLocation | null>(null);
  const [senderName, setSenderName] = useState(userData?.name || initialSnapshot.profile.name || "");
  const [senderCountryIso2, setSenderCountryIso2] = useState(initialSenderPhone.countryIso2);
  const [senderMobile, setSenderMobile] = useState(initialSenderPhone.nationalNumber);
  const [recipientName, setRecipientName] = useState("");
  const [recipientMobile, setRecipientMobile] = useState("");
  const [recipientCountryIso2, setRecipientCountryIso2] = useState(DEFAULT_COUNTRY_ISO2);
  const [parcelDrafts, setParcelDrafts] = useState<ParcelEntryDraft[]>([
    createParcelDraft(),
  ]);
  const [customsInformation, setCustomsInformation] = useState("");
  const [vehicleType, setVehicleType] = useState<ParcelVehicleType>("bike");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "wallet">("cash");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [favouritePlaces, setFavouritePlaces] = useState<SavedPlaceItem[]>([]);
  const [favouriteTarget, setFavouriteTarget] = useState<"pickup" | "destination">("destination");
  const [parcel, setParcel] = useState<LocalParcelDelivery | null>(null);

  useFocusEffect(
    React.useCallback(() => {
      let active = true;
      void fetchSavedPlaces().then((items) => {
        if (active) setFavouritePlaces(items);
      });
      return () => {
        active = false;
      };
    }, []),
  );
  const [step, setStep] = useState<ParcelStep>("form");
  const [secondsRemaining, setSecondsRemaining] = useState(15);
  const [locationMessage, setLocationMessage] = useState("");
  const [matchingMessage, setMatchingMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const allocationAttempted = useRef<string | null>(null);
  const creationInProgress = useRef(false);
  const vehicleManuallySelected = useRef(false);
  const idempotencyKey = useRef(createIdempotencyKey());
  const pickupCountryCode = getParcelCountryCode(pickup?.country, pickup?.address);
  const destinationCountryCode = getParcelCountryCode(destination?.country, destination?.address);
  const deliveryScope: ParcelDeliveryScope | null =
    pickup && destination && pickupCountryCode && destinationCountryCode
      ? classifyParcelDelivery(
          pickup,
          destination,
          pickupCountryCode,
          destinationCountryCode,
        )
      : null;
  const shipmentEntries = parseParcelDrafts(parcelDrafts);
  const shipmentTotals = shipmentEntries
    ? calculateParcelShipmentTotals(shipmentEntries)
    : null;
  const recommendedVehicle =
    shipmentEntries && deliveryScope
      ? recommendParcelVehicle(shipmentEntries, deliveryScope)
      : null;
  const vehicleOptions = PARCEL_VEHICLE_ORDER.map((type) => ({
    type,
    capacity: PARCEL_VEHICLE_CAPACITIES[type],
    assessment:
      shipmentEntries && deliveryScope
        ? assessParcelVehicleCapacity(type, shipmentEntries, deliveryScope)
        : null,
  }));
  const selectedVehicleEligible = vehicleOptions.some(
    ({ type, assessment }) =>
      type === vehicleType && assessment?.eligible === true,
  );

  useEffect(() => {
    if (!LASO_SIMULATION_MODE) {
      let active = true;
      const url = params?.parcelId ? `parcels/${params.parcelId}` : "parcels";
      void getReq({ url })
        .then((res) => {
          if (!active) return;
          const raw = Array.isArray(res)
            ? res.find((item: any) => item.status !== "delivered" && item.status !== "cancelled")
            : res;
          if (raw) {
            const mapped = mapBackendParcelToUi(raw);
            setParcel(mapped);
            setStep(getStepForParcel(mapped));
            setPickup({ ...mapped.pickup, source: "saved" });
            setDestination({ ...mapped.destination, source: "saved" });
          }
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }

    const stored = LocalSimulationService.getSnapshot().parcels;
    const selected = params?.parcelId
      ? stored.find((item) => item.id === params.parcelId)
      : stored.find((item) => item.status !== "delivered" && item.status !== "cancelled");
    if (selected) {
      setParcel(selected);
      setStep(getStepForParcel(selected));
      setPickup({
        ...selected.pickup,
        source: "saved",
      });
      setDestination({
        ...selected.destination,
        source: "saved",
      });
    }
  }, [params?.parcelId]);

  useEffect(() => {
    if (pickup || params?.parcelId) return;
    let active = true;
    getDeviceLocation(true)
      .then((location) => {
        if (active) {
          setPickup(location);
          setLocationMessage("");
        }
      })
      .catch((error) => {
        if (active) {
          setLocationMessage(error instanceof Error ? error.message : "Current location is unavailable.");
        }
      });
    return () => {
      active = false;
    };
  }, [pickup, params?.parcelId]);

  useEffect(() => {
    if (!LASO_SIMULATION_MODE) {
      if (!parcel?.id || ["delivered", "cancelled", "failed", "returned"].includes(parcel.status)) return;
      const socket = SocketService.getInstance();
      const subId = socket.on("parcel:status", (payload: any) => {
        if (payload?.parcelId && String(payload.parcelId) !== String(parcel.id)) return;
        void getReq({ url: `parcels/${parcel.id}` })
          .then((res) => {
            if (!res) return;
            const mapped = mapBackendParcelToUi(res);
            setParcel(mapped);
            setStep(getStepForParcel(mapped));
          })
          .catch(() => {});
      });
      const poll = setInterval(() => {
        void getReq({ url: `parcels/${parcel.id}` })
          .then((res) => {
            if (!res) return;
            const mapped = mapBackendParcelToUi(res);
            setParcel(mapped);
            setStep(getStepForParcel(mapped));
          })
          .catch(() => {});
      }, 4000);
      return () => {
        clearInterval(poll);
        if (subId) socket.off(subId);
      };
    }

    if (!parcel || parcel.status !== "searching") return;
    const checkMatching = () => {
      const remaining = Math.max(0, Math.ceil((parcel.driverAssignmentDeadlineAt - Date.now()) / 1000));
      setSecondsRemaining(remaining);
      if (remaining > 0 || allocationAttempted.current === parcel.id) return;
      allocationAttempted.current = parcel.id;
      const result = LocalSimulationService.allocateParcelDriver(parcel.id);
      if (result.success && result.data) {
        setMatchingMessage("");
        setParcel(result.data);
        setStep("driver_assigned");
      } else if (result.message === "Driver matching is still in progress.") {
        allocationAttempted.current = null;
      } else {
        setMatchingMessage(result.message);
        setStep("no-driver");
      }
    };
    checkMatching();
    const timer = setInterval(checkMatching, 500);
    return () => clearInterval(timer);
  }, [parcel?.id, parcel?.status, parcel?.driverAssignmentDeadlineAt]);

  useEffect(() => {
    if (
      recommendedVehicle &&
      (!vehicleManuallySelected.current || !selectedVehicleEligible)
    ) {
      setVehicleType(recommendedVehicle);
    }
  }, [recommendedVehicle, selectedVehicleEligible]);

  useEffect(() => {
    if (!LASO_SIMULATION_MODE) return;
    if (!parcel || parcel.status !== "in_transit") return;
    const timer = setTimeout(() => {
      try {
        const updated = LocalSimulationService.transitionParcel(
          parcel.id,
          "delivered",
        );
        setParcel(updated);
        setStep(updated.status);
      } catch (error) {
        Alert.alert(
          "Delivery status not updated",
          error instanceof Error ? error.message : "Please try again.",
        );
      }
    }, 10000);
    return () => clearTimeout(timer);
  }, [parcel?.id, parcel?.status]);

  const openLocationPicker = (target: "pickup" | "destination") => {
    const selected = target === "pickup" ? pickup : destination;
    navigation.navigate(ScreenRouteNames.SELECT_ON_MAP, {
      isSourceActive: target === "pickup",
      latitude: selected?.latitude,
      longitude: selected?.longitude,
      address: selected?.address,
      onLocationSelect: (location: MapLocation) => {
        if (target === "pickup") setPickup(location);
        else setDestination(location);
        setLocationMessage("");
      },
    });
  };

  const useCurrentLocation = async () => {
    try {
      const location = await getDeviceLocation(true);
      setPickup(location);
      setLocationMessage("");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Current location is unavailable.";
      setLocationMessage(message);
      const permanentlyDenied = message.includes("permanently denied");
      Alert.alert(
        permanentlyDenied ? "Location access is off" : "Location unavailable",
        permanentlyDenied
          ? "Enable location access in Settings, or choose a pickup point manually."
          : "You can still choose a pickup point by searching the map or placing a pin.",
        permanentlyDenied
          ? [
              { text: "Not now", style: "cancel" },
              {
                text: "Open Settings",
                onPress: () => {
                  void Linking.openSettings().catch(() =>
                    Alert.alert("Settings unavailable", "Open LASO's permission settings from Android Settings.")
                  );
                },
              },
            ]
          : undefined,
      );
    }
  };

  const swapLocations = () => {
    setPickup(destination);
    setDestination(pickup);
  };

  const continueToDetails = () => {
    if (!pickup || !destination) {
      Alert.alert("Choose both locations", "Select a pickup point and a delivery destination on the map.");
      return;
    }
    if (!senderName.trim() || !senderMobile.trim() || !recipientName.trim() || !recipientMobile.trim()) {
      Alert.alert("Contact details needed", "Enter the sender and recipient names and mobile numbers.");
      return;
    }
    const senderPhone = validateMobileNumber(senderMobile, senderCountryIso2);
    const recipientPhone = validateMobileNumber(recipientMobile, recipientCountryIso2);
    if (!senderPhone.valid || !recipientPhone.valid) {
      Alert.alert(
        "Check the mobile numbers",
        "Enter valid mobile numbers for the selected countries.",
      );
      return;
    }
    if (!pickupCountryCode || !destinationCountryCode || !deliveryScope) {
      Alert.alert(
        "Check the selected locations",
        "The country for each map location could not be identified. Search for a location that includes its country.",
      );
      return;
    }
    vehicleManuallySelected.current = false;
    setVehicleType("bike");
    setStep("details");
  };

  const createDelivery = async () => {
    if (creationInProgress.current || !pickup || !destination) return;
    if (!acceptedTerms) {
      Alert.alert("Confirm delivery terms", "Please confirm that the parcel follows the delivery guidelines.");
      return;
    }
    if (!shipmentEntries) {
      Alert.alert(
        "Complete parcel details",
        "Enter a category, description, quantity, per-parcel weight, size, and dimensions for every parcel entry.",
      );
      return;
    }
    if (!pickupCountryCode || !destinationCountryCode || !deliveryScope) {
      Alert.alert("Check the locations", "The countries for both map locations are required.");
      return;
    }
    const capacity = assessParcelVehicleCapacity(
      vehicleType,
      shipmentEntries,
      deliveryScope,
    );
    if (!capacity.eligible) {
      Alert.alert(
        "Choose a suitable vehicle",
        capacity.messages.join(" ") ||
          "No available vehicle can accommodate this shipment.",
      );
      return;
    }
    if (!recommendedVehicle) {
      Alert.alert(
        "Service unavailable",
        "No configured vehicle can carry the complete shipment.",
      );
      return;
    }
    creationInProgress.current = true;
    setSubmitting(true);
    try {
      const senderPhone = validateMobileNumber(senderMobile, senderCountryIso2);
      const recipientPhone = validateMobileNumber(recipientMobile, recipientCountryIso2);
      if (!senderPhone.valid || !recipientPhone.valid) {
        Alert.alert(
          "Check the mobile numbers",
          "Enter valid mobile numbers for the selected countries.",
        );
        return;
      }
      if (!LASO_SIMULATION_MODE) {
        const backendEntries = shipmentEntries.map((entry) => ({
          label: `${entry.category} · ${entry.description}`.trim(),
          quantity: entry.quantity,
          weightKg: entry.weightPerParcelKg,
          size: entry.size,
          lengthCm: entry.dimensionsCm.length,
          widthCm: entry.dimensionsCm.width,
          heightCm: entry.dimensionsCm.height,
        }));
        const createdBackend = await postReq({
          url: "parcels",
          headers: { "Idempotency-Key": idempotencyKey.current },
          data: {
            pickupLatitude: pickup.latitude,
            pickupLongitude: pickup.longitude,
            pickupAddress: pickup.address,
            destinationLatitude: destination.latitude,
            destinationLongitude: destination.longitude,
            destinationAddress: destination.address,
            shipmentEntries: backendEntries,
            requestedVehicleType: vehicleType,
            vehicleType,
            isInternational: deliveryScope === "international",
            destinationCountryCode,
            senderName: senderName.trim(),
            senderPhone: senderPhone.e164,
            senderCountryCode: senderPhone.countryIso2,
            recipientName: recipientName.trim(),
            recipientPhone: recipientPhone.e164,
            recipientCountryCode: recipientPhone.countryIso2,
            paymentMethod,
            customsInformation: customsInformation.trim() || undefined,
          },
        });
        const mapped = mapBackendParcelToUi(createdBackend);
        setParcel(mapped);
        setStep("searching");
        return;
      }

      const created = LocalSimulationService.createParcelDelivery({
        senderName,
        senderMobile: senderPhone.e164,
        senderCountryCode: senderPhone.countryCode,
        senderCountryIso2: senderPhone.countryIso2,
        recipientName,
        recipientMobile: recipientPhone.e164,
        recipientCountryCode: recipientPhone.countryCode,
        recipientCountryIso2: recipientPhone.countryIso2,
        pickup: {
          address: pickup.address,
          latitude: pickup.latitude,
          longitude: pickup.longitude,
        },
        destination: {
          address: destination.address,
          latitude: destination.latitude,
          longitude: destination.longitude,
        },
        shipmentEntries,
        customsInformation,
        idempotencyKey: idempotencyKey.current,
        pickupCountryCode,
        destinationCountryCode,
        deliveryScope,
        vehicleType,
        paymentMethod,
      });
      allocationAttempted.current = null;
      setParcel(created);
      setStep("searching");
    } catch (error) {
      Alert.alert("Unable to save delivery", error instanceof Error ? error.message : "Please check your details.");
    } finally {
      creationInProgress.current = false;
      setSubmitting(false);
    }
  };

  const transition = (nextStatus: LocalParcelDelivery["status"]) => {
    if (!parcel) return;
    try {
      const updated = LocalSimulationService.transitionParcel(parcel.id, nextStatus);
      setParcel(updated);
      setStep(updated.status);
    } catch (error) {
      Alert.alert("Delivery not updated", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const cancelDelivery = () => {
    if (!parcel) return;
    Alert.alert("Cancel delivery?", "This will cancel your parcel shipment request.", [
      { text: "Keep Delivery", style: "cancel" },
      {
        text: "Cancel Delivery",
        style: "destructive",
        onPress: async () => {
          if (!LASO_SIMULATION_MODE) {
            try {
              const res = await postReq({ url: `parcels/${parcel.id}/cancel`, data: {} });
              const mapped = mapBackendParcelToUi({ ...parcel, ...res, status: "cancelled" });
              setParcel(mapped);
              setStep("cancelled");
            } catch (error) {
              Alert.alert("Unable to cancel", error instanceof Error ? error.message : "Please try again.");
            }
            return;
          }
          transition("cancelled");
        },
      },
    ]);
  };

  const retryMatching = () => {
    if (!parcel || !LASO_SIMULATION_MODE) return;
    allocationAttempted.current = null;
    const result = LocalSimulationService.allocateParcelDriver(parcel.id);
    if (result.success && result.data) {
      setMatchingMessage("");
      setParcel(result.data);
      setStep("driver_assigned");
    } else {
      setMatchingMessage(result.message);
      Alert.alert("Unable to match delivery", result.message);
    }
  };

  const startNewDelivery = () => {
    allocationAttempted.current = null;
    setParcel(null);
    setPickup(null);
    setDestination(null);
    setRecipientName("");
    setRecipientMobile("");
    setParcelDrafts([createParcelDraft()]);
    setCustomsInformation("");
    idempotencyKey.current = createIdempotencyKey();
    vehicleManuallySelected.current = false;
    setVehicleType("bike");
    setPaymentMethod("cash");
    setMatchingMessage("");
    setAcceptedTerms(false);
    setStep("form");
  };

  const LocationRow = ({
    label,
    location,
    target,
  }: {
    label: string;
    location: MapLocation | null;
    target: "pickup" | "destination";
  }) => (
    <TouchableOpacity
      style={[styles.locationRow, { borderColor: colors.border, backgroundColor: colors.surfaceSecondary }]}
      onPress={() => openLocationPicker(target)}
    >
      <Ionicons
        name={target === "pickup" ? "radio-button-on" : "location-outline"}
        size={22}
        color={target === "pickup" ? colors.primary : colors.secondary_gray}
      />
      <View style={styles.locationCopy}>
        <ThemedText style={[styles.locationLabel, { color: colors.secondary_gray }]}>{label}</ThemedText>
        <ThemedText numberOfLines={2} style={styles.locationAddress}>
          {location?.address || "Search on map"}
        </ThemedText>
      </View>
      <Ionicons name="search-outline" size={20} color={colors.primary} />
    </TouchableOpacity>
  );

  const renderLocationForm = () => (
    <>
      <ThemedText style={styles.sectionTitle}>Pickup and delivery</ThemedText>
      <LocationRow label="Pickup location" location={pickup} target="pickup" />
      <TouchableOpacity style={styles.swapButton} onPress={swapLocations} disabled={!pickup || !destination}>
        <Ionicons name="swap-vertical" size={19} color={colors.primary} />
        <ThemedText style={[styles.linkText, { color: colors.primary }]}>Swap locations</ThemedText>
      </TouchableOpacity>
      <LocationRow label="Delivery destination" location={destination} target="destination" />
      <TouchableOpacity style={[styles.locationButton, { borderColor: colors.border }]} onPress={useCurrentLocation}>
        <Ionicons name="locate-outline" size={19} color={colors.primary} />
        <ThemedText style={[styles.linkText, { color: colors.primary }]}>Use current location for pickup</ThemedText>
      </TouchableOpacity>
      {favouritePlaces.length > 0 && (
        <View style={{ marginBottom: ResponsiveSpacing.small }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
            <ThemedText style={[styles.helperText, { color: colors.secondary_gray, fontWeight: "600" }]}>
              Apply favourite place to:
            </ThemedText>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {(["pickup", "destination"] as const).map((tgt) => (
                <TouchableOpacity
                  key={tgt}
                  onPress={() => setFavouriteTarget(tgt)}
                  style={[
                    styles.chip,
                    {
                      marginRight: 0,
                      marginBottom: 0,
                      paddingVertical: 4,
                      paddingHorizontal: 10,
                      borderColor: favouriteTarget === tgt ? colors.primary : colors.border,
                      backgroundColor: favouriteTarget === tgt ? colors.primaryLight : colors.surfaceSecondary,
                    },
                  ]}
                >
                  <ThemedText style={{ fontSize: 12, fontWeight: "600", color: favouriteTarget === tgt ? colors.primary : colors.text }}>
                    {tgt === "pickup" ? "Pickup" : "Destination"}
                  </ThemedText>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <View style={styles.chipRow}>
            {favouritePlaces.map((place) => (
              <TouchableOpacity
                key={place.id}
                onPress={() => {
                  const loc = savedPlaceToMapLocation(place);
                  if (favouriteTarget === "pickup") setPickup(loc);
                  else setDestination(loc);
                  setLocationMessage("");
                }}
                style={[styles.chip, { borderColor: colors.border, backgroundColor: colors.surfaceSecondary }]}
              >
                <ThemedText style={[styles.chipText, { color: colors.text }]}>{place.customName}</ThemedText>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}
      {!!locationMessage && (
        <ThemedText style={[styles.helperText, { color: colors.secondary_gray }]}>
          Current location is unavailable. You can still search or pin a location on the map.
        </ThemedText>
      )}
      <ThemedText style={styles.sectionTitle}>Sender</ThemedText>
      <ParcelInput label="Sender full name" value={senderName} onChangeText={setSenderName} colors={colors} />
      <InternationalPhoneInput
        value={senderMobile}
        countryIso2={senderCountryIso2}
        onChangeText={setSenderMobile}
        onCountryChange={setSenderCountryIso2}
        placeholder="Sender mobile number"
        accessibilityLabel="Sender mobile number"
      />
      <ThemedText style={styles.sectionTitle}>Recipient</ThemedText>
      <ParcelInput label="Recipient full name" value={recipientName} onChangeText={setRecipientName} colors={colors} />
      <InternationalPhoneInput
        value={recipientMobile}
        countryIso2={recipientCountryIso2}
        onChangeText={setRecipientMobile}
        onCountryChange={setRecipientCountryIso2}
        placeholder="Recipient mobile number"
        accessibilityLabel="Recipient mobile number"
      />
      <PrimaryButton label="Continue to Parcel Details" onPress={continueToDetails} colors={colors} />
    </>
  );

  const updateParcelDraft = (
    id: string,
    update: (draft: ParcelEntryDraft) => ParcelEntryDraft,
  ) => {
    setParcelDrafts((drafts) =>
      drafts.map((draft) => (draft.id === id ? update(draft) : draft)),
    );
  };

  const renderParcelDetails = () => {
    const farePreview =
      pickup && destination && shipmentEntries && deliveryScope
        ? calculateParcelFareBreakdown(
            pickup,
            destination,
            vehicleType,
            shipmentEntries,
            deliveryScope,
          )
        : null;
    const scopeLabel =
      deliveryScope === "international"
        ? "International Logistics"
        : deliveryScope === "local"
          ? "Local delivery"
          : deliveryScope === "intercity"
            ? "Intercity delivery"
            : deliveryScope === "long_distance_domestic"
              ? "Long-distance domestic"
              : "Location classification unavailable";

    return (
      <>
        <ThemedText style={styles.sectionTitle}>Parcel details</ThemedText>
        <ThemedText style={[styles.helperText, { color: colors.secondary_gray }]}>
          Add a separate entry for parcels with different contents, sizes, weights, or dimensions.
        </ThemedText>
        {parcelDrafts.map((draft, index) => (
          <View
            key={draft.id}
            style={[
              styles.entryCard,
              {
                backgroundColor: colors.surfaceSecondary,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.entryCardHeader}>
              <ThemedText style={styles.entryTitle}>Parcel entry {index + 1}</ThemedText>
              {parcelDrafts.length > 1 && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Remove parcel entry ${index + 1}`}
                  onPress={() =>
                    setParcelDrafts((drafts) =>
                      drafts.filter((entry) => entry.id !== draft.id),
                    )
                  }
                  style={styles.removeEntry}
                >
                  <Ionicons name="close-circle-outline" size={22} color={colors.error} />
                </TouchableOpacity>
              )}
            </View>
            <ThemedText style={[styles.helperText, { color: colors.secondary_gray }]}>
              Category
            </ThemedText>
            <View style={styles.chipRow}>
              {PARCEL_CATEGORIES.map((item) => (
                <ChoiceChip
                  key={item}
                  label={item}
                  selected={draft.category === item}
                  onPress={() =>
                    updateParcelDraft(draft.id, (current) => ({
                      ...current,
                      category: item,
                    }))
                  }
                  colors={colors}
                />
              ))}
            </View>
            <ParcelInput
              label="Describe the contents"
              value={draft.description}
              onChangeText={(value) =>
                updateParcelDraft(draft.id, (current) => ({
                  ...current,
                  description: value,
                }))
              }
              multiline
              colors={colors}
            />
            <ParcelInput
              label="Quantity of these parcels"
              value={draft.quantity}
              onChangeText={(value) =>
                updateParcelDraft(draft.id, (current) => ({
                  ...current,
                  quantity: value,
                }))
              }
              keyboardType="decimal-pad"
              colors={colors}
            />
            <ParcelInput
              label="Weight per parcel (kg)"
              value={draft.weightPerParcelKg}
              onChangeText={(value) =>
                updateParcelDraft(draft.id, (current) => ({
                  ...current,
                  weightPerParcelKg: value,
                }))
              }
              keyboardType="decimal-pad"
              colors={colors}
            />
            <ThemedText style={[styles.helperText, { color: colors.secondary_gray }]}>
              Size
            </ThemedText>
            <View style={styles.chipRow}>
              {PARCEL_SIZES.map((size) => (
                <ChoiceChip
                  key={size}
                  label={size.replace("_", " ")}
                  selected={draft.size === size}
                  onPress={() =>
                    updateParcelDraft(draft.id, (current) => ({
                      ...current,
                      size,
                    }))
                  }
                  colors={colors}
                />
              ))}
            </View>
            <ThemedText style={[styles.helperText, { color: colors.secondary_gray }]}>
              Maximum size envelopes: Small 40 × 30 × 30 cm; Medium 60 × 50 × 50 cm; Large 120 × 80 × 60 cm; Extra Large 400 × 200 × 200 cm.
            </ThemedText>
            <ThemedText style={[styles.helperText, { color: colors.secondary_gray }]}>
              Individual dimensions (cm)
            </ThemedText>
            {(["length", "width", "height"] as const).map((dimension) => (
              <ParcelInput
                key={dimension}
                label={`${dimension[0].toUpperCase()}${dimension.slice(1)} (cm)`}
                value={draft.dimensionsCm[dimension]}
                onChangeText={(value) =>
                  updateParcelDraft(draft.id, (current) => ({
                    ...current,
                    dimensionsCm: {
                      ...current.dimensionsCm,
                      [dimension]: value,
                    },
                  }))
                }
                keyboardType="decimal-pad"
                colors={colors}
              />
            ))}
            <ParcelInput
              label="Special handling instructions (optional)"
              value={draft.specialHandlingInstructions}
              onChangeText={(value) =>
                updateParcelDraft(draft.id, (current) => ({
                  ...current,
                  specialHandlingInstructions: value,
                }))
              }
              multiline
              colors={colors}
            />
          </View>
        ))}
        <SecondaryButton
          label="Add another parcel entry"
          onPress={() => setParcelDrafts((drafts) => [...drafts, createParcelDraft()])}
          colors={colors}
        />
        {shipmentTotals && (
          <View style={[styles.summaryCard, { borderColor: colors.border }]}>
            <ThemedText style={styles.sectionTitle}>Shipment totals</ThemedText>
            <SummaryRow label="Parcel quantity" value={`${shipmentTotals.quantity}`} colors={colors} />
            <SummaryRow label="Total shipment weight" value={`${shipmentTotals.totalWeightKg.toFixed(2)} kg`} colors={colors} />
            <SummaryRow label="Total shipment volume" value={`${(shipmentTotals.totalVolumeCm3 / 1000).toFixed(1)} L`} colors={colors} />
          </View>
        )}

        <ThemedText style={styles.sectionTitle}>Delivery classification</ThemedText>
        <View style={[styles.fareCard, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
          <ThemedText style={styles.locationLabel}>{scopeLabel}</ThemedText>
          <ThemedText style={[styles.helperText, { color: colors.secondary_gray, marginTop: 6 }]}>
            {pickupCountryCode && destinationCountryCode
              ? `${pickupCountryCode} to ${destinationCountryCode}; estimated road distance is used for classification.`
              : "Both map locations must include detectable country information."}
          </ThemedText>
          {deliveryScope === "international" && (
            <>
              <ThemedText style={[styles.helperText, { color: colors.secondary_gray, marginTop: 8 }]}>
                International Logistics is a local presentation estimate only. No shipment, customs processing, or payment will be initiated. Cargo vehicles only.
              </ThemedText>
              <ParcelInput
                label="Customs information, declared contents and paperwork"
                value={customsInformation}
                onChangeText={setCustomsInformation}
                multiline
                colors={colors}
              />
            </>
          )}
        </View>

        <ThemedText style={styles.sectionTitle}>Recommended vehicle</ThemedText>
        {recommendedVehicle ? (
          <ThemedText style={[styles.helperText, { color: colors.primary }]}>
            {PARCEL_VEHICLE_CAPACITIES[recommendedVehicle].name} is the smallest eligible vehicle. Larger eligible vehicles can also be selected.
          </ThemedText>
        ) : (
          <ThemedText style={[styles.helperText, { color: colors.error }]}>
            Complete the parcel details to calculate eligibility, or choose smaller parcel dimensions and quantities if no vehicle is available.
          </ThemedText>
        )}
        <View style={styles.vehicleGrid}>
          {vehicleOptions.map(({ type, capacity, assessment }) => (
            <VehicleChoice
              key={type}
              title={`${capacity.name}${type === recommendedVehicle ? " · Recommended" : ""}`}
              subtitle={`Up to ${capacity.maxQuantity} parcels · ${capacity.maxWeightKg} kg · ${capacity.dimensionsCm.length} × ${capacity.dimensionsCm.width} × ${capacity.dimensionsCm.height} cm · ${Math.round(capacity.maxCargoVolumeCm3 / 1000)} L`}
              iconName={vehicleIconForType(type)}
              selected={vehicleType === type}
              onPress={() => {
                vehicleManuallySelected.current = true;
                setVehicleType(type);
              }}
              colors={colors}
              disabled={!assessment?.eligible}
            />
          ))}
        </View>
        {shipmentEntries && !recommendedVehicle && (
          <ThemedText style={[styles.helperText, { color: colors.error }]}>
            No configured vehicle can carry this complete shipment.
          </ThemedText>
        )}

        <ThemedText style={styles.sectionTitle}>Payment preference</ThemedText>
        <View style={styles.chipRow}>
          <ChoiceChip label="Cash" selected={paymentMethod === "cash"} onPress={() => setPaymentMethod("cash")} colors={colors} />
          <ChoiceChip label="LASO Wallet" selected={paymentMethod === "wallet"} onPress={() => setPaymentMethod("wallet")} colors={colors} />
        </View>
        <ThemedText style={[styles.helperText, { color: colors.secondary_gray }]}>
          Estimated amount only. No payment is collected in this build.
        </ThemedText>
        <View style={[styles.fareCard, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
          <ThemedText style={styles.locationLabel}>Estimated delivery fare</ThemedText>
          {farePreview && (
            <>
              <SummaryRow label="Base charge" value={`Nu. ${farePreview.baseCharge}`} colors={colors} />
              <SummaryRow label={`${PARCEL_VEHICLE_CAPACITIES[vehicleType].name} vehicle charge`} value={`Nu. ${farePreview.vehicleCharge}`} colors={colors} />
              <SummaryRow label={`Estimated distance (${farePreview.distanceKm.toFixed(1)} km)`} value={`Nu. ${farePreview.distanceCharge}`} colors={colors} />
              <SummaryRow label={`Weight (${shipmentTotals?.totalWeightKg.toFixed(2) || "0"} kg)`} value={`Nu. ${farePreview.weightCharge}`} colors={colors} />
              <SummaryRow label="Parcel quantity" value={`Nu. ${farePreview.additionalItemCharge}`} colors={colors} />
              <SummaryRow label="Shipment volume" value={`Nu. ${farePreview.volumeCharge}`} colors={colors} />
              {farePreview.distanceScopeSurcharge > 0 && (
                <SummaryRow label={`${scopeLabel} estimate`} value={`Nu. ${farePreview.distanceScopeSurcharge}`} colors={colors} />
              )}
              {farePreview.internationalSurcharge > 0 && (
                <SummaryRow label="International logistics estimate" value={`Nu. ${farePreview.internationalSurcharge}`} colors={colors} />
              )}
              <ThemedText style={[styles.fareValue, { color: colors.primary }]}>
                Total · Nu. {farePreview.total}
              </ThemedText>
            </>
          )}
        </View>
        <TouchableOpacity style={styles.termsRow} onPress={() => setAcceptedTerms((accepted) => !accepted)}>
          <Ionicons
            name={acceptedTerms ? "checkbox" : "square-outline"}
            size={23}
            color={acceptedTerms ? colors.primary : colors.secondary_gray}
          />
          <ThemedText style={styles.termsText}>I confirm this parcel follows the delivery guidelines.</ThemedText>
        </TouchableOpacity>
        <PrimaryButton
          label={submitting ? "Saving Delivery…" : "Confirm Delivery"}
          onPress={createDelivery}
          disabled={submitting || !recommendedVehicle || !selectedVehicleEligible}
          colors={colors}
        />
        <SecondaryButton label="Back to Locations" onPress={() => setStep("form")} colors={colors} />
      </>
    );
  };

  const renderStatus = () => {
    if (!parcel) return null;
    const driver = parcel.driver_info;
    const vehicle = driver?.vehicleDetails;
    return (
      <>
        <View style={[styles.statusCard, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
          <Ionicons
            name={step === "delivered" ? "checkmark-circle" : step === "cancelled" ? "close-circle" : "cube"}
            size={40}
            color={step === "cancelled" ? colors.error : colors.primary}
          />
          <ThemedText style={styles.statusTitle}>
            {step === "searching" ? "Finding a delivery driver"
              : step === "no-driver"
                ? matchingMessage === "No delivery driver is available right now."
                  ? "No driver available"
                  : "Unable to match delivery"
                : step === "driver_assigned" ? "Driver matched"
                  : step === "picked_up" ? "Parcel picked up"
                    : step === "in_transit" ? "On the way"
                      : step === "delivered" ? "Delivery complete"
                        : "Delivery cancelled"}
          </ThemedText>
          <ThemedText style={[styles.helperText, { color: colors.secondary_gray }]}>
            {step === "searching"
              ? LASO_SIMULATION_MODE
                ? `Searching for a delivery driver · ${secondsRemaining}s remaining.`
                : "Finding an eligible courier near your pickup location…"
              : step === "no-driver"
                ? matchingMessage || "No delivery driver is available right now."
                : step === "in_transit"
                  ? LASO_SIMULATION_MODE
                    ? "This local presentation delivery will complete automatically in about 10 seconds."
                    : "Your parcel is currently in transit to the recipient."
                : "Delivery status updated."}
          </ThemedText>
        </View>

        {step === "searching" && (
          <>
            {LASO_SIMULATION_MODE && (
              <View
                style={[
                  styles.progressTrack,
                  { backgroundColor: colors.tokens.background.subtle },
                ]}
              >
                <View style={[styles.progressFill, { width: `${Math.min(100, ((15 - secondsRemaining) / 15) * 100)}%`, backgroundColor: colors.primary }]} />
              </View>
            )}
            <SecondaryButton label="Cancel Delivery" onPress={cancelDelivery} colors={colors} />
          </>
        )}

        {step === "no-driver" && (
          <>
            <PrimaryButton label="Try Again" onPress={retryMatching} colors={colors} />
            <SecondaryButton label="Cancel Delivery" onPress={cancelDelivery} colors={colors} />
          </>
        )}

        {!!driver && step !== "cancelled" && (
          <View style={[styles.driverCard, { borderColor: colors.border }]}>
            <ThemedText style={styles.sectionTitle}>Assigned driver</ThemedText>
            <View style={styles.driverRow}>
              <View style={[styles.avatar, { backgroundColor: colors.primaryLight }]}>
                <ThemedText style={[styles.avatarText, { color: colors.primary }]}>{driver.avatarInitials}</ThemedText>
              </View>
              <View style={styles.locationCopy}>
                <ThemedText style={styles.driverName}>{driver.name}</ThemedText>
                <ThemedText style={[styles.helperText, { color: colors.secondary_gray }]}>
                  {vehicle?.vehicleCompany} {vehicle?.vehicleModel}
                </ThemedText>
                <ThemedText style={[styles.helperText, { color: colors.secondary_gray }]}>
                  {vehicle?.vehicleNum} · {vehicle?.vehicleColor}
                </ThemedText>
              </View>
            </View>
            {LASO_SIMULATION_MODE && (
              <ThemedText style={[styles.helperText, { color: colors.secondary_gray }]}>
                Driver details are a preview; no courier is dispatched.
              </ThemedText>
            )}
          </View>
        )}

        {LASO_SIMULATION_MODE && step === "driver_assigned" && (
          <>
            <PrimaryButton label="Confirm Pickup" onPress={() => transition("picked_up")} colors={colors} />
            <SecondaryButton label="Cancel Delivery" onPress={cancelDelivery} colors={colors} />
          </>
        )}
        {!LASO_SIMULATION_MODE && ["searching", "driver_assigned"].includes(step) && (
          <SecondaryButton label="Cancel Delivery" onPress={cancelDelivery} colors={colors} />
        )}
        {LASO_SIMULATION_MODE && step === "picked_up" && <PrimaryButton label="Start Delivery" onPress={() => transition("in_transit")} colors={colors} />}
        {LASO_SIMULATION_MODE && step === "in_transit" && <PrimaryButton label="Mark Delivery Complete" onPress={() => transition("delivered")} colors={colors} />}

        <View style={[styles.summaryCard, { borderColor: colors.border }]}>
          <ThemedText style={styles.sectionTitle}>Delivery summary</ThemedText>
          <SummaryRow label="From" value={parcel.pickup.address} colors={colors} />
          <SummaryRow label="To" value={parcel.destination.address} colors={colors} />
          <SummaryRow label="Vehicle" value={parcel.vehicleName} colors={colors} />
          <SummaryRow label="Parcel categories" value={parcel.category} colors={colors} />
          <SummaryRow label="Shipment total" value={`${parcel.quantity} parcels · ${parcel.weightKg.toFixed(2)} kg · ${(parcel.totalVolumeCm3 / 1000).toFixed(1)} L`} colors={colors} />
          {parcel.shipmentEntries.map((entry, index) => (
            <SummaryRow
              key={entry.id}
              label={`Entry ${index + 1}`}
              value={`${entry.category}: ${entry.description} · ${entry.quantity} × ${entry.weightPerParcelKg} kg · ${entry.size.replace("_", " ")} · ${entry.dimensionsCm.length} × ${entry.dimensionsCm.width} × ${entry.dimensionsCm.height} cm`}
              colors={colors}
            />
          ))}
          <SummaryRow
            label="Delivery area"
            value={
              parcel.deliveryScope === "international"
                ? "International Logistics"
                : parcel.deliveryScope === "local"
                  ? "Local delivery"
                  : parcel.deliveryScope === "intercity"
                    ? "Intercity delivery"
                    : "Long-distance domestic"
            }
            colors={colors}
          />
          {!!parcel.customsInformation && (
            <SummaryRow label="Customs information" value={parcel.customsInformation} colors={colors} />
          )}
          {!!(parcel as any).pickupOtp && (
            <SummaryRow label="Pickup OTP" value={String((parcel as any).pickupOtp)} colors={colors} />
          )}
          {!!(parcel as any).deliveryOtp && (
            <SummaryRow label="Delivery OTP" value={String((parcel as any).deliveryOtp)} colors={colors} />
          )}
          <SummaryRow label="Estimated charge" value={formatZoneMoney(parcel.estimatedCharge, (parcel as any).currencyCode || "BTN")} colors={colors} />
          <SummaryRow label="Payment preference" value={parcel.paymentMethod === "cash" ? "Cash" : "LASO Wallet"} colors={colors} />
        </View>
        {!LASO_SIMULATION_MODE && step === "delivered" && (
          <SecondaryButton
            label="Report Damage / Delay Claim"
            onPress={() => {
              Alert.alert("Submit Parcel Claim", "Report an issue with this delivered parcel?", [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Submit Claim",
                  onPress: async () => {
                    try {
                      await postReq({
                        url: `parcels/${parcel.id}/claims`,
                        data: { claimType: "damage", description: "Consumer reported parcel issue after delivery." },
                      });
                      Alert.alert("Claim Submitted", "Our logistics team has received your claim.");
                    } catch (err: any) {
                      Alert.alert("Claim Failed", err?.message || "Unable to submit claim.");
                    }
                  },
                },
              ]);
            }}
            colors={colors}
          />
        )}
        {(step === "delivered" || step === "cancelled") && (
          <PrimaryButton label="Book Another Delivery" onPress={startNewDelivery} colors={colors} />
        )}
      </>
    );
  };

  return (
    <SafeAreaWrapper backgroundColor={colors.background}>
      <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
        <HeaderWithBack title="Parcel & Logistics" />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {step === "form" && renderLocationForm()}
          {step === "details" && renderParcelDetails()}
          {!["form", "details"].includes(step) && renderStatus()}
        </ScrollView>
      </ThemedView>
    </SafeAreaWrapper>
  );
};

const ChoiceChip = ({
  label,
  selected,
  onPress,
  colors,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  colors: typeof Colors.light | typeof Colors.dark;
}) => (
  <TouchableOpacity
    onPress={onPress}
    style={[
      styles.chip,
      {
        backgroundColor: selected
          ? colors.tokens.selection.background
          : colors.tokens.background.surface,
        borderColor: selected
          ? colors.tokens.selection.foreground
          : colors.tokens.border.subtle,
      },
    ]}
  >
    <ThemedText
      style={[
        styles.chipText,
        {
          color: selected
            ? colors.tokens.selection.foreground
            : colors.tokens.text.primary,
        },
      ]}
    >
      {label}
    </ThemedText>
  </TouchableOpacity>
);

const VehicleChoice = ({
  title,
  subtitle,
  iconName,
  selected,
  onPress,
  colors,
  disabled = false,
}: {
  title: string;
  subtitle: string;
  iconName: IoniconName;
  selected: boolean;
  onPress: () => void;
  colors: typeof Colors.light | typeof Colors.dark;
  disabled?: boolean;
}) => (
  <TouchableOpacity
    onPress={onPress}
    disabled={disabled}
    style={[
      styles.vehicleCard,
      {
        borderColor: disabled
          ? colors.tokens.disabled.foreground
          : selected
            ? colors.tokens.selection.foreground
            : colors.tokens.border.subtle,
        backgroundColor: disabled
          ? colors.tokens.disabled.background
          : selected
            ? colors.tokens.selection.background
            : colors.tokens.background.surface,
      },
    ]}
  >
    <Ionicons
      name={iconName}
      size={30}
      color={
        disabled
          ? colors.tokens.disabled.foreground
          : selected
            ? colors.tokens.selection.foreground
            : colors.primary
      }
    />
    <ThemedText
      style={[
        styles.vehicleTitle,
        {
          color: disabled
            ? colors.tokens.disabled.foreground
            : selected
              ? colors.tokens.selection.foreground
              : colors.tokens.text.primary,
        },
      ]}
    >
      {title}
    </ThemedText>
    <ThemedText
      style={[
        styles.vehicleSubtitle,
        {
          color: disabled
            ? colors.tokens.disabled.foreground
            : colors.secondary_gray,
        },
      ]}
    >
      {subtitle}
    </ThemedText>
  </TouchableOpacity>
);

const SummaryRow = ({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: typeof Colors.light | typeof Colors.dark;
}) => (
  <View style={styles.summaryRow}>
    <ThemedText style={[styles.summaryLabel, { color: colors.secondary_gray }]}>{label}</ThemedText>
    <ThemedText style={styles.summaryValue}>{value}</ThemedText>
  </View>
);

const PrimaryButton = ({
  label,
  onPress,
  colors,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  colors: typeof Colors.light | typeof Colors.dark;
  disabled?: boolean;
}) => (
  <TouchableOpacity
    onPress={onPress}
    disabled={disabled}
    style={[
      styles.primaryButton,
      {
        backgroundColor: disabled
          ? colors.tokens.disabled.background
          : colors.tokens.action.primary,
      },
    ]}
  >
    <ThemedText
      style={[
        styles.primaryButtonText,
        {
          color: disabled
            ? colors.tokens.disabled.foreground
            : colors.tokens.action.onPrimary,
        },
      ]}
    >
      {label}
    </ThemedText>
  </TouchableOpacity>
);

const SecondaryButton = ({
  label,
  onPress,
  colors,
}: {
  label: string;
  onPress: () => void;
  colors: typeof Colors.light | typeof Colors.dark;
}) => (
  <TouchableOpacity onPress={onPress} style={[styles.secondaryAction, { borderColor: colors.border }]}>
    <ThemedText style={[styles.secondaryActionText, { color: colors.text }]}>{label}</ThemedText>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: ResponsiveSpacing.large },
  content: { paddingBottom: ResponsiveSpacing.xlarge },
  sectionTitle: { fontSize: ResponsiveFontSizes.medium, fontWeight: "600", marginTop: ResponsiveSpacing.large, marginBottom: ResponsiveSpacing.small },
  input: { borderWidth: 1, borderRadius: normalizeWidth(10), minHeight: normalizeWidth(48), paddingHorizontal: ResponsiveSpacing.medium, marginBottom: ResponsiveSpacing.small, fontSize: ResponsiveFontSizes.medium },
  multiline: { minHeight: normalizeWidth(90), textAlignVertical: "top", paddingTop: ResponsiveSpacing.medium },
  locationRow: { width: "100%", minHeight: normalizeWidth(70), borderWidth: 1, borderRadius: normalizeWidth(12), flexDirection: "row", alignItems: "center", paddingHorizontal: ResponsiveSpacing.medium, marginBottom: ResponsiveSpacing.small },
  locationCopy: { flex: 1, marginHorizontal: ResponsiveSpacing.small },
  locationLabel: { fontSize: ResponsiveFontSizes.small },
  locationAddress: { fontSize: ResponsiveFontSizes.small, fontWeight: "600", marginTop: 4 },
  swapButton: { alignSelf: "flex-end", flexDirection: "row", alignItems: "center", marginVertical: ResponsiveSpacing.tiny },
  linkText: { fontSize: ResponsiveFontSizes.small, marginLeft: ResponsiveSpacing.tiny },
  locationButton: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 18, paddingHorizontal: ResponsiveSpacing.small, paddingVertical: ResponsiveSpacing.tiny, marginBottom: ResponsiveSpacing.small },
  helperText: { fontSize: ResponsiveFontSizes.small, lineHeight: 20 },
  primaryButton: { minHeight: normalizeWidth(50), borderRadius: normalizeWidth(10), alignItems: "center", justifyContent: "center", marginTop: ResponsiveSpacing.medium },
  primaryButtonText: { color: "#FFFFFF", fontSize: ResponsiveFontSizes.medium, fontWeight: "600" },
  secondaryAction: { minHeight: normalizeWidth(48), borderWidth: 1, borderRadius: normalizeWidth(10), alignItems: "center", justifyContent: "center", marginTop: ResponsiveSpacing.small },
  secondaryActionText: { fontSize: ResponsiveFontSizes.medium, fontWeight: "600" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", marginBottom: ResponsiveSpacing.small },
  chip: { borderWidth: 1, borderRadius: 20, paddingHorizontal: ResponsiveSpacing.medium, paddingVertical: ResponsiveSpacing.small, marginRight: ResponsiveSpacing.small, marginBottom: ResponsiveSpacing.small },
  chipText: { fontSize: ResponsiveFontSizes.small, fontWeight: "600" },
  entryCard: { borderWidth: 1, borderRadius: normalizeWidth(12), padding: ResponsiveSpacing.medium, marginTop: ResponsiveSpacing.medium },
  entryCardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: ResponsiveSpacing.small },
  entryTitle: { fontSize: ResponsiveFontSizes.medium, fontWeight: "600" },
  removeEntry: { padding: ResponsiveSpacing.tiny },
  vehicleGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  vehicleCard: { width: "48%", minHeight: normalizeWidth(124), borderWidth: 1.5, borderRadius: normalizeWidth(12), padding: ResponsiveSpacing.small, alignItems: "center", justifyContent: "center", marginBottom: ResponsiveSpacing.small },
  vehicleTitle: { fontSize: ResponsiveFontSizes.medium, fontWeight: "600" },
  vehicleSubtitle: { fontSize: ResponsiveFontSizes.small, lineHeight: 16, marginTop: 3, textAlign: "center" },
  fareCard: { borderWidth: 1, borderRadius: normalizeWidth(10), padding: ResponsiveSpacing.medium, marginTop: ResponsiveSpacing.small },
  fareValue: { fontSize: ResponsiveFontSizes.large, fontWeight: "700" },
  termsRow: { flexDirection: "row", alignItems: "center", marginTop: ResponsiveSpacing.medium },
  termsText: { flex: 1, fontSize: ResponsiveFontSizes.small, marginLeft: ResponsiveSpacing.small, lineHeight: 20 },
  statusCard: { alignItems: "center", borderWidth: 1, borderRadius: normalizeWidth(14), padding: ResponsiveSpacing.large, marginTop: ResponsiveSpacing.medium },
  statusTitle: { fontSize: ResponsiveFontSizes.large, fontWeight: "700", marginTop: ResponsiveSpacing.small, textAlign: "center" },
  progressTrack: { height: 6, backgroundColor: Colors.light.tokens.background.subtle, borderRadius: 3, marginTop: ResponsiveSpacing.medium, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 3 },
  driverCard: { borderWidth: 1, borderRadius: normalizeWidth(12), padding: ResponsiveSpacing.medium, marginTop: ResponsiveSpacing.large },
  driverRow: { flexDirection: "row", alignItems: "center", marginBottom: ResponsiveSpacing.small },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: ResponsiveFontSizes.medium, fontWeight: "700" },
  driverName: { fontSize: ResponsiveFontSizes.medium, fontWeight: "600" },
  summaryCard: { borderWidth: 1, borderRadius: normalizeWidth(12), padding: ResponsiveSpacing.medium, marginTop: ResponsiveSpacing.large },
  summaryRow: { marginBottom: ResponsiveSpacing.small },
  summaryLabel: { fontSize: ResponsiveFontSizes.small },
  summaryValue: { fontSize: ResponsiveFontSizes.small, fontWeight: "600", marginTop: 3 },
});

export default ParcelLogisticsScreen;
