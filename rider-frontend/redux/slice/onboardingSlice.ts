import { createSlice, PayloadAction } from "@reduxjs/toolkit";

export type OnboardingStep =
  | "welcome"
  | "terms"
  | "permissions"
  | "language"
  | "complete";

interface OnboardingState {
  initialized: boolean;
  step: OnboardingStep;
}

const initialState: OnboardingState = {
  initialized: false,
  step: "welcome",
};

const onboardingSlice = createSlice({
  name: "onboarding",
  initialState,
  reducers: {
    initializeOnboarding(
      state,
      action: PayloadAction<{ isFreshInstall: boolean }>
    ) {
      if (state.initialized) return;
      state.initialized = true;
      state.step = action.payload.isFreshInstall ? "welcome" : "complete";
    },
    setOnboardingStep(state, action: PayloadAction<OnboardingStep>) {
      state.initialized = true;
      state.step = action.payload;
    },
  },
});

export const { initializeOnboarding, setOnboardingStep } =
  onboardingSlice.actions;
export default onboardingSlice.reducer;
