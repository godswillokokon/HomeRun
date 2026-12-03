import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@/auth/AuthContext';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { listCategories, listItems, purgeUserData } from '@/data';
import { withTimeout } from '@/lib/timeout';
import { useSync } from '@/sync';
import type { Category, Item } from '@/types/models';
import { colors, spacing, typography } from '@/theme';

export default function MoreScreen() {
  const { user, signOut } = useAuth();
  const { online, pendingCount, flushing, flush } = useSync();
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [purging, setPurging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!user?.uid) {
      return;
    }
    setLoading(true);
    setError(null);
    void flush();
    try {
      const [nextCategories, nextItems] = await withTimeout(
        Promise.all([listCategories(user.uid), listItems(user.uid)]),
        10000,
        'Load More data',
      );
      setCategories(nextCategories);
      setItems(nextItems);
      setLastSync(new Date().toLocaleTimeString());
    } catch (e) {
      setError(`Could not load: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  }, [user?.uid, flush]);

  useEffect(() => {
    reload();
  }, [reload]);

  function confirmPurge() {
    if (!user?.uid || purging) {
      return;
    }
    Alert.alert(
      'Reset all data?',
      'This deletes all items, receipts, estimates, and custom categories on this account, leaving only the default categories. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            setPurging(true);
            setError(null);
            try {
              await purgeUserData(user.uid);
              await reload();
              setLastSync('Account reset');
            } catch (e) {
              setError(`Could not reset: ${(e as Error).message}`);
            } finally {
              setPurging(false);
            }
          },
        },
      ],
    );
  }

  return (
    <Screen>
      <Text style={styles.title}>More</Text>
      <Text style={styles.subtitle}>Sync, categories, and account.</Text>

      <View style={styles.row}>
        <Text style={styles.rowTitle}>Signed in</Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {user?.email ?? '—'}
        </Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.rowTitle}>Network</Text>
        <Text style={styles.rowMeta}>{online ? 'Online' : 'Offline'}</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.rowTitle}>Pending sync</Text>
        <Text style={styles.rowMeta}>
          {flushing ? 'Flushing…' : String(pendingCount)}
        </Text>
      </View>
      {lastSync ? (
        <View style={styles.row}>
          <Text style={styles.rowTitle}>Last action</Text>
          <Text style={styles.rowMeta}>{lastSync}</Text>
        </View>
      ) : null}

      <Pressable
        style={styles.row}
        onPress={() => router.push('/categories')}
      >
        <Text style={styles.rowTitle}>Categories</Text>
        <Text style={styles.rowMeta}>
          {loading ? '…' : `${categories.length} ›`}
        </Text>
      </Pressable>
      <Pressable style={styles.row} onPress={() => router.push('/items')}>
        <Text style={styles.rowTitle}>Items</Text>
        <Text style={styles.rowMeta}>
          {loading ? '…' : `${items.length} ›`}
        </Text>
      </Pressable>

      {loading ? (
        <ActivityIndicator color={colors.textPrimary} style={styles.loader} />
      ) : null}

      <PrimaryButton
        label={loading ? 'Loading…' : 'Refresh'}
        onPress={reload}
        disabled={loading}
        style={styles.action}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable
        onPress={confirmPurge}
        disabled={purging || loading}
        style={styles.linkWrap}
      >
        <Text style={styles.link}>
          {purging ? 'Resetting data…' : 'Reset account data'}
        </Text>
      </Pressable>

      <Pressable onPress={() => signOut()} style={styles.linkWrap}>
        <Text style={styles.link}>Sign out</Text>
      </Pressable>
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
  loader: {
    marginTop: spacing.xl,
  },
  action: {
    marginTop: spacing.lg,
  },
  error: {
    ...typography.caption,
    color: colors.danger,
    marginTop: spacing.lg,
  },
  linkWrap: {
    marginTop: spacing.xxl,
    alignItems: 'center',
  },
  link: {
    ...typography.label,
    color: colors.danger,
  },
});
