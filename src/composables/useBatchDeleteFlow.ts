import { ref } from 'vue';
import type { Ref } from 'vue';
import { showMessage } from 'siyuan';
import type {
  IFilterSelectionState,
  ITagBatchDeleteResult,
  ITagItem,
  ITagMatchedBlock,
} from '../types/tag';
import type { IBatchDeleteModalState } from '../types/ui';
import { TagApiClient } from '../services/TagApiClient';
import { TagDeletionService } from '../services/TagDeletionService';
import { copyTextToClipboard } from '../utils/clipboard';

/**
 * 批量/单条标签删除确认、影响统计懒加载与双链引用复制编排（自 App.vue 拆分）
 */
export function useBatchDeleteFlow(deps: {
  batchDeleteModal: Ref<IBatchDeleteModalState>;
  allTags: Ref<ITagItem[]>;
  activeFilter: Ref<IFilterSelectionState>;
  matchedBlocks: Ref<ITagMatchedBlock[]>;
  handleBatchRemoveTags: (
    labels: string[],
    onProgress?: (current: number, total: number, currentLabel: string) => void,
  ) => Promise<ITagBatchDeleteResult>;
  jumpToBlock: (rootId: string, blockId: string) => void;
  refreshAllData: () => Promise<void>;
}) {
  const {
    batchDeleteModal,
    allTags,
    activeFilter,
    matchedBlocks,
    handleBatchRemoveTags,
    jumpToBlock,
    refreshAllData,
  } = deps;

  let batchDeleteImpactSeq = 0;
  let batchDeleteDetailsSeq = 0;
  const copyingBatchDeleteRefs = ref(false);

  function handleTreeRemoveTag(label: string) {
    openBatchDeleteDialog([label]);
  }

  async function openBatchDeleteDialog(labels: string[]) {
    const uniqueLabels = TagDeletionService.normalizeUniqueLabels(labels);
    if (uniqueLabels.length === 0) return;

    const seq = ++batchDeleteImpactSeq;
    batchDeleteDetailsSeq++;
    Object.assign(batchDeleteModal.value, {
      visible: true,
      labels: uniqueLabels,
      impact: { blockCount: 0, docCount: 0, tagCount: uniqueLabels.length, estimated: false },
      loadingImpact: true,
      executing: false,
      progressCurrent: 0,
      progressTotal: uniqueLabels.length,
      currentLabel: '',
      minimized: false,
      detailsExpanded: false,
      loadingDetails: false,
      detailsLoaded: false,
      affectedGroups: [],
      detailsTruncated: false,
    });

    const impact = await TagDeletionService.queryDeleteImpact(uniqueLabels, allTags.value);
    if (seq === batchDeleteImpactSeq && batchDeleteModal.value.visible) {
      batchDeleteModal.value.impact = impact;
      batchDeleteModal.value.loadingImpact = false;
    }
  }

  async function toggleBatchDeleteDetails() {
    if (batchDeleteModal.value.loadingImpact) return;
    const canExpand = batchDeleteModal.value.impact.blockCount > 0 || batchDeleteModal.value.impact.docCount > 0;
    if (!canExpand) return;

    const nextExpanded = !batchDeleteModal.value.detailsExpanded;
    batchDeleteModal.value.detailsExpanded = nextExpanded;
    if (!nextExpanded || batchDeleteModal.value.detailsLoaded || batchDeleteModal.value.loadingDetails) {
      return;
    }

    const seq = ++batchDeleteDetailsSeq;
    const labels = [...batchDeleteModal.value.labels];
    batchDeleteModal.value.loadingDetails = true;
    try {
      const res = await TagDeletionService.queryAffectedBlocks(labels, TagApiClient, { limit: 2000 });
      if (seq === batchDeleteDetailsSeq && batchDeleteModal.value.visible) {
        batchDeleteModal.value.affectedGroups = res.groups;
        batchDeleteModal.value.detailsTruncated = res.truncated;
        batchDeleteModal.value.detailsLoaded = true;
      }
    } finally {
      if (seq === batchDeleteDetailsSeq) {
        batchDeleteModal.value.loadingDetails = false;
      }
    }
  }

  async function copyBatchDeleteRefs() {
    if (copyingBatchDeleteRefs.value || batchDeleteModal.value.loadingDetails) return;
    copyingBatchDeleteRefs.value = true;
    try {
      let groups = batchDeleteModal.value.affectedGroups || [];
      if (!batchDeleteModal.value.detailsLoaded || batchDeleteModal.value.detailsTruncated) {
        const fullRes = await TagDeletionService.queryAffectedBlocks(
          batchDeleteModal.value.labels,
          TagApiClient,
          { limit: 0 },
        );
        groups = fullRes.groups;
      }

      const markdown = TagDeletionService.formatBatchDeleteRefsMarkdown(groups);
      if (!markdown) {
        showMessage('暂无可复制的引用内容', 2500, 'info');
        return;
      }

      const copied = await copyTextToClipboard(markdown);
      if (copied) {
        const blockTotal = groups.reduce((sum, g) => sum + g.blocks.length, 0);
        showMessage(`已复制 ${blockTotal} 条引用（${groups.length} 篇文档）到剪贴板`, 3000, 'info');
      } else {
        showMessage('复制到剪贴板失败，请检查剪贴板权限', 3500, 'error');
      }
    } finally {
      copyingBatchDeleteRefs.value = false;
    }
  }

  function jumpFromBatchDelete(rootId: string, blockId: string) {
    batchDeleteModal.value.minimized = true;
    jumpToBlock(rootId, blockId);
  }

  function restoreBatchDeleteModal() {
    batchDeleteModal.value.minimized = false;
  }

  function closeBatchDeleteModal() {
    if (batchDeleteModal.value.executing) return;
    batchDeleteModal.value.visible = false;
    batchDeleteModal.value.minimized = false;
  }

  async function confirmBatchDelete() {
    const labels = [...batchDeleteModal.value.labels];
    if (labels.length === 0) return;

    batchDeleteModal.value.executing = true;
    batchDeleteModal.value.progressCurrent = 0;
    batchDeleteModal.value.progressTotal = labels.length;
    batchDeleteModal.value.currentLabel = labels[0] || '';

    try {
      const res = await handleBatchRemoveTags(labels, (current, total, currentLabel) => {
        batchDeleteModal.value.progressCurrent = current;
        batchDeleteModal.value.progressTotal = total;
        batchDeleteModal.value.currentLabel = currentLabel;
      });

      if (res.deletedTags.length > 0) {
        const delSet = new Set(res.deletedTags);
        activeFilter.value = {
          includeTags: activeFilter.value.includeTags.filter(t => !delSet.has(t)),
          optionalTags: (activeFilter.value.optionalTags || []).filter(t => !delSet.has(t)),
          excludeTags: activeFilter.value.excludeTags.filter(t => !delSet.has(t)),
        };
        if (
          activeFilter.value.includeTags.length === 0
          && (activeFilter.value.optionalTags?.length || 0) === 0
          && activeFilter.value.excludeTags.length === 0
        ) {
          matchedBlocks.value = [];
        }
      }

      batchDeleteModal.value.visible = false;
      batchDeleteModal.value.minimized = false;
      if (res.deletedTags.length > 0) {
        await refreshAllData();
      }
    } finally {
      batchDeleteModal.value.executing = false;
    }
  }

  return {
    copyingBatchDeleteRefs,
    handleTreeRemoveTag,
    openBatchDeleteDialog,
    toggleBatchDeleteDetails,
    copyBatchDeleteRefs,
    jumpFromBatchDelete,
    restoreBatchDeleteModal,
    closeBatchDeleteModal,
    confirmBatchDelete,
  };
}
