import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ref } from 'vue';
import { useGraphInsights } from '../src/composables/useGraphInsights';
import { TagCooccurrenceService } from '../src/services/TagCooccurrenceService';
import { TagTimelineService } from '../src/services/TagTimelineService';
import { TagApiClient } from '../src/services/TagApiClient';
import type { IFilterSelectionState } from '../src/types/tag';
import type { ITagGroupModalState, TabType } from '../src/types/ui';

describe('useGraphInsights 认知图谱与时序协调', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function setup() {
    const currentTab = ref<TabType>('tree');
    const activeFilter = ref<IFilterSelectionState>({ includeTags: [], optionalTags: [], excludeTags: [] });
    const selectedSmartViewId = ref('view-1');
    const groupModal = ref<ITagGroupModalState>({
      visible: false,
      isEdit: false,
      groupId: undefined,
      name: '',
      color: '',
      icon: '',
      tags: [],
    });
    const beginLoading = vi.fn();
    const endLoading = vi.fn();
    const runQuery = vi.fn();

    const insights = useGraphInsights({
      currentTab,
      activeFilter,
      selectedSmartViewId,
      groupModal,
      beginLoading,
      endLoading,
      runQuery,
    });

    return {
      currentTab,
      activeFilter,
      selectedSmartViewId,
      groupModal,
      beginLoading,
      endLoading,
      runQuery,
      ...insights,
    };
  }

  it('loadGraphData 加载共现图谱、计算 topLinks 并关联更新 associatedTags', async () => {
    const { graphData, tagCombinations, selectedGraphTag, associatedTags, topLinks, beginLoading, endLoading, loadGraphData } = setup();
    selectedGraphTag.value = 'Vue';

    vi.spyOn(TagCooccurrenceService, 'fetchCooccurrenceGraph').mockResolvedValue({
      graph: {
        nodes: [
          { id: 'Vue', label: 'Vue', count: 10 },
          { id: 'Vite', label: 'Vite', count: 8 },
        ],
        links: [{ source: 'Vue', target: 'Vite', weight: 5, jaccard: 0.5 }],
      },
      combinations: [{ tags: ['Vite', 'Vue'], count: 5 }],
    });

    await loadGraphData();

    expect(beginLoading).toHaveBeenCalledTimes(1);
    expect(endLoading).toHaveBeenCalledTimes(1);
    expect(graphData.value.nodes).toHaveLength(2);
    expect(tagCombinations.value).toHaveLength(1);
    expect(topLinks.value).toHaveLength(1);
    expect(associatedTags.value.map(t => t.label)).toEqual(['Vite']);
  });

  it('viewTagNetwork 切换至 graph Tab 并加载图谱与时序数据', async () => {
    const { currentTab, selectedGraphTag, timelineStats, viewTagNetwork } = setup();

    const fetchGraphSpy = vi.spyOn(TagCooccurrenceService, 'fetchCooccurrenceGraph').mockResolvedValue({
      graph: { nodes: [{ id: 'TS', label: 'TS', count: 4 }], links: [] },
      combinations: [],
    });
    const fetchTsSpy = vi.spyOn(TagApiClient, 'fetchTagTimestamps').mockResolvedValue(['20261201100000']);
    const calcSpy = vi.spyOn(TagTimelineService, 'calculateTimelineStats').mockReturnValue({
      label: 'TS',
      totalCount: 1,
      recent7Days: 1,
      recent30Days: 1,
      dailySeries: [],
      firstSeen: '2026-12-01',
      lastSeen: '2026-12-01',
    } as any);

    viewTagNetwork('TS');
    await Promise.resolve();
    await Promise.resolve();

    expect(currentTab.value).toBe('graph');
    expect(selectedGraphTag.value).toBe('TS');
    expect(fetchGraphSpy).toHaveBeenCalledTimes(1);
    expect(fetchTsSpy).toHaveBeenCalledWith('TS');
    expect(calcSpy).toHaveBeenCalled();
    expect(timelineStats.value?.totalCount).toBe(1);
  });

  it('combineFilterWithAssociated 切换到筛选 Tab 并触发查询；handleSaveAsGroup 去重并打开新建组弹窗', () => {
    const { currentTab, activeFilter, selectedSmartViewId, groupModal, runQuery, combineFilterWithAssociated, handleSaveAsGroup } = setup();

    combineFilterWithAssociated('Vue', 'Vite');
    expect(currentTab.value).toBe('filter');
    expect(selectedSmartViewId.value).toBe('');
    expect(activeFilter.value.includeTags).toEqual(['Vue', 'Vite']);
    expect(runQuery).toHaveBeenCalledTimes(1);

    handleSaveAsGroup(['Vue', 'Vite', 'Vue', '']);
    expect(groupModal.value.visible).toBe(true);
    expect(groupModal.value.isEdit).toBe(false);
    expect(groupModal.value.tags).toEqual(['Vue', 'Vite']);
    expect(groupModal.value.name).toBe('Vue + Vite');
  });
});
