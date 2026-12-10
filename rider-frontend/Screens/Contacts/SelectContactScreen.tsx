import React, { useState } from 'react';
import { 
  View, 
  Text, 
  FlatList, 
  TouchableOpacity, 
  StyleSheet, 
  Image, 
  TextInput 
} from 'react-native';
import { useSelector } from 'react-redux';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Alert } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import HeaderWithBack from '@/components/Header/HeaderWithBack';
import { Colors } from '@/constants';
import { SF, SH, SW } from '@/utilities/fontScaling';
import { useLocalization } from "@/utilities/LocalizationContext";
import SafeAreaWrapper from "@/components/SafeAreaWrapper";
import ErrorBoundary from '@/components/ErrorBoundary';
import { useAppTheme } from '@/hooks/useAppTheme';
import { postReq } from '@/config/apiService';
import { LASO_SIMULATION_MODE } from '@/src/services/simulation/runtime';

const SelectContactScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { contacts, loading, error, permissionMessage } = useSelector((state: any) => state.contacts);
  const { colors } = useAppTheme();
  const [searchText, setSearchText] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const { translations } = useLocalization();

  const handleSelectContact = async (item: any) => {
    const phone = item.phoneNumbers?.[0]?.number?.trim();
    if (!phone) {
      Alert.alert("Contact incomplete", "This contact has no mobile number.");
      return;
    }

    if (route.params?.onSelectContact) {
      route.params.onSelectContact({ name: item.name, phone });
      navigation.goBack();
      return;
    }

    if (!LASO_SIMULATION_MODE && route.params?.mode !== "ride_recipient") {
      try {
        setSavingId(String(item.id || phone));
        await postReq({
          url: "users/me/emergency-contacts",
          data: { name: item.name || "Contact", phone },
        });
        Alert.alert("Saved", `${item.name || phone} added to emergency contacts.`);
      } catch (err: any) {
        Alert.alert("Error", err?.message || "Unable to save contact.");
        return;
      } finally {
        setSavingId(null);
      }
    }

    navigation.goBack();
  };

  const filteredContacts = contacts.filter((contact: any) => {
    const nameMatch = contact.name
      .toLowerCase()
      .includes(searchText.toLowerCase());
    const numberMatch = contact.phoneNumbers?.[0]?.number
      .toLowerCase()
      .includes(searchText.toLowerCase());
    return nameMatch || numberMatch;
  });

  const renderContact = ({ item }: any) => (
    <TouchableOpacity
      style={[
        styles.contactItem,
        { backgroundColor: colors.tokens.background.surface },
      ]}
      disabled={savingId !== null}
      onPress={() => void handleSelectContact(item)}
    >
      {item.image ? (
        <Image source={{ uri: item.image.uri }} style={styles.contactImage} />
      ) : (
        <View style={[
          styles.iconContainer,
          { backgroundColor: colors.tokens.background.subtle },
        ]}>
          <MaterialIcons
            name="account-circle"
            size={50}
            color={colors.tokens.text.secondary}
          />
        </View>
      )}
      <View style={styles.contactInfo}>
        <Text style={[styles.contactName, { color: colors.tokens.text.primary }]}>{item.name}</Text>
        <Text style={[styles.contactPhone, { color: colors.tokens.text.secondary }]}>
          {item.phoneNumbers?.[0]?.number}
        </Text>
      </View>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <View style={[
        styles.centered,
        { backgroundColor: colors.tokens.background.canvas },
      ]}>
        <Text style={{ color: colors.tokens.text.primary }}>
          {translations.loadingContacts || "Loading contacts..."}
        </Text>
      </View>
    );
  }

  return (
    <ErrorBoundary>
      <SafeAreaWrapper 
        scrollEnabled={false}
        contentContainerStyle={styles.contentContainer}
        backgroundColor={colors.tokens.background.canvas}
        hasListView
      >
        <View style={[
          styles.container,
          { backgroundColor: colors.tokens.background.canvas },
        ]}>
          <View style={[
            styles.header,
            { backgroundColor: colors.tokens.background.canvas },
          ]}>
            <HeaderWithBack title={translations.chooseRider || "Choose a rider"} />
          </View>
          <View style={[
            styles.searchContainer,
            {
              backgroundColor: colors.tokens.background.subtle,
              borderColor: colors.tokens.border.control,
              borderRadius: colors.tokens.radius.control,
            },
          ]}>
            <TextInput
              style={[styles.searchInput, { color: colors.tokens.text.primary }]}
              placeholder={translations.searchByNameOrNumber || "Search by name or number"}
              placeholderTextColor={colors.tokens.text.secondary}
              value={searchText}
              onChangeText={setSearchText}
            />
            {searchText.length > 0 && (
              <TouchableOpacity
                style={styles.clearButton}
                onPress={() => setSearchText('')}
              >
                <MaterialIcons
                  name="clear"
                  size={20}
                  color={colors.tokens.text.secondary}
                />
              </TouchableOpacity>
            )}
          </View>
          {permissionMessage && (
            <Text
              style={[
                styles.permissionMessage,
                { color: colors.tokens.semantic.warning.foreground },
              ]}
            >
              {permissionMessage}
            </Text>
          )}
          <FlatList
            data={filteredContacts}
            renderItem={renderContact}
            keyExtractor={(item) => item.id}
            ItemSeparatorComponent={() => (
              <View
                style={[
                  styles.separator,
                  { backgroundColor: colors.tokens.border.subtle },
                ]}
              />
            )}
          />
        </View>
      </SafeAreaWrapper>
    </ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  contentContainer: {
    flexGrow: 1,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
    marginHorizontal: SW(15),
  },
  header: {
    backgroundColor: Colors.light.background,
    paddingTop: SH(10),
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderColor: Colors.light.liteGray,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: SW(10),
    backgroundColor: Colors.light.surfaceSecondary,
    height: SH(40),
    marginVertical: SH(10),
  },
  searchInput: {
    flex: 1,
    fontSize: SF(14),
  },
  clearButton: {
    marginLeft: 10,
    padding: 5,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  contactItem: {
    flexDirection: 'row',
    padding: 15,
    alignItems: 'center',
  },
  contactImage: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 15,
  },
  iconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: Colors.light.surfaceSecondary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  contactInfo: {
    flex: 1,
  },
  contactName: {
    fontSize: SF(16),
    fontWeight: '500',
    color: Colors.light.text,
  },
  contactPhone: {
    fontSize: SF(14),
    color: Colors.light.text,
    marginTop: 4,
  },
  separator: {
    height: 1,
    backgroundColor: Colors.light.gray,
  },
  permissionMessage: {
    fontSize: SF(14),
    color: Colors.light.text,
    textAlign: 'center',
    marginVertical: SH(10),
  },
});

export default SelectContactScreen;
