import { describe, it, expect } from 'vitest';
import { createSSRApp, reactive } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { renderComponent } from './helpers/ssr';
import TagBatchDeleteModal from '../src/components/dialogs/TagBatchDeleteModal.vue';
import TagSettingsModal from '../src/components/dialogs/TagSettingsModal.vue';
import TagConfirmModal from '../src/components/dialogs/TagConfirmModal.vue';
import TagGroupModal from '../src/components/dialogs/TagGroupModal.vue';
import TagMergeModal from '../src/components/dialogs/TagMergeModal.vue';
import { DEFAULT_TAG_DELETE_CONFIG } from '../src/types/tag';
import { DEFAULT_COMPANION_CONFIG } from '../src/types/companion';

async function runSetup(component: any, props: Record<string, any>) {
  const emitted: Array<{ event: string; args: any[] }> = [];
  let bindings: any;
  const app = createSSRApp({
    setup() {
      bindings = (component as any).setup(props, {
        emit: (event: string, ...args: any[]) => emitted.push({ event, args }),
        expose: () => {},
      });
      return () => null;
    },
  });
  await renderToString(app, { modules: new Set() });
  return { bindings, emitted };
}

describe('核心弹窗组件行为与边界测试', () => {
  describe('TagBatchDeleteModal 批量删除弹窗', () => {
    function makeState(overrides: Record<string, any> = {}) {
      return reactive({
        visible: true,
        labels: ['C++', 'Vue'],
        impact: { blockCount: 2, docCount: 1, tagCount: 2, estimated: false },
        loadingImpact: false,
        executing: false,
        progressCurrent: 0,
        progressTotal: 2,
        currentLabel: '',
        minimized: false,
        detailsExpanded: true,
        loadingDetails: false,
        detailsLoaded: true,
        affectedGroups: [
          {
            rootId: 'doc-1',
            docTitle: '技术笔记',
            blocks: [
              {
                id: 'b1',
                rootId: 'doc-1',
                docTitle: '技术笔记',
                type: 'p',
                content: '学习 #C++# 与 <img onerror=alert(1)> #Vue#',
                markdown: '',
                isDocAttr: false,
                matchedTags: ['C++', 'Vue'],
              },
            ],
          },
        ],
        detailsTruncated: false,
        ...overrides,
      });
    }

    it('highlightTargetTags 安全转义 XSS 载荷并正确高亮含正则特殊字符的标签', async () => {
      const state = makeState();
      const { bindings } = await runSetup(TagBatchDeleteModal, {
        state,
        deleteModeDescription: '剥离 #',
        deleteMode: 'strip_hash',
      });

      const html = bindings.highlightTargetTags(
        '内容 <script>x</script> #C++# 与 #Vue#',
        ['C++', 'Vue'],
      );
      expect(html).not.toContain('<script>');
      expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
      expect(html).toContain('<span class="tm-delete-target-tag">#C++#</span>');
      expect(html).toContain('<span class="tm-delete-target-tag">#Vue#</span>');
    });

    it('折叠切换、跳转派发与执行期防遮罩关闭行为正确', async () => {
      const state = makeState();
      const { bindings, emitted } = await runSetup(TagBatchDeleteModal, {
        state,
        deleteModeDescription: '剥离 #',
        deleteMode: 'strip_hash',
      });

      expect(bindings.isDocCollapsed('doc-1')).toBe(false);
      bindings.toggleDocCollapse('doc-1');
      expect(bindings.isDocCollapsed('doc-1')).toBe(true);

      bindings.handleJump('doc-1', 'b1');
      expect(emitted.find(e => e.event === 'jump-block')?.args).toEqual(['doc-1', 'b1']);

      bindings.handleToggleDetails();
      expect(emitted.some(e => e.event === 'toggle-details')).toBe(true);

      // executing=true 时点击遮罩不可关闭
      state.executing = true;
      bindings.handleBackdropClick();
      expect(emitted.some(e => e.event === 'close')).toBe(false);

      state.executing = false;
      bindings.handleBackdropClick();
      expect(emitted.some(e => e.event === 'close')).toBe(true);
    });
  });

  describe('TagSettingsModal 偏好设置弹窗', () => {
    it('syncFromProps 回填、handleReset 还原默认值、handleSave 裁剪 replaceWith 并派发完整配置', async () => {
      const { bindings, emitted } = await runSetup(TagSettingsModal, {
        visible: true,
        config: { mode: 'replace_hash', replaceWith: '  *  ' },
        companionConfig: { ...DEFAULT_COMPANION_CONFIG, enabled: false, maxCount: 6 },
      });

      expect(bindings.deleteForm.mode).toBe('replace_hash');
      expect(bindings.companionForm.enabled).toBe(false);
      expect(bindings.companionForm.maxCount).toBe(6);

      bindings.handleSave();
      const savePayload = emitted.find(e => e.event === 'save')?.args[0];
      expect(savePayload.deleteConfig).toEqual({ mode: 'replace_hash', replaceWith: '*' });
      expect(savePayload.companionConfig.maxCount).toBe(6);

      bindings.handleReset();
      expect(bindings.deleteForm).toEqual(DEFAULT_TAG_DELETE_CONFIG);
      expect(bindings.companionForm).toEqual(DEFAULT_COMPANION_CONFIG);
    });
  });

  describe('TagConfirmModal 通用自绘确认对话框', () => {
    it('danger 模式渲染错误色强调按钮且点击确认触发 confirm 事件', async () => {
      const html = await renderComponent(TagConfirmModal, {
        visible: true,
        title: '删除标签组',
        message: '确认删除？',
        confirmText: '确认删除',
        danger: true,
      });
      expect(html).toContain('删除标签组');
      expect(html).toContain('确认删除');
      expect(html).toContain('--b3-theme-error');

      const { bindings, emitted } = await runSetup(TagConfirmModal, {
        visible: true,
        title: '确认',
        message: '提示',
      });
      bindings.handleConfirm();
      expect(emitted.some(e => e.event === 'confirm')).toBe(true);
    });
  });

  describe('TagGroupModal 标签组弹窗', () => {
    it('支持去重添加/移除标签、候选过滤，并按本地 name 校验保存与启用提交按钮', async () => {
      const state = reactive({
        visible: true,
        isEdit: false,
        name: '',
        color: '#4285F4',
        icon: '',
        tags: ['Vue'],
      });
      const allTags = [
        { name: 'Vue', label: 'Vue', count: 5, depth: 0 },
        { name: 'Vite', label: 'Vite', count: 3, depth: 0 },
        { name: 'TypeScript', label: 'TypeScript', count: 8, depth: 0 },
      ];

      const { bindings, emitted } = await runSetup(TagGroupModal, { state, allTags });

      // 候选自动排除已在组内的 Vue
      expect(bindings.filteredCandidateTags.value.map((t: any) => t.label)).toEqual(['Vite', 'TypeScript']);

      bindings.searchTagText.value = '#Vite#';
      bindings.addTypedTag();
      expect(bindings.tags.value).toEqual(['Vue', 'Vite']);
      expect(bindings.searchTagText.value).toBe('');

      // 重复添加忽略
      bindings.addTagToGroup(' #Vite# ');
      expect(bindings.tags.value).toEqual(['Vue', 'Vite']);

      // 空名称不触发 save
      bindings.name.value = '   ';
      bindings.handleSave();
      expect(emitted.some(e => e.event === 'save')).toBe(false);

      // 输入有效名称后保存成功且回传本地编辑数据
      bindings.name.value = '前端基建';
      bindings.handleSave();
      expect(emitted.find(e => e.event === 'save')?.args[0]).toEqual({
        name: '前端基建',
        tags: ['Vue', 'Vite'],
        color: '#4285F4',
        icon: '',
      });

      // 验证模板按钮 disabled 绑定的是本地 name 而非静态 props.state.name：
      // 当初始 state.name='' 但本地已填值（或 state.name 非空时置空本地 name），按钮状态应随本地 name 同步
      const htmlWithStateName = await renderComponent(TagGroupModal, {
        state: { visible: true, isEdit: true, name: '旧组名', tags: [] },
        allTags,
      });
      expect(htmlWithStateName).not.toContain('disabled=""');
    });

    it('TagGroupModal 模板保存按钮应绑定本地 name.trim() 而非 props.state.name.trim()', async () => {
      const fs = await import('node:fs');
      const path = await import('node:path');
      const sfc = fs.readFileSync(
        path.resolve(__dirname, '../src/components/dialogs/TagGroupModal.vue'),
        'utf-8',
      );
      expect(sfc).toContain(':disabled="!name.trim()"');
      expect(sfc).not.toContain(':disabled="!state.name.trim()"');
    });
  });

  describe('TagMergeModal 标签合并弹窗', () => {
    it('多源合并时按热度降序推荐默认目标，并回传 targetLabel 与 setAsAlias', async () => {
      const state = reactive({
        visible: true,
        sourceLabel: 'prompt',
        sourceLabels: ['prompt', 'Prompt', 'PROMPT'],
        targetLabel: '',
        setAsAlias: true,
        executing: false,
      });
      const allTags = [
        { name: 'prompt', label: 'prompt', count: 2, depth: 0 },
        { name: 'Prompt', label: 'Prompt', count: 15, depth: 0 },
        { name: 'PROMPT', label: 'PROMPT', count: 1, depth: 0 },
      ];

      const { bindings, emitted } = await runSetup(TagMergeModal, { state, allTags });
      expect(bindings.sortedSourceOptions.value).toEqual(['Prompt', 'prompt', 'PROMPT']);
      expect(bindings.targetLabel.value).toBe('Prompt');

      bindings.setAsAlias.value = false;
      bindings.handleConfirm();
      expect(emitted.find(e => e.event === 'confirm')?.args[0]).toEqual({
        targetLabel: 'Prompt',
        setAsAlias: false,
      });
    });
  });
});
