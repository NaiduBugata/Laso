import { Logger } from '@/utilities/utilityFunctions';
import React, { useState, useEffect } from 'react';
import { StyleSheet, TouchableOpacity, ScrollView, TextInput, ActivityIndicator } from 'react-native';
import { useSelector } from 'react-redux';
import SafeAreaWrapper from '@/components/SafeAreaWrapper';
import { ThemedText as Text } from '@/components/ThemedText';
import { ThemedView as View } from '@/components/ThemedView';
import { StatusBar } from 'expo-status-bar';
import { Colors } from '@/constants/Colors';
import { useAppTheme } from '@/hooks/useAppTheme';
import { Ionicons } from '@expo/vector-icons';
import { NavigationProp, RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { SF, SH, SW } from '@/utilities/fontScaling';
import DropDownPicker from 'react-native-dropdown-picker';
import { SUPPORT_TICKET_USER } from '@/constants/Constatns';
import { ENDPOINTS } from '@/config/apiConfig';
import { postReq } from '@/config/apiService';
import { LASO_SIMULATION_MODE } from '@/src/services/simulation/runtime';
import { LocalSimulationService } from "@/src/services/simulation/LocalSimulationService";

// Define the route param types
type ReportIssueRouteParams = {
  rideId?: string;
  rideStatus?: string | number;
};

// Report Issue Screen Component
const ReportIssueScreen = () => {
  const { colors, mode } = useAppTheme();
  const navigation = useNavigation<NavigationProp<any>>();
  const route = useRoute<RouteProp<{ params: ReportIssueRouteParams }, 'params'>>();
  
  // Get ride info from redux
  const { activeRide } = useSelector((state: any) => state.rides);
  
  // Get ride info from params or activeRide
  const rideId = route.params?.rideId || activeRide?._id;
  const rideStatus = route.params?.rideStatus || activeRide?.status;
  // Remove debug log
  // Extract ride details from activeRide using correct structure
  const rideDetails = {
    id: rideId || 'Not available',
    source: activeRide?.source?.address || 'Not available',
    destination: activeRide?.destination?.address || 'Not available',
    status: activeRide?.headerInfo || 'Not available',
    driverName: activeRide?.driver_info?.name || 'Not available',
    vehicleNumber: activeRide?.driver_info?.vehicleDetails?.vehicleNum || 'Not available'
  };
  
  // Get last 5 characters of ride ID
  const shortRideId = rideDetails.id.length > 5 ? 
    rideDetails.id.substring(rideDetails.id.length - 5) : 
    rideDetails.id;
  
  // State for ride selection
  const [isRideSelected, setIsRideSelected] = useState(true);

  // State for dropdown
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(null);
  const [issueTypes, setIssueTypes] = useState<Array<{label: string, value: string}>>([]);
  const [submitting, setSubmitting] = useState(false);
  
  // Get support reasons from redux
  const supportReasons = useSelector((state: any) => state.supportReasons?.reasons);

  // State for message
  const [message, setMessage] = useState('');
  
  // Update dropdown options when supportReasons change
  useEffect(() => {
    if (supportReasons && supportReasons[SUPPORT_TICKET_USER]) {
      const supportTicketOptions = Object.entries(supportReasons[SUPPORT_TICKET_USER]).map(
        ([id, text]) => ({
          label: text as string,
          value: id
        })
      );
      
      setIssueTypes(supportTicketOptions);
    }
  }, [supportReasons]);
  // Handle submit
  const handleSubmit = async () => {
    // Validation
    if (!value) {
      alert('Please select an issue type');
      return;
    }

    if (!message.trim()) {
      alert('Please describe your issue');
      return;
    }
    
    try {
      setSubmitting(true);
      
      const payload = {
        ride_type: activeRide?.poolGroup === null ? 10 : 20,
        ride_id: isRideSelected ? rideId : undefined,
        support_type: value,
        message: message.trim(),
        subject: issueTypes.find((t) => t.value === value)?.label || 'Ride Support Issue',
        description: message.trim(),
      };
      const response = LASO_SIMULATION_MODE
        ? await LocalSimulationService.request("POST", "consumer/create-support-request", payload)
        : await postReq({ url: ENDPOINTS.CREATE_SUPPORT_REQUEST, data: payload });

      if (response && (response.status === true || response.id || response._id)) {
        alert(LASO_SIMULATION_MODE ? 'Your note has been saved.' : 'Support request submitted.');
        navigation.goBack();
      } else {
        const errorMessage = response?.message || 'Unable to submit support request. Please try again.';
        alert(errorMessage);
      }
    } catch (error) {
      Logger.error('Error submitting support ticket:', error);
      alert('An error occurred. Please try again later.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaWrapper
      style={{
        ...styles.container,
        backgroundColor: colors.tokens.background.canvas,
      }}
      backgroundColor={colors.tokens.background.canvas}
    >
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      
      {/* Header */}
      <View
        style={[
          styles.header,
          { borderBottomColor: colors.tokens.border.subtle },
        ]}
      >
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="arrow-back" size={24} color={colors.tokens.text.primary} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.tokens.text.primary }]}>Report Issue</Text>
        <View style={styles.placeholderButton} />
      </View>
      
      <ScrollView 
        style={styles.scrollView} 
        contentContainerStyle={styles.contentContainer}
        keyboardShouldPersistTaps="handled"
      >
        {/* Current Ride Info */}
        <View style={styles.rideInfoContainer}>
          <Text style={[styles.rideInfoTitle, { color: colors.tokens.text.primary }]}>Active Ride</Text>
          <TouchableOpacity 
            style={[
              styles.rideInfoCard,
              {
                backgroundColor: colors.tokens.background.surface,
                borderColor: colors.tokens.border.subtle,
                borderRadius: colors.tokens.radius.card,
              },
              isRideSelected && {
                backgroundColor: colors.tokens.selection.background,
                borderColor: colors.tokens.action.primary,
              },
            ]}
            onPress={() => setIsRideSelected(!isRideSelected)}
            activeOpacity={0.7}
          >
            <View style={styles.checkboxContainer}>
              <View
                style={[
                  styles.checkbox,
                  { borderColor: colors.tokens.border.control },
                  isRideSelected && {
                    backgroundColor: colors.tokens.action.primary,
                    borderColor: colors.tokens.action.primary,
                  },
                ]}
              >
                {isRideSelected && <Ionicons name="checkmark" size={14} color={colors.tokens.action.onPrimary} />}
              </View>
            </View>
            <View style={styles.rideDetailsContainer}>
              <View style={styles.rideInfoRow}>
                <Ionicons name="car" size={20} color={colors.tokens.action.primary} />
                <Text style={[styles.rideInfoText, { color: colors.tokens.text.primary }]}>Ride #...{shortRideId}</Text>
                {rideDetails.status && (
                  <View
                    style={[
                      styles.rideStatusBadge,
                      { backgroundColor: colors.tokens.semantic.information.background },
                    ]}
                  >
                  <Text
                    style={[
                      styles.rideStatusText,
                      { color: colors.tokens.semantic.information.foreground },
                    ]}
                  >
                    {rideDetails.status}
                  </Text>
                  </View>
                )}
              </View>
              
              <View style={styles.routeContainer}>
                {/* Driver & Vehicle Info */}
                <View
                  style={[
                    styles.driverInfoContainer,
                    { borderBottomColor: colors.tokens.border.subtle },
                  ]}
                >
                  <Ionicons name="person" size={14} color={colors.tokens.text.secondary} />
                  <Text style={[styles.driverInfoText, { color: colors.tokens.text.secondary }]} numberOfLines={1}>
                    {rideDetails.driverName} • {rideDetails.vehicleNumber}
                  </Text>
                </View>

                {/* Source & Destination */}
                <View style={styles.routePoint}>
                  <View
                    style={[
                      styles.routeMarker,
                      styles.sourceMarker,
                      { backgroundColor: colors.tokens.map.pickup },
                    ]}
                  />
                  <Text style={[styles.routeText, { color: colors.tokens.text.primary }]} numberOfLines={1}>{rideDetails.source}</Text>
                </View>
                <View
                  style={[
                    styles.routeDivider,
                    { backgroundColor: colors.tokens.border.subtle },
                  ]}
                />
                <View style={styles.routePoint}>
                  <View
                    style={[
                      styles.routeMarker,
                      styles.destinationMarker,
                      { backgroundColor: colors.tokens.map.destination },
                    ]}
                  />
                  <Text style={[styles.routeText, { color: colors.tokens.text.primary }]} numberOfLines={1}>{rideDetails.destination}</Text>
                </View>
              </View>
            </View>
          </TouchableOpacity>
          <Text style={[styles.rideInfoSubtitle, { color: colors.tokens.text.secondary }]}>Select the ride you want to report an issue for</Text>
        </View>
        
        {/* Issue Type Selector */}
        <View style={styles.formSection}>
          <Text style={[styles.sectionTitle, { color: colors.tokens.text.primary }]}>Select Issue Type</Text>
          <View style={styles.dropdownContainer}>
            <DropDownPicker
              open={open}
              value={value}
              items={issueTypes}
              setOpen={setOpen}
              setValue={setValue}
              setItems={setIssueTypes}
              placeholder="Select issue type"
              style={[
                styles.dropdown,
                {
                  backgroundColor: colors.tokens.background.surface,
                  borderColor: colors.tokens.border.control,
                  borderRadius: colors.tokens.radius.control,
                },
              ]}
              dropDownContainerStyle={[
                styles.dropdownList,
                {
                  backgroundColor: colors.tokens.background.surface,
                  borderColor: colors.tokens.border.control,
                  borderRadius: colors.tokens.radius.control,
                },
              ]}
              textStyle={[styles.dropdownText, { color: colors.tokens.text.primary }]}
              placeholderStyle={[styles.dropdownPlaceholder, { color: colors.tokens.text.secondary }]}
              listItemLabelStyle={[styles.dropdownText, { color: colors.tokens.text.primary }]}
              zIndex={3000}
              zIndexInverse={1000}
              searchable={issueTypes.length > 5}
              searchPlaceholder="Search issues..."
              listMode="SCROLLVIEW"
            />
          </View>
        </View>
        
        {/* Message Input */}
        <View style={styles.formSection}>
          <Text style={[styles.sectionTitle, { color: colors.tokens.text.primary }]}>Describe Your Issue</Text>
          <TextInput
            style={[
              styles.messageInput,
              {
                backgroundColor: colors.tokens.background.surface,
                borderColor: colors.tokens.border.control,
                color: colors.tokens.text.primary,
                borderRadius: colors.tokens.radius.control,
              },
            ]}
            placeholder="Please provide details about your issue"
            placeholderTextColor={colors.tokens.text.secondary}
            multiline
            numberOfLines={5}
            textAlignVertical="top"
            value={message}
            onChangeText={setMessage}
          />
        </View>
        
        {/* Submit Button */}
        <TouchableOpacity 
          style={[
            styles.submitButton,
            {
              backgroundColor: submitting
                ? colors.tokens.disabled.background
                : colors.tokens.action.primary,
              borderRadius: colors.tokens.radius.control,
            },
          ]}
          onPress={handleSubmit}
          disabled={submitting}
        >
          {submitting ? (
            <View style={styles.buttonLoader}>
              <ActivityIndicator
                size="small"
                color={colors.tokens.disabled.foreground}
              />
              <Text
                style={[
                  styles.submitButtonText,
                  {
                    color: colors.tokens.disabled.foreground,
                    marginLeft: 10,
                  },
                ]}
              >
                Submitting...
              </Text>
            </View>
          ) : (
            <Text style={[styles.submitButtonText, { color: colors.tokens.action.onPrimary }]}>Submit Report</Text>
          )}
        </TouchableOpacity>

        <Text style={[styles.noteText, { color: colors.tokens.text.secondary }]}>
          Your saved reports are listed here.
        </Text>
      </ScrollView>
    </SafeAreaWrapper>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SW(15),
    paddingVertical: SH(15),
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.liteGray,
  },
  backButton: {
    padding: SW(5),
  },
  headerTitle: {
    fontSize: SF(18),
    fontWeight: '600',
    color: Colors.light.text,
  },
  placeholderButton: {
    width: SW(34),
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    padding: SW(20),
    paddingBottom: SH(40),
  },
  rideInfoContainer: {
    marginBottom: SH(20),
  },
  rideInfoTitle: {
    fontSize: SF(16),
    fontWeight: '600',
    color: Colors.light.text,
    marginBottom: SH(10),
  },
  rideInfoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.light.white,
    borderRadius: SW(10),
    padding: SW(15),
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
    borderWidth: 1,
    borderColor: Colors.light.liteGray,
  },
  rideInfoCardSelected: {
    borderColor: Colors.light.primary,
    borderWidth: 1.5,
  },
  rideInfoSubtitle: {
    fontSize: SF(12),
    color: Colors.light.secondary_gray,
    marginTop: SH(5),
  },
  checkboxContainer: {
    marginRight: SW(10),
  },
  checkbox: {
    width: SW(20),
    height: SW(20),
    borderRadius: SW(4),
    borderWidth: 1.5,
    borderColor: Colors.light.liteGray,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxSelected: {
    backgroundColor: Colors.light.primary,
    borderColor: Colors.light.primary,
  },
  rideDetailsContainer: {
    flex: 1,
  },
  rideInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SH(8),
  },
  routeContainer: {
    marginTop: SH(5),
  },
  driverInfoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SH(8),
    paddingBottom: SH(8),
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.liteGray,
  },
  driverInfoText: {
    fontSize: SF(13),
    color: Colors.light.secondary_gray,
    marginLeft: SW(5),
    flex: 1,
  },
  routePoint: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: SH(3),
  },
  routeMarker: {
    width: SW(8),
    height: SW(8),
    borderRadius: SW(4),
    marginRight: SW(8),
  },
  sourceMarker: {
    backgroundColor: Colors.light.primary,
  },
  destinationMarker: {
    backgroundColor: Colors.light.tokens.map.destination,
  },
  routeDivider: {
    width: SW(1),
    height: SH(14),
    backgroundColor: Colors.light.liteGray,
    marginLeft: SW(4),
    marginVertical: SH(2),
  },
  routeText: {
    fontSize: SF(13),
    color: Colors.light.secondary_gray,
    flex: 1,
  },
  rideInfoText: {
    fontSize: SF(15),
    color: Colors.light.text,
    marginLeft: SW(10),
    flex: 1,
  },
  rideStatusBadge: {
    backgroundColor: Colors.light.primary,
    paddingHorizontal: SW(10),
    paddingVertical: SH(5),
    borderRadius: SW(15),
  },
  rideStatusText: {
    color: Colors.light.white,
    fontSize: SF(12),
    fontWeight: '500',
  },
  formSection: {
    marginBottom: SH(20),
  },
  sectionTitle: {
    fontSize: SF(16),
    fontWeight: '600',
    color: Colors.light.text,
    marginBottom: SH(10),
  },
  dropdownContainer: {
    marginBottom: SH(10),
    zIndex: 100,
  },
  dropdown: {
    borderColor: Colors.light.liteGray,
    borderRadius: SW(10),
    backgroundColor: Colors.light.white,
  },
  dropdownList: {
    borderColor: Colors.light.liteGray,
    backgroundColor: Colors.light.white,
    marginTop: SH(2),
  },
  dropdownText: {
    fontSize: SF(14),
    color: Colors.light.text,
  },
  dropdownPlaceholder: {
    color: Colors.light.secondary_gray,
  },
  messageInput: {
    backgroundColor: Colors.light.white,
    borderWidth: 1,
    borderColor: Colors.light.liteGray,
    borderRadius: SW(10),
    padding: SW(15),
    minHeight: SH(120),
    fontSize: SF(14),
    color: Colors.light.text,
  },
  submitButton: {
    backgroundColor: Colors.light.primary,
    borderRadius: SW(10),
    paddingVertical: SH(15),
    alignItems: 'center',
    marginTop: SH(10),
  },
  submitButtonDisabled: {
    backgroundColor: Colors.light.tokens.disabled.background,
  },
  buttonLoader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.white,
    borderWidth: 1,
    borderColor: Colors.light.liteGray,
    borderRadius: SW(10),
    padding: SW(15),
  },
  loadingText: {
    fontSize: SF(14),
    color: Colors.light.secondary_gray,
    marginLeft: SW(10),
  },
  submitButtonText: {
    color: Colors.light.white,
    fontSize: SF(16),
    fontWeight: '600',
  },
  noteText: {
    fontSize: SF(12),
    color: Colors.light.secondary_gray,
    textAlign: 'center',
    marginTop: SH(20),
  },
});

export default ReportIssueScreen;
