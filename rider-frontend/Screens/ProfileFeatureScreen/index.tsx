import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useAppTheme } from "@/hooks/useAppTheme";
import * as Contacts from "expo-contacts";
import { Ionicons } from "@expo/vector-icons";
import { useRoute } from "@react-navigation/native";
import HeaderWithBack from "@/components/Header/HeaderWithBack";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Colors } from "@/constants";
import { deleteReq, getReq, postReq } from "@/config/apiService";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import { toMajorUnits } from "@/utils/money";
import {
  LocalProfileData,
  LocalSimulationService,
} from "@/src/services/simulation/LocalSimulationService";
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth } from "@/utils/scalingUtils";
import { Logger } from "@/utilities/utilityFunctions";
import InternationalPhoneInput from "@/components/InternationalPhoneInput";
import {
  DEFAULT_COUNTRY_ISO2,
  splitPhoneNumberForInput,
  validateMobileNumber,
} from "@/src/services/phone/countryPhoneService";
import { useLocalization } from "@/utilities/LocalizationContext";

type ProfileFeature =
  | "emergency-contacts"
  | "payment-methods"
  | "claims"
  | "rewards"
  | "ride-pass"
  | "coins"
  | "my-rating";

const FEATURE_TITLES: Record<ProfileFeature, string> = {
  "emergency-contacts": "Emergency Contacts",
  "payment-methods": "Payment Methods",
  claims: "Claims",
  rewards: "My Rewards",
  "ride-pass": "Ride Pass",
  coins: "LASO Coins",
  "my-rating": "My Rating",
};

const ProfileFeatureScreen = () => {
  const { params } = useRoute<any>();
  const feature = params?.feature as ProfileFeature;
  const { colors } = useAppTheme();
  const { translations } = useLocalization();
  const [snapshot, setSnapshot] = useState(LocalSimulationService.getSnapshot());
  const [backendUser, setBackendUser] = useState<any>(null);
  const [backendRides, setBackendRides] = useState<any[]>([]);
  const [backendContacts, setBackendContacts] = useState<any[]>([]);
  const [backendTickets, setBackendTickets] = useState<any[]>([]);
  const [passPlans, setPassPlans] = useState<any[]>([]);
  const [contactName, setContactName] = useState("");
  const [contactMobile, setContactMobile] = useState("");
  const [contactCountryIso2, setContactCountryIso2] = useState(DEFAULT_COUNTRY_ISO2);
  const [claimSubject, setClaimSubject] = useState("");
  const [claimDescription, setClaimDescription] = useState("");
  const [contactCandidates, setContactCandidates] = useState<
    Array<{ id: string; name: string; mobile: string; countryIso2: string }>
  >([]);
  const [contactsDenied, setContactsDenied] = useState(false);

  const refresh = () => {
    if (LASO_SIMULATION_MODE) {
      setSnapshot(LocalSimulationService.getSnapshot());
      return;
    }
    void getReq({ url: "users/me" }).then((u) => u && setBackendUser(u)).catch(() => {});
    if (feature === "emergency-contacts") {
      void getReq({ url: "users/me/emergency-contacts" })
        .then((res) => setBackendContacts(Array.isArray(res) ? res : []))
        .catch(() => {});
    } else if (feature === "claims") {
      void getReq({ url: "support/tickets" })
        .then((res) => setBackendTickets(Array.isArray(res) ? res : []))
        .catch(() => {});
    } else if (feature === "ride-pass") {
      void getReq({ url: "ride-passes/plans" })
        .then((res) => setPassPlans(Array.isArray(res) ? res : []))
        .catch(() => {});
    } else if (feature === "my-rating" || feature === "rewards") {
      void getReq({ url: "rides" })
        .then((res) => setBackendRides(Array.isArray(res?.items) ? res.items : []))
        .catch(() => {});
    }
  };
  useEffect(refresh, [feature]);

  const completedRides = useMemo(
    () =>
      LASO_SIMULATION_MODE
        ? snapshot.rides.filter((ride) =>
            ride.status === 18
            || (ride.status === 16 && Date.now() - (ride.startedAt || ride.createdAt) >= 28000)
          )
        : backendRides.filter((r) => Number(r.statusCode ?? r.status) === 18),
    [snapshot, backendRides],
  );
  const averageRating = useMemo(() => {
    const ratings = completedRides
      .map((ride) => Number(ride.review?.rating ?? ride.rating))
      .filter((rating) => Number.isFinite(rating) && rating >= 1 && rating <= 5);
    return ratings.length
      ? (ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(1)
      : null;
  }, [completedRides]);

  const updateData = (patch: Partial<LocalProfileData>) => {
    LocalSimulationService.updateProfileData(patch);
    refresh();
  };

  const addEmergencyContact = async (
    name = contactName,
    mobile = contactMobile,
    selectedCountryIso2 = contactCountryIso2,
  ) => {
    if (!name.trim() || !mobile.trim()) {
      Alert.alert("Details needed", "Enter a contact name and mobile number.");
      return;
    }
    const phoneParts = splitPhoneNumberForInput(mobile, selectedCountryIso2);
    const phone = validateMobileNumber(phoneParts.nationalNumber, phoneParts.countryIso2);
    if (!phone.valid) {
      Alert.alert(
        translations.phoneInvalid || "Enter a valid mobile number.",
        phone.reason === "no-mobile-service"
          ? translations.noMobileService || "Mobile numbers are not supported for this territory."
          : translations.mobileNumberNotMobile || "Enter a valid mobile number.",
      );
      return;
    }
    if (!LASO_SIMULATION_MODE) {
      try {
        await postReq({
          url: "users/me/emergency-contacts",
          data: { name: name.trim(), phone: phone.e164, countryCode: phone.countryIso2 },
        });
        setContactName("");
        setContactMobile("");
        refresh();
      } catch (err: any) {
        Alert.alert("Error", err?.message || "Could not add emergency contact.");
      }
      return;
    }
    const contacts = snapshot.profileData.emergencyContacts;
    const alreadyAdded = contacts.some((contact) => {
      const savedParts = splitPhoneNumberForInput(
        contact.mobile,
        contact.countryIso2 || DEFAULT_COUNTRY_ISO2,
      );
      const savedPhone = validateMobileNumber(
        savedParts.nationalNumber,
        savedParts.countryIso2,
      );
      return savedPhone.valid && savedPhone.e164 === phone.e164;
    });
    if (alreadyAdded) {
      Alert.alert("Already added", "This number is already in your emergency contacts.");
      return;
    }
    updateData({
      emergencyContacts: [
        ...contacts,
        {
          id: `contact-${Date.now()}`,
          name: name.trim(),
          mobile: phone.e164,
          countryCode: phone.countryCode,
          countryIso2: phone.countryIso2,
        },
      ],
    });
    setContactName("");
    setContactMobile("");
  };

  const importPhoneContacts = async () => {
    try {
      const current = await Contacts.getPermissionsAsync();
      if (!current.granted && !current.canAskAgain) {
        setContactsDenied(true);
        return;
      }
      const permission = current.granted ? current : await Contacts.requestPermissionsAsync();
      if (!permission.granted) {
        setContactsDenied(true);
        return;
      }
      setContactsDenied(false);
      const result = await Contacts.getContactsAsync({
        fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers],
        sort: Contacts.SortTypes.FirstName,
        pageSize: 100,
      });
      setContactCandidates(
        result.data.flatMap((contact) => {
          const phoneNumber = contact.phoneNumbers?.[0];
          const mobile = phoneNumber?.number;
          if (!contact.name || !mobile) return [];
          const phoneCountry = phoneNumber?.countryCode;
          const fallbackCountry =
            phoneCountry && /^[A-Z]{2}$/i.test(phoneCountry)
              ? phoneCountry.toUpperCase()
              : DEFAULT_COUNTRY_ISO2;
          const parts = splitPhoneNumberForInput(mobile, fallbackCountry);
          return [
            {
              id: contact.id || `${contact.name}-${mobile}`,
              name: contact.name,
              mobile: parts.nationalNumber,
              countryIso2: parts.countryIso2,
            },
          ];
        }),
      );
    } catch (error) {
      Logger.error("Unable to read phone contacts", error);
      Alert.alert("Contacts unavailable", "Phone contacts could not be opened. You can still add a number manually.");
    }
  };

  const addClaim = async () => {
    if (!claimSubject.trim() || !claimDescription.trim()) {
      Alert.alert("Details needed", "Enter a subject and describe the issue.");
      return;
    }
    if (!LASO_SIMULATION_MODE) {
      try {
        await postReq({
          url: "support/tickets",
          data: { subject: claimSubject.trim(), description: claimDescription.trim(), category: "claim" },
        });
        setClaimSubject("");
        setClaimDescription("");
        Alert.alert("Submitted", "Your claim ticket has been submitted.");
        refresh();
      } catch (err: any) {
        Alert.alert("Failed", err?.message || "Could not submit claim.");
      }
      return;
    }
    const claim = {
      id: `claim-${Date.now()}`,
      subject: claimSubject.trim(),
      description: claimDescription.trim(),
      createdAt: Date.now(),
      status: "Received",
    };
    updateData({ claims: [claim, ...snapshot.profileData.claims] });
    setClaimSubject("");
    setClaimDescription("");
    Alert.alert("Request saved", "Your claim has been saved.");
  };

  const activatePass = async () => {
    if (!LASO_SIMULATION_MODE) {
      const plan = passPlans[0];
      if (!plan?.id) {
        Alert.alert("Unavailable", "No active Ride Pass plans are configured.");
        return;
      }
      try {
        await postReq({ url: "ride-passes/subscribe", data: { planId: plan.id, paymentMethod: "wallet" } });
        Alert.alert("Ride Pass Activated", `${plan.name} activated using your wallet.`);
        refresh();
      } catch (err: any) {
        Alert.alert("Unable to activate", err?.message || "Wallet balance may be insufficient.");
      }
      return;
    }
    const now = Date.now();
    const start = Math.max(now, snapshot.profileData.ridePassExpiresAt || now);
    updateData({ ridePassExpiresAt: start + 7 * 24 * 60 * 60 * 1000 });
  };

  const convertCoins = () => {
    if (!LASO_SIMULATION_MODE) {
      Alert.alert("Rewards", "LaSO coins and reward points are credited automatically after completed trips.");
      return;
    }
    if (snapshot.profileData.rewardPoints < 100) {
      Alert.alert("More points needed", "Earn 100 reward points before converting them to a LASO Coin.");
      return;
    }
    updateData({
      rewardPoints: snapshot.profileData.rewardPoints - 100,
      coins: snapshot.profileData.coins + 1,
    });
  };

  const rateRide = async (rideId: string, rating: number) => {
    try {
      if (LASO_SIMULATION_MODE) {
        LocalSimulationService.saveRideReview(rideId, rating);
      } else {
        await postReq({ url: "consumer/review-ride", data: { rideId, rating } });
      }
      refresh();
    } catch (error) {
      Alert.alert("Rating not saved", error instanceof Error ? error.message : "Please try again.");
    }
  };

  if (!FEATURE_TITLES[feature]) {
    return (
      <SafeAreaWrapper backgroundColor={colors.background}>
        <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
          <HeaderWithBack title="Profile" />
          <ThemedText style={styles.description}>This profile option is unavailable.</ThemedText>
        </ThemedView>
      </SafeAreaWrapper>
    );
  }

  const selectedPayment = (id: string) => {
    const methods = snapshot.profileData.paymentMethods.map((method) => ({
      ...method,
      selected: method.id === id,
    }));
    updateData({ paymentMethods: methods });
  };

  const renderEmergencyContacts = () => (
    <>
      <ThemedText style={styles.description}>
        Choose people you trust. LASO does not call or message them automatically.
      </ThemedText>
      <TouchableOpacity style={[styles.secondaryButton, { borderColor: colors.primary }]} onPress={importPhoneContacts}>
        <Ionicons name="people-outline" size={20} color={colors.primary} />
        <ThemedText style={[styles.secondaryButtonText, { color: colors.primary }]}>Choose from contacts</ThemedText>
      </TouchableOpacity>
      {contactsDenied && (
        <TouchableOpacity onPress={() => Linking.openSettings()}>
          <ThemedText style={[styles.inlineLink, { color: colors.primary }]}>Allow contact access in Settings</ThemedText>
        </TouchableOpacity>
      )}
      {contactCandidates.length > 0 && (
        <View style={styles.contactPicker}>
          <ThemedText style={styles.sectionTitle}>Select a contact</ThemedText>
          {contactCandidates.slice(0, 20).map((contact) => (
            <TouchableOpacity
              key={contact.id}
              style={[styles.contactCandidate, { borderBottomColor: colors.border }]}
              onPress={() => {
                addEmergencyContact(contact.name, contact.mobile, contact.countryIso2);
                setContactCandidates([]);
              }}
            >
              <ThemedText style={styles.rowTitle}>{contact.name}</ThemedText>
              <ThemedText style={styles.secondaryText}>{contact.mobile}</ThemedText>
            </TouchableOpacity>
          ))}
        </View>
      )}
      <ThemedText style={styles.sectionTitle}>Add a number manually</ThemedText>
      <TextInput
        value={contactName}
        onChangeText={setContactName}
        placeholder="Contact name"
        placeholderTextColor={colors.secondary_gray}
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surfaceSecondary }]}
      />
      <InternationalPhoneInput
        value={contactMobile}
        onChangeText={setContactMobile}
        countryIso2={contactCountryIso2}
        onCountryChange={setContactCountryIso2}
        placeholder={translations.mobileNumber || "Mobile number"}
      />
      <PrimaryButton label="Add Contact" onPress={() => addEmergencyContact()} colors={colors} />
      {(LASO_SIMULATION_MODE
        ? snapshot.profileData.emergencyContacts
        : backendContacts.map((c) => ({ id: String(c.id || c._id), name: c.name, mobile: c.phoneE164 || c.mobile }))
      ).map((contact) => (
        <View key={contact.id} style={[styles.dataRow, { borderColor: colors.border }]}>
          <View style={styles.rowText}>
            <ThemedText style={styles.rowTitle}>{contact.name}</ThemedText>
            <ThemedText style={styles.secondaryText}>{contact.mobile}</ThemedText>
          </View>
          <TouchableOpacity
            accessibilityLabel={`Remove ${contact.name}`}
            onPress={() => {
              if (LASO_SIMULATION_MODE) {
                updateData({
                  emergencyContacts: snapshot.profileData.emergencyContacts.filter((item) => item.id !== contact.id),
                });
                return;
              }
              void deleteReq({ url: `users/me/emergency-contacts/${contact.id}` })
                .then(() => refresh())
                .catch(() => {});
            }}
          >
            <Ionicons name="trash-outline" size={20} color={colors.error} />
          </TouchableOpacity>
        </View>
      ))}
    </>
  );

  const renderPaymentMethods = () => {
    const walletBal = LASO_SIMULATION_MODE
      ? snapshot.walletBalance
      : toMajorUnits(Number(backendUser?.wallet?.availableBalanceMinor || 0), backendUser?.wallet?.currencyCode || "BTN");
    const walletCur = LASO_SIMULATION_MODE ? "Nu." : backendUser?.wallet?.currencyCode === "INR" ? "₹" : "Nu.";
    const methods = [
      { id: "cash", label: "Cash", type: "cash" },
      { id: "wallet", label: `LASO Wallet · ${walletCur} ${walletBal.toFixed(2)}`, type: "wallet" },
    ];
    return (
      <>
        <ThemedText style={styles.description}>Choose a preferred payment method for your rides.</ThemedText>
        {methods.map((method) => {
          const selected = snapshot.profileData.paymentMethods.some((item) => item.id === method.id && item.selected);
          return (
            <TouchableOpacity
              key={method.id}
              style={[styles.dataRow, { borderColor: colors.border }]}
              onPress={() => selectedPayment(method.id)}
            >
              <ThemedText style={styles.rowTitle}>{method.label}</ThemedText>
              <Ionicons
                name={selected ? "radio-button-on" : "radio-button-off"}
                size={22}
                color={selected ? colors.primary : colors.secondary_gray}
              />
            </TouchableOpacity>
          );
        })}
      </>
    );
  };

  const renderClaims = () => (
    <>
      <ThemedText style={styles.description}>
        Add details about the issue you want to report.
      </ThemedText>
      <TextInput
        value={claimSubject}
        onChangeText={setClaimSubject}
        placeholder="Subject"
        placeholderTextColor={colors.secondary_gray}
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surfaceSecondary }]}
      />
      <TextInput
        value={claimDescription}
        onChangeText={setClaimDescription}
        placeholder="Describe the issue"
        placeholderTextColor={colors.secondary_gray}
        multiline
        style={[styles.input, styles.multiline, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surfaceSecondary }]}
      />
      <PrimaryButton label="Save Claim" onPress={addClaim} colors={colors} />
      {(LASO_SIMULATION_MODE
        ? snapshot.profileData.claims
        : backendTickets.map((t) => ({ id: String(t.id || t._id), subject: t.subject, description: t.description, status: t.status }))
      ).map((claim) => (
        <View key={claim.id} style={[styles.contentCard, { borderColor: colors.border }]}>
          <ThemedText style={styles.rowTitle}>{claim.subject}</ThemedText>
          <ThemedText style={styles.secondaryText}>{claim.description}</ThemedText>
          <ThemedText style={[styles.statusText, { color: colors.primary }]}>{claim.status}</ThemedText>
        </View>
      ))}
    </>
  );

  const renderRewards = () => {
    const deliveredCount = snapshot.parcels.filter((parcel) => parcel.status === "delivered").length;
    const ridePoints = completedRides.length * 10;
    const points = LASO_SIMULATION_MODE
      ? snapshot.profileData.rewardPoints + ridePoints + deliveredCount * 15
      : Number(backendUser?.rewardPoints ?? 0);
    return (
      <>
        <View style={[styles.statCard, { borderColor: colors.border, backgroundColor: colors.surfaceSecondary }]}>
          <ThemedText style={styles.statValue}>{points}</ThemedText>
          <ThemedText style={styles.secondaryText}>Reward points</ThemedText>
        </View>
        <ThemedText style={styles.description}>
          Earn points from completed rides and deliveries.
        </ThemedText>
      </>
    );
  };

  const renderRidePass = () => {
    const active = LASO_SIMULATION_MODE
      ? Boolean(snapshot.profileData.ridePassExpiresAt && snapshot.profileData.ridePassExpiresAt > Date.now())
      : Boolean(backendUser?.ridePass?.expiresAt && new Date(backendUser.ridePass.expiresAt).getTime() > Date.now());
    const expDate = LASO_SIMULATION_MODE
      ? snapshot.profileData.ridePassExpiresAt
      : backendUser?.ridePass?.expiresAt;
    return (
      <>
        <View style={[styles.contentCard, { borderColor: colors.border }]}>
          <ThemedText style={styles.rowTitle}>{active ? "Pass active" : "No active pass"}</ThemedText>
          {active && expDate && (
            <ThemedText style={styles.secondaryText}>
              Expires {new Date(expDate).toLocaleDateString()}
            </ThemedText>
          )}
        </View>
        <PrimaryButton label={active ? "Extend Pass" : "Activate Ride Pass"} onPress={activatePass} colors={colors} />
      </>
    );
  };

  const renderCoins = () => (
    <>
      <View style={[styles.statCard, { borderColor: colors.border, backgroundColor: colors.surfaceSecondary }]}>
        <ThemedText style={styles.statValue}>{LASO_SIMULATION_MODE ? snapshot.profileData.coins : Number(backendUser?.coins ?? 0)}</ThemedText>
        <ThemedText style={styles.secondaryText}>LASO Coins</ThemedText>
      </View>
      <ThemedText style={styles.description}>Convert every 100 reward points into one LASO Coin.</ThemedText>
      <PrimaryButton label="Convert 100 Points" onPress={convertCoins} colors={colors} />
    </>
  );

  const renderRating = () => (
    <>
      <View style={[styles.statCard, { borderColor: colors.border, backgroundColor: colors.surfaceSecondary }]}>
        <ThemedText style={styles.statValue}>{averageRating || "—"}</ThemedText>
        <ThemedText style={styles.secondaryText}>
          {completedRides.length} completed {completedRides.length === 1 ? "ride" : "rides"}
        </ThemedText>
      </View>
      {completedRides.map((ride) => {
        const rid = String(ride._id || ride.id);
        return (
        <View key={rid} style={[styles.dataRow, { borderColor: colors.border }]}>
          <View style={styles.rowText}>
            <ThemedText style={styles.rowTitle}>Ride {rid.slice(-6)}</ThemedText>
            <ThemedText style={styles.secondaryText}>
              {ride.review?.rating ? `Your rating: ${ride.review.rating}/5` : "Add a rating"}
            </ThemedText>
          </View>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((rating) => (
              <TouchableOpacity
                key={rating}
                accessibilityLabel={`Rate ride ${rating} stars`}
                onPress={() => rateRide(rid, rating)}
              >
                <Ionicons
                  name={Number(ride.review?.rating) >= rating ? "star" : "star-outline"}
                  size={20}
                  color="#E5A900"
                />
              </TouchableOpacity>
            ))}
          </View>
        </View>
        );
      })}
    </>
  );

  const renderFeature = () => {
    switch (feature) {
      case "emergency-contacts": return renderEmergencyContacts();
      case "payment-methods": return renderPaymentMethods();
      case "claims": return renderClaims();
      case "rewards": return renderRewards();
      case "ride-pass": return renderRidePass();
      case "coins": return renderCoins();
      case "my-rating": return renderRating();
    }
  };

  return (
    <SafeAreaWrapper backgroundColor={colors.background}>
      <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
        <HeaderWithBack title={FEATURE_TITLES[feature]} />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {renderFeature()}
        </ScrollView>
      </ThemedView>
    </SafeAreaWrapper>
  );
};

const PrimaryButton = ({
  label,
  onPress,
  colors,
}: {
  label: string;
  onPress: () => void;
  colors: typeof Colors.light | typeof Colors.dark;
}) => (
  <TouchableOpacity
    onPress={onPress}
    style={[styles.primaryButton, { backgroundColor: colors.primary }]}
  >
    <ThemedText style={styles.primaryButtonText}>{label}</ThemedText>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: ResponsiveSpacing.large },
  content: { paddingBottom: ResponsiveSpacing.large },
  description: {
    fontSize: ResponsiveFontSizes.small,
    lineHeight: 21,
    marginBottom: ResponsiveSpacing.medium,
  },
  sectionTitle: {
    fontSize: ResponsiveFontSizes.medium,
    fontWeight: "600",
    marginTop: ResponsiveSpacing.medium,
    marginBottom: ResponsiveSpacing.small,
  },
  input: {
    borderWidth: 1,
    borderRadius: normalizeWidth(10),
    minHeight: normalizeWidth(48),
    paddingHorizontal: ResponsiveSpacing.medium,
    marginBottom: ResponsiveSpacing.small,
    fontSize: ResponsiveFontSizes.medium,
  },
  multiline: { minHeight: normalizeWidth(112), textAlignVertical: "top", paddingTop: ResponsiveSpacing.medium },
  primaryButton: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: normalizeWidth(10),
    minHeight: normalizeWidth(50),
    marginVertical: ResponsiveSpacing.small,
  },
  primaryButtonText: { color: "#FFFFFF", fontSize: ResponsiveFontSizes.medium, fontWeight: "600" },
  secondaryButton: {
    minHeight: normalizeWidth(48),
    borderWidth: 1,
    borderRadius: normalizeWidth(10),
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    marginBottom: ResponsiveSpacing.small,
  },
  secondaryButtonText: { fontSize: ResponsiveFontSizes.medium, fontWeight: "600" },
  inlineLink: { fontSize: ResponsiveFontSizes.small, marginBottom: ResponsiveSpacing.small },
  dataRow: {
    minHeight: normalizeWidth(66),
    borderWidth: 1,
    borderRadius: normalizeWidth(10),
    paddingHorizontal: ResponsiveSpacing.medium,
    marginBottom: ResponsiveSpacing.small,
    flexDirection: "row",
    alignItems: "center",
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: ResponsiveFontSizes.medium, fontWeight: "600" },
  secondaryText: { fontSize: ResponsiveFontSizes.small, marginTop: 4 },
  statusText: { fontSize: ResponsiveFontSizes.small, marginTop: ResponsiveSpacing.small },
  contentCard: { borderWidth: 1, borderRadius: normalizeWidth(10), padding: ResponsiveSpacing.medium, marginBottom: ResponsiveSpacing.small },
  contactPicker: { marginBottom: ResponsiveSpacing.small },
  contactCandidate: { paddingVertical: ResponsiveSpacing.small, borderBottomWidth: StyleSheet.hairlineWidth },
  statCard: {
    borderWidth: 1,
    borderRadius: normalizeWidth(14),
    padding: ResponsiveSpacing.large,
    alignItems: "center",
    marginBottom: ResponsiveSpacing.medium,
  },
  statValue: { color: Colors.light.primary, fontSize: 36, fontWeight: "700" },
  stars: { flexDirection: "row", gap: 1 },
});

export default ProfileFeatureScreen;
