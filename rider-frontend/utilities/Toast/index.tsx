import React, { createContext, useContext, useRef } from 'react';
import Toast from './CustomToast';
import { ToastContextType, ToastRefTypes } from './ToastTypes';


const ToastContext = createContext<ToastContextType | undefined>(undefined);

const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const toastRef = useRef<ToastRefTypes>(null);

  const showToast = (type: 'success' | 'error' | 'warn' | 'info', message: string) => {
    if (toastRef.current) {
      toastRef.current.show(type, message);
    }
  };
  const dismissToast = () => {
    if (toastRef.current) {
      toastRef.current.dismiss(); // Allow manual dismissal
    }
  };
  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <Toast ref={toastRef} />
    </ToastContext.Provider>
  );
};


export {
  useToast,
  ToastProvider
}