<template>
  <div v-if="visible" class="tm-modal-mask" @click.self="emit('close')">
    <div class="tm-modal-card" style="width: 520px; max-width: 95vw;">
      <div class="tm-modal-title">
        <SyLineIcon name="settings" :size="16" />
        <span>标签管家偏好设置</span>
      </div>

      <form @submit.prevent="handleSave">
        <div class="tm-modal-body">
          <!-- 标签删除行为配置 -->
          <div class="tm-form-group">
            <fieldset class="tm-settings-fieldset">
              <legend class="tm-settings-legend">非文档级标签删除模式</legend>
              <div class="tm-section-hint tm-settings-lead">
                设置在删除非文档级正文段落内标签时的默认处理行为（文档级标签将始终从文档属性中安全移除）。
              </div>

              <div class="tm-radio-group">
                <label
                  for="tm-delete-mode-strip"
                  class="tm-radio-label tm-radio-option"
                  :class="{ 'is-selected': form.mode === 'strip_hash' }"
                >
                  <input
                    id="tm-delete-mode-strip"
                    v-model="form.mode"
                    type="radio"
                    name="tag-delete-mode"
                    value="strip_hash"
                    aria-describedby="mode-desc-strip"
                  />
                  <span class="tm-radio-content">
                    <span class="tm-radio-option-title">#（仅剥离前后“#”，保持标签文字）</span>
                    <span id="mode-desc-strip" class="tm-radio-option-desc">
                      默认推荐：将正文中的 <code>#待办#</code> 剥离为普通文本 <code>待办</code>，保留原有段落文字。
                    </span>
                  </span>
                </label>

                <label
                  for="tm-delete-mode-remove"
                  class="tm-radio-label tm-radio-option"
                  :class="{ 'is-selected': form.mode === 'remove_all' }"
                >
                  <input
                    id="tm-delete-mode-remove"
                    v-model="form.mode"
                    type="radio"
                    name="tag-delete-mode"
                    value="remove_all"
                    aria-describedby="mode-desc-remove"
                  />
                  <span class="tm-radio-content">
                    <span class="tm-radio-option-title">#+标签文字（彻底删除标签及其文字）</span>
                    <span id="mode-desc-remove" class="tm-radio-option-desc">
                      思源原生行为：彻底从段落中移除整个标签标记与文本内容。
                    </span>
                  </span>
                </label>

                <label
                  for="tm-delete-mode-replace"
                  class="tm-radio-label tm-radio-option"
                  :class="{ 'is-selected': form.mode === 'replace_hash' }"
                >
                  <input
                    id="tm-delete-mode-replace"
                    v-model="form.mode"
                    type="radio"
                    name="tag-delete-mode"
                    value="replace_hash"
                    aria-describedby="mode-desc-replace"
                  />
                  <span class="tm-radio-content">
                    <span class="tm-radio-option-title">用...替代#（自定义文本替代前后“#”）</span>
                    <span id="mode-desc-replace" class="tm-radio-option-desc">
                      将标签前后的“#”统一替换为您指定的字符或文本，同时完整保留文字内容。
                    </span>
                  </span>
                </label>
              </div>
            </fieldset>
          </div>

          <!-- 自定义替换字符输入框 (仅在 replace_hash 模式下启用) -->
          <div class="tm-form-group tm-settings-replace-group">
            <div class="tm-setting-inline">
              <label for="tm-replace-with-input">替代字符/文本：</label>
              <input
                id="tm-replace-with-input"
                v-model="form.replaceWith"
                type="text"
                name="replaceWith"
                class="b3-text-field fn__flex-1 tm-setting-inline-input"
                :disabled="form.mode !== 'replace_hash'"
                aria-describedby="tm-replace-with-hint"
                placeholder="例如 *、_ 等，留空则等同于纯删除“#”"
              />
            </div>
            <div id="tm-replace-with-hint" class="tm-section-hint tm-settings-replace-hint">
              当选择【用...替代#】时生效。例如输入 <code>*</code>，正文中的 <code>#紧急#</code> 将被替换为 <code>*紧急*</code>。
            </div>
          </div>
        </div>

        <div class="tm-modal-footer">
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
import { reactive, watch } from 'vue';
import type { ITagDeleteConfig } from '../../types/tag';
import { DEFAULT_TAG_DELETE_CONFIG } from '../../types/tag';
import SyLineIcon from '../SiyuanTheme/SyLineIcon.vue';

interface Props {
  visible: boolean;
  config: ITagDeleteConfig;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'save', config: ITagDeleteConfig): void;
}>();

const form = reactive<ITagDeleteConfig>({
  ...DEFAULT_TAG_DELETE_CONFIG,
});

watch(
  () => props.config,
  (newVal) => {
    if (newVal) {
      Object.assign(form, newVal);
    }
  },
  { immediate: true, deep: true },
);

function handleSave() {
  emit('save', {
    mode: form.mode,
    replaceWith: (form.replaceWith || '').trim(),
  });
}

function handleReset() {
  Object.assign(form, DEFAULT_TAG_DELETE_CONFIG);
}
</script>

<style lang="scss" scoped>
.tm-settings-fieldset {
  border: none;
  margin: 0;
  padding: 0;
  min-width: 0;
}

.tm-settings-legend {
  padding: 0;
  margin-bottom: 6px;
  font-weight: 600;
  font-size: 13px;
  color: var(--b3-theme-on-surface);
}

.tm-settings-lead {
  margin-bottom: 10px;
  line-height: 1.45;
}

.tm-radio-option {
  gap: 10px;
  padding: 9px 11px;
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
    margin: 2px 0 0 0;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid var(--b3-theme-primary);
      outline-offset: 2px;
    }
  }
}

.tm-radio-content {
  display: block;
  flex: 1;
  min-width: 0;
}

.tm-radio-option-title {
  display: block;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--b3-theme-on-surface);
}

.tm-radio-option-desc {
  display: block;
  margin-top: 3px;
  font-size: 11.5px;
  font-weight: 400;
  line-height: 1.45;
  color: var(--b3-theme-on-surface-light);
}

.tm-settings-replace-group {
  margin-top: 14px;
  margin-bottom: 0;
}

.tm-setting-inline-input {
  flex: 1;
  min-width: 0;
  width: 100%;

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid var(--b3-theme-primary);
    outline-offset: 1px;
  }
}

.tm-settings-replace-hint {
  margin-top: 6px;
  margin-bottom: 0;
  line-height: 1.45;
}

.tm-modal-body code {
  padding: 1px 4px;
  border-radius: 3px;
  font-size: 0.92em;
  font-family: var(--b3-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  background: var(--tm-badge-neutral-bg, rgba(108, 117, 125, 0.12));
  color: var(--b3-theme-on-surface);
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

    .tm-radio-content {
      position: relative;
      padding-left: 22px;

      &::before {
        content: '';
        position: absolute;
        left: 0;
        top: 2px;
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
        top: 6px;
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: var(--b3-theme-primary);
        transform: scale(0);
        transition: transform 0.15s ease;
      }
    }

    input[type='radio']:checked + .tm-radio-content::before {
      border-color: var(--b3-theme-primary);
    }

    input[type='radio']:checked + .tm-radio-content::after {
      transform: scale(1);
    }

    input[type='radio']:focus-visible + .tm-radio-content::before {
      outline: 2px solid var(--b3-theme-primary);
      outline-offset: 2px;
    }
  }
}
</style>
