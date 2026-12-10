import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface DriverLocationUpdate {
  rideId: string;
  location: [number, number]; // [lat, lng]
  driverId: string;
  segmentId?: string;
  timestamp: number;
}

interface DriverLocationState {
  pendingUpdate: DriverLocationUpdate | null;
  lastUpdate: DriverLocationUpdate | null;
  updateCount: number;
}

const initialState: DriverLocationState = {
  pendingUpdate: null,
  lastUpdate: null,
  updateCount: 0
};

const driverLocationSlice = createSlice({
  name: 'driverLocation',
  initialState,
  reducers: {
    setDriverLocationUpdate: (state, action: PayloadAction<DriverLocationUpdate>) => {
      state.pendingUpdate = action.payload;
      state.lastUpdate = action.payload;
      state.updateCount += 1;
    },
    clearPendingUpdate: (state) => {
      state.pendingUpdate = null;
    }
  }
});

export const { setDriverLocationUpdate, clearPendingUpdate } = driverLocationSlice.actions;
export default driverLocationSlice.reducer; 