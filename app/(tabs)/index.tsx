import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { Screen } from '@/components/Screen';
import { EstimateView } from '@/estimate/EstimateView';

export default function EstimateScreen() {
  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen keyboardShouldPersistTaps="handled">
        <EstimateView />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
});
