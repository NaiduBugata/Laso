import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatMoney, mobileApi } from '../api';
import { AdminLocale, TRANSLATIONS } from '../i18n';
import { AdminTheme } from '../theme';

export function DashboardScreen({
  theme,
  locale,
  socketConnected,
  liveEventsCount,
  adminName,
  adminRole,
}: {
  theme: AdminTheme;
  locale: AdminLocale;
  socketConnected: boolean;
  liveEventsCount: number;
  adminName: string;
  adminRole: string;
}) {
  const t = TRANSLATIONS[locale];
  const [data, setData] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      setData(await mobileApi.dashboardOverview('30d'));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, liveEventsCount]);

  const cards = [
    { label: t.totalRiders, val: data?.riders?.total ?? '—', sub: `${data?.riders?.repeatCustomers ?? 0} repeat · ${data?.riders?.blocked ?? 0} blocked` },
    { label: t.totalDrivers, val: `${data?.drivers?.online ?? 0}/${data?.drivers?.total ?? 0}`, sub: `${data?.drivers?.approved ?? 0} KYC approved` },
    { label: t.pendingKyc, val: data?.drivers?.pendingKyc ?? 0, sub: `${data?.drivers?.pendingVehicles ?? 0} pending vehicles` },
    { label: t.activeRides, val: (data?.rides?.ongoing ?? 0) + (data?.rides?.accepted ?? 0) + (data?.rides?.requested ?? 0), sub: `${data?.rides?.completed ?? 0} completed (${data?.rides?.completionRate ?? 0}%)` },
    { label: t.activeParcels, val: (data?.logistics?.searching ?? 0) + (data?.logistics?.inTransit ?? 0), sub: `${data?.logistics?.delivered ?? 0} delivered · ${data?.logistics?.pendingClaims ?? 0} claims` },
    { label: t.activeSos, val: data?.operations?.activeSos ?? 0, sub: `${data?.operations?.pendingTickets ?? 0} open tickets` },
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.wrap}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.green} />}
    >
      <View style={[styles.banner, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>{adminName}</Text>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>Role: {adminRole} · Live Events: {liveEventsCount}</Text>
        </View>
        <View style={[styles.badge, { backgroundColor: socketConnected ? theme.selectionBg : theme.warningBg }]}>
          <Text style={{ color: socketConnected ? theme.green : theme.warning, fontSize: 11, fontWeight: '700' }}>
            {socketConnected ? t.liveConnected : 'Offline'}
          </Text>
        </View>
      </View>

      <View style={styles.grid}>
        {cards.map((c) => (
          <View key={c.label} style={[styles.kpi, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '500' }}>{c.label}</Text>
            <Text style={{ color: theme.text, fontSize: 22, fontWeight: '700', marginTop: 4 }}>{c.val}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2 }}>{c.sub}</Text>
          </View>
        ))}
      </View>

      <View style={[styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Text style={[styles.secTitle, { color: theme.text }]}>Revenue by Currency</Text>
        {(data?.financialsByCurrency || []).length === 0 ? (
          <Text style={{ color: theme.textMuted, fontSize: 13 }}>No completed ride revenue yet.</Text>
        ) : (
          (data?.financialsByCurrency || []).map((c: any) => (
            <View key={c.currencyCode} style={[styles.finRow, { borderBottomColor: theme.border }]}>
              <Text style={{ color: theme.text, fontWeight: '700' }}>{c.currencyCode}</Text>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: theme.text, fontWeight: '600' }}>Gross {formatMoney(c.grossBookingMinor, c.currencyCode)}</Text>
                <Text style={{ color: theme.green, fontSize: 12 }}>Fee {formatMoney(c.platformCommissionMinor, c.currencyCode)} · {c.pendingPayoutsCount} payouts</Text>
              </View>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 14, gap: 12 },
  banner: { borderWidth: 1, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpi: { width: '48%', borderWidth: 1, borderRadius: 12, padding: 13 },
  sectionCard: { borderWidth: 1, borderRadius: 12, padding: 14 },
  secTitle: { fontSize: 15, fontWeight: '700', marginBottom: 8 },
  finRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1 },
});
