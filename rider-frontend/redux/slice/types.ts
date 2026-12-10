export interface Address {
    place_id: string;
    description: string;
    structured_formatting: {
      main_text: string;
      secondary_text: string;
    };
    coordinates: {
      latitude: number;
      longitude: number;
    };
    isRecent?: boolean;
  }
  
  export interface AddressState {
    recentAddresses: Address[];
    sourceAddress: Address | null;
    destinationAddress: Address | null;
    addressSuggestions: Address[];
    isSourceActive: boolean;
    isLoading: boolean;
    error: string | null;
  }

  export interface StructuredFormatting {
    main_text: string;
    secondary_text: string;
  }
  
  export interface Coordinates {
    latitude: number;
    longitude: number;
  }
  
  export interface AddressSuggestion {
    place_id: string;
    description: string;
    structured_formatting: {
      main_text: string;
      secondary_text: string;
    };
    coordinates: {
      latitude: number;
      longitude: number;
    };
  }

  export interface Suggestion {
    coordinates: {
      latitude: number;
      longitude: number;
    };
    description: string; // Add other properties as needed
  }
  export interface AddressItem {
    place_id: string;
    description: string;
    structured_formatting: {
      main_text: string;
      secondary_text: string;
    };
    coordinates: {
      latitude: number;
      longitude: number;
    };
  }
  
  export interface RecentDestinationsState {
    recentList: AddressItem[];
  }