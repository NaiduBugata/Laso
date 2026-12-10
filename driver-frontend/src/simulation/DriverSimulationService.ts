import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  DEMO_LOGIN_OTP,
  DriverNotification,
  DriverRide,
  DriverState,
  DriverTransaction,
  DocumentKey,
  RegistrationStatus,
  ScheduledRide,
  SHARED_RIDE_OTP,
  SimulationScenario,
  USER_RIDE_STATUS,
  VehicleCategory,
} from "./types";
import { normalizeLanguage } from "../localization";

const STORAGE_KEY = "lasso.driver.simulation.v1";
const DEFAULT_LATENCY_MS = 220;
const COMMISSION_RATE = 0.2;
const REQUEST_WINDOW_MS = 35_000;
const TRIP_DURATION_SECONDS = 16;
const DEFAULT_CENTER = { latitude: 26.9124, longitude: 75.7873 };

const VEHICLE_RATES: Record<VehicleCategory, { base: number; perKm: number }> = {
  Bike: { base: 30, perKm: 8 },
  Auto: { base: 45, perKm: 12 },
  "LaSO Mini": { base: 65, perKm: 15 },
  "LaSO Sedan": { base: 90, perKm: 19 },
};

const DEMO_REQUESTS = [
  {
    passenger: { name: "Riya M.", rating: 4.9, maskedPhone: "•••• •• 2841" },
    pickup: { address: "C-Scheme, Jaipur", coordinates: DEFAULT_CENTER },
    destination: {
      address: "MI Road, Jaipur",
      coordinates: { latitude: 26.9196, longitude: 75.8011 },
    },
    vehicleCategory: "LaSO Mini" as VehicleCategory,
    paymentMethod: "online" as const,
  },
  {
    passenger: { name: "Kabir S.", rating: 4.8, maskedPhone: "•••• •• 6032" },
    pickup: {
      address: "Bani Park, Jaipur",
      coordinates: { latitude: 26.9301, longitude: 75.7904 },
    },
    destination: {
      address: "Hawa Mahal, Jaipur",
      coordinates: { latitude: 26.9239, longitude: 75.8267 },
    },
    vehicleCategory: "Auto" as VehicleCategory,
    paymentMethod: "cash" as const,
  },
  {
    passenger: { name: "Anaya R.", rating: 5, maskedPhone: "•••• •• 7190" },
    pickup: {
      address: "Vaishali Nagar, Jaipur",
      coordinates: { latitude: 26.9112, longitude: 75.7436 },
    },
    destination: {
      address: "Jaipur Junction",
      coordinates: { latitude: 26.9196, longitude: 75.7885 },
    },
    vehicleCategory: "Bike" as VehicleCategory,
    paymentMethod: "cash" as const,
  },
];

const delay = (milliseconds: number): Promise<void> =>
  milliseconds > 0
    ? new Promise((resolve) => setTimeout(resolve, milliseconds))
    : Promise.resolve();

const distanceBetween = (
  start: { latitude: number; longitude: number },
  end: { latitude: number; longitude: number },
): number => {
  const radians = (value: number) => (value * Math.PI) / 180;
  const dLat = radians(end.latitude - start.latitude);
  const dLng = radians(end.longitude - start.longitude);
  const startLat = radians(start.latitude);
  const endLat = radians(end.latitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(startLat) * Math.cos(endLat) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const nextState = (state: DriverState): DriverState => ({
  ...state,
  profile: {
    ...state.profile,
    documents: { ...state.profile.documents },
  },
  currentRide: state.currentRide ? { ...state.currentRide } : null,
  rideHistory: state.rideHistory.map((ride) => ({ ...ride })),
  scheduledRides: state.scheduledRides.map((ride) => ({ ...ride })),
  transactions: state.transactions.map((transaction) => ({ ...transaction })),
  notifications: state.notifications.map((notification) => ({ ...notification })),
  supportTickets: state.supportTickets.map((ticket) => ({ ...ticket })),
  settings: { ...state.settings },
});

const makeSeedRide = (
  id: string,
  hoursAgo: number,
  destination: string,
  fare: number,
  category: VehicleCategory,
): DriverRide => {
  const commission = Math.round(fare * COMMISSION_RATE);
  const requestedAt = Date.now() - hoursAgo * 60 * 60 * 1000;
  return {
    id,
    userCompatibleId: `LaSO-DEMO-${id}`,
    status: "completed",
    userStatusCode: USER_RIDE_STATUS.completed,
    requestedAt,
    expiresAt: requestedAt,
    acceptedAt: requestedAt,
    arrivedAt: requestedAt,
    startedAt: requestedAt,
    completedAt: requestedAt + 20 * 60 * 1000,
    durationSeconds: 1200,
    passenger: { name: "Passenger", rating: 4.8, maskedPhone: "•••• •• 0000" },
    pickup: { address: "C-Scheme, Jaipur", coordinates: DEFAULT_CENTER },
    destination: {
      address: destination,
      coordinates: { latitude: 26.9196, longitude: 75.8011 },
    },
    vehicleCategory: category,
    distanceKm: 4.2,
    etaMinutes: 18,
    fare,
    commission,
    incentive: 0,
    driverEarning: fare - commission,
    otp: SHARED_RIDE_OTP,
    paymentMethod: "online",
    paymentStatus: "confirmed",
    passengerRating: 5,
    demo: true,
  };
};

export const createInitialState = (): DriverState => {
  const recentRide = makeSeedRide("SEED-001", 2, "MI Road, Jaipur", 130, "LaSO Mini");
  const priorRide = makeSeedRide("SEED-002", 27, "Hawa Mahal, Jaipur", 94, "Auto");
  return {
    sessionActive: false,
    profile: {
      name: "Aarav Sharma",
      phoneSuffix: "0000",
      city: "Jaipur",
      rating: 4.92,
      completedRides: 128,
      acceptanceRate: 92,
      cancellationRate: 3,
      registrationStatus: "approved",
      verificationReason: null,
      documents: {
        profilePhoto: true,
        drivingLicence: true,
        aadhaar: true,
        pan: true,
        vehicleRC: true,
        insurance: true,
        vehiclePhotos: true,
      },
      vehicleCategory: "LaSO Mini",
      vehicleModel: "Swift Dzire",
      registrationNumber: "RJ-14-XXXX",
      bankAccountLastFour: "0000",
    },
    isOnline: false,
    currentRide: null,
    rideHistory: [recentRide, priorRide],
    scheduledRides: [],
    walletBalance: recentRide.driverEarning + priorRide.driverEarning,
    transactions: [recentRide, priorRide].map((ride) => ({
      id: `TX-${ride.id}`,
      kind: "ride_earning" as const,
      title: `Ride earning · ${ride.id}`,
      amount: ride.driverEarning,
      createdAt: ride.completedAt ?? ride.requestedAt,
      status: "paid" as const,
      rideId: ride.id,
    })),
    notifications: [
      {
        id: "welcome",
        title: "Welcome to LaSO Driver",
        message: "All rides and payments in this app are local demonstrations.",
        createdAt: Date.now(),
        read: false,
      },
    ],
    supportTickets: [],
    settings: {
      darkMode: false,
      themePreference: "system",
      language: "en",
      latencyMs: DEFAULT_LATENCY_MS,
      scenario: "normal",
    },
    requestSequence: 0,
  };
};

const activeStatuses = new Set([
  "requested",
  "accepted",
  "arrived",
  "in_progress",
  "payment_pending",
]);

const requireRide = (state: DriverState): DriverRide => {
  if (!state.currentRide || !activeStatuses.has(state.currentRide.status)) {
    throw new Error("There is no active demo ride for this action.");
  }
  return state.currentRide;
};

const persist = async (state: DriverState): Promise<DriverState> => {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return state;
  } catch (error) {
    throw new Error(`Could not persist driver demo data: ${String(error)}`);
  }
};

const pause = (state: DriverState) => delay(state.settings.latencyMs);

const addNotification = (
  state: DriverState,
  title: string,
  message: string,
): DriverNotification => ({
  id: `NOT-${Date.now()}-${state.notifications.length}`,
  title,
  message,
  createdAt: Date.now(),
  read: false,
});

const makeRide = (state: DriverState, sequence: number): DriverRide => {
  const fixture = DEMO_REQUESTS[(sequence - 1) % DEMO_REQUESTS.length];
  const rawDistance = distanceBetween(fixture.pickup.coordinates, fixture.destination.coordinates);
  const distanceKm = Math.max(1.2, Math.round(rawDistance * 1.35 * 10) / 10);
  const rates = VEHICLE_RATES[fixture.vehicleCategory];
  const fare = Math.round(rates.base + distanceKm * rates.perKm);
  const commission = Math.round(fare * COMMISSION_RATE);
  const incentive = sequence % 3 === 1 ? 20 : 0;
  const now = Date.now();
  const id = `LaSO-DEMO-DRIVER-${String(sequence).padStart(4, "0")}`;
  return {
    id,
    userCompatibleId: id,
    status: "requested",
    userStatusCode: USER_RIDE_STATUS.requested,
    requestedAt: now,
    expiresAt: now + REQUEST_WINDOW_MS,
    durationSeconds: TRIP_DURATION_SECONDS,
    passenger: fixture.passenger,
    pickup: fixture.pickup,
    destination: fixture.destination,
    vehicleCategory: fixture.vehicleCategory,
    distanceKm,
    etaMinutes: Math.max(5, Math.round(distanceKm * 3.2)),
    fare,
    commission,
    incentive,
    driverEarning: fare - commission + incentive,
    otp: SHARED_RIDE_OTP,
    paymentMethod: fixture.paymentMethod,
    paymentStatus: "pending",
    demo: true,
  };
};

const pushHistory = (state: DriverState, ride: DriverRide) => {
  state.rideHistory = [ride, ...state.rideHistory.filter((item) => item.id !== ride.id)];
};

export const DriverSimulationService = {
  demoOtp: DEMO_LOGIN_OTP,
  sharedRideOtp: SHARED_RIDE_OTP,
  commissionRate: COMMISSION_RATE,
  vehicleRates: VEHICLE_RATES,

  async load(): Promise<DriverState> {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    let loadedState: DriverState;
    let migrateLanguage = false;
    try {
      const saved = JSON.parse(raw) as Partial<DriverState>;
      const initial = createInitialState();
      if (!saved.profile || !saved.settings || !Array.isArray(saved.rideHistory)) {
        throw new Error("Stored profile is missing required fields.");
      }
      const language = normalizeLanguage(saved.settings.language);
      migrateLanguage = saved.settings.language !== language;
      loadedState = {
        ...initial,
        ...saved,
        profile: {
          ...initial.profile,
          ...saved.profile,
          documents: {
            ...initial.profile.documents,
            ...saved.profile.documents,
          },
        },
        settings: {
          ...initial.settings,
          ...saved.settings,
          language,
        },
        rideHistory: saved.rideHistory,
        scheduledRides: Array.isArray(saved.scheduledRides) ? saved.scheduledRides : [],
        transactions: Array.isArray(saved.transactions) ? saved.transactions : [],
        notifications: Array.isArray(saved.notifications) ? saved.notifications : [],
        supportTickets: Array.isArray(saved.supportTickets) ? saved.supportTickets : [],
      };
    } catch (error) {
      throw new Error(`Saved driver demo data is invalid: ${String(error)}`);
    }
    return migrateLanguage ? persist(loadedState) : loadedState;
  },

  async reset(): Promise<DriverState> {
    try {
      await AsyncStorage.removeItem(STORAGE_KEY);
      return createInitialState();
    } catch (error) {
      throw new Error(`Could not reset driver demo data: ${String(error)}`);
    }
  },

  async login(state: DriverState, phone: string, otp: string): Promise<DriverState> {
    await pause(state);
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10) throw new Error("Enter a valid 10-digit demo phone number.");
    if (otp !== DEMO_LOGIN_OTP) throw new Error("The demo login code does not match.");
    const next = nextState(state);
    next.sessionActive = true;
    next.profile.phoneSuffix = digits.slice(-4);
    return persist(next);
  },

  async logout(state: DriverState): Promise<DriverState> {
    const next = nextState(state);
    next.sessionActive = false;
    next.isOnline = false;
    return persist(next);
  },

  async setOnline(state: DriverState, isOnline: boolean): Promise<DriverState> {
    await pause(state);
    if (isOnline && state.profile.registrationStatus !== "approved") {
      throw new Error("The demo driver must be approved before going online.");
    }
    const next = nextState(state);
    next.isOnline = isOnline;
    return persist(next);
  },

  async requestRide(state: DriverState): Promise<DriverState> {
    await pause(state);
    if (!state.isOnline) throw new Error("Go online before receiving demo requests.");
    if (state.settings.scenario === "service_error") {
      throw new Error("Injected local demo error; no network request was made.");
    }
    if (state.settings.scenario === "no_requests") {
      throw new Error("No demo requests are available in this scenario.");
    }
    if (state.currentRide && activeStatuses.has(state.currentRide.status)) {
      throw new Error("Complete or close the active demo ride first.");
    }
    const next = nextState(state);
    next.requestSequence += 1;
    next.currentRide = makeRide(next, next.requestSequence);
    next.notifications.unshift(
      addNotification(next, "New ride request", "A passenger request is ready for review."),
    );
    return persist(next);
  },

  async acceptRide(state: DriverState): Promise<DriverState> {
    await pause(state);
    const ride = requireRide(state);
    if (ride.status !== "requested") throw new Error("Only a new request can be accepted.");
    if (Date.now() >= ride.expiresAt) throw new Error("This request has expired.");
    const next = nextState(state);
    next.currentRide!.status = "accepted";
    next.currentRide!.userStatusCode = USER_RIDE_STATUS.accepted;
    next.currentRide!.acceptedAt = Date.now();
    return persist(next);
  },

  async rejectRide(state: DriverState): Promise<DriverState> {
    await pause(state);
    const ride = requireRide(state);
    if (ride.status !== "requested") throw new Error("Only a new request can be rejected.");
    const next = nextState(state);
    next.currentRide!.status = "rejected";
    next.currentRide!.userStatusCode = USER_RIDE_STATUS.cancelledByDriver;
    pushHistory(next, next.currentRide!);
    return persist(next);
  },

  async expireRide(state: DriverState): Promise<DriverState> {
    const ride = requireRide(state);
    if (ride.status !== "requested" || Date.now() < ride.expiresAt) return state;
    const next = nextState(state);
    next.currentRide!.status = "expired";
    next.currentRide!.userStatusCode = USER_RIDE_STATUS.noDriverAvailable;
    pushHistory(next, next.currentRide!);
    return persist(next);
  },

  async markArrived(state: DriverState): Promise<DriverState> {
    await pause(state);
    const ride = requireRide(state);
    if (ride.status !== "accepted") throw new Error("Arrival can only be marked after accepting.");
    const next = nextState(state);
    next.currentRide!.status = "arrived";
    next.currentRide!.userStatusCode = USER_RIDE_STATUS.arrived;
    next.currentRide!.arrivedAt = Date.now();
    return persist(next);
  },

  async startTrip(state: DriverState, otp: string): Promise<DriverState> {
    await pause(state);
    const ride = requireRide(state);
    if (ride.status !== "arrived") throw new Error("Verify the passenger only after arrival.");
    if (otp !== ride.otp) throw new Error("The passenger demo OTP is incorrect.");
    const next = nextState(state);
    next.currentRide!.status = "in_progress";
    next.currentRide!.userStatusCode = USER_RIDE_STATUS.in_progress;
    next.currentRide!.startedAt = Date.now();
    return persist(next);
  },

  async completeTrip(state: DriverState): Promise<DriverState> {
    await pause(state);
    const ride = requireRide(state);
    if (ride.status !== "in_progress") throw new Error("Only an active trip can be completed.");
    const elapsed = (Date.now() - (ride.startedAt ?? Date.now())) / 1000;
    if (elapsed < ride.durationSeconds) {
      throw new Error("The simulated route is still in progress.");
    }
    const next = nextState(state);
    next.currentRide!.status = "payment_pending";
    next.currentRide!.completedAt = Date.now();
    return persist(next);
  },

  async confirmPayment(state: DriverState): Promise<DriverState> {
    await pause(state);
    const ride = requireRide(state);
    if (ride.status !== "payment_pending") {
      throw new Error("Payment can only be confirmed after the trip ends.");
    }
    const next = nextState(state);
    const completed = next.currentRide!;
    completed.status = "completed";
    completed.userStatusCode = USER_RIDE_STATUS.completed;
    completed.paymentStatus = "confirmed";
    completed.completedAt = Date.now();
    next.walletBalance += completed.driverEarning;
    next.profile.completedRides += 1;
    next.transactions.unshift({
      id: `TX-${completed.id}`,
      kind: "ride_earning",
      title: `Ride earning · ${completed.id}`,
      amount: completed.driverEarning,
      createdAt: completed.completedAt,
      status: "paid",
      rideId: completed.id,
    });
    pushHistory(next, completed);
    next.notifications.unshift(
      addNotification(next, "Earning added", `₹${completed.driverEarning} demo earning recorded.`),
    );
    const todayCutoff = Date.now() - 24 * 60 * 60 * 1000;
    const completedToday = next.rideHistory.filter(
      (item) => item.status === "completed" && (item.completedAt ?? item.requestedAt) >= todayCutoff,
    ).length;
    const targetBonusAlreadyPaid = next.transactions.some(
      (item) => item.kind === "incentive" && item.createdAt >= todayCutoff,
    );
    if (completedToday >= 12 && !targetBonusAlreadyPaid) {
      const bonus = 250;
      next.walletBalance += bonus;
      next.transactions.unshift({
        id: `INCENTIVE-DAILY-${Date.now()}`,
        kind: "incentive",
        title: "12-ride daily target bonus · demo",
        amount: bonus,
        createdAt: Date.now(),
        status: "paid",
      });
      next.notifications.unshift(
        addNotification(next, "Daily target achieved", `₹${bonus} demo bonus added to your wallet.`),
      );
    }
    return persist(next);
  },

  async ratePassenger(state: DriverState, rating: number): Promise<DriverState> {
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new Error("Choose a passenger rating from 1 to 5.");
    }
    const ride = requireRide(state);
    if (ride.status !== "completed") throw new Error("Rate a passenger after payment confirmation.");
    const next = nextState(state);
    next.currentRide!.passengerRating = rating;
    pushHistory(next, next.currentRide!);
    return persist(next);
  },

  async cancelRide(state: DriverState, reason: string): Promise<DriverState> {
    await pause(state);
    const ride = requireRide(state);
    if (!["accepted", "arrived"].includes(ride.status)) {
      throw new Error("A ride can only be cancelled before the trip starts.");
    }
    if (!reason.trim()) throw new Error("Choose a cancellation reason.");
    const next = nextState(state);
    next.currentRide!.status = "cancelled";
    next.currentRide!.userStatusCode = USER_RIDE_STATUS.cancelledByDriver;
    next.currentRide!.cancellationReason = reason;
    next.profile.cancellationRate = Math.min(100, next.profile.cancellationRate + 1);
    pushHistory(next, next.currentRide!);
    return persist(next);
  },

  async markNoShow(state: DriverState): Promise<DriverState> {
    const ride = requireRide(state);
    if (ride.status !== "arrived") throw new Error("No-show is available after marking arrival.");
    const next = nextState(state);
    next.currentRide!.status = "no_show";
    next.currentRide!.userStatusCode = USER_RIDE_STATUS.cancelledByDriver;
    pushHistory(next, next.currentRide!);
    return persist(next);
  },

  async submitRegistration(state: DriverState): Promise<DriverState> {
    await pause(state);
    const profile = state.profile;
    if (!profile.name.trim() || !profile.vehicleModel.trim() || !profile.registrationNumber.trim()) {
      throw new Error("Add your demo name, vehicle model, and registration.");
    }
    const missing = Object.entries(profile.documents).filter(([, present]) => !present);
    if (missing.length) throw new Error("Add all sample document previews before submitting.");
    const next = nextState(state);
    next.profile.registrationStatus = "pending";
    next.profile.verificationReason = null;
    next.isOnline = false;
    next.notifications.unshift(
      addNotification(next, "Demo application submitted", "Sample documents are queued for simulated review."),
    );
    return persist(next);
  },

  async updateProfile(
    state: DriverState,
    updates: Partial<Pick<DriverState["profile"], "name" | "city" | "vehicleCategory" | "vehicleModel" | "registrationNumber">>,
  ): Promise<DriverState> {
    const next = nextState(state);
    next.profile = { ...next.profile, ...updates };
    return persist(next);
  },

  async setDocumentPreview(state: DriverState, key: DocumentKey, present: boolean): Promise<DriverState> {
    const next = nextState(state);
    next.profile.documents[key] = present;
    if (next.profile.registrationStatus === "approved") {
      next.profile.registrationStatus = "in_progress";
    }
    return persist(next);
  },

  async simulateVerification(
    state: DriverState,
    status: Extract<RegistrationStatus, "approved" | "rejected">,
  ): Promise<DriverState> {
    if (state.profile.registrationStatus !== "pending") {
      throw new Error("Submit the demo registration before reviewing it.");
    }
    const next = nextState(state);
    next.profile.registrationStatus = status;
    next.profile.verificationReason =
      status === "rejected" ? "Sample vehicle photo needs a clearer preview." : null;
    next.notifications.unshift(
      addNotification(
        next,
        status === "approved" ? "Demo profile approved" : "Demo profile needs changes",
        status === "approved"
          ? "You can now use the online driver demonstration."
          : "Update the sample preview and resubmit.",
      ),
    );
    return persist(next);
  },

  async scheduleRide(state: DriverState): Promise<DriverState> {
    await pause(state);
    if (state.settings.scenario === "service_error") {
      throw new Error("Injected local demo error; no network request was made.");
    }
    const next = nextState(state);
    const sequence = next.scheduledRides.length + 1;
    const ride: ScheduledRide = {
      id: `LaSO-SCHEDULED-DEMO-${String(sequence).padStart(3, "0")}`,
      label: "Tomorrow · 9:00 AM",
      pickup: "C-Scheme, Jaipur",
      destination: "Jaipur Junction",
      vehicleCategory: "LaSO Mini",
      estimatedFare: 145,
      status: "scheduled",
    };
    next.scheduledRides.unshift(ride);
    next.notifications.unshift(
      addNotification(next, "Demo ride scheduled", `${ride.label}; local reminder only.`),
    );
    return persist(next);
  },

  async dispatchScheduledRide(state: DriverState, id: string): Promise<DriverState> {
    const ride = state.scheduledRides.find((entry) => entry.id === id);
    if (!ride || ride.status !== "scheduled") throw new Error("This scheduled demo ride is unavailable.");
    if (!state.isOnline) throw new Error("Go online to dispatch a scheduled demo ride.");
    if (state.currentRide && activeStatuses.has(state.currentRide.status)) {
      throw new Error("Complete or close the active demo ride first.");
    }
    const next = nextState(state);
    next.scheduledRides = next.scheduledRides.map((entry) =>
      entry.id === id ? { ...entry, status: "dispatched" } : entry,
    );
    next.requestSequence += 1;
    next.currentRide = makeRide(next, next.requestSequence);
    return persist(next);
  },

  async requestWithdrawal(state: DriverState, amount: number): Promise<DriverState> {
    await pause(state);
    if (!Number.isFinite(amount) || amount < 100) throw new Error("Minimum demo payout is ₹100.");
    if (amount > state.walletBalance) throw new Error("The demo wallet balance is too low.");
    const next = nextState(state);
    next.walletBalance -= amount;
    next.transactions.unshift({
      id: `PAYOUT-${Date.now()}`,
      kind: "withdrawal",
      title: "Demo payout request",
      amount: -amount,
      createdAt: Date.now(),
      status: "processing",
    });
    next.notifications.unshift(
      addNotification(next, "Demo payout requested", "No bank transfer was initiated."),
    );
    return persist(next);
  },

  async settleWithdrawal(state: DriverState, id: string): Promise<DriverState> {
    const transaction = state.transactions.find((entry) => entry.id === id);
    if (!transaction || transaction.kind !== "withdrawal" || transaction.status !== "processing") {
      throw new Error("No pending demo payout matches this action.");
    }
    const next = nextState(state);
    next.transactions = next.transactions.map((entry) =>
      entry.id === id ? { ...entry, status: "paid" } : entry,
    );
    return persist(next);
  },

  async sendPassengerMessage(state: DriverState, message: string): Promise<DriverState> {
    const ride = requireRide(state);
    if (!["accepted", "arrived", "in_progress"].includes(ride.status)) {
      throw new Error("Passenger messages are available during an active pickup or trip.");
    }
    if (!message.trim()) throw new Error("Choose or enter a demo message.");
    const next = nextState(state);
    next.notifications.unshift(
      addNotification(next, "Demo message sent", `Local preview to ${ride.passenger.name}: ${message}`),
    );
    return persist(next);
  },

  async addSupportTicket(state: DriverState, category: string, message: string): Promise<DriverState> {
    await pause(state);
    if (state.settings.scenario === "service_error") {
      throw new Error("Injected local demo error; no support request was sent.");
    }
    if (!category.trim() || !message.trim()) throw new Error("Choose a category and describe the issue.");
    const next = nextState(state);
    next.supportTickets.unshift({
      id: `SUPPORT-DEMO-${Date.now()}`,
      category,
      message: message.trim(),
      createdAt: Date.now(),
      status: "received",
      demo: true,
    });
    next.notifications.unshift(
      addNotification(next, "Demo support request saved", "This request stayed on this device."),
    );
    return persist(next);
  },

  async addSafetyDemo(state: DriverState): Promise<DriverState> {
    const next = nextState(state);
    next.notifications.unshift(
      addNotification(next, "Safety demonstration", "No emergency contact or service was contacted."),
    );
    return persist(next);
  },

  async markNotificationsRead(state: DriverState): Promise<DriverState> {
    const next = nextState(state);
    next.notifications = next.notifications.map((notification) => ({ ...notification, read: true }));
    return persist(next);
  },

  async updateSettings(
    state: DriverState,
    updates: Partial<DriverState["settings"]>,
  ): Promise<DriverState> {
    const next = nextState(state);
    next.settings = { ...next.settings, ...updates };
    return persist(next);
  },
};

export const getRideProgress = (ride: DriverRide, now: number): number => {
  if (ride.status !== "in_progress" || !ride.startedAt) return 0;
  return Math.min(1, Math.max(0, (now - ride.startedAt) / (ride.durationSeconds * 1000)));
};

export const getEarningsForPeriod = (
  rides: DriverRide[],
  period: "today" | "week" | "month",
  now = Date.now(),
  transactions: DriverTransaction[] = [],
) => {
  const durations = { today: 24, week: 24 * 7, month: 24 * 30 };
  const cutoff = now - durations[period] * 60 * 60 * 1000;
  const completed = rides.filter(
    (ride) => ride.status === "completed" && (ride.completedAt ?? ride.requestedAt) >= cutoff,
  );
  const gross = completed.reduce((sum, ride) => sum + ride.fare, 0);
  const commission = completed.reduce((sum, ride) => sum + ride.commission, 0);
  const paidIncentives = transactions.filter(
    (transaction) =>
      transaction.kind === "incentive" &&
      transaction.status === "paid" &&
      transaction.createdAt >= cutoff,
  );
  const incentives =
    completed.reduce((sum, ride) => sum + ride.incentive, 0) +
    paidIncentives.reduce((sum, transaction) => sum + transaction.amount, 0);
  const net =
    completed.reduce((sum, ride) => sum + ride.driverEarning, 0) +
    paidIncentives.reduce((sum, transaction) => sum + transaction.amount, 0);
  return { count: completed.length, gross, commission, incentives, net };
};
