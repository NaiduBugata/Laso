import React from "react";
import { Text, View } from "react-native";
import { ActionButton, Heading, Muted, Panel, Screen } from "../components/Ui";
import { spacing, ThemeTokens } from "../theme/tokens";
import { DriverSettings, DriverState, SimulationScenario } from "../simulation/types";
import { useLocalization } from "../localization";

const latencyOptions = [0, 220, 700];
const scenarios: SimulationScenario[] = ["normal", "no_requests", "service_error"];

export function DeveloperToolsScreen({
  state,
  theme,
  busy,
  syncQueueCount,
  onClose,
  onUpdateSettings,
  onQueueSync,
  onReview,
}: {
  state: DriverState;
  theme: ThemeTokens;
  busy: boolean;
  syncQueueCount: number;
  onClose: () => void;
  onUpdateSettings: (updates: Partial<DriverSettings>) => void;
  onQueueSync: () => void;
  onReview: (status: "approved" | "rejected") => void;
}) {
  const { t } = useLocalization();
  return (
    <Screen theme={theme} contentStyle={{ paddingTop: spacing.md, paddingBottom: spacing.xl }}>
      <Heading
        title={t("developer.title")}
        subtitle={t("developer.subtitle")}
        theme={theme}
        action={
          <ActionButton
            label={t("common.close")}
            icon="close"
            variant="outline"
            compact
            theme={theme}
            onPress={onClose}
          />
        }
      />
      <Panel theme={theme}>
        <Text style={{ color: theme.text, fontWeight: "600" }}>{t("developer.responseDelay")}</Text>
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {latencyOptions.map((latency) => (
            <View key={latency} style={{ flex: 1 }}>
              <ActionButton
                label={`${latency} ms`}
                compact
                variant={state.settings.latencyMs === latency ? "primary" : "outline"}
                theme={theme}
                onPress={() => onUpdateSettings({ latencyMs: latency })}
                loading={busy}
              />
            </View>
          ))}
        </View>
        <Text style={{ color: theme.text, fontWeight: "600" }}>{t("developer.requestScenario")}</Text>
        {scenarios.map((scenario) => (
          <ActionButton
            key={scenario}
            label={
              scenario === "normal"
                ? t("developer.normal")
                : scenario === "no_requests"
                  ? t("developer.none")
                  : t("developer.error")
            }
            compact
            variant={state.settings.scenario === scenario ? "primary" : "outline"}
            theme={theme}
            onPress={() => onUpdateSettings({ scenario })}
            loading={busy}
          />
        ))}
        <ActionButton
          label={t("developer.previewEvent")}
          icon="code-json"
          variant="outline"
          theme={theme}
          onPress={onQueueSync}
          disabled={busy || !state.currentRide}
        />
        <Muted theme={theme}>{t("developer.previewQueue", { count: syncQueueCount })}</Muted>
        {state.profile.registrationStatus === "pending" ? (
          <>
            <Text style={{ color: theme.text, fontWeight: "600" }}>{t("developer.registrationReview")}</Text>
            <ActionButton label={t("onboarding.approve")} icon="check-circle-outline" theme={theme} onPress={() => onReview("approved")} loading={busy} />
            <ActionButton label={t("onboarding.requestChanges")} icon="alert-circle-outline" variant="outline" theme={theme} onPress={() => onReview("rejected")} loading={busy} />
          </>
        ) : null}
      </Panel>
    </Screen>
  );
}
