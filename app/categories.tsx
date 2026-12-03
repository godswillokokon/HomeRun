import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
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
  createCategory,
  deleteCategory,
  listCategories,
  mergeCategories,
  upsertCategory,
} from '@/data';
import { withTimeout } from '@/lib/timeout';
import { useSync } from '@/sync';
import type { Category } from '@/types/models';
import { colors, radii, spacing, typography } from '@/theme';

type EditorState =
  | { mode: 'create' }
  | { mode: 'edit'; category: Category }
  | null;

type DeleteState = {
  category: Category;
  step: 'choose' | 'reassign';
} | null;

export default function CategoriesScreen() {
  const { user } = useAuth();
  const { refresh } = useSync();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState>(null);
  const [deleteState, setDeleteState] = useState<DeleteState>(null);
  const [name, setName] = useState('');
  const [subLabel, setSubLabel] = useState('');
  const [mergeSource, setMergeSource] = useState<Category | null>(null);

  const reload = useCallback(async () => {
    if (!user?.uid) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      void refresh();
      setCategories(
        await withTimeout(listCategories(user.uid), 8000, 'Load categories'),
      );
    } catch (e) {
      setError(`Could not load categories: ${(e as Error).message}`);
      setCategories([]);
    } finally {
      setLoading(false);
    }
  }, [user?.uid, refresh]);

  useEffect(() => {
    reload();
  }, [reload]);

  const reassignTargets = useMemo(() => {
    if (!deleteState) {
      return [];
    }
    return categories.filter((c) => c.id !== deleteState.category.id);
  }, [categories, deleteState]);

  const duplicateNames = useMemo(() => {
    const counts = new Map<string, number>();
    for (const category of categories) {
      const key = category.name.trim().toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return categories
      .filter((category) => (counts.get(category.name.trim().toLowerCase()) ?? 0) > 1)
      .map((category) => category.name);
  }, [categories]);

  const mergeTargets = useMemo(() => {
    if (!mergeSource) {
      return [];
    }
    return categories.filter((c) => c.id !== mergeSource.id);
  }, [categories, mergeSource]);

  async function confirmMerge(targetId: string) {
    if (!user?.uid || !mergeSource) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await mergeCategories(user.uid, mergeSource.id, targetId);
      setMergeSource(null);
      await reload();
    } catch (e) {
      setError(`Could not merge: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  function openCreate() {
    setName('');
    setSubLabel('');
    setEditor({ mode: 'create' });
  }

  function openEdit(category: Category) {
    setName(category.name);
    setSubLabel(category.subLabel ?? '');
    setEditor({ mode: 'edit', category });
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

    setBusy(true);
    setError(null);
    try {
      if (editor.mode === 'create') {
        await createCategory(user.uid, {
          name: trimmed,
          subLabel: subLabel.trim() || null,
        });
      } else {
        await upsertCategory(user.uid, {
          ...editor.category,
          name: trimmed,
          subLabel: subLabel.trim() || null,
        });
      }
      setEditor(null);
      await reload();
    } catch {
      setError('Could not save category.');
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
      await deleteCategory(user.uid, deleteState.category.id, {
        mode: 'keep-names',
      });
      setDeleteState(null);
      await reload();
    } catch {
      setError('Could not delete category.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmReassign(targetCategoryId: string) {
    if (!user?.uid || !deleteState) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await deleteCategory(user.uid, deleteState.category.id, {
        mode: 'reassign',
        targetCategoryId,
      });
      setDeleteState(null);
      await reload();
    } catch {
      setError('Could not reassign and delete.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={styles.header}>
        <TextLink label="Back" onPress={() => router.back()} tone="secondary" />
        <Text style={styles.title}>Categories</Text>
        <TextLink label="Add" onPress={openCreate} />
      </View>

      {!loading && duplicateNames.length > 0 ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            Duplicate names: {Array.from(new Set(duplicateNames)).join(', ')}.
            Merge them so each category appears once.
          </Text>
        </View>
      ) : null}

      {loading ? (
        <ActivityIndicator color={colors.textPrimary} style={styles.loader} />
      ) : (
        categories.map((category) => (
          <View key={category.id} style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{category.name}</Text>
              {category.subLabel ? (
                <Text style={styles.rowMeta}>{category.subLabel}</Text>
              ) : null}
            </View>
            <View style={styles.rowActions}>
              <TextLink label="Edit" onPress={() => openEdit(category)} />
              <TextLink
                label="Merge"
                tone="secondary"
                onPress={() => setMergeSource(category)}
              />
              <TextLink
                label="Delete"
                tone="danger"
                onPress={() =>
                  setDeleteState({ category, step: 'choose' })
                }
              />
            </View>
          </View>
        ))
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {!loading ? (
        <View style={styles.bottomAdd}>
          <TextLink label="+ Add category" onPress={openCreate} />
        </View>
      ) : null}

      <Modal visible={editor != null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editor?.mode === 'edit' ? 'Edit category' : 'New category'}
            </Text>
            <TextField label="Name" value={name} onChangeText={setName} />
            <TextField
              label="Sub-label (optional)"
              value={subLabel}
              onChangeText={setSubLabel}
            />
            <PrimaryButton
              label={busy ? 'Saving…' : 'Save'}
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
                <Text style={styles.modalTitle}>Delete category</Text>
                <Text style={styles.modalBody}>
                  {deleteState.category.name}: reassign items first, or delete
                  and keep names on existing records.
                </Text>
                <PrimaryButton
                  label="Reassign items"
                  onPress={() =>
                    setDeleteState({
                      category: deleteState.category,
                      step: 'reassign',
                    })
                  }
                  disabled={busy || reassignTargets.length === 0}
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
                <Text style={styles.modalTitle}>Reassign to</Text>
                {reassignTargets.map((target) => (
                  <Pressable
                    key={target.id}
                    style={styles.targetRow}
                    onPress={() => confirmReassign(target.id)}
                    disabled={busy}
                  >
                    <Text style={styles.rowTitle}>{target.name}</Text>
                  </Pressable>
                ))}
                <Pressable
                  onPress={() =>
                    setDeleteState({
                      category: deleteState!.category,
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

      <Modal visible={mergeSource != null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <ScrollView
            style={styles.modalCard}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.modalTitle}>Merge into</Text>
            <Text style={styles.modalBody}>
              Items, receipt lines and the estimate on {mergeSource?.name} move
              to the category you pick, then {mergeSource?.name} is removed.
            </Text>
            {mergeTargets.map((target) => (
              <Pressable
                key={target.id}
                style={styles.targetRow}
                onPress={() => confirmMerge(target.id)}
                disabled={busy}
              >
                <Text style={styles.rowTitle}>{target.name}</Text>
                {target.subLabel ? (
                  <Text style={styles.rowMeta}>{target.subLabel}</Text>
                ) : null}
              </Pressable>
            ))}
            <Pressable
              onPress={() => setMergeSource(null)}
              style={styles.modalCancel}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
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
  error: {
    ...typography.caption,
    color: colors.danger,
    marginTop: spacing.lg,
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
  targetRow: {
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
});
