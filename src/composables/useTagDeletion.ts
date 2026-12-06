import type { Ref } from 'vue';
import { showMessage } from 'siyuan';
import type {
  ITagBatchDeleteResult,
  ITagDeleteConfig,
  ITagMetadata,
} from '../types/tag';
import { TagDeletionService } from '../services/TagDeletionService';
import { TagCompanionCache } from '../services/TagCompanionCache';

/**
 * 标签单条与批量删除子域（自 useTagData.ts 拆分）
 * 统一管理删除前后本地元数据/自定义标签状态清理、共现索引失效标记与配置持久化
 */
export function useTagDeletion(deps: {
  customTags: Ref<string[]>;
  metadataMap: Ref<Map<string, ITagMetadata>>;
  tagDeleteConfig: Ref<ITagDeleteConfig>;
  beginLoading: () => void;
  endLoading: () => void;
  persistConfig: (savedViewsList?: any[]) => Promise<void>;
}) {
  const {
    customTags,
    metadataMap,
    tagDeleteConfig,
    beginLoading,
    endLoading,
    persistConfig,
  } = deps;

  /**
   * 清理已删除标签在本地侧面板自定义标签与元数据中的残留记录
   */
  function cleanupDeletedTagsLocalState(labels: string[]) {
    if (!labels || labels.length === 0) return;
    const lowerSet = new Set(labels.map(l => l.toLowerCase()));
    customTags.value = customTags.value.filter(t => !lowerSet.has(t.toLowerCase()));
    for (const label of labels) {
      if (metadataMap.value.has(label)) {
        metadataMap.value.delete(label);
      }
    }
  }

  async function handleRemoveTag(label: string): Promise<boolean> {
    // 确认交互统一由调用层（App 的自绘确认模态）完成，此处专注执行删除
    beginLoading();
    try {
      cleanupDeletedTagsLocalState([label]);

      // 执行标签删除（非文档级按配置剥离/替换/删除，文档级更新属性）
      const result = await TagDeletionService.executeDeleteTag(label, tagDeleteConfig.value);

      await persistConfig();

      if (result.success) {
        // 标签已从全库移除：标记相关推荐共现索引待重建
        TagCompanionCache.markDirty();
      }
      if (result.errors.length > 0) {
        showMessage(`已删除标签 "${label}"，但有 ${result.errors.length} 处更新遇到异常`, 4000, 'error');
      } else if (result.affectedBlocks > 0) {
        showMessage(`已成功删除标签 "${label}"，处理了 ${result.affectedBlocks} 处标签引用`, 3000, 'info');
      } else {
        showMessage(`已成功删除标签 "${label}"`, 3000, 'info');
      }

      // 数据刷新统一由调用层（App.refreshAllData）收口，避免同一操作触发两遍全量拉取
      return result.success;
    } catch (err: any) {
      showMessage(`删除标签失败: ${err.message || err}`, 4000, 'error');
      return false;
    } finally {
      endLoading();
    }
  }

  /**
   * 批量删除多个标签，仅对成功清理的标签移除本地元数据/自定义标签残留
   */
  async function handleBatchRemoveTags(
    labels: string[],
    onProgress?: (current: number, total: number, currentLabel: string) => void,
  ): Promise<ITagBatchDeleteResult> {
    const cleanLabels = TagDeletionService.normalizeUniqueLabels(labels);
    if (cleanLabels.length === 0) {
      return { success: true, affectedBlocks: 0, deletedTags: [], errors: [] };
    }

    beginLoading();
    try {
      const res = await TagDeletionService.executeBatchDeleteTags(
        cleanLabels,
        tagDeleteConfig.value,
        onProgress,
      );

      if (res.deletedTags.length > 0) {
        cleanupDeletedTagsLocalState(res.deletedTags);
        await persistConfig();
        TagCompanionCache.markDirty();
      }

      if (res.errors.length > 0) {
        showMessage(
          `批量清理完成 ${res.deletedTags.length}/${cleanLabels.length} 个标签，另有 ${res.errors.length} 处遇到异常`,
          5000,
          'error',
        );
      } else if (res.affectedBlocks > 0) {
        showMessage(
          `已批量清理 ${res.deletedTags.length} 个标签，共处理 ${res.affectedBlocks} 处引用`,
          3500,
          'info',
        );
      } else {
        showMessage(`已批量清理 ${res.deletedTags.length} 个标签`, 3000, 'info');
      }

      return res;
    } catch (err: any) {
      const msg = err?.message || String(err);
      showMessage(`批量删除标签失败: ${msg}`, 4000, 'error');
      return {
        success: false,
        affectedBlocks: 0,
        deletedTags: [],
        errors: [msg],
      };
    } finally {
      endLoading();
    }
  }

  return {
    handleRemoveTag,
    handleBatchRemoveTags,
  };
}
