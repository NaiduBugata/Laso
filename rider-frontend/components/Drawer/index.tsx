import { Logger } from '@/utilities/utilityFunctions';
import React, { useCallback, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  Text,
  TouchableOpacity,
  TextInput,
  FlatList,
} from 'react-native';
import BottomSheet from '@gorhom/bottom-sheet';
import { LocalSimulationService } from '@/src/services/simulation/LocalSimulationService';
import { useAppTheme } from '@/hooks/useAppTheme';

interface BottomDrawerProps {
  sourceAddress: string;
  setSourceAddress: (address: string) => void;
  destinationAddress: string;
  setDestinationAddress: (address: string) => void;
}

const BottomDrawer: React.FC<BottomDrawerProps> = ({
  sourceAddress,
  setSourceAddress,
  destinationAddress,
  setDestinationAddress,
}) => {
  const { colors } = useAppTheme();
  const bottomSheetRef = useRef<BottomSheet>(null);

  // States to store search results and input values
  const [sourceInput, setSourceInput] = useState('');
  const [destinationInput, setDestinationInput] = useState('');
  const [sourceResults, setSourceResults] = useState<any[]>([]);
  const [destinationResults, setDestinationResults] = useState<any[]>([]);

  const snapPoints = [200, '50%', '90%'];
  const handleSheetChanges = useCallback((index: number) => {
  }, []);

  // Address suggestions are deterministic local demo data.
  const fetchPredictions = async (
    input: string,
    setResults: (results: any[]) => void
  ) => {
    if (!input) return;

    try {
      setResults(LocalSimulationService.getPlaceSuggestions(input));
    } catch (error) {
      Logger.error('Error fetching predictions:', error);
    }
  };

  const handleSourceAddressSelect = (data: any) => {
    setSourceAddress(data.description);
    setSourceInput(data.description);
    setSourceResults([]); // Clear results after selection
  };

  const handleDestinationAddressSelect = (data: any) => {
    setDestinationAddress(data.description);
    setDestinationInput(data.description);
    setDestinationResults([]); // Clear results after selection
  };

  return (
    <BottomSheet
      ref={bottomSheetRef}
      index={0} // Set the initial snap index
      snapPoints={snapPoints}
      onChange={handleSheetChanges}
      enablePanDownToClose={false}
      enableContentPanningGesture
      enableOverDrag
      detached
      backgroundStyle={{ backgroundColor: colors.tokens.background.surface }}
    >
      <View style={[styles.container, { backgroundColor: colors.tokens.background.surface }]}>
        {/* Source Address Input */}
        <TextInput
          placeholder="Source Address"
          placeholderTextColor={colors.tokens.text.secondary}
          value={sourceInput}
          onChangeText={(text) => {
            setSourceInput(text);
            fetchPredictions(text, setSourceResults);
          }}
          style={[
            styles.input,
            {
              backgroundColor: colors.tokens.background.subtle,
              borderColor: colors.tokens.border.control,
              color: colors.tokens.text.primary,
            },
          ]}
        />

        {/* Destination Address Input */}
        <TextInput
          placeholder="Destination Address"
          placeholderTextColor={colors.tokens.text.secondary}
          value={destinationInput}
          onChangeText={(text) => {
            setDestinationInput(text);
            fetchPredictions(text, setDestinationResults);
          }}
          style={[
            styles.input,
            {
              backgroundColor: colors.tokens.background.subtle,
              borderColor: colors.tokens.border.control,
              color: colors.tokens.text.primary,
            },
          ]}
        />

        {/* Combined Results */}
        {(sourceResults.length > 0 || destinationResults.length > 0) && (
          <View style={styles.resultContainer}>
            <FlatList
              data={sourceResults.length > 0 ? sourceResults : destinationResults}
              keyExtractor={(item) => item.place_id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[
                    styles.resultRow,
                    { borderColor: colors.tokens.border.subtle },
                  ]}
                  onPress={() => {
                    if (sourceResults.length > 0) {
                      handleSourceAddressSelect(item);
                    } else {
                      handleDestinationAddressSelect(item);
                    }
                  }}
                >
                  <Text style={[styles.resultTitle, { color: colors.tokens.text.primary }]}>
                    {item.structured_formatting.main_text}              
                  </Text>
                  <Text style={[styles.resultAddress, { color: colors.tokens.text.secondary }]}   numberOfLines={1}
  ellipsizeMode="tail">
                    {item.structured_formatting.secondary_text}
                  </Text>
                </TouchableOpacity>
              )}
            />
          </View>
        )}
      </View>
    </BottomSheet>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  input: {
    height: 50,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    marginBottom: 10,
    fontFamily: 'Roboto',
    fontWeight: '600',
  },
  resultContainer: {
    marginTop: 10,
  },
  resultRow: {
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderWidth: 1,
    marginBottom:10,
    borderRadius: 16,
  },
  resultTitle: {
    fontSize: 16,
  },
  resultAddress: {
    fontSize: 14,
    
  },
});

export default BottomDrawer;
