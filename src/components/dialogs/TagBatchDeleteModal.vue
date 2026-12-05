<template>
  <div v-if="state.visible && !state.minimized" class="tm-modal-mask" @click.self="handleBackdropClick">
    <div class="tm-modal-card tm-batch-delete-modal" :class="{ 'is-expanded': state.detailsExpanded }">
      <div class="tm-modal-title tm-modal-title--danger">
        <SyLineIcon name="alert-triangle" :size="16" />
        <span>{{ state.labels.length > 1 ? `批量删除 ${state.labels.length} 个标签` : '删除标签确认' }}</span>
      </div>

      <div class="tm-modal-body">
        <!-- 待删除标签预览 -->
        <div class="tm-batch-delete-tags-wrap">
          <div class="tm-batch-delete-section-label">
            待清理标签（共 {{ state.labels.length }} 个）：
          </div>
          <div class="tm-batch-delete-pills">
            <span
              v-for="lbl in visiblePreviewLabels"
              :key="lbl"
              class="tm-batch-delete-pill"
              :title="`#${lbl}#`"
            >
              #{{ lbl }}#
            </span>
            <button
              v-if="state.labels.length > PREVIEW_LIMIT"
              type="button"
              class="tm-batch-delete-toggle"
              @click="showAllLabels = !showAllLabels"
            >
              {{ showAllLabels ? '收起' : `+${state.labels.length - PREVIEW_LIMIT} 展开全部` }}
            </button>
          </div>
        </div>

        <!-- 精确影响范围统计（有命中时支持点击展开按文档归类的块明细） -->
        <div
          class="tm-batch-delete-impact"
          :class="{ 'is-clickable': canExpandImpact, 'is-expanded': state.detailsExpanded }"
          :role="canExpandImpact ? 'button' : undefined"
          :tabindex="canExpandImpact ? 0 : undefined"
          :aria-expanded="canExpandImpact ? Boolean(state.detailsExpanded) : undefined"
          @click="handleToggleDetails"
          @keydown.enter.prevent="handleToggleDetails"
          @keydown.space.prevent="handleToggleDetails"
        >
          <div v-if="state.loadingImpact" class="tm-impact-loading">
            <SyLineIcon name="refresh-cw" :size="13" spin />
            <span>正在统计影响范围...</span>
          </div>
          <template v-else>
            <div class="tm-impact-row">
              <SyLineIcon name="info" :size="14" class="tm-impact-icon" />
              <span v-if="canExpandImpact" class="tm-impact-summary-text">
                将影响 <strong>{{ state.impact.blockCount }}</strong> 个块 /
                <strong>{{ state.impact.docCount }}</strong> 篇文档
                <span v-if="state.impact.estimated" class="tm-impact-est">（估算）</span>
              </span>
              <span v-else class="tm-impact-summary-text">
                未命中正文或文档属性引用（仅清理侧面板记录 / 空标签）
              </span>
              <span v-if="canExpandImpact" class="tm-impact-expand-hint">
                <span>{{ state.detailsExpanded ? '收起明细' : '查看明细' }}</span>
                <SyLineIcon :name="state.detailsExpanded ? 'chevron-down' : 'chevron-right'" :size="13" />
              </span>
            </div>
          </template>
        </div>

        <!-- 展开的按文档归类受影响块列表与批量复制工具栏 -->
        <div v-if="state.detailsExpanded && !state.loadingImpact && canExpandImpact" class="tm-impact-details-panel">
          <div class="tm-impact-details-toolbar">
            <span class="tm-impact-details-meta">
              <template v-if="state.loadingDetails">正在加载受影响块明细...</template>
              <template v-else>
                按文档归类（{{ affectedGroups.length }} 篇文档 / {{ totalLoadedBlocks }} 个块）
              </template>
            </span>
            <button
              type="button"
              class="tm-impact-copy-btn"
              :disabled="Boolean(state.loadingDetails) || Boolean(copyingRefs) || totalLoadedBlocks === 0"
              v-tooltip="'将按文档分组的思源双链引用列表复制到剪贴板'"
              @click="emit('copy-refs')"
            >
              <SyLineIcon :name="copyingRefs ? 'refresh-cw' : 'copy'" :size="12" :spin="Boolean(copyingRefs)" />
              <span>{{ copyingRefs ? '复制中...' : '复制全部引用' }}</span>
            </button>
          </div>

          <div v-if="state.loadingDetails" class="tm-impact-details-loading">
            <SyLineIcon name="refresh-cw" :size="14" spin />
            <span>正在检索受影响文档与块缩略内容...</span>
          </div>

          <div v-else-if="affectedGroups.length === 0" class="tm-impact-details-empty">
            未查询到可展示的块级引用明细。
          </div>

          <div v-else class="tm-impact-doc-list">
            <div v-for="group in visibleDocGroups" :key="group.rootId" class="tm-impact-doc-group">
              <div class="tm-impact-doc-header">
                <button
                  type="button"
                  class="tm-impact-doc-collapse"
                  :title="isDocCollapsed(group.rootId) ? '展开文档块' : '折叠文档块'"
                  @click.stop="toggleDocCollapse(group.rootId)"
                >
                  <SyLineIcon :name="isDocCollapsed(group.rootId) ? 'chevron-right' : 'chevron-down'" :size="12" />
                </button>
                <div
                  class="tm-impact-doc-jump"
                  role="button"
                  tabindex="0"
                  v-tooltip="'点击跳转至该文档（弹窗将收起至右下角）'"
                  @click="handleJump(group.rootId, group.blocks[0]?.id || group.rootId)"
                  @keydown.enter.prevent="handleJump(group.rootId, group.blocks[0]?.id || group.rootId)"
                >
                  <SyLineIcon name="file-text" :size="12" class="tm-impact-doc-icon" />
                  <span class="tm-impact-doc-title" :title="group.docTitle">{{ group.docTitle }}</span>
                  <span class="tm-doc-badge tm-doc-badge--count">{{ group.blocks.length }} 块</span>
                  <SyLineIcon name="external-link" :size="11" class="tm-impact-jump-icon" />
                </div>
              </div>

              <div v-if="!isDocCollapsed(group.rootId)" class="tm-impact-doc-blocks">
                <div
                  v-for="block in group.blocks"
                  :key="block.id"
                  class="tm-impact-block-item"
                  role="button"
                  tabindex="0"
                  v-tooltip="'点击定位跳转至该块（弹窗将收起至右下角）'"
                  @click="handleJump(block.rootId, block.id)"
                  @keydown.enter.prevent="handleJump(block.rootId, block.id)"
                >
                  <span v-if="block.isDocAttr" class="tm-doc-badge tm-impact-attr-badge">文档属性</span>
                  <span
                    class="tm-impact-block-snippet"
                    v-html="highlightTargetTags(getBlockDisplayText(block), state.labels)"
                  ></span>
                  <SyLineIcon name="external-link" :size="11" class="tm-impact-block-jump" />
                </div>
              </div>
            </div>

            <button
              v-if="renderedBlockCount < totalLoadedBlocks"
              type="button"
              class="tm-impact-load-more"
              @click="renderLimit += RENDER_STEP"
            >
              加载更多（已展示 {{ renderedBlockCount }} / {{ totalLoadedBlocks }} 个块）
            </button>

            <div v-if="state.detailsTruncated" class="tm-impact-truncated-note">
              列表最多预览前 {{ totalLoadedBlocks }} 个块；点击右上角「复制全部引用」仍可导出全量记录。
            </div>
          </div>
        </div>

        <!-- 当前删除策略与快照安全提醒 -->
        <div class="tm-batch-delete-mode" :class="{ 'is-remove-all': deleteMode === 'remove_all' }">
          <div class="tm-batch-delete-mode-text">
            <span>当前删除策略：<strong>{{ deleteModeDescription }}</strong></span>
            <span v-if="deleteMode === 'remove_all'" class="tm-mode-warn-hint">
              （将彻底抹除正文中的标签与文字，请谨慎确认）
            </span>
          </div>
          <button
            type="button"
            class="tm-icon-btn tm-batch-delete-settings-btn"
            :disabled="state.executing"
            v-tooltip="'前往标签删除偏好设置'"
            aria-label="前往标签删除偏好设置"
            @click="emit('open-settings')"
          >
            <SyLineIcon name="settings" :size="13" />
          </button>
        </div>

        <div
          v-if="state.labels.length > 1 || state.impact.blockCount > 0"
          class="tm-batch-delete-tip"
        >
          <SyLineIcon name="shield-check" :size="13" />
          <span>全库批量清理前，建议先确认已在思源「设置 → 导出 / 数据历史」留有最新数据快照。</span>
        </div>

        <!-- 执行进度条 -->
        <div v-if="state.executing" class="tm-batch-delete-progress">
          <div class="tm-progress-meta">
            <span>正在清理 ({{ state.progressCurrent }} / {{ Math.max(1, state.progressTotal) }})</span>
            <span v-if="state.currentLabel" class="tm-progress-label">#{{ state.currentLabel }}#</span>
          </div>
          <div class="tm-progress-track">
            <div class="tm-progress-fill" :style="{ width: `${progressPercent}%` }"></div>
          </div>
        </div>
      </div>

      <div class="tm-modal-footer">
        <button
          type="button"
          class="b3-button b3-button--cancel"
          :disabled="state.executing"
          @click="emit('close')"
        >
          取消
        </button>
        <button
          type="button"
          class="b3-button b3-button--primary tm-btn-confirm-danger"
          :disabled="state.executing || state.loadingImpact || state.labels.length === 0"
          @click="emit('confirm')"
        >
          {{
            state.executing
              ? '正在清理中...'
              : (state.labels.length > 1 ? `确认清理 (${state.labels.length})` : '确认删除')
          }}
        </button>
      </div>
    </div>
  </div>

  <!-- 跳转查看正文时收起为右下角非阻塞悬浮条 -->
  <div v-else-if="state.visible && state.minimized" class="tm-batch-delete-floating">
    <div class="tm-floating-info">
      <SyLineIcon name="alert-triangle" :size="14" class="tm-floating-warn-icon" />
      <span v-if="state.executing" class="tm-floating-text">
        正在清理 ({{ state.progressCurrent }}/{{ Math.max(1, state.progressTotal) }})
      </span>
      <span v-else class="tm-floating-text">
        待清理 <strong>{{ state.labels.length }}</strong> 个标签
      </span>
    </div>
    <div class="tm-floating-actions">
      <button
        type="button"
        class="b3-button b3-button--outline tm-floating-restore-btn"
        @click="emit('restore')"
      >
        <SyLineIcon name="maximize-2" :size="12" />
        <span>恢复弹窗</span>
      </button>
      <button
        type="button"
        class="b3-button b3-button--primary tm-btn-confirm-danger tm-floating-confirm-btn"
        :disabled="state.executing || state.loadingImpact || state.labels.length === 0"
        @click="emit('confirm')"
      >
        {{
          state.executing
            ? '清理中...'
            : (state.labels.length > 1 ? `确认清理 (${state.labels.length})` : '确认删除')
        }}
      </button>
      <button
        type="button"
        class="tm-icon-btn tm-floating-close-btn"
        :disabled="state.executing"
        title="取消删除"
        @click="emit('close')"
      >
        <SyLineIcon name="close" :size="13" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import SyLineIcon from '../SiyuanTheme/SyLineIcon.vue';
import { TagDeletionService } from '../../services/TagDeletionService';
import { stripTagHash } from '../../utils/tagText';
import type { ITagDeleteAffectedBlock, ITagDeleteAffectedDocGroup, TTagDeleteMode } from '../../types/tag';
import type { IBatchDeleteModalState } from '../../types/ui';

const props = defineProps<{
  state: IBatchDeleteModalState;
  deleteModeDescription: string;
  deleteMode: TTagDeleteMode;
  copyingRefs?: boolean;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'confirm'): void;
  (e: 'toggle-details'): void;
  (e: 'copy-refs'): void;
  (e: 'jump-block', rootId: string, blockId: string): void;
  (e: 'restore'): void;
  (e: 'open-settings'): void;
}>();

const PREVIEW_LIMIT = 8;
const RENDER_STEP = 100;

const showAllLabels = ref(false);
const collapsedDocIds = ref<Set<string>>(new Set());
const renderLimit = ref(RENDER_STEP);

watch(
  () => [props.state.visible, props.state.labels.join('\0')] as const,
  ([visible]) => {
    if (visible) {
      showAllLabels.value = false;
      collapsedDocIds.value = new Set();
      renderLimit.value = RENDER_STEP;
    }
  },
);

const visiblePreviewLabels = computed(() => {
  if (showAllLabels.value || props.state.labels.length <= PREVIEW_LIMIT) {
    return props.state.labels;
  }
  return props.state.labels.slice(0, PREVIEW_LIMIT);
});

const canExpandImpact = computed(() => {
  return !props.state.loadingImpact && (props.state.impact.blockCount > 0 || props.state.impact.docCount > 0);
});

const affectedGroups = computed<ITagDeleteAffectedDocGroup[]>(() => {
  return props.state.affectedGroups || [];
});

const totalLoadedBlocks = computed(() => {
  return affectedGroups.value.reduce((sum, g) => sum + g.blocks.length, 0);
});

const visibleDocGroups = computed<ITagDeleteAffectedDocGroup[]>(() => {
  const result: ITagDeleteAffectedDocGroup[] = [];
  let remaining = renderLimit.value;

  for (const group of affectedGroups.value) {
    if (remaining <= 0) break;
    if (group.blocks.length <= remaining) {
      result.push(group);
      remaining -= group.blocks.length;
    } else {
      result.push({
        ...group,
        blocks: group.blocks.slice(0, remaining),
      });
      remaining = 0;
    }
  }
  return result;
});

const renderedBlockCount = computed(() => {
  return visibleDocGroups.value.reduce((sum, g) => sum + g.blocks.length, 0);
});

const progressPercent = computed(() => {
  const total = Math.max(1, props.state.progressTotal);
  return Math.min(100, Math.round((props.state.progressCurrent / total) * 100));
});

function handleToggleDetails() {
  if (!canExpandImpact.value) return;
  emit('toggle-details');
}

function isDocCollapsed(rootId: string): boolean {
  return collapsedDocIds.value.has(rootId);
}

function toggleDocCollapse(rootId: string) {
  const next = new Set(collapsedDocIds.value);
  if (next.has(rootId)) {
    next.delete(rootId);
  } else {
    next.add(rootId);
  }
  collapsedDocIds.value = next;
}

function handleJump(rootId: string, blockId: string) {
  emit('jump-block', rootId, blockId);
}

function getBlockDisplayText(block: ITagDeleteAffectedBlock): string {
  if (block.isDocAttr) {
    const tags = (block.matchedTags || []).map(t => `#${t}#`).join(' ');
    return tags || `${block.docTitle}（文档属性）`;
  }
  return TagDeletionService.getBlockThumbnailText(block, props.state.labels);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function highlightTargetTags(text: string, targetLabels: string[]): string {
  if (!text) return '';
  const escaped = escapeHtml(text);
  const normalized = Array.from(new Set(
    (targetLabels || []).map(lbl => stripTagHash(lbl)).filter(Boolean),
  )).sort((a, b) => b.length - a.length);

  if (normalized.length === 0) {
    return escaped;
  }

  const pattern = normalized
    .map(lbl => `#${TagDeletionService.escapeRegex(escapeHtml(lbl))}#`)
    .join('|');
  const regex = new RegExp(`(${pattern})`, 'g');
  return escaped.replace(regex, '<span class="tm-delete-target-tag">$1</span>');
}

function handleBackdropClick() {
  if (!props.state.executing) {
    emit('close');
  }
}
</script>
