<template>
  <div class="tm-tab-content">
    <!-- 1. 搜索工具栏 -->
    <div class="tm-filter-bar">
      <div class="tm-search-box fn__flex-1">
        <SyLineIcon name="search" :size="13" class="tm-search-icon" />
        <input
          v-model="searchKeyword"
          class="b3-text-field tm-search-input"
          :class="{ 'has-create-hint': canCreateTag && displayTreeNodes.length === 0 }"
          placeholder="搜索标签（支持拼音首字母如 ytb、别名）..."
          @focus="refreshActiveContext"
          @keydown.enter.prevent="handleSearchEnter"
          @keydown.esc.stop="searchKeyword = ''"
        />
        <span
          v-if="canCreateTag && displayTreeNodes.length === 0"
          class="tm-search-enter-badge"
          v-tooltip="'未找到匹配标签，按 Enter 键直接添加至侧面板'"
          @click="triggerCreateTag"
        >
          <SyLineIcon name="corner-down-left" :size="9" />
          <span>回车添加</span>
        </span>
        <button
          v-if="searchKeyword"
          class="tm-icon-btn tm-clear-btn"
          v-tooltip="'清空搜索'"
          @click="searchKeyword = ''"
        >
          <SyLineIcon name="close" :size="12" />
        </button>
      </div>
    </div>

    <!-- 2. 常用标签组预设折叠区 (默认折叠) -->
    <div class="tm-accordion-section tm-groups-section" :class="{ 'is-collapsed': !groupsExpanded }">
      <div class="tm-accordion-header" @click="groupsExpanded = !groupsExpanded">
        <div class="tm-accordion-title">
          <SyLineIcon :name="groupsExpanded ? 'chevron-down' : 'chevron-right'" :size="11" />
          <SyLineIcon name="layers-plus" :size="13" class="tm-accordion-icon" />
          <span>常用标签组</span>
          <span class="tm-accordion-badge">{{ (tagGroups || []).length }}</span>
        </div>
        <div class="tm-accordion-actions" @click.stop>
          <button
            class="tm-icon-btn tm-btn-xs"
            v-tooltip="'新建常用标签组'"
            @click="emit('open-create-group')"
          >
            <SyLineIcon name="plus" :size="11" />
          </button>
        </div>
      </div>

      <div v-show="groupsExpanded" class="tm-groups-body">
        <div v-if="!tagGroups || tagGroups.length === 0" class="tm-groups-empty">
          <span>暂无标签组，点击右上角 + 创建常用标签套件</span>
        </div>
        <div v-else class="tm-groups-list">
          <div
            v-for="group in tagGroups"
            :key="group.id"
            class="tm-group-card"
          >
            <div class="tm-group-card-header">
              <span class="tm-group-color-dot" :style="{ backgroundColor: group.color || 'var(--b3-theme-primary)' }"></span>
              <span class="tm-group-name" :title="group.name">{{ group.name }}</span>
              <span class="tm-group-count">{{ group.tags.length }} 标</span>

              <div class="tm-group-card-actions">
                <button
                  class="tm-group-apply-btn"
                  v-tooltip="'套用此组到当前打开的文档'"
                  @click="emit('apply-group', group)"
                >
                  <SyLineIcon name="tag" :size="10" />
                  <span>套用</span>
                </button>
                <button
                  class="tm-icon-btn tm-btn-xs"
                  v-tooltip="'编辑标签组'"
                  @click="emit('open-edit-group', group)"
                >
                  <SyLineIcon name="edit" :size="10" />
                </button>
                <button
                  class="tm-icon-btn tm-btn-xs tm-btn-danger"
                  v-tooltip="'删除标签组'"
                  @click="emit('delete-group', group.id)"
                >
                  <SyLineIcon name="trash" :size="10" />
                </button>
              </div>
            </div>

            <div v-if="group.tags.length > 0" class="tm-group-card-tags">
              <span
                v-for="t in group.tags.slice(0, 5)"
                :key="t"
                class="tm-group-tag-pill"
                :data-tag="t"
                @click.stop="handleNodeTagClick(t, $event)"
              >
                #{{ t }}#
              </span>
              <span v-if="group.tags.length > 5" class="tm-group-tag-more">
                +{{ group.tags.length - 5 }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 3. 标签全景可折叠条 (默认展开，零间隙弹性伸缩) -->
    <div
      class="tm-accordion-section tm-panorama-section"
      :class="{
        'is-expanded': panoramaExpanded,
        'is-collapsed': !panoramaExpanded,
      }"
    >
      <div class="tm-accordion-header" @click="panoramaExpanded = !panoramaExpanded">
        <div class="tm-accordion-title">
          <SyLineIcon :name="panoramaExpanded ? 'chevron-down' : 'chevron-right'" :size="11" />
          <SyLineIcon name="folder-tree" :size="13" class="tm-accordion-icon" />
          <span>标签全景</span>
          <span class="tm-accordion-badge">{{ virtualAllTags.length }}</span>
        </div>
        <div class="tm-accordion-actions" @click.stop>
          <button
            class="tm-icon-btn tm-btn-xs"
            v-tooltip="allCollapsed ? '展开全景所有层级' : '折叠全景所有层级'"
            @click="toggleCollapseAll"
          >
            <SyLineIcon :name="allCollapsed ? 'chevron-right' : 'chevron-down'" :size="12" />
          </button>
          <select v-model="sortMode" class="b3-select tm-sort-select" v-tooltip="'切换标签全景排序方式'">
            <option value="count_desc">引用数 ↓</option>
            <option value="count_asc">引用数 ↑</option>
            <option value="name_asc">拼音 A→Z</option>
            <option value="name_desc">拼音 Z→A</option>
          </select>
        </div>
      </div>

      <div v-show="panoramaExpanded" class="tm-panorama-body fn__flex-1 fn__flex-column" style="display: flex; min-height: 0; overflow: hidden; background: var(--b3-theme-background);">
        <!-- 统一多选操作控制横条（Ctrl/Shift 或复选框勾选 >=1 项时浮现） -->
        <div v-if="isMultiSelectMode" class="tm-selection-bar" style="margin: 4px 8px;" @click.stop>
          <div class="tm-selection-info">
            <SyLineIcon name="check-circle" :size="13" class="tm-selection-icon" />
            <span class="tm-selection-text">
              已选 <strong>{{ multiSelectedTags.length }}</strong> 项
            </span>
            <button
              type="button"
              class="tm-batch-link-btn"
              v-tooltip="'全选当前可见标签'"
              @click="selectAllVisibleMulti"
            >
              全选
            </button>
            <button
              type="button"
              class="tm-batch-link-btn"
              v-tooltip="'清空当前多选 (Esc)'"
              @click="clearMultiSelection"
            >
              取消
            </button>
          </div>
          <div class="tm-selection-actions">
            <button
              type="button"
              class="tm-view-filter-btn"
              v-tooltip="'将所选标签设为筛选条件并跳转查看结果'"
              @click="emitBatchFilter"
            >
              <SyLineIcon name="filter-funnel" :size="12" />
              <span>筛选</span>
            </button>
            <button
              type="button"
              class="tm-batch-action-btn"
              v-tooltip="'将所选标签合并到同一规范标签'"
              @click="emitBatchMerge"
            >
              <SyLineIcon name="git-merge" :size="12" />
              <span>合并</span>
            </button>
            <div class="tm-group-picker-anchor">
              <button
                type="button"
                class="tm-batch-action-btn"
                v-tooltip="'加入常用标签组'"
                @click="toggleGroupPicker($event)"
              >
                <SyLineIcon name="layers-plus" :size="12" />
                <span>加组</span>
              </button>
              <Teleport v-if="groupPickerVisible" to="body">
                <div
                  class="tm-group-picker-backdrop"
                  @click.stop="groupPickerVisible = false"
                ></div>
                <div
                  class="tm-group-picker-popover"
                  :style="{ top: `${groupPickerPos.top}px`, left: `${groupPickerPos.left}px` }"
                  @click.stop
                >
                  <div class="tm-group-picker-header">追加到常用标签组</div>
                  <div v-if="!tagGroups || tagGroups.length === 0" class="tm-group-picker-empty">
                    暂无已有标签组
                  </div>
                  <div class="tm-group-picker-list">
                    <button
                      v-for="group in tagGroups"
                      :key="group.id"
                      type="button"
                      class="tm-group-picker-item"
                      @click="handleAddToExistingGroup(group.id)"
                    >
                      <span class="tm-group-color-dot" :style="{ backgroundColor: group.color || 'var(--b3-theme-primary)' }"></span>
                      <span class="tm-group-picker-name">{{ group.name }}</span>
                      <span class="tm-group-picker-count">{{ group.tags.length }} 标</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    class="tm-group-picker-item tm-group-picker-create"
                    @click="handleCreateGroupFromSelection"
                  >
                    <SyLineIcon name="plus" :size="11" />
                    <span>新建标签组并预填 ({{ multiSelectedTags.length }})</span>
                  </button>
                </div>
              </Teleport>
            </div>
            <button
              type="button"
              class="tm-batch-action-btn tm-batch-action-btn--danger"
              v-tooltip="'批量删除所选标签'"
              @click="emitBatchRemove"
            >
              <SyLineIcon name="trash" :size="12" />
              <span>删除</span>
            </button>
          </div>
        </div>

        <!-- 标签树滚动列表 (通过拖拽指示线直观显示归为子标签还是拖出为独立标签) -->
        <div
          ref="scrollerRef"
          class="tm-tree-scroller fn__flex-1"
          :class="{
            'is-scroller-drag-over': isDraggingOverScrollerBlank && isDraggingSubTag,
            'is-multi-select': isMultiSelectMode,
          }"
          @scroll="handleScrollerScroll"
          @dragover="handleScrollerDragOver"
          @dragleave="handleScrollerDragLeave"
          @drop="handleScrollerDrop"
        >

          <div v-if="displayTreeNodes.length === 0" class="tm-tree-empty-wrapper">
            <!-- 场景 A：无匹配项时的极简添加引导指示 -->
            <div v-if="searchKeyword.trim()" class="tm-empty-state tm-empty-state--create">
              <SyLineIcon name="tag" :size="28" class="tm-empty-icon" />
              <div class="tm-empty-text">未找到已有标签</div>

              <button
                v-if="canCreateTag"
                class="b3-button b3-button--outline tm-btn-create-compact"
                @click="triggerCreateTag"
              >
                <SyLineIcon name="plus" :size="12" />
                <span>添加 <strong>#{{ normalizedKeyword }}#</strong></span>
                <kbd class="tm-guide-kbd">↵ Enter</kbd>
              </button>

              <div v-else-if="!validationResult.valid" class="tm-guide-warning-row">
                <SyLineIcon name="alert-triangle" :size="12" />
                <span>{{ validationResult.error }}</span>
              </div>
            </div>

            <!-- 场景 B：默认空数据或全库未建立标签 -->
            <div v-else class="tm-empty-state">
              <SyLineIcon name="folder-tree" :size="32" class="tm-empty-icon" />
              <div class="tm-empty-text">
                {{ loading ? '正在加载标签资产...' : '未匹配到任何相关标签' }}
              </div>
            </div>
          </div>

          <div v-else class="tm-tree-nodes">
            <!-- 部分匹配但全库无同名标签时的快速新建提示条 -->
            <div v-if="canCreateTag && !hasExactMatch" class="tm-tree-create-banner" @click="triggerCreateTag">
              <div class="tm-banner-left">
                <SyLineIcon name="plus" :size="12" class="tm-banner-icon" />
                <span class="tm-banner-hint">可添加到侧面板：</span>
                <span class="tm-banner-tag">#{{ normalizedKeyword }}#</span>
              </div>
              <button class="tm-banner-action-btn" v-tooltip="'点击或在搜索框按 Enter 添加至侧面板'">
                <SyLineIcon name="corner-down-left" :size="10" />
                <span>回车添加</span>
              </button>
            </div>

            <div
              v-for="node in displayTreeNodes"
              v-show="isNodeVisible(node)"
              :key="node.label"
              :data-node-tag="node.label"
              class="tm-tree-node"
              :class="{
                'is-selected': isNodeMultiChecked(node.label),
                'is-drag-over-inside': dragIndicator?.nodeLabel === node.label && dragIndicator.position === 'inside',
                'tm-node-highlight': highlightedTagLabel === node.label,
              }"
              :style="{ paddingLeft: `${node.depth * 14 + 6}px` }"
              :draggable="editingLabel !== node.label"
              @click="handleTreeRowClick(node.label, $event)"
              @dragstart="handleDragStart(node, $event)"
              @dragend="handleDragEnd"
              @dragover.prevent="handleDragOverNode(node, $event)"
              @dragleave="handleDragLeaveNode(node, $event)"
              @drop="handleDropOnNode(node, $event)"
            >
              <!-- 拖拽放置指示线：上边缘（拖出为独立根标签或同级） -->
              <div
                v-if="dragIndicator?.nodeLabel === node.label && dragIndicator.position === 'before'"
                class="tm-drop-indicator-line is-before"
                :class="dragIndicator.mode === 'root' ? 'is-root' : 'is-child'"
              >
                <span class="tm-indicator-dot"></span>
                <span class="tm-indicator-badge">
                  <SyLineIcon :name="dragIndicator.mode === 'root' ? 'corner-up-left' : 'corner-down-right'" :size="10" />
                  <span>{{ dragIndicator.mode === 'root' ? `拖出为独立标签 #${draggingLeafName}#` : `归入 #${node.name}# 为子标签` }}</span>
                </span>
              </div>

              <!-- 拖拽放置指示线：下边缘（拖出为独立根标签或同级） -->
              <div
                v-if="dragIndicator?.nodeLabel === node.label && dragIndicator.position === 'after'"
                class="tm-drop-indicator-line is-after"
                :class="dragIndicator.mode === 'root' ? 'is-root' : 'is-child'"
              >
                <span class="tm-indicator-dot"></span>
                <span class="tm-indicator-badge">
                  <SyLineIcon :name="dragIndicator.mode === 'root' ? 'corner-up-left' : 'corner-down-right'" :size="10" />
                  <span>{{ dragIndicator.mode === 'root' ? `拖出为独立标签 #${draggingLeafName}#` : `归入 #${node.name}# 为子标签` }}</span>
                </span>
              </div>

              <!-- 行首悬停多选框（与 Ctrl/Shift 多选完全统一） -->
              <label
                v-if="editingLabel !== node.label"
                class="tm-node-checkbox-wrap"
                v-tooltip="isVirtualNode(node.label) ? '选中/取消此分类下全部真实子标签' : '勾选多选（支持 Ctrl/Shift 连选）'"
                @click.stop
              >
                <input
                  type="checkbox"
                  class="tm-node-checkbox"
                  :checked="isNodeMultiChecked(node.label)"
                  :indeterminate.prop="isNodeMultiIndeterminate(node.label)"
                  @click="handleUnifiedMultiSelect(node.label, $event)"
                />
              </label>

              <!-- 展开/折叠箭头指示 -->
              <span
                class="tm-node-expander"
                :class="{ 'is-leaf': !hasSubTags(node.label) }"
                @click="hasSubTags(node.label) && ($event.stopPropagation(), toggleNodeCollapse(node.label))"
              >
                <SyLineIcon
                  v-if="hasSubTags(node.label)"
                  :name="collapsedSet.has(node.label) ? 'chevron-right' : 'chevron-down'"
                  :size="11"
                />
              </span>

              <!-- 节点主内容 -->
              <div
                v-if="editingLabel !== node.label"
                class="tm-node-content"
              >
                <span
                  class="tm-node-name"
                  :data-tag="node.label"
                  :style="getTagStyle(node.label)"
                  :title="formatNodeTitle(node.label)"
                >
                  <span v-if="getTagIcon(node.label)" class="tm-custom-icon">{{ getTagIcon(node.label) }}</span>
                  <SyLineIcon v-else name="hash" :size="12" class="tm-default-hash" />
                  {{ node.name }}
                </span>
                <span class="tm-node-count" v-tooltip="formatNodeTooltip(node)">{{ node.count }}</span>
              </div>

              <!-- 行内就地重命名编辑输入框 -->
              <div
                v-else
                class="tm-node-inline-edit"
                @click.stop
              >
                <SyLineIcon name="hash" :size="12" class="tm-default-hash" />
                <input
                  ref="inlineInputRef"
                  v-model="inlineRenameValue"
                  class="b3-text-field tm-inline-rename-input"
                  :placeholder="node.name"
                  @keydown.enter.prevent="submitInlineRename(node)"
                  @keydown.esc.stop.prevent="cancelInlineRename"
                  @blur="handleInlineRenameBlur(node)"
                />
                <button
                  class="tm-icon-btn tm-action-btn tm-btn-confirm"
                  v-tooltip="'确认重命名 (Enter)'"
                  @mousedown.prevent
                  @click.stop="submitInlineRename(node)"
                >
                  <SyLineIcon name="check" :size="12" />
                </button>
                <button
                  class="tm-icon-btn tm-action-btn"
                  v-tooltip="'取消 (Esc)'"
                  @mousedown.prevent
                  @click.stop="cancelInlineRename"
                >
                  <SyLineIcon name="close" :size="12" />
                </button>
              </div>

              <!-- 悬停放置子标签落位指示胶囊（中间区域，归为子标签） -->
              <span v-if="dragIndicator?.nodeLabel === node.label && dragIndicator.position === 'inside'" class="tm-drag-target-indicator">
                <SyLineIcon name="corner-down-right" :size="11" />
                <span>归入 #{{ node.name }}# 下作为子标签</span>
              </span>

              <!-- 操作区：即时筛选 + 定制色彩与别名 + 重命名标签 + 删除标签 + 更多菜单 -->
              <div v-if="editingLabel !== node.label" class="tm-node-actions" @click.stop>
                <button
                  v-if="isMultiSelectMode && hasSubTags(node.label) && !isVirtualNode(node.label)"
                  class="tm-icon-btn tm-action-btn"
                  v-tooltip="'连选此标签及全部子孙标签'"
                  @click.stop="selectNodeSubtree(node.label)"
                >
                  <SyLineIcon name="folder-tree" :size="13" />
                </button>
                <button
                  class="tm-icon-btn tm-action-btn"
                  :class="{ 'is-active': isTagSelected(node.label) }"
                  v-tooltip="isTagSelected(node.label) ? '从组合筛选中移除' : '加入即时组合筛选 (AND)'"
                  @click.stop="emit('quick-filter', node.label, true)"
                >
                  <SyLineIcon name="search-plus" :size="13" />
                </button>
                <button
                  class="tm-icon-btn tm-action-btn"
                  v-tooltip="'定制色彩与别名'"
                  @click.stop="emit('edit-style', node.label)"
                >
                  <SyLineIcon name="palette" :size="13" />
                </button>
                <button
                  class="tm-icon-btn tm-action-btn"
                  v-tooltip="'重命名标签'"
                  @click.stop="startInlineRename(node)"
                >
                  <SyLineIcon name="edit" :size="13" />
                </button>
                <button
                  class="tm-icon-btn tm-action-btn tm-btn-danger"
                  v-tooltip="'删除标签'"
                  @click.stop="emit('remove-tag', node.label)"
                >
                  <SyLineIcon name="trash" :size="13" />
                </button>
                <button
                  class="tm-icon-btn tm-action-btn"
                  v-tooltip="'更多操作'"
                  @click.stop="emit('open-menu', node.label, $event)"
                >
                  <SyLineIcon name="more-horizontal" :size="13" />
                </button>
              </div>
            </div>

            <!-- 当拖拽到树底部留白区域时的指示线提示 -->
            <div
              v-if="isDraggingOverScrollerBlank && isDraggingSubTag"
              class="tm-drop-indicator-line is-scroller-bottom is-root"
            >
              <span class="tm-indicator-dot"></span>
              <span class="tm-indicator-badge">
                <SyLineIcon name="corner-up-left" :size="10" />
                <span>拖出为独立标签 #{{ draggingLeafName }}#</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 4. 标签热度可折叠条 (默认折叠，气泡词云与排行榜双模高颜值可视化) -->
    <div
      class="tm-accordion-section tm-heat-section"
      :class="{
        'is-standalone-expanded': heatExpanded && !panoramaExpanded,
        'is-dual-expanded': heatExpanded && panoramaExpanded,
        'is-collapsed': !heatExpanded,
      }"
    >
      <div class="tm-accordion-header" @click="heatExpanded = !heatExpanded">
        <div class="tm-accordion-title">
          <SyLineIcon :name="heatExpanded ? 'chevron-down' : 'chevron-right'" :size="11" />
          <SyLineIcon name="flame" :size="13" class="tm-accordion-icon tm-heat-icon" />
          <span>标签热度</span>
          <span class="tm-accordion-badge">{{ heatBadgeCount }}</span>
        </div>
      </div>

      <div v-show="heatExpanded" class="fn__flex-1 fn__flex-column" style="display: flex; min-height: 0; overflow: hidden; background: var(--b3-theme-background);">
        <!-- 热度信息汇总工具条 (展开后可见) -->
        <div class="tm-heat-toolbar">
          <div class="tm-heat-toolbar-header">
            <!-- 视图模式切换：词云 vs 排行榜 -->
            <div class="tm-vis-btn-group">
              <button
                class="tm-vis-toggle-btn"
                :class="{ 'is-active': visMode === 'cloud' }"
                v-tooltip="'气泡词云视图'"
                @click="visMode = 'cloud'"
              >
                <SyLineIcon name="cloud" :size="10" />
                <span>词云</span>
              </button>
              <button
                class="tm-vis-toggle-btn"
                :class="{ 'is-active': visMode === 'rank' }"
                v-tooltip="'热度排行榜视图'"
                @click="visMode = 'rank'"
              >
                <SyLineIcon name="bar-chart" :size="10" />
                <span>排行</span>
              </button>
            </div>

            <!-- 范围切换：TOP 20 / TOP 50 / 全部 -->
            <div class="tm-vis-btn-group">
              <button
                class="tm-vis-toggle-btn"
                :class="{ 'is-active': heatScope === 'top20' }"
                v-tooltip="'展示引用数最高的前 20 个标签'"
                @click="heatScope = 'top20'"
              >
                TOP 20
              </button>
              <button
                class="tm-vis-toggle-btn"
                :class="{ 'is-active': heatScope === 'top50' }"
                v-tooltip="'展示引用数最高的前 50 个标签'"
                @click="heatScope = 'top50'"
              >
                TOP 50
              </button>
              <button
                class="tm-vis-toggle-btn"
                :class="{ 'is-active': heatScope === 'all' }"
                v-tooltip="'展示全库所有标签'"
                @click="heatScope = 'all'"
              >
                全部
              </button>
            </div>
          </div>

          <div class="tm-heat-toolbar-info">
            <div class="tm-heat-stats">
              <span>
                共 <strong>{{ cloudTags.length }}</strong> 个{{ heatScope === 'all' ? '' : '高频' }}标签
                <template v-if="heatScope === 'all' && zeroCountTagCount > 0">
                  <span class="tm-heat-sub-count">（{{ activeTagCount }} 活跃 / {{ zeroCountTagCount }} 待用）</span>
                </template>
                · 全库 <strong>{{ totalHeatQuotes }}</strong> 处引用
              </span>
            </div>
          </div>
        </div>

        <!-- 空数据提示 -->
        <div v-if="cloudTags.length === 0" style="padding: 20px 0; text-align: center; font-size: 11px; color: var(--b3-theme-on-surface-light);">
          暂无标签热度数据
        </div>

        <!-- 模式 A：气泡色温词云 -->
        <div
          v-else-if="visMode === 'cloud'"
          class="tm-cloud-container fn__flex-1"
        >
          <div
            v-for="tag in cloudTags"
            :key="tag.label"
            class="tm-cloud-bubble"
            :class="getHeatTierClass(tag.count)"
            :style="{
              fontSize: `${computeCloudFontSize(tag.count)}px`,
              ...getTagStyle(tag.label),
            }"
            draggable="true"
            v-tooltip="getHeatTooltip(tag)"
            @click="handleCloudTagClick(tag.label)"
            @dragstart="handleCloudDragStart(tag, $event)"
            @dragend="handleDragEnd"
          >
            <span class="tm-bubble-name">#{{ tag.label }}#</span>
            <span class="tm-bubble-count">({{ tag.count }})</span>
          </div>
        </div>

        <!-- 模式 B：热度排行榜条形图 -->
        <div
          v-else
          class="tm-rank-container fn__flex-1"
        >
          <div
            v-for="(tag, idx) in cloudTags"
            :key="tag.label"
            class="tm-rank-item"
            draggable="true"
            v-tooltip="getHeatTooltip(tag)"
            @click="handleCloudTagClick(tag.label)"
            @dragstart="handleCloudDragStart(tag, $event)"
            @dragend="handleDragEnd"
          >
            <!-- 相对热度动态填充条 -->
            <div
              class="tm-rank-fill-bar"
              :style="{
                width: `${getRankBarWidth(tag.count)}%`,
                backgroundColor: getRankBarColor(idx),
              }"
            ></div>

            <div class="tm-rank-left">
              <span
                class="tm-rank-badge"
                :class="{
                  'is-top-1': idx === 0,
                  'is-top-2': idx === 1,
                  'is-top-3': idx === 2,
                }"
              >
                {{ `#${idx + 1}` }}
              </span>
              <span class="tm-rank-name" :style="getTagStyle(tag.label)">#{{ tag.label }}#</span>
            </div>

            <div class="tm-rank-right">
              <span class="tm-rank-percent">{{ formatPercent(tag.count) }}</span>
              <span class="tm-rank-count-badge">{{ tag.count }} 引用</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 拖拽/重构子标签即时确认对话框 -->
    <div v-if="reparentConfirmState.visible" class="tm-modal-mask" @click.self="reparentConfirmState.visible = false">
      <div class="tm-modal-card" style="max-width: 380px;">
        <div class="tm-modal-title">
          <SyLineIcon :name="reparentConfirmState.targetParentLabel ? 'corner-down-right' : 'corner-up-left'" :size="16" />
          <span>{{ reparentConfirmState.targetParentLabel ? '确认配置子标签' : '确认移出父级恢复为独立标签' }}</span>
        </div>
        <div class="tm-modal-body" style="font-size: 12px; line-height: 1.6;">
          <div v-if="reparentConfirmState.targetParentLabel">
            将标签 <strong style="color: var(--b3-theme-primary);">#{{ reparentConfirmState.srcLabel }}#</strong> 归入 <strong style="color: var(--b3-theme-primary);">#{{ reparentConfirmState.targetParentLabel }}#</strong> 下作为子标签？
          </div>
          <div v-else>
            将标签 <strong style="color: var(--b3-theme-primary);">#{{ reparentConfirmState.srcLabel }}#</strong> 脱离当前父级，恢复为顶级根标签？
          </div>

          <div style="margin: 10px 0; padding: 10px 12px; background: var(--b3-theme-background-light); border-radius: 6px; border: 1px solid var(--b3-border-color);">
            <div style="color: var(--b3-theme-on-surface-light); font-size: 11px; margin-bottom: 2px;">调整后完整标签名：</div>
            <div style="font-weight: 600; color: var(--b3-theme-primary); font-size: 13px;">
              #{{ reparentConfirmState.moves[0]?.newLabel }}#
            </div>
            <div v-if="reparentConfirmState.moves.length > 1" style="font-size: 10px; color: var(--b3-theme-on-surface-light); margin-top: 4px;">
              （其下属 {{ reparentConfirmState.moves.length - 1 }} 个子标签将同步级联移动）
            </div>
          </div>

          <div style="color: var(--b3-theme-on-surface-light); font-size: 11px; display: flex; align-items: center; gap: 4px;">
            <SyLineIcon name="info" :size="12" />
            <span>确认后将立即同步更新思源全库关联引用块。</span>
          </div>
        </div>

        <div class="tm-modal-footer">
          <button class="b3-button b3-button--cancel" @click="reparentConfirmState.visible = false">取消</button>
          <button class="b3-button b3-button--primary" :disabled="isExecutingReparent" @click="handleExecuteReparentDirectly">
            {{ isExecutingReparent ? '正在更新全库...' : '确认并立即应用' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 级联重命名子标签确认对话框 (自定义 DOM 弹窗，保证在 Electron 中鼠标指针正常可见且主题一致) -->
    <div v-if="cascadeRenameConfirmState.visible" class="tm-modal-mask" @click.self="cascadeRenameConfirmState.visible = false">
      <div class="tm-modal-card" style="max-width: 400px;">
        <div class="tm-modal-title">
          <SyLineIcon name="alert-triangle" :size="16" style="color: var(--b3-theme-primary);" />
          <span>确认级联重命名子标签</span>
        </div>
        <div class="tm-modal-body" style="font-size: 12px; line-height: 1.6;">
          <div>
            重命名标签 <strong style="color: var(--b3-theme-primary);">#{{ cascadeRenameConfirmState.oldLabel }}#</strong> 为 <strong style="color: var(--b3-theme-primary);">#{{ cascadeRenameConfirmState.newLabel }}#</strong> 将影响其下属子标签：
          </div>

          <div style="margin: 10px 0; padding: 10px 12px; background: var(--b3-theme-background-light); border-radius: 6px; border: 1px solid var(--b3-border-color);">
            <div style="font-weight: 500; margin-bottom: 4px;">
              包含 <span style="color: var(--b3-theme-primary); font-weight: 600;">{{ cascadeRenameConfirmState.childCount }}</span> 个下属子标签将同步级联变更：
            </div>
            <div style="font-size: 11px; color: var(--b3-theme-on-surface-light); font-family: var(--b3-font-family-code, monospace);">
              {{ cascadeRenameConfirmState.oldLabel }}/* → {{ cascadeRenameConfirmState.newLabel }}/*
            </div>
          </div>

          <div style="color: var(--b3-theme-on-surface-light); font-size: 11px; display: flex; align-items: center; gap: 4px;">
            <SyLineIcon name="info" :size="12" />
            <span>确认后将立即调用内核更新全库中所有关联引用块与元数据。</span>
          </div>
        </div>

        <div class="tm-modal-footer">
          <button class="b3-button b3-button--cancel" @click="cascadeRenameConfirmState.visible = false">取消</button>
          <button class="b3-button b3-button--primary" @click="confirmCascadeRename">
            确认并级联重命名
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onActivated, onDeactivated, onMounted, onUnmounted, ref, watch } from 'vue';
import type { ITagItem, ITagGroup } from '../../types/tag';
import type { IEscapeCloserEntry } from '../../composables/useModalOrchestration';
import { TagTreeService } from '../../services/TagTreeService';
import type { TagSortMode } from '../../services/TagTreeService';
import { TagPinyinAliasService } from '../../services/TagPinyinAliasService';
import { TagCreationService } from '../../services/TagCreationService';
import { TagGroupService } from '../../services/TagGroupService';
import { useInlineRename } from '../../composables/useInlineRename';
import { useTreeDragDrop } from '../../composables/useTreeDragDrop';
import { useScrollPersistence } from '../../composables/useScrollPersistence';
import { useHeatVisualization } from '../../composables/useHeatVisualization';
import SyLineIcon from '../SiyuanTheme/SyLineIcon.vue';

const props = withDefaults(
  defineProps<{
    allTags: ITagItem[];
    loading: boolean;
    getTagStyle: (label: string) => Record<string, string>;
    getTagIcon: (label: string) => string;
    selectedTags?: string[];
    /** 初始多选列表（供测试与外部预置多选态） */
    initialSelectedTags?: string[];
    tagGroups?: ITagGroup[];
    /** 注册本组件内部维护的局部可关闭面（拖拽确认框/级联重命名框/行内编辑态）到全局 Escape 关闭链 */
    registerEscapeCloser?: (entry: IEscapeCloserEntry) => () => void;
    /** 批量层级重构异步执行器（宿主注入以获得可等待的 Promise；未注入时回退 emit('batch-reparent')） */
    reparentExecutor?: (moves: Array<{ oldLabel: string; newLabel: string }>) => Promise<unknown> | void;
    /** 重命名异步执行器（宿主注入以获得可等待的 Promise；未注入时回退 emit('rename-tag')） */
    renameExecutor?: (oldLabel: string, newLabel: string) => Promise<unknown> | void;
  }>(),
  {
    selectedTags: () => [],
    initialSelectedTags: () => [],
    tagGroups: () => [],
    registerEscapeCloser: undefined,
    reparentExecutor: undefined,
    renameExecutor: undefined,
  },
);

const emit = defineEmits<{
  (e: 'tag-click', label: string, event: MouseEvent): void;
  (e: 'quick-filter', label: string, append: boolean): void;
  (e: 'open-menu', label: string, event: MouseEvent): void;
  (e: 'clear-selected'): void;
  (e: 'switch-to-filter'): void;
  (e: 'open-create-group'): void;
  (e: 'open-edit-group', group: ITagGroup): void;
  (e: 'delete-group', groupId: string): void;
  (e: 'apply-group', group: ITagGroup): void;
  (e: 'create-tag', label: string): void;
  (e: 'edit-style', label: string): void;
  (e: 'remove-tag', label: string): void;
  (e: 'batch-reparent', moves: Array<{ oldLabel: string; newLabel: string }>): void;
  (e: 'rename-tag', oldLabel: string, newLabel: string): void;
  (e: 'batch-filter-tags', labels: string[]): void;
  (e: 'batch-remove-tags', labels: string[]): void;
  (e: 'batch-merge-tags', labels: string[]): void;
  (e: 'batch-add-to-group', groupId: string, labels: string[]): void;
  (e: 'batch-create-group', labels: string[]): void;
}>();

// 行内就地重命名（状态、校验与级联确认抽离至 useInlineRename）
const {
  editingLabel,
  inlineRenameValue,
  inlineInputRef,
  cascadeRenameConfirmState,
  startInlineRename,
  cancelInlineRename,
  submitInlineRename,
  confirmCascadeRename,
  handleInlineRenameBlur,
} = useInlineRename({
  allTags: () => props.allTags,
  onRenameTag: (oldLabel, newLabel) =>
    props.renameExecutor
      ? props.renameExecutor(oldLabel, newLabel)
      : emit('rename-tag', oldLabel, newLabel),
});

// 搜索与排序
const searchKeyword = ref('');
const sortMode = ref<TagSortMode>('count_desc');
const collapsedSet = ref<Set<string>>(new Set());
const allCollapsed = ref(false);

// 三大折叠面板展开状态
const groupsExpanded = ref(false);
const panoramaExpanded = ref(true); // 标签全景默认展开
const heatExpanded = ref(false); // 标签热度默认折叠

const activeContext = ref<{ docId?: string; docTitle?: string; blockId?: string }>({});
const highlightedTagLabel = ref<string | null>(null);

function refreshActiveContext() {
  activeContext.value = TagGroupService.getActiveContext();
}

// 保持全景浏览位置（保存/恢复逻辑抽离至 useScrollPersistence，生命周期钩子在此注册）
const {
  scrollerRef,
  handleScrollerScroll,
  handleNodeTagClick,
  restoreScrollPosition,
  saveCurrentPosition,
} = useScrollPersistence({
  onTagClick: (label, event) => emit('tag-click', label, event),
  onSwitchToFilter: () => emit('switch-to-filter'),
});

onMounted(() => {
  refreshActiveContext();
  restoreScrollPosition();
});

onActivated(() => {
  restoreScrollPosition();
});

onDeactivated(() => {
  saveCurrentPosition();
});

onUnmounted(() => {
  saveCurrentPosition();
});

const normalizedKeyword = computed(() => TagCreationService.cleanTag(searchKeyword.value));
const validationResult = computed(() => TagCreationService.validateTag(searchKeyword.value));
const hasExactMatch = computed(() => TagCreationService.isTagExisting(normalizedKeyword.value, props.allTags));
const canCreateTag = computed(() => {
  return normalizedKeyword.value.length > 0 && validationResult.value.valid && !hasExactMatch.value;
});

// 虚拟标签列表（历史上曾叠加暂存重命名预览；拖拽重构改为即时确认后恒等于全库列表，
// 保留计算属性以维持 useTreeDragDrop / useHeatVisualization 的下游接口稳定）
const virtualAllTags = computed<ITagItem[]>(() => props.allTags);

// 拖拽层级重构（指示线三段定位、空白区拖出为根、落位确认抽离至 useTreeDragDrop）
const {
  dragIndicator,
  isDraggingOverScrollerBlank,
  reparentConfirmState,
  isExecutingReparent,
  isDraggingSubTag,
  draggingLeafName,
  startTagDrag,
  handleDragEnd,
  handleScrollerDragOver,
  handleScrollerDragLeave,
  handleScrollerDrop,
  handleDragOverNode,
  handleDragLeaveNode,
  handleDropOnNode,
  handleExecuteReparentDirectly,
} = useTreeDragDrop({
  virtualAllTags,
  collapsedSet,
  onBatchReparent: moves =>
    props.reparentExecutor
      ? props.reparentExecutor(moves)
      : emit('batch-reparent', moves),
});

// 统一多选状态与关闭回调（前置声明以供 Escape 关闭链与节点标题格式化引用）
const multiSelectedTags = ref<string[]>([...(props.initialSelectedTags || [])]);
const lastMultiAnchor = ref<string | null>(
  multiSelectedTags.value.length > 0 ? multiSelectedTags.value[multiSelectedTags.value.length - 1] : null,
);
const groupPickerVisible = ref(false);
const groupPickerPos = ref<{ top: number; left: number }>({ top: 0, left: 0 });
const multiSelectedSet = computed(() => new Set(multiSelectedTags.value));
const isMultiSelectMode = computed(() => multiSelectedTags.value.length > 0);

function clearMultiSelection() {
  multiSelectedTags.value = [];
  lastMultiAnchor.value = null;
  groupPickerVisible.value = false;
}

// 本组件局部维护的可关闭面挂入全局 Escape 关闭链（否则按 Esc 会命中回退逻辑折叠整个面板）
let unregisterEscapeClosers: Array<() => void> = [];

onMounted(() => {
  if (!props.registerEscapeCloser) return;
  unregisterEscapeClosers = [
    props.registerEscapeCloser({
      isVisible: () => reparentConfirmState.value.visible,
      close: () => { reparentConfirmState.value.visible = false; },
    }),
    props.registerEscapeCloser({
      isVisible: () => cascadeRenameConfirmState.value.visible,
      close: () => { cascadeRenameConfirmState.value.visible = false; },
    }),
    props.registerEscapeCloser({
      isVisible: () => editingLabel.value !== null,
      close: cancelInlineRename,
    }),
    props.registerEscapeCloser({
      isVisible: () => groupPickerVisible.value,
      close: () => { groupPickerVisible.value = false; },
    }),
    props.registerEscapeCloser({
      isVisible: () => multiSelectedTags.value.length > 0,
      close: clearMultiSelection,
    }),
  ];
});

onUnmounted(() => {
  unregisterEscapeClosers.forEach(fn => fn());
  unregisterEscapeClosers = [];
});

// 标签热度双模可视化（范围过滤与字号/分级/占比换算抽离至 useHeatVisualization）
const {
  visMode,
  heatScope,
  activeTagCount,
  zeroCountTagCount,
  cloudTags,
  heatBadgeCount,
  totalHeatQuotes,
  computeCloudFontSize,
  formatPercent,
  getHeatTierClass,
  getHeatTooltip,
  getRankBarColor,
  getRankBarWidth,
} = useHeatVisualization({ virtualAllTags, heatExpanded });

// 多叉树节点构建并拍平为列表
const displayTreeNodes = computed(() => {
  if (!searchKeyword.value.trim()) {
    const rootNodes = TagTreeService.buildTree(virtualAllTags.value, sortMode.value);
    return TagTreeService.flattenTree(rootNodes);
  }
  const matches = TagPinyinAliasService.matchTags(virtualAllTags.value, searchKeyword.value, 50);
  const rootNodes = TagTreeService.buildTree(matches.map(m => m.tag), sortMode.value);
  return TagTreeService.flattenTree(rootNodes);
});

function handleSearchEnter(e: KeyboardEvent) {
  if (e.isComposing) return;
  if (displayTreeNodes.value.length === 0) {
    if (canCreateTag.value) {
      triggerCreateTag();
    }
    return;
  }
  if (canCreateTag.value && !hasExactMatch.value) {
    triggerCreateTag();
  }
}

function triggerCreateTag() {
  if (!canCreateTag.value) return;
  emit('create-tag', normalizedKeyword.value);
}

const selectedTagSet = computed(() => new Set(props.selectedTags || []));

function isTagSelected(label: string): boolean {
  return selectedTagSet.value.has(label);
}

function formatNodeTitle(label: string): string {
  if (isMultiSelectMode.value) {
    return `${label}（多选模式：点击切换选中，Shift+点击连选）`;
  }
  return `${label}（点击单选并跳转筛选；勾选框或按住 Ctrl/Shift 可多选执行筛选/合并/加组/删除；可拖拽归类或正文打标）`;
}

function hasSubTags(label: string): boolean {
  return virtualAllTags.value.some(t => t.label.startsWith(`${label}/`) && t.label !== label);
}

function toggleNodeCollapse(label: string) {
  if (collapsedSet.value.has(label)) {
    collapsedSet.value.delete(label);
  } else {
    collapsedSet.value.add(label);
  }
  // 逐节点操作后同步「全部折叠/展开」按钮语义，避免与 allCollapsed 失同步
  allCollapsed.value = virtualAllTags.value.every(
    t => !hasSubTags(t.label) || collapsedSet.value.has(t.label),
  );
}

function isNodeVisible(node: ITagItem): boolean {
  if (searchKeyword.value.trim()) return true;
  const parts = node.label.split('/');
  for (let i = 1; i < parts.length; i++) {
    const parent = parts.slice(0, i).join('/');
    if (collapsedSet.value.has(parent)) {
      return false;
    }
  }
  return true;
}

function toggleCollapseAll() {
  allCollapsed.value = !allCollapsed.value;
  if (allCollapsed.value) {
    virtualAllTags.value.forEach((t) => {
      if (hasSubTags(t.label)) {
        collapsedSet.value.add(t.label);
      }
    });
  } else {
    collapsedSet.value.clear();
  }
}

function formatNodeTooltip(node: ITagItem): string {
  if (node.docCount !== undefined && node.blockCount !== undefined) {
    return `全库关联 ${node.docCount} 个文档，${node.blockCount} 处块引用`;
  }
  return `全库共 ${node.count} 处引用`;
}

// 树节点与热度词云的统一拖拽启动包装（模板调用点保持稳定）
function handleDragStart(node: ITagItem, e: DragEvent) {
  startTagDrag(node.label, e);
}

// ==========================================
// 热度词云与全景树的联动交互（计算部分抽离至 useHeatVisualization）
// ==========================================

function handleCloudTagClick(label: string) {
  // 1. 确保“标签全景”折叠条展开
  panoramaExpanded.value = true;

  // 2. 将 label 的所有父级从 collapsedSet 中移除，保证在树中可见
  const parts = label.split('/');
  for (let i = 1; i < parts.length; i++) {
    const parent = parts.slice(0, i).join('/');
    collapsedSet.value.delete(parent);
  }

  // 3. 滚动定位与闪烁高亮
  highlightedTagLabel.value = label;
  nextTick(() => {
    setTimeout(() => {
      const targetEl = document.querySelector(`.tm-tree-node[data-node-tag="${label}"]`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 50);
  });

  setTimeout(() => {
    if (highlightedTagLabel.value === label) {
      highlightedTagLabel.value = null;
    }
  }, 2000);
}

function handleCloudDragStart(tag: ITagItem, e: DragEvent) {
  startTagDrag(tag.label, e);
}

// ==========================================
// 统一多选交互（Ctrl/Shift 与行首复选框完全一致）
// ==========================================
function toggleGroupPicker(event: MouseEvent) {
  if (groupPickerVisible.value) {
    groupPickerVisible.value = false;
    return;
  }
  const target = event.currentTarget as HTMLElement | null;
  if (target && typeof window !== 'undefined') {
    const rect = target.getBoundingClientRect();
    const popoverWidth = 210;
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 800;
    let left = rect.left;
    if (left + popoverWidth > vw - 8) {
      left = rect.right - popoverWidth;
    }
    left = Math.max(8, Math.min(left, vw - popoverWidth - 8));

    const estimatedHeight = Math.min(260, 74 + Math.max(1, props.tagGroups?.length || 0) * 30);
    let top = rect.bottom + 4;
    if (top + estimatedHeight > vh - 8) {
      top = Math.max(8, rect.top - estimatedHeight - 4);
    }
    groupPickerPos.value = { top, left };
  }
  groupPickerVisible.value = true;
}

watch(
  () => props.allTags,
  (tags) => {
    if (multiSelectedTags.value.length === 0) return;
    const validSet = new Set(tags.map(t => t.label));
    const pruned = multiSelectedTags.value.filter(l => validSet.has(l));
    if (pruned.length !== multiSelectedTags.value.length) {
      multiSelectedTags.value = pruned;
      if (pruned.length === 0) {
        groupPickerVisible.value = false;
        lastMultiAnchor.value = null;
      }
    }
  },
);

function isVirtualNode(label: string): boolean {
  return TagTreeService.isVirtualParentNode(label, virtualAllTags.value);
}

function isNodeMultiChecked(label: string): boolean {
  if (isVirtualNode(label)) {
    const descendants = TagTreeService.collectDescendantRealLabels(label, virtualAllTags.value);
    return descendants.length > 0 && descendants.every(d => multiSelectedSet.value.has(d));
  }
  return multiSelectedSet.value.has(label);
}

function isNodeMultiIndeterminate(label: string): boolean {
  if (!isVirtualNode(label)) return false;
  const descendants = TagTreeService.collectDescendantRealLabels(label, virtualAllTags.value);
  if (descendants.length === 0) return false;
  const count = descendants.filter(d => multiSelectedSet.value.has(d)).length;
  return count > 0 && count < descendants.length;
}

function handleUnifiedMultiSelect(label: string, event?: MouseEvent) {
  saveCurrentPosition(label);
  const visibleLabels = displayTreeNodes.value
    .filter(n => isNodeVisible(n))
    .map(n => n.label);
  const next = TagTreeService.applyMultiSelect({
    currentSelected: multiSelectedTags.value,
    anchorLabel: lastMultiAnchor.value,
    targetLabel: label,
    visibleLabels,
    allTags: virtualAllTags.value,
    shiftKey: Boolean(event?.shiftKey),
  });
  multiSelectedTags.value = next.selected;
  lastMultiAnchor.value = next.anchorLabel;
  if (next.selected.length === 0) {
    groupPickerVisible.value = false;
  }
}

function handleTreeRowClick(label: string, event: MouseEvent) {
  if (editingLabel.value === label) return;
  const hasModifier = Boolean(event && (event.ctrlKey || event.metaKey || event.shiftKey));
  if (hasModifier || isMultiSelectMode.value) {
    handleUnifiedMultiSelect(label, event);
    return;
  }
  handleNodeTagClick(label, event);
}

function selectNodeSubtree(parentLabel: string) {
  const descendants = TagTreeService.collectDescendantRealLabels(parentLabel, virtualAllTags.value);
  const merged = new Set(multiSelectedTags.value);
  for (const d of descendants) {
    merged.add(d);
  }
  multiSelectedTags.value = Array.from(merged);
  lastMultiAnchor.value = parentLabel;
}

function selectAllVisibleMulti() {
  const visibleLabels = displayTreeNodes.value
    .filter(n => isNodeVisible(n))
    .map(n => n.label);
  const next = new Set(multiSelectedTags.value);
  for (const lbl of visibleLabels) {
    if (isVirtualNode(lbl)) {
      for (const d of TagTreeService.collectDescendantRealLabels(lbl, virtualAllTags.value)) {
        next.add(d);
      }
    } else {
      next.add(lbl);
    }
  }
  multiSelectedTags.value = Array.from(next);
}

function emitBatchFilter() {
  if (multiSelectedTags.value.length === 0) return;
  groupPickerVisible.value = false;
  saveCurrentPosition();
  emit('batch-filter-tags', [...multiSelectedTags.value]);
}

function emitBatchRemove() {
  if (multiSelectedTags.value.length === 0) return;
  groupPickerVisible.value = false;
  emit('batch-remove-tags', [...multiSelectedTags.value]);
}

function emitBatchMerge() {
  if (multiSelectedTags.value.length === 0) return;
  groupPickerVisible.value = false;
  emit('batch-merge-tags', [...multiSelectedTags.value]);
}

function handleAddToExistingGroup(groupId: string) {
  if (multiSelectedTags.value.length === 0) return;
  emit('batch-add-to-group', groupId, [...multiSelectedTags.value]);
  groupPickerVisible.value = false;
}

function handleCreateGroupFromSelection() {
  if (multiSelectedTags.value.length === 0) return;
  groupPickerVisible.value = false;
  emit('batch-create-group', [...multiSelectedTags.value]);
}
</script>
