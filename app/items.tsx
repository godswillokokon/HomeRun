import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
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
  listCategories,
  listItems,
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
      const [nextItems, nextCategories] = await withTimeout(
        Promise.all([listItems(user.uid), listCategories(user.uid)]),
        10000,
        'Load items',
      );
      setItems(nextItems);
      setCategories(nextCategories);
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
      await deleteItem(user.uid, deleteState.item.id, { mode: 'keep-names' });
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
      await deleteItem(user.uid, deleteState.item.id, {
        mode: 'merge-into',
        targetItemId,
      });
      setDeleteState(null);
      await reload();
    } catch {
      setError('Could not merge and delete.');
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

      {loading ? (
        <ActivityIndicator color={colors.textPrimary} style={styles.loader} />
      ) : (
        items.map((item) => (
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

      <Modal visible={editor != null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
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
          </View>
        </View>
      </Modal>

      <Modal visible={deleteState != null} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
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
          </View>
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
});
