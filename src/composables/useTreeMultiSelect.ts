import { computed, ref, watch } from 'vue';
import type { Ref } from 'vue';
import type { ITagGroup, ITagItem } from '../types/tag';
import { TagTreeService } from '../services/TagTreeService';

/**
 * 全景树统一多选状态域（自 TagTreeView.vue 拆分）
 * 涵盖多选集合/锚点、虚拟父节点全选/半选计算、标签失效自动裁剪、
 * 加组弹框视窗避让定位与批量动作派发
 */
export function useTreeMultiSelect(deps: {
  allTags: Ref<ITagItem[]>;
  tagGroups: () => ITagGroup[];
  getVisibleLabels: () => string[];
  saveCurrentPosition: (label?: string) => void;
  onBatchFilter: (labels: string[]) => void;
  onBatchRemove: (labels: string[]) => void;
  onBatchMerge: (labels: string[]) => void;
  onBatchAddToGroup: (groupId: string, labels: string[]) => void;
  onBatchCreateGroup: (labels: string[]) => void;
  initialSelectedTags?: string[];
}) {
  const {
    allTags,
    tagGroups,
    getVisibleLabels,
    saveCurrentPosition,
    onBatchFilter,
    onBatchRemove,
    onBatchMerge,
    onBatchAddToGroup,
    onBatchCreateGroup,
    initialSelectedTags = [],
  } = deps;

  const multiSelectedTags = ref<string[]>([...initialSelectedTags]);
  const lastMultiAnchor = ref<string | null>(
    multiSelectedTags.value.length > 0 ? multiSelectedTags.value[multiSelectedTags.value.length - 1] : null,
  );
  const groupPickerVisible = ref(false);
  const groupPickerPos = ref<{ top: number; left: number }>({ top: 0, left: 0 });
  const multiSelectedSet = computed(() => new Set(multiSelectedTags.value));
  const isMultiSelectMode = computed(() => multiSelectedTags.value.length > 0);

  function clearMultiSelection() {
    multiSelectedTags.value = [];
    lastMultiAnchor.value = null;
    groupPickerVisible.value = false;
  }

  function toggleGroupPicker(event: MouseEvent) {
    if (groupPickerVisible.value) {
      groupPickerVisible.value = false;
      return;
    }
    const target = event.currentTarget as HTMLElement | null;
    if (target && typeof window !== 'undefined') {
      const rect = target.getBoundingClientRect();
      const popoverWidth = 210;
      const vw = window.innerWidth || 1024;
      const vh = window.innerHeight || 800;
      let left = rect.left;
      if (left + popoverWidth > vw - 8) {
        left = rect.right - popoverWidth;
      }
      left = Math.max(8, Math.min(left, vw - popoverWidth - 8));

      const estimatedHeight = Math.min(260, 74 + Math.max(1, tagGroups().length || 0) * 30);
      let top = rect.bottom + 4;
      if (top + estimatedHeight > vh - 8) {
        top = Math.max(8, rect.top - estimatedHeight - 4);
      }
      groupPickerPos.value = { top, left };
    }
    groupPickerVisible.value = true;
  }

  watch(
    allTags,
    (tags) => {
      if (multiSelectedTags.value.length === 0) return;
      const validSet = new Set(tags.map(t => t.label));
      const pruned = multiSelectedTags.value.filter(l => validSet.has(l));
      if (pruned.length !== multiSelectedTags.value.length) {
        multiSelectedTags.value = pruned;
        if (pruned.length === 0) {
          groupPickerVisible.value = false;
          lastMultiAnchor.value = null;
        }
      }
    },
  );

  function isVirtualNode(label: string): boolean {
    return TagTreeService.isVirtualParentNode(label, allTags.value);
  }

  function isNodeMultiChecked(label: string): boolean {
    if (isVirtualNode(label)) {
      const descendants = TagTreeService.collectDescendantRealLabels(label, allTags.value);
      return descendants.length > 0 && descendants.every(d => multiSelectedSet.value.has(d));
    }
    return multiSelectedSet.value.has(label);
  }

  function isNodeMultiIndeterminate(label: string): boolean {
    if (!isVirtualNode(label)) return false;
    const descendants = TagTreeService.collectDescendantRealLabels(label, allTags.value);
    if (descendants.length === 0) return false;
    const count = descendants.filter(d => multiSelectedSet.value.has(d)).length;
    return count > 0 && count < descendants.length;
  }

  function handleUnifiedMultiSelect(label: string, event?: MouseEvent) {
    saveCurrentPosition(label);
    const visibleLabels = getVisibleLabels();
    const next = TagTreeService.applyMultiSelect({
      currentSelected: multiSelectedTags.value,
      anchorLabel: lastMultiAnchor.value,
      targetLabel: label,
      visibleLabels,
      allTags: allTags.value,
      shiftKey: Boolean(event?.shiftKey),
    });
    multiSelectedTags.value = next.selected;
    lastMultiAnchor.value = next.anchorLabel;
    if (next.selected.length === 0) {
      groupPickerVisible.value = false;
    }
  }

  function selectNodeSubtree(parentLabel: string) {
    const descendants = TagTreeService.collectDescendantRealLabels(parentLabel, allTags.value);
    const merged = new Set(multiSelectedTags.value);
    for (const d of descendants) {
      merged.add(d);
    }
    multiSelectedTags.value = Array.from(merged);
    lastMultiAnchor.value = parentLabel;
  }

  function selectAllVisibleMulti() {
    const visibleLabels = getVisibleLabels();
    const next = new Set(multiSelectedTags.value);
    for (const lbl of visibleLabels) {
      if (isVirtualNode(lbl)) {
        for (const d of TagTreeService.collectDescendantRealLabels(lbl, allTags.value)) {
          next.add(d);
        }
      } else {
        next.add(lbl);
      }
    }
    multiSelectedTags.value = Array.from(next);
  }

  function emitBatchFilter() {
    if (multiSelectedTags.value.length === 0) return;
    groupPickerVisible.value = false;
    saveCurrentPosition();
    onBatchFilter([...multiSelectedTags.value]);
  }

  function emitBatchRemove() {
    if (multiSelectedTags.value.length === 0) return;
    groupPickerVisible.value = false;
    onBatchRemove([...multiSelectedTags.value]);
  }

  function emitBatchMerge() {
    if (multiSelectedTags.value.length === 0) return;
    groupPickerVisible.value = false;
    onBatchMerge([...multiSelectedTags.value]);
  }

  function handleAddToExistingGroup(groupId: string) {
    if (multiSelectedTags.value.length === 0) return;
    onBatchAddToGroup(groupId, [...multiSelectedTags.value]);
    groupPickerVisible.value = false;
  }

  function handleCreateGroupFromSelection() {
    if (multiSelectedTags.value.length === 0) return;
    groupPickerVisible.value = false;
    onBatchCreateGroup([...multiSelectedTags.value]);
  }

  return {
    multiSelectedTags,
    groupPickerVisible,
    groupPickerPos,
    isMultiSelectMode,
    clearMultiSelection,
    toggleGroupPicker,
    isVirtualNode,
    isNodeMultiChecked,
    isNodeMultiIndeterminate,
    handleUnifiedMultiSelect,
    selectNodeSubtree,
    selectAllVisibleMulti,
    emitBatchFilter,
    emitBatchRemove,
    emitBatchMerge,
    handleAddToExistingGroup,
    handleCreateGroupFromSelection,
  };
}
