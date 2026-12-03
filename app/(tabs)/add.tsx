import { KeyboardAvoidingView, Platform, StyleSheet, Text } from 'react-native';
import { Screen } from '@/components/Screen';
import { BasketEditor } from '@/basket/BasketEditor';
import { colors, spacing, typography } from '@/theme';

export default function AddScreen() {
  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Add</Text>
        <Text style={styles.subtitle}>One save makes one receipt.</Text>
        <BasketEditor />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.sm,
    marginBottom: spacing.xl,
  },
});
