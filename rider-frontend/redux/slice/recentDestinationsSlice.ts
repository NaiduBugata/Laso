import { Logger } from '@/utilities/utilityFunctions';
import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { AddressItem, RecentDestinationsState } from './types';
import mmkvStorage from '../../config/storage/mmkvStorage';

const STORAGE_KEY = 'recent_destinations';
const MAX_RECENT_ITEMS = 5;

const initialState: RecentDestinationsState = {
  recentList: []
};

const recentDestinationsSlice = createSlice({
  name: 'recentDestinations',
  initialState,
  reducers: {
    setRecentDestinations: (state, action: PayloadAction<AddressItem[]>) => {
      state.recentList = action.payload;
    },
    addRecentDestination: (state, action: PayloadAction<AddressItem>) => {
      const newDestination = action.payload;
      // Remove if exists and add to front
      state.recentList = [
        newDestination,
        ...state.recentList.filter(item => item.place_id !== newDestination.place_id)
      ].slice(0, MAX_RECENT_ITEMS);
      
      // Save to AsyncStorage
      mmkvStorage.setItem(STORAGE_KEY, JSON.stringify(state.recentList))
        .catch(error => Logger.error('Error saving recent destinations:', error));
    }
  }
});

export const { setRecentDestinations, addRecentDestination } = recentDestinationsSlice.actions;
export default recentDestinationsSlice.reducer;
