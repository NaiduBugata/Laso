interface ToastContextType {
  showToast: (type: 'success' | 'error' | 'warn' | 'info', message: string) => void;
  dismissToast: () => void; // Function to dismiss the toast
}

interface ToastPropsTypes { }

interface ToastRefTypes {
  show: (type: 'success' | 'error' | 'warn' | 'info', text: string) => void;
  dismiss: () => void; // Function to dismiss the toast
}

export {
  ToastContextType,
  ToastPropsTypes,
  ToastRefTypes
}