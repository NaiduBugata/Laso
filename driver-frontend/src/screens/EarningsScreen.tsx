import React, { useState } from "react";
import { Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { ActionButton, Badge, Field, Heading, Muted, Panel, Screen } from "../components/Ui";
import { fontFamily, ThemeTokens } from "../theme/tokens";
import { useLocalization } from "../localization";
import {
  DriverProfileData,
  DriverTransactionItem,
  EarningsPeriodData,
  formatMoney,
  WalletData,
} from "../types/driver";

type BackendPeriod = "daily" | "weekly" | "monthly" | "all";

export function EarningsScreen({
  theme,
  busy,
  profile,
  period,
  earnings,
  wallet,
  transactions,
  payouts,
  onSelectPeriod,
  onRequestPayout,
  onExport,
  onRefresh,
}: {
  theme: ThemeTokens;
  busy: boolean;
  profile: DriverProfileData;
  period: BackendPeriod;
  earnings: EarningsPeriodData | null;
  wallet: WalletData | null;
  transactions: DriverTransactionItem[];
  payouts: any[];
  onSelectPeriod: (period: BackendPeriod) => void;
  onRequestPayout: (amountMajor: number) => Promise<void>;
  onExport: (csvContents: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}) {
  const { t, formatDateTime, formatNumber } = useLocalization();
  const [amount, setAmount] = useState("");
  const currencyCode = wallet?.currencyCode || earnings?.currencyCode || profile.currencyCode || "BTN";
  const netMajor = earnings?.netMajor ?? 0;
  const grossMajor = earnings?.grossMajor ?? 0;
  const commissionMajor = earnings?.commissionMajor ?? 0;
  const incentivesMajor = earnings?.incentivesMajor ?? 0;
  const tripCount = earnings?.tripCount ?? 0;
  const walletBalance = wallet?.balanceMajor ?? 0;
  const commissionOwed = wallet?.commissionOwedMajor ?? 0;

  const escapeCsv = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
  const csvStatement = [
    ["Period", period],
    ["Currency", currencyCode],
    ["GeneratedAt", new Date().toISOString()],
    [],
    ["Type", "Title", "Amount", "Status", "CreatedAt"],
    ...transactions.map((tx) => [
      tx.kind,
      tx.title,
      tx.amountMajor.toFixed(2),
      tx.status,
      new Date(tx.createdAt).toISOString(),
    ]),
  ]
    .map((row) => row.map(escapeCsv).join(","))
    .join("\n");

  return (
    <Screen theme={theme}>
      <Heading
        title={t("earnings.title")}
        subtitle={t("earnings.subtitle")}
        theme={theme}
        action={
          <ActionButton
            label="Refresh"
            icon="refresh"
            compact
            variant="outline"
            theme={theme}
            onPress={() => void onRefresh()}
            loading={busy}
          />
        }
      />

      <View style={{ flexDirection: "row", gap: 8 }}>
        {(
          [
            ["daily", t("earnings.today")],
            ["weekly", t("earnings.week")],
            ["monthly", t("earnings.month")],
            ["all", "All"],
          ] as Array<[BackendPeriod, string]>
        ).map(([key, label]) => (
          <View key={key} style={{ flex: 1 }}>
            <ActionButton
              label={label}
              variant={period === key ? "primary" : "outline"}
              compact
              theme={theme}
              onPress={() => onSelectPeriod(key)}
            />
          </View>
        ))}
      </View>

      <Panel theme={theme} style={{ backgroundColor: theme.navy, borderColor: theme.navy }}>
        <Text style={{ color: "#CBD5E1", fontFamily: fontFamily.medium, fontSize: 13 }}>
          Verified Wallet Balance
        </Text>
        <Text style={{ color: "#FFFFFF", fontFamily: fontFamily.bold, fontSize: 30 }}>
          {formatMoney(walletBalance, currencyCode)}
        </Text>
        <Text style={{ color: "#CBD5E1", fontFamily: fontFamily.regular, fontSize: 12 }}>
          Commission Owed: {formatMoney(commissionOwed, currencyCode)} · Total Withdrawn:{" "}
          {formatMoney(wallet?.totalWithdrawnMajor ?? 0, currencyCode)}
        </Text>
      </Panel>

      <Panel theme={theme}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 17 }}>
            {period.toUpperCase()} Breakdown
          </Text>
          <Badge label={`${formatNumber(tripCount)} trips`} theme={theme} tone="success" />
        </View>
        <View style={{ gap: 9 }}>
          <BreakdownRow label={t("earnings.gross")} value={grossMajor} currencyCode={currencyCode} theme={theme} />
          <BreakdownRow
            label={t("earnings.commission")}
            value={-commissionMajor}
            currencyCode={currencyCode}
            theme={theme}
            negative
          />
          <BreakdownRow
            label={t("earnings.incentives")}
            value={incentivesMajor}
            currencyCode={currencyCode}
            theme={theme}
          />
          <View style={{ borderTopWidth: 1, borderColor: theme.border, paddingTop: 9 }}>
            <BreakdownRow
              label={t("earnings.yourNet")}
              value={netMajor}
              currencyCode={currencyCode}
              theme={theme}
              strong
            />
          </View>
        </View>
      </Panel>

      <Panel theme={theme}>
        <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 17 }}>
          {t("earnings.requestPayout")}
        </Text>
        <Muted theme={theme}>
          Available to request: {formatMoney(walletBalance, currencyCode)} · Account ending{" "}
          {profile.bankAccountLast4 || "----"}
        </Muted>
        <Field
          label={`Amount (${currencyCode})`}
          theme={theme}
          value={amount}
          onChangeText={setAmount}
          placeholder="100"
          keyboardType="numeric"
        />
        <ActionButton
          label={t("earnings.createPayout")}
          icon="bank-transfer"
          theme={theme}
          loading={busy}
          disabled={!amount || Number(amount) <= 0}
          onPress={() => {
            const parsed = Number(amount);
            if (!Number.isFinite(parsed) || parsed <= 0) return;
            void onRequestPayout(parsed).then(() => setAmount(""));
          }}
        />
      </Panel>

      <ActionButton
        label={t("earnings.exportCsv")}
        icon="file-download-outline"
        variant="outline"
        theme={theme}
        onPress={() => void onExport(csvStatement)}
      />

      <Panel theme={theme}>
        <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 17 }}>
          Payout Requests ({payouts.length})
        </Text>
        {payouts.length > 0 ? (
          payouts.slice(0, 10).map((p: any) => {
            const amtMajor = Number(p.amountMinor || 0) / 100;
            const status = String(p.status || "pending");
            return (
              <View
                key={String(p._id || p.id)}
                style={{
                  borderTopWidth: 1,
                  borderColor: theme.border,
                  paddingTop: 10,
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <View>
                  <Text style={{ color: theme.text, fontFamily: fontFamily.bold }}>
                    {formatMoney(amtMajor, p.currencyCode || currencyCode)}
                  </Text>
                  <Muted theme={theme}>{formatDateTime(new Date(p.createdAt || Date.now()).getTime())}</Muted>
                </View>
                <Badge
                  label={status.toUpperCase()}
                  theme={theme}
                  tone={status === "approved" || status === "paid" ? "success" : status === "rejected" ? "error" : "warning"}
                />
              </View>
            );
          })
        ) : (
          <Muted theme={theme}>No payout requests submitted yet.</Muted>
        )}
      </Panel>

      <Panel theme={theme}>
        <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 17 }}>
          {t("earnings.transactions")}
        </Text>
        {transactions.length > 0 ? (
          transactions.slice(0, 25).map((tx) => (
            <View
              key={tx.id}
              style={{
                borderTopWidth: 1,
                borderColor: theme.border,
                paddingTop: 10,
                flexDirection: "row",
                gap: 10,
                alignItems: "center",
              }}
            >
              <MaterialCommunityIcons
                name={tx.kind === "withdrawal" ? "bank-transfer" : tx.kind === "parcel_earning" ? "package-variant" : "car-outline"}
                size={22}
                color={tx.amountMajor < 0 ? theme.warning : theme.success}
              />
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontFamily: fontFamily.medium, fontSize: 13 }}>{tx.title}</Text>
                <Muted theme={theme}>{formatDateTime(tx.createdAt)}</Muted>
              </View>
              <View style={{ alignItems: "flex-end", gap: 3 }}>
                <Text style={{ color: tx.amountMajor < 0 ? theme.error : theme.text, fontFamily: fontFamily.bold }}>
                  {tx.amountMajor < 0 ? "−" : "+"}
                  {formatMoney(Math.abs(tx.amountMajor), tx.currencyCode)}
                </Text>
                <Badge
                  label={tx.status.toUpperCase()}
                  theme={theme}
                  tone={tx.status === "paid" || tx.status === "settled" || tx.status === "posted" ? "success" : "warning"}
                />
              </View>
            </View>
          ))
        ) : (
          <Muted theme={theme}>{t("earnings.noTransactions")}</Muted>
        )}
      </Panel>
    </Screen>
  );
}

function BreakdownRow({
  label,
  value,
  currencyCode,
  theme,
  negative = false,
  strong = false,
}: {
  label: string;
  value: number;
  currencyCode: string;
  theme: ThemeTokens;
  negative?: boolean;
  strong?: boolean;
}) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
      <Text style={{ color: theme.muted, fontFamily: strong ? fontFamily.bold : fontFamily.regular, fontSize: 13 }}>
        {label}
      </Text>
      <Text style={{ color: negative ? theme.error : theme.text, fontFamily: fontFamily.bold, fontSize: 13 }}>
        {negative ? "−" : ""}
        {formatMoney(Math.abs(value), currencyCode)}
      </Text>
    </View>
  );
}
