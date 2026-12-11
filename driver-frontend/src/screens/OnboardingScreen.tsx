import React, { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { ActionButton, Badge, Field, IconButton, Muted, Panel } from "../components/Ui";
import { fontFamily, radius, spacing, ThemeTokens } from "../theme/tokens";
import { useLocalization } from "../localization";
import {
  ALL_VEHICLE_CATEGORIES,
  DriverDocumentItem,
  DriverProfileData,
  DriverVehicleItem,
  KycRequirementItem,
  KycStatus,
} from "../types/driver";

function statusTone(status: KycStatus | string): { label: string; tone: "neutral" | "success" | "warning" | "error" } {
  if (status === "approved") return { label: "Approved", tone: "success" };
  if (status === "rejected" || status === "suspended" || status === "expired") {
    return { label: status === "rejected" ? "Changes requested" : status.toUpperCase(), tone: "error" };
  }
  if (status === "pending" || status === "under_review" || status === "in_review") return { label: "Pending Admin Verification", tone: "warning" };
  return { label: "Not submitted", tone: "neutral" };
}

export function OnboardingScreen({
  theme,
  profile,
  requirements,
  documents,
  vehicles,
  loading,
  onBack,
  onSaveProfile,
  onUploadDocument,
  onRegisterVehicle,
  onActivateVehicle,
  onRefresh,
}: {
  theme: ThemeTokens;
  profile: DriverProfileData;
  requirements: KycRequirementItem[];
  documents: DriverDocumentItem[];
  vehicles: DriverVehicleItem[];
  loading: boolean;
  onBack: () => void;
  onSaveProfile: (payload: {
    fullName: string;
    city: string;
    serviceRegionSlug: string;
    email?: string;
    bankAccountLast4?: string;
  }) => Promise<void>;
  onUploadDocument: (payload: {
    docType: string;
    documentNumber: string;
    mimeType: string;
    base64Data: string;
    expiryDate?: string;
  }) => Promise<void>;
  onRegisterVehicle: (payload: {
    categorySlug: string;
    countryCode: string;
    plateNumber: string;
    makeModel: string;
    color: string;
    year?: number;
    eligibleRegionSlugs: string[];
  }) => Promise<void>;
  onActivateVehicle: (vehicleId: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}) {
  const { t } = useLocalization();
  const [fullName, setFullName] = useState(profile.fullName || "");
  const [city, setCity] = useState(profile.city || (profile.countryCode === "IN" ? "Bengaluru" : "Thimphu"));
  const [serviceRegionSlug, setServiceRegionSlug] = useState(
    profile.serviceRegionSlug || (profile.countryCode === "IN" ? "bengaluru" : "thimphu"),
  );
  const [email, setEmail] = useState(profile.email || "");
  const [bankLast4, setBankLast4] = useState(profile.bankAccountLast4 || "");

  useEffect(() => {
    setFullName(profile.fullName || "");
    setCity(profile.city || (profile.countryCode === "IN" ? "Bengaluru" : "Thimphu"));
    setServiceRegionSlug(
      profile.serviceRegionSlug || (profile.countryCode === "IN" ? "bengaluru" : "thimphu"),
    );
    setEmail(profile.email || "");
    setBankLast4(profile.bankAccountLast4 || "");
  }, [profile.fullName, profile.city, profile.serviceRegionSlug, profile.email, profile.bankAccountLast4, profile.countryCode]);

  const [categorySlug, setCategorySlug] = useState<string>(vehicles[0]?.categorySlug || "laso-mini");
  const [plateNumber, setPlateNumber] = useState("");
  const [makeModel, setMakeModel] = useState("");
  const [color, setColor] = useState("White");
  const [year, setYear] = useState("2023");

  const [docNumbers, setDocNumbers] = useState<Record<string, string>>({});
  const [docExpiries, setDocExpiries] = useState<Record<string, string>>({});
  const [uploadingDocType, setUploadingDocType] = useState<string | null>(null);

  const badge = statusTone(profile.kycStatus);
  const outstationBadge = statusTone(profile.outstationKycStatus);

  const effectiveRequirements: KycRequirementItem[] =
    requirements.length > 0
      ? requirements
      : [
          { docType: "license", label: "Driving Licence", required: true, requiresExpiry: true },
          { docType: "national_id", label: profile.countryCode === "BT" ? "Bhutan CID / National ID" : "Aadhaar / National ID", required: true },
          { docType: "driver_photo", label: "Driver Photograph", required: true },
          { docType: "vehicle_rc", label: "Vehicle Registration (RC)", required: true },
          { docType: "insurance", label: "Vehicle Insurance", required: true, requiresExpiry: true },
          { docType: "commercial_permit", label: "Commercial / Outstation Permit", required: false, requiresExpiry: true },
        ];

  const handlePickCameraOrGallery = async (docType: string, source: "camera" | "gallery") => {
    try {
      setUploadingDocType(docType);
      const perm =
        source === "camera"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert("Permission Required", `Allow ${source} access to upload KYC documents.`);
        return;
      }
      const res =
        source === "camera"
          ? await ImagePicker.launchCameraAsync({ base64: true, quality: 0.65 })
          : await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.65 });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const base64Data =
        asset.base64 ||
        (await FileSystem.readAsStringAsync(asset.uri, {
          encoding: FileSystem.EncodingType.Base64,
        }));
      if (!base64Data) return;
      const mimeType = asset.mimeType || "image/jpeg";
      const docNumber = (docNumbers[docType] || `${docType.toUpperCase().slice(0, 6)}-${Date.now().toString().slice(-6)}`).trim();
      const rawExpiry = (docExpiries[docType] ?? "2028-12-31").trim();
      const expiryDate = /^\d{4}-\d{2}-\d{2}$/.test(rawExpiry) && !Number.isNaN(Date.parse(rawExpiry)) ? rawExpiry : "2028-12-31";
      await onUploadDocument({
        docType,
        documentNumber: docNumber,
        mimeType,
        base64Data,
        expiryDate,
      });
    } catch (e: any) {
      Alert.alert("Upload Failed", e?.message || "Could not upload document.");
    } finally {
      setUploadingDocType(null);
    }
  };

  const handlePickFile = async (docType: string) => {
    try {
      setUploadingDocType(docType);
      const res = await DocumentPicker.getDocumentAsync({
        type: ["image/*", "application/pdf"],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const base64Data = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const mimeType = asset.mimeType || "application/pdf";
      const docNumber = (docNumbers[docType] || `${docType.toUpperCase().slice(0, 6)}-${Date.now().toString().slice(-6)}`).trim();
      const rawExpiry = (docExpiries[docType] ?? "2028-12-31").trim();
      const expiryDate = /^\d{4}-\d{2}-\d{2}$/.test(rawExpiry) && !Number.isNaN(Date.parse(rawExpiry)) ? rawExpiry : "2028-12-31";
      await onUploadDocument({
        docType,
        documentNumber: docNumber,
        mimeType,
        base64Data,
        expiryDate,
      });
    } catch (e: any) {
      Alert.alert("Upload Failed", e?.message || "Could not upload file.");
    } finally {
      setUploadingDocType(null);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 110 }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 4 }}>
        <IconButton icon="arrow-left" label={t("common.back")} theme={theme} onPress={onBack} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 24, lineHeight: 28 }}>
            {t("onboarding.title")}
          </Text>
          <Muted theme={theme}>{t("onboarding.subtitle")}</Muted>
        </View>
        <IconButton icon="refresh" label="Refresh" theme={theme} onPress={() => void onRefresh()} />
      </View>

      <Panel theme={theme}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 16 }}>
            Daily / Local KYC
          </Text>
          <Badge label={badge.label} theme={theme} tone={badge.tone} />
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Text style={{ color: theme.text, fontFamily: fontFamily.medium, fontSize: 14 }}>
            Outstation KYC
          </Text>
          <Badge label={outstationBadge.label} theme={theme} tone={outstationBadge.tone} />
        </View>
        {(profile.kycStatus === "pending" || profile.kycStatus === "under_review" || profile.kycStatus === "in_review") ? (
          <View style={{ padding: 10, borderRadius: radius.sm, backgroundColor: `${theme.warning}16` }}>
            <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 13 }}>
              Registration submitted
            </Text>
            <Text style={{ color: theme.muted, fontFamily: fontFamily.regular, fontSize: 12 }}>
              Your account is pending Admin verification. Status unlocks automatically when an administrator approves your documents and vehicle.
            </Text>
          </View>
        ) : null}
        {profile.kycStatus === "rejected" && profile.kycRejectionReason ? (
          <View style={{ padding: 10, borderRadius: radius.sm, backgroundColor: `${theme.error}18` }}>
            <Text style={{ color: theme.error, fontFamily: fontFamily.bold, fontSize: 13 }}>
              Rejection reason: {profile.kycRejectionReason}
            </Text>
          </View>
        ) : null}
      </Panel>

      <Panel theme={theme}>
        <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 17 }}>
          Driver & Vehicle Details
        </Text>
        <Field label="Full Name" theme={theme} value={fullName} onChangeText={setFullName} />
        <Field label={t("onboarding.city")} theme={theme} value={city} onChangeText={setCity} />
        <Field label="Service Region Slug (e.g. thimphu, paro, bengaluru)" theme={theme} value={serviceRegionSlug} onChangeText={(v) => setServiceRegionSlug(v.toLowerCase())} />
        <Field label="Email (optional)" theme={theme} value={email} onChangeText={setEmail} keyboardType="email-address" />
        <Field label="Payout Bank Account Last 4 Digits" theme={theme} value={bankLast4} onChangeText={(v) => setBankLast4(v.replace(/\D/g, "").slice(0, 4))} keyboardType="numeric" maxLength={4} />
        <ActionButton
          label="Save Driver Profile"
          icon="content-save-outline"
          theme={theme}
          loading={loading}
          onPress={() =>
            void onSaveProfile({
              fullName: fullName.trim(),
              city: city.trim(),
              serviceRegionSlug: serviceRegionSlug.trim() || "thimphu",
              email: email.trim() || undefined,
              bankAccountLast4: bankLast4.trim() || undefined,
            })
          }
        />
      </Panel>

      <Panel theme={theme}>
        <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 17 }}>
          Register Vehicle ({vehicles.length} registered)
        </Text>
        <Muted theme={theme}>Select category matching your vehicle and commercial permits.</Muted>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {ALL_VEHICLE_CATEGORIES.map((cat) => {
            const active = categorySlug === cat.slug;
            return (
              <Pressable
                key={cat.slug}
                onPress={() => setCategorySlug(cat.slug)}
                style={{
                  borderWidth: 1,
                  borderColor: active ? theme.primary : theme.border,
                  backgroundColor: active ? theme.selection.background : theme.background,
                  borderRadius: radius.sm,
                  paddingHorizontal: 10,
                  paddingVertical: 8,
                }}
              >
                <Text
                  style={{
                    color: active ? theme.selection.foreground : theme.text,
                    fontFamily: active ? fontFamily.bold : fontFamily.medium,
                    fontSize: 12,
                  }}
                >
                  {cat.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Field label="Registration / Plate Number" theme={theme} value={plateNumber} onChangeText={(v) => setPlateNumber(v.toUpperCase())} placeholder="BP-1-A1234" />
        <Field label="Manufacturer & Model" theme={theme} value={makeModel} onChangeText={setMakeModel} placeholder="Maruti Suzuki Alto" />
        <Field label="Vehicle Color" theme={theme} value={color} onChangeText={setColor} placeholder="White" />
        <Field label="Model Year" theme={theme} value={year} onChangeText={(v) => setYear(v.replace(/\D/g, "").slice(0, 4))} keyboardType="numeric" />
        <ActionButton
          label="Submit Vehicle for Approval"
          icon="car-outline"
          theme={theme}
          loading={loading}
          onPress={() => {
            if (!plateNumber.trim() || !makeModel.trim()) {
              Alert.alert("Missing Fields", "Enter vehicle plate number and make/model.");
              return;
            }
            void onRegisterVehicle({
              categorySlug,
              countryCode: profile.countryCode || "BT",
              plateNumber: plateNumber.trim(),
              makeModel: makeModel.trim(),
              color: color.trim() || "White",
              year: Number(year) || 2023,
              eligibleRegionSlugs: [serviceRegionSlug.trim() || "thimphu"],
            }).then(() => {
              setPlateNumber("");
              setMakeModel("");
            });
          }}
        />

        {vehicles.map((v) => {
          const isActive = profile.activeVehicleId === v.id || v.active;
          const vTone = v.inspectionStatus === "approved" ? "success" : v.inspectionStatus === "rejected" ? "error" : "warning";
          return (
            <View
              key={v.id}
              style={{
                borderTopWidth: 1,
                borderColor: theme.border,
                paddingTop: 10,
                gap: 6,
              }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 14 }}>
                  {v.makeModel} ({v.plateNumber})
                </Text>
                <Badge label={v.inspectionStatus} theme={theme} tone={vTone} />
              </View>
              <Muted theme={theme}>
                Category: {v.categorySlug} · Color: {v.color}
                {isActive ? " · ACTIVE VEHICLE" : ""}
              </Muted>
              {v.rejectionReason ? (
                <Text style={{ color: theme.error, fontSize: 12 }}>Rejected: {v.rejectionReason}</Text>
              ) : null}
              {v.inspectionStatus === "approved" && !isActive ? (
                <ActionButton
                  label="Set as Active Vehicle"
                  compact
                  variant="outline"
                  theme={theme}
                  onPress={() => void onActivateVehicle(v.id)}
                  loading={loading}
                />
              ) : null}
            </View>
          );
        })}
      </Panel>

      <Panel theme={theme}>
        <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 17 }}>
          Required Documents
        </Text>
        <Muted theme={theme}>
          Upload real images or PDF documents via camera, gallery, or files. Admin inspects each uploaded file before approving.
        </Muted>

        {effectiveRequirements.map((reqItem) => {
          const uploaded = documents.find((d) => d.docType === reqItem.docType);
          const dTone =
            uploaded?.status === "approved"
              ? "success"
              : uploaded?.status === "rejected"
                ? "error"
                : uploaded?.status === "pending"
                  ? "warning"
                  : "neutral";
          const isBusyHere = uploadingDocType === reqItem.docType;

          return (
            <View
              key={reqItem.docType}
              style={{
                borderTopWidth: 1,
                borderColor: theme.border,
                paddingTop: 12,
                gap: 8,
              }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 14 }}>
                    {reqItem.label} {reqItem.required ? "*" : "(Optional)"}
                  </Text>
                  {uploaded?.documentNumber ? (
                    <Muted theme={theme}>Doc #: {uploaded.documentNumber}</Muted>
                  ) : null}
                </View>
                <Badge label={uploaded?.status || "Missing"} theme={theme} tone={dTone} />
              </View>

              {uploaded?.rejectionReason ? (
                <Text style={{ color: theme.error, fontSize: 12 }}>
                  Rejection note: {uploaded.rejectionReason}
                </Text>
              ) : null}

              <Field
                label="Document Number"
                theme={theme}
                value={docNumbers[reqItem.docType] ?? uploaded?.documentNumber ?? ""}
                onChangeText={(val) => setDocNumbers((prev) => ({ ...prev, [reqItem.docType]: val }))}
                placeholder={`Enter ${reqItem.label} number`}
              />
              {reqItem.requiresExpiry ? (
                <Field
                  label="Expiry Date (YYYY-MM-DD)"
                  theme={theme}
                  value={docExpiries[reqItem.docType] ?? uploaded?.expiryDate?.slice(0, 10) ?? "2028-12-31"}
                  onChangeText={(val) => setDocExpiries((prev) => ({ ...prev, [reqItem.docType]: val }))}
                  placeholder="2028-12-31"
                />
              ) : null}

              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    label="Camera"
                    compact
                    icon="camera-outline"
                    variant="outline"
                    theme={theme}
                    loading={isBusyHere}
                    disabled={loading || isBusyHere}
                    onPress={() => void handlePickCameraOrGallery(reqItem.docType, "camera")}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    label="Gallery"
                    compact
                    icon="image-outline"
                    variant="outline"
                    theme={theme}
                    loading={isBusyHere}
                    disabled={loading || isBusyHere}
                    onPress={() => void handlePickCameraOrGallery(reqItem.docType, "gallery")}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    label="File/PDF"
                    compact
                    icon="file-upload-outline"
                    variant="outline"
                    theme={theme}
                    loading={isBusyHere}
                    disabled={loading || isBusyHere}
                    onPress={() => void handlePickFile(reqItem.docType)}
                  />
                </View>
              </View>
            </View>
          );
        })}
      </Panel>
    </ScrollView>
  );
}
