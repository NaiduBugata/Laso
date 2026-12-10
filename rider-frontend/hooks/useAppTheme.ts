import { useDispatch, useSelector } from "react-redux";
import { Colors } from "@/constants/Colors";
import { AppDispatch, RootState } from "@/redux/store";
import { setThemeMode, toggleThemeMode, ThemeMode } from "@/redux/slice/themeSlice";

export const useAppTheme = () => {
  const mode = useSelector((state: RootState) => state.theme.mode);
  const dispatch = useDispatch<AppDispatch>();

  return {
    mode,
    colors: Colors[mode],
    setMode: (nextMode: ThemeMode) => dispatch(setThemeMode(nextMode)),
    toggleTheme: () => dispatch(toggleThemeMode()),
  };
};
