<template>
  <div v-if="state.visible" class="tm-modal-mask" @click.self="emit('close')">
    <div class="tm-modal-card">
      <div class="tm-modal-title">
        <SyLineIcon name="git-merge" :size="16" />
        <span>标签重构与合并</span>
      </div>
      <div class="tm-modal-body">
        <template v-if="resolvedSources.length <= 1">
          <p class="tm-modal-target">将源标签 <b>#{{ resolvedSources[0] || state.sourceLabel }}#</b> 合并到目标标签：</p>
        </template>
        <template v-else>
          <p class="tm-modal-target">
            将以下 <b>{{ resolvedSources.length }}</b> 个源标签合并到同一目标标签（点击胶囊可快速设为目标）：
          </p>
          <div class="tm-merge-source-pills">
            <button
              v-for="src in sortedSourceOptions"
              :key="src"
              type="button"
              class="tm-merge-source-pill"
              :class="{ 'is-target': targetLabel.trim() === src }"
              @click="targetLabel = src"
            >
              #{{ src }}#
            </button>
          </div>
        </template>
        <div class="tm-form-group">
          <label>目标规范化标签名称：</label>
          <input
            v-model="targetLabel"
            class="b3-text-field fn__block"
            placeholder="例如：Prompt 或 tech/python"
            @keydown.enter="handleConfirm"
          />
        </div>
        <div class="tm-form-checkbox">
          <label>
            <input v-model="setAsAlias" type="checkbox" />
            <span v-if="resolvedSources.length <= 1">
              合并后将原名 "{{ resolvedSources[0] || state.sourceLabel }}" 沉淀为别名
            </span>
            <span v-else>
              合并后将所有被吸收的源标签名沉淀为目标标签的别名
            </span>
          </label>
        </div>
      </div>
      <div class="tm-modal-footer">
        <button class="b3-button b3-button--cancel" @click="emit('close')">取消</button>
        <button class="b3-button b3-button--primary" :disabled="state.executing" @click="handleConfirm">
          {{ state.executing ? '正在合并中...' : '确认合并' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import SyLineIcon from '../SiyuanTheme/SyLineIcon.vue';
import type { ITagItem } from '../../types/tag';
import type { IMergeModalState } from '../../types/ui';

const props = withDefaults(
  defineProps<{
    state: IMergeModalState;
    allTags?: ITagItem[];
  }>(),
  {
    allTags: () => [],
  },
);

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'confirm', payload: { targetLabel: string; setAsAlias: boolean }): void;
}>();

const resolvedSources = computed(() => {
  if (props.state.sourceLabels && props.state.sourceLabels.length > 0) {
    return props.state.sourceLabels;
  }
  return props.state.sourceLabel ? [props.state.sourceLabel] : [];
});

const sortedSourceOptions = computed(() => {
  const countMap = new Map<string, number>();
  for (const t of props.allTags || []) {
    countMap.set(t.label, t.count ?? 0);
  }
  return [...resolvedSources.value].sort((a, b) => (countMap.get(b) ?? 0) - (countMap.get(a) ?? 0));
});

// 本地编辑态：不再直接突变 props.state，确认时经事件回传
const targetLabel = ref('');
const setAsAlias = ref(true);

watch(
  () => props.state.visible,
  (visible) => {
    if (visible) {
      if (props.state.targetLabel) {
        targetLabel.value = props.state.targetLabel;
      } else if (resolvedSources.value.length > 1) {
        targetLabel.value = sortedSourceOptions.value[0] || '';
      } else {
        targetLabel.value = '';
      }
      setAsAlias.value = props.state.setAsAlias;
    }
  },
  { immediate: true },
);

function handleConfirm() {
  emit('confirm', { targetLabel: targetLabel.value, setAsAlias: setAsAlias.value });
}
</script>
