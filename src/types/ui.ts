
import type { ITagDeleteImpact } from './tag';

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
}

export interface IRenameModalState {
  visible: boolean;
  oldLabel: string;
  newLabel: string;
  executing: boolean;
}

