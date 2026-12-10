import React, { useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { mobileApi } from '../api';
import { AdminTheme } from '../theme';
import { TRANSLATIONS, AdminLocale } from '../i18n';

export function LoginScreen({
  theme,
  locale,
  onLoggedIn,
}: {
  theme: AdminTheme;
  locale: AdminLocale;
  onLoggedIn: (data: { accessToken: string; refreshToken: string; admin: any }) => void;
}) {
  const t = TRANSLATIONS[locale];
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    setLoading(true);
    try {
      const data = await mobileApi.login(email.trim(), password, totpCode.trim() || undefined);
      onLoggedIn(data);
    } catch (e: any) {
      setError(e?.response?.data?.error?.message || e?.message || 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.container, { backgroundColor: theme.navy }]}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={[styles.card, { backgroundColor: theme.surface }]}>
          <View style={styles.brandRow}>
            <Image source={require('../../assets/icon.png')} style={styles.logo} />
            <View>
              <Text style={[styles.title, { color: theme.navy }]}>{t.portalTitle}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>com.laso.admin · Operations & Approvals</Text>
            </View>
          </View>

          {error ? <Text style={[styles.err, { color: theme.danger }]}>{error}</Text> : null}

          <Text style={[styles.label, { color: theme.textMuted }]}>{t.email}</Text>
          <TextInput
            testID="admin-email-input"
            style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.bg }]}
            value={email}
            onChangeText={setEmail}
            placeholder="admin@laso.bt"
            placeholderTextColor={theme.textMuted}
            autoCapitalize="none"
            keyboardType="email-address"
          />

          <Text style={[styles.label, { color: theme.textMuted }]}>{t.password}</Text>
          <TextInput
            testID="admin-password-input"
            style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.bg }]}
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••••••"
            placeholderTextColor={theme.textMuted}
            secureTextEntry
          />

          <Text style={[styles.label, { color: theme.textMuted }]}>{t.mfaCode}</Text>
          <TextInput
            testID="admin-mfa-input"
            style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.bg }]}
            value={totpCode}
            onChangeText={setTotpCode}
            placeholder="Optional 6-digit TOTP"
            placeholderTextColor={theme.textMuted}
            keyboardType="number-pad"
          />

          <TouchableOpacity
            testID="admin-login-btn"
            style={[styles.btn, { backgroundColor: theme.green }]}
            onPress={submit}
            disabled={loading}
          >
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>{t.signIn}</Text>}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  card: { borderRadius: 16, padding: 22, elevation: 5 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 },
  logo: { width: 46, height: 46, borderRadius: 10 },
  title: { fontSize: 19, fontWeight: '700' },
  err: { marginBottom: 12, fontWeight: '600', fontSize: 13 },
  label: { fontSize: 12, fontWeight: '600', marginBottom: 5, marginTop: 8 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  btn: { marginTop: 18, borderRadius: 10, paddingVertical: 13, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
