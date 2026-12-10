/**
 * The `App` function in this TypeScript React code initializes the app by loading fonts, setting up
 * caching, handling app state, and rendering the main components with providers and error boundaries.
 */
import ErrorBoundary from '@/components/ErrorBoundary';
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as Font from "expo-font";
import * as SplashScreen from 'expo-splash-screen';
import {
  DarkTheme as NavigationDarkTheme,
  DefaultTheme as NavigationDefaultTheme,
  NavigationContainer,
  NavigationContainerRef,
} from '@react-navigation/native';
import { RootStackParamList } from './routes/Navigators/RootNavigator';
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState, Appearance, InteractionManager, Platform, Text, View, AppStateStatus } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { MD3DarkTheme as PaperDarkTheme, DefaultTheme as PaperDefaultTheme, PaperProvider } from "react-native-paper";
import 'react-native-reanimated';
import { RootSiblingParent } from "react-native-root-siblings";
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider } from "react-redux";
import { PersistGate } from "redux-persist/integration/react";
import { FONTS, ROBOTO_FONTS } from "./assets";
import { initializeCache, setupCaching } from "./config/apiCacheWrapper";
import { setupGlobalFontScaling } from "./config/fontScalingConfig";
import { Colors, Fonts } from "./constants";
import { useNavigationBarColor } from "./hooks/useNavigationBarColor";
import { persistor, store } from "./redux/store";
import { ThemeMode } from "./redux/slice/themeSlice";
import RootNavigator from "./routes/Navigators/RootNavigator";
import { ToastProvider } from "./utilities";
import { setDispatch } from "./utilities/reduxDispatcher";
import AppStateHandler from "./utilities/AppStateHandler";
import { FreshInstallDetector } from './utilities/freshInstallDetector';
import { initializeOnboarding } from "./redux/slice/onboardingSlice";
import { LocalizationProvider } from "./utilities/LocalizationContext";
import MemoryManager from "./utilities/memoryManager";
import { Logger } from "./utilities/utilityFunctions";
import ActiveRideBubble from "./components/ActiveRideBubble";
import NavigationListener from "./components/NavigationListener";
import SocketInitializer from "./components/SocketInitializer";
import InternetConnectionWrapper from "./components/InternetConnectionWrapper";
import mmkvStorage from "./config/storage/mmkvStorage";
import { getReq } from "./config/apiService";
import { setAppConfig } from "./redux/slice/appConfigSlice";
import { LASO_SIMULATION_MODE } from "./src/services/simulation/runtime";
// Import robust location manager to ensure it's initialized
import "./utilities/robustLocationManager";

// const { OverlayPermissionModule } = NativeModules;
SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({
  duration: 0,
  fade: false,
});

const loadFonts = async () => {
  await Font.loadAsync({
    'Roboto': Fonts.Roboto,
    'Roboto-Medium': Fonts.RobotoSemibold,
    'Roboto-Bold': Fonts.RobotoBold,
  });
};

// Setup comprehensive font scaling control
setupGlobalFontScaling('controlled'); // Supports accessibility scaling with a bounded maximum.

// Set default Roboto font family for all Text components
(Text as any).defaultProps = (Text as any).defaultProps || {};
(Text as any).defaultProps.style = {
  fontFamily: ROBOTO_FONTS.regular.fontFamily,
  fontWeight: ROBOTO_FONTS.regular.fontWeight,
};

// Also apply to TextInput components to ensure consistency
import { TextInput } from 'react-native';
(TextInput as any).defaultProps = (TextInput as any).defaultProps || {};
(TextInput as any).defaultProps.style = {
  fontFamily: ROBOTO_FONTS.regular.fontFamily,
  fontWeight: ROBOTO_FONTS.regular.fontWeight,
};

// Custom function to help reduce memory usage on Android
const triggerGarbageCollection = () => {
  if (Platform.OS === 'android') {
    try {
      // Use InteractionManager to schedule memory cleanup after interactions
      InteractionManager.runAfterInteractions(() => {
        Logger.log('🧹 Triggering manual garbage collection attempt');
        // Force JavaScript engine to try to garbage collect
        // This helps mitigate memory leaks and prevent OOM errors
        global.gc && global.gc();
      });
    } catch (e) {
      Logger.log('GC not available:', e);
    }
  }
};

function App(): React.ReactNode {
  const [fontsLoaded, setFontsLoaded] = useState(false);
  const [cacheInitialized, setCacheInitialized] = useState(false);
  const [appIsReady, setAppIsReady] = useState(false);
  const appState = useRef<AppStateStatus>(AppState.currentState);
  const splashHidden = useRef(false);
  const colorScheme = useSyncExternalStore<ThemeMode>(
    store.subscribe,
    () => store.getState().theme?.mode || "light",
    () => "light",
  );
  const navigationRef = useRef<NavigationContainerRef<RootStackParamList> | null>(null);
  const routeNameRef = useRef<string | null | undefined>(null);

  useLayoutEffect(() => {
    Appearance.setColorScheme(colorScheme);
  }, [colorScheme]);

  const hideSplashScreen = useCallback(() => {
    if (splashHidden.current) return;
    splashHidden.current = true;
    void SplashScreen.hideAsync().catch((error) => {
      Logger.error("Error hiding splash screen:", error);
    });
  }, []);
  
  // Apply Android navigation bar color app-wide
  useNavigationBarColor({
    color: Colors[colorScheme].background,
    lightIcons: colorScheme === "dark",
    resetOnUnmount: false,    // Don't reset on unmount since this is the app root
    resetColor: Colors[colorScheme].background
  }, [colorScheme]);

  // Optimize memory usage by configuring query client with lower cache times
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 3, // Reduced from 5 to 3 minutes
        gcTime: 1000 * 60 * 30,   // Reduced from 1 hour to 30 minutes
        retry: 2,
        // More aggressive cache invalidation strategies
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
      },
    },
  }));

  // Initialize app state handler with screen tracking
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (appState.current.match(/inactive|background/) && nextAppState === 'active') {
        Logger.log('App has come to the foreground!');
      }
      
      // Update app state
      appState.current = nextAppState;
      
      // Trigger garbage collection
      triggerGarbageCollection();
    });

    return () => {
      subscription.remove();
    };
  }, []);

  // Initialize Redux dispatcher for use in utility functions
  useEffect(() => {
    // Set up the dispatcher with the Redux store's dispatch function
    setDispatch(store.dispatch);
    Logger.log('Redux dispatcher initialized');
  }, []);

  useEffect(() => {
    let cleanupCaching: (() => void) | undefined;
    let mounted = true;
    const initApp = async () => {
      try {
        await loadFonts();
        await initializeCache(queryClient);
        cleanupCaching = setupCaching();
        await new Promise<void>((resolve) => {
          if (persistor.getState().bootstrapped) {
            resolve();
            return;
          }
          const unsubscribe = persistor.subscribe(() => {
            if (persistor.getState().bootstrapped) {
              unsubscribe();
              resolve();
            }
          });
        });
        const onboardingState = store.getState().onboarding;
        if (!onboardingState?.initialized) {
          const isFreshInstall = await FreshInstallDetector.isFreshInstall();
          store.dispatch(initializeOnboarding({ isFreshInstall }));
        }
        if (!LASO_SIMULATION_MODE) {
          try {
            const simBlob = await mmkvStorage.getItem('laso.simulation.v1');
            if (simBlob) {
              await mmkvStorage.setItem('laso.simulation.quarantine.v1', simBlob);
              await mmkvStorage.removeItem('laso.simulation.v1');
            }
          } catch {}
          getReq({ url: 'config/bootstrap' })
            .then((res) => {
              if (res?.data && typeof res.data === 'object') {
                store.dispatch(setAppConfig(res.data));
              }
            })
            .catch(() => {});
        }
        if (mounted) {
          setFontsLoaded(true);
          setCacheInitialized(true);
        }
      } catch (error) {
        Logger.error('Error initializing app:', error);
      } finally {
        if (mounted) setAppIsReady(true);
      }
    };

    initApp();
    return () => {
      mounted = false;
      cleanupCaching?.();
    };
  }, [queryClient]);

  // Initialize memory manager when app starts
  useEffect(() => {
    const memoryManager = MemoryManager.getInstance();
    memoryManager.initialize();
    
    // Set up a memory warning listener
    const handleLowMemory = () => {
      Logger.log('⚠️ Low memory warning detected');
      // Proactively clear caches and unnecessary data
      queryClient.clear();
      triggerGarbageCollection();
    };
    
    memoryManager.addMemoryWarningListener(handleLowMemory);
    
    return () => {
      memoryManager.removeMemoryWarningListener(handleLowMemory);
      memoryManager.cleanup();
    };
  }, [queryClient]);

  if (!fontsLoaded || !cacheInitialized) {
    return null;
  }

  const paperBaseTheme =
    colorScheme === "dark" ? PaperDarkTheme : PaperDefaultTheme;
  const tokens = Colors[colorScheme].tokens;
  const theme = {
    ...paperBaseTheme,
    dark: colorScheme === "dark",
    colors: {
      ...paperBaseTheme.colors,
      primary: tokens.action.primary,
      primaryContainer: tokens.selection.background,
      secondary: tokens.navigation.active,
      secondaryContainer: tokens.selection.background,
      tertiary: tokens.action.primary,
      tertiaryContainer: tokens.selection.background,
      surface: tokens.background.surface,
      surfaceVariant: tokens.background.subtle,
      surfaceDisabled: tokens.disabled.background,
      background: tokens.background.canvas,
      error: tokens.semantic.error.foreground,
      errorContainer: tokens.semantic.error.background,
      disabled: tokens.disabled.foreground,
      onPrimary: tokens.action.onPrimary,
      onPrimaryContainer: tokens.selection.foreground,
      onSecondary: tokens.action.onPrimary,
      onSecondaryContainer: tokens.selection.foreground,
      onTertiary: tokens.action.onPrimary,
      onTertiaryContainer: tokens.selection.foreground,
      onSurface: tokens.text.primary,
      onSurfaceVariant: tokens.text.secondary,
      onSurfaceDisabled: tokens.disabled.foreground,
      onErrorContainer: tokens.semantic.error.foreground,
      onBackground: tokens.text.primary,
      text: tokens.text.primary,
      outline: tokens.border.control,
      outlineVariant: tokens.border.subtle,
      inversePrimary: tokens.action.primary,
      elevation: {
        ...paperBaseTheme.colors.elevation,
        level0: "transparent",
        level1: tokens.background.surface,
        level2: tokens.background.surface,
        level3: tokens.background.surface,
        level4: tokens.background.surface,
        level5: tokens.background.surface,
      },
    },
    roundness: tokens.radius.control,
  };
  const navigationBaseTheme =
    colorScheme === "dark" ? NavigationDarkTheme : NavigationDefaultTheme;
  const navigationTheme = {
    ...navigationBaseTheme,
    dark: colorScheme === "dark",
    colors: {
      ...navigationBaseTheme.colors,
      primary: Colors[colorScheme].tokens.action.primary,
      background: Colors[colorScheme].tokens.background.canvas,
      card: Colors[colorScheme].tokens.background.surface,
      text: Colors[colorScheme].tokens.text.primary,
      border: Colors[colorScheme].tokens.border.subtle,
      notification: Colors[colorScheme].tokens.action.primary,
    },
  };

  if (!appIsReady) {
    return null;
  }
  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <NavigationContainer
            ref={navigationRef}
            theme={navigationTheme}
            onReady={() => {
              // Set initial route name
              routeNameRef.current = navigationRef.current?.getCurrentRoute()?.name;
            }}
            onStateChange={() => {
              // Update route name reference on state change
              const previousRouteName = routeNameRef.current;
              const currentRoute = navigationRef.current?.getCurrentRoute();
              const currentRouteName = currentRoute?.name;

              if (previousRouteName !== currentRouteName) {
                routeNameRef.current = currentRouteName;
              }
            }}
          >
            <View
              onLayout={hideSplashScreen}
              style={{ flex: 1, backgroundColor: Colors[colorScheme].tokens.background.canvas }}
            >
              <Provider store={store}>
                <PersistGate loading={null} persistor={persistor}>
                  <QueryClientProvider client={queryClient}>
                    <RootSiblingParent>
                      <PaperProvider theme={theme}>
                        <ToastProvider>
                          <LocalizationProvider>
                            <BottomSheetModalProvider>
                              <InternetConnectionWrapper>
                                <StatusBar
                                  style={colorScheme === "dark" ? "light" : "dark"}
                                  backgroundColor={Colors[colorScheme].tokens.background.canvas}
                                  translucent={false}
                                />
                                {!LASO_SIMULATION_MODE && <SocketInitializer />}
                                <AppStateHandler />
                                <RootNavigator />
                                <NavigationListener />
                                <ActiveRideBubble />
                              </InternetConnectionWrapper>
                            </BottomSheetModalProvider>
                          </LocalizationProvider>
                        </ToastProvider>
                      </PaperProvider>
                    </RootSiblingParent>
                  </QueryClientProvider>
                </PersistGate>
              </Provider>
            </View>
          </NavigationContainer>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}

export default App;
