import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { formatMoney, mobileApi } from '../api';
import { AdminTheme } from '../theme';

type FinTab = 'revenue' | 'ledger' | 'payment_logs' | 'payouts' | 'refunds';

export function FinanceScreen({ theme, liveEventsCount = 0 }: { theme: AdminTheme; liveEventsCount?: number }) {
  const [tab, setTab] = useState<FinTab>('revenue');
  const [data, setData] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      if (tab === 'revenue') setData(await mobileApi.revenueAnalytics());
      else if (tab === 'ledger') setData(await mobileApi.ledger());
      else if (tab === 'payment_logs') setData(await mobileApi.paymentLogs());
      else if (tab === 'payouts') setData(await mobileApi.payouts());
      else setData(await mobileApi.refunds());
    } finally {
      setRefreshing(false);
    }
  }, [tab]);

  useEffect(() => {
    void load();
  }, [load, liveEventsCount]);

  const list: any[] = Array.isArray(data) ? data : data?.items || data?.byCurrency || [];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, backgroundColor: theme.surface, borderBottomWidth: 1, borderBottomColor: theme.border }} contentContainerStyle={styles.tabs}>
        {[
          { k: 'revenue', l: 'Revenue Analytics' },
          { k: 'ledger', l: 'Ledger' },
          { k: 'payment_logs', l: 'Payment Logs' },
          { k: 'payouts', l: 'Payouts' },
          { k: 'refunds', l: 'Refunds' },
        ].map((x) => (
          <TouchableOpacity
            key={x.k}
            style={[styles.pill, { backgroundColor: tab === x.k ? theme.navy : theme.surfaceAlt, borderColor: theme.border }]}
            onPress={() => setTab(x.k as FinTab)}
          >
            <Text style={{ color: tab === x.k ? '#fff' : theme.text, fontWeight: '600', fontSize: 12 }}>{x.l}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 10 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.green} />}>
        {tab === 'revenue' && (data?.byCurrency || []).map((c: any) => (
          <View key={c.currencyCode} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>{c.currencyCode} Revenue & Forecasts</Text>
            <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4 }}>Today Gross: {formatMoney(c.todayGrossMinor, c.currencyCode)}</Text>
            <Text style={{ color: theme.green, fontSize: 13, fontWeight: '600' }}>This Month Platform: {formatMoney(c.thisMonthPlatformMinor, c.currencyCode)}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>Month-End Est: {formatMoney(c.projectedMonthEndPlatformMinor, c.currencyCode)}</Text>
            <Text style={{ color: theme.info, fontSize: 12 }}>Next Month: {c.nextMonthForecastStatus === 'estimated' ? formatMoney(c.nextMonthForecastMinor, c.currencyCode) : c.nextMonthForecastStatus}</Text>
          </View>
        ))}

        {tab !== 'revenue' && (list.length === 0 ? (
          <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 24 }}>No financial records in this view.</Text>
        ) : (
          list.map((row: any, idx: number) => (
            <View key={row._id || row.id || idx} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={{ color: theme.text, fontWeight: '700' }}>{row.journalNumber || row.publicId || row.status || 'Entry'}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                {row.category || row.gateway || row.reason || row.entityType || ''} · {row.status || (row.isSandbox ? 'SANDBOX' : '')}
              </Text>
              <Text style={{ color: theme.green, fontWeight: '700', marginTop: 4 }}>
                {row.amountMinor !== undefined ? formatMoney(row.amountMinor, row.currencyCode) : formatMoney(row.entries?.[0]?.amountMinor || 0, row.currencyCode || 'BTN')}
              </Text>
            </View>
          ))
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { paddingHorizontal: 10, paddingVertical: 8, gap: 8, alignItems: 'center' },
  pill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
  card: { borderWidth: 1, borderRadius: 12, padding: 13 },
});
