import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { formatMoney, mobileApi, SOCKET_URL } from '../api';
import { AdminLocale, TRANSLATIONS } from '../i18n';
import { AdminTheme } from '../theme';

type ApprovalTab = 'daily_kyc' | 'outstation_kyc' | 'vehicles' | 'payouts' | 'claims';

function resolveAssetUrl(url?: string): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  return `${SOCKET_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function ApprovalsScreen({
  theme,
  locale,
  liveEventsCount = 0,
}: {
  theme: AdminTheme;
  locale: AdminLocale;
  liveEventsCount?: number;
}) {
  const t = TRANSLATIONS[locale];
  const [tab, setTab] = useState<ApprovalTab>('daily_kyc');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<any>(null);
  const [reasonText, setReasonText] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'daily_kyc') {
        const res = await mobileApi.drivers({ limit: 50 });
        setItems((res.items || []).filter((d: any) => (d.dailyKycStatus || d.kycStatus) !== 'approved'));
      } else if (tab === 'outstation_kyc') {
        const res = await mobileApi.drivers({ limit: 50 });
        setItems((res.items || []).filter((d: any) => d.outstationKycStatus !== 'approved'));
      } else if (tab === 'vehicles') {
        const res = await mobileApi.vehicles({ status: 'pending', limit: 30 });
        setItems(res.items || []);
      } else if (tab === 'payouts') {
        setItems(await mobileApi.payouts('queued'));
      } else {
        setItems(await mobileApi.claims());
      }
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    void load();
  }, [load, liveEventsCount]);

  const inspectDriver = async (driverId: string) => {
    try {
      setDetail(await mobileApi.driverDetail(driverId));
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not load driver details.');
    }
  };

  const actKyc = async (
    driverId: string,
    scope: 'daily' | 'outstation',
    decision: 'approved' | 'rejected' | 'resubmission_required',
  ) => {
    if ((decision === 'rejected' || decision === 'resubmission_required') && !reasonText.trim()) {
      Alert.alert('Reason Required', 'Open Inspect Docs or enter a reason before rejecting.');
      return;
    }
    await mobileApi.scopedKycReview(
      driverId,
      scope,
      decision,
      reasonText.trim() || (decision === 'approved' ? 'Approved via Admin Mobile' : 'Requires update'),
    );
    setReasonText('');
    if (detail?.driver?._id === driverId) await inspectDriver(driverId);
    await load();
  };

  const actDoc = async (driverId: string, docId: string, decision: 'approved' | 'rejected' | 'resubmission_required') => {
    await mobileApi.reviewDoc(
      driverId,
      docId,
      decision,
      reasonText.trim() || (decision === 'approved' ? 'Verified' : 'Document rejected via Admin Mobile'),
    );
    await inspectDriver(driverId);
    await load();
  };

  const actVehicle = async (id: string, decision: 'approved' | 'rejected') => {
    await mobileApi.reviewVehicle(id, decision);
    if (detail?.driver?._id) await inspectDriver(detail.driver._id);
    await load();
  };

  const actPayout = async (id: string, ok: boolean) => {
    if (ok) await mobileApi.approvePayout(id);
    else await mobileApi.rejectPayout(id);
    await load();
  };

  const actClaim = async (id: string) => {
    await mobileApi.resolveClaim(id, 5000);
    await load();
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, backgroundColor: theme.surface, borderBottomWidth: 1, borderBottomColor: theme.border }}
        contentContainerStyle={styles.tabs}
      >
        {[
          { k: 'daily_kyc', l: 'Daily KYC' },
          { k: 'outstation_kyc', l: 'Outstation KYC' },
          { k: 'vehicles', l: 'Vehicles' },
          { k: 'payouts', l: 'Payouts' },
          { k: 'claims', l: 'Claims' },
        ].map((x) => (
          <TouchableOpacity
            key={x.k}
            style={[styles.pill, { backgroundColor: tab === x.k ? theme.navy : theme.surfaceAlt, borderColor: theme.border }]}
            onPress={() => setTab(x.k as ApprovalTab)}
          >
            <Text style={{ color: tab === x.k ? '#fff' : theme.text, fontWeight: '600', fontSize: 12 }}>{x.l}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 12, gap: 10 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={theme.green} />}
      >
        {loading ? (
          <ActivityIndicator color={theme.green} style={{ marginTop: 24 }} />
        ) : items.length === 0 ? (
          <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 24 }}>
            All caught up! Nothing pending in this queue.
          </Text>
        ) : (
          items.map((item) => (
            <View key={item._id || item.id} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              {(tab === 'daily_kyc' || tab === 'outstation_kyc') && (
                <>
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{item.fullName}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {item.phoneMasked || item.phoneE164} · {item.serviceRegionSlug} · Status:{' '}
                    {tab === 'daily_kyc' ? item.dailyKycStatus || item.kycStatus : item.outstationKycStatus || 'not_submitted'}
                  </Text>
                  <View style={styles.btnRow}>
                    <TouchableOpacity style={[styles.btn, { backgroundColor: theme.navy }]} onPress={() => void inspectDriver(item._id)}>
                      <Text style={{ color: '#fff', fontWeight: '600', fontSize: 12 }}>Inspect Docs</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.btn, { backgroundColor: theme.green }]}
                      onPress={() => void actKyc(item._id, tab === 'daily_kyc' ? 'daily' : 'outstation', 'approved')}
                    >
                      <Text style={{ color: theme.onPrimary, fontWeight: '600', fontSize: 12 }}>{t.approve}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.btn, { backgroundColor: theme.warning }]}
                      onPress={() => void actKyc(item._id, tab === 'daily_kyc' ? 'daily' : 'outstation', 'resubmission_required')}
                    >
                      <Text style={{ color: '#fff', fontWeight: '600', fontSize: 12 }}>Resubmit</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}

              {tab === 'vehicles' && (
                <>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>
                    {item.plateNumber} ({item.categorySlug})
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {item.makeModel} · {item.seatCapacity} seats · {item.maxCargoKg} kg
                  </Text>
                  <View style={styles.btnRow}>
                    <TouchableOpacity style={[styles.btn, { backgroundColor: theme.green }]} onPress={() => void actVehicle(item._id, 'approved')}>
                      <Text style={{ color: theme.onPrimary, fontWeight: '600', fontSize: 12 }}>{t.approve}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.btn, { backgroundColor: theme.danger }]} onPress={() => void actVehicle(item._id, 'rejected')}>
                      <Text style={{ color: '#fff', fontWeight: '600', fontSize: 12 }}>{t.reject}</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}

              {tab === 'payouts' && (
                <>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>{formatMoney(item.amountMinor, item.currencyCode)}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    Driver ID: {item.driverId} · {item.status}
                  </Text>
                  <View style={styles.btnRow}>
                    <TouchableOpacity style={[styles.btn, { backgroundColor: theme.green }]} onPress={() => void actPayout(item._id, true)}>
                      <Text style={{ color: theme.onPrimary, fontWeight: '600', fontSize: 12 }}>{t.approve}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.btn, { backgroundColor: theme.danger }]} onPress={() => void actPayout(item._id, false)}>
                      <Text style={{ color: '#fff', fontWeight: '600', fontSize: 12 }}>{t.reject}</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}

              {tab === 'claims' && (
                <>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>
                    {item.claimType?.toUpperCase()} — {item.status}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>{item.description}</Text>
                  {item.status !== 'resolved' && (
                    <View style={styles.btnRow}>
                      <TouchableOpacity style={[styles.btn, { backgroundColor: theme.green }]} onPress={() => void actClaim(item._id)}>
                        <Text style={{ color: theme.onPrimary, fontWeight: '600', fontSize: 12 }}>Resolve</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </>
              )}
            </View>
          ))
        )}
      </ScrollView>

      <Modal visible={Boolean(detail)} animationType="slide" onRequestClose={() => setDetail(null)}>
        <View style={{ flex: 1, backgroundColor: theme.bg, padding: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 17 }}>
              Inspect: {detail?.driver?.fullName}
            </Text>
            <TouchableOpacity style={[styles.btn, { backgroundColor: theme.navy }]} onPress={() => setDetail(null)}>
              <Text style={{ color: '#fff', fontWeight: '600' }}>Close</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 30 }}>
            <TextInput
              value={reasonText}
              onChangeText={setReasonText}
              placeholder="Reason note (required for reject / resubmit)"
              placeholderTextColor={theme.textMuted}
              style={{
                borderWidth: 1,
                borderColor: theme.border,
                borderRadius: 8,
                padding: 10,
                color: theme.text,
                backgroundColor: theme.surface,
              }}
            />

            <View style={styles.btnRow}>
              <TouchableOpacity style={[styles.btn, { backgroundColor: theme.green }]} onPress={() => void actKyc(detail.driver._id, 'daily', 'approved')}>
                <Text style={{ color: theme.onPrimary, fontWeight: '600', fontSize: 12 }}>Approve Daily</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, { backgroundColor: theme.navy }]} onPress={() => void actKyc(detail.driver._id, 'outstation', 'approved')}>
                <Text style={{ color: '#fff', fontWeight: '600', fontSize: 12 }}>Approve Outstation</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, { backgroundColor: theme.danger }]} onPress={() => void actKyc(detail.driver._id, 'daily', 'rejected')}>
                <Text style={{ color: '#fff', fontWeight: '600', fontSize: 12 }}>Reject</Text>
              </TouchableOpacity>
            </View>

            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15, marginTop: 6 }}>
              Submitted Documents ({detail?.documents?.length || 0})
            </Text>
            {(detail?.documents || []).map((doc: any) => {
              const previewUrl = resolveAssetUrl(doc.viewUrl);
              return (
                <View key={doc._id} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>
                    {doc.docType} · {doc.verificationStatus || doc.status}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>{doc.documentNumberMasked}</Text>
                  {previewUrl ? (
                    <Image
                      source={{ uri: previewUrl }}
                      style={{ width: '100%', height: 150, borderRadius: 8, marginTop: 8, backgroundColor: theme.surfaceAlt }}
                      resizeMode="contain"
                    />
                  ) : null}
                  <View style={styles.btnRow}>
                    <TouchableOpacity style={[styles.btn, { backgroundColor: theme.green }]} onPress={() => void actDoc(detail.driver._id, doc._id, 'approved')}>
                      <Text style={{ color: theme.onPrimary, fontWeight: '600', fontSize: 12 }}>Approve Doc</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.btn, { backgroundColor: theme.danger }]} onPress={() => void actDoc(detail.driver._id, doc._id, 'rejected')}>
                      <Text style={{ color: '#fff', fontWeight: '600', fontSize: 12 }}>Reject Doc</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}

            <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15, marginTop: 6 }}>
              Registered Vehicles ({detail?.vehicles?.length || 0})
            </Text>
            {(detail?.vehicles || []).map((v: any) => (
              <View key={v._id} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>
                  {v.plateNumber} ({v.categorySlug}) · {v.inspectionStatus}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>{v.makeModel} · {v.color}</Text>
                {v.inspectionStatus !== 'approved' && (
                  <View style={styles.btnRow}>
                    <TouchableOpacity style={[styles.btn, { backgroundColor: theme.green }]} onPress={() => void actVehicle(v._id, 'approved')}>
                      <Text style={{ color: theme.onPrimary, fontWeight: '600', fontSize: 12 }}>Approve Vehicle</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.btn, { backgroundColor: theme.danger }]} onPress={() => void actVehicle(v._id, 'rejected')}>
                      <Text style={{ color: '#fff', fontWeight: '600', fontSize: 12 }}>Reject</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { paddingHorizontal: 10, paddingVertical: 8, gap: 8, alignItems: 'center' },
  pill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
  card: { borderWidth: 1, borderRadius: 12, padding: 13 },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  btn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
});
