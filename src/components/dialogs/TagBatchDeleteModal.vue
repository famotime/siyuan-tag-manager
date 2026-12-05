<template>
  <div v-if="state.visible" class="tm-modal-mask" @click.self="handleBackdropClick">
    <div class="tm-modal-card tm-batch-delete-modal">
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

        <!-- 精确影响范围统计 -->
        <div class="tm-batch-delete-impact">
          <div v-if="state.loadingImpact" class="tm-impact-loading">
            <SyLineIcon name="refresh-cw" :size="13" spin />
            <span>正在统计影响范围...</span>
          </div>
          <template v-else>
            <div class="tm-impact-row">
              <SyLineIcon name="info" :size="14" class="tm-impact-icon" />
              <span v-if="state.impact.blockCount > 0 || state.impact.docCount > 0">
                将影响 <strong>{{ state.impact.blockCount }}</strong> 个块 /
                <strong>{{ state.impact.docCount }}</strong> 篇文档
                <span v-if="state.impact.estimated" class="tm-impact-est">（估算）</span>
              </span>
              <span v-else>
                未命中正文或文档属性引用（仅清理侧面板记录 / 空标签）
              </span>
            </div>
          </template>
        </div>

        <!-- 当前删除策略与快照安全提醒 -->
        <div class="tm-batch-delete-mode" :class="{ 'is-remove-all': deleteMode === 'remove_all' }">
          <span>当前删除策略：<strong>{{ deleteModeDescription }}</strong></span>
          <span v-if="deleteMode === 'remove_all'" class="tm-mode-warn-hint">
            （将彻底抹除正文中的标签与文字，请谨慎确认）
          </span>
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
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import SyLineIcon from '../SiyuanTheme/SyLineIcon.vue';
import type { TTagDeleteMode } from '../../types/tag';
import type { IBatchDeleteModalState } from '../../types/ui';

const props = defineProps<{
  state: IBatchDeleteModalState;
  deleteModeDescription: string;
  deleteMode: TTagDeleteMode;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'confirm'): void;
}>();

const PREVIEW_LIMIT = 8;

const showAllLabels = ref(false);

watch(
  () => props.state.visible,
  (visible) => {
    if (visible) {
      showAllLabels.value = false;
    }
  },
);

const visiblePreviewLabels = computed(() => {
  if (showAllLabels.value || props.state.labels.length <= PREVIEW_LIMIT) {
    return props.state.labels;
  }
  return props.state.labels.slice(0, PREVIEW_LIMIT);
});

const progressPercent = computed(() => {
  const total = Math.max(1, props.state.progressTotal);
  return Math.min(100, Math.round((props.state.progressCurrent / total) * 100));
});

function handleBackdropClick() {
  if (!props.state.executing) {
    emit('close');
  }
}
</script>
