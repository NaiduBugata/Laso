import { useSelector } from 'react-redux';
import { Colors } from '@/constants/Colors';
import { RootState } from '@/redux/store';

export function useThemeColor(
  props: { light?: string; dark?: string },
  colorName: 'text' | 'background'
) {
  const mode = useSelector((state: RootState) => state.theme.mode);
  const colorFromProps = props[mode];
  if (colorFromProps) return colorFromProps;

  return colorName === 'text'
    ? Colors[mode].tokens.text.primary
    : Colors[mode].tokens.background.canvas;
} 