/**
 * Language configuration utility that provides access to the current language
 * from the Redux store. This is extracted to prevent circular dependencies.
 */
import { store } from "@/redux/store";

// Function to get the current language from Redux store
export const getLanguage = () => {
  const state = store.getState();
  const { language } = state.language || { language: 'en' }; // Default to English if not set
  return language;
};

// Initial language value (can be updated later via the function)
export const language = getLanguage();
