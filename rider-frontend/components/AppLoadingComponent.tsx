import { Colors } from '@/constants';
import React from 'react';
import { View, StyleSheet, Modal, ActivityIndicator } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';

/**
 * A loading component for the app
 */
function AppLoadingComponent({ visible, isSubmit }: any) {
  const { colors } = useAppTheme();
  if (isSubmit) {
    return (
      <Modal
        visible={visible}
        animationType='fade'
        transparent={true}
      >
        <View style={styles.submitContainer}>
          <ActivityIndicator animating={visible} size='large' color={Colors.light.white} />
        </View>
      </Modal>
    );
  }
  else {
    return (
      <View style={styles.defaultContainer}>
        <ActivityIndicator animating={visible} size='large' color={colors.tokens.action.primary} />
      </View>
    )
  }
}

const styles = StyleSheet.create({
  submitContainer: {
    backgroundColor: '#00000050',
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  defaultContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center'
  }
})


export default AppLoadingComponent;