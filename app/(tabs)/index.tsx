import { StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { colors, formatNaira, spacing, typography } from '@/theme';

const SAMPLE_TOTAL = 186_450;

export default function EstimateScreen() {
  return (
    <Screen>
      <Text style={styles.eyebrow}>HomeRun</Text>
      <Text style={styles.title}>Estimate</Text>
      <Text style={styles.subtitle}>
        Staples for this run — sample totals until data lands.
      </Text>

      <View style={styles.hero}>
        <Text style={styles.heroLabel}>Projected total</Text>
        <Text style={styles.heroAmount}>{formatNaira(SAMPLE_TOTAL)}</Text>
      </View>

      <Text style={styles.section}>Categories</Text>
      <View style={styles.placeholderBlock}>
        <Text style={styles.placeholderTitle}>Groceries</Text>
        <Text style={styles.placeholderMeta}>{formatNaira(42_000)}</Text>
      </View>
      <View style={styles.placeholderBlock}>
        <Text style={styles.placeholderTitle}>Utilities</Text>
        <Text style={styles.placeholderMeta}>{formatNaira(55_000)}</Text>
      </View>
      <View style={styles.placeholderBlock}>
        <Text style={styles.placeholderTitle}>Transport</Text>
        <Text style={styles.placeholderMeta}>{formatNaira(27_000)}</Text>
      </View>

      <PrimaryButton label="Save" style={styles.save} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  eyebrow: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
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
  hero: {
    marginBottom: spacing.xxl,
  },
  heroLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  heroAmount: {
    ...typography.heroAmount,
    color: colors.textPrimary,
  },
  section: {
    ...typography.section,
    color: colors.textTertiary,
    marginBottom: spacing.md,
  },
  placeholderBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  placeholderTitle: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  placeholderMeta: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  save: {
    marginTop: spacing.xxl,
  },
});
