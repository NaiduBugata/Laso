import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import * as Contacts from 'expo-contacts';

interface ContactsState {
  contacts: Contacts.Contact[];
  loading: boolean;
  error: string | null;
  hasPermission: boolean;
  permissionMessage: string | null; // For showing permission-related messages
}

const initialState: ContactsState = {
  contacts: [],
  loading: false,
  error: null,
  hasPermission: false,
  permissionMessage: null,
};

export const fetchContacts = createAsyncThunk(
  'contacts/fetchContacts',
  async (_, { rejectWithValue }) => {
    try {
      // Request contact permissions
      const { status } = await Contacts.requestPermissionsAsync();

      // Handle denied permission
      if (status !== 'granted') {
        return rejectWithValue('Permission to access contacts was denied.');
      }

      // Fetch contacts if permission is granted
      const { data } = await Contacts.getContactsAsync({
        fields: [
          Contacts.Fields.Name,
          Contacts.Fields.PhoneNumbers,
          Contacts.Fields.Image,
        ],
      });

      // Filter out contacts without phone numbers
      return data.filter(
        (contact) => contact.phoneNumbers && contact.phoneNumbers.length > 0
      );
    } catch (error) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('An unknown error occurred while fetching contacts.');
    }
  }
);

const contactsSlice = createSlice({
  name: 'contacts',
  initialState,
  reducers: {
    clearContacts: (state) => {
      state.contacts = [];
    },
    resetError: (state) => {
      state.error = null;
      state.permissionMessage = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchContacts.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.permissionMessage = null;
      })
      .addCase(fetchContacts.fulfilled, (state, action) => {
        state.contacts = action.payload;
        state.loading = false;
        state.hasPermission = true;
        state.permissionMessage = null;
      })
      .addCase(fetchContacts.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;

        // Set permissionMessage for denied permission cases
        if (action.payload === 'Permission to access contacts was denied.') {
          state.permissionMessage = 'Please enable contact permissions in your device settings.';
          state.hasPermission = false;
        }
      });
  },
});

export const { clearContacts, resetError } = contactsSlice.actions;
export default contactsSlice.reducer;
