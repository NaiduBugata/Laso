import { RefObject, useRef, useState, useCallback } from 'react';
import { BottomSheetModal } from '@gorhom/bottom-sheet';

interface UseRideConfirmationReturn {
  showConfirmation: RefObject<BottomSheetModal | null>;
  handleShowConfirmation: () => void;
  handleCloseConfirmation: () => void;
}

export const useRideConfirmation = (): UseRideConfirmationReturn => {
  const showConfirmation = useRef<BottomSheetModal>(null);
  const [isVisible, setIsVisible] = useState(false);

  const handleShowConfirmation = useCallback(() => {
    setIsVisible(true);
    showConfirmation.current?.present();
  }, []);

  const handleCloseConfirmation = useCallback(() => {
    setIsVisible(false);
    showConfirmation.current?.dismiss();
  }, []);

  return {
    showConfirmation,
    handleShowConfirmation,
    handleCloseConfirmation,
  };
}; 