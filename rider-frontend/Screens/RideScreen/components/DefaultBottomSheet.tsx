import { IMAGES } from "@/assets/images";
import { getVehicleCategoryAsset } from "@/assets/vehicleCategoryAssets";
import { useAppTheme } from "@/hooks/useAppTheme";
import { SF, SH, SW } from "@/utilities/fontScaling";
import {
  BottomSheetFlatList,
  BottomSheetScrollView,
} from "@gorhom/bottom-sheet";
import { Image } from "expo-image";
import React from "react";
import {
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const { width } = Dimensions.get("window");
const itemWidth = width / 4; // Display 4 items at once

interface RideTypes {
  id: string;
  name: string;
  image: string;
}

interface RideTypeItemProps {
  item: RideTypes;
  isSelected: boolean;
  onSelect: (item: RideTypes) => void;
}

const RideTypeItem = React.memo<RideTypeItemProps>(
  ({ item, isSelected, onSelect }) => {
    const { colors } = useAppTheme();

    return (
      <TouchableOpacity
        style={[
          styles.itemContainer,
          {
            backgroundColor: colors.tokens.background.surface,
            borderColor: colors.tokens.border.subtle,
            borderRadius: colors.tokens.radius.control,
          },
          isSelected && {
            backgroundColor: colors.tokens.action.primary,
            borderColor: colors.tokens.action.primary,
          },
        ]}
        onPress={() => onSelect(item)}
      >
        <Image source={getVehicleCategoryAsset(item?.id, item?.name)} style={styles.icon} contentFit="contain" />
        <Text
          style={[
            styles.itemText,
            {
              color: isSelected
                ? colors.tokens.action.onPrimary
                : colors.tokens.text.primary,
            },
          ]}
        >
          {item.name}
        </Text>
      </TouchableOpacity>
    );
  }
);

interface DefaultBottomSheetProps {
  rideTypes: RideTypes[];
  selectedRide: RideTypes;
  hasUserSelection: boolean;
  handleSelect: (item: RideTypes) => void;
  renderContent: () => React.ReactNode;
  isLoading: boolean;
  cabTypes: any[];
  selectedCabType: any;
  translations: any;
}

export const paymentMethods = [{ id: 3, name: "Cash", icon: IMAGES.CASH }];

const DefaultBottomSheet: React.FC<DefaultBottomSheetProps> = ({
  rideTypes,
  selectedRide,
  hasUserSelection,
  handleSelect,
  renderContent,
  isLoading,
  cabTypes,
  selectedCabType,
  translations,
}) => {
  const { colors } = useAppTheme();

  return (
    <>
      <View
        style={[
          styles.bottomSheetContent,
          { backgroundColor: colors.tokens.background.surface },
        ]}
      >
        {isLoading ? (
          <View
            style={[
              styles.loadingContainer,
              {
                backgroundColor: colors.tokens.background.surface,
                borderColor: colors.tokens.border.subtle,
                borderRadius: colors.tokens.radius.card,
              },
            ]}
          >
            <Text style={{ color: colors.tokens.text.primary }}>
              Loading ride options...
            </Text>
          </View>
        ) : (
          <>
            <View style={{ width: "100%", height: SW(140) }}>
              <Text style={[styles.greetings, { color: colors.tokens.text.primary }]}>
                {translations?.chooseARide}
              </Text>
              <BottomSheetFlatList
                data={rideTypes}
                renderItem={({ item }) => (
                  <RideTypeItem
                    item={item}
                    isSelected={
                      hasUserSelection
                        ? selectedRide.id === item.id
                        : selectedRide.id === item.id
                    }
                    onSelect={handleSelect}
                  />
                )}
                keyExtractor={(item: RideTypes) => item.id}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.listContainer}
                initialNumToRender={4}
                maxToRenderPerBatch={4}
              />
            </View>
            <BottomSheetScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}
            >
              {renderContent()}
            </BottomSheetScrollView>
          </>
        )}
      </View>
    </>
  );
};

const styles = StyleSheet.create({
  bottomSheetContent: {
    paddingHorizontal: SW(20),
    flex: 1,
    paddingBottom: 150, // Add bottom padding to create space for the payment container
  },
  scrollContent: {
    paddingBottom: 70, // Add bottom padding for scrollable content
  },
  greetings: {
    textAlign: "center",
    fontSize: SF(14),
    marginBottom: SW(10),
    fontWeight: "700",
  },
  listContainer: {
    paddingHorizontal: 10,
    paddingBottom: 20,
  },
  itemContainer: {
    width: itemWidth,
    height: SH(90),
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    marginHorizontal: 5,
    borderRadius: 10,
    padding: 10,
  },
  icon: {
    width: SW(50),
    height: SH(50),
    marginBottom: 8,
  },
  itemText: {
    fontSize: SF(12),
    fontWeight: "500",
    textAlign: "center",
  },
  loadingContainer: {
    padding: 20,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 150,
    borderWidth: 1,
  },
});

export default DefaultBottomSheet;
