import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '@/auth/AuthContext';
import { listItems, listReceipts } from '@/data';
import { withTimeout } from '@/lib/timeout';
import type { Item, Receipt } from '@/types/models';
import { colors, formatKobo, radii, spacing, typography } from '@/theme';
import {
  buildItemTrends,
  formatPointDate,
  formatReceiptDate,
  groupReceiptsByMonth,
} from './logic';

type Tab = 'receipts' | 'trends';

export function HistoryView() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>('receipts');
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Receipt | null>(null);

  const load = useCallback(async () => {
    if (!user?.uid) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [nextReceipts, nextItems] = await withTimeout(
        Promise.all([listReceipts(user.uid), listItems(user.uid)]),
        10000,
        'Load history',
      );
      setReceipts(nextReceipts);
      setItems(nextItems);
    } catch (e) {
      setError(`Could not load history: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const months = useMemo(() => groupReceiptsByMonth(receipts), [receipts]);
  const trends = useMemo(() => buildItemTrends(items), [items]);

  return (
    <View>
      <Text style={styles.title}>History</Text>
      <Text style={styles.subtitle}>
        Past receipts and unit-price trends (view-only).
      </Text>

      <View style={styles.segment}>
        <Pressable
          onPress={() => setTab('receipts')}
          style={[styles.segmentBtn, tab === 'receipts' && styles.segmentActive]}
        >
          <Text
            style={[
              styles.segmentText,
              tab === 'receipts' && styles.segmentTextActive,
            ]}
          >
            Receipts
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setTab('trends')}
          style={[styles.segmentBtn, tab === 'trends' && styles.segmentActive]}
        >
          <Text
            style={[
              styles.segmentText,
              tab === 'trends' && styles.segmentTextActive,
            ]}
          >
            Price trends
          </Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loading && receipts.length === 0 && items.length === 0 ? (
        <ActivityIndicator color={colors.textPrimary} style={styles.loader} />
      ) : tab === 'receipts' ? (
        months.length === 0 ? (
          <Text style={styles.empty}>
            No receipts yet. Save a basket or an estimate to start your history.
          </Text>
        ) : (
          months.map((month) => (
            <View key={month.key} style={styles.monthBlock}>
              <Text style={styles.section}>{month.label}</Text>

              <View style={styles.rollupCard}>
                <View style={styles.rollupHeader}>
                  <Text style={styles.rollupLabel}>Month total</Text>
                  <Text style={styles.rollupGrand}>
                    {formatKobo(month.grandTotalKobo)}
                  </Text>
                </View>
                {month.categoryTotals.map((cat) => (
                  <View key={cat.name} style={styles.rollupRow}>
                    <Text style={styles.rollupCat}>{cat.name}</Text>
                    <Text style={styles.rollupAmt}>
                      {formatKobo(cat.totalKobo)}
                    </Text>
                  </View>
                ))}
              </View>

              {month.receipts.map((receipt) => (
                <Pressable
                  key={receipt.id}
                  style={styles.row}
                  onPress={() => setSelected(receipt)}
                >
                  <View style={styles.rowLeft}>
                    <Text style={styles.rowTitle}>
                      {formatReceiptDate(receipt)}
                    </Text>
                    <Text style={styles.rowMeta}>
                      {receipt.lines.length}{' '}
                      {receipt.lines.length === 1 ? 'item' : 'items'}
                    </Text>
                  </View>
                  <Text style={styles.rowAmount}>
                    {formatKobo(receipt.grandTotalKobo)}
                  </Text>
                </Pressable>
              ))}
            </View>
          ))
        )
      ) : trends.length === 0 ? (
        <Text style={styles.empty}>
          No price points yet. Log purchases to see unit-price trends.
        </Text>
      ) : (
        trends.map(({ item, points, deltaKobo }) => (
          <View key={item.id} style={styles.trendCard}>
            <View style={styles.trendHeader}>
              <View style={styles.rowLeft}>
                <Text style={styles.rowTitle}>{item.name}</Text>
                <Text style={styles.rowMeta}>{item.categoryName}</Text>
              </View>
              <View style={styles.trendRight}>
                <Text style={styles.rowAmount}>
                  {formatKobo(points[0].unitPriceKobo)}
                  {points[0].unit ? ` / ${points[0].unit}` : ''}
                </Text>
                {deltaKobo != null && deltaKobo !== 0 ? (
                  <Text
                    style={[
                      styles.delta,
                      deltaKobo > 0 ? styles.deltaUp : styles.deltaDown,
                    ]}
                  >
                    {deltaKobo > 0 ? '+' : '-'}
                    {formatKobo(Math.abs(deltaKobo))}
                  </Text>
                ) : null}
              </View>
            </View>
            <View style={styles.pointList}>
              {points.map((pt, idx) => (
                <View key={`${pt.at}-${idx}`} style={styles.pointRow}>
                  <Text style={styles.pointDate}>{formatPointDate(pt.at)}</Text>
                  <Text style={styles.pointPrice}>
                    {formatKobo(pt.unitPriceKobo)}
                    {pt.unit ? ` / ${pt.unit}` : ''}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ))
      )}

      <Modal visible={selected != null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <ScrollView
            style={styles.modalCard}
            showsVerticalScrollIndicator={false}
          >
            {selected ? (
              <>
                <Text style={styles.modalTitle}>
                  {formatReceiptDate(selected)}
                </Text>
                <Text style={styles.modalSub}>
                  {selected.lines.length}{' '}
                  {selected.lines.length === 1 ? 'item' : 'items'} · Total{' '}
                  {formatKobo(selected.grandTotalKobo)}
                </Text>
                {selected.lines.map((line, idx) => (
                  <View key={`${line.name}-${idx}`} style={styles.detailRow}>
                    <View style={styles.rowLeft}>
                      <Text style={styles.rowTitle}>{line.name}</Text>
                      <Text style={styles.rowMeta}>
                        {line.categoryName ?? 'Other'} ·{' '}
                        {formatKobo(line.unitPriceKobo)} × {line.qty}{' '}
                        {line.unit}
                      </Text>
                    </View>
                    <Text style={styles.rowAmount}>
                      {formatKobo(line.lineTotalKobo)}
                    </Text>
                  </View>
                ))}
                <Pressable
                  onPress={() => setSelected(null)}
                  style={styles.modalClose}
                >
                  <Text style={styles.closeText}>Close</Text>
                </Pressable>
              </>
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </View>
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
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: 4,
    marginBottom: spacing.xl,
  },
  segmentBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radii.md - 2,
  },
  segmentActive: {
    backgroundColor: colors.textPrimary,
  },
  segmentText: {
    ...typography.label,
    color: colors.textSecondary,
  },
  segmentTextActive: {
    color: colors.surface,
  },
  loader: {
    marginTop: spacing.xl,
  },
  error: {
    ...typography.caption,
    color: colors.danger,
    marginBottom: spacing.lg,
  },
  empty: {
    ...typography.body,
    color: colors.textTertiary,
  },
  monthBlock: {
    marginBottom: spacing.xxl,
  },
  section: {
    ...typography.section,
    color: colors.textTertiary,
    marginBottom: spacing.md,
  },
  rollupCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.xs,
  },
  rollupHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: spacing.sm,
  },
  rollupLabel: {
    ...typography.label,
    color: colors.textSecondary,
  },
  rollupGrand: {
    ...typography.title,
    color: colors.textPrimary,
  },
  rollupRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  rollupCat: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  rollupAmt: {
    ...typography.caption,
    color: colors.textPrimary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowLeft: {
    flex: 1,
    paddingRight: spacing.md,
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
  trendCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  trendHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  trendRight: {
    alignItems: 'flex-end',
  },
  delta: {
    ...typography.caption,
    marginTop: 2,
  },
  deltaUp: {
    color: colors.danger,
  },
  deltaDown: {
    color: colors.accent,
  },
  pointList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
  pointRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  pointDate: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  pointPrice: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    padding: spacing.xl,
    paddingBottom: spacing.xxxl,
    maxHeight: '88%',
  },
  modalTitle: {
    ...typography.title,
    color: colors.textPrimary,
  },
  modalSub: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  modalClose: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
    marginTop: spacing.sm,
  },
  closeText: {
    ...typography.label,
    color: colors.textSecondary,
  },
});
