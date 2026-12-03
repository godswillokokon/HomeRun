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
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@/auth/AuthContext';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { TextLink } from '@/components/TextLink';
import {
  createItem,
  deleteItem,
  dismissDuplicatePair,
  findDuplicatePairs,
  listCategories,
  listDuplicateDismissals,
  listItems,
  mergeItemFields,
  mergeItems,
  pairKey,
  suggestItemMatches,
  upsertItem,
} from '@/data';
import { withTimeout } from '@/lib/timeout';
import { useSync } from '@/sync';
import type { Category, Item } from '@/types/models';
import { colors, radii, spacing, typography } from '@/theme';

type EditorState =
  | { mode: 'create' }
  | { mode: 'edit'; item: Item }
  | null;

type DeleteState = {
  item: Item;
  step: 'choose' | 'merge';
} | null;

type MergeState = {
  first: Item;
  second: Item | null;
  keepId: string | null;
} | null;

function defaultSurvivor(a: Item, b: Item): Item {
  return (b.lastBoughtAt ?? -1) > (a.lastBoughtAt ?? -1) ? b : a;
}

export default function ItemsScreen() {
  const { user } = useAuth();
  const { refresh } = useSync();
  const [items, setItems] = useState<Item[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState>(null);
  const [deleteState, setDeleteState] = useState<DeleteState>(null);
  const [mergeState, setMergeState] = useState<MergeState>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  const [name, setName] = useState('');
  const [aliasesText, setAliasesText] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [isStaple, setIsStaple] = useState(false);
  const [acceptedMatchId, setAcceptedMatchId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!user?.uid) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      void refresh();
      const [nextItems, nextCategories, nextDismissed] = await withTimeout(
        Promise.all([
          listItems(user.uid),
          listCategories(user.uid),
          listDuplicateDismissals(user.uid),
        ]),
        10000,
        'Load items',
      );
      setItems(nextItems);
      setCategories(nextCategories);
      setDismissed(nextDismissed);
    } catch (e) {
      setError(`Could not load items: ${(e as Error).message}`);
      setItems([]);
      setCategories([]);
    } finally {
      setLoading(false);
    }
  }, [user?.uid, refresh]);

  useEffect(() => {
    reload();
  }, [reload]);

  const suggestions = useMemo(() => {
    if (editor?.mode !== 'create' || acceptedMatchId) {
      return [];
    }
    return suggestItemMatches(name, items);
  }, [editor, name, items, acceptedMatchId]);

  const mergeTargets = useMemo(() => {
    if (!deleteState) {
      return [];
    }
    return items.filter((item) => item.id !== deleteState.item.id);
  }, [items, deleteState]);

  const sortedItems = useMemo(
    () =>
      [...items].sort(
        (a, b) => b.createdAt - a.createdAt || a.name.localeCompare(b.name),
      ),
    [items],
  );

  const duplicatePairs = useMemo(
    () => findDuplicatePairs(items, { dismissed }),
    [items, dismissed],
  );

  const fusePreview = useMemo(() => {
    if (!mergeState?.second || !mergeState.keepId) {
      return null;
    }
    const survivor =
      mergeState.keepId === mergeState.first.id
        ? mergeState.first
        : mergeState.second;
    const loser =
      survivor.id === mergeState.first.id ? mergeState.second : mergeState.first;
    return { survivor, merged: mergeItemFields(survivor, loser, 0), loser };
  }, [mergeState]);

  function openCreate() {
    setName('');
    setAliasesText('');
    setCategoryId(categories[0]?.id ?? '');
    setIsStaple(false);
    setAcceptedMatchId(null);
    setEditor({ mode: 'create' });
  }

  function openEdit(item: Item) {
    setName(item.name);
    setAliasesText(item.aliases.join(', '));
    setCategoryId(item.categoryId);
    setIsStaple(item.isStaple);
    setAcceptedMatchId(null);
    setEditor({ mode: 'edit', item });
  }

  function parseAliases(value: string): string[] {
    return value
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
  }

  async function saveEditor() {
    if (!user?.uid || !editor) {
      return;
    }
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Name is required.');
      return;
    }
    const category = categories.find((entry) => entry.id === categoryId);
    if (!category) {
      setError('Pick a category.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      if (editor.mode === 'create') {
        if (acceptedMatchId) {
          const existing = items.find((item) => item.id === acceptedMatchId);
          if (existing) {
            setEditor(null);
            openEdit(existing);
            setBusy(false);
            return;
          }
        }
        await createItem(user.uid, {
          name: trimmed,
          categoryId: category.id,
          categoryName: category.name,
          isStaple,
          aliases: parseAliases(aliasesText),
        });
      } else {
        await upsertItem(user.uid, {
          ...editor.item,
          name: trimmed,
          aliases: parseAliases(aliasesText),
          categoryId: category.id,
          categoryName: category.name,
          isStaple,
        });
      }
      setEditor(null);
      await reload();
    } catch {
      setError('Could not save item.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmKeepNames() {
    if (!user?.uid || !deleteState) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await deleteItem(user.uid, deleteState.item.id);
      setDeleteState(null);
      await reload();
    } catch {
      setError('Could not delete item.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmMerge(targetItemId: string) {
    if (!user?.uid || !deleteState) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await mergeItems(user.uid, deleteState.item.id, targetItemId);
      setDeleteState(null);
      await reload();
    } catch (e) {
      setError(`Could not merge: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function notDuplicate(first: Item, second: Item) {
    if (!user?.uid) {
      return;
    }
    const key = pairKey(first.id, second.id);
    setDismissed((prev) => new Set(prev).add(key));
    try {
      await dismissDuplicatePair(user.uid, first.id, second.id);
    } catch (e) {
      setDismissed((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
      setError(`Could not save: ${(e as Error).message}`);
    }
  }

  function openMerge(first: Item, second: Item | null = null) {
    setMergeState({
      first,
      second,
      keepId: second ? defaultSurvivor(first, second).id : null,
    });
  }

  function pickMergeSecond(item: Item) {
    if (!mergeState) {
      return;
    }
    setMergeState({
      first: mergeState.first,
      second: item,
      keepId: defaultSurvivor(mergeState.first, item).id,
    });
  }

  async function confirmFuse() {
    if (!user?.uid || !mergeState?.second || !mergeState.keepId) {
      return;
    }
    const { first, second, keepId } = mergeState;
    const sourceId = keepId === first.id ? second.id : first.id;
    setBusy(true);
    setError(null);
    try {
      await mergeItems(user.uid, sourceId, keepId);
      setMergeState(null);
      await reload();
    } catch (e) {
      setError(`Could not merge: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={styles.header}>
        <TextLink label="Back" onPress={() => router.back()} tone="secondary" />
        <Text style={styles.title}>Items</Text>
        <TextLink
          label="Add"
          onPress={openCreate}
          style={categories.length === 0 ? styles.disabledLink : undefined}
        />
      </View>

      {categories.length === 0 ? (
        <Text style={styles.empty}>Create a category before adding items.</Text>
      ) : null}

      {!loading && duplicatePairs.length > 0 ? (
        <View style={styles.duplicateBox}>
          <Text style={styles.suggestLabel}>Possible duplicates</Text>
          {duplicatePairs.map((pair) => (
            <View key={`${pair.first.id}-${pair.second.id}`} style={styles.duplicateRow}>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>
                  {pair.first.name} · {pair.second.name}
                </Text>
                <Text style={styles.rowMeta}>
                  {pair.first.categoryName} · {pair.second.categoryName}
                </Text>
              </View>
              <View style={styles.rowActions}>
                <TextLink
                  label="Review"
                  onPress={() => openMerge(pair.first, pair.second)}
                />
                <TextLink
                  label="Not a duplicate"
                  tone="secondary"
                  onPress={() => notDuplicate(pair.first, pair.second)}
                />
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {loading ? (
        <ActivityIndicator color={colors.textPrimary} style={styles.loader} />
      ) : (
        sortedItems.map((item) => (
          <View key={item.id} style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{item.name}</Text>
              <Text style={styles.rowMeta}>
                {item.categoryName}
                {item.isStaple ? ' · Staple' : ''}
                {item.aliases.length > 0
                  ? ` · ${item.aliases.length} alias`
                  : ''}
              </Text>
            </View>
            <View style={styles.rowActions}>
              <TextLink label="Edit" onPress={() => openEdit(item)} />
              <TextLink label="Merge" onPress={() => openMerge(item)} />
              <TextLink
                label="Delete"
                tone="danger"
                onPress={() => setDeleteState({ item, step: 'choose' })}
              />
            </View>
          </View>
        ))
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {!loading ? (
        <View style={styles.bottomAdd}>
          <TextLink
            label="+ Add item"
            onPress={openCreate}
            style={categories.length === 0 ? styles.disabledLink : undefined}
          />
        </View>
      ) : null}

      <Modal visible={editor != null} animationType="slide" transparent>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={styles.modalCard}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.modalTitle}>
              {editor?.mode === 'edit' ? 'Edit item' : 'New item'}
            </Text>
            <TextField label="Name" value={name} onChangeText={setName} />

            {editor?.mode === 'create' && suggestions.length > 0 ? (
              <View style={styles.suggestBox}>
                <Text style={styles.suggestLabel}>Looks like</Text>
                {suggestions.map((match) => (
                  <Pressable
                    key={match.id}
                    style={styles.suggestRow}
                    onPress={() => {
                      setAcceptedMatchId(match.id);
                      setName(match.name);
                      setAliasesText(match.aliases.join(', '));
                      setCategoryId(match.categoryId);
                      setIsStaple(match.isStaple);
                    }}
                  >
                    <Text style={styles.rowTitle}>{match.name}</Text>
                    <Text style={styles.rowMeta}>{match.categoryName}</Text>
                  </Pressable>
                ))}
                {acceptedMatchId ? (
                  <TextLink
                    label="Clear match / create new"
                    onPress={() => setAcceptedMatchId(null)}
                    tone="secondary"
                  />
                ) : null}
              </View>
            ) : null}

            <TextField
              label="Aliases (comma separated)"
              value={aliasesText}
              onChangeText={setAliasesText}
            />

            <Text style={styles.fieldLabel}>Category</Text>
            <View style={styles.chipRow}>
              {categories.map((category) => {
                const selected = category.id === categoryId;
                return (
                  <Pressable
                    key={category.id}
                    onPress={() => setCategoryId(category.id)}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selected && styles.chipTextSelected,
                      ]}
                    >
                      {category.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.switchRow}>
              <Text style={styles.rowTitle}>Staple (show on estimate)</Text>
              <Switch
                value={isStaple}
                onValueChange={setIsStaple}
                trackColor={{ false: colors.borderStrong, true: colors.accent }}
              />
            </View>

            <PrimaryButton
              label={
                busy
                  ? 'Saving…'
                  : acceptedMatchId
                    ? 'Open matched item'
                    : 'Save'
              }
              onPress={saveEditor}
              disabled={busy}
            />
            <Pressable
              onPress={() => setEditor(null)}
              style={styles.modalCancel}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={deleteState != null} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <ScrollView
            style={styles.modalCard}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {deleteState?.step === 'choose' ? (
              <>
                <Text style={styles.modalTitle}>Delete item</Text>
                <Text style={styles.modalBody}>
                  Merge into another item first, or delete and keep names on past
                  receipts.
                </Text>
                <PrimaryButton
                  label="Merge into another item"
                  onPress={() =>
                    setDeleteState({
                      item: deleteState.item,
                      step: 'merge',
                    })
                  }
                  disabled={busy || mergeTargets.length === 0}
                  style={styles.modalAction}
                />
                <PrimaryButton
                  label={busy ? 'Deleting…' : 'Keep names & delete'}
                  onPress={confirmKeepNames}
                  disabled={busy}
                  style={styles.modalAction}
                />
                <Pressable
                  onPress={() => setDeleteState(null)}
                  style={styles.modalCancel}
                >
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={styles.modalTitle}>Merge into</Text>
                {mergeTargets.map((target) => (
                  <Pressable
                    key={target.id}
                    style={styles.targetRow}
                    onPress={() => confirmMerge(target.id)}
                    disabled={busy}
                  >
                    <Text style={styles.rowTitle}>{target.name}</Text>
                    <Text style={styles.rowMeta}>{target.categoryName}</Text>
                  </Pressable>
                ))}
                <Pressable
                  onPress={() =>
                    setDeleteState({
                      item: deleteState!.item,
                      step: 'choose',
                    })
                  }
                  style={styles.modalCancel}
                >
                  <Text style={styles.cancelText}>Back</Text>
                </Pressable>
              </>
            )}
          </ScrollView>
        </View>
      </Modal>
      <Modal visible={mergeState != null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <ScrollView
            style={styles.modalCard}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.modalTitle}>Merge items</Text>
            {mergeState && !mergeState.second ? (
              <>
                <Text style={styles.modalBody}>
                  Pick the item to merge {mergeState.first.name} with.
                </Text>
                {items
                  .filter((item) => item.id !== mergeState.first.id)
                  .map((item) => (
                    <Pressable
                      key={item.id}
                      style={styles.targetRow}
                      onPress={() => pickMergeSecond(item)}
                    >
                      <Text style={styles.rowTitle}>{item.name}</Text>
                      <Text style={styles.rowMeta}>{item.categoryName}</Text>
                    </Pressable>
                  ))}
                <Pressable
                  onPress={() => setMergeState(null)}
                  style={styles.modalCancel}
                >
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
              </>
            ) : null}

            {mergeState?.second && fusePreview ? (
              <>
                <Text style={styles.fieldLabel}>Keep which name?</Text>
                {[mergeState.first, mergeState.second].map((item) => {
                  const selected = mergeState.keepId === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() =>
                        setMergeState({ ...mergeState, keepId: item.id })
                      }
                      style={[
                        styles.mergeOption,
                        selected && styles.mergeOptionSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.rowTitle,
                          selected && styles.chipTextSelected,
                        ]}
                      >
                        {item.name}
                      </Text>
                      <Text
                        style={[
                          styles.rowMeta,
                          selected && styles.chipTextSelected,
                        ]}
                      >
                        {item.categoryName} · {item.priceHistory.length} price
                        {item.priceHistory.length === 1 ? '' : 's'}
                      </Text>
                    </Pressable>
                  );
                })}

                <View style={styles.previewBox}>
                  <Text style={styles.previewLabel}>Result</Text>
                  <Text style={styles.rowTitle}>{fusePreview.survivor.name}</Text>
                  <Text style={styles.rowMeta}>
                    Aliases:{' '}
                    {fusePreview.merged.aliases.length > 0
                      ? fusePreview.merged.aliases.join(', ')
                      : 'none'}
                  </Text>
                  <Text style={styles.rowMeta}>
                    Staple: {fusePreview.merged.isStaple ? 'yes' : 'no'} · Price
                    points: {fusePreview.merged.priceHistory.length}
                  </Text>
                  <Text style={styles.rowMeta}>
                    {fusePreview.loser.name} becomes an alias and its receipts
                    move to {fusePreview.survivor.name}.
                  </Text>
                </View>

                <PrimaryButton
                  label={busy ? 'Merging…' : 'Merge'}
                  onPress={confirmFuse}
                  disabled={busy}
                  style={styles.modalAction}
                />
                <TextLink
                  label="Change item"
                  tone="secondary"
                  onPress={() =>
                    setMergeState({
                      first: mergeState.first,
                      second: null,
                      keepId: null,
                    })
                  }
                />
                <Pressable
                  onPress={() => setMergeState(null)}
                  style={styles.modalCancel}
                >
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
              </>
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginBottom: spacing.xl,
    gap: spacing.sm,
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
  },
  loader: {
    marginTop: spacing.xl,
  },
  row: {
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  rowText: {
    gap: 2,
  },
  rowTitle: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  rowMeta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  rowActions: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  empty: {
    ...typography.caption,
    color: colors.textTertiary,
    marginBottom: spacing.lg,
  },
  error: {
    ...typography.caption,
    color: colors.danger,
    marginTop: spacing.lg,
  },
  disabledLink: {
    opacity: 0.4,
  },
  bottomAdd: {
    marginTop: spacing.xl,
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
  modalBody: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xl,
  },
  modalAction: {
    marginBottom: spacing.md,
  },
  modalCancel: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  cancelText: {
    ...typography.label,
    color: colors.textSecondary,
  },
  suggestBox: {
    marginBottom: spacing.lg,
    gap: spacing.sm,
  },
  suggestLabel: {
    ...typography.section,
    color: colors.textTertiary,
  },
  suggestRow: {
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  fieldLabel: {
    ...typography.label,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  chip: {
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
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
  chipTextSelected: {
    color: colors.surface,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xl,
  },
  targetRow: {
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  duplicateBox: {
    marginBottom: spacing.xl,
    gap: spacing.sm,
  },
  duplicateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  mergeOption: {
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
    padding: spacing.lg,
    marginBottom: spacing.sm,
    gap: 2,
  },
  mergeOptionSelected: {
    backgroundColor: colors.textPrimary,
    borderColor: colors.textPrimary,
  },
  previewBox: {
    backgroundColor: colors.background,
    borderRadius: radii.md,
    padding: spacing.lg,
    marginVertical: spacing.lg,
    gap: spacing.xs,
  },
  previewLabel: {
    ...typography.section,
    color: colors.textTertiary,
  },
});
