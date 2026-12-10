import React, { useCallback, useState } from "react";
import { Alert, Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import Button from "@/components/Button";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { Colors } from "@/constants";
import { LocalSimulationService } from "@/src/services/simulation/LocalSimulationService";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import { getReq, postReq } from "@/config/apiService";
import { formatZoneMoney, toMajorUnits, toMinorUnits } from "@/utils/money";
import { useAppTheme } from "@/hooks/useAppTheme";

interface WalletTxItem {
  id: string;
  type: "credit" | "debit";
  amount: number;
  currencyCode: string;
  description: string;
  createdAt: string | number;
}

const WalletScreen = () => {
  const navigation = useNavigation<any>();
  const { colors } = useAppTheme();
  const [currencyCode, setCurrencyCode] = useState("BTN");
  const [walletBalance, setWalletBalance] = useState(() =>
    LASO_SIMULATION_MODE ? LocalSimulationService.getSnapshot().walletBalance : 0,
  );
  const [transactions, setTransactions] = useState<WalletTxItem[]>(() =>
    LASO_SIMULATION_MODE
      ? LocalSimulationService.getSnapshot().transactions.map((t: any) => ({
          id: String(t.id),
          type: t.type === "credit" ? "credit" : "debit",
          amount: Number(t.amount || 0),
          currencyCode: "BTN",
          description: String(t.description || "Wallet transaction"),
          createdAt: t.createdAt,
        }))
      : [],
  );
  const [isLoading, setIsLoading] = useState(false);

  const loadWallet = useCallback(async () => {
    if (LASO_SIMULATION_MODE) {
      const snap = LocalSimulationService.getSnapshot();
      setWalletBalance(snap.walletBalance);
      setTransactions(
        snap.transactions.map((t: any) => ({
          id: String(t.id),
          type: t.type === "credit" ? "credit" : "debit",
          amount: Number(t.amount || 0),
          currencyCode: "BTN",
          description: String(t.description || "Wallet transaction"),
          createdAt: t.createdAt,
        })),
      );
      return;
    }

    setIsLoading(true);
    try {
      const data = await getReq({ url: "wallet" });
      const code = String(data?.currencyCode || "BTN");
      setCurrencyCode(code);
      setWalletBalance(toMajorUnits(Number(data?.availableBalanceMinor || 0), code));
      const txItems = Array.isArray(data?.transactions) ? data.transactions : [];
      setTransactions(
        txItems.map((t: any) => {
          const txCode = String(t.currencyCode || code);
          const minor = Number(t.amountMinor || 0);
          return {
            id: String(t.id),
            type: t.entryType === "credit" || minor > 0 ? "credit" : "debit",
            amount: Math.abs(toMajorUnits(minor, txCode)),
            currencyCode: txCode,
            description: String(t.description || t.category || "Wallet transaction"),
            createdAt: t.createdAt || Date.now(),
          };
        }),
      );
    } catch (error) {
      Alert.alert(
        "Wallet unavailable",
        error instanceof Error ? error.message : "Could not load wallet.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadWallet();
    }, [loadWallet])
  );

  const addWalletCredit = async () => {
    if (LASO_SIMULATION_MODE) {
      try {
        LocalSimulationService.addWalletTransaction("credit", 100, "Wallet credit");
        await loadWallet();
      } catch (error) {
        Alert.alert("Wallet error", error instanceof Error ? error.message : String(error));
      }
      return;
    }

    setIsLoading(true);
    try {
      const intent = await postReq({
        url: "wallet/topup/intent",
        data: {
          amountMinor: toMinorUnits(100, currencyCode),
          currencyCode,
        },
      });
      if (intent?.isSandbox && intent?.paymentId) {
        await postReq({
          url: `payments/sandbox/${intent.paymentId}/confirm`,
          data: {},
        });
        await loadWallet();
        Alert.alert("Top-up complete", `${formatZoneMoney(100, currencyCode)} credited via sandbox.`);
      } else if (intent?.checkoutUrl) {
        await Linking.openURL(intent.checkoutUrl);
      }
    } catch (error) {
      Alert.alert("Wallet error", error instanceof Error ? error.message : String(error));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaWrapper
      scrollEnabled={false}
      backgroundColor={colors.background}
    >
      <View style={[styles.header, { backgroundColor: colors.background }]}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>Wallet</Text>
      </View>

      <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
        <View style={[
          styles.balanceCard,
          {
            backgroundColor: colors.tokens.background.surface,
            borderColor: colors.tokens.border.subtle,
            borderRadius: colors.tokens.radius.card,
          },
        ]}>
          <Text style={[
            styles.eyebrow,
            { color: colors.tokens.text.secondary },
          ]}>LASO WALLET</Text>
          <Text style={[
            styles.balanceLabel,
            { color: colors.tokens.text.secondary },
          ]}>Available balance</Text>
          <Text style={[
            styles.balance,
            { color: colors.tokens.text.primary },
          ]}>{formatZoneMoney(walletBalance, currencyCode)}</Text>
          {LASO_SIMULATION_MODE ? (
            <Button
              onPress={() => void addWalletCredit()}
              loading={isLoading}
              disabled={isLoading}
              style={[
                styles.creditButton,
                { backgroundColor: colors.tokens.action.primary },
              ]}
              textStyle={[
                styles.creditButtonText,
                { color: colors.tokens.action.onPrimary },
              ]}
            >
              Add balance
            </Button>
          ) : (
            <Text style={{ color: colors.tokens.text.secondary, fontSize: 13, marginTop: 6 }}>
              Verified backend ledger balance for wallet trip settlements and credits.
            </Text>
          )}
        </View>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>Transactions</Text>
        {transactions.length === 0 ? (
          <View style={[
            styles.emptyState,
            {
              backgroundColor: colors.surfaceSecondary,
              borderRadius: colors.tokens.radius.card,
            },
          ]}>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>Wallet activity will appear here.</Text>
          </View>
        ) : transactions.map((transaction) => (
          <View
            key={String(transaction.id)}
            style={[
              styles.transaction,
              {
                backgroundColor: colors.surfaceSecondary,
                borderRadius: colors.tokens.radius.card,
              },
            ]}
          >
            <View style={[styles.transactionIcon, { backgroundColor: colors.background }]}>
              <Ionicons
                name={transaction.type === "credit" ? "add" : "arrow-up"}
                size={20}
                color={
                  transaction.type === "credit"
                    ? colors.tokens.semantic.success.foreground
                    : colors.tokens.semantic.error.foreground
                }
              />
            </View>
            <View style={styles.transactionDetails}>
              <Text style={[styles.transactionTitle, { color: colors.text }]}>{transaction.description}</Text>
              <Text style={[styles.transactionDate, { color: colors.textSecondary }]}>
                {new Date(transaction.createdAt || Date.now()).toLocaleString()}
              </Text>
            </View>
            <Text style={[
              styles.transactionAmount,
              {
                color: transaction.type === "credit"
                  ? colors.tokens.semantic.success.foreground
                  : colors.tokens.semantic.error.foreground,
              },
            ]}>
              {transaction.type === "credit" ? "+" : "-"}{formatZoneMoney(transaction.amount, transaction.currencyCode)}
            </Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaWrapper>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: Colors.light.white,
  },
  title: {
    color: Colors.light.text,
    fontSize: 20,
    fontWeight: "700",
  },
  content: {
    padding: 20,
    gap: 20,
  },
  balanceCard: {
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
  },
  eyebrow: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.8,
  },
  balanceLabel: {
    color: "#FFFFFF",
    fontSize: 15,
  },
  balance: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "700",
  },
  disclosure: {
    color: "#CBD5E1",
    fontSize: 14,
    lineHeight: 20,
  },
  creditButton: {
    marginTop: 8,
    backgroundColor: Colors.light.tokens.action.primary,
  },
  creditButtonText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  sectionTitle: {
    color: Colors.light.text,
    fontSize: 18,
    fontWeight: "700",
  },
  emptyState: {
    padding: 20,
    borderRadius: 16,
    backgroundColor: Colors.light.white,
  },
  emptyText: {
    color: "#64748B",
  },
  transaction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: Colors.light.white,
  },
  transactionIcon: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    backgroundColor: "#F1F5F9",
  },
  transactionDetails: {
    flex: 1,
  },
  transactionTitle: {
    color: Colors.light.text,
    fontSize: 16,
    fontWeight: "600",
  },
  transactionDate: {
    marginTop: 4,
    color: "#64748B",
    fontSize: 13,
  },
  transactionAmount: {
    fontSize: 15,
    fontWeight: "700",
  },
});

export default WalletScreen;
