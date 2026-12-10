import React from 'react';
import { Modal, View, Text, StyleSheet, Image } from 'react-native';
import { IMAGES } from '@/assets/images';
import { Colors } from '@/constants/Colors';
import { useAppTheme } from '@/hooks/useAppTheme';

interface ServiceUnavailableModalProps {
  visible: boolean;
  message?: string;
}

const ServiceUnavailableModal: React.FC<ServiceUnavailableModalProps> = ({
  visible,
  message = 'We are not serviceable in your area'
}) => {
  const { colors } = useAppTheme();
  return (
    <Modal
      animationType="fade"
      transparent={true}
      visible={visible}
      onRequestClose={() => {}}
    >
      <View style={styles.centeredView}>
        <View
          style={[
            styles.modalView,
            { backgroundColor: colors.tokens.background.surface },
          ]}
        >
          <Image 
            source={IMAGES.OUTSTATION_RIDE} 
            style={styles.icon} 
            resizeMode="contain"
          />
          <Text style={[styles.title, { color: colors.tokens.text.primary }]}>
            Service Unavailable
          </Text>
          <Text style={[styles.message, { color: colors.tokens.text.secondary }]}>
            {message}
          </Text>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  centeredView: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalView: {
    width: '80%',
    backgroundColor: Colors.light.white,
    borderRadius: 20,
    padding: 35,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  icon: {
    width: 100,
    height: 100,
    marginBottom: 15,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 10,
    color: Colors.light.primary,
  },
  message: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 10,
    color: Colors.light.text,
  },
});

export default ServiceUnavailableModal;
