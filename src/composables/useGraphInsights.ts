import { computed, ref } from 'vue';
import type { Ref } from 'vue';
import { showMessage } from 'siyuan';
import type { IFilterSelectionState, ITagCombination } from '../types/tag';
import type { ITagGroupModalState, TabType } from '../types/ui';
import { DEFAULT_GROUP_COLOR } from '../styles/palette';
import { TagApiClient } from '../services/TagApiClient';
import { TagFilterEngine } from '../services/TagFilterEngine';
import { TagCooccurrenceService } from '../services/TagCooccurrenceService';
import type { ITagGraphData } from '../services/TagCooccurrenceService';
import { TagTimelineService } from '../services/TagTimelineService';
import type { ITagTimelineStats } from '../services/TagTimelineService';

/**
 * 关联洞察（共现图谱、生命周期时序、关联筛选与保存标签组）编排（自 App.vue 拆分）
 */
export function useGraphInsights(deps: {
  currentTab: Ref<TabType>;
  activeFilter: Ref<IFilterSelectionState>;
  selectedSmartViewId: Ref<string>;
  groupModal: Ref<ITagGroupModalState>;
  beginLoading: () => void;
  endLoading: () => void;
  runQuery: () => Promise<void> | void;
}) {
  const {
    currentTab,
    activeFilter,
    selectedSmartViewId,
    groupModal,
    beginLoading,
    endLoading,
    runQuery,
  } = deps;

  const graphData = ref<ITagGraphData>({ nodes: [], links: [] });
  const tagCombinations = ref<ITagCombination[]>([]);
  const selectedGraphTag = ref('');
  const associatedTags = ref<Array<{ label: string; weight: number; jaccard: number }>>([]);
  const timelineStats = ref<ITagTimelineStats | null>(null);

  const topLinks = computed(() => {
    return [...graphData.value.links]
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 15);
  });

  function updateAssociatedTags() {
    if (!selectedGraphTag.value) return;
    associatedTags.value = TagCooccurrenceService.findAssociatedTags(graphData.value, selectedGraphTag.value, 6);
  }

  async function loadGraphData() {
    beginLoading();
    try {
      const res = await TagCooccurrenceService.fetchCooccurrenceGraph(
        (url: string, data: any) => TagApiClient.request(url, data),
      );
      graphData.value = res.graph;
      tagCombinations.value = res.combinations || [];
      updateAssociatedTags();
    } catch (err: any) {
      showMessage(`加载共现关联失败: ${err.message || err}`, 4000, 'error');
    } finally {
      endLoading();
    }
  }

  async function loadTimelineStats(label: string) {
    try {
      const timestamps = await TagApiClient.fetchTagTimestamps(label);
      timelineStats.value = TagTimelineService.calculateTimelineStats(label, timestamps);
    } catch (err: any) {
      console.warn('获取时序统计失败', err);
    }
  }

  function onFocusTagChange() {
    updateAssociatedTags();
    loadTimelineStats(selectedGraphTag.value);
  }

  function viewTagNetwork(label: string) {
    selectedGraphTag.value = label;
    currentTab.value = 'graph';
    if (graphData.value.nodes.length === 0) {
      loadGraphData();
    } else {
      updateAssociatedTags();
    }
    loadTimelineStats(label);
  }

  function combineFilterWithAssociated(tags: string[] | string, tagB?: string) {
    const targetTags = Array.isArray(tags) ? tags : [tags, ...(tagB ? [tagB] : [])];
    currentTab.value = 'filter';
    selectedSmartViewId.value = '';
    activeFilter.value = TagFilterEngine.resetFilterWithTags(targetTags);
    runQuery();
  }

  function handleSaveAsGroup(tags: string[]) {
    const cleanTags = Array.from(new Set(tags.filter(Boolean)));
    groupModal.value = {
      visible: true,
      isEdit: false,
      groupId: undefined,
      name: cleanTags.join(' + '),
      color: DEFAULT_GROUP_COLOR,
      icon: '',
      tags: cleanTags,
    };
  }

  return {
    graphData,
    tagCombinations,
    selectedGraphTag,
    associatedTags,
    timelineStats,
    topLinks,
    loadGraphData,
    loadTimelineStats,
    onFocusTagChange,
    updateAssociatedTags,
    viewTagNetwork,
    combineFilterWithAssociated,
    handleSaveAsGroup,
  };
}
