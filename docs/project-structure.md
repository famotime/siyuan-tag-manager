# 思源标签管家 · 工程结构与架构映射 (Project Structure)

> 最新刷新日期：2026-12-06（第三轮重构收尾，v1.0.0）  
> 架构状态：分层解耦与单向数据流全面加固——状态编排拆分为 13 个职责内聚的 Composable，`TagConfigStore` 成为配置读写的全库唯一入口，`TagStyleModal` 消除 props 突变，测试套件覆盖 37 个 spec / 411 个用例。

---

## 1. 目录树全景

```text
siyuan-tag-manager/
├── docs/                                   # 核心设计、架构与重构文档
│   ├── project-structure.md                # [本文件] 模块结构与职责映射
│   ├── refactor-plan.md                    # 结构化代码重构执行计划与日志（三轮闭环）
│   └── ...                                 # 功能设计与路线图文档
├── src/                                    # 源代码目录（共 72 个文件）
│   ├── components/                         # UI 组件库
│   │   ├── dialogs/                        # 模态弹窗与浮动操作菜单（12 个）
│   │   │   ├── TagBatchDeleteModal.vue     # 批量/单条删除确认、影响统计、明细展开与引用复制弹窗
│   │   │   ├── TagBatchModal.vue           # 批量文档打标对话框（文档选取子域已抽离）
│   │   │   ├── TagCompanionBar.vue         # 相关推荐浮条（由 TagCompanionOverlay 挂载）
│   │   │   ├── TagConfirmModal.vue         # 通用自绘确认对话框（替代原生 window.confirm）
│   │   │   ├── TagGroupModal.vue           # 标签组维护对话框
│   │   │   ├── TagMergeModal.vue           # 标签重构与规范化合并对话框
│   │   │   ├── TagRenameModal.vue          # 标签重命名对话框
│   │   │   ├── TagReparentModal.vue        # 层级重构对话框
│   │   │   ├── TagRowMenu.vue              # 资产行内浮动右键/更多操作菜单
│   │   │   ├── TagSaveViewModal.vue        # 智能筛选视图命名保存弹窗
│   │   │   ├── TagSettingsModal.vue        # 偏好设置（删除策略与相关推荐双分区）
│   │   │   └── TagStyleModal.vue           # 双主题调色板与别名设置弹窗（单向数据流）
│   │   ├── tabs/                           # 工作台 Tab 与子面板（5 个）
│   │   │   ├── TagTreeView.vue             # TAB 1: 标签全景资产树（核心交互抽离至 5 个 Composable）
│   │   │   ├── TagFilterView.vue           # TAB 2: 多维交叉布尔筛选与卡片流
│   │   │   ├── TagGraphView.vue            # TAB 3: 认知图谱与生命周期时序分析
│   │   │   ├── TagHygieneView.vue          # TAB 4: 标签健康体检与一键治理
│   │   │   └── TagRefPromotePanel.vue      # 引用识别为标签诊断器（自包含子组件）
│   │   └── SiyuanTheme/                    # 原生主题防御与基础图标系统
│   │       ├── icons.ts                    # 显式线框 SVG 矢量定义表
│   │       └── SyLineIcon.vue              # 防 CSS 污染显式线框图标组件
│   ├── composables/                        # 响应式状态与逻辑复用层（13 个 Composable）
│   │   ├── useBatchDeleteFlow.ts           # 批量删除影响查询、明细懒加载、复制引用与执行进度流
│   │   ├── useDocSelection.ts              # 批量打标三模式文档选取/子文档扫描/目标合并
│   │   ├── useGraphInsights.ts             # 共现图谱加载、生命周期时序、关联筛选与保存组
│   │   ├── useHeatVisualization.ts         # 热度词云/排行榜范围过滤与字号分级换算
│   │   ├── useInlineRename.ts              # 全景树行内重命名校验与级联确认
│   │   ├── useModalOrchestration.ts        # 工作台弹窗编排与全局 Escape 分层关闭链
│   │   ├── useScrollPersistence.ts         # 全景树浏览位置保存/恢复
│   │   ├── useTagData.ts                   # 标签全库资产、元数据、配置同步与统一身份迁移协议
│   │   ├── useTagDeletion.ts               # 标签单条/批量删除执行与本地状态清理
│   │   ├── useTagFilter.ts                 # 多维布尔筛选条件流转、卡片跳转与智能视图
│   │   ├── useTagHygiene.ts                # 健康体检结果与自动化修复
│   │   ├── useTreeDragDrop.ts              # 拖拽层级重构状态机（三段指示线/落位确认）
│   │   └── useTreeMultiSelect.ts           # 全景树统一多选、虚拟父节点判定与加组弹框定位
│   ├── i18n/                               # 多语言资源（zh_CN.json / en_US.json）
│   ├── services/                           # 核心领域与基础设施服务层（23 个纯 TypeScript 模块）
│   │   ├── TagApiClient.ts                 # 内核 HTTP 传输客户端（postRaw 信封/request 规范化）
│   │   ├── TagBatchService.ts              # 批量打标 + executeBatchTagging 统一执行链路
│   │   ├── TagBlockAppender.ts             # 伴生采纳时块尾追加 #tag#
│   │   ├── TagCompanionCache.ts            # 共现图谱内存倒排索引缓存池
│   │   ├── TagCompanionOverlay.ts          # 伴生浮条视图挂载/定位/文档头 chip 注入
│   │   ├── TagCompanionRecommender.ts      # 相关推荐决策（上下文排除/缓存查询/兜底）
│   │   ├── TagCompanionService.ts          # 相关推荐全局事件检测与采纳调度
│   │   ├── TagCooccurrenceService.ts       # 共现图谱算法 + fetchCooccurrenceGraph 编排
│   │   ├── TagConfigStore.ts               # 配置统一存储（读-合并-写串行队列，防并发覆盖）
│   │   ├── TagCreationService.ts           # 标签创建校验与上下文注入
│   │   ├── TagDeletionService.ts           # 三种模式删除、影响统计、分组明细与双链引用格式化
│   │   ├── TagDocConverterService.ts       # 标签升格为主题聚合文档
│   │   ├── TagDomDecorator.ts              # 正文标签 DOM 属性装饰与 MutationObserver
│   │   ├── TagDropService.ts               # 拖拽打标：文档/块目标解析 + 全局拖放监听
│   │   ├── TagFilterEngine.ts              # 布尔筛选 SQL 构建 + queryMatchedBlocks 编排
│   │   ├── TagGovernanceService.ts         # 命名规范化、相似度聚类与健康体检引擎
│   │   ├── TagGroupService.ts              # 标签组 CRUD/上下文探测/组打标
│   │   ├── TagNavigationService.ts         # 块跳转：openTab + 滚动居中 + 高亮动效
│   │   ├── TagPinyinAliasService.ts        # 拼音首字母模糊匹配与多别名索引
│   │   ├── TagRefPromoteService.ts         # 扫描块引用匹配标签并批量写入文档属性
│   │   ├── TagTimelineService.ts           # 标签时序活跃度与生命周期统计
│   │   ├── TagTreeService.ts               # 树状层级构建/拍平/重命名映射/统一多选计算
│   │   └── TagVisualService.ts             # 双主题色彩规则生成与动态样式注入
│   ├── styles/                             # 样式与设计系统
│   │   ├── components.scss                 # 工作台与组件共用 SCSS（含 is-top-N 语义色）
│   │   └── palette.ts                      # 8 组精调双主题预设色盘 + DEFAULT_GROUP_COLOR
│   ├── types/                              # TypeScript 静态类型与接口声明
│   │   ├── companion.ts                    # 相关推荐配置与候选类型
│   │   ├── tag.ts                          # 标签实体、节点、图谱、体检、删除影响数据模型
│   │   └── ui.ts                           # 视图 Tab、弹窗参数、菜单状态模型
│   ├── utils/                              # 通用工具函数（5 个）
│   │   ├── batchTagBridge.ts               # 文档树右键 → 侧栏轻量事件桥
│   │   ├── batchTagModalManager.ts         # 独立批量打标弹窗生命周期管理（含执行期 Esc 守卫）
│   │   ├── clipboard.ts                    # 系统剪贴板写入（Clipboard API + execCommand 降级）
│   │   ├── tagText.ts                      # 文本处理叶子工具（stripTagHash/parseIalTags/escapeSql*/escapeHtml）
│   │   └── tooltip.ts                      # 自适应微型 Tooltip 指令 (vTooltip)
│   ├── App.vue                             # 顶层轻量工作台骨架（994 行，聚焦视图切换与全局事件桥）
│   ├── env.d.ts                            # Vite/Vue 环境类型声明
│   ├── index.scss                          # 全局样式入口（徽章系统、防污染、主题变量）
│   ├── index.ts                            # 插件顶层入口（Dock 注册、图标、命令、原生设置、生命周期）
│   └── main.ts                             # Dock 面板挂载/卸载管理 (mountPanel)
├── tests/                                  # 自动化测试套件（Vitest，37 个 spec / 411 用例）
│   ├── helpers/
│   │   └── ssr.ts                          # SSR 渲染共享工具（createTestApp/renderComponent + tooltip 桩）
│   ├── mocks/
│   │   └── siyuan.ts                       # 思源内核 API 隔离桩（Plugin / Setting / showMessage）
│   ├── batch-tag-modal.spec.ts             # 独立批量弹窗生命周期与执行期 Esc 守卫单测
│   ├── clipboard.spec.ts                   # 剪贴板写入与降级路径单测
│   ├── main-dock.spec.ts                   # Dock 与宿主插件设置串行写入单测
│   ├── tag-api-client.spec.ts              # 传输客户端单测（信封/规范化/降级）
│   ├── tag-batch.spec.ts                   # 批量打标纯函数单测
│   ├── tag-companion-overlay.spec.ts       # 伴生浮条状态机与生命周期对称性
│   ├── tag-companion.spec.ts               # 伴生子系统四模块合并覆盖
│   ├── tag-config-store.spec.ts            # 配置读-合并-写与并发串行化回归
│   ├── tag-cooccurrence.spec.ts            # 共现图谱与算法单测
│   ├── tag-creation.spec.ts                # 标签创建单测
│   ├── tag-deletion.spec.ts                # 删除策略、批量影响与双链引用格式化单测
│   ├── tag-doc-converter.spec.ts           # 升格聚合文档单测
│   ├── tag-dom-decorator.spec.ts           # DOM 装饰器单测
│   ├── tag-drop.spec.ts                    # 拖拽打标单测
│   ├── tag-filter-engine.spec.ts           # 布尔筛选引擎单测
│   ├── tag-governance.spec.ts              # 治理规范与体检引擎单测
│   ├── tag-group.spec.ts                   # 标签组单测
│   ├── tag-navigation.spec.ts              # 块跳转单测
│   ├── tag-pinyin-alias.spec.ts            # 拼音别名检索单测
│   ├── tag-ref-promote.spec.ts             # 引用升格单测
│   ├── tag-text.spec.ts                    # 文本与 HTML 转义叶子工具单测
│   ├── tag-timeline-heat.spec.ts           # 时序活跃度单测
│   ├── tag-transport.spec.ts               # 传输层收敛与鉴权头回归单测
│   ├── tag-tree.spec.ts                    # 树形构建与统一多选算法单测
│   ├── tag-visual.spec.ts                  # 双主题样式规则单测
│   ├── ui-batch-delete-flow.spec.ts        # 批量删除编排流单测
│   ├── ui-components.spec.ts               # UI 组件 SSR 渲染与集成契约测试
│   ├── ui-composables.spec.ts              # 数据/筛选 Composable 契约测试
│   ├── ui-dialogs-behavior.spec.ts         # 五大核心弹窗行为与边界单测
│   ├── ui-doc-selection.spec.ts            # 文档选取子域单测
│   ├── ui-graph-insights.spec.ts           # 图谱与时序协调单测
│   ├── ui-modal-orchestration.spec.ts      # 弹窗编排与 Escape 优先级单测
│   ├── ui-ref-promote-panel.spec.ts        # 引用诊断子组件单测
│   ├── ui-tag-filter.spec.ts               # 筛选查询状态机竞态测试
│   ├── ui-tree-composables.spec.ts         # 全景树 4 Composable 单测
│   ├── ui-tree-multi-select.spec.ts        # 全景树多选状态域单测
│   └── ui-ux-line-icon.spec.ts             # 线框图标防污染单测
├── package.json                            # 依赖与脚本定义（v1.0.0）
├── plugin.json                             # 思源插件元数据配置（v1.0.0）
├── tsconfig.json                           # TypeScript 编译器配置
└── vite.config.ts                          # Vite 构建与打包配置
```

---

## 2. 分层架构职责映射

| 分层 | 包含模块 / 目录 | 核心职责 | 依赖方向 |
| :--- | :--- | :--- | :--- |
| **表现层 (Presentation)** | `src/App.vue`<br>`src/components/tabs/*`<br>`src/components/dialogs/*` | UI 呈现与单向数据流交互；`TagStyleModal` 等全部编辑弹窗采用本地态 + payload 事件回传，杜绝 `props` 突变 | 依赖 Composables 与 Types |
| **状态编排层 (Composables)** | `src/composables/*`（13 个） | 跨组件域（数据/删除/筛选/体检）与工作台/树子域（批量删除流、图谱洞察、弹窗编排、文档选取、树交互 ×5） | 依赖 Services 与 Types；组件生命周期钩子按需带 `getCurrentInstance()` 守卫 |
| **纯领域服务层 (Domain Services)** | `src/services/*`（21 个领域模块） | 纯算法与领域编排：树构建与多选、SQL 组装、拼音匹配、Jaccard 关联、时序分析、体检诊断、相关推荐、影响分析 | 无 UI 依赖；网络访问经 `transport`/`requestFn` 注入 |
| **基础设施与适配层 (Infrastructure)** | `src/services/TagApiClient.ts`<br>`src/services/TagConfigStore.ts`<br>`src/index.ts`<br>`src/main.ts` | 内核 HTTP 传输（唯一 `fetch` 出口）、配置串行读-合并-写存储（唯一配置写入口）、Dock/快捷键/顶栏/原生设置 | 唯一允许触碰 `fetch` 与思源宿主 API 的层 |
| **共享工具层 (Utils)** | `src/utils/tagText.ts`<br>`src/utils/clipboard.ts`<br>`src/utils/tooltip.ts`<br>`src/utils/batchTagBridge.ts`<br>`src/utils/batchTagModalManager.ts` | 标签文本与 HTML 转义叶子工具、剪贴板降级工具、Tooltip 指令、批量弹窗事件桥与管理器 | 叶子模块，被各层引用 |
| **设计系统层 (Design System)** | `src/styles/*`<br>`src/index.scss`<br>`src/components/SiyuanTheme/*` | 双主题 WCAG AA+ 色彩、语义变量（`--tm-badge-*`）、防污染线框图标、`v-tooltip` 规范 | 全局应用 |

### 关键依赖治理成果（第二、三轮累计）

1. **配置写入唯一入口**：工作台与 `src/index.ts` 原生设置统一经 `TagConfigStore.updateConfig` 串行读-合并-写，彻底消除并发覆盖与部分字段丢失风险。
2. **标签身份迁移唯一协议**：`useTagData.handleBatchReparent`、`handleRenameTag`、`confirmMerge`、`onAutoResolveIssue`、`handleAutoNormalizeTag` 全部收敛至 `migrateTagReferences` + `syncAfterTagIdentityChange`，保证别名合并、子标签级联、组内去重与样式重放严格一致。
3. **传输与文本处理唯一实现**：全库唯一 `fetch` 出口在 `TagApiClient.postRaw/request`；`utils/tagText.ts` 收敛 `#` 剥离、IAL 解析、SQL 转义与 `escapeHtml` XSS 清洗。
4. **单向数据流与守则合规**：全部表单弹窗消除 `props.state` 突变；静态提示全面使用 `v-tooltip`；全库零 Vue 生命周期 warning，ESLint 0 error / 0 warning。

---

## 3. 三轮重构核心指标对比

| 指标 | 首轮重构前 (2026-09) | 第二轮后 (2026-11) | 第三轮后 (2026-12) |
| :--- | :--- | :--- | :--- |
| `App.vue` 行数 | 2,728 行（巨石） | 865 行（后续演进回升至 1,159 行） | **994 行**（抽离批量删除流与图谱洞察） |
| `TagTreeView.vue` 行数 | — | 1,012 行（后续演进回升至 1,269 行） | **1,142 行**（抽离统一多选状态域） |
| `useTagData.ts` 行数 | — | 703 行 | **580 行**（抽离 `useTagDeletion` 并收敛迁移协议） |
| Composable 数量 | 3 个 | 9 个 | **13 个** |
| 配置写入与弹窗单向流 | 分散覆盖 | `TagConfigStore`（仅工作台） | **全库统一**（含 `index.ts`）+ **全部弹窗消除 props 突变** |
| 测试套件与警告 | 14 套 / 69 用例 | 31 套 / 328 用例 | **37 套 / 411 用例（全绿、零 Vue warning）** |
| ESLint 静态检查 | 未全覆盖 | — | **0 error / 0 warning** |

---

## 4. 开发与验证命令

```bash
pnpm test              # 运行 Vitest 全量测试（37 套 / 411 用例）
pnpm test:watch        # 监听模式
pnpm typecheck         # TypeScript 静态检查（tsc --noEmit）
pnpm exec eslint src tests  # ESLint 代码规范检查
pnpm build             # 生产打包（产物 dist/ + package.zip）
pnpm dev               # 监听模式热重载构建
```

> 架构细节与重构决策记录见 [refactor-plan.md](./refactor-plan.md)。
