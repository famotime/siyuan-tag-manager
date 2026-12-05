import { describe, expect, it } from 'vitest';
import { TagTreeService } from '../src/services/TagTreeService';
import type { ITagItem } from '../src/types/tag';

describe('TagTreeService 树形构建与检索服务测试', () => {
  it('能够将带斜杠的扁平标签正确转换为层级树，并聚合子树计数', () => {
    const flatTags: ITagItem[] = [
      { name: 'python', label: 'tech/backend/python', count: 10, depth: 0 },
      { name: 'go', label: 'tech/backend/go', count: 5, depth: 0 },
      { name: 'vue', label: 'tech/frontend/vue', count: 8, depth: 0 },
      { name: 'AI', label: 'AI', count: 25, depth: 0 },
    ];

    const tree = TagTreeService.buildTree(flatTags, 'count_desc');

    expect(tree.length).toBe(2); // AI 与 tech
    const techNode = tree.find(n => n.name === 'tech');
    expect(techNode).toBeDefined();
    expect(techNode?.count).toBe(23); // 10 + 5 + 8
    expect(techNode?.children?.length).toBe(2); // backend 与 frontend

    const backendNode = techNode?.children?.find(n => n.name === 'backend');
    expect(backendNode).toBeDefined();
    expect(backendNode?.children?.length).toBe(2); // python 与 go
  });

  it('支持置顶项优先排序', () => {
    const flatTags: ITagItem[] = [
      { name: 'A', label: 'A', count: 100, depth: 0 },
      { name: 'B', label: 'B', count: 1, depth: 0, metadata: { label: 'B', isPinned: true, updatedAt: 0 } },
    ];

    const tree = TagTreeService.buildTree(flatTags, 'count_desc');
    // 置顶项 B 即使 count 只有 1，也必须排在 A 前面
    expect(tree[0].name).toBe('B');
    expect(tree[1].name).toBe('A');
  });

  it('支持模糊关键字搜索并保留路径链路', () => {
    const flatTags: ITagItem[] = [
      { name: 'python', label: 'tech/backend/python', count: 10, depth: 0 },
      { name: 'vue', label: 'tech/frontend/vue', count: 8, depth: 0 },
      { name: 'AI', label: 'AI', count: 25, depth: 0 },
    ];

    const tree = TagTreeService.buildTree(flatTags);
    const filtered = TagTreeService.filterTree(tree, 'python');

    expect(filtered.length).toBe(1); // 仅匹配 tech 路径
    expect(filtered[0].name).toBe('tech');
    expect(filtered[0].children?.[0].name).toBe('backend');
    expect(filtered[0].children?.[0].children?.[0].name).toBe('python');
  });

  it('flattenTree 能够将嵌套树按前序遍历拍平并保留正确 depth', () => {
    const flatTags: ITagItem[] = [
      { name: 'python', label: 'tech/backend/python', count: 10, depth: 0 },
      { name: 'vue', label: 'tech/frontend/vue', count: 8, depth: 0 },
      { name: 'AI', label: 'AI', count: 25, depth: 0 },
    ];
    const tree = TagTreeService.buildTree(flatTags);
    const flattened = TagTreeService.flattenTree(tree);

    // AI (depth 0), tech (depth 0), backend (depth 1), python (depth 2), frontend (depth 1), vue (depth 2)
    expect(flattened.length).toBe(6);
    expect(flattened.find(n => n.label === 'tech')?.depth).toBe(0);
    expect(flattened.find(n => n.label === 'tech/backend')?.depth).toBe(1);
    expect(flattened.find(n => n.label === 'tech/backend/python')?.depth).toBe(2);
  });

  it('calculateReparentMoves 能够正确计算将标签拖入父标签的级联重构路径', () => {
    const allTags: ITagItem[] = [
      { name: 'backend', label: 'backend', count: 5, depth: 0 },
      { name: 'python', label: 'backend/python', count: 10, depth: 1 },
      { name: 'go', label: 'backend/go', count: 3, depth: 1 },
      { name: 'tech', label: 'tech', count: 2, depth: 0 },
    ];

    // 将 backend 拖入 tech 下
    const moves = TagTreeService.calculateReparentMoves('backend', 'tech', allTags);
    expect(moves).toEqual([
      { oldLabel: 'backend', newLabel: 'tech/backend' },
      { oldLabel: 'backend/python', newLabel: 'tech/backend/python' },
      { oldLabel: 'backend/go', newLabel: 'tech/backend/go' },
    ]);
  });

  it('calculateReparentMoves 能够正确计算将子标签拖拽到根节点提升为顶级标签', () => {
    const allTags: ITagItem[] = [
      { name: 'tech', label: 'tech', count: 20, depth: 0 },
      { name: 'frontend', label: 'tech/frontend', count: 10, depth: 1 },
      { name: 'vue', label: 'tech/frontend/vue', count: 8, depth: 2 },
    ];

    // 将 tech/frontend 拖到根节点 (targetParentLabel: null)
    const moves = TagTreeService.calculateReparentMoves('tech/frontend', null, allTags);
    expect(moves).toEqual([
      { oldLabel: 'tech/frontend', newLabel: 'frontend' },
      { oldLabel: 'tech/frontend/vue', newLabel: 'frontend/vue' },
    ]);
  });

  it('calculateReparentMoves 能够防御非法自环拖拽（拖到自身或子孙节点）', () => {
    const allTags: ITagItem[] = [
      { name: 'tech', label: 'tech', count: 10, depth: 0 },
      { name: 'frontend', label: 'tech/frontend', count: 5, depth: 1 },
    ];

    // 尝试将 tech 拖到自身
    expect(TagTreeService.calculateReparentMoves('tech', 'tech', allTags)).toEqual([]);
    // 尝试将 tech 拖到其子孙 tech/frontend
    expect(TagTreeService.calculateReparentMoves('tech', 'tech/frontend', allTags)).toEqual([]);
  });

  it('applyStagedRenames 能够为标签列表即时生成暂存预览状态', () => {
    const flatTags: ITagItem[] = [
      { name: 'vue', label: 'vue', count: 10, depth: 0 },
      { name: 'react', label: 'react', count: 8, depth: 0 },
    ];
    const staged = new Map<string, string>([
      ['vue', 'frontend/vue'],
    ]);

    const preview = TagTreeService.applyStagedRenames(flatTags, staged);
    const vueItem = preview.find(t => t.name === 'vue');
    expect(vueItem?.label).toBe('frontend/vue');
    expect(vueItem?.depth).toBe(1);

    const reactItem = preview.find(t => t.name === 'react');
    expect(reactItem?.label).toBe('react');
    expect(reactItem?.depth).toBe(0);
  });

  describe('标签全景浏览位置持久化保持测试', () => {
    it('能够正确保存与恢复全景树滚动位置及目标标签', () => {
      TagTreeService.resetScrollPosition();
      expect(TagTreeService.getSavedScrollPosition()).toEqual({
        scrollTop: 0,
        lastClickedTag: null,
      });

      // 模拟用户滚动到 320px 并点击了某个标签
      TagTreeService.saveScrollPosition(320, 'tech/backend/python');
      expect(TagTreeService.getSavedScrollPosition()).toEqual({
        scrollTop: 320,
        lastClickedTag: 'tech/backend/python',
      });

      // 仅更新滚动位置，保持上次点击的标签
      TagTreeService.saveScrollPosition(450);
      expect(TagTreeService.getSavedScrollPosition()).toEqual({
        scrollTop: 450,
        lastClickedTag: 'tech/backend/python',
      });

      // 重置恢复
      TagTreeService.resetScrollPosition();
      expect(TagTreeService.getSavedScrollPosition().scrollTop).toBe(0);
      expect(TagTreeService.getSavedScrollPosition().lastClickedTag).toBeNull();
    });
  });

  describe('多选管理节点联动与区间选择测试', () => {
    it('isVirtualParentNode 能够区分纯虚拟父节点与真实存在的父标签', () => {
      const allTags: ITagItem[] = [
        { name: 'frontend', label: 'tech/frontend', count: 5, depth: 1 },
        { name: 'backend', label: 'tech/backend', count: 3, depth: 1 },
        { name: 'design', label: 'design', count: 2, depth: 0 },
        { name: 'ui', label: 'design/ui', count: 4, depth: 1 },
      ];

      expect(TagTreeService.isVirtualParentNode('tech', allTags)).toBe(true);
      expect(TagTreeService.isVirtualParentNode('design', allTags)).toBe(false);
      expect(TagTreeService.isVirtualParentNode('tech/frontend', allTags)).toBe(false);
    });

    it('resolveToggleNodeSelection 点击真实父节点仅选中自身，点击纯虚拟父节点自动展开选中全部真实子标签', () => {
      const allTags: ITagItem[] = [
        { name: 'frontend', label: 'tech/frontend', count: 5, depth: 1 },
        { name: 'backend', label: 'tech/backend', count: 3, depth: 1 },
        { name: 'design', label: 'design', count: 2, depth: 0 },
        { name: 'ui', label: 'design/ui', count: 4, depth: 1 },
      ];

      // 真实父节点 design：仅选中自己
      const sel1 = TagTreeService.resolveToggleNodeSelection([], 'design', allTags);
      expect(sel1).toEqual(['design']);

      // 纯虚拟父节点 tech：自动选中其下全部真实子标签
      const sel2 = TagTreeService.resolveToggleNodeSelection([], 'tech', allTags);
      expect(sel2).toEqual(['tech/frontend', 'tech/backend']);

      // 再次点击虚拟父节点 tech（子标签已全选）：取消其下全部子标签
      const sel3 = TagTreeService.resolveToggleNodeSelection(sel2, 'tech', allTags);
      expect(sel3).toEqual([]);
    });

    it('resolveRangeSelection 支持 Shift 区间连选并自动将纯虚拟父节点解析为真实子标签', () => {
      const allTags: ITagItem[] = [
        { name: 'alpha', label: 'alpha', count: 1, depth: 0 },
        { name: 'sub1', label: 'virt/sub1', count: 2, depth: 1 },
        { name: 'omega', label: 'omega', count: 3, depth: 0 },
      ];
      const visibleLabels = ['alpha', 'virt', 'virt/sub1', 'omega'];

      const range = TagTreeService.resolveRangeSelection(visibleLabels, 'alpha', 'omega', allTags);
      expect(range).toEqual(['alpha', 'virt/sub1', 'omega']);
    });

    it('applyMultiSelect 统一处理 Ctrl/复选框切换与 Shift 区间连选且行为完全一致', () => {
      const allTags: ITagItem[] = [
        { name: 'a', label: 'a', count: 1, depth: 0 },
        { name: 'b', label: 'b', count: 1, depth: 0 },
        { name: 'c', label: 'c', count: 1, depth: 0 },
        { name: 'd', label: 'd', count: 1, depth: 0 },
      ];
      const visibleLabels = ['a', 'b', 'c', 'd'];

      // 1. 首次切换选中 b
      const s1 = TagTreeService.applyMultiSelect({
        currentSelected: [],
        anchorLabel: null,
        targetLabel: 'b',
        visibleLabels,
        allTags,
      });
      expect(s1).toEqual({ selected: ['b'], anchorLabel: 'b' });

      // 2. Shift 连选到 d（合并区间 b..d）
      const s2 = TagTreeService.applyMultiSelect({
        currentSelected: s1.selected,
        anchorLabel: s1.anchorLabel,
        targetLabel: 'd',
        visibleLabels,
        allTags,
        shiftKey: true,
      });
      expect(s2).toEqual({ selected: ['b', 'c', 'd'], anchorLabel: 'd' });

      // 3. 再次点击 c 取消勾选 c
      const s3 = TagTreeService.applyMultiSelect({
        currentSelected: s2.selected,
        anchorLabel: s2.anchorLabel,
        targetLabel: 'c',
        visibleLabels,
        allTags,
      });
      expect(s3).toEqual({ selected: ['b', 'd'], anchorLabel: 'c' });

      // 4. 首次无锚点时按 Shift 点击 a，等价于单选切换 a 并建立锚点
      const s4 = TagTreeService.applyMultiSelect({
        currentSelected: [],
        anchorLabel: null,
        targetLabel: 'a',
        visibleLabels,
        allTags,
        shiftKey: true,
      });
      expect(s4).toEqual({ selected: ['a'], anchorLabel: 'a' });
    });
  });
});
