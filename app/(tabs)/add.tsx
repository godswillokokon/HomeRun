import { StyleSheet, Text } from 'react-native';
import { Screen } from '@/components/Screen';
import { colors, spacing, typography } from '@/theme';

export default function AddScreen() {
  return (
    <Screen>
      <Text style={styles.title}>Add</Text>
      <Text style={styles.subtitle}>
        Log a basket by form or camera. Coming in a later step.
      </Text>
      <Text style={styles.empty}>No entry form yet</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    ...typography.title,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.sm,
    marginBottom: spacing.xxl,
  },
  empty: {
    ...typography.body,
    color: colors.textTertiary,
  },
});
