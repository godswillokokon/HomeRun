import { StyleSheet, Text, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { colors, spacing, typography } from '@/theme';

export default function MoreScreen() {
  return (
    <Screen>
      <Text style={styles.title}>More</Text>
      <Text style={styles.subtitle}>
        Categories, items, refresh, and account will live here.
      </Text>

      <View style={styles.row}>
        <Text style={styles.rowTitle}>Categories</Text>
        <Text style={styles.rowMeta}>Soon</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.rowTitle}>Items</Text>
        <Text style={styles.rowMeta}>Soon</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.rowTitle}>Refresh</Text>
        <Text style={styles.rowMeta}>Soon</Text>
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
    color: colors.textTertiary,
  },
});
