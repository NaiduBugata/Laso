import { Action, combineReducers, configureStore, ThunkAction } from "@reduxjs/toolkit";
import { persistStore, persistReducer, createTransform } from "redux-persist";
import mmkvStorage from "../config/storage/mmkvStorage";
import { tokenVaultStorage } from "../config/storage/tokenVault";
import { LASO_SIMULATION_MODE } from "../src/services/simulation/runtime";

import authSlice from "./slice/authSlice";
import locationSlice from "./slice/locationSlice";
import RideSlice from "./slice/RideSlice";
import contactsReducer from './slice/contactsSlice';
import recentDestinationsReducer from './slice/recentDestinationsSlice';
import languageReducer from './slice/languageSlice';
import supportReasonsReducer from './slice/supportReasonsSlice';
import activeRegionsReducer from './slice/ActiveRegionsSlice';
import socketReducer from './slice/socketSlice';
import driverLocationReducer from './slice/driverLocationSlice';
import chatReducer from './slice/chatSlice';
import appConfigReducer from './slice/appConfigSlice';
import themeReducer from './slice/themeSlice';
import onboardingReducer from './slice/onboardingSlice';

// Strip raw JWT tokens from unencrypted Redux persist blob & rehydrate from encrypted vault
const authVaultTransform = createTransform<any, any, any>(
  (inboundState: any, key) => {
    if (key !== "auth" || !inboundState) return inboundState;
    return {
      ...inboundState,
      token: null, // Never persist plaintext JWT in unencrypted MMKV
    };
  },
  (outboundState: any, key) => {
    if (key !== "auth" || !outboundState) return outboundState;
    if (!LASO_SIMULATION_MODE && outboundState.demoMode) {
      // Purge demo session automatically when migrating to backend-connected build
      return {
        userData: null,
        token: null,
        isAuthenticated: false,
        user: null,
        demoMode: false,
      };
    }
    const vaultedToken = tokenVaultStorage.getAccessToken();
    return {
      ...outboundState,
      token: vaultedToken || outboundState.token || null,
      isAuthenticated: Boolean(vaultedToken || (!LASO_SIMULATION_MODE ? false : outboundState.demoMode)),
    };
  },
  { whitelist: ["auth"] },
);

// Performance optimization: Configure persist settings for MMKV storage
const persistConfig = {
  key: "root",
  storage: mmkvStorage,
  transforms: [authVaultTransform],
  whitelist: ["auth","location","rides","contacts","recentDestinations","language","supportReasons","activeRegions","socket","driverLocation","chat","appConfig","theme","onboarding"], // Persist the specified reducers
  // Add performance optimizations
  throttle: 1000, // Throttle writes to 1 second
  serialize: true, // Enable serialization optimization
  writeFailHandler: (err: Error) => {
    console.warn('Redux persist write failed:', err);
  }
};

// Combine your reducers and wrap with persistReducer
const rootReducer = combineReducers({
  auth: authSlice,
  location: locationSlice,
  rides: RideSlice,
  contacts: contactsReducer,
  recentDestinations: recentDestinationsReducer,
  language: languageReducer,
  supportReasons: supportReasonsReducer,
  activeRegions: activeRegionsReducer,
  socket: socketReducer,
  driverLocation: driverLocationReducer,
  chat: chatReducer,
  appConfig: appConfigReducer,
  theme: themeReducer,
  onboarding: onboardingReducer,
});

const persistedReducer = persistReducer<ReturnType<typeof rootReducer>>(persistConfig, rootReducer);

// Configure the store with the persisted reducer and performance optimizations
export const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: __DEV__
        ? {
            warnAfter: 256,
            ignoredActions: [
              'persist/PERSIST',
              'persist/REHYDRATE',
              'persist/PAUSE',
              'persist/PURGE',
              'persist/REGISTER',
              'persist/FLUSH',
              'socket/setConnectionError'
            ],
            ignoredActionPaths: ['meta.arg', 'payload.timestamp', 'payload.error'],
            ignoredPaths: [
              '_persist',
              'socket.connection.error',
              'activeRegions',
              'rides.rideTypes',
              'rides.vehicleSegments',
              'supportReasons',
              'recentDestinations',
            ]
          }
        : false,
      immutableCheck: __DEV__
        ? {
            warnAfter: 256,
            ignoredPaths: [
              '_persist',
              'socket.connection.error',
              'activeRegions',
              'rides.rideTypes',
              'rides.vehicleSegments',
              'supportReasons',
              'recentDestinations',
            ]
          }
        : false
    }),
  // Enable Redux DevTools only in development
  devTools: __DEV__ && {
    maxAge: 50, // Limit history to 50 actions
    trace: false, // Disable stack traces for performance
    traceLimit: 25
  }
});

export const persistor = persistStore(store);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

// Memory cleanup helper
export const cleanupStore = () => {
  // Force garbage collection if available
  if (global.gc) {
    global.gc();
  }
};
