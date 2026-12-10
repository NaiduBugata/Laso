import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  activeRegions: null
};

const ActiveRegionsSlice = createSlice({
  name: "activeRegions",
  initialState,
  reducers: {
    setActiveRegions: (state, { payload }) => {
      state.activeRegions = payload?.activeRegions;
    },
  },
});

export const { setActiveRegions } = ActiveRegionsSlice.actions;

export default ActiveRegionsSlice.reducer;
