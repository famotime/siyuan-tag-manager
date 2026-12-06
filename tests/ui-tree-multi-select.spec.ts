import { describe, it, expect, vi, beforeEach } from 'vitest';
import { nextTick, ref } from 'vue';
import { useTreeMultiSelect } from '../src/composables/useTreeMultiSelect';
import type { ITagGroup, ITagItem } from '../src/types/tag';

describe('useTreeMultiSelect 全景树多选状态域', () => {
  const sampleTags: ITagItem[] = [
    { name: 'Vue', label: 'Tech/Vue', count: 5, depth: 1 },
    { name: 'TS', label: 'Tech/TS', count: 4, depth: 1 },
    { name: 'Notes', label: 'Notes', count: 3, depth: 0 },
  ];

  function setup(initialSelectedTags: string[] = []) {
    const allTags = ref<ITagItem[]>([...sampleTags]);
    const tagGroups = ref<ITagGroup[]>([
      { id: 'g1', name: '前端组', tags: ['Tech/Vue'], sortOrder: 0 },
    ]);
    const visibleLabels = ref<string[]>(['Tech', 'Tech/Vue', 'Tech/TS', 'Notes']);
    const saveCurrentPosition = vi.fn();
    const onBatchFilter = vi.fn();
    const onBatchRemove = vi.fn();
    const onBatchMerge = vi.fn();
    const onBatchAddToGroup = vi.fn();
    const onBatchCreateGroup = vi.fn();

    const ms = useTreeMultiSelect({
      allTags,
      tagGroups: () => tagGroups.value,
      getVisibleLabels: () => visibleLabels.value,
      saveCurrentPosition,
      onBatchFilter,
      onBatchRemove,
      onBatchMerge,
      onBatchAddToGroup,
      onBatchCreateGroup,
      initialSelectedTags,
    });

    return {
      allTags,
      tagGroups,
      visibleLabels,
      saveCurrentPosition,
      onBatchFilter,
      onBatchRemove,
      onBatchMerge,
      onBatchAddToGroup,
      onBatchCreateGroup,
      ...ms,
    };
  }

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('虚拟父节点全选与半选判定精确反映子孙真实标签选中比例', () => {
    const {
      multiSelectedTags,
      isVirtualNode,
      isNodeMultiChecked,
      isNodeMultiIndeterminate,
      selectNodeSubtree,
    } = setup(['Tech/Vue']);

    expect(isVirtualNode('Tech')).toBe(true);
    expect(isVirtualNode('Tech/Vue')).toBe(false);
    expect(isNodeMultiChecked('Tech')).toBe(false);
    expect(isNodeMultiIndeterminate('Tech')).toBe(true);

    selectNodeSubtree('Tech');
    expect(multiSelectedTags.value).toEqual(['Tech/Vue', 'Tech/TS']);
    expect(isNodeMultiChecked('Tech')).toBe(true);
    expect(isNodeMultiIndeterminate('Tech')).toBe(false);
  });

  it('handleUnifiedMultiSelect 支持 Shift 区间连选并展开区间内虚拟父节点', () => {
    const { multiSelectedTags, handleUnifiedMultiSelect, saveCurrentPosition } = setup();

    handleUnifiedMultiSelect('Tech/Vue');
    expect(multiSelectedTags.value).toEqual(['Tech/Vue']);
    expect(saveCurrentPosition).toHaveBeenCalledWith('Tech/Vue');

    handleUnifiedMultiSelect('Notes', { shiftKey: true } as MouseEvent);
    expect(multiSelectedTags.value).toEqual(['Tech/Vue', 'Tech/TS', 'Notes']);
  });

  it('selectAllVisibleMulti 展开可见虚拟父节点并全选所有可见真实标签', () => {
    const { multiSelectedTags, selectAllVisibleMulti, clearMultiSelection } = setup();

    selectAllVisibleMulti();
    expect(multiSelectedTags.value).toEqual(['Tech/Vue', 'Tech/TS', 'Notes']);

    clearMultiSelection();
    expect(multiSelectedTags.value).toEqual([]);
  });

  it('allTags 更新移除已删除标签时自动裁剪多选集合与组选择器状态', async () => {
    const { allTags, multiSelectedTags, groupPickerVisible } = setup(['Tech/Vue']);
    groupPickerVisible.value = true;

    allTags.value = [{ name: 'TS', label: 'Tech/TS', count: 4, depth: 1 }];
    await nextTick();

    expect(multiSelectedTags.value).toEqual([]);
    expect(groupPickerVisible.value).toBe(false);
  });

  it('toggleGroupPicker 计算视窗避让坐标并在各批量派发后自动关闭弹层', () => {
    const originalWindow = globalThis.window;
    (globalThis as any).window = { innerWidth: 400, innerHeight: 300 };
    try {
      const {
        groupPickerVisible,
        groupPickerPos,
        toggleGroupPicker,
        handleAddToExistingGroup,
        handleCreateGroupFromSelection,
        emitBatchFilter,
        emitBatchMerge,
        emitBatchRemove,
        onBatchAddToGroup,
        onBatchCreateGroup,
        onBatchFilter,
        onBatchMerge,
        onBatchRemove,
      } = setup(['Tech/Vue']);

      toggleGroupPicker({
        currentTarget: {
          getBoundingClientRect: () => ({ left: 320, right: 390, top: 250, bottom: 280 }),
        },
      } as any);

      expect(groupPickerVisible.value).toBe(true);
      // 超过右边界时自动左移避让
      expect(groupPickerPos.value.left).toBeLessThanOrEqual(400 - 210 - 8);
      // 超过下边界时向上翻转
      expect(groupPickerPos.value.top).toBeLessThan(250);

      handleAddToExistingGroup('g1');
      expect(onBatchAddToGroup).toHaveBeenCalledWith('g1', ['Tech/Vue']);
      expect(groupPickerVisible.value).toBe(false);

      groupPickerVisible.value = true;
      handleCreateGroupFromSelection();
      expect(onBatchCreateGroup).toHaveBeenCalledWith(['Tech/Vue']);
      expect(groupPickerVisible.value).toBe(false);

      emitBatchFilter();
      expect(onBatchFilter).toHaveBeenCalledWith(['Tech/Vue']);
      emitBatchMerge();
      expect(onBatchMerge).toHaveBeenCalledWith(['Tech/Vue']);
      emitBatchRemove();
      expect(onBatchRemove).toHaveBeenCalledWith(['Tech/Vue']);
    } finally {
      (globalThis as any).window = originalWindow;
    }
  });
});
