interface PostReqParams {
  url: string;
  data?: any;
  headers?: any;
  server?: number;
}

type Slide = {
  title: string;
  description: string;
  image: any;
};

interface Ride {
  rideDetails: any;
  fareEstimate: any;
  _id: string;
  userId: { avatar: string; name: string; phone: string };
  source: { type: string; address: string; coordinates: [number, number] };
  destination: { type: string; address: string; coordinates: [number, number] };
  cabType: string;
  price: string;
  status: string;
  payment_type: string;
  createdAt: string;
}

interface RideRequestProps {
  rides: Ride[];
  onAccept: (id: string) => void;
  onReject: (id: string) => void;
}

interface SwipeableCardProps {
  ride: Ride;
  index: number;
  onAccept: (id: string) => void;
  onReject: (id: string) => void;
  totalCards: number;
}

interface FareEstimate {
  total_distance: string;
  total_time: string;
  total_payment: string;
}

interface FareDetails {
  actual_time_taken: string;
  actual_distance_covered: string;
  base_fare: string;
  total_fare: string;
  platform_fee: string;
  driver_cut: string;
}

interface Location {
  type: string;
  address: string;
  coordinates: [number, number];
  latitude: number;
  longitude: number;
}

interface User {
  avatar: string;
  name: string;
  phone: string;
}

interface RideDetails {
  __v: number;
  _id: string;
  cabType: string;
  createdAt: string;
  destination: Location;
  id: string;
  otp: string | null;
  payment_type: "cash" | "card" | "wallet"; // Add more types as needed
  source: Location;
  startTime: string;
  status: RideStatus; // Assuming RideStatus enum includes 'requested', 'accepted', etc.
  userId: string;
}

interface RideCardProps {
  _id: string;
  fareEstimate: FareEstimate;
  cabType: string;
  payment_type: "cash" | "card" | "wallet"; // Add more types as needed
  source: Location;
  destination: Location;
  userId: User;
  onAccept: () => void;
  onReject: () => void;
}

interface acceptedRide {
  _id: string;
  cabType: string;
  createdAt: string;
  destination: { lat: number; long: number };
  driverId: string;
  source: { lat: number; long: number };
  status: string;
  userId: string;
  payment_type: string;
}
interface KycDetail {
  first_name?: string;
  last_name?: string;
  email?: string;
  dob?: string;
  gender?: string;
  self_auth?: {
    selfie_image?: string;
    selfie_with_aadhar: string;
  };
  driving_licence?: {
    number: string;
    date: string;
    front_image: string;
    back_image: string;
  };
  aadhar_card?: {
    number: string;
    front_image: string;
    back_image: string;
  };
  pan_card?: {
    number: string;
    front_image: string;
  };
  police_verification?: {
    front_image: string;
  };
}

interface VehicleDetails {
    name: string;
    number: string;
    color: string;
    segment_type: string;
    numberPlate: string;
    vehicleName: string;
}

interface RideData {
    route_path: string;
    source: string;
    destination: string;
    vehicle_details: VehicleDetails;
    status: string;
    payment_mode: string;
    fare_estimate: FareEstimate;
    fare_details: FareDetails;
    created_on: string;
}

interface AppVersion {
  app_version: string;
  app_url: string;
}

interface ServerMaintains {
  status: boolean;
  message: string;
}

interface ServiceDetails {
  server_maintains: ServerMaintains;
}

interface VersionResponse {
  status: boolean;
  data: {
    app_version: AppVersion;
    service_details: ServiceDetails;
  };
}

interface VersionCheckerProps {
  apiBaseUrl: string;
}

interface ApiResponse {
  success: boolean;
  data: {
    // Define the structure of the data you expect
    // For example:
    rideId: string;
    // Add other properties as needed
  };
}