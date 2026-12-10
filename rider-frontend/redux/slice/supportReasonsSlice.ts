// slices/supportReasonsSlice.ts
import { createSlice, PayloadAction } from "@reduxjs/toolkit";

interface SupportReasonsState {
  reasons: Record<number, Record<string, string>>; // e.g. { 1: { id1: "reason 1", ... } }
}

const initialState: SupportReasonsState = {
  reasons: {},
};

const supportReasonsSlice = createSlice({
  name: "supportReasons",
  initialState,
  reducers: {
    setSupportReasons(
      state,
      action: PayloadAction<{ type: number; reasons: Record<string, string> }>
    ) {
      state.reasons[action.payload.type] = action.payload.reasons;
    },
  },
});

export const { setSupportReasons } = supportReasonsSlice.actions;
export default supportReasonsSlice.reducer;
