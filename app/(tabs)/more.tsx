import { StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/auth/AuthContext';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { colors, spacing, typography } from '@/theme';

export default function MoreScreen() {
  const { user, signOut } = useAuth();

  return (
    <Screen>
      <Text style={styles.title}>More</Text>
      <Text style={styles.subtitle}>
        Categories, items, and refresh will live here.
      </Text>

      <View style={styles.row}>
        <Text style={styles.rowTitle}>Signed in</Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {user?.email ?? '—'}
        </Text>
      </View>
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

      <PrimaryButton label="Sign out" onPress={() => signOut()} style={styles.signOut} />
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
    gap: spacing.md,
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
    flexShrink: 1,
    textAlign: 'right',
  },
  signOut: {
    marginTop: spacing.xxl,
  },
});
