import { StyleSheet, Text, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { colors, formatNaira, spacing, typography } from '@/theme';

export default function HistoryScreen() {
  return (
    <Screen>
      <Text style={styles.title}>History</Text>
      <Text style={styles.subtitle}>
        Receipts grouped by month. Placeholder until sync lands.
      </Text>

      <Text style={styles.section}>November 2026</Text>
      <View style={styles.row}>
        <View>
          <Text style={styles.rowTitle}>Market run</Text>
          <Text style={styles.rowMeta}>12 items</Text>
        </View>
        <Text style={styles.rowAmount}>{formatNaira(45_200)}</Text>
      </View>
      <View style={styles.row}>
        <View>
          <Text style={styles.rowTitle}>Utilities</Text>
          <Text style={styles.rowMeta}>2 items</Text>
        </View>
        <Text style={styles.rowAmount}>{formatNaira(68_000)}</Text>
      </View>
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
    marginBottom: spacing.xl,
  },
  section: {
    ...typography.section,
    color: colors.textTertiary,
    marginBottom: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowTitle: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  rowMeta: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  rowAmount: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
});
