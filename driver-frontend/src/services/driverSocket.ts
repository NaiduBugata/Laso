import { io, Socket } from "socket.io-client";
import { DRIVER_SOCKET_URL } from "./driverApi";

type ListenerMap = {
  onRideOffer?: (payload: any) => void;
  onParcelOffer?: (payload: any) => void;
  onKycUpdated?: (payload: any) => void;
  onVehicleUpdated?: (payload: any) => void;
  onRideStatus?: (payload: any) => void;
  onParcelStatus?: (payload: any) => void;
  onChatMessage?: (payload: any) => void;
  onConnectedChange?: (connected: boolean) => void;
};

class DriverSocketClient {
  private socket: Socket | null = null;
  private listeners: ListenerMap = {};

  setListeners(next: ListenerMap) {
    this.listeners = next;
  }

  connect(token: string) {
    this.disconnect();
    const clean = token.replace(/^Bearer\s+/i, "");
    this.socket = io(DRIVER_SOCKET_URL, {
      transports: ["websocket", "polling"],
      auth: { token: clean },
      extraHeaders: { Authorization: `Bearer ${clean}` },
      reconnection: true,
      reconnectionAttempts: 50,
      reconnectionDelay: 3000,
    });

    this.socket.on("connect", () => this.listeners.onConnectedChange?.(true));
    this.socket.on("disconnect", () => this.listeners.onConnectedChange?.(false));
    this.socket.on("driver:ride_offer", (p) => this.listeners.onRideOffer?.(p));
    this.socket.on("driver:parcel_offer", (p) => this.listeners.onParcelOffer?.(p));
    this.socket.on("driver:kyc_updated", (p) => this.listeners.onKycUpdated?.(p));
    this.socket.on("driver:vehicle_updated", (p) => this.listeners.onVehicleUpdated?.(p));
    this.socket.on("rideStatus", (p) => this.listeners.onRideStatus?.(p));
    this.socket.on("cancelRide", (p) => this.listeners.onRideStatus?.(p));
    this.socket.on("completeRide", (p) => this.listeners.onRideStatus?.(p));
    this.socket.on("parcel:status", (p) => this.listeners.onParcelStatus?.(p));
    this.socket.on("receiveChatMessage", (p) => this.listeners.onChatMessage?.(p));
  }

  subscribeRide(rideId: string) {
    this.socket?.emit("ride:subscribe", { rideId });
  }

  disconnect() {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    this.listeners.onConnectedChange?.(false);
  }
}

export const driverSocket = new DriverSocketClient();
