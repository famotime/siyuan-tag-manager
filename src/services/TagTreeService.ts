import type { ITagItem } from '../types/tag';

export type TagSortMode = 'name_asc' | 'name_desc' | 'count_asc' | 'count_desc';

/**
 * 标签树形层级构建与检索服务
 */
export class TagTreeService {
  /**
   * 将扁平的标签列表按 "/" 路径构建为多叉树
   */
  public static buildTree(flatTags: ITagItem[], sortMode: TagSortMode = 'count_desc'): ITagItem[] {
    const rootNodes: ITagItem[] = [];

    for (const tag of flatTags) {
      const parts = tag.label.split('/');
      let currentLevel = rootNodes;
      let currentPath = '';

      for (let i = 0; i < parts.length; i++) {
        const partName = parts[i];
        currentPath = currentPath ? `${currentPath}/${partName}` : partName;
        const isLeaf = i === parts.length - 1;

        let existing = currentLevel.find(n => n.name === partName);
        if (!existing) {
          existing = {
            name: partName,
            label: currentPath,
            count: isLeaf ? tag.count : 0,
            blockCount: isLeaf ? (tag.blockCount ?? tag.count) : 0,
            docCount: isLeaf ? (tag.docCount ?? 0) : 0,
            depth: i,
            children: [],
            metadata: isLeaf ? tag.metadata : undefined,
          };
          currentLevel.push(existing);
        } else if (isLeaf) {
          existing.count = (existing.count || 0) + tag.count;
          existing.blockCount = (existing.blockCount ?? 0) + (tag.blockCount ?? tag.count);
          existing.docCount = Math.max(existing.docCount ?? 0, tag.docCount ?? 0);
          if (tag.metadata) {
            existing.metadata = { ...existing.metadata, ...tag.metadata };
          }
        }

        if (!existing.children) {
          existing.children = [];
        }
        currentLevel = existing.children;
      }
    }

    // 递归计算父节点的聚合计数，并对各层进行排序
    this.aggregateAndSortTree(rootNodes, sortMode);
    return rootNodes;
  }

  /**
   * 将多叉树按前序遍历拍平为带有准确 depth 的节点列表
   */
  public static flattenTree(nodes: ITagItem[]): ITagItem[] {
    const list: ITagItem[] = [];
    const traverse = (items: ITagItem[]) => {
      for (const item of items) {
        list.push(item);
        if (item.children && item.children.length > 0) {
          traverse(item.children);
        }
      }
    };
    traverse(nodes);
    return list;
  }

  /**
   * 根据暂存的重命名映射表，为标签列表生成前端预览态虚拟标签列表
   */
  public static applyStagedRenames(
    flatTags: ITagItem[],
    stagedRenames: Map<string, string>,
  ): ITagItem[] {
    if (!stagedRenames || stagedRenames.size === 0) {
      return flatTags;
    }
    return flatTags.map((tag) => {
      const newLabel = stagedRenames.get(tag.label);
      if (newLabel) {
        const parts = newLabel.split('/');
        return {
          ...tag,
          label: newLabel,
          name: parts[parts.length - 1],
          depth: Math.max(0, parts.length - 1),
        };
      }
      return tag;
    });
  }

  /**
   * 计算拖拽重构层级（Reparenting）所产生的重命名映射列表
   * @param sourceLabel 待移动的源标签全名（如 "tech/python" 或 "frontend"）
   * @param targetParentLabel 目标父标签全名（如 "dev"），为 null 时表示移动至根层级
   * @param allTags 全库标签列表（用于寻找所有需要级联迁移的下属子标签）
   */
  public static calculateReparentMoves(
    sourceLabel: string,
    targetParentLabel: string | null,
    allTags: ITagItem[],
  ): Array<{ oldLabel: string; newLabel: string }> {
    if (!sourceLabel) return [];
    const leafName = sourceLabel.split('/').pop() || sourceLabel;

    let targetBase = '';
    if (targetParentLabel === null) {
      // 移至顶级
      if (!sourceLabel.includes('/')) {
        // 本来就是顶级，无需变动
        return [];
      }
      targetBase = leafName;
    } else {
      // 目标不能是自身或自身的子孙节点
      if (targetParentLabel === sourceLabel || targetParentLabel.startsWith(`${sourceLabel}/`)) {
        return [];
      }
      targetBase = `${targetParentLabel}/${leafName}`;
      if (sourceLabel === targetBase) {
        return [];
      }
    }

    const moves: Array<{ oldLabel: string; newLabel: string }> = [
      { oldLabel: sourceLabel, newLabel: targetBase },
    ];

    // 级联处理所有以 `${sourceLabel}/` 开头的子孙标签
    const prefix = `${sourceLabel}/`;
    const descendantTags = allTags.filter(t => t.label.startsWith(prefix));
    const seen = new Set<string>([sourceLabel]);

    for (const d of descendantTags) {
      if (!seen.has(d.label)) {
        seen.add(d.label);
        const suffix = d.label.slice(sourceLabel.length);
        moves.push({ oldLabel: d.label, newLabel: `${targetBase}${suffix}` });
      }
    }

    return moves;
  }

  /**
   * 递归聚合计数并排序
   */
  private static aggregateAndSortTree(nodes: ITagItem[], sortMode: TagSortMode) {
    for (const node of nodes) {
      if (node.children && node.children.length > 0) {
        this.aggregateAndSortTree(node.children, sortMode);
        // 如果父节点本身没有单独的引用，或者为了呈现整棵子树热度，聚合子节点计数
        const childrenSum = node.children.reduce((acc, c) => acc + c.count, 0);
        node.count = Math.max(node.count, childrenSum);
        if (node.blockCount !== undefined) {
          const childrenBlocks = node.children.reduce((acc, c) => acc + (c.blockCount ?? c.count), 0);
          node.blockCount = Math.max(node.blockCount, childrenBlocks);
        }
        if (node.docCount !== undefined) {
          const childrenDocs = node.children.reduce((acc, c) => acc + (c.docCount ?? 0), 0);
          node.docCount = Math.max(node.docCount, childrenDocs);
        }
      }
    }
    this.sortNodes(nodes, sortMode);
  }

  /**
   * 针对单层节点执行排序
   */
  public static sortNodes(nodes: ITagItem[], sortMode: TagSortMode) {
    nodes.sort((a, b) => {
      // 优先置顶项排在前列
      const pinA = a.metadata?.isPinned ? 1 : 0;
      const pinB = b.metadata?.isPinned ? 1 : 0;
      if (pinA !== pinB) {
        return pinB - pinA;
      }

      switch (sortMode) {
        case 'count_desc':
          return b.count - a.count;
        case 'count_asc':
          return a.count - b.count;
        case 'name_desc':
          return b.name.localeCompare(a.name, 'zh-Hans-CN', { numeric: true, sensitivity: 'base' });
        case 'name_asc':
        default:
          return a.name.localeCompare(b.name, 'zh-Hans-CN', { numeric: true, sensitivity: 'base' });
      }
    });
  }

  /**
   * 模糊搜索过滤树形节点
   * 若子节点匹配，则保留并展开所有父节点
   */
  public static filterTree(nodes: ITagItem[], keyword: string): ITagItem[] {
    const kw = keyword.trim().toLowerCase();
    if (!kw) return nodes;

    const result: ITagItem[] = [];

    for (const node of nodes) {
      const selfMatch = node.name.toLowerCase().includes(kw)
        || node.label.toLowerCase().includes(kw)
        || (node.metadata?.aliases?.some(a => a.toLowerCase().includes(kw)) ?? false);

      let filteredChildren: ITagItem[] = [];
      if (node.children && node.children.length > 0) {
        filteredChildren = this.filterTree(node.children, keyword);
      }

      if (selfMatch || filteredChildren.length > 0) {
        result.push({
          ...node,
          children: filteredChildren,
        });
      }
    }

    return result;
  }

  /**
   * 记录最后一次全景树浏览的垂直滚动位置（像素）
   */
  public static lastScrollTop: number = 0;

  /**
   * 记录最后一次交互的目标标签
   */
  public static lastClickedTag: string | null = null;

  /**
   * 保存浏览位置及目标标签
   */
  public static saveScrollPosition(scrollTop: number, clickedTag?: string): void {
    if (scrollTop >= 0) {
      this.lastScrollTop = scrollTop;
    }
    if (clickedTag !== undefined) {
      this.lastClickedTag = clickedTag;
    }
  }

  /**
   * 获取持久化的全景树浏览位置与目标标签
   */
  public static getSavedScrollPosition(): { scrollTop: number; lastClickedTag: string | null } {
    return {
      scrollTop: this.lastScrollTop,
      lastClickedTag: this.lastClickedTag,
    };
  }

  /**
   * 重置全景树浏览位置记录（用于重置或测试）
   */
  public static resetScrollPosition(): void {
    this.lastScrollTop = 0;
    this.lastClickedTag = null;
  }

  /**
   * 判断节点是否为纯虚拟父节点（即本身未作为真实标签出现在 allTags 中，仅由子路径构造）
   */
  public static isVirtualParentNode(label: string, allTags: ITagItem[]): boolean {
    if (!label) return false;
    return !allTags.some(t => t.label === label);
  }

  /**
   * 收集指定父路径下的所有真实标签（含自身若真实存在 + 所有子孙真实标签）
   */
  public static collectDescendantRealLabels(parentLabel: string, allTags: ITagItem[]): string[] {
    if (!parentLabel) return [];
    const prefix = `${parentLabel}/`;
    const seen = new Set<string>();
    const result: string[] = [];
    for (const tag of allTags) {
      if ((tag.label === parentLabel || tag.label.startsWith(prefix)) && !seen.has(tag.label)) {
        seen.add(tag.label);
        result.push(tag.label);
      }
    }
    return result;
  }

  /**
   * 计算全景树中点击勾选框/多选行时的目标勾选集合：
   * - 真实标签节点：独立切换自身
   * - 纯虚拟父节点：自动展开切换其下所有真实子孙标签
   */
  public static resolveToggleNodeSelection(
    currentSelected: string[],
    nodeLabel: string,
    allTags: ITagItem[],
  ): string[] {
    if (!nodeLabel) return [...currentSelected];

    if (this.isVirtualParentNode(nodeLabel, allTags)) {
      const descendants = this.collectDescendantRealLabels(nodeLabel, allTags);
      if (descendants.length === 0) return [...currentSelected];
      const selectedSet = new Set(currentSelected);
      const allSelected = descendants.every(d => selectedSet.has(d));
      if (allSelected) {
        const descSet = new Set(descendants);
        return currentSelected.filter(l => !descSet.has(l));
      }
      const next = [...currentSelected];
      for (const d of descendants) {
        if (!selectedSet.has(d)) {
          selectedSet.add(d);
          next.push(d);
        }
      }
      return next;
    }

    const idx = currentSelected.indexOf(nodeLabel);
    if (idx >= 0) {
      return currentSelected.filter(l => l !== nodeLabel);
    }
    return [...currentSelected, nodeLabel];
  }

  /**
   * 计算 Shift + 点击区间连选的真实标签列表（自动将区间内的纯虚拟父节点解析为真实子标签）
   */
  public static resolveRangeSelection(
    visibleLabels: string[],
    anchorLabel: string,
    targetLabel: string,
    allTags: ITagItem[],
  ): string[] {
    const startIdx = visibleLabels.indexOf(anchorLabel);
    const endIdx = visibleLabels.indexOf(targetLabel);
    if (startIdx === -1 || endIdx === -1) {
      return this.resolveToggleNodeSelection([], targetLabel, allTags);
    }

    const [from, to] = startIdx <= endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
    const seen = new Set<string>();
    const result: string[] = [];

    for (let i = from; i <= to; i++) {
      const lbl = visibleLabels[i];
      if (this.isVirtualParentNode(lbl, allTags)) {
        for (const d of this.collectDescendantRealLabels(lbl, allTags)) {
          if (!seen.has(d)) {
            seen.add(d);
            result.push(d);
          }
        }
      } else if (!seen.has(lbl)) {
        seen.add(lbl);
        result.push(lbl);
      }
    }

    return result;
  }

  /**
   * 统一多选状态转移（复选框点击、Ctrl/Meta 点击、Shift 连选、多选态行点击共用）
   */
  public static applyMultiSelect(options: {
    currentSelected: string[];
    anchorLabel: string | null;
    targetLabel: string;
    visibleLabels: string[];
    allTags: ITagItem[];
    shiftKey?: boolean;
  }): { selected: string[]; anchorLabel: string | null } {
    const { currentSelected, anchorLabel, targetLabel, visibleLabels, allTags, shiftKey } = options;

    if (shiftKey && anchorLabel) {
      const rangeLabels = this.resolveRangeSelection(visibleLabels, anchorLabel, targetLabel, allTags);
      const merged = new Set(currentSelected);
      for (const r of rangeLabels) {
        merged.add(r);
      }
      const next = Array.from(merged);
      return {
        selected: next,
        anchorLabel: next.length === 0 ? null : targetLabel,
      };
    }

    const next = this.resolveToggleNodeSelection(currentSelected, targetLabel, allTags);
    return {
      selected: next,
      anchorLabel: next.length === 0 ? null : targetLabel,
    };
  }
}
