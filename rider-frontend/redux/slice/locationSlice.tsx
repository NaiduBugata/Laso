import { createSlice, PayloadAction } from '@reduxjs/toolkit';


interface LocationState {
  sourceLocationSelectionType: string |null,
  destinationLocationSelectionType: string| null,
  userLocation: any | null;
  userAddress: any|null,
  userSourceAddress: string|null,
  userDestinationAddress: string| null,
  locationServicesEnabled: boolean|null,
  foregroundPermissionGranted: boolean|null,
  backgroundPermissionGranted: boolean|null,
  hasAskedForeground: boolean|false,
  hasAskedBackground:boolean| false,
  currentLocation: any|null,
  dropLocation: any|null,
  pickupLocation:any| null,
  pickupCity: string|null,
  dropCity: string|null,
}
const initialState:LocationState  = {
  sourceLocationSelectionType: null,
  destinationLocationSelectionType: null,
  userLocation: null,
  userAddress: null,
  userSourceAddress: null,
  userDestinationAddress: null,
  locationServicesEnabled: false,
  foregroundPermissionGranted: null,
  backgroundPermissionGranted: null,
  hasAskedForeground: false,
  hasAskedBackground: false,
  currentLocation: null,
  dropLocation: null,
  pickupLocation: null,
  pickupCity: null,
  dropCity: null,
};

const locationSlice = createSlice({
  name: "locationSlice",
  initialState,
  reducers: {
    setLocationServices: (state, action:PayloadAction<{isEnabled:boolean}>) => {
      state.locationServicesEnabled = action.payload.isEnabled;
    },
    setForegroundPermission: (state, action:PayloadAction<{granted:boolean}>) => {
      state.foregroundPermissionGranted = action.payload.granted;
      state.hasAskedForeground = true;
    },
    syncForegroundPermission: (state, action:PayloadAction<{granted:boolean}>) => {
      state.foregroundPermissionGranted = action.payload.granted;
    },
    setBackgroundPermission: (state, action:PayloadAction<{granted:boolean}>) => {
      state.backgroundPermissionGranted = action.payload.granted;
      state.hasAskedBackground = true;
    },
    setCurrentLocation: (state, action:PayloadAction<{currentLocation:any}>) => {
      state.currentLocation = action.payload.currentLocation;
    },
    setPickupLocation: (state, action:PayloadAction<{pickupLocation:any}>) => {
      state.pickupLocation = action.payload.pickupLocation;
    },
    setDropLocation: (state, action:PayloadAction<{dropLocation:any}>) => {
      state.dropLocation = action.payload.dropLocation;
    },
    setSourceLocationSelectionType: (state, action:PayloadAction<{type:string|null}>) => {
      state.sourceLocationSelectionType = action.payload.type;
    },
    setDestinationLocationSelectionType: (state, action:PayloadAction<{type:string|null}>) => {
      state.destinationLocationSelectionType = action.payload.type;
    },
    resetPermissions: (state) => {
      state.hasAskedForeground = false;
      state.hasAskedBackground = false;
    },
    setPickupCity: (state, action:PayloadAction<{pickupCity:string}>) => {
      state.pickupCity = action.payload.pickupCity;
    },
    setDropCity: (state, action:PayloadAction<{dropCity:string}>) => {
      state.dropCity = action.payload.dropCity;
    },
  },
});

export const {
  setLocationServices,
  setForegroundPermission,
  syncForegroundPermission,
  setBackgroundPermission,
  setCurrentLocation,
  setPickupLocation,
  setDropLocation,
  resetPermissions,
  setSourceLocationSelectionType,
  setDestinationLocationSelectionType,
  setPickupCity,
  setDropCity
} = locationSlice.actions;

export default locationSlice.reducer;
