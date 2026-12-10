export enum UserRole {
  CONSUMER = 'consumer',
  DRIVER = 'driver',
  SUPER_ADMIN = 'super_admin',
  OPS_DISPATCH = 'ops_dispatch',
  KYC_REVIEWER = 'kyc_reviewer',
  FINANCE = 'finance',
  SUPPORT = 'support',
  READ_ONLY = 'read_only',
}

export const ADMIN_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.SUPER_ADMIN,
  UserRole.OPS_DISPATCH,
  UserRole.KYC_REVIEWER,
  UserRole.FINANCE,
  UserRole.SUPPORT,
  UserRole.READ_ONLY,
]);

export enum RideStatusCode {
  DEFAULT = -1,
  CANCELED_BY_USER = 10,
  CANCELED_BY_DRIVER = 11,
  REQUESTED = 12,
  ACCEPTED = 14,
  DRIVER_ARRIVED = 15,
  ONGOING = 16,
  COMPLETED = 18,
  NO_DRIVER_AVAILABLE = 20,
}

export enum RideStatusName {
  REQUESTED = 'REQUESTED',
  SEARCHING = 'SEARCHING',
  ACCEPTED = 'ACCEPTED',
  DRIVER_ARRIVED = 'DRIVER_ARRIVED',
  ONGOING = 'ONGOING',
  COMPLETED = 'COMPLETED',
  CANCELED_BY_USER = 'CANCELED_BY_USER',
  CANCELED_BY_DRIVER = 'CANCELED_BY_DRIVER',
  NO_DRIVER_AVAILABLE = 'NO_DRIVER_AVAILABLE',
}

export const STATUS_CODE_TO_NAME: Record<RideStatusCode, RideStatusName> = {
  [RideStatusCode.DEFAULT]: RideStatusName.REQUESTED,
  [RideStatusCode.REQUESTED]: RideStatusName.REQUESTED,
  [RideStatusCode.ACCEPTED]: RideStatusName.ACCEPTED,
  [RideStatusCode.DRIVER_ARRIVED]: RideStatusName.DRIVER_ARRIVED,
  [RideStatusCode.ONGOING]: RideStatusName.ONGOING,
  [RideStatusCode.COMPLETED]: RideStatusName.COMPLETED,
  [RideStatusCode.CANCELED_BY_USER]: RideStatusName.CANCELED_BY_USER,
  [RideStatusCode.CANCELED_BY_DRIVER]: RideStatusName.CANCELED_BY_DRIVER,
  [RideStatusCode.NO_DRIVER_AVAILABLE]: RideStatusName.NO_DRIVER_AVAILABLE,
};

export const ACTIVE_RIDE_STATUS_CODES: ReadonlyArray<RideStatusCode> = [
  RideStatusCode.REQUESTED,
  RideStatusCode.ACCEPTED,
  RideStatusCode.DRIVER_ARRIVED,
  RideStatusCode.ONGOING,
];

export enum RideTypeCode {
  DAILY = 10,
  RENTAL = 11,
  OUTSTATION = 12,
  POOL = 20,
}

export enum ParcelStatus {
  CREATED = 'created',
  SEARCHING = 'searching',
  MATCHED = 'matched',
  PICKED_UP = 'picked_up',
  IN_TRANSIT = 'in_transit',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
  FAILED = 'failed',
  RETURN_REQUESTED = 'return_requested',
  RETURNED = 'returned',
  DISPUTED = 'disputed',
}

export enum ParcelVehicleType {
  BIKE = 'bike',
  AUTO = 'auto',
  MINI_CAR = 'mini_car',
  SEDAN = 'sedan',
  SUV = 'suv',
  CARGO_VAN = 'cargo_van',
  MINI_TRUCK = 'mini_truck',
  TRUCK = 'truck',
}

export enum ParcelSize {
  SMALL = 'small',
  MEDIUM = 'medium',
  LARGE = 'large',
  EXTRA_LARGE = 'extra_large',
}

export enum ParcelDistanceScope {
  LOCAL = 'local',
  INTERCITY = 'intercity',
  LONG_DISTANCE_DOMESTIC = 'long_distance_domestic',
  INTERNATIONAL = 'international',
}

export enum SupportReasonType {
  CANCELLATION_USER = 1,
  CANCELLATION_DRIVER = 2,
  SUPPORT_USER = 3,
  SUPPORT_DRIVER = 4,
  REVIEW_USER = 5,
  REVIEW_DRIVER = 6,
  SUPPORT_TICKET_USER = 7,
  SUPPORT_TICKET_DRIVER = 8,
}

export enum KycStatus {
  NOT_SUBMITTED = 'not_submitted',
  PENDING = 'pending',
  IN_REVIEW = 'in_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  SUSPENDED = 'suspended',
  EXPIRED = 'expired',
}

export enum DriverOnlineStatus {
  OFFLINE = 'offline',
  ONLINE = 'online',
  AVAILABLE = 'available',
  RESERVED = 'reserved',
  ON_TRIP = 'on_trip',
  SUSPENDED = 'suspended',
}

export enum PaymentMethod {
  CASH = 'cash',
  WALLET = 'wallet',
  CARD = 'card',
  UPI = 'upi',
  CORPORATE = 'corporate',
}

export enum PaymentStatus {
  PENDING = 'pending',
  AUTHORIZED = 'authorized',
  CAPTURED = 'captured',
  PAID = 'paid',
  FAILED = 'failed',
  REFUNDED = 'refunded',
}

export enum SupportedLocale {
  EN = 'en',
  DZ = 'dz',
  NE = 'ne',
  HI = 'hi',
  BN = 'bn',
  TE = 'te',
}
