<template>
  <div v-if="visible" class="tm-modal-mask" @click.self="emit('close')">
    <div class="tm-modal-card tm-settings-modal-card">
      <div class="tm-modal-title">
        <SyLineIcon name="settings" :size="16" />
        <span>标签管家偏好设置</span>
      </div>

      <form class="tm-settings-form" @submit.prevent="handleSave">
        <div class="tm-modal-body tm-settings-body">
          <!-- 分区一：标签删除行为 -->
          <section class="tm-settings-section" aria-labelledby="tm-settings-delete-heading">
            <header class="tm-settings-section-header">
              <div class="tm-settings-section-heading">
                <SyLineIcon name="trash" :size="14" />
                <h3 id="tm-settings-delete-heading" class="tm-settings-section-title">标签删除行为</h3>
              </div>
            </header>

            <div class="tm-settings-section-body">
              <fieldset class="tm-settings-fieldset">
                <legend class="tm-settings-legend">
                  <span class="tm-settings-label-row">
                    <span>非文档级标签删除模式</span>
                    <button
                      type="button"
                      class="tm-info-tip"
                      v-tooltip="TOOLTIPS.deleteMode"
                      :aria-label="TOOLTIPS.deleteMode"
                    >
                      <SyLineIcon name="info" :size="13" />
                    </button>
                  </span>
                </legend>

                <div class="tm-radio-group">
                  <label
                    for="tm-delete-mode-strip"
                    class="tm-radio-label tm-radio-option"
                    :class="{ 'is-selected': deleteForm.mode === 'strip_hash' }"
                    v-tooltip="TOOLTIPS.modeStrip"
                  >
                    <input
                      id="tm-delete-mode-strip"
                      v-model="deleteForm.mode"
                      type="radio"
                      name="tag-delete-mode"
                      value="strip_hash"
                    />
                    <span class="tm-radio-option-title">#（仅剥离前后“#”，保持标签文字）</span>
                    <SyLineIcon name="info" :size="13" class="tm-radio-info-icon" />
                  </label>

                  <label
                    for="tm-delete-mode-remove"
                    class="tm-radio-label tm-radio-option"
                    :class="{ 'is-selected': deleteForm.mode === 'remove_all' }"
                    v-tooltip="TOOLTIPS.modeRemove"
                  >
                    <input
                      id="tm-delete-mode-remove"
                      v-model="deleteForm.mode"
                      type="radio"
                      name="tag-delete-mode"
                      value="remove_all"
                    />
                    <span class="tm-radio-option-title">#+标签文字（彻底删除标签及其文字）</span>
                    <SyLineIcon name="info" :size="13" class="tm-radio-info-icon" />
                  </label>

                  <label
                    for="tm-delete-mode-replace"
                    class="tm-radio-label tm-radio-option"
                    :class="{ 'is-selected': deleteForm.mode === 'replace_hash' }"
                    v-tooltip="TOOLTIPS.modeReplace"
                  >
                    <input
                      id="tm-delete-mode-replace"
                      v-model="deleteForm.mode"
                      type="radio"
                      name="tag-delete-mode"
                      value="replace_hash"
                    />
                    <span class="tm-radio-option-title">用...替代#（自定义文本替代前后“#”）</span>
                    <SyLineIcon name="info" :size="13" class="tm-radio-info-icon" />
                  </label>
                </div>
              </fieldset>

              <div class="tm-form-group tm-settings-inline-row">
                <div class="tm-setting-inline" :class="{ 'is-disabled': deleteForm.mode !== 'replace_hash' }">
                  <span class="tm-setting-label-wrap">
                    <label for="tm-replace-with-input">替代字符/文本</label>
                    <button
                      type="button"
                      class="tm-info-tip"
                      v-tooltip="TOOLTIPS.replaceWith"
                      :aria-label="TOOLTIPS.replaceWith"
                    >
                      <SyLineIcon name="info" :size="13" />
                    </button>
                  </span>
                  <input
                    id="tm-replace-with-input"
                    ref="replaceInputRef"
                    v-model="deleteForm.replaceWith"
                    type="text"
                    name="replaceWith"
                    class="b3-text-field fn__flex-1 tm-setting-inline-input"
                    :disabled="deleteForm.mode !== 'replace_hash'"
                    placeholder="例如 *、_（留空等同剥离“#”）"
                  />
                </div>
              </div>
            </div>
          </section>

          <!-- 分区二：伴生标签智能推荐 -->
          <section class="tm-settings-section" aria-labelledby="tm-settings-companion-heading">
            <header class="tm-settings-section-header">
              <div class="tm-settings-section-heading">
                <SyLineIcon name="sparkles" :size="14" />
                <h3 id="tm-settings-companion-heading" class="tm-settings-section-title">
                  <label for="tm-companion-enabled-switch" class="tm-settings-switch-title">伴生标签智能推荐</label>
                </h3>
                <button
                  type="button"
                  class="tm-info-tip"
                  v-tooltip="TOOLTIPS.companionEnabled"
                  :aria-label="TOOLTIPS.companionEnabled"
                >
                  <SyLineIcon name="info" :size="13" />
                </button>
              </div>
              <label
                for="tm-companion-enabled-switch"
                class="tm-switch-control"
                :class="{ 'is-enabled': companionForm.enabled }"
                v-tooltip="TOOLTIPS.companionEnabled"
              >
                <span class="tm-switch-state">{{ companionForm.enabled ? '已开启' : '已关闭' }}</span>
                <input
                  id="tm-companion-enabled-switch"
                  v-model="companionForm.enabled"
                  type="checkbox"
                  role="switch"
                  class="b3-switch fn__flex-center tm-native-b3-switch"
                  aria-label="启用伴生标签智能推荐"
                />
              </label>
            </header>

            <div v-if="companionForm.enabled" class="tm-settings-section-body tm-settings-section-body--divided">
              <fieldset class="tm-settings-fieldset">
                <legend class="tm-settings-legend">
                  <span class="tm-settings-label-row">
                    <span>触发模式</span>
                    <button
                      type="button"
                      class="tm-info-tip"
                      v-tooltip="TOOLTIPS.triggerMode"
                      :aria-label="TOOLTIPS.triggerMode"
                    >
                      <SyLineIcon name="info" :size="13" />
                    </button>
                  </span>
                </legend>

                <div class="tm-radio-group tm-radio-group--grid">
                  <label
                    for="tm-companion-trigger-dual"
                    class="tm-radio-label tm-radio-option"
                    :class="{ 'is-selected': companionForm.triggerMode === 'dual' }"
                    v-tooltip="TOOLTIPS.triggerDual"
                  >
                    <input
                      id="tm-companion-trigger-dual"
                      v-model="companionForm.triggerMode"
                      type="radio"
                      name="companion-trigger-mode"
                      value="dual"
                    />
                    <span class="tm-radio-option-title">双重触发</span>
                    <SyLineIcon name="info" :size="13" class="tm-radio-info-icon" />
                  </label>

                  <label
                    for="tm-companion-trigger-input"
                    class="tm-radio-label tm-radio-option"
                    :class="{ 'is-selected': companionForm.triggerMode === 'input_only' }"
                    v-tooltip="TOOLTIPS.triggerInputOnly"
                  >
                    <input
                      id="tm-companion-trigger-input"
                      v-model="companionForm.triggerMode"
                      type="radio"
                      name="companion-trigger-mode"
                      value="input_only"
                    />
                    <span class="tm-radio-option-title">仅输入态触发</span>
                    <SyLineIcon name="info" :size="13" class="tm-radio-info-icon" />
                  </label>
                </div>
              </fieldset>

              <div class="tm-form-group tm-settings-inline-row">
                <div class="tm-setting-inline">
                  <span class="tm-setting-label-wrap">
                    <label for="tm-companion-max-count">推荐数量上限</label>
                    <button
                      type="button"
                      class="tm-info-tip"
                      v-tooltip="TOOLTIPS.maxCount"
                      :aria-label="TOOLTIPS.maxCount"
                    >
                      <SyLineIcon name="info" :size="13" />
                    </button>
                  </span>
                  <select id="tm-companion-max-count" v-model.number="companionForm.maxCount" class="b3-select tm-setting-inline-select">
                    <option :value="3">3 条 (精炼)</option>
                    <option :value="4">4 条 (推荐)</option>
                    <option :value="5">5 条 (充裕)</option>
                    <option :value="6">6 条</option>
                    <option :value="8">8 条 (最多)</option>
                  </select>
                </div>
              </div>

              <div class="tm-form-group tm-settings-inline-row">
                <div class="tm-setting-inline">
                  <span class="tm-setting-label-wrap">
                    <label for="tm-companion-min-sim">最小亲密相似度</label>
                    <button
                      type="button"
                      class="tm-info-tip"
                      v-tooltip="TOOLTIPS.minSimilarity"
                      :aria-label="TOOLTIPS.minSimilarity"
                    >
                      <SyLineIcon name="info" :size="13" />
                    </button>
                  </span>
                  <select id="tm-companion-min-sim" v-model.number="companionForm.minSimilarity" class="b3-select tm-setting-inline-select">
                    <option :value="0.05">5% (默认宽松)</option>
                    <option :value="0.1">10% (弱相关)</option>
                    <option :value="0.15">15% (推荐平衡)</option>
                    <option :value="0.2">20% (适度精准)</option>
                    <option :value="0.3">30% (高频强关联)</option>
                    <option :value="0.4">40% (极高亲密度)</option>
                  </select>
                </div>
              </div>

              <div v-if="companionForm.triggerMode === 'dual'" class="tm-form-group tm-settings-inline-row">
                <div class="tm-setting-inline">
                  <span class="tm-setting-label-wrap">
                    <label for="tm-companion-hover-delay">光标停留防抖</label>
                    <button
                      type="button"
                      class="tm-info-tip"
                      v-tooltip="TOOLTIPS.hoverDelay"
                      :aria-label="TOOLTIPS.hoverDelay"
                    >
                      <SyLineIcon name="info" :size="13" />
                    </button>
                  </span>
                  <select id="tm-companion-hover-delay" v-model.number="companionForm.hoverDelayMs" class="b3-select tm-setting-inline-select">
                    <option :value="200">200 ms (敏捷)</option>
                    <option :value="300">300 ms (推荐平衡)</option>
                    <option :value="500">500 ms (平稳沉浸)</option>
                    <option :value="800">800 ms (深度静止)</option>
                  </select>
                </div>
              </div>
            </div>
          </section>
        </div>

        <div class="tm-modal-footer tm-settings-footer">
          <button type="button" class="b3-button b3-button--cancel" @click="handleReset">
            恢复默认
          </button>
          <div class="fn__flex-1" />
          <button type="button" class="b3-button b3-button--cancel" @click="emit('close')">
            取消
          </button>
          <button type="submit" class="b3-button b3-button--text" style="margin-left: 8px;">
            保存设置
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, reactive, ref, watch } from 'vue';
import type { ITagDeleteConfig } from '../../types/tag';
import { DEFAULT_TAG_DELETE_CONFIG } from '../../types/tag';
import type { ITagCompanionConfig } from '../../types/companion';
import { DEFAULT_COMPANION_CONFIG } from '../../types/companion';
import SyLineIcon from '../SiyuanTheme/SyLineIcon.vue';

interface Props {
  visible: boolean;
  config: ITagDeleteConfig;
  companionConfig?: ITagCompanionConfig;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'save', payload: { deleteConfig: ITagDeleteConfig; companionConfig: ITagCompanionConfig }): void;
}>();

const TOOLTIPS = {
  deleteMode: '设置在删除非文档级正文段落内标签时的默认处理行为（文档级标签将始终从文档属性中安全移除）。',
  modeStrip: '默认推荐：将正文中的 #待办# 剥离为普通文本 待办，保留原有段落文字。',
  modeRemove: '思源原生行为：彻底从段落中移除整个标签标记与文本内容。',
  modeReplace: '将标签前后的“#”统一替换为您指定的字符或文本，同时完整保留文字内容。',
  replaceWith: '当选择【用...替代#】时生效。例如输入 *，正文中的 #紧急# 将被替换为 *紧急*；留空则等同于仅剥离“#”。',
  companionEnabled: '在编辑器输入标签或聚焦标签时，自动显示高频伴生标签浮条。',
  triggerMode: '选择在编辑器中唤起伴生标签推荐浮条的交互时机。',
  triggerDual: '输入闭合 # 即时弹出，且光标移入已有标签停留后自动显示推荐。',
  triggerInputOnly: '仅在输入完闭合 # 时弹出，日常光标移动不打扰。',
  maxCount: '浮条最多同时展示的伴生标签候选胶囊数量。',
  minSimilarity: '过滤偶发共现的弱连接噪音（Jaccard 相似度），仅推荐高于该阈值的标签。',
  hoverDelay: '光标移入包含已有标签的段落块时，静止等待多久触发推荐。',
} as const;

const deleteForm = reactive<ITagDeleteConfig>({
  ...DEFAULT_TAG_DELETE_CONFIG,
});

const companionForm = reactive<ITagCompanionConfig>({
  ...DEFAULT_COMPANION_CONFIG,
});

const replaceInputRef = ref<HTMLInputElement | null>(null);

function syncFromProps() {
  Object.assign(deleteForm, DEFAULT_TAG_DELETE_CONFIG, props.config || {});
  Object.assign(companionForm, DEFAULT_COMPANION_CONFIG, props.companionConfig || {});
}

watch(
  () => [props.visible, props.config, props.companionConfig] as const,
  () => {
    syncFromProps();
  },
  { immediate: true, deep: true },
);

watch(
  () => deleteForm.mode,
  (mode, prevMode) => {
    if (props.visible && mode === 'replace_hash' && prevMode !== 'replace_hash') {
      nextTick(() => {
        replaceInputRef.value?.focus();
      });
    }
  },
);

function handleSave() {
  emit('save', {
    deleteConfig: {
      mode: deleteForm.mode,
      replaceWith: (deleteForm.replaceWith || '').trim(),
    },
    companionConfig: { ...companionForm },
  });
}

function handleReset() {
  Object.assign(deleteForm, DEFAULT_TAG_DELETE_CONFIG);
  Object.assign(companionForm, DEFAULT_COMPANION_CONFIG);
}
</script>

<style lang="scss" scoped>
.tm-settings-modal-card {
  width: 520px;
  max-width: 95vw;
  max-height: 88vh;
  display: flex;
  flex-direction: column;
}

.tm-settings-form {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  margin: 0;
}

.tm-settings-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-right: 2px;
}

.tm-settings-section {
  border: 1px solid var(--b3-border-color);
  border-radius: 8px;
  background: var(--b3-theme-surface-lighter, rgba(128, 128, 128, 0.03));
  overflow: hidden;
}

.tm-settings-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  background: var(--b3-theme-surface);
}

.tm-settings-section-heading {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: var(--b3-theme-on-surface);
}

.tm-settings-section-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--b3-theme-on-surface);
}

.tm-settings-switch-title {
  display: inline-block;
  margin: 0;
  font-size: inherit;
  font-weight: inherit;
  line-height: inherit;
  color: inherit;
  cursor: pointer;
}

.tm-switch-control {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 3px 6px;
  margin: -3px -6px;
  border-radius: 6px;
  cursor: pointer;
  user-select: none;
  flex-shrink: 0;
  transition: background-color 0.15s ease;

  &:hover {
    background: var(--b3-theme-surface-lighter, rgba(128, 128, 128, 0.08));
  }
}

.tm-switch-state {
  font-size: 11.5px;
  font-weight: 500;
  line-height: 1;
  color: var(--b3-theme-on-surface-light);
  transition: color 0.15s ease;
}

.tm-switch-control.is-enabled .tm-switch-state {
  color: var(--b3-theme-primary);
}

.tm-native-b3-switch {
  appearance: none;
  -webkit-appearance: none;

  &:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: 2px;
  }
}

.tm-settings-section-body {
  padding: 0 12px 12px 12px;
  background: var(--b3-theme-surface);
}

.tm-settings-section-body--divided {
  padding-top: 10px;
  border-top: 1px solid var(--b3-border-color);
}

.tm-settings-fieldset {
  border: none;
  margin: 0;
  padding: 0;
  min-width: 0;
}

.tm-settings-legend {
  padding: 0;
  margin-bottom: 8px;
  font-weight: 500;
  font-size: 12px;
  color: var(--b3-theme-on-surface-light);
}

.tm-settings-label-row {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.tm-info-tip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--b3-theme-on-surface-light);
  cursor: help;
  flex-shrink: 0;
  transition: color 0.15s ease, background-color 0.15s ease;

  &:hover,
  &:focus-visible {
    color: var(--b3-theme-primary);
    background: var(--tm-badge-primary-bg, rgba(26, 86, 219, 0.1));
  }

  &:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: 1px;
  }
}

.tm-radio-group--grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.tm-radio-option {
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid var(--b3-border-color);
  background: var(--b3-theme-background);
  transition: border-color 0.15s ease, background-color 0.15s ease;

  &:hover {
    border-color: var(--b3-theme-primary);
  }

  &.is-selected {
    border-color: var(--b3-theme-primary);
    background: var(--tm-badge-primary-bg, rgba(26, 86, 219, 0.08));
  }

  input[type='radio'] {
    width: 15px;
    height: 15px;
    margin: 0;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid var(--b3-theme-primary);
      outline-offset: 2px;
    }
  }
}

.tm-radio-option-title {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.4;
  color: var(--b3-theme-on-surface);
}

.tm-radio-info-icon {
  margin-left: auto;
  flex-shrink: 0;
  color: var(--b3-theme-on-surface-light);
  opacity: 0.75;
}

.tm-radio-option:hover .tm-radio-info-icon {
  color: var(--b3-theme-primary);
  opacity: 1;
}

.tm-settings-inline-row {
  margin: 10px 0 0 0;

  .tm-setting-inline.is-disabled label {
    color: var(--b3-theme-on-surface-light);
    opacity: 0.72;
  }
}

.tm-setting-label-wrap {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.tm-setting-inline-input {
  flex: 1;
  min-width: 0;
  width: 100%;

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: 1px;
  }
}

.tm-setting-inline-select {
  min-width: 156px;
}

.tm-settings-footer {
  flex-shrink: 0;
  padding-top: 4px;
}

@supports not (accent-color: auto) {
  .tm-radio-option {
    position: relative;

    input[type='radio'] {
      position: absolute;
      clip-path: inset(50%);
      overflow: hidden;
      width: 1px;
      height: 1px;
      margin: -1px;
      padding: 0;
      border: 0;
      white-space: nowrap;
    }

    .tm-radio-option-title {
      position: relative;
      padding-left: 22px;

      &::before {
        content: '';
        position: absolute;
        left: 0;
        top: 50%;
        transform: translateY(-50%);
        width: 14px;
        height: 14px;
        border-radius: 50%;
        border: 1.5px solid var(--b3-theme-on-surface-light);
        background: var(--b3-theme-surface);
        box-sizing: border-box;
        transition: border-color 0.15s ease;
      }

      &::after {
        content: '';
        position: absolute;
        left: 4px;
        top: 50%;
        transform: translateY(-50%) scale(0);
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: var(--b3-theme-primary);
        transition: transform 0.15s ease;
      }
    }

    input[type='radio']:checked + .tm-radio-option-title::before {
      border-color: var(--b3-theme-primary);
    }

    input[type='radio']:checked + .tm-radio-option-title::after {
      transform: translateY(-50%) scale(1);
    }

    input[type='radio']:focus-visible + .tm-radio-option-title::before {
      outline: 2px solid var(--b3-theme-primary);
      outline-offset: 2px;
    }
  }
}
</style>
