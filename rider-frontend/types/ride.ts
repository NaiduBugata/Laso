export interface VehicleDetails {
  vehicleSegmentId: string;
  vehicleNum: string;
  vehicleModel: string;
  vehicleCompany: string;
  vehicleColor: string;
  vehicleImages: Record<string, any>;
}

export interface DriverInfo {
  _id: string;
  name: string;
  mobile: string;
  countryCode: string;
  vehicleDetails: VehicleDetails;
  image: string;
  avatar: string;
  avatarInitials?: string;
  isFictionalDemo?: boolean;
  rating?: number;
  totalRating?: number;
  arrivalEtaMinutes?: number;
}

export interface Location {
  coordinates: [number, number]; // [longitude, latitude]
  address: string;
}

export interface FareEstimate {
  estimated_total_fare: number;
  distance: string;
  duration: string;
}

export interface ActiveRide {
  _id: string;
  userId: string;
  driver_info: DriverInfo;
  source: Location;
  destination: Location;
  cabType: string;
  status: number;
  payment_type: 'cash' | 'card' | 'upi' | 'wallet';
  fareEstimate: FareEstimate;
  otp?: string | number; // OTP can be either string or number from server
  poolGroup: any | null;
  headerInfo: string;
  promoCode?: string; // Optional promo code applied to the ride
  fare?: number | any; // Optional fare details for completed rides
  driver_location?: {
    coordinates: [number, number];
    latitude: number;
    longitude: number;
    timestamp: number;
    accuracy?: number;
    speed?: number;
    heading?: number;
  }; // Socket-updated driver location
}

export interface MapMarker {
  id: string;
  coordinate: {
    latitude: number;
    longitude: number;
  };
  title: string;
  description: string;
  type: 'source' | 'destination' | 'driver';
  icon?: string;
} 