/**
 * Redux Dispatcher Utility
 * 
 * This module exports the Redux store's dispatch function to be used by utility functions
 * outside of React components, avoiding circular dependencies.
 * 
 * Using this approach lets us dispatch Redux actions from anywhere without
 * needing to import the entire store or use the useDispatch hook inappropriately.
 */

// Use direct import from the Redux package to avoid circular dependencies
import { AnyAction } from '@reduxjs/toolkit';

// Create a type for the dispatch function
type AppDispatch = (action: AnyAction) => any;

// Create a variable to hold the dispatch function
let _dispatch: AppDispatch | null = null;

/**
 * Sets the dispatch function from the Redux store
 * This should be called when your Redux store is initialized
 * (typically in your root component like App.tsx)
 */
export const setDispatch = (dispatch: AppDispatch): void => {
  _dispatch = dispatch;
};

/**
 * Dispatches an action to the Redux store
 * This can be called from anywhere, even outside of React components
 */
export const dispatch = (action: AnyAction): any => {
  if (!_dispatch) {
    // If dispatch hasn't been set up yet, log a warning
    console.warn('Redux dispatch function not initialized. Make sure to call setDispatch() first.');
    return null;
  }
  return _dispatch(action);
};
