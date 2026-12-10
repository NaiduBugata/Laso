import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import React from 'react'
import { Ionicons } from '@expo/vector-icons'
import { useNavigation } from '@react-navigation/native';
import { useAppTheme } from '@/hooks/useAppTheme';

export default function HaderWithBack ({title=''}) {
    const { colors } = useAppTheme();
    const navigation = useNavigation<any>();

    const handleBackNavigation=()=>{
          // If no stack is available, do nothing and stay on the same page
    if (!navigation.canGoBack()) {
      return; // No navigation, stay on the same page
    }

    navigation.goBack(); // Go back to the previous screen if available
    }
  return (
    <View style={styles.header}>
    <TouchableOpacity
      onPress={handleBackNavigation}
      style={[
        styles.backButton,
        { backgroundColor: colors.tokens.background.surface, borderColor: colors.tokens.border.control },
      ]}
    >
      <Ionicons name="arrow-back" size={24} color={colors.tokens.text.primary} />
    </TouchableOpacity>
    <Text style={[styles.headerText, { color: colors.tokens.text.primary }]}>{title}</Text>
  </View>
  )
}


const styles = StyleSheet.create({
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 20,
        // marginTop:10,
        paddingHorizontal:10,
        // paddingVertical: 30,
      },
      backButton:{
borderWidth:1,
borderRadius:10,
padding:5
      },
      headerText: {
        fontSize: 18,
        fontWeight: 'semibold',
        marginLeft: 10,
      },
})