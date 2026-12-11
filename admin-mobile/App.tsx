import React, { useEffect, useState } from 'react';
import { ActivityIndicator, SafeAreaView, StyleSheet, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { io } from 'socket.io-client';
import { clearMobileSession, loadStoredSession, mobileApi, MobileAdminUser, setOnMobileUnauthorized, SOCKET_URL, storeMobileSession } from './src/api';
import { AdminLocale, TRANSLATIONS } from './src/i18n';
import { DARK_THEME, LIGHT_THEME } from './src/theme';
import { LoginScreen } from './src/screens/LoginScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { OperationsScreen } from './src/screens/OperationsScreen';
import { ApprovalsScreen } from './src/screens/ApprovalsScreen';
import { FinanceScreen } from './src/screens/FinanceScreen';
import { MoreScreen } from './src/screens/MoreScreen';

const Tab = createBottomTabNavigator();

export default function App() {
  const [booting, setBooting] = useState(true);
  const [admin, setAdmin] = useState<MobileAdminUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(false);
  const [locale, setLocale] = useState<AdminLocale>('en');
  const [socketConnected, setSocketConnected] = useState(false);
  const [liveEventsCount, setLiveEventsCount] = useState(0);

  const theme = darkMode ? DARK_THEME : LIGHT_THEME;
  const t = TRANSLATIONS[locale];

  useEffect(() => {
    setOnMobileUnauthorized(() => {
      setAdmin(null);
      setAccessToken(null);
    });
    (async () => {
      const savedLocale = await AsyncStorage.getItem('laso_admin_locale');
      if (savedLocale && savedLocale in TRANSLATIONS) setLocale(savedLocale as AdminLocale);
      const savedTheme = await AsyncStorage.getItem('laso_admin_theme');
      if (savedTheme === 'dark') setDarkMode(true);
      const sess = await loadStoredSession();
      if (sess.accessToken && sess.admin) {
        try {
          const fresh = await mobileApi.me();
          setAdmin(fresh);
          setAccessToken(sess.accessToken);
        } catch {
          await clearMobileSession();
        }
      }
      setBooting(false);
    })();
  }, []);

  useEffect(() => {
    if (!admin || !accessToken) {
      setSocketConnected(false);
      return;
    }
    const s = io(SOCKET_URL, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 50,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 10000,
    });
    s.on('connect', () => setSocketConnected(true));
    s.on('disconnect', () => setSocketConnected(false));
    let eventDebounceTimer: ReturnType<typeof setTimeout> | null = null;
    const bump = () => {
      if (eventDebounceTimer) return;
      eventDebounceTimer = setTimeout(() => {
        eventDebounceTimer = null;
        setLiveEventsCount((c) => c + 1);
      }, 450);
    };
    s.on('admin:ride_update', bump);
    s.on('admin:parcel_update', bump);
    s.on('admin:sos_alert', bump);
    s.on('admin:driver_update', bump);
    return () => {
      if (eventDebounceTimer) clearTimeout(eventDebounceTimer);
      s.removeAllListeners();
      s.disconnect();
    };
  }, [admin, accessToken]);

  const handleLoggedIn = async (data: { accessToken: string; refreshToken: string; admin: MobileAdminUser }) => {
    await storeMobileSession(data.accessToken, data.refreshToken, data.admin);
    setAccessToken(data.accessToken);
    setAdmin(data.admin);
  };

  const handleLogout = async () => {
    try {
      await mobileApi.logout();
    } catch {
      // Ignore network errors
    }
    await clearMobileSession();
    setAdmin(null);
    setAccessToken(null);
  };

  const toggleTheme = async () => {
    const next = !darkMode;
    setDarkMode(next);
    await AsyncStorage.setItem('laso_admin_theme', next ? 'dark' : 'light');
  };

  const changeLocale = async (loc: AdminLocale) => {
    setLocale(loc);
    await AsyncStorage.setItem('laso_admin_locale', loc);
  };

  if (booting) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: LIGHT_THEME.navy }}>
        <ActivityIndicator color="#ffffff" size="large" />
      </View>
    );
  }

  if (!admin) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.navy }}>
        <LoginScreen theme={theme} locale={locale} onLoggedIn={handleLoggedIn} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <NavigationContainer>
        <Tab.Navigator
          screenOptions={({ route }) => ({
            headerStyle: { backgroundColor: theme.navy },
            headerTintColor: '#ffffff',
            headerTitleStyle: { fontWeight: '700', fontSize: 17 },
            tabBarStyle: {
              backgroundColor: theme.surface,
              borderTopColor: theme.border,
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopLeftRadius: 10,
              borderTopRightRadius: 10,
              elevation: 4,
              height: 60,
              paddingBottom: 6,
            },
            tabBarActiveTintColor: theme.green,
            tabBarInactiveTintColor: theme.textMuted,
            tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
            tabBarIcon: ({ focused, color }) => {
              const map: Record<string, keyof typeof Ionicons.glyphMap> = {
                Dashboard: focused ? 'speedometer' : 'speedometer-outline',
                Operations: focused ? 'car-sport' : 'car-sport-outline',
                Approvals: focused ? 'checkmark-done-circle' : 'checkmark-done-circle-outline',
                Finance: focused ? 'wallet' : 'wallet-outline',
                More: focused ? 'grid' : 'grid-outline',
              };
              return (
                <View style={[styles.iconWrap, focused && { backgroundColor: theme.selectionBg }]}>
                  <Ionicons name={map[route.name] || 'ellipse-outline'} size={20} color={color} />
                </View>
              );
            },
          })}
        >
          <Tab.Screen name="Dashboard" options={{ title: t.dashboard }}>
            {() => (
              <DashboardScreen
                theme={theme}
                locale={locale}
                socketConnected={socketConnected}
                liveEventsCount={liveEventsCount}
                adminName={admin.fullName}
                adminRole={admin.role}
              />
            )}
          </Tab.Screen>
          <Tab.Screen name="Operations" options={{ title: t.operations }}>
            {() => <OperationsScreen theme={theme} liveEventsCount={liveEventsCount} />}
          </Tab.Screen>
          <Tab.Screen name="Approvals" options={{ title: t.approvals }}>
            {() => <ApprovalsScreen theme={theme} locale={locale} liveEventsCount={liveEventsCount} />}
          </Tab.Screen>
          <Tab.Screen name="Finance" options={{ title: t.finance }}>
            {() => <FinanceScreen theme={theme} liveEventsCount={liveEventsCount} />}
          </Tab.Screen>
          <Tab.Screen name="More" options={{ title: t.more }}>
            {() => (
              <MoreScreen
                theme={theme}
                locale={locale}
                onToggleTheme={toggleTheme}
                onChangeLocale={changeLocale}
                onLogout={handleLogout}
              />
            )}
          </Tab.Screen>
        </Tab.Navigator>
      </NavigationContainer>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  iconWrap: {
    minWidth: 40,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
