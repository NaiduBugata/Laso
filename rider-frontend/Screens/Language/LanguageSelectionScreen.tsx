import React, { useState } from "react";
import { FlatList, StyleSheet, TouchableOpacity, View } from "react-native";
import { Checkbox, Searchbar } from "react-native-paper";
import { Colors } from "@/constants/Colors";
import { SUPPORTED_LANGUAGES } from "@/locales/languages";
import { useLocalization } from '@/utilities/LocalizationContext';
import HeaderWithBack from '@/components/Header/HeaderWithBack';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { ResponsiveFontSizes, ResponsiveSpacing, normalizeWidth } from '@/utils/scalingUtils';
import SafeAreaWrapper from '@/components/SafeAreaWrapper';
import ErrorBoundary from '@/components/ErrorBoundary';
import { useAppTheme } from '@/hooks/useAppTheme';
import Button from '@/components/Button';
import { ScreenRouteNames } from '@/routes';
import { setOnboardingStep } from '@/redux/slice/onboardingSlice';
import type { RootState } from '@/redux/store';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigation, useRoute } from '@react-navigation/native';

const LanguageSelectionScreen: React.FC = () => {
  const { locale, translations, changeLanguage } = useLocalization();
  const { colors } = useAppTheme();
  const dispatch = useDispatch();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const isOnboarding = route.params?.isOnboarding === true;
  const { token, demoMode } = useSelector((state: RootState) => state.auth);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredLanguages = SUPPORTED_LANGUAGES.filter((language) =>
    `${language.englishName} ${language.nativeName} ${language.code}`
      .toLocaleLowerCase(locale)
      .includes(searchQuery.trim().toLocaleLowerCase(locale))
  );

  const handleBack = () => {
    if (!isOnboarding) {
      if (navigation.canGoBack()) navigation.goBack();
      return;
    }

    dispatch(setOnboardingStep("permissions"));
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate(ScreenRouteNames.PERMISSIONS_SCREEN);
    }
  };

  const handleContinue = () => {
    dispatch(setOnboardingStep("complete"));
    navigation.reset({
      index: 0,
      routes: [{
        name: token || demoMode
          ? ScreenRouteNames.MAIN_APP
          : ScreenRouteNames.LOGIN_REGISTER,
      }],
    });
  };

  return (
    <ErrorBoundary>
      <SafeAreaWrapper 
        scrollEnabled={false}
        contentContainerStyle={styles.contentContainer}
        backgroundColor={colors.background}
        hasListView
      >
        <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
          <HeaderWithBack
            title={translations.language}
            onBackPress={handleBack}
            style={{ backgroundColor: colors.tokens.background.surface }}
          />
          
          <Searchbar
            placeholder={translations.searchLanguage}
            onChangeText={setSearchQuery}
            value={searchQuery}
            style={[
              styles.searchBar,
              {
                backgroundColor: colors.tokens.background.surface,
                borderColor: colors.tokens.border.control,
                borderRadius: colors.tokens.radius.control,
              },
            ]}
            inputStyle={{ color: colors.tokens.text.primary }}
            iconColor={colors.tokens.text.secondary}
            allowFontScaling
          />
          
          <FlatList
            data={filteredLanguages}
            keyExtractor={(item) => item.code}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[
                  styles.languageItem,
                  {
                    backgroundColor: locale === item.code
                      ? colors.tokens.selection.background
                      : colors.tokens.background.surface,
                    borderBottomColor: colors.tokens.border.subtle,
                    borderRadius: colors.tokens.radius.card,
                  },
                ]}
                onPress={() => changeLanguage(item.code)}
                accessibilityRole="radio"
                accessibilityState={{ selected: locale === item.code }}
                accessibilityLabel={`${item.englishName}, ${item.nativeName}`}
              >
                <View style={styles.languageNames}>
                  <ThemedText style={styles.languageName} fontWeight="medium">
                    {item.nativeName}
                  </ThemedText>
                  {item.nativeName !== item.englishName ? (
                    <ThemedText style={styles.languageEnglishName}>
                      {item.englishName}
                    </ThemedText>
                  ) : null}
                </View>
                <Checkbox
                  status={locale === item.code ? 'checked' : 'unchecked'}
                  onPress={() => changeLanguage(item.code)}
                  color={colors.tokens.action.primary}
                />
              </TouchableOpacity>
            )}
            contentContainerStyle={styles.listContainer}
          />
          {isOnboarding ? (
            <Button onPress={handleContinue} style={styles.continueButton}>
              {translations.continue}
            </Button>
          ) : null}
        </ThemedView>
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
    padding: ResponsiveSpacing.large,
    backgroundColor: Colors.light.background,
  },
  searchBar: {
    marginBottom: ResponsiveSpacing.large,
    marginTop: ResponsiveSpacing.large,
    backgroundColor: Colors.light.white,
    borderRadius: normalizeWidth(8),
    borderColor: Colors.light.secondary_gray,
    borderWidth: 1,
  },
  listContainer: {
    flexGrow: 1,
  },
  continueButton: {
    marginTop: ResponsiveSpacing.small,
  },
  languageItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: ResponsiveSpacing.medium,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.gray,
    backgroundColor: Colors.light.white,
    borderRadius: normalizeWidth(8),
    marginBottom: ResponsiveSpacing.small,
  },
  languageNames: {
    flex: 1,
  },
  languageName: {
    fontSize: ResponsiveFontSizes.medium,
  },
  languageEnglishName: {
    marginTop: normalizeWidth(2),
    color: "#64748B",
    fontSize: ResponsiveFontSizes.small,
  },
});

export default LanguageSelectionScreen;
