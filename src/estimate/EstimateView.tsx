import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '@/auth/AuthContext';
import { PrimaryButton } from '@/components/PrimaryButton';
import { TextField } from '@/components/TextField';
import { TextLink } from '@/components/TextLink';
import {
  commitEstimate,
  getEstimate,
  listCategories,
  listItems,
  type CommitEstimateResult,
} from '@/data';
import { nowMs } from '@/lib/dates';
import { koboToNaira, parsePositiveNumber } from '@/lib/money';
import { withTimeout } from '@/lib/timeout';
import type { Category, Item } from '@/types/models';
import {
  colors,
  formatKobo,
  formatNaira,
  radii,
  spacing,
  typography,
} from '@/theme';
import {
  daysSince,
  defaultEstimate,
  draftFromItem,
  draftsFromStoredEstimate,
  grandTotalKobo,
  groupByCategory,
  isStale,
  lineTotalForDraft,
  mergeEstimate,
  toEstimateLines,
  type EstimateDraftLine,
} from './logic';

export function EstimateView() {
  const { user } = useAuth();
  const [items, setItems] = useState<Item[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [lines, setLines] = useState<EstimateDraftLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<CommitEstimateResult | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const removedIds = useRef<Set<string>>(new Set());
  const hydrated = useRef(false);

  const load = useCallback(async () => {
    if (!user?.uid) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [nextItems, nextCategories, stored] = await withTimeout(
        Promise.all([
          listItems(user.uid),
          listCategories(user.uid),
          getEstimate(user.uid),
        ]),
        10000,
        'Load estimate',
      );
      setItems(nextItems);
      setCategories(nextCategories);
      if (!hydrated.current && stored.lines.length > 0) {
        hydrated.current = true;
        const fromStored = draftsFromStoredEstimate(stored.lines, nextItems);
        setLines(
          fromStored.length > 0 ? fromStored : defaultEstimate(nextItems),
        );
      } else {
        hydrated.current = true;
        setLines((prev) => mergeEstimate(prev, nextItems, removedIds.current));
      }
    } catch (e) {
      setError(`Could not load estimate: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const now = nowMs();
  const groups = useMemo(() => groupByCategory(lines, categories), [lines, categories]);
  const grand = useMemo(() => grandTotalKobo(lines), [lines]);

  const candidates = useMemo(() => {
    const onEstimate = new Set(lines.map((line) => line.itemId));
    const q = query.trim().toLowerCase();
    return items
      .filter((item) => !onEstimate.has(item.id))
      .filter((item) => !q || item.name.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt - a.createdAt || a.name.localeCompare(b.name));
  }, [items, lines, query]);

  function updateLine(key: string, patch: Partial<EstimateDraftLine>) {
    setLines((prev) =>
      prev.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  }

  function removeLine(key: string) {
    setLines((prev) => {
      const line = prev.find((entry) => entry.key === key);
      if (line) {
        removedIds.current.add(line.itemId);
      }
      return prev.filter((entry) => entry.key !== key);
    });
  }

  function addItem(item: Item) {
    removedIds.current.delete(item.id);
    setLines((prev) => [draftFromItem(item, nowMs()), ...prev]);
    setPickerOpen(false);
    setQuery('');
  }

  function resetToDefaults() {
    removedIds.current = new Set();
    setLines(defaultEstimate(items));
    setLastSaved(null);
  }

  async function handleSave() {
    if (!user?.uid) {
      return;
    }
    setError(null);
    const parsed = toEstimateLines(lines);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setSaving(true);
    try {
      const result = await commitEstimate(user.uid, parsed.lines, items);
      setLastSaved(result);
      await load();
    } catch (e) {
      setError(`Could not save estimate: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  }

  if (loading && lines.length === 0) {
    return <ActivityIndicator color={colors.textPrimary} style={styles.loader} />;
  }

  return (
    <View>
      <Text style={styles.title}>Estimate</Text>
      <Text style={styles.subtitle}>
        Last known prices for this run. Change price or qty to see the new total.
      </Text>

      <View style={styles.hero}>
        <Text style={styles.heroLabel}>Projected total</Text>
        <Text style={styles.heroAmount}>{formatKobo(grand)}</Text>
        <Text style={styles.heroMeta}>
          {lines.length} {lines.length === 1 ? 'item' : 'items'}
          {lastSaved ? ' · saved' : ''}
        </Text>
      </View>

      {lastSaved ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            Saved {lastSaved.lineCount}{' '}
            {lastSaved.lineCount === 1 ? 'item' : 'items'} ·{' '}
            {formatKobo(lastSaved.totalKobo)} ·{' '}
            {lastSaved.updatedExisting
              ? "updated today's receipt"
              : "created today's receipt"}
            {lastSaved.sync === 'queued' ? ' · waiting to sync' : ''}
          </Text>
        </View>
      ) : null}

      <View style={styles.actions}>
        <TextLink label="+ Add item" onPress={() => setPickerOpen(true)} />
        <TextLink
          label="Reset to defaults"
          tone="secondary"
          onPress={resetToDefaults}
        />
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {groups.map((group) => (
        <View key={group.categoryId} style={styles.group}>
          <View style={styles.groupHeader}>
            <View>
              <Text style={styles.groupTitle}>{group.name}</Text>
              {group.subLabel ? (
                <Text style={styles.groupSub}>{group.subLabel}</Text>
              ) : null}
            </View>
            <Text style={styles.groupTotal}>{formatKobo(group.subtotalKobo)}</Text>
          </View>

          {group.lines.map((line) => {
            const total = lineTotalForDraft(line);
            const days = daysSince(line.lastBoughtAt, now);
            const stale = isStale(line.lastBoughtAt, now);
            const meta =
              days == null
                ? 'Not bought yet'
                : days === 0
                  ? 'Bought today'
                  : `Bought ${days} ${days === 1 ? 'day' : 'days'} ago`;

            return (
              <View key={line.key} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.cardTitleWrap}>
                    <Text style={styles.cardTitle}>{line.name}</Text>
                    <View style={styles.metaRow}>
                      <Text style={styles.cardMeta}>{meta}</Text>
                      {stale ? <Text style={styles.stale}>Stale</Text> : null}
                    </View>
                  </View>
                  <TextLink
                    label="Remove"
                    tone="danger"
                    onPress={() => removeLine(line.key)}
                  />
                </View>

                <View style={styles.numbersRow}>
                  <View style={styles.priceField}>
                    <Text style={styles.fieldLabel}>Unit price (₦)</Text>
                    <TextInput
                      keyboardType="decimal-pad"
                      placeholder="0"
                      placeholderTextColor={colors.textTertiary}
                      value={line.priceText}
                      onChangeText={(text) =>
                        updateLine(line.key, { priceText: text })
                      }
                      style={styles.numberInput}
                    />
                  </View>
                  <View style={styles.qtyField}>
                    <Text style={styles.fieldLabel}>Qty</Text>
                    <TextInput
                      keyboardType="decimal-pad"
                      placeholder="1"
                      placeholderTextColor={colors.textTertiary}
                      value={line.qtyText}
                      onChangeText={(text) =>
                        updateLine(line.key, { qtyText: text })
                      }
                      style={styles.numberInput}
                    />
                  </View>
                  <View style={styles.unitField}>
                    <Text style={styles.fieldLabel}>Unit</Text>
                    <Text style={styles.unitText}>{line.unit || '—'}</Text>
                  </View>
                </View>

                <View style={styles.cardFooter}>
                  <Text style={styles.cardFormula}>
                    {formula(line)}
                  </Text>
                  <Text style={styles.lineTotal}>
                    {total != null ? formatKobo(total) : '—'}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      ))}

      {lines.length === 0 ? (
        <Text style={styles.empty}>
          No staples yet. Mark items as staple, or add one below.
        </Text>
      ) : null}

      <View style={styles.actions}>
        <TextLink label="+ Add item" onPress={() => setPickerOpen(true)} />
        <TextLink
          label="Reset to defaults"
          tone="secondary"
          onPress={resetToDefaults}
        />
      </View>

      <View style={styles.totals}>
        <Text style={styles.section}>By category</Text>
        {groups.map((group) => (
          <View key={group.categoryId} style={styles.totalRow}>
            <Text style={styles.totalName}>
              {group.name}
              {group.subLabel ? ` · ${group.subLabel}` : ''}
            </Text>
            <Text style={styles.totalValue}>{formatKobo(group.subtotalKobo)}</Text>
          </View>
        ))}
        <View style={[styles.totalRow, styles.grandRow]}>
          <Text style={styles.grandLabel}>Total</Text>
          <Text style={styles.grandValue}>{formatKobo(grand)}</Text>
        </View>
      </View>

      <PrimaryButton
        label={saving ? 'Saving…' : 'Save estimate'}
        onPress={handleSave}
        disabled={saving || lines.length === 0}
        style={styles.saveButton}
      />

      <Modal visible={pickerOpen} animationType="slide" transparent>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={styles.modalCard}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.modalTitle}>Add to this run</Text>
            <TextField
              label="Search items"
              value={query}
              onChangeText={setQuery}
              placeholder="e.g. rice"
            />
            {candidates.length === 0 ? (
              <Text style={styles.empty}>No matching items.</Text>
            ) : null}
            {candidates.map((item) => (
              <Pressable
                key={item.id}
                style={styles.candidateRow}
                onPress={() => addItem(item)}
              >
                <Text style={styles.cardTitle}>{item.name}</Text>
                <Text style={styles.cardMeta}>
                  {item.categoryName}
                  {item.lastUnitPriceKobo != null
                    ? ` · ${formatNaira(koboToNaira(item.lastUnitPriceKobo))}`
                    : ''}
                </Text>
              </Pressable>
            ))}
            <Pressable onPress={() => setPickerOpen(false)} style={styles.modalCancel}>
              <Text style={styles.cancelText}>Close</Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function formula(line: EstimateDraftLine): string {
  const price = parsePositiveNumber(line.priceText);
  const qty = parsePositiveNumber(line.qtyText);
  if (price == null || qty == null) {
    return 'Enter price and qty';
  }
  return `${formatNaira(price)} × ${qty}${line.unit ? ` ${line.unit}` : ''}`;
}

const styles = StyleSheet.create({
  loader: {
    marginTop: spacing.xl,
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
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.xl,
    marginBottom: spacing.xl,
  },
  heroLabel: {
    ...typography.label,
    color: colors.textSecondary,
  },
  heroAmount: {
    ...typography.heroAmount,
    color: colors.textPrimary,
  },
  heroMeta: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  notice: {
    backgroundColor: colors.accentMuted,
    borderRadius: radii.md,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  noticeText: {
    ...typography.caption,
    color: colors.accent,
  },
  saveButton: {
    marginTop: spacing.xl,
  },
  error: {
    ...typography.caption,
    color: colors.danger,
    marginBottom: spacing.lg,
  },
  group: {
    marginBottom: spacing.xl,
    gap: spacing.md,
  },
  groupHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  groupTitle: {
    ...typography.section,
    color: colors.textSecondary,
  },
  groupSub: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  groupTotal: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  cardTitleWrap: {
    flex: 1,
    gap: 2,
    paddingRight: spacing.md,
  },
  cardTitle: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  cardMeta: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stale: {
    ...typography.caption,
    color: colors.danger,
  },
  numbersRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  priceField: {
    flex: 1.6,
  },
  qtyField: {
    flex: 0.9,
  },
  unitField: {
    flex: 1.2,
  },
  fieldLabel: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  numberInput: {
    ...typography.body,
    color: colors.textPrimary,
    backgroundColor: colors.background,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  unitText: {
    ...typography.body,
    color: colors.textSecondary,
    paddingVertical: spacing.sm + 2,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardFormula: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  lineTotal: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  empty: {
    ...typography.caption,
    color: colors.textTertiary,
    marginBottom: spacing.lg,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xxl,
  },
  section: {
    ...typography.section,
    color: colors.textTertiary,
    marginBottom: spacing.md,
  },
  totals: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  totalName: {
    ...typography.body,
    color: colors.textSecondary,
  },
  totalValue: {
    ...typography.body,
    color: colors.textPrimary,
  },
  grandRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    marginTop: spacing.sm,
    paddingTop: spacing.md,
  },
  grandLabel: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  grandValue: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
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
    maxHeight: '92%',
  },
  modalTitle: {
    ...typography.title,
    color: colors.textPrimary,
    marginBottom: spacing.lg,
  },
  candidateRow: {
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    gap: 2,
  },
  modalCancel: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  cancelText: {
    ...typography.label,
    color: colors.textSecondary,
  },
});
