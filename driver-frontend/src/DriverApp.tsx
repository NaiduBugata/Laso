import React, { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Pressable, Text, useColorScheme, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import Constants from "expo-constants";
import { useFonts } from "expo-font";
import * as FileSystem from "expo-file-system";
import * as Location from "expo-location";
import * as Sharing from "expo-sharing";
import { IncomingOfferItem, IncomingRideModal } from "./components/IncomingRideModal";
import { ActionButton, Panel } from "./components/Ui";
import { AuthScreen } from "./screens/AuthScreen";
import { DashboardScreen } from "./screens/DashboardScreen";
import { EarningsScreen } from "./screens/EarningsScreen";
import { MoreScreen } from "./screens/MoreScreen";
import { OnboardingScreen } from "./screens/OnboardingScreen";
import { RideScreen } from "./screens/RideScreen";
import { darkTheme, fontFamily, lightTheme, ThemeTokens } from "./theme/tokens";
import { LanguageCode, LocalizationProvider, translate } from "./localization";
import {
  driverApi,
  driverTokenStore,
  extractApiError,
  setOnDriverUnauthorized,
} from "./services/driverApi";
import { driverSocket } from "./services/driverSocket";
import { requestAndGetCurrentLocation, startLocationWatcher } from "./services/driverLocation";
import {
  AppPreferences,
  DriverDocumentItem,
  DriverNotificationItem,
  DriverProfileData,
  DriverTransactionItem,
  DriverVehicleItem,
  EarningsPeriodData,
  extractGeoPoint,
  GeoPoint,
  KycRequirementItem,
  LiveParcelData,
  LiveRideData,
  SupportTicketItem,
  WalletData,
} from "./types/driver";

type Tab = "home" | "rides" | "earnings" | "more";
type BackendPeriod = "daily" | "weekly" | "monthly" | "all";
const PREFS_KEY = "laso_driver_preferences_v1";

function mapProfile(raw: any): DriverProfileData {
  const driver = raw?.driver || raw || {};
  const user = raw?.user || {};
  const phone = String(driver.phone || user.phone || "");
  const countryCode = String(driver.countryCode || user.countryCode || (phone.startsWith("+91") ? "IN" : "BT"));
  return {
    id: String(driver._id || driver.id || ""),
    fullName: String(driver.fullName || user.fullName || "Driver"),
    phone,
    phoneSuffix: phone.slice(-4),
    countryCode,
    email: driver.email || user.email || undefined,
    avatarUrl: driver.avatarUrl || undefined,
    city: String(driver.city || driver.serviceRegionSlug || (countryCode === "IN" ? "Bengaluru" : "Thimphu")),
    serviceRegionSlug: String(driver.serviceRegionSlug || (countryCode === "IN" ? "bengaluru" : "thimphu")),
    kycStatus: (driver.kycStatus || "not_submitted") as any,
    outstationKycStatus: (driver.outstationKycStatus || "not_submitted") as any,
    kycRejectionReason: driver.kycRejectionReason || undefined,
    rating: Number(driver.ratingAverage ?? driver.rating ?? 5),
    completedRides: Number(driver.totalCompletedRides ?? driver.completedRides ?? 0),
    acceptanceRate: Number(driver.acceptanceRate ?? 100),
    cancellationRate: Number(driver.cancellationRate ?? 0),
    onlineStatus: String(driver.onlineStatus || "offline"),
    available: Boolean(driver.available),
    activeVehicleId: driver.activeVehicleId ? String(driver.activeVehicleId) : undefined,
    bankAccountLast4: driver.bankAccountLast4 || undefined,
    currencyCode: countryCode === "IN" ? "INR" : "BTN",
  };
}

function mapRide(raw: any): LiveRideData | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw.ride || raw;
  const rideId = String(r._id || r.id || r.rideId || "");
  if (!rideId) return null;
  return {
    rideId,
    publicId: String(r.publicId || r.rideNumber || rideId.slice(-6).toUpperCase()),
    status: String(r.status || "SEARCHING"),
    statusCode: typeof r.statusCode === "number" ? r.statusCode : undefined,
    passengerName: String(r.riderName || r.passenger?.name || r.rider?.fullName || "Passenger"),
    passengerRating: Number(r.riderRating ?? r.passenger?.rating ?? 5),
    pickupAddress: String(r.pickup?.address || r.pickupAddress || "Pickup"),
    pickupCoords: extractGeoPoint(r.pickup || r.pickupCoords),
    destinationAddress: String(r.destination?.address || r.destinationAddress || "Destination"),
    destinationCoords: extractGeoPoint(r.destination || r.destinationCoords),
    encodedPolyline: r.routePolyline || r.encodedPolyline || null,
    vehicleCategory: String(r.vehicleCategorySlug || r.vehicleCategory || "laso-mini"),
    distanceKm: Number(r.distanceKm ?? (Number(r.distanceMeters || 0) / 1000) ?? 0),
    durationMinutes: Number(r.durationMinutes ?? (Number(r.durationSeconds || 0) / 60) ?? 0),
    estimatedFareMajor: Number(r.estimatedFareMinor ?? 0) / 100,
    finalFareMajor: Number(r.finalFareMinor ?? r.estimatedFareMinor ?? 0) / 100,
    currencyCode: String(r.currencyCode || "BTN"),
    paymentMethod: String(r.paymentMethod || "cash"),
    passengerRated: typeof r.driverToRiderRating === "number" ? r.driverToRiderRating : undefined,
    createdAt: new Date(r.createdAt || Date.now()).getTime(),
    completedAt: r.completedAt ? new Date(r.completedAt).getTime() : undefined,
    messages: Array.isArray(r.messages)
      ? r.messages.map((m: any) => ({
          id: String(m._id || m.id || Math.random()),
          senderType: String(m.senderType || m.senderRole || "rider"),
          body: String(m.body || ""),
          createdAt: new Date(m.createdAt || Date.now()).getTime(),
        }))
      : [],
  };
}

function mapParcel(raw: any): LiveParcelData | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw.parcel || raw;
  const id = String(p._id || p.id || "");
  if (!id) return null;
  return {
    id,
    publicId: String(p.publicId || id.slice(-6).toUpperCase()),
    status: String(p.status || "CREATED"),
    senderName: String(p.senderName || "Sender"),
    receiverName: String(p.receiverName || "Receiver"),
    pickupAddress: String(p.pickup?.address || p.pickupAddress || "Pickup"),
    dropoffAddress: String(p.dropoff?.address || p.dropoffAddress || "Dropoff"),
    pickupCoords: extractGeoPoint(p.pickup || p.pickupCoords),
    dropoffCoords: extractGeoPoint(p.dropoff || p.dropoffCoords),
    parcelCount: Number(p.parcelCount ?? 1),
    totalWeightKg: Number(p.totalWeightKg ?? 1),
    category: String(p.category || p.scope || "local"),
    fareMajor: Number(p.fareMinor ?? 0) / 100,
    currencyCode: String(p.currencyCode || "BTN"),
    paymentMethod: String(p.paymentMethod || "cash"),
    podPhotoKeys: Array.isArray(p.podPhotoKeys) ? p.podPhotoKeys : [],
    createdAt: new Date(p.createdAt || Date.now()).getTime(),
  };
}

function mapOffer(raw: any, kind: "ride" | "parcel"): IncomingOfferItem | null {
  if (!raw || typeof raw !== "object") return null;
  const targetId = String(
    kind === "ride"
      ? raw.rideId || raw.ridePublicId || raw._id || raw.id || ""
      : raw.parcelId || raw._id || raw.id || "",
  );
  if (!targetId) return null;
  const expiresAt = raw.expiresAt ? new Date(raw.expiresAt).getTime() : Date.now() + 25000;
  return {
    kind,
    id: targetId,
    title: kind === "parcel" ? "New Parcel Delivery Offer" : "New Ride Request",
    pickupAddress: String(raw.pickupAddress || raw.pickup?.address || "Pickup point"),
    destinationAddress: String(raw.destinationAddress || raw.dropoffAddress || raw.destination?.address || "Dropoff point"),
    vehicleCategory: String(raw.vehicleCategorySlug || raw.category || "laso-mini"),
    distanceKm: Number(raw.distanceKm ?? (Number(raw.distanceMeters || 0) / 1000) ?? 0),
    etaMinutes: Number(raw.etaMinutes ?? Math.max(1, Math.round(Number(raw.durationSeconds || 120) / 60))),
    estimatedEarningsMajor: Number(raw.estimatedDriverEarningsMinor ?? raw.estimatedFareMinor ?? raw.fareMinor ?? 0) / 100,
    totalFareMajor: Number(raw.estimatedFareMinor ?? raw.fareMinor ?? 0) / 100,
    currencyCode: String(raw.currencyCode || "BTN"),
    paymentMethod: String(raw.paymentMethod || "cash"),
    expiresAt,
    subtitle: raw.publicId ? `Ref: ${raw.publicId}` : undefined,
  };
}

function mapEarnings(raw: any, period: BackendPeriod, currencyCode: string): EarningsPeriodData {
  return {
    period,
    tripCount: Number(raw?.tripCount ?? raw?.count ?? 0),
    grossMajor: Number(raw?.grossMinor ?? 0) / 100,
    commissionMajor: Number(raw?.commissionMinor ?? 0) / 100,
    incentivesMajor: Number(raw?.incentivesMinor ?? 0) / 100,
    netMajor: Number(raw?.netMinor ?? 0) / 100,
    currencyCode: String(raw?.currencyCode || currencyCode || "BTN"),
  };
}

export function DriverApp() {
  const systemTheme = useColorScheme();
  const [fontsLoaded, fontError] = useFonts({
    LassoRoboto: require("../assets/fonts/Roboto-Regular.ttf"),
    LassoRobotoMedium: require("../assets/fonts/Roboto-Medium.ttf"),
    LassoRobotoBold: require("../assets/fonts/Roboto-Bold.ttf"),
  });

  const [booting, setBooting] = useState(true);
  const [sessionActive, setSessionActive] = useState(false);
  const [profile, setProfile] = useState<DriverProfileData | null>(null);
  const [requirements, setRequirements] = useState<KycRequirementItem[]>([]);
  const [documents, setDocuments] = useState<DriverDocumentItem[]>([]);
  const [vehicles, setVehicles] = useState<DriverVehicleItem[]>([]);
  const [activeRide, setActiveRide] = useState<LiveRideData | null>(null);
  const [activeParcel, setActiveParcel] = useState<LiveParcelData | null>(null);
  const [rideHistory, setRideHistory] = useState<LiveRideData[]>([]);
  const [parcelHistory, setParcelHistory] = useState<LiveParcelData[]>([]);
  const [pendingOffers, setPendingOffers] = useState<IncomingOfferItem[]>([]);
  const [todayEarnings, setTodayEarnings] = useState<EarningsPeriodData | null>(null);
  const [weeklyEarnings, setWeeklyEarnings] = useState<EarningsPeriodData | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<BackendPeriod>("daily");
  const [periodEarnings, setPeriodEarnings] = useState<EarningsPeriodData | null>(null);
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<DriverTransactionItem[]>([]);
  const [notifications, setNotifications] = useState<DriverNotificationItem[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicketItem[]>([]);

  const [preferences, setPreferences] = useState<AppPreferences>({
    themePreference: "system",
    language: "en",
  });
  const [driverCoord, setDriverCoord] = useState<GeoPoint | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<Tab>("home");
  const [showRegistration, setShowRegistration] = useState(false);
  const [openNotificationsPage, setOpenNotificationsPage] = useState(false);
  const [now, setNow] = useState(Date.now());
  const watcherRef = useRef<Location.LocationSubscription | null>(null);

  const isDark =
    preferences.themePreference === "system"
      ? systemTheme === "dark"
      : preferences.themePreference === "dark";
  const theme: ThemeTokens = isDark ? darkTheme : lightTheme;
  const language: LanguageCode = preferences.language;
  const unreadCount = notifications.filter((n) => !n.read).length;

  const selectedPeriodRef = useRef<BackendPeriod>(selectedPeriod);
  const dashboardInFlightRef = useRef<Promise<void> | null>(null);
  const didHydrateRef = useRef(false);

  useEffect(() => {
    selectedPeriodRef.current = selectedPeriod;
  }, [selectedPeriod]);

  useEffect(() => {
    if (pendingOffers.length === 0) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [pendingOffers.length]);

  useEffect(() => {
    if (pendingOffers.length === 0) return;
    setPendingOffers((prev) => {
      const next = prev.filter((o) => o.expiresAt > now);
      return next.length === prev.length ? prev : next;
    });
  }, [now, pendingOffers.length]);

  const stopWatcher = useCallback(() => {
    watcherRef.current?.remove();
    watcherRef.current = null;
  }, []);

  const clearSessionState = useCallback(async () => {
    stopWatcher();
    driverSocket.disconnect();
    await driverTokenStore.clear();
    setSessionActive(false);
    setProfile(null);
    setActiveRide(null);
    setActiveParcel(null);
    setPendingOffers([]);
    setShowRegistration(false);
  }, [stopWatcher]);

  useEffect(() => {
    setOnDriverUnauthorized(() => {
      void clearSessionState();
    });
  }, [clearSessionState]);

  const refreshOffers = useCallback(async () => {
    try {
      const res = await driverApi.getPendingOffers();
      const rides = Array.isArray(res?.rideOffers)
        ? res.rideOffers.map((o) => mapOffer(o, "ride")).filter(Boolean) as IncomingOfferItem[]
        : [];
      const parcels = Array.isArray(res?.parcelOffers)
        ? res.parcelOffers.map((o) => mapOffer(o, "parcel")).filter(Boolean) as IncomingOfferItem[]
        : [];
      const ts = Date.now();
      setPendingOffers([...rides, ...parcels].filter((o) => o.expiresAt > ts));
    } catch {}
  }, []);

  const refreshPeriodEarnings = useCallback(
    async (p: BackendPeriod, currencyCode: string) => {
      try {
        const res = await driverApi.getEarnings(p);
        setPeriodEarnings(mapEarnings(res, p, currencyCode));
      } catch {}
    },
    [],
  );

  const runLoadFullDashboard = useCallback(async () => {
    const meRaw = await driverApi.getMe();
    const prof = mapProfile(meRaw);
    setProfile(prof);
    setSessionActive(true);

    const [
      reqRes,
      docsRes,
      vehRes,
      activeRideRes,
      activeParcelRes,
      ridesListRes,
      parcelsListRes,
      dailyEarnRes,
      weeklyEarnRes,
      walletRes,
      payoutsRes,
      notifRes,
    ] = await Promise.allSettled([
      driverApi.getKycRequirements(prof.countryCode),
      driverApi.listDocuments(),
      driverApi.listVehicles(),
      driverApi.getActiveRide(),
      driverApi.getActiveParcel(),
      driverApi.listRides(1, 30),
      driverApi.listParcels(),
      driverApi.getEarnings("daily"),
      driverApi.getEarnings("weekly"),
      driverApi.getWallet(),
      driverApi.getPayouts(),
      driverApi.getNotifications(),
    ]);

    if (reqRes.status === "fulfilled") {
      const DOC_LABELS: Record<string, { label: string; requiresExpiry?: boolean }> = {
        license: { label: "Driving Licence", requiresExpiry: true },
        national_id: { label: prof.countryCode === "BT" ? "Bhutan CID / National ID" : "Aadhaar / National ID" },
        driver_photo: { label: "Driver Photograph" },
        vehicle_rc: { label: "Vehicle Registration (RC)" },
        insurance: { label: "Vehicle Insurance", requiresExpiry: true },
        police_clearance: { label: "Police Clearance" },
        commercial_permit: { label: "Commercial / Outstation Permit", requiresExpiry: true },
        vehicle_inspection: { label: "Vehicle Inspection Certificate", requiresExpiry: true },
        bank_passbook: { label: "Bank Passbook / Cancelled Cheque" },
      };
      const val = reqRes.value;
      if (Array.isArray(val?.requirements)) {
        setRequirements(val.requirements);
      } else if (Array.isArray(val?.requiredDocs) || Array.isArray(val?.optionalDocs)) {
        const reqs: KycRequirementItem[] = [
          ...(Array.isArray(val.requiredDocs) ? val.requiredDocs : []).map((docType: string) => ({
            docType,
            label: DOC_LABELS[docType]?.label || docType.replace(/_/g, " ").toUpperCase(),
            required: true,
            requiresExpiry: DOC_LABELS[docType]?.requiresExpiry,
          })),
          ...(Array.isArray(val.optionalDocs) ? val.optionalDocs : []).map((docType: string) => ({
            docType,
            label: DOC_LABELS[docType]?.label || docType.replace(/_/g, " ").toUpperCase(),
            required: false,
            requiresExpiry: DOC_LABELS[docType]?.requiresExpiry,
          })),
        ];
        setRequirements(reqs);
      } else if (Array.isArray(val)) {
        setRequirements(val);
      }
    }
    if (docsRes.status === "fulfilled" && Array.isArray(docsRes.value)) {
      setDocuments(
        docsRes.value.map((d: any) => ({
          id: String(d._id || d.id),
          docType: String(d.docType || ""),
          documentNumber: d.documentNumber,
          fileKey: String(d.fileKey || ""),
          viewUrl: d.viewUrl,
          status: String(d.verificationStatus || d.status || "pending"),
          expiryDate: d.expiryDate,
          rejectionReason: d.rejectionReason,
        })),
      );
    }
    if (vehRes.status === "fulfilled" && Array.isArray(vehRes.value)) {
      setVehicles(
        vehRes.value.map((v: any) => ({
          id: String(v._id || v.id),
          categorySlug: String(v.categorySlug || "laso-mini"),
          countryCode: String(v.countryCode || prof.countryCode),
          plateNumber: String(v.plateNumber || ""),
          makeModel: String(v.makeModel || ""),
          color: String(v.color || "White"),
          year: v.year,
          passengerCapacity: v.passengerCapacity,
          cargoWeightKg: v.cargoWeightKg,
          cargoVolumeLiters: v.cargoVolumeLiters,
          inspectionStatus: String(v.inspectionStatus || "pending"),
          rejectionReason: v.rejectionReason,
          eligibleRegionSlugs: Array.isArray(v.eligibleRegionSlugs) ? v.eligibleRegionSlugs : [],
          active: prof.activeVehicleId === String(v._id || v.id),
        })),
      );
    }
    if (activeRideRes.status === "fulfilled") {
      const r = mapRide(activeRideRes.value);
      setActiveRide(r);
      if (r?.rideId) {
        driverSocket.subscribeRide(r.rideId);
        try {
          const msgs = await driverApi.getRideMessages(r.rideId);
          setActiveRide((prev) =>
            prev
              ? {
                  ...prev,
                  messages: (Array.isArray(msgs) ? msgs : []).map((m: any) => ({
                    id: String(m._id || m.id || Math.random()),
                    senderType: String(m.senderType || "rider"),
                    body: String(m.body || ""),
                    createdAt: new Date(m.createdAt || Date.now()).getTime(),
                  })),
                }
              : prev,
          );
        } catch {}
      }
    }
    if (activeParcelRes.status === "fulfilled") {
      setActiveParcel(mapParcel(activeParcelRes.value));
    }
    if (ridesListRes.status === "fulfilled") {
      const items = Array.isArray(ridesListRes.value?.items) ? ridesListRes.value.items : [];
      setRideHistory(items.map(mapRide).filter(Boolean) as LiveRideData[]);
    }
    if (parcelsListRes.status === "fulfilled" && Array.isArray(parcelsListRes.value)) {
      setParcelHistory(parcelsListRes.value.map(mapParcel).filter(Boolean) as LiveParcelData[]);
    }
    if (dailyEarnRes.status === "fulfilled") {
      const e = mapEarnings(dailyEarnRes.value, "daily", prof.currencyCode);
      setTodayEarnings(e);
      if (selectedPeriodRef.current === "daily") setPeriodEarnings(e);
    }
    if (weeklyEarnRes.status === "fulfilled") {
      const w = mapEarnings(weeklyEarnRes.value, "weekly", prof.currencyCode);
      setWeeklyEarnings(w);
      if (selectedPeriodRef.current === "weekly") setPeriodEarnings(w);
    }
    if (walletRes.status === "fulfilled" && walletRes.value) {
      const wRaw = walletRes.value;
      const cur = String(wRaw.currencyCode || prof.currencyCode || "BTN");
      setWallet({
        balanceMajor: Number(wRaw.balanceMinor ?? wRaw.availableBalanceMinor ?? 0) / 100,
        currencyCode: cur,
        commissionOwedMajor: Number(wRaw.commissionOwedMinor ?? 0) / 100,
        totalEarnedMajor: Number(wRaw.totalEarnedMinor ?? 0) / 100,
        totalWithdrawnMajor: Number(wRaw.totalWithdrawnMinor ?? 0) / 100,
      });
      if (Array.isArray(wRaw.transactions)) {
        setTransactions(
          wRaw.transactions.map((tx: any) => ({
            id: String(tx._id || tx.id || Math.random()),
            kind: String(tx.kind || "ride_earning"),
            title: String(tx.description || tx.kind || "Transaction"),
            amountMajor: Number(tx.amountMinor ?? 0) / 100,
            currencyCode: String(tx.currencyCode || cur),
            createdAt: new Date(tx.createdAt || Date.now()).getTime(),
            status: String(tx.status || "settled"),
          })),
        );
      }
    }
    if (payoutsRes.status === "fulfilled" && Array.isArray(payoutsRes.value)) {
      setPayouts(payoutsRes.value);
    }
    if (notifRes.status === "fulfilled" && Array.isArray(notifRes.value)) {
      setNotifications(
        notifRes.value.map((n: any) => ({
          id: String(n._id || n.id),
          title: String(n.title || "Notification"),
          message: String(n.body || n.message || ""),
          createdAt: new Date(n.createdAt || Date.now()).getTime(),
          read: Boolean(n.isRead || n.readAt),
          type: n.type,
        })),
      );
    }

    await refreshOffers();
  }, [refreshOffers]);

  const loadFullDashboard = useCallback(() => {
    if (dashboardInFlightRef.current) {
      return dashboardInFlightRef.current;
    }
    const promise = runLoadFullDashboard().finally(() => {
      dashboardInFlightRef.current = null;
    });
    dashboardInFlightRef.current = promise;
    return promise;
  }, [runLoadFullDashboard]);

  // Connect Socket.IO cleanly whenever authenticated
  useEffect(() => {
    const token = driverTokenStore.getAccessToken();
    if (!sessionActive || !token) {
      driverSocket.disconnect();
      return;
    }

    driverSocket.setListeners({
      onConnectedChange: setSocketConnected,
      onKycUpdated: (payload) => {
        setNotice(
          payload?.kycStatus === "approved"
            ? "Your Driver KYC was approved! You can now go online."
            : `KYC status updated: ${String(payload?.kycStatus || "updated")}`,
        );
        void loadFullDashboard();
      },
      onVehicleUpdated: (payload) => {
        setNotice(`Vehicle inspection status: ${String(payload?.inspectionStatus || "updated")}`);
        void loadFullDashboard();
      },
      onRideOffer: (payload) => {
        const offer = mapOffer(payload, "ride");
        if (!offer) return;
        setPendingOffers((prev) => {
          const filtered = prev.filter((o) => !(o.kind === "ride" && o.id === offer.id));
          return [offer, ...filtered];
        });
      },
      onParcelOffer: (payload) => {
        const offer = mapOffer(payload, "parcel");
        if (!offer) return;
        setPendingOffers((prev) => {
          const filtered = prev.filter((o) => !(o.kind === "parcel" && o.id === offer.id));
          return [offer, ...filtered];
        });
      },
      onRideStatus: () => {
        void loadFullDashboard();
      },
      onParcelStatus: () => {
        void loadFullDashboard();
      },
      onChatMessage: (payload) => {
        const msg = payload?.data || payload;
        if (!msg?.body) return;
        setActiveRide((prev) => {
          if (!prev) return prev;
          const id = String(msg._id || msg.id || Date.now());
          if (prev.messages.some((m) => m.id === id)) return prev;
          return {
            ...prev,
            messages: [
              ...prev.messages,
              {
                id,
                senderType: String(msg.senderType || "rider"),
                body: String(msg.body),
                createdAt: new Date(msg.timestamp || msg.createdAt || Date.now()).getTime(),
              },
            ],
          };
        });
      },
    });

    driverSocket.connect(token);
    return () => {
      driverSocket.disconnect();
    };
  }, [sessionActive, loadFullDashboard]);

  // Continuous live GPS watcher while online or on active trip/parcel
  useEffect(() => {
    const shouldTrack =
      sessionActive &&
      (profile?.onlineStatus === "online" ||
        profile?.onlineStatus === "on_trip" ||
        Boolean(activeRide) ||
        Boolean(activeParcel));
    if (!shouldTrack) {
      stopWatcher();
      return;
    }

    let cancelled = false;
    void startLocationWatcher((coords) => {
      if (cancelled) return;
      setDriverCoord({ latitude: coords.latitude, longitude: coords.longitude });
      void driverApi.pingLocation(coords).catch(() => {});
    }).then((sub) => {
      if (cancelled) {
        sub.remove();
        return;
      }
      watcherRef.current = sub;
    }).catch(() => {});

    return () => {
      cancelled = true;
      stopWatcher();
    };
  }, [sessionActive, profile?.onlineStatus, activeRide?.rideId, activeParcel?.id, stopWatcher]);

  // Resilient 10s sync fallback while pending KYC verification or online waiting
  useEffect(() => {
    if (!sessionActive) return;
    const isPendingKyc =
      profile?.kycStatus === "pending" ||
      profile?.kycStatus === "in_review" ||
      profile?.kycStatus === "under_review" ||
      profile?.kycStatus === "not_submitted";
    const isOnline = profile?.onlineStatus === "online";
    if (!isPendingKyc && !isOnline) return;
    const id = setInterval(() => {
      if (isOnline) void refreshOffers();
      if (isPendingKyc) void loadFullDashboard();
    }, 10000);
    return () => clearInterval(id);
  }, [sessionActive, profile?.kycStatus, profile?.onlineStatus, refreshOffers, loadFullDashboard]);

  // Initial app hydration (once on mount)
  useEffect(() => {
    if (didHydrateRef.current) return;
    didHydrateRef.current = true;
    let active = true;
    (async () => {
      try {
        const rawPrefs = await AsyncStorage.getItem(PREFS_KEY);
        if (rawPrefs && active) {
          const parsed = JSON.parse(rawPrefs);
          setPreferences((prev) => ({ ...prev, ...parsed }));
        }
      } catch {}

      try {
        const { accessToken } = await driverTokenStore.hydrate();
        if (accessToken && active) {
          await loadFullDashboard();
        }
      } catch {
        await clearSessionState();
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadFullDashboard, clearSessionState]);

  // Android hardware back navigation across Driver screens
  useEffect(() => {
    if (!sessionActive) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (showRegistration) {
        setShowRegistration(false);
        return true;
      }
      if (tab !== "home") {
        setTab("home");
        setOpenNotificationsPage(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [sessionActive, showRegistration, tab]);

  const runAction = async (fn: () => Promise<void>, successMessage?: string) => {
    setBusy(true);
    setErrorMessage("");
    setNotice("");
    try {
      await fn();
      if (successMessage) setNotice(successMessage);
    } catch (error) {
      setErrorMessage(extractApiError(error));
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (payload: {
    phone: string;
    countryCode: "BT" | "IN";
    purpose: "login" | "register";
  }) => {
    setBusy(true);
    setErrorMessage("");
    setNotice("");
    try {
      const res = await driverApi.sendOtp(payload);
      setNotice(
        res?.devOtp
          ? `Verification code sent (Dev OTP: ${res.devOtp}).`
          : "6-digit verification code sent.",
      );
      return res;
    } catch (error) {
      setErrorMessage(extractApiError(error));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (payload: {
    phone: string;
    countryCode: "BT" | "IN";
    otp: string;
    purpose: "login" | "register";
    fullName?: string;
    email?: string;
    serviceRegionSlug?: string;
  }) => {
    await runAction(async () => {
      const resp = await driverApi.verifyOtp(payload);
      await loadFullDashboard();
      if (resp?.requiresRegistration || resp?.user?.kycStatus === "not_submitted") {
        setShowRegistration(true);
      }
    }, "Signed in successfully.");
  };

  const handleToggleOnline = async (online: boolean) => {
    await runAction(async () => {
      if (online) {
        const gps = await requestAndGetCurrentLocation();
        setDriverCoord({ latitude: gps.latitude, longitude: gps.longitude });
        await driverApi.toggleOnline({
          onlineStatus: "online",
          latitude: gps.latitude,
          longitude: gps.longitude,
          vehicleId: profile?.activeVehicleId,
        });
      } else {
        await driverApi.toggleOnline({ onlineStatus: "offline" });
      }
      await loadFullDashboard();
    }, online ? "You are now Online and discoverable." : "You are now Offline.");
  };

  const handleAcceptOffer = async (offer: IncomingOfferItem) => {
    await runAction(async () => {
      setPendingOffers((prev) => prev.filter((o) => !(o.kind === offer.kind && o.id === offer.id)));
      if (offer.kind === "parcel") {
        await driverApi.acceptParcel(offer.id);
      } else {
        await driverApi.acceptRide(offer.id);
      }
      await loadFullDashboard();
      setTab("rides");
    }, offer.kind === "parcel" ? "Parcel assigned to you." : "Ride accepted!");
  };

  const handleRejectOffer = async (offer: IncomingOfferItem) => {
    await runAction(async () => {
      setPendingOffers((prev) => prev.filter((o) => !(o.kind === offer.kind && o.id === offer.id)));
      if (offer.kind === "parcel") {
        await driverApi.rejectParcel(offer.id);
      } else {
        await driverApi.rejectRide(offer.id);
      }
    }, "Offer declined.");
  };

  const exportEarningsCsv = async (contents: string) => {
    await runAction(async () => {
      const directory = FileSystem.documentDirectory;
      if (!directory) throw new Error("Document directory unavailable");
      const filename = `laso-driver-earnings-${new Date().toISOString().slice(0, 10)}.csv`;
      const uri = `${directory}${filename}`;
      await FileSystem.writeAsStringAsync(uri, contents, { encoding: FileSystem.EncodingType.UTF8 });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: "text/csv", dialogTitle: "Export Earnings CSV" });
      }
    }, "Earnings statement exported.");
  };

  if ((!fontsLoaded && !fontError) || booting) {
    return (
      <SafeAreaProvider>
        <SafeAreaView
          edges={["top", "bottom"]}
          style={{ flex: 1, backgroundColor: theme.background, alignItems: "center", justifyContent: "center" }}
        >
          <Text style={{ color: theme.text, fontSize: 16 }}>Loading LaSO Driver...</Text>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  const currentModalOffer = !activeRide && !activeParcel && pendingOffers.length > 0 ? pendingOffers[0] : null;

  return (
    <SafeAreaProvider>
      <LocalizationProvider language={language}>
        <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: theme.background }}>
          <StatusBar style={isDark ? "light" : "dark"} />
          <View style={{ flex: 1 }}>
            {!sessionActive || !profile ? (
              <AuthScreen
                theme={theme}
                loading={busy}
                error={errorMessage}
                onSendOtp={handleSendOtp}
                onVerifyOtp={handleVerifyOtp}
              />
            ) : showRegistration ? (
            <OnboardingScreen
              theme={theme}
              profile={profile}
              requirements={requirements}
              documents={documents}
              vehicles={vehicles}
              loading={busy}
              onBack={() => setShowRegistration(false)}
              onRefresh={() => runAction(loadFullDashboard)}
              onSaveProfile={(body) =>
                runAction(async () => {
                  const parts = body.fullName.trim().split(/\s+/).filter(Boolean);
                  const firstName = parts[0] || "Driver";
                  const lastName = parts.slice(1).join(" ") || undefined;
                  await driverApi.submitOnboardingProfile({
                    firstName,
                    ...(lastName ? { lastName } : {}),
                    ...(body.email ? { email: body.email } : {}),
                    ...(body.city ? { address: body.city } : {}),
                    serviceRegionSlug: body.serviceRegionSlug,
                  });
                  if (body.bankAccountLast4) {
                    await driverApi.updateMe({
                      bankAccount: { accountNumberMasked: `****${body.bankAccountLast4}` },
                    });
                  }
                  await loadFullDashboard();
                }, "Profile details saved.")
              }
              onUploadDocument={(payload) =>
                runAction(async () => {
                  const uploaded = await driverApi.uploadDocumentBase64(payload.mimeType, payload.base64Data);
                  await driverApi.registerDocument({
                    docType: payload.docType,
                    documentNumber: payload.documentNumber,
                    fileKey: uploaded.fileKey,
                    expiryDate: payload.expiryDate,
                  });
                  await loadFullDashboard();
                }, `Document ${payload.docType} uploaded for Admin review.`)
              }
              onRegisterVehicle={(payload) =>
                runAction(async () => {
                  await driverApi.registerVehicle(payload);
                  await loadFullDashboard();
                }, "Vehicle registered and submitted for Admin approval.")
              }
              onActivateVehicle={(vehicleId) =>
                runAction(async () => {
                  await driverApi.activateVehicle(vehicleId);
                  await loadFullDashboard();
                }, "Active vehicle updated.")
              }
            />
          ) : tab === "home" ? (
            <DashboardScreen
              theme={theme}
              profile={profile}
              todayEarnings={todayEarnings}
              weeklyEarnings={weeklyEarnings}
              activeRide={activeRide}
              activeParcel={activeParcel}
              driverCoord={driverCoord}
              pendingOfferCount={pendingOffers.length}
              unreadCount={unreadCount}
              socketConnected={socketConnected}
              busy={busy}
              onToggleOnline={(val) => void handleToggleOnline(val)}
              onRefreshOffers={() => void runAction(refreshOffers)}
              onOpenRides={() => setTab("rides")}
              onOpenEarnings={() => setTab("earnings")}
              onOpenNotifications={() => {
                setTab("more");
                setOpenNotificationsPage(true);
              }}
              onOpenRegistration={() => setShowRegistration(true)}
            />
          ) : tab === "rides" ? (
            <RideScreen
              theme={theme}
              busy={busy}
              isOnline={profile.onlineStatus === "online" || profile.onlineStatus === "on_trip"}
              isApproved={profile.kycStatus === "approved"}
              driverCoord={driverCoord}
              activeRide={activeRide}
              activeParcel={activeParcel}
              pendingOffers={pendingOffers}
              rideHistory={rideHistory}
              parcelHistory={parcelHistory}
              now={now}
              onAcceptOffer={handleAcceptOffer}
              onRejectOffer={handleRejectOffer}
              onMarkArrived={(rideId) =>
                runAction(async () => {
                  await driverApi.markArrived(rideId);
                  await loadFullDashboard();
                }, "Marked arrived at pickup.")
              }
              onVerifyRideOtp={(rideId, otp) =>
                runAction(async () => {
                  await driverApi.verifyRideOtp(rideId, otp);
                  await loadFullDashboard();
                }, "PIN verified — trip started.")
              }
              onCompleteRide={(rideId) =>
                runAction(async () => {
                  await driverApi.completeRide(rideId);
                  await loadFullDashboard();
                }, "Ride completed and fare settled.")
              }
              onCancelRide={(rideId, reason) =>
                runAction(async () => {
                  await driverApi.cancelRide(rideId, reason);
                  await loadFullDashboard();
                }, "Ride cancelled.")
              }
              onRatePassenger={(rideId, rating) =>
                runAction(async () => {
                  await driverApi.reviewPassenger(rideId, rating);
                  await loadFullDashboard();
                }, "Passenger rating submitted.")
              }
              onSendChatMessage={(rideId, body) =>
                runAction(async () => {
                  await driverApi.sendChatMessage(rideId, body);
                  await loadFullDashboard();
                })
              }
              onAdvanceParcel={(parcelId, body) =>
                runAction(async () => {
                  await driverApi.advanceParcelStatus(parcelId, body);
                  await loadFullDashboard();
                }, `Parcel updated to ${body.status}.`)
              }
              onUploadParcelPod={async (parcelId, mimeType, base64Data) => {
                let fileKey: string | null = null;
                await runAction(async () => {
                  const res = await driverApi.uploadParcelPodBase64(parcelId, mimeType, base64Data);
                  fileKey = res.fileKey;
                }, "POD photo uploaded.");
                return fileKey;
              }}
              onCancelParcel={(parcelId, reason) =>
                runAction(async () => {
                  await driverApi.cancelParcel(parcelId, reason);
                  await loadFullDashboard();
                }, "Parcel cancelled.")
              }
              onToggleOnline={handleToggleOnline}
              onRefresh={() => runAction(loadFullDashboard)}
            />
          ) : tab === "earnings" ? (
            <EarningsScreen
              theme={theme}
              busy={busy}
              profile={profile}
              period={selectedPeriod}
              earnings={periodEarnings}
              wallet={wallet}
              transactions={transactions}
              payouts={payouts}
              onSelectPeriod={(p) => {
                setSelectedPeriod(p);
                void runAction(() => refreshPeriodEarnings(p, profile.currencyCode));
              }}
              onRequestPayout={(amountMajor) =>
                runAction(async () => {
                  await driverApi.requestPayout(
                    Math.round(amountMajor * 100),
                    wallet?.currencyCode || profile.currencyCode,
                    profile.bankAccountLast4,
                  );
                  await loadFullDashboard();
                }, "Payout request submitted to Admin Finance.")
              }
              onExport={exportEarningsCsv}
              onRefresh={() => runAction(loadFullDashboard)}
            />
          ) : (
            <MoreScreen
              theme={theme}
              busy={busy}
              profile={profile}
              vehicles={vehicles}
              notifications={notifications}
              supportTickets={supportTickets}
              preferences={preferences}
              activeRideId={activeRide?.rideId ?? null}
              openNotifications={openNotificationsPage}
              appVersion={Constants.expoConfig?.version ?? "1.0.0"}
              onLogout={() =>
                runAction(async () => {
                  await driverApi.logout();
                  await clearSessionState();
                })
              }
              onOpenRegistration={() => setShowRegistration(true)}
              onUpdateProfile={(updates) =>
                runAction(async () => {
                  await driverApi.updateMe(updates);
                  await loadFullDashboard();
                }, "Profile updated.")
              }
              onActivateVehicle={(vehicleId) =>
                runAction(async () => {
                  await driverApi.activateVehicle(vehicleId);
                  await loadFullDashboard();
                }, "Active vehicle switched.")
              }
              onUpdatePreferences={async (updates) => {
                const next = { ...preferences, ...updates };
                setPreferences(next);
                await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(next));
              }}
              onMarkNotificationRead={(id) =>
                runAction(async () => {
                  await driverApi.markNotificationRead(id);
                  await loadFullDashboard();
                })
              }
              onSubmitSupport={(category, message) =>
                runAction(async () => {
                  const created = await driverApi.createSupportTicket(
                    `Driver Support: ${category}`,
                    message,
                    "driver_support",
                    activeRide?.rideId,
                  );
                  setSupportTickets((prev) => [
                    {
                      id: String(created?._id || created?.id || Date.now()),
                      subject: `Driver Support: ${category}`,
                      category,
                      description: message,
                      status: String(created?.status || "open"),
                      createdAt: Date.now(),
                    },
                    ...prev,
                  ]);
                }, "Support ticket submitted.")
              }
              onTriggerSos={() =>
                runAction(async () => {
                  if (!activeRide?.rideId) throw new Error("An active ride is required to raise trip SOS.");
                  const gps = driverCoord || (await requestAndGetCurrentLocation());
                  await driverApi.triggerSos(activeRide.rideId, gps.latitude, gps.longitude);
                }, "SOS Emergency alert sent to LaSO Operations!")
              }
            />
          )}
        </View>

        {errorMessage || notice ? (
          <View accessibilityLiveRegion="polite" style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
            <Panel theme={theme} style={{ padding: 10 }}>
              <Text
                accessibilityRole={errorMessage ? "alert" : "text"}
                style={{
                  color: errorMessage ? theme.error : theme.success,
                  fontSize: 12,
                  fontWeight: "600",
                }}
              >
                {errorMessage || notice}
              </Text>
            </Panel>
          </View>
        ) : null}

        {sessionActive && !showRegistration ? (
          <View
            style={{
              flexDirection: "row",
              backgroundColor: theme.surface,
              borderTopWidth: 1,
              borderTopColor: theme.border,
              paddingTop: 7,
              paddingBottom: 9,
            }}
          >
            {(
              [
                ["home", translate(language, "tabs.home"), "home-variant-outline"],
                ["rides", translate(language, "tabs.rides"), "car-clock"],
                ["earnings", translate(language, "tabs.earnings"), "chart-line"],
                ["more", translate(language, "tabs.more"), "dots-horizontal-circle-outline"],
              ] as const
            ).map(([key, label, icon]) => (
              <Pressable
                key={key}
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected: tab === key }}
                onPress={() => {
                  setTab(key);
                  setOpenNotificationsPage(false);
                  setErrorMessage("");
                  setNotice("");
                }}
                style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 3, minHeight: 48 }}
              >
                <MaterialCommunityIcons
                  name={icon}
                  size={21}
                  color={tab === key ? theme.selection.foreground : theme.muted}
                />
                <Text
                  style={{
                    color: tab === key ? theme.selection.foreground : theme.muted,
                    fontFamily: fontFamily.medium,
                    fontSize: 10,
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <IncomingRideModal
          offer={currentModalOffer}
          theme={theme}
          remainingSeconds={
            currentModalOffer ? Math.max(0, Math.ceil((currentModalOffer.expiresAt - now) / 1000)) : 0
          }
          busy={busy}
          onAccept={() => currentModalOffer && void handleAcceptOffer(currentModalOffer)}
          onReject={() => currentModalOffer && void handleRejectOffer(currentModalOffer)}
        />
        </SafeAreaView>
      </LocalizationProvider>
    </SafeAreaProvider>
  );
}
