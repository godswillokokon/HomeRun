import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@/auth/AuthContext';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { createItem, listCategories, listItems } from '@/data';
import { nairaToKobo } from '@/lib/money';
import { useSync } from '@/sync';
import type { Category, Item } from '@/types/models';
import { colors, spacing, typography } from '@/theme';

export default function MoreScreen() {
  const { user, signOut } = useAuth();
  const { online, pendingCount, flushing, refresh } = useSync();
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!user?.uid) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await refresh();
      const [nextCategories, nextItems] = await Promise.all([
        listCategories(user.uid),
        listItems(user.uid),
      ]);
      setCategories(nextCategories);
      setItems(nextItems);
      setLastSync(new Date().toLocaleTimeString());
    } catch {
      setError('Could not load data from Firestore.');
    } finally {
      setLoading(false);
    }
  }, [user?.uid, refresh]);

  useEffect(() => {
    reload();
  }, [reload]);

  async function addSampleItem() {
    if (!user?.uid || categories.length === 0) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const groceries =
        categories.find((c) => c.name === 'Groceries') ?? categories[0];
      const { sync } = await createItem(user.uid, {
        name: `Fuel ${Date.now().toString().slice(-4)}`,
        categoryId: groceries.id,
        categoryName: groceries.name,
        isStaple: true,
        lastUnitPriceKobo: nairaToKobo(1350),
        lastQty: 20,
        lastUnit: 'liters',
      });
      setLastSync(sync === 'queued' ? 'Queued offline' : 'Saved');
      if (sync === 'written') {
        await reload();
      }
    } catch {
      setError('Could not create sample item.');
    } finally {
      setBusy(false);
    }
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

      {loading ? (
        <ActivityIndicator color={colors.textPrimary} style={styles.loader} />
      ) : (
        <>
          <Text style={styles.section}>Items ({items.length})</Text>
          {items.length === 0 ? (
            <Text style={styles.empty}>No items yet</Text>
          ) : (
            items.slice(0, 5).map((item) => (
              <View key={item.id} style={styles.row}>
                <Text style={styles.rowTitle}>{item.name}</Text>
                <Text style={styles.rowMeta}>{item.categoryName}</Text>
              </View>
            ))
          )}

          <PrimaryButton
            label={flushing ? 'Refreshing…' : 'Refresh'}
            onPress={reload}
            disabled={flushing}
            style={styles.action}
          />

          <PrimaryButton
            label={busy ? 'Adding…' : 'Add sample item'}
            onPress={addSampleItem}
            disabled={busy || categories.length === 0}
            style={styles.action}
          />
        </>
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}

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
  section: {
    ...typography.section,
    color: colors.textTertiary,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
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
  empty: {
    ...typography.caption,
    color: colors.textTertiary,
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
