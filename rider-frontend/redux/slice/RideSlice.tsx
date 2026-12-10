import { Logger } from '@/utilities/utilityFunctions';
import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { MapLocation } from "@/src/services/maps/mapTypes";
import { RequestRideData, RequestRideLocation } from "@/types/requestRide";

interface RequestRideDraft {
  routeKey: string;
  fingerprint: string;
  data: RequestRideData;
  editVersion: number;
}

interface EnsureRequestRideDraftPayload {
  routeKey: string;
  fingerprint: string;
  data: RequestRideData;
}

interface UpdateRequestRideDraftLocationPayload {
  routeKey: string;
  fingerprint: string;
  target: "pickup" | "destination";
  location: MapLocation;
}

const initialState = {
 rideTypes: null,
 activeRide: [],
 vehicleSegments: null,
 selectedSegment: null,
 shouldNavigateToRequestRide: false, // Flag for FCM-triggered navigation
 requestRideData: null, // Data to pass when navigating to RequestRideScreen
 shouldNavigateToRideScreen: false, // Flag for FCM-triggered navigation to RideScreen
 shouldNavigateToCompletedScreen: false, // Flag for FCM-triggered navigation to RideCompletedScreen
 shouldNavigateToMainApp: false, // Flag for navigation to MAIN_APP
 requestRideDraft: null as RequestRideDraft | null,
};

const RideSlice = createSlice({
  name: "ride",
  initialState,
  reducers: {
    setRideTypes: (state, {payload} ) => {
      state.rideTypes = payload?.rideTypes
    },
    setActiveRide: (state, {payload} ) => {
      // Logger.log('Active Ride Payload',payload)
      state.activeRide = payload?.activeRide
    },
    setVehicleSegments: (state, {payload} ) => {
      state.vehicleSegments = payload?.vehicleSegments
    },
    setSelectedSegment: (state, {payload} ) => {
      state.selectedSegment = payload?.selectedSegment
    },
    setShouldNavigateToRequestRide: (state, {payload} ) => {
      state.shouldNavigateToRequestRide = payload?.shouldNavigate;
      if (payload?.requestRideData) {
        state.requestRideData = payload.requestRideData;
      }
    },
    setShouldNavigateToRideScreen: (state, {payload} ) => {
      state.shouldNavigateToRideScreen = payload?.shouldNavigate
    },
    setShouldNavigateToCompletedScreen: (state, {payload} ) => {
      state.shouldNavigateToCompletedScreen = payload?.shouldNavigate
    },
    setShouldNavigateToMainApp: (state, {payload} ) => {
      state.shouldNavigateToMainApp = payload?.shouldNavigate
    },
    clearRequestRideData: (state) => {
      state.requestRideData = null;
    },
    ensureRequestRideDraft: (
      state,
      action: PayloadAction<EnsureRequestRideDraftPayload>,
    ) => {
      const { routeKey, fingerprint, data } = action.payload;
      if (
        state.requestRideDraft?.routeKey !== routeKey ||
        state.requestRideDraft?.fingerprint !== fingerprint
      ) {
        state.requestRideDraft = {
          routeKey,
          fingerprint,
          data,
          editVersion: 0,
        };
      }
    },
    updateRequestRideDraftLocation: (
      state,
      action: PayloadAction<UpdateRequestRideDraftLocationPayload>,
    ) => {
      const { routeKey, fingerprint, target, location } = action.payload;
      const draft = state.requestRideDraft;
      if (
        !draft ||
        draft.routeKey !== routeKey ||
        draft.fingerprint !== fingerprint
      ) {
        return;
      }

      const coordinates: [number, number] = [
        location.latitude,
        location.longitude,
      ];
      const locationKey = target === "pickup" ? "source" : "destination";
      const updatedLocation: RequestRideLocation = {
        ...draft.data[locationKey],
        coordinates,
        address: location.address || "Address unavailable",
        name: location.name,
        city: location.city,
        state: location.state,
        country: location.country,
        postalCode: location.postalCode,
      };
      draft.data = {
        ...draft.data,
        [locationKey]: updatedLocation,
      };
      draft.editVersion += 1;
    },
    clearRequestRideDraft: (state) => {
      state.requestRideDraft = null;
    },
  },
});

export const {
    setRideTypes,
    setActiveRide,
    setVehicleSegments,
    setSelectedSegment,
    setShouldNavigateToRequestRide,
    setShouldNavigateToRideScreen,
    setShouldNavigateToCompletedScreen,
    setShouldNavigateToMainApp,
    clearRequestRideData,
    ensureRequestRideDraft,
    updateRequestRideDraftLocation,
    clearRequestRideDraft,
} = RideSlice.actions;

export default RideSlice.reducer;
