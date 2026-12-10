import React from "react";
import { resetAuthState } from "@/redux/slice/authSlice";
import { useToast } from "@/utilities";
import { SF, SH, SW } from "@/utilities/fontScaling";
import {
  DrawerContentScrollView,
  DrawerItemList,
} from "@react-navigation/drawer";
import { Image, StyleSheet, Text, View } from "react-native";
import { useDispatch, useSelector } from "react-redux";
import Button from "./Button";
import { IMAGES } from "@/assets/images";
import { postReq } from "@/config/apiService";
import { tokenVaultStorage } from "@/config/storage/tokenVault";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";
import { LocalSimulationService } from "@/src/services/simulation/LocalSimulationService";
import { SocketIntegration } from "@/src/services/socket/SocketIntegration";
import { useAppTheme } from "@/hooks/useAppTheme";
import DeviceInfo from "react-native-device-info";

function CustomDrawerContent(props) {
  const { colors } = useAppTheme();
  const dispatch = useDispatch();
  const { showToast } = useToast();
  const { userData } = useSelector((state: any) => state?.auth);

  const handleLogout = async () => {
    if (!LASO_SIMULATION_MODE) {
      await postReq({ url: "auth/logout", data: {} }).catch(() => {});
      tokenVaultStorage.clearTokens();
      await SocketIntegration.getInstance().disconnect().catch(() => {});
    } else {
      LocalSimulationService.clearDemoProfile();
    }
    dispatch(resetAuthState());
    showToast("success", "Logout Successful");
  };
    // Screen
  return (
    <View style={[styles.container, { backgroundColor: colors.tokens.background.surface }]}>
      <DrawerContentScrollView {...props}>
        <View style={styles.userInfoContainer}>
          <Image
            source={IMAGES.APP_ICON}
            style={styles.userImage}
          />
          <Text style={[styles.userName, { color: colors.tokens.text.primary }]}>{userData?.name}</Text>
        </View>
        <DrawerItemList {...props} />
      </DrawerContentScrollView>
      <Text style={[styles.text, { color: colors.tokens.text.secondary }]}>
        LASO · v{DeviceInfo.getVersion()}
      </Text>
      <Button
        mode="contained"
        style={[styles.logoutButton, { backgroundColor: colors.tokens.action.primary }]}
        onPress={handleLogout}
        textStyle={[styles.logoutText, { color: colors.tokens.action.onPrimary }]}
      >
        Logout
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: SW(20),
    paddingTop: SH(50),
    gap: SW(30),
  },
  userInfoContainer: {
    gap: SW(20),
    marginBottom: SW(20),
  },
  userImage: {
    width: SW(100),
    height: SH(100),
    borderRadius: 50,
  },
  userName: {
    fontWeight: "700",
    fontSize: SF(20),
  },
  settingsContainer: {
    gap: SW(20),
  },
  settingsText: {
    fontWeight: "500",
    fontSize: SF(16),
  },
  logoutButton: {
    borderRadius: 5,
    paddingVertical: SW(10),
  },
  logoutText: {
    fontSize: SF(14),
    fontWeight: "bold",
  },
  text: {
    textAlign: "center",
  },
});

export default CustomDrawerContent;
