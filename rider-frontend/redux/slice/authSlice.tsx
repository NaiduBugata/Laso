import { createSlice, PayloadAction } from "@reduxjs/toolkit";

interface AuthState {
  userData: any | null;
  token: string | null;
  isAuthenticated: boolean;
  user: any | null;
  demoMode: boolean;
}

const initialState: AuthState = {
  userData: null,
  token: null,
  isAuthenticated: false,
  user: null,
  demoMode: false,
};

interface DemoSessionIdentity {
  phoneNumber: string;
  countryCode: string;
  countryIso2: string;
}

const createDemoProfile = ({
  phoneNumber = "",
  countryCode = "",
  countryIso2 = "BT",
}: Partial<DemoSessionIdentity> = {}) => ({
  _id: "laso-demo-user",
  name: "LASO Guest",
  role: "Consumer",
  account_type: "Demo",
  mobile: phoneNumber,
  normalizedMobileNumber: phoneNumber,
  countryCode,
  country_code: countryCode,
  countryIso2,
  email: "",
  is_demo: true,
});

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setUserData: (
      state,
      action: PayloadAction<any>
    ) => {
      state.userData = action.payload;
    },
    setToken: (state, action: PayloadAction<string>) => {
      state.token = action.payload;
      if (action.payload) {
        state.isAuthenticated = true;
        state.demoMode = false;
      }
    },
    setAuthenticatedSession: (
      state,
      action: PayloadAction<{ token: string; user: any }>,
    ) => {
      state.token = action.payload.token;
      state.userData = action.payload.user;
      state.user = action.payload.user;
      state.isAuthenticated = Boolean(action.payload.token);
      state.demoMode = false;
    },
    setDemoMode: (state, action: PayloadAction<boolean>) => {
      state.demoMode = action.payload;
      if (action.payload) {
        state.token = null;
        state.isAuthenticated = true;
        state.userData = createDemoProfile();
        state.user = state.userData;
      } else {
        state.isAuthenticated = false;
        state.userData = null;
        state.user = null;
      }
    },
    startDemoSession: (state, action: PayloadAction<DemoSessionIdentity>) => {
      state.demoMode = true;
      state.token = null;
      state.isAuthenticated = true;
      state.userData = createDemoProfile(action.payload);
      state.user = state.userData;
    },
    resetAuthState: () => initialState,
  },
});

export const {
  setUserData,
  resetAuthState,
  setToken,
  setAuthenticatedSession,
  setDemoMode,
  startDemoSession,
} = authSlice.actions;

export default authSlice.reducer;
