import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '@/auth/AuthContext';
import { PrimaryButton } from '@/components/PrimaryButton';
import { TextField } from '@/components/TextField';
import { TextLink } from '@/components/TextLink';
import {
  createCategory,
  listCategories,
  listItems,
  saveBasket,
  suggestItemMatches,
  type SaveBasketResult,
} from '@/data';
import { koboToNaira } from '@/lib/money';
import { withTimeout } from '@/lib/timeout';
import { captureAndExtractText } from '@/ocr/extract';
import { parseReceiptLines } from '@/ocr/parseReceipt';
import type { Category, Item } from '@/types/models';
import { colors, formatKobo, formatNaira, radii, spacing, typography } from '@/theme';
import {
  draftLineTotalKobo,
  knownUnits,
  newDraftLine,
  parseLine,
  unitSuggestions,
  type DraftLine,
} from './draft';

export function BasketEditor() {
  const { user } = useAuth();
  const [items, setItems] = useState<Item[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [lines, setLines] = useState<DraftLine[]>(() => [newDraftLine('')]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [unitFocusKey, setUnitFocusKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<SaveBasketResult | null>(null);
  const [newCatLineKey, setNewCatLineKey] = useState<string | null>(null);
  const [newCatName, setNewCatName] = useState('');
  const [newCatSubLabel, setNewCatSubLabel] = useState('');
  const [newCatError, setNewCatError] = useState<string | null>(null);
  const [creatingCat, setCreatingCat] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const load = useCallback(async () => {
    if (!user?.uid) {
      return;
    }
    setLoading(true);
    try {
      const [nextItems, nextCategories] = await withTimeout(
        Promise.all([listItems(user.uid), listCategories(user.uid)]),
        10000,
        'Load basket data',
      );
      setItems(nextItems);
      setCategories(nextCategories);
      setLines((prev) =>
        prev.map((line) =>
          line.categoryId
            ? line
            : { ...line, categoryId: nextCategories[0]?.id ?? '' },
        ),
      );
    } catch (e) {
      setError(`Could not load items: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    load();
  }, [load]);

  const parsed = useMemo(
    () => lines.map((line) => parseLine(line, categories)),
    [lines, categories],
  );

  const grandTotalKobo = useMemo(
    () =>
      parsed.reduce((sum, result) => sum + (draftLineTotalKobo(result) ?? 0), 0),
    [parsed],
  );

  const knownUnitList = useMemo(() => knownUnits(items), [items]);

  function updateLine(key: string, patch: Partial<DraftLine>) {
    setLines((prev) =>
      prev.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  }

  function addLine() {
    setLines((prev) => [
      ...prev,
      newDraftLine(prev[prev.length - 1]?.categoryId ?? categories[0]?.id ?? ''),
    ]);
  }

  function removeLine(key: string) {
    setLines((prev) => {
      const rest = prev.filter((line) => line.key !== key);
      return rest.length > 0
        ? rest
        : [newDraftLine(categories[0]?.id ?? '')];
    });
  }

  function pickItem(key: string, item: Item) {
    updateLine(key, {
      name: item.name,
      itemId: item.id,
      categoryId: item.categoryId,
      isStaple: item.isStaple,
      unit: item.lastUnit ?? '',
      unitPriceText:
        item.lastUnitPriceKobo != null
          ? String(koboToNaira(item.lastUnitPriceKobo))
          : '',
      qtyText: item.lastQty != null ? String(item.lastQty) : '',
    });
    setUnitFocusKey(null);
  }

  function openNewCategory(lineKey: string) {
    setNewCatName('');
    setNewCatSubLabel('');
    setNewCatError(null);
    setNewCatLineKey(lineKey);
  }

  async function saveNewCategory() {
    if (!user?.uid || !newCatLineKey) {
      return;
    }
    const trimmed = newCatName.trim();
    if (!trimmed) {
      setNewCatError('Name is required.');
      return;
    }
    setCreatingCat(true);
    setNewCatError(null);
    try {
      const { category } = await createCategory(user.uid, {
        name: trimmed,
        subLabel: newCatSubLabel.trim() || null,
      });
      setCategories((prev) =>
        [category, ...prev].sort(
          (a, b) => b.createdAt - a.createdAt || a.name.localeCompare(b.name),
        ),
      );
      updateLine(newCatLineKey, { categoryId: category.id });
      setNewCatLineKey(null);
    } catch (e) {
      setNewCatError(`Could not add category: ${(e as Error).message}`);
    } finally {
      setCreatingCat(false);
    }
  }

  function applyExtracted(rawLines: string[]) {
    const defaultCat = categories[0]?.id ?? '';
    const extracted = parseReceiptLines(rawLines, items, defaultCat);
    if (extracted.length === 0) {
      setError('No receipt lines found. Try clearer text or enter manually.');
      return;
    }
    setLines(extracted);
    setShowErrors(false);
    setError(null);
    setScanNotice(
      `Extracted ${extracted.length} ${extracted.length === 1 ? 'line' : 'lines'} — review and save.`,
    );
  }

  async function handleScan(source: 'camera' | 'library') {
    setScanning(true);
    setError(null);
    setScanNotice(null);
    try {
      const outcome = await captureAndExtractText(source);
      if (outcome.ok) {
        applyExtracted(outcome.lines);
      } else if (outcome.reason !== 'cancelled' && outcome.message) {
        setError(outcome.message);
      }
    } finally {
      setScanning(false);
    }
  }

  function handlePasteApply() {
    const text = pasteText.trim();
    if (!text) {
      return;
    }
    setPasteOpen(false);
    setPasteText('');
    applyExtracted(text.split(/\r?\n/));
  }

  async function save() {
    if (!user?.uid) {
      return;
    }
    setShowErrors(true);
    setError(null);
    const valid = parsed.flatMap((result) => (result.ok ? [result.value] : []));
    if (valid.length !== parsed.length) {
      return;
    }

    setSaving(true);
    try {
      const fresh = await withTimeout(
        listItems(user.uid),
        6000,
        'Refresh items',
      ).catch(() => items);
      const result = await saveBasket(user.uid, valid, fresh);
      const lastCategoryId = lines[lines.length - 1]?.categoryId ?? '';
      setLines([newDraftLine(lastCategoryId)]);
      setShowErrors(false);
      setLastSaved(result);
      await load();
    } catch (e) {
      setError(`Could not save: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  }

  if (loading && categories.length === 0) {
    return <ActivityIndicator color={colors.textPrimary} style={styles.loader} />;
  }

  return (
    <View>
      <View style={styles.summary}>
        <View>
          <Text style={styles.summaryLabel}>Basket total</Text>
          <Text style={styles.summaryAmount}>
            {formatNaira(koboToNaira(grandTotalKobo))}
          </Text>
        </View>
        <Text style={styles.summaryMeta}>
          {lines.length} {lines.length === 1 ? 'line' : 'lines'}
        </Text>
      </View>

      <View style={styles.scanBar}>
        <Text style={styles.scanLabel}>Scan receipt</Text>
        <View style={styles.scanActions}>
          <TextLink
            label={scanning ? 'Scanning…' : 'Camera'}
            onPress={() => void handleScan('camera')}
          />
          <TextLink
            label="Photo"
            onPress={() => void handleScan('library')}
          />
          <TextLink
            label="Paste text"
            tone="secondary"
            onPress={() => setPasteOpen(true)}
          />
        </View>
      </View>

      {scanNotice ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{scanNotice}</Text>
        </View>
      ) : null}

      {lastSaved ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            Saved {lastSaved.lineCount}{' '}
            {lastSaved.lineCount === 1 ? 'line' : 'lines'} ·{' '}
            {formatKobo(lastSaved.totalKobo)}
            {lastSaved.sync === 'queued' ? ' · waiting to sync' : ''}
          </Text>
        </View>
      ) : null}

      <TextLink label="+ Add item" onPress={addLine} style={styles.addLink} />

      {lines.map((line, index) => {
        const result = parsed[index];
        const matches =
          line.itemId || line.name.trim().length < 2
            ? []
            : suggestItemMatches(line.name, items, 3);
        const chips =
          unitFocusKey === line.key
            ? unitSuggestions(line.unit, knownUnitList)
            : [];
        const lineTotal = draftLineTotalKobo(result);
        const errorText = showErrors && !result.ok ? result.error : null;

        return (
          <View key={line.key} style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardIndex}>Item {index + 1}</Text>
              <View style={styles.stapleRow}>
                <Text style={styles.stapleLabel}>Staple</Text>
                <Switch
                  value={line.isStaple}
                  onValueChange={(value) =>
                    updateLine(line.key, { isStaple: value })
                  }
                  trackColor={{ false: colors.borderStrong, true: colors.accent }}
                />
              </View>
              <TextLink
                label="Remove"
                tone="danger"
                onPress={() => removeLine(line.key)}
              />
            </View>

            <TextInput
              placeholder="Item name"
              placeholderTextColor={colors.textTertiary}
              value={line.name}
              onChangeText={(text) =>
                updateLine(line.key, { name: text, itemId: null })
              }
              style={styles.nameInput}
            />

            {matches.length > 0 ? (
              <View style={styles.matchRow}>
                <Text style={styles.hint}>Looks like</Text>
                <View style={styles.chipWrap}>
                  {matches.map((match) => (
                    <Chip
                      key={match.id}
                      label={match.name}
                      sublabel={match.categoryName}
                      selected={false}
                      onPress={() => pickItem(line.key, match)}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            <View style={styles.categoryHeader}>
              <Text style={styles.fieldLabel}>Category</Text>
              <TextLink
                label="+ Add"
                onPress={() => openNewCategory(line.key)}
              />
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.categoryScroll}
            >
              {categories.map((category) => (
                <Chip
                  key={category.id}
                  label={category.name}
                  sublabel={category.subLabel}
                  selected={category.id === line.categoryId}
                  onPress={() =>
                    updateLine(line.key, { categoryId: category.id })
                  }
                />
              ))}
            </ScrollView>

            <View style={styles.numbersRow}>
              <View style={styles.priceField}>
                <Text style={styles.fieldLabel}>Unit price (₦)</Text>
                <TextInput
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={colors.textTertiary}
                  value={line.unitPriceText}
                  onChangeText={(text) =>
                    updateLine(line.key, { unitPriceText: text })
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
                <TextInput
                  placeholder="liters"
                  placeholderTextColor={colors.textTertiary}
                  value={line.unit}
                  onFocus={() => setUnitFocusKey(line.key)}
                  onBlur={() =>
                    setUnitFocusKey((current) =>
                      current === line.key ? null : current,
                    )
                  }
                  onChangeText={(text) =>
                    updateLine(line.key, { unit: text })
                  }
                  style={styles.numberInput}
                />
              </View>
            </View>

            {chips.length > 0 ? (
              <View style={styles.chipWrap}>
                {chips.map((unit) => (
                  <Chip
                    key={unit}
                    label={unit}
                    selected={false}
                    onPress={() => {
                      updateLine(line.key, { unit });
                      setUnitFocusKey(null);
                    }}
                  />
                ))}
              </View>
            ) : null}

            <View style={styles.cardFooter}>
              <Text style={styles.lineTotal}>
                {lineTotal != null ? formatKobo(lineTotal) : '—'}
              </Text>
              {errorText ? <Text style={styles.error}>{errorText}</Text> : null}
            </View>
          </View>
        );
      })}

      <TextLink label="+ Add another item" onPress={addLine} style={styles.addLink} />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <PrimaryButton
        label={saving ? 'Saving…' : 'Save basket'}
        onPress={save}
        disabled={saving || categories.length === 0}
        style={styles.save}
      />

      <Modal visible={newCatLineKey != null} animationType="slide" transparent>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>New category</Text>
            <TextField
              label="Name"
              value={newCatName}
              onChangeText={setNewCatName}
              placeholder="e.g. Dining"
              autoFocus
            />
            <TextField
              label="Sub-label (optional)"
              value={newCatSubLabel}
              onChangeText={setNewCatSubLabel}
              placeholder="e.g. Takeout"
            />
            {newCatError ? <Text style={styles.error}>{newCatError}</Text> : null}
            <PrimaryButton
              label={creatingCat ? 'Adding…' : 'Add category'}
              onPress={saveNewCategory}
              disabled={creatingCat}
              style={styles.save}
            />
            <Pressable
              onPress={() => setNewCatLineKey(null)}
              style={styles.modalCancel}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={pasteOpen} animationType="slide" transparent>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Paste receipt text</Text>
            <TextInput
              multiline
              numberOfLines={6}
              placeholder={'Fuel 20 liters 1350\nRice 5kg 1200\n2 x Milk 1500'}
              placeholderTextColor={colors.textTertiary}
              value={pasteText}
              onChangeText={setPasteText}
              style={styles.pasteInput}
              textAlignVertical="top"
              autoFocus
            />
            <PrimaryButton
              label="Extract lines"
              onPress={handlePasteApply}
              style={styles.save}
            />
            <Pressable
              onPress={() => setPasteOpen(false)}
              style={styles.modalCancel}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function Chip({
  label,
  sublabel,
  selected,
  onPress,
}: {
  label: string;
  sublabel?: string | null;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
        {label}
      </Text>
      {sublabel ? (
        <Text style={[styles.chipSub, selected && styles.chipTextSelected]}>
          {sublabel}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  loader: {
    marginTop: spacing.xl,
  },
  summary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: spacing.xl,
  },
  summaryLabel: {
    ...typography.label,
    color: colors.textSecondary,
  },
  summaryAmount: {
    ...typography.heroAmount,
    color: colors.textPrimary,
  },
  summaryMeta: {
    ...typography.caption,
    color: colors.textTertiary,
    marginBottom: spacing.sm,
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardIndex: {
    ...typography.section,
    color: colors.textTertiary,
  },
  stapleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stapleLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  nameInput: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderStrong,
    paddingVertical: spacing.sm,
  },
  matchRow: {
    gap: spacing.sm,
  },
  hint: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  fieldLabel: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  categoryScroll: {
    flexGrow: 0,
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
  numberInput: {
    ...typography.body,
    color: colors.textPrimary,
    backgroundColor: colors.background,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  chip: {
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginRight: spacing.sm,
    backgroundColor: colors.background,
  },
  chipSelected: {
    backgroundColor: colors.textPrimary,
    borderColor: colors.textPrimary,
  },
  chipText: {
    ...typography.caption,
    color: colors.textPrimary,
  },
  chipSub: {
    ...typography.caption,
    color: colors.textTertiary,
  },
  chipTextSelected: {
    color: colors.surface,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  lineTotal: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  error: {
    ...typography.caption,
    color: colors.danger,
  },
  addLink: {
    marginBottom: spacing.xl,
  },
  save: {
    marginTop: spacing.sm,
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  },
  modalTitle: {
    ...typography.title,
    color: colors.textPrimary,
    marginBottom: spacing.lg,
  },
  modalCancel: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  cancelText: {
    ...typography.label,
    color: colors.textSecondary,
  },
  scanBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    marginBottom: spacing.lg,
  },
  scanLabel: {
    ...typography.label,
    color: colors.textSecondary,
  },
  scanActions: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  pasteInput: {
    ...typography.body,
    color: colors.textPrimary,
    backgroundColor: colors.background,
    borderRadius: radii.md,
    padding: spacing.md,
    minHeight: 130,
    marginBottom: spacing.lg,
  },
});
