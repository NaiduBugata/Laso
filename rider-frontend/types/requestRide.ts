export interface RequestRideLocation {
  coordinates: [number, number]; // [latitude, longitude]
  address: string;
  name?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
}

// New interface for the ride request API payload
export interface RideRequestPayload {
  source: {
    type: "Point";
    coordinates: [number, number];
    address: string;
    city: string;
  };
  destination: {
    type: "Point";
    coordinates: [number, number];
    address: string;
    city: string;
  };
  cabType: string;
  cab_id: string;
  payment_type: "cash" | "card" | "wallet";
  request_type: number;
  promocode?: string; // Optional promo code
}

export interface RequestRideData {
  source: RequestRideLocation;
  destination: RequestRideLocation;
  rideCategory: number; // 10 for daily, 20 for pool
  status: number;
}

export interface NearbyDriversRequest {
  request_type: number;
  source: {
    latitude: number;
    longitude: number;
    city_name: string;
  };
  destination: {
    latitude: number;
    longitude: number;
    city_name: string;
  };
}

export interface NearbyDriver {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  distance: number;
  vehicleType: string;
  rating: number;
  estimatedArrival: string;
}

export interface RideType {
  id: number;
  name: string;
  image: string;
}

export interface Driver {
  _id: string;
  active_vehicle_segment: string;
  location: {
    type: string;
    coordinates: [number, number];
  };
  request_type: number[];
  heading?: number; // Optional heading in degrees (0-360)
}

export interface FareEstimate {
  taxiname: string;
  airport_charges:number;
  estimated_total_fare: number;
  distance: string;
  duration: string;
  additionalCharges: any[];
  isNightRate: boolean;
  overview_polyline: string;
  segment_id: string;
  icon: string;
  image: string;
  name: string;
  company: string;
  eta: {
    distance: string;
    duration: string;
  };
}

export interface NearbyDriversResponse {
  success: boolean;
  drivers: Driver[];
  fare_estimates: FareEstimate[];
}

export interface RequestRideMapMarker {
  id: string;
  coordinate: {
    latitude: number;
    longitude: number;
  };
  title: string;
  description: string;
  type: 'source' | 'destination';
}

// Coupon validation interfaces
export interface CouponValidationRequest {
  coupon_id: string;
  segment_id: string;
  amount: string;
}

export interface CouponValidationResponse {
  valid: boolean;
  discount: number;
  discount_type: number; // 1 for fixed amount, 2 for percentage
  message: string;
}

export interface CouponDiscount {
  isValid: boolean;
  discount: number;
  discountType: number;
  originalFare: number;
  discountedFare: number;
  message: string;
} 