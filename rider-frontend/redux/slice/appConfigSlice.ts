import { createSlice, PayloadAction } from "@reduxjs/toolkit";

interface AppVersion {
  app_version: string;
  app_url: string;
}

interface SupportLink {
  support_number: string;
  emergency_number: string;
  support_email: string;
  address: {
    line1: string;
    city: string;
    state: string;
    pincode: string;
    fullAddress: string;
  };
}

interface SocialMedia {
  facebook: string;
  twitter: string;
  instagram: string;
  youtube: string;
  privacy_policy: string;
  data_safety: string;
  about_us: string;
  terms_condition: string;
  refund_policy: string;
  contact_us: string;
}

interface HomeModule {
  status: boolean;
  type: string;
  image: string;
  video: string;
  youtube: string;
}

interface ServiceDetails {
  server_maintains: {
    status: boolean;
    message: string;
  };
}

interface AppConfigState {
  app_version: AppVersion | null;
  home_module: HomeModule | null;
  support_link: SupportLink | null;
  social_media: SocialMedia | null;
  service_details: ServiceDetails | null;
  lastModalShownDate: string | null; // Track when modal was last shown
  isLoading: boolean;
  error: string | null;
}

const initialState: AppConfigState = {
  app_version: null,
  home_module: null,
  support_link: null,
  social_media: null,
  service_details: null,
  lastModalShownDate: null,
  isLoading: false,
  error: null,
};

const appConfigSlice = createSlice({
  name: "appConfig",
  initialState,
  reducers: {
    setAppConfig: (
      state,
      action: PayloadAction<{
        app_version: AppVersion;
        home_module: HomeModule;
        support_link: SupportLink;
        social_media: SocialMedia;
        service_details: ServiceDetails;
      }>
    ) => {
      state.app_version = action.payload.app_version;
      state.home_module = action.payload.home_module;
      state.support_link = action.payload.support_link;
      state.social_media = action.payload.social_media;
      state.service_details = action.payload.service_details;
      state.error = null;
    },
    setModalShownToday: (state) => {
      state.lastModalShownDate = new Date().toDateString();
    },
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
    },
    resetAppConfig: () => initialState,
  },
});

export const {
  setAppConfig,
  setModalShownToday,
  setLoading,
  setError,
  resetAppConfig,
} = appConfigSlice.actions;

export default appConfigSlice.reducer;
