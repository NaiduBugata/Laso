import React, { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { formatMoney, mobileApi } from '../api';
import { ADMIN_LANGUAGES, AdminLocale, TRANSLATIONS } from '../i18n';
import { AdminTheme } from '../theme';

type MoreSection =
  | 'segments'
  | 'pricing'
  | 'vehicle_models'
  | 'subscriptions'
  | 'ads'
  | 'support_reasons'
  | 'required_actions'
  | 'regions'
  | 'subdivisions'
  | 'notifications'
  | 'site_content'
  | 'email_templates'
  | 'system_logs'
  | 'system_info'
  | 'admins'
  | 'audit';

export function MoreScreen({
  theme,
  locale,
  onToggleTheme,
  onChangeLocale,
  onLogout,
}: {
  theme: AdminTheme;
  locale: AdminLocale;
  onToggleTheme: () => void;
  onChangeLocale: (loc: AdminLocale) => void;
  onLogout: () => void;
}) {
  const t = TRANSLATIONS[locale];
  const [modalTitle, setModalTitle] = useState('');
  const [modalData, setModalData] = useState<any>(null);

  const openSection = async (sec: MoreSection, title: string) => {
    setModalTitle(title);
    try {
      if (sec === 'segments') setModalData(await mobileApi.segments());
      else if (sec === 'pricing') setModalData(await mobileApi.pricing());
      else if (sec === 'vehicle_models') setModalData(await mobileApi.vehicleModels());
      else if (sec === 'subscriptions') setModalData(await mobileApi.subPlans());
      else if (sec === 'ads') setModalData(await mobileApi.ads());
      else if (sec === 'support_reasons') setModalData(await mobileApi.supportReasons());
      else if (sec === 'required_actions') setModalData(await mobileApi.requiredActions());
      else if (sec === 'regions') setModalData(await mobileApi.regions());
      else if (sec === 'subdivisions') setModalData(await mobileApi.subdivisions());
      else if (sec === 'notifications') setModalData(await mobileApi.notifications());
      else if (sec === 'site_content') setModalData(await mobileApi.siteContent());
      else if (sec === 'email_templates') setModalData(await mobileApi.emailTemplates());
      else if (sec === 'system_logs') setModalData(await mobileApi.logsSummary());
      else if (sec === 'system_info') setModalData(await mobileApi.systemInfo());
      else if (sec === 'admins') setModalData(await mobileApi.adminUsers());
      else setModalData((await mobileApi.auditLogs()).items || []);
    } catch (e: any) {
      setModalData({ error: e?.response?.data?.error?.message || e?.message });
    }
  };

  const rows: Array<{ k: MoreSection; l: string }> = [
    { k: 'segments', l: 'Manage Segments' },
    { k: 'pricing', l: 'Segment Price Fares' },
    { k: 'vehicle_models', l: 'Vehicle Types & Outstation Catalog' },
    { k: 'subscriptions', l: 'Subscription Plans (Driver / Outstation / Ads)' },
    { k: 'ads', l: 'Outstation Ads & Agencies' },
    { k: 'support_reasons', l: 'Support & Cancellation Reasons' },
    { k: 'required_actions', l: 'Required Actions' },
    { k: 'notifications', l: 'Notifications Log' },
    { k: 'subdivisions', l: 'Countries, Districts & Cities' },
    { k: 'regions', l: 'Service Regions (Polygon editing on Web)' },
    { k: 'site_content', l: 'Site Content & Draft Policies' },
    { k: 'email_templates', l: 'Email Templates (HTML editing on Web)' },
    { k: 'system_logs', l: 'System Operational Logs (17 categories)' },
    { k: 'system_info', l: 'System Information (Node / RAM / Disk)' },
    { k: 'admins', l: 'Admin Users' },
    { k: 'audit', l: 'Audit Logs' },
  ];

  const renderModalContent = () => {
    if (!modalData) return null;
    if (modalData.error) return <Text style={{ color: theme.danger }}>{modalData.error}</Text>;
    if (!Array.isArray(modalData) && modalData.runtime) {
      return (
        <View style={[styles.itemCard, { borderColor: theme.border, backgroundColor: theme.surface }]}>
          <Text style={{ color: theme.text, fontWeight: '700' }}>Node {modalData.runtime?.nodeVersion} ({modalData.runtime?.environment})</Text>
          <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>RAM Used: {modalData.memory?.usagePct}% · CPU Threads: {modalData.cpu?.logicalThreads}</Text>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>MongoDB: {String(modalData.services?.mongodbConnected)} · Redis: {String(modalData.services?.redisHealthy)} · Socket Clients: {modalData.services?.activeSocketConnections}</Text>
        </View>
      );
    }
    const list: any[] = Array.isArray(modalData) ? modalData : [];
    return list.map((it, idx) => (
      <View key={it._id || it.id || it.slug || it.category || idx} style={[styles.itemCard, { borderColor: theme.border, backgroundColor: theme.surface }]}>
        <Text style={{ color: theme.text, fontWeight: '700' }}>
          {it.displayName || it.name || it.title || it.action || it.category || it.email || it.code || it.regionSlug}
        </Text>
        <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>
          {it.baseFareMinor !== undefined
            ? `Base ${formatMoney(it.baseFareMinor, it.currencyCode)} · ${it.vehicleCategorySlug}`
            : it.finalAmountMinor !== undefined
              ? `${formatMoney(it.finalAmountMinor, it.currencyCode)} · ${it.durationDays}d`
              : it.total !== undefined
                ? `${it.total} entries · ${it.errorCount || 0} errors`
                : it.status || it.role || it.level || ''}
        </Text>
      </View>
    ));
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={styles.wrap}>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.rowBetween}>
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{t.themeMode}</Text>
          <Switch value={theme.mode === 'dark'} onValueChange={onToggleTheme} trackColor={{ true: theme.green, false: theme.border }} />
        </View>

        <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 12, marginBottom: 8 }}>{t.language}</Text>
        <View style={styles.langRow}>
          {ADMIN_LANGUAGES.map((l) => (
            <TouchableOpacity
              key={l.code}
              style={[styles.langBtn, { borderColor: theme.border, backgroundColor: locale === l.code ? theme.green : theme.surfaceAlt }]}
              onPress={() => onChangeLocale(l.code)}
            >
              <Text style={{ color: locale === l.code ? theme.onPrimary : theme.text, fontWeight: '600', fontSize: 12 }}>{l.nativeLabel}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <Text style={{ color: theme.textMuted, fontSize: 11, marginHorizontal: 4 }}>
        Note: Advanced GeoJSON polygon drawing and rich HTML email editing are desktop-optimized in Admin Web.
      </Text>

      {rows.map((r) => (
        <TouchableOpacity key={r.k} style={[styles.menuRow, { backgroundColor: theme.surface, borderColor: theme.border }]} onPress={() => openSection(r.k, r.l)}>
          <Text style={{ color: theme.text, fontWeight: '600', fontSize: 14 }}>{r.l}</Text>
          <Text style={{ color: theme.textMuted }}>›</Text>
        </TouchableOpacity>
      ))}

      <TouchableOpacity testID="admin-logout-btn" style={[styles.logoutBtn, { backgroundColor: theme.danger }]} onPress={onLogout}>
        <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>{t.logout}</Text>
      </TouchableOpacity>

      <Modal visible={Boolean(modalTitle)} animationType="slide" onRequestClose={() => setModalTitle('')}>
        <View style={{ flex: 1, backgroundColor: theme.bg }}>
          <View style={[styles.modalHead, { backgroundColor: theme.navy }]}>
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 }}>{modalTitle}</Text>
            <TouchableOpacity onPress={() => setModalTitle('')}>
              <Text style={{ color: '#fff', fontWeight: '600' }}>Close</Text>
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
            {renderModalContent()}
          </ScrollView>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 14, gap: 10 },
  card: { borderWidth: 1, borderRadius: 12, padding: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  langRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  langBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1 },
  menuRow: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logoutBtn: { marginTop: 10, paddingVertical: 13, borderRadius: 12, alignItems: 'center' },
  modalHead: { paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemCard: { borderWidth: 1, borderRadius: 10, padding: 12 },
});
