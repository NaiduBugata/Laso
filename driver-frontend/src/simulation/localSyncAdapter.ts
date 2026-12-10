import { DriverRide } from "./types";

export interface UserCompatibleRideEvent {
  _id: string;
  status: number;
  otp: string;
  source: { type: "Point"; coordinates: [number, number]; address: string };
  destination: { type: "Point"; coordinates: [number, number]; address: string };
  cabType: string;
  fareEstimate: { estimated_total_fare: number; estimated_total_distance: string };
  driver_info: { name: string; vehicleNum: string };
  demo: true;
}

export const toUserCompatibleRideEvent = (ride: DriverRide): UserCompatibleRideEvent => ({
  _id: ride.userCompatibleId,
  status: ride.userStatusCode,
  otp: ride.otp,
  source: {
    type: "Point",
    coordinates: [ride.pickup.coordinates.latitude, ride.pickup.coordinates.longitude],
    address: ride.pickup.address,
  },
  destination: {
    type: "Point",
    coordinates: [ride.destination.coordinates.latitude, ride.destination.coordinates.longitude],
    address: ride.destination.address,
  },
  cabType: ride.vehicleCategory,
  fareEstimate: {
    estimated_total_fare: ride.fare,
    estimated_total_distance: `${ride.distanceKm.toFixed(1)} km`,
  },
  driver_info: {
    name: "LaSO Driver",
    vehicleNum: "DEMO · LaSO",
  },
  demo: true,
});

export class DeveloperLocalSyncAdapter {
  private readonly events: UserCompatibleRideEvent[] = [];

  enqueue(ride: DriverRide): void {
    if (!__DEV__) {
      throw new Error("The in-memory sync adapter is available only in development builds.");
    }
    this.events.push(toUserCompatibleRideEvent(ride));
  }

  getQueuedEvents(): UserCompatibleRideEvent[] {
    return this.events.map((event) => ({ ...event }));
  }

  clear(): void {
    this.events.splice(0, this.events.length);
  }
}

declare const __DEV__: boolean;
