import React, { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { ActionButton, Badge, Field, Heading, Muted, Panel, Screen } from "../components/Ui";
import { OfflineMap } from "../components/OfflineMap";
import { fontFamily, spacing, ThemeTokens } from "../theme/tokens";
import { useLocalization } from "../localization";
import {
  formatMoney,
  GeoPoint,
  LiveParcelData,
  LiveRideData,
} from "../types/driver";
import { IncomingOfferItem } from "../components/IncomingRideModal";

export function RideScreen({
  theme,
  busy,
  isOnline,
  isApproved,
  driverCoord,
  activeRide,
  activeParcel,
  pendingOffers,
  rideHistory,
  parcelHistory,
  now,
  onAcceptOffer,
  onRejectOffer,
  onMarkArrived,
  onVerifyRideOtp,
  onCompleteRide,
  onCancelRide,
  onRatePassenger,
  onSendChatMessage,
  onAdvanceParcel,
  onUploadParcelPod,
  onCancelParcel,
  onToggleOnline,
  onRefresh,
}: {
  theme: ThemeTokens;
  busy: boolean;
  isOnline: boolean;
  isApproved: boolean;
  driverCoord: GeoPoint | null;
  activeRide: LiveRideData | null;
  activeParcel: LiveParcelData | null;
  pendingOffers: IncomingOfferItem[];
  rideHistory: LiveRideData[];
  parcelHistory: LiveParcelData[];
  now: number;
  onAcceptOffer: (offer: IncomingOfferItem) => Promise<void>;
  onRejectOffer: (offer: IncomingOfferItem) => Promise<void>;
  onMarkArrived: (rideId: string) => Promise<void>;
  onVerifyRideOtp: (rideId: string, otp: string) => Promise<void>;
  onCompleteRide: (rideId: string) => Promise<void>;
  onCancelRide: (rideId: string, reasonCode?: string) => Promise<void>;
  onRatePassenger: (rideId: string, rating: number) => Promise<void>;
  onSendChatMessage: (rideId: string, body: string) => Promise<void>;
  onAdvanceParcel: (
    parcelId: string,
    payload: { status: "picked_up" | "in_transit" | "delivered" | "failed"; otp?: string; photoKeys?: string[]; reason?: string },
  ) => Promise<void>;
  onUploadParcelPod: (parcelId: string, mimeType: string, base64Data: string) => Promise<string | null>;
  onCancelParcel: (parcelId: string, reason?: string) => Promise<void>;
  onToggleOnline: (online: boolean) => Promise<void>;
  onRefresh: () => Promise<void>;
}) {
  const { t, formatDateTime } = useLocalization();
  const [rideOtp, setRideOtp] = useState("");
  const [chatText, setChatText] = useState("");
  const [pickupPin, setPickupPin] = useState("");
  const [deliveryPin, setDeliveryPin] = useState("");
  const [podKeys, setPodKeys] = useState<string[]>([]);
  const [parcelFailReason, setParcelFailReason] = useState("");
  const [uploadingPod, setUploadingPod] = useState(false);

  const handleCapturePod = async (parcelId: string, useCamera: boolean) => {
    try {
      setUploadingPod(true);
      const perm = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert("Permission Required", "Allow camera or gallery access to upload proof of delivery.");
        return;
      }
      const res = useCamera
        ? await ImagePicker.launchCameraAsync({ base64: true, quality: 0.65 })
        : await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.65 });
      if (res.canceled || !res.assets?.[0]?.base64) return;
      const asset = res.assets[0];
      const base64Data = asset.base64;
      if (!base64Data) return;
      const fileKey = await onUploadParcelPod(parcelId, asset.mimeType || "image/jpeg", base64Data);
      if (fileKey) {
        setPodKeys((prev) => Array.from(new Set([...prev, fileKey])));
      }
    } catch (e: any) {
      Alert.alert("POD Upload Failed", e?.message || "Could not upload proof of delivery.");
    } finally {
      setUploadingPod(false);
    }
  };

  return (
    <Screen theme={theme}>
      <Heading
        title="Rides & Parcels"
        subtitle="Live dispatches, active trips, and completed history"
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

      {pendingOffers.length > 0 && !activeRide && !activeParcel ? (
        <Panel theme={theme}>
          <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 16 }}>
            Incoming Dispatch Offers ({pendingOffers.length})
          </Text>
          {pendingOffers.map((offer) => {
            const secs = Math.max(0, Math.ceil((offer.expiresAt - now) / 1000));
            return (
              <View
                key={`${offer.kind}-${offer.id}`}
                style={{ borderTopWidth: 1, borderColor: theme.border, paddingTop: 10, gap: 6 }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Badge
                    label={`${offer.kind === "parcel" ? "PARCEL" : "RIDE"} · ${offer.vehicleCategory}`}
                    theme={theme}
                    tone="information"
                  />
                  <Badge label={`${secs}s left`} theme={theme} tone={secs <= 8 ? "error" : "warning"} />
                </View>
                <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 15 }}>
                  Est. Earnings: {formatMoney(offer.estimatedEarningsMajor, offer.currencyCode)} ({offer.distanceKm.toFixed(1)} km)
                </Text>
                <Muted theme={theme}>Pickup: {offer.pickupAddress}</Muted>
                <Muted theme={theme}>Dropoff: {offer.destinationAddress}</Muted>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <ActionButton label="Reject" variant="outline" compact theme={theme} onPress={() => void onRejectOffer(offer)} loading={busy} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ActionButton label="Accept" icon="check" compact theme={theme} onPress={() => void onAcceptOffer(offer)} loading={busy} />
                  </View>
                </View>
              </View>
            );
          })}
        </Panel>
      ) : null}

      {activeRide ? (
        <Panel theme={theme}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View>
              <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 18 }}>
                Ride {activeRide.publicId}
              </Text>
              <Muted theme={theme}>
                {activeRide.passengerName} · ★ {activeRide.passengerRating.toFixed(1)} · {activeRide.paymentMethod}
              </Muted>
            </View>
            <Badge label={activeRide.status} theme={theme} tone="warning" />
          </View>

          <OfflineMap
            theme={theme}
            label={`${activeRide.distanceKm.toFixed(1)} km · ${Math.max(1, Math.round(activeRide.durationMinutes))} min`}
            driverCoord={driverCoord}
            pickupCoord={activeRide.pickupCoords}
            destinationCoord={activeRide.destinationCoords}
            encodedPolyline={activeRide.encodedPolyline}
          />

          <Muted theme={theme}>Pickup: {activeRide.pickupAddress}</Muted>
          <Muted theme={theme}>Destination: {activeRide.destinationAddress}</Muted>
          <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 16 }}>
            Fare: {formatMoney(activeRide.finalFareMajor || activeRide.estimatedFareMajor, activeRide.currencyCode)}
          </Text>

          {activeRide.status === "DRIVER_ASSIGNED" ? (
            <ActionButton
              label="Mark Arrived at Pickup"
              icon="map-marker-check-outline"
              theme={theme}
              loading={busy}
              onPress={() => void onMarkArrived(activeRide.rideId)}
            />
          ) : null}

          {activeRide.status === "DRIVER_ARRIVED" ? (
            <View style={{ gap: 8 }}>
              <Field
                label="Rider 4-Digit Start PIN"
                theme={theme}
                value={rideOtp}
                onChangeText={(v) => setRideOtp(v.replace(/\D/g, "").slice(0, 4))}
                placeholder="Ask rider for 4-digit PIN"
                keyboardType="numeric"
                maxLength={4}
              />
              <ActionButton
                label="Verify PIN & Start Ride"
                icon="play-circle-outline"
                theme={theme}
                loading={busy}
                disabled={rideOtp.length !== 4}
                onPress={() => {
                  const pin = rideOtp;
                  void onVerifyRideOtp(activeRide.rideId, pin).then(() => setRideOtp(""));
                }}
              />
            </View>
          ) : null}

          {activeRide.status === "STARTED" ? (
            <ActionButton
              label="Complete Ride & Settle Fare"
              icon="flag-checkered"
              theme={theme}
              loading={busy}
              onPress={() => void onCompleteRide(activeRide.rideId)}
            />
          ) : null}

          {activeRide.status === "COMPLETED" && !activeRide.passengerRated ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 14 }}>
                Rate Passenger
              </Text>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Pressable
                    key={star}
                    onPress={() => void onRatePassenger(activeRide.rideId, star)}
                    style={{
                      padding: 10,
                      borderWidth: 1,
                      borderColor: theme.border,
                      borderRadius: 10,
                      minWidth: 48,
                      alignItems: "center",
                    }}
                  >
                    <MaterialCommunityIcons name="star" size={20} color={theme.warning} />
                    <Text style={{ color: theme.text, fontSize: 11 }}>{star}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {activeRide.status !== "COMPLETED" && activeRide.status !== "CANCELLED" ? (
            <>
              <View style={{ borderTopWidth: 1, borderColor: theme.border, paddingTop: 10, gap: 6 }}>
                <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 14 }}>
                  Rider Chat ({activeRide.messages.length})
                </Text>
                {activeRide.messages.slice(-4).map((m) => (
                  <Text
                    key={m.id}
                    style={{
                      color: m.senderType === "driver" ? theme.primary : theme.text,
                      fontFamily: fontFamily.regular,
                      fontSize: 13,
                    }}
                  >
                    {m.senderType === "driver" ? "You" : "Rider"}: {m.body}
                  </Text>
                ))}
                <Field
                  label="Message Rider"
                  theme={theme}
                  value={chatText}
                  onChangeText={setChatText}
                  placeholder="On my way to pickup"
                />
                <ActionButton
                  label="Send Message"
                  icon="send"
                  variant="outline"
                  compact
                  theme={theme}
                  disabled={!chatText.trim()}
                  onPress={() => {
                    const txt = chatText.trim();
                    if (!txt) return;
                    setChatText("");
                    void onSendChatMessage(activeRide.rideId, txt);
                  }}
                />
              </View>

              {activeRide.status !== "STARTED" ? (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <ActionButton
                      label="Rider No-Show"
                      variant="outline"
                      compact
                      theme={theme}
                      loading={busy}
                      onPress={() => void onCancelRide(activeRide.rideId, "RIDER_NO_SHOW")}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ActionButton
                      label="Cancel Ride"
                      variant="danger"
                      compact
                      theme={theme}
                      loading={busy}
                      onPress={() => void onCancelRide(activeRide.rideId, "DRIVER_CANCELLED")}
                    />
                  </View>
                </View>
              ) : null}
            </>
          ) : null}
        </Panel>
      ) : null}

      {activeParcel ? (
        <Panel theme={theme}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View>
              <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 18 }}>
                Parcel {activeParcel.publicId}
              </Text>
              <Muted theme={theme}>
                {activeParcel.parcelCount} pkg · {activeParcel.totalWeightKg} kg · {activeParcel.paymentMethod}
              </Muted>
            </View>
            <Badge label={activeParcel.status} theme={theme} tone="warning" />
          </View>

          <OfflineMap
            theme={theme}
            label={`Parcel ${activeParcel.category}`}
            driverCoord={driverCoord}
            pickupCoord={activeParcel.pickupCoords}
            destinationCoord={activeParcel.dropoffCoords}
          />

          <Muted theme={theme}>Sender ({activeParcel.senderName}): {activeParcel.pickupAddress}</Muted>
          <Muted theme={theme}>Receiver ({activeParcel.receiverName}): {activeParcel.dropoffAddress}</Muted>
          <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 16 }}>
            Delivery Fare: {formatMoney(activeParcel.fareMajor, activeParcel.currencyCode)}
          </Text>

          {activeParcel.status === "MATCHED" ? (
            <View style={{ gap: 8 }}>
              <Field
                label="4-Digit Pickup PIN"
                theme={theme}
                value={pickupPin}
                onChangeText={(v) => setPickupPin(v.replace(/\D/g, "").slice(0, 4))}
                placeholder="Ask sender for pickup PIN"
                keyboardType="numeric"
                maxLength={4}
              />
              <ActionButton
                label="Verify Pickup PIN & Collect Parcel"
                icon="package-variant-closed"
                theme={theme}
                loading={busy}
                disabled={pickupPin.length !== 4}
                onPress={() => {
                  const pin = pickupPin;
                  void onAdvanceParcel(activeParcel.id, { status: "picked_up", otp: pin }).then(() =>
                    setPickupPin(""),
                  );
                }}
              />
              <ActionButton
                label="Cancel Parcel Assignment"
                variant="danger"
                compact
                theme={theme}
                loading={busy}
                onPress={() => void onCancelParcel(activeParcel.id, "DRIVER_UNAVAILABLE")}
              />
            </View>
          ) : null}

          {activeParcel.status === "PICKED_UP" ? (
            <ActionButton
              label="Mark In Transit"
              icon="truck-fast-outline"
              theme={theme}
              loading={busy}
              onPress={() => void onAdvanceParcel(activeParcel.id, { status: "in_transit" })}
            />
          ) : null}

          {activeParcel.status === "IN_TRANSIT" ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 14 }}>
                Proof of Delivery (POD) Photo(s): {podKeys.length + activeParcel.podPhotoKeys.length} uploaded
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    label="POD Camera"
                    icon="camera-outline"
                    variant="outline"
                    compact
                    theme={theme}
                    loading={uploadingPod}
                    onPress={() => void handleCapturePod(activeParcel.id, true)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    label="POD Gallery"
                    icon="image-outline"
                    variant="outline"
                    compact
                    theme={theme}
                    loading={uploadingPod}
                    onPress={() => void handleCapturePod(activeParcel.id, false)}
                  />
                </View>
              </View>
              <Field
                label="4-Digit Delivery PIN"
                theme={theme}
                value={deliveryPin}
                onChangeText={(v) => setDeliveryPin(v.replace(/\D/g, "").slice(0, 4))}
                placeholder="Ask receiver for delivery PIN"
                keyboardType="numeric"
                maxLength={4}
              />
              <ActionButton
                label="Verify Delivery PIN & Complete"
                icon="check-decagram"
                theme={theme}
                loading={busy}
                disabled={deliveryPin.length !== 4}
                onPress={() => {
                  const pin = deliveryPin;
                  const allPhotos = Array.from(new Set([...activeParcel.podPhotoKeys, ...podKeys]));
                  void onAdvanceParcel(activeParcel.id, {
                    status: "delivered",
                    otp: pin,
                    photoKeys: allPhotos,
                  }).then(() => {
                    setDeliveryPin("");
                    setPodKeys([]);
                  });
                }}
              />
              <Field
                label="Failure Reason (if undeliverable)"
                theme={theme}
                value={parcelFailReason}
                onChangeText={setParcelFailReason}
                placeholder="Receiver unreachable"
              />
              <ActionButton
                label="Report Failed Delivery"
                variant="danger"
                compact
                theme={theme}
                loading={busy}
                disabled={!parcelFailReason.trim()}
                onPress={() =>
                  void onAdvanceParcel(activeParcel.id, {
                    status: "failed",
                    reason: parcelFailReason.trim(),
                  })
                }
              />
            </View>
          ) : null}
        </Panel>
      ) : null}

      {!activeRide && !activeParcel && pendingOffers.length === 0 ? (
        <Panel theme={theme}>
          <MaterialCommunityIcons name="car-connected" size={32} color={theme.primary} />
          <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 17 }}>
            {isOnline ? "Listening for live Ride & Parcel requests" : "You are currently offline"}
          </Text>
          <Muted theme={theme}>
            {isApproved
              ? isOnline
                ? "Real dispatch offers from nearby Riders appear here automatically via Socket.IO."
                : "Go online on the Home or Rides tab to receive nearby dispatches."
              : "Complete Admin KYC verification before going online."}
          </Muted>
          {isApproved ? (
            <ActionButton
              label={isOnline ? "Check Dispatch Queue" : "Go Online"}
              icon={isOnline ? "refresh" : "power"}
              theme={theme}
              loading={busy}
              onPress={() => (isOnline ? void onRefresh() : void onToggleOnline(true))}
            />
          ) : null}
        </Panel>
      ) : null}

      <Panel theme={theme}>
        <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 17 }}>
          {t("rides.history")} ({rideHistory.length})
        </Text>
        {rideHistory.length > 0 ? (
          rideHistory.slice(0, 15).map((ride) => (
            <View
              key={ride.rideId}
              style={{ borderTopWidth: 1, borderColor: theme.border, paddingTop: 10, gap: 4 }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ color: theme.text, fontFamily: fontFamily.bold }}>
                  {ride.passengerName} · {ride.publicId}
                </Text>
                <Badge
                  label={ride.status}
                  theme={theme}
                  tone={ride.status === "COMPLETED" ? "success" : "error"}
                />
              </View>
              <Muted theme={theme}>
                {ride.pickupAddress} → {ride.destinationAddress}
              </Muted>
              <Text style={{ color: theme.text, fontFamily: fontFamily.medium, fontSize: 13 }}>
                {formatMoney(ride.finalFareMajor || ride.estimatedFareMajor, ride.currencyCode)} ·{" "}
                {formatDateTime(ride.completedAt || ride.createdAt)}
              </Text>
            </View>
          ))
        ) : (
          <Muted theme={theme}>No rides completed yet.</Muted>
        )}
      </Panel>

      <Panel theme={theme}>
        <Text style={{ color: theme.text, fontFamily: fontFamily.bold, fontSize: 17 }}>
          Parcel Delivery History ({parcelHistory.length})
        </Text>
        {parcelHistory.length > 0 ? (
          parcelHistory.slice(0, 15).map((parcel) => (
            <View
              key={parcel.id}
              style={{ borderTopWidth: 1, borderColor: theme.border, paddingTop: 10, gap: 4 }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ color: theme.text, fontFamily: fontFamily.bold }}>
                  {parcel.publicId} ({parcel.parcelCount} pkg)
                </Text>
                <Badge
                  label={parcel.status}
                  theme={theme}
                  tone={parcel.status === "DELIVERED" ? "success" : "warning"}
                />
              </View>
              <Muted theme={theme}>
                {parcel.pickupAddress} → {parcel.dropoffAddress}
              </Muted>
              <Text style={{ color: theme.text, fontFamily: fontFamily.medium, fontSize: 13 }}>
                {formatMoney(parcel.fareMajor, parcel.currencyCode)} · {formatDateTime(parcel.createdAt)}
              </Text>
            </View>
          ))
        ) : (
          <Muted theme={theme}>No parcel deliveries completed yet.</Muted>
        )}
      </Panel>
    </Screen>
  );
}
