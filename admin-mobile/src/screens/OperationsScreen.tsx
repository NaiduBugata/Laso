import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { formatMoney, mobileApi } from '../api';
import { AdminTheme } from '../theme';

type OpsTab = 'daily_reports' | 'outstation' | 'pool' | 'live_rides' | 'drivers' | 'riders' | 'parcels';

export function OperationsScreen({ theme, liveEventsCount = 0 }: { theme: AdminTheme; liveEventsCount?: number }) {
  const [tab, setTab] = useState<OpsTab>('daily_reports');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [items, setItems] = useState<any[]>([]);
  const [extraMeta, setExtraMeta] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const seqRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    const reqId = ++seqRef.current;
    setLoading(true);
    try {
      if (tab === 'daily_reports') {
        const res = await mobileApi.dailyRides({
          reportCategory: statusFilter !== 'all' ? statusFilter : undefined,
          rideId: debouncedSearch || undefined,
          limit: 25,
        });
        if (seqRef.current !== reqId) return;
        setItems(res.items || []);
        setExtraMeta(res.summary);
      } else if (tab === 'outstation') {
        const res = await mobileApi.outstationRequests();
        if (seqRef.current !== reqId) return;
        setItems(res.items || []);
        setExtraMeta(res.summary);
      } else if (tab === 'pool') {
        const res = await mobileApi.poolRides();
        if (seqRef.current !== reqId) return;
        setItems(res.items || []);
        setExtraMeta(res.sharedTripTotals);
      } else if (tab === 'live_rides') {
        const res = await mobileApi.rides({ activeOnly: 'true', limit: 25 });
        if (seqRef.current !== reqId) return;
        setItems(res.items || []);
        setExtraMeta(null);
      } else if (tab === 'drivers') {
        const res = await mobileApi.drivers({ search: debouncedSearch || undefined, limit: 25 });
        if (seqRef.current !== reqId) return;
        setItems(res.items || []);
        setExtraMeta(null);
      } else if (tab === 'riders') {
        const res = await mobileApi.riders({ search: debouncedSearch || undefined, limit: 25 });
        if (seqRef.current !== reqId) return;
        setItems(res.items || []);
        setExtraMeta(null);
      } else {
        const res = await mobileApi.parcels({ limit: 25 });
        if (seqRef.current !== reqId) return;
        setItems(res.items || []);
        setExtraMeta(null);
      }
    } finally {
      if (seqRef.current === reqId) setLoading(false);
    }
  }, [tab, debouncedSearch, statusFilter]);

  useEffect(() => {
    void load();
  }, [load, liveEventsCount]);

  const cancelRide = (id: string) => {
    Alert.alert('Cancel Ride', 'Cancel this ride with audited reason?', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Cancel Ride',
        style: 'destructive',
        onPress: async () => {
          await mobileApi.cancelRide(id, 'ADMIN_MOBILE_CANCEL');
          void load();
        },
      },
    ]);
  };

  const toggleRider = async (r: any) => {
    await mobileApi.riderStatus(r._id, r.status === 'suspended' ? 'active' : 'suspended');
    void load();
  };

  const acceptOutstationBid = async (reqId: string, bidId: string) => {
    await mobileApi.acceptOutstationBid(reqId, bidId);
    void load();
  };

  const tabs: Array<{ key: OpsTab; label: string }> = [
    { key: 'daily_reports', label: 'Daily Reports' },
    { key: 'outstation', label: 'Outstation' },
    { key: 'pool', label: 'Pool Reports' },
    { key: 'live_rides', label: 'Live Rides' },
    { key: 'drivers', label: 'Drivers' },
    { key: 'riders', label: 'Riders' },
    { key: 'parcels', label: 'Parcels' },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, backgroundColor: theme.surface, borderBottomWidth: 1, borderBottomColor: theme.border }} contentContainerStyle={styles.tabs}>
        {tabs.map((x) => (
          <TouchableOpacity
            key={x.key}
            style={[styles.pill, { backgroundColor: tab === x.key ? theme.navy : theme.surfaceAlt, borderColor: theme.border }]}
            onPress={() => { setTab(x.key); setStatusFilter('all'); }}
          >
            <Text style={{ color: tab === x.key ? '#fff' : theme.text, fontWeight: '600', fontSize: 12 }}>{x.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.searchBar}>
        <TextInput
          style={[styles.input, { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border }]}
          placeholder={tab === 'daily_reports' ? 'Search Ride ID...' : 'Search by name, phone or tracking...'}
          placeholderTextColor={theme.textMuted}
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={load}
        />
        {tab === 'daily_reports' && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: 8 }} contentContainerStyle={{ gap: 6 }}>
            {['all', 'completed', 'ongoing', 'requested', 'cancelled', 'no_driver'].map((st) => (
              <TouchableOpacity
                key={st}
                style={[styles.chip, { backgroundColor: statusFilter === st ? theme.green : theme.surface, borderColor: theme.border }]}
                onPress={() => setStatusFilter(st)}
              >
                <Text style={{ color: statusFilter === st ? theme.onPrimary : theme.text, fontSize: 11, fontWeight: '600' }}>{st}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 12, gap: 10 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={theme.green} />}
      >
        {extraMeta && tab === 'daily_reports' && (
          <View style={[styles.summaryStrip, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={{ color: theme.text, fontSize: 12, fontWeight: '600' }}>
              Total: {extraMeta.totalAllStatuses || 0} · Done: {extraMeta.completed || 0} · Ongoing: {extraMeta.ongoing || 0} · Cancel: {(extraMeta.userCancelled || 0) + (extraMeta.driverCancelled || 0)}
            </Text>
          </View>
        )}

        {loading ? (
          <ActivityIndicator color={theme.green} style={{ marginTop: 24 }} />
        ) : items.length === 0 ? (
          <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 24 }}>No records found.</Text>
        ) : (
          items.map((item) => (
            <View key={item._id || item.id} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              {(tab === 'daily_reports' || tab === 'live_rides' || tab === 'pool') && (
                <>
                  <View style={styles.rowBetween}>
                    <Text style={{ color: theme.text, fontWeight: '700' }}>{item.rideNumber || item.publicId}</Text>
                    <Text style={{ color: theme.info, fontWeight: '700', fontSize: 12 }}>{item.statusName}</Text>
                  </View>
                  <Text style={{ color: theme.text, fontSize: 12, marginTop: 4 }}>
                    <Text style={{ color: theme.green, fontWeight: '700' }}>● </Text>{item.pickup?.address}
                  </Text>
                  <Text style={{ color: theme.text, fontSize: 12 }}>
                    <Text style={{ color: theme.danger, fontWeight: '700' }}>● </Text>{item.destination?.address}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>
                    {formatMoney(item.finalFareMinor, item.currencyCode)} · {item.vehicleCategorySlug} · {item.rider?.fullName || 'Rider'} / {item.driver?.fullName || 'Unassigned'}
                  </Text>
                  {[12, 14, 15, 16].includes(item.statusCode) && (
                    <TouchableOpacity style={[styles.actionBtn, { backgroundColor: theme.danger }]} onPress={() => cancelRide(item.id || item._id)}>
                      <Text style={{ color: '#fff', fontWeight: '600', fontSize: 12 }}>Cancel Ride</Text>
                    </TouchableOpacity>
                  )}
                </>
              )}

              {tab === 'outstation' && (
                <>
                  <View style={styles.rowBetween}>
                    <Text style={{ color: theme.text, fontWeight: '700' }}>{item.publicId} ({item.tripMode})</Text>
                    <Text style={{ color: theme.info, fontWeight: '700', fontSize: 12 }}>{item.status}</Text>
                  </View>
                  <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>{item.pickup?.address} → {item.destination?.address}</Text>
                  <Text style={{ color: theme.text, fontSize: 12, marginTop: 2 }}>Budget: {formatMoney(item.budgetMinor, item.currencyCode)} · Bids: {item.bidCount || 0}</Text>
                  {(item.bids || []).filter((b: any) => b.status === 'pending').map((b: any) => (
                    <TouchableOpacity key={b.id} style={[styles.actionBtn, { backgroundColor: theme.green }]} onPress={() => acceptOutstationBid(item.id, b.id)}>
                      <Text style={{ color: theme.onPrimary, fontWeight: '600', fontSize: 12 }}>Accept Bid {formatMoney(b.amountMinor, b.currencyCode)}</Text>
                    </TouchableOpacity>
                  ))}
                </>
              )}

              {tab === 'drivers' && (
                <>
                  <View style={styles.rowBetween}>
                    <Text style={{ color: theme.text, fontWeight: '700' }}>{item.fullName}</Text>
                    <Text style={{ color: item.onlineStatus === 'online' ? theme.green : theme.textMuted, fontWeight: '700', fontSize: 12 }}>{item.onlineStatus}</Text>
                  </View>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>{item.phoneMasked || item.phoneE164} · {item.serviceRegionSlug}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>Daily KYC: {item.dailyKycStatus || item.kycStatus} · Outstation: {item.outstationKycStatus || 'not_submitted'}</Text>
                </>
              )}

              {tab === 'riders' && (
                <>
                  <View style={styles.rowBetween}>
                    <Text style={{ color: theme.text, fontWeight: '700' }}>{item.fullName}</Text>
                    <Text style={{ color: item.status === 'active' ? theme.green : theme.danger, fontWeight: '700', fontSize: 12 }}>{item.status}</Text>
                  </View>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>{item.phoneMasked || item.phoneE164} · {item.countryCode}</Text>
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: item.status === 'suspended' ? theme.green : theme.danger }]}
                    onPress={() => toggleRider(item)}
                  >
                    <Text style={{ color: item.status === 'suspended' ? theme.onPrimary : '#fff', fontWeight: '600', fontSize: 12 }}>
                      {item.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                    </Text>
                  </TouchableOpacity>
                </>
              )}

              {tab === 'parcels' && (
                <>
                  <View style={styles.rowBetween}>
                    <Text style={{ color: theme.text, fontWeight: '700' }}>{item.trackingCode}</Text>
                    <Text style={{ color: theme.info, fontWeight: '700', fontSize: 12 }}>{item.status}</Text>
                  </View>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>{item.vehicleType} ({item.distanceScope}) · {item.totalWeightKg}kg</Text>
                  <Text style={{ color: theme.text, fontSize: 12 }}>{formatMoney(item.totalFareMinor, item.currencyCode)}</Text>
                </>
              )}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { paddingHorizontal: 10, paddingVertical: 8, gap: 8, alignItems: 'center' },
  pill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
  searchBar: { paddingHorizontal: 12, paddingTop: 10 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1 },
  summaryStrip: { borderWidth: 1, borderRadius: 10, padding: 10 },
  card: { borderWidth: 1, borderRadius: 12, padding: 13 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  actionBtn: { marginTop: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, alignSelf: 'flex-start' },
});
