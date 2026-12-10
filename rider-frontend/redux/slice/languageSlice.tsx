import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { LanguageCode } from '@/locales/languages';

interface LanguageState {
  language: LanguageCode;
}

const initialState: LanguageState = {
  language: 'en', // Default language
};

const languageSlice = createSlice({
  name: 'language',
  initialState,
  reducers: {
    setLanguage: (state, action: PayloadAction<LanguageCode>) => {
      state.language = action.payload;
    },
  },
});

export const { setLanguage } = languageSlice.actions;
export default languageSlice.reducer;
