
import type { ITagDeleteAffectedDocGroup, ITagDeleteImpact } from './tag';

export type TabType = 'tree' | 'filter' | 'graph' | 'hygiene';

export interface IRowMenuState {
  visible: boolean;
  label: string;
  top: number;
  left: number;
}

export interface IStyleModalState {
  visible: boolean;
  label: string;
  presetId: string;
  backgroundColor: string;
  textColor: string;
  darkBackgroundColor: string;
  darkTextColor: string;
  icon: string;
  aliasesText: string;
}

export interface ISaveViewModalState {
  visible: boolean;
  title: string;
}

export interface ITagGroupModalState {
  visible: boolean;
  isEdit: boolean;
  groupId?: string;
  name: string;
  color?: string;
  icon?: string;
  tags: string[];
}

export interface IBatchDocItem {
  id: string;
  title: string;
  isSubDoc?: boolean;
}

export interface IBatchModalState {
  visible: boolean;
  docIdsText: string;
  tagsText: string;
  targetDocs?: IBatchDocItem[];
  executing: boolean;
  includeSubDocs?: boolean;
}

export interface IMergeModalState {
  visible: boolean;
  sourceLabel: string;
  /** 批量合并场景下的多源标签列表（未传时回退单源 sourceLabel） */
  sourceLabels?: string[];
  targetLabel: string;
  setAsAlias: boolean;
  executing: boolean;
}

export interface IBatchDeleteModalState {
  visible: boolean;
  labels: string[];
  impact: ITagDeleteImpact;
  loadingImpact: boolean;
  executing: boolean;
  progressCurrent: number;
  progressTotal: number;
  currentLabel: string;
  /** 跳转查看正文时收起为角落非阻塞悬浮条 */
  minimized?: boolean;
  /** 是否展开受影响块明细 */
  detailsExpanded?: boolean;
  /** 是否正在加载受影响块明细 */
  loadingDetails?: boolean;
  /** 是否已完成过一次受影响块明细加载 */
  detailsLoaded?: boolean;
  /** 按文档归类的受影响块分组 */
  affectedGroups?: ITagDeleteAffectedDocGroup[];
  /** 受影响明细是否受查询上限截断 */
  detailsTruncated?: boolean;
}

export interface IRenameModalState {
  visible: boolean;
  oldLabel: string;
  newLabel: string;
  executing: boolean;
}

