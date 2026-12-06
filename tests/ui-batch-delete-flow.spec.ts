import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ref } from 'vue';
import { useBatchDeleteFlow } from '../src/composables/useBatchDeleteFlow';
import { TagDeletionService } from '../src/services/TagDeletionService';
import * as clipboardUtil from '../src/utils/clipboard';
import type { IBatchDeleteModalState } from '../src/types/ui';
import type { IFilterSelectionState, ITagItem, ITagMatchedBlock } from '../src/types/tag';

function makeBatchDeleteState(): IBatchDeleteModalState {
  return {
    visible: false,
    labels: [],
    impact: { blockCount: 0, docCount: 0, tagCount: 0, estimated: false },
    loadingImpact: false,
    executing: false,
    progressCurrent: 0,
    progressTotal: 0,
    currentLabel: '',
    minimized: false,
    detailsExpanded: false,
    loadingDetails: false,
    detailsLoaded: false,
    affectedGroups: [],
    detailsTruncated: false,
  };
}

describe('useBatchDeleteFlow 批量删除编排流', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function setup() {
    const batchDeleteModal = ref<IBatchDeleteModalState>(makeBatchDeleteState());
    const allTags = ref<ITagItem[]>([
      { name: 'A', label: 'A', count: 3, blockCount: 3, docCount: 2, depth: 0 },
      { name: 'B', label: 'B', count: 2, blockCount: 2, docCount: 1, depth: 0 },
    ]);
    const activeFilter = ref<IFilterSelectionState>({
      includeTags: ['A', 'Keep'],
      optionalTags: ['B'],
      excludeTags: ['A'],
    });
    const matchedBlocks = ref<ITagMatchedBlock[]>([
      { id: 'b1', rootId: 'r1', docTitle: 'Doc1', content: '#A#', markdown: '#A#', type: 'p', updated: '1', matchedTags: ['A'] },
    ]);
    const handleBatchRemoveTags = vi.fn().mockResolvedValue({
      success: true,
      affectedBlocks: 5,
      deletedTags: ['A', 'B'],
      errors: [],
    });
    const jumpToBlock = vi.fn();
    const refreshAllData = vi.fn().mockResolvedValue(undefined);

    const flow = useBatchDeleteFlow({
      batchDeleteModal,
      allTags,
      activeFilter,
      matchedBlocks,
      handleBatchRemoveTags,
      jumpToBlock,
      refreshAllData,
    });

    return {
      batchDeleteModal,
      activeFilter,
      matchedBlocks,
      handleBatchRemoveTags,
      jumpToBlock,
      refreshAllData,
      ...flow,
    };
  }

  it('openBatchDeleteDialog 对空输入不开启弹窗，并发打开时丢弃过期影响统计', async () => {
    const { batchDeleteModal, openBatchDeleteDialog } = setup();
    await openBatchDeleteDialog(['', ' ']);
    expect(batchDeleteModal.value.visible).toBe(false);

    const resolvers: Array<(val: any) => void> = [];
    vi.spyOn(TagDeletionService, 'queryDeleteImpact').mockImplementation(
      () => new Promise(resolve => resolvers.push(resolve)),
    );

    const first = openBatchDeleteDialog(['A']);
    const second = openBatchDeleteDialog(['B']);

    resolvers[1]({ blockCount: 2, docCount: 1, tagCount: 1, estimated: false });
    resolvers[0]({ blockCount: 99, docCount: 99, tagCount: 1, estimated: false });
    await Promise.all([first, second]);

    expect(batchDeleteModal.value.labels).toEqual(['B']);
    expect(batchDeleteModal.value.impact.blockCount).toBe(2);
    expect(batchDeleteModal.value.loadingImpact).toBe(false);
  });

  it('toggleBatchDeleteDetails 懒加载明细并在已加载时仅切换展开态', async () => {
    const { batchDeleteModal, toggleBatchDeleteDetails } = setup();
    batchDeleteModal.value.visible = true;
    batchDeleteModal.value.labels = ['A'];
    batchDeleteModal.value.impact = { blockCount: 1, docCount: 1, tagCount: 1, estimated: false };

    const querySpy = vi.spyOn(TagDeletionService, 'queryAffectedBlocks').mockResolvedValue({
      groups: [{
        rootId: 'r1',
        docTitle: '文档1',
        blocks: [{ id: 'b1', rootId: 'r1', docTitle: '文档1', type: 'p', content: '#A#', markdown: '#A#', isDocAttr: false, matchedTags: ['A'] }],
      }],
      totalBlocks: 1,
      truncated: false,
    });

    await toggleBatchDeleteDetails();
    expect(batchDeleteModal.value.detailsExpanded).toBe(true);
    expect(batchDeleteModal.value.detailsLoaded).toBe(true);
    expect(querySpy).toHaveBeenCalledTimes(1);

    // 收起后再次展开不再重查
    await toggleBatchDeleteDetails();
    expect(batchDeleteModal.value.detailsExpanded).toBe(false);
    await toggleBatchDeleteDetails();
    expect(batchDeleteModal.value.detailsExpanded).toBe(true);
    expect(querySpy).toHaveBeenCalledTimes(1);
  });

  it('copyBatchDeleteRefs 在结果被截断时拉取全量(limit=0)并写入剪贴板', async () => {
    const { batchDeleteModal, copyBatchDeleteRefs } = setup();
    batchDeleteModal.value.visible = true;
    batchDeleteModal.value.labels = ['A'];
    batchDeleteModal.value.detailsLoaded = true;
    batchDeleteModal.value.detailsTruncated = true;

    const querySpy = vi.spyOn(TagDeletionService, 'queryAffectedBlocks').mockResolvedValue({
      groups: [{
        rootId: 'r1',
        docTitle: '完整文档',
        blocks: [{ id: 'b9', rootId: 'r1', docTitle: '完整文档', type: 'p', content: 'hi #A#', markdown: 'hi #A#', isDocAttr: false, matchedTags: ['A'] }],
      }],
      totalBlocks: 1,
      truncated: false,
    });
    const copySpy = vi.spyOn(clipboardUtil, 'copyTextToClipboard').mockResolvedValue(true);

    await copyBatchDeleteRefs();

    expect(querySpy).toHaveBeenCalledWith(['A'], expect.anything(), { limit: 0 });
    expect(copySpy).toHaveBeenCalledWith(expect.stringContaining('((b9 "hi #A#"))'));
  });

  it('jumpFromBatchDelete 最小化弹窗并跳转；closeBatchDeleteModal 在执行期不可关闭', () => {
    const { batchDeleteModal, jumpFromBatchDelete, restoreBatchDeleteModal, closeBatchDeleteModal, jumpToBlock } = setup();
    batchDeleteModal.value.visible = true;

    jumpFromBatchDelete('r1', 'b1');
    expect(batchDeleteModal.value.minimized).toBe(true);
    expect(jumpToBlock).toHaveBeenCalledWith('r1', 'b1');

    restoreBatchDeleteModal();
    expect(batchDeleteModal.value.minimized).toBe(false);

    batchDeleteModal.value.executing = true;
    closeBatchDeleteModal();
    expect(batchDeleteModal.value.visible).toBe(true);

    batchDeleteModal.value.executing = false;
    closeBatchDeleteModal();
    expect(batchDeleteModal.value.visible).toBe(false);
  });

  it('confirmBatchDelete 清理 activeFilter 中已删除标签并更新进度与刷新全库', async () => {
    const { batchDeleteModal, activeFilter, matchedBlocks, handleBatchRemoveTags, refreshAllData, confirmBatchDelete } = setup();
    batchDeleteModal.value.visible = true;
    batchDeleteModal.value.labels = ['A', 'B'];

    handleBatchRemoveTags.mockImplementation(async (_labels, onProgress) => {
      onProgress?.(1, 2, 'A');
      onProgress?.(2, 2, 'B');
      return { success: true, affectedBlocks: 3, deletedTags: ['A', 'B'], errors: [] };
    });

    await confirmBatchDelete();

    expect(activeFilter.value).toEqual({
      includeTags: ['Keep'],
      optionalTags: [],
      excludeTags: [],
    });
    // Keep 仍保留在筛选池，故不清空 matchedBlocks；若全空则清空
    expect(matchedBlocks.value).toHaveLength(1);
    expect(batchDeleteModal.value.visible).toBe(false);
    expect(batchDeleteModal.value.executing).toBe(false);
    expect(refreshAllData).toHaveBeenCalledTimes(1);

    // 验证全部筛选均被删空时清空 matchedBlocks
    activeFilter.value = { includeTags: ['A'], optionalTags: [], excludeTags: [] };
    batchDeleteModal.value.labels = ['A'];
    await confirmBatchDelete();
    expect(matchedBlocks.value).toEqual([]);
  });
});
