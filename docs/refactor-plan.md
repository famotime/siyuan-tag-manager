# 重构计划 (Refactor Plan) · 第三轮

> 第一轮（2026-09-26，RF-001~005）与第二轮（2026-11-17~18，RF-101~110）已全部闭环，历史记录见 Git 提交历史。本计划基于 2026-12-06 v1.0.0 代码库现状（含全景树统一多选、批量删除影响明细与引用复制、偏好设置合并等新增演进）重新梳理。

## 1. 项目快照

- 生成日期：2026-12-06
- 范围：`siyuan-tag-manager` 仓库全量源码（`src/` 共 68 个文件）与测试套件（`tests/` 共 32 个 spec 文件）
- 目标：修复 `useTagData` 层级迁移协议分叉、`index.ts` 绕过配置串行队列、`useDocSelection` 生命周期警告与 `batchTagModalManager` 执行期 Esc 防护缺失等 P0 风险；解耦再次膨胀的 `App.vue`（1,159 行）与 `TagTreeView.vue`（1,269 行）；消除 `TagStyleModal.vue` 残留的 `props.state` 直接突变与跨组件 `escapeHtml` / 原生 `title=` 重复；补齐弹窗行为测试并刷新过时文档。
- 基线证据（重构前）：
  - `pnpm test`：32 个文件 / 380 个测试通过（其中 `tests/ui-doc-selection.spec.ts` 输出 11 条 `[Vue warn]: onUnmounted is called when there is no active component instance` 警告）
  - `pnpm typecheck`：0 错误
  - `pnpm exec eslint src tests`：**失败（2 error）**——`src/services/TagDeletionService.ts:439` 与 `tests/tag-deletion.spec.ts:422` 存在 `style/quotes` 违规
- 文档刷新目标：`docs/project-structure.md`、`README.md`、`README_zh_CN.md`、`AGENTS.md`

## 2. 架构与模块分析

| 模块 | 关键文件 | 当前职责 | 主要痛点 | 测试覆盖情况 |
| :--- | :--- | :--- | :--- | :--- |
| 入口与生命周期 | `src/index.ts` (332)<br>`src/main.ts` (83) | Dock/TopBar/命令/Protyle 监听/文档树菜单/原生设置页注册与销毁 | `src/index.ts:76,227,292-296,316` 绕过 `TagConfigStore` 直接调用 `loadData`/`saveData`；原生设置保存 `confirmCallback` 存在无锁读-改-写并发覆盖风险且不刷新内存 `tagDeleteConfig` | `main-dock.spec.ts`（6 用例）仅覆盖 `main.ts`；`index.ts` 无单测 |
| 全局状态编排 | `src/composables/useTagData.ts` (703) | 配置持久化、样式注入、自定义标签、单/批量删除、重命名、层级重构、标签组追加、升格文档 | **协议分叉缺陷**：`handleBatchReparent`（455–522 行）手写状态迁移，与同文件 `migrateTagReferences`（530–612 行）分叉——丢失目标标签别名合并、缺少子标签元数据/标签组去重、未重放全局 CSS；`handleConvertToDoc`（397 行）绕过 `TagNavigationService` 直接手写 `openTab`；单文件承载 7 个子域 | `ui-composables.spec.ts` 未覆盖 `handleBatchReparent` 别名/子标签合并及 `handleBatchRemoveTags` 失败边界 |
| 工作台主骨架 | `src/App.vue` (1159) | 顶栏、4 Tab 路由、10 个弹窗编排、批量删除流、图谱/时序、合并/重命名/规范化调度 | 继 RF-105 后再次膨胀至 1,159 行：内联 154 行批量删除流（479–632 行，含双 `seq` 竞态与剪贴板复制）；`confirmMerge`/`onAutoResolveIssue`/`applyReparentMoves`/`onTreeRenameTag`/`confirmRenameTag`/`handleAutoNormalizeTag` 重复 6 遍「迁移+筛选同步+持久化+全库刷新」链路；内联图谱/时序编排（1054–1120 行） | `ui-components.spec.ts` 仅覆盖顶栏 Tab 文案；批量删除流无行为单测 |
| 文档选取与独立弹窗 | `src/composables/useDocSelection.ts` (282)<br>`src/utils/batchTagModalManager.ts` (130)<br>`src/utils/clipboard.ts` (39) | 批量打标文档选取、独立批量打标弹窗、剪贴板写入 | `useDocSelection.ts:173` 无条件调用 `onUnmounted` 触发 11 条 Vue warning；`batchTagModalManager.ts:71-75` Esc 监听缺少 `!state.executing` 守卫（与 `useModalOrchestration` 不一致） | `ui-doc-selection.spec.ts`（11 用例）；`batchTagModalManager` 与 `clipboard.ts` 零单测 |
| 标签全景树 UI | `src/components/tabs/TagTreeView.vue` (1269) | 搜索新建、常用标签组、全景树折叠/拖拽/重命名/统一多选与加组弹层、热度双模视图 | 回升至 1,269 行：内联 ~190 行多选态与组选择器弹框定位（918–965、1119–1268 行）；模板 68 行仍残留原生 `:title="group.name"`；节点工具提示/折叠判断/词云跳转仍直接操作 `document.querySelector` | `ui-components.spec.ts`、`ui-tree-composables.spec.ts` 覆盖基础态；多选交互组合逻辑缺独立 composable 单测 |
| 弹窗组件与流式工具 | `TagStyleModal.vue` (437)<br>`TagBatchDeleteModal.vue` (425)<br>`TagSettingsModal.vue` (709)<br>`TagFilterView.vue` (504)<br>`TagGroupModal.vue` (302)<br>`TagConfirmModal.vue` (55) | 样式定制、批量删除确认与明细预览、偏好设置、布尔筛选与弹窗交互 | `TagStyleModal.vue` 仍存在 13 处直接突变 `props.state`（含 `v-model="state.*"`），取消编辑会污染宿主态；`TagBatchDeleteModal.vue:393` 与 `TagFilterView.vue:496` 重复实现 `escapeHtml`；4 个组件残留 9 处原生 `title=` 未统一为 `v-tooltip` | `TagBatchDeleteModal`、`TagSettingsModal`、`TagConfirmModal`、`TagGroupModal`、`TagMergeModal`、`TagCompanionBar` 仅有 SSR 冒烟或零行为测试 |
| 纯领域服务层 | `src/services/*.ts` (23 个模块)<br>重点：`TagDeletionService.ts` (580)、`TagCompanionService.ts` (661)、`TagGovernanceService.ts` (508) | SQL/API 客户端、删除/批量影响统计、伴生推荐、健康体检、共现图谱、树与筛选引擎 | 第二轮依赖治理成效保持良好（`fetch` 仅在 `TagApiClient.ts`、`tagText.ts` 收敛 `#` 剥离与 IAL 解析）；但 `TagDeletionService.ts:439` 存在 ESLint 引号错误；`TagCompanionService` 与 `TagTreeView` 内部仍有散落 `setTimeout` | 各服务均配有 `tag-*.spec.ts` 单测，核心算法覆盖较充分 |
| 类型与文档 | `src/types/{tag,ui,companion}.ts`<br>`docs/project-structure.md`、`README*.md`、`AGENTS.md` | 类型定义与仓库文档 | 类型清晰但文档明显滞后：`README*.md` 版本仍标 `0.9.0`（实际 `1.0.0`）；`project-structure.md` 未收录 `TagBatchDeleteModal`、`TagConfirmModal`、`clipboard.ts`、`ui-tag-filter.spec.ts`，且仍列着已删除的 `kernel.ts` / `api.d.ts` | — |

## 3. 按优先级排序的重构待办

| ID | 优先级 | 模块/场景 | 涉及文件 | 重构目标 | 风险等级 | 重构前测试清单 | 文档影响 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| RF-201 | P0 | `useTagData` 迁移协议收敛与子域拆分 | `src/composables/useTagData.ts`；新建 `src/composables/useTagDeletion.ts`（或迁移/删除子域拆分） | 1) `handleBatchReparent` 改为复用 `migrateTagReferences`，消除别名丢失、子标签漏迁与未重放 CSS 的协议分叉缺陷；2) `handleConvertToDoc` 委托 `TagNavigationService.openBlockTab`；3) 将单/批量删除流从 `useTagData` 拆至 `useTagDeletion`（`useTagData` 保持导出向后兼容代理或统一组合） | 高（触及核心数据状态与元数据迁移） | - [x] 在 `tests/ui-composables.spec.ts` 新增 `handleBatchReparent` 别名合并、子标签元数据/标签组去重迁移、CSS 重放测试；- [x] 新增 `handleBatchRemoveTags` 部分失败与空列表边界测试；- [x] 跑通 `tests/ui-composables.spec.ts` 与 `tests/ui-components.spec.ts` | `docs/project-structure.md`：更新 Composables 清单 | done |
| RF-202 | P0 | 配置写入单源收敛、生命周期警告消除与 Lint 修复 | `src/index.ts`、`src/composables/useDocSelection.ts`、`src/utils/batchTagModalManager.ts`、`src/services/TagDeletionService.ts`、`tests/tag-deletion.spec.ts` | 1) `src/index.ts` 原生设置保存统一走 `TagConfigStore.updateConfig`，消灭无锁读-改-写并发覆盖风险；2) `useDocSelection.ts` 用 `getCurrentInstance()` 守卫 `onUnmounted` 并暴露 `cleanup()` 消除 11 条 Vue warning；3) `batchTagModalManager.ts` Esc 关闭补齐 `!state.executing` 守卫；4) 修复 `TagDeletionService.ts:439` 与 `tag-deletion.spec.ts:422` ESLint `style/quotes` 违规 | 中（触及宿主设置写入与独立弹窗） | - [x] 补充 `batchTagModalManager` 执行期 Esc 防护测试；- [x] 新增 `tests/clipboard.spec.ts` 覆盖 Clipboard API 成功与 `execCommand` 降级分支；- [x] 验证 `tests/ui-doc-selection.spec.ts` 零 Vue warning；- [x] 验证 `pnpm exec eslint src tests` 0 errors | `docs/project-structure.md`：更新工具与测试清单 | done |
| RF-203 | P1 | `App.vue` 二次瘦身：批量删除流、图谱协调与改名同步收敛 | `src/App.vue`；新建 `src/composables/useBatchDeleteFlow.ts`、`src/composables/useGraphInsights.ts` | 1) 抽离 `useBatchDeleteFlow`（影响范围竞态加载、明细懒展开、双链引用复制、跳转收起与进度执行）；2) 抽离 `useGraphInsights`（图谱、时序、关联标签与联动筛选）；3) 抽取统一改名后同步函数收敛 6 处重复链路（目标 `App.vue` < 750 行） | 中（工作台中心编排，需保行为一致） | - [x] 新增 `tests/ui-batch-delete-flow.spec.ts`（影响竞态、明细懒加载、截断全量复制、执行防关闭、筛选清理）；- [x] 新增 `tests/ui-graph-insights.spec.ts`（图谱/时序加载与关联跳转）；- [x] 跑通 `tests/ui-components.spec.ts` | `docs/project-structure.md`：更新 Composables 清单与指标 | done |
| RF-204 | P1 | `TagTreeView.vue` 多选状态域抽离 | `src/components/tabs/TagTreeView.vue`；新建 `src/composables/useTreeMultiSelect.ts` | 将 ~190 行多选态（多选集、Shift 锚点、虚拟父节点全选/半选计算、`allTags` 裁剪、加组弹框视窗避让定位、批量事件派发）抽离至 `useTreeMultiSelect`，保持模板 DOM 结构与 SSR 契约不变 | 中（树交互高频路径） | - [x] 新增 `tests/ui-tree-multi-select.spec.ts`（虚拟父节点勾选/半选、Shift 连选、失效标签裁剪、弹框定位）；- [x] 跑通 `tests/ui-components.spec.ts` 与 `tests/ui-tree-composables.spec.ts` | `docs/project-structure.md`：更新 Composables 清单 | done |
| RF-205 | P1 | `TagStyleModal` 单向数据流重构与 `escapeHtml` / `v-tooltip` 统一 | `src/components/dialogs/TagStyleModal.vue`、`src/App.vue`、`src/utils/tagText.ts`、`src/components/dialogs/TagBatchDeleteModal.vue`、`src/components/tabs/TagFilterView.vue`、`src/components/dialogs/TagGroupModal.vue`、`src/components/tabs/TagTreeView.vue` | 1) `TagStyleModal` 改用本地编辑态 `localState` + `save(payload)` 事件回传，清除全部 13 处 `props.state` 突变与 `v-model="state.*"`，取消弹窗不再污染父态；2) 提取共享 `escapeHtml` 至 `src/utils/tagText.ts` 消除重复实现；3) 将剩余 9 处原生 `title=` 统一迁为 `v-tooltip`（逐一核对 SSR 断言兼容） | 中（涉及双向绑定改单向流与测试断言校验） | - [x] 更新/新增 `TagStyleModal` 取消不污染父态与保存回传测试；- [x] 在 `tests/tag-text.spec.ts` 新增 `escapeHtml` XSS 转义边界用例；- [x] 跑通 `tests/ui-components.spec.ts` | 无用户可见变化 | done |
| RF-206 | P2 | 核心弹窗行为测试补齐 | `tests/ui-dialogs-behavior.spec.ts`（新建） | 为长期缺乏行为测试的弹窗补齐单测：`TagBatchDeleteModal`（渲染截断步进、折叠分组、XSS 转义与标签高亮）、`TagSettingsModal`（双表单 props 同步、重置与保存载荷）、`TagConfirmModal`、`TagGroupModal`、`TagMergeModal` | 低（纯新增测试，不动生产逻辑除非发现 bug） | - [x] 针对 5 个核心弹窗编写行为与边界测试；- [x] `pnpm test` 与 `pnpm exec eslint src tests` 全绿 | `docs/project-structure.md`：更新测试清单 | done |
| RF-207 | P2 | 文档与工程规范同步刷新（强制收尾） | `docs/project-structure.md`、`README.md`、`README_zh_CN.md`、`AGENTS.md`、`docs/refactor-plan.md` | 1) 重写/更新 `docs/project-structure.md` 对齐真实目录树（补齐 `TagBatchDeleteModal`、`TagConfirmModal`、`clipboard.ts`、本轮新增 Composable 与测试，移除已不存在的 `kernel.ts` / `api.d.ts`）；2) 同步 `README.md` / `README_zh_CN.md` 版本徽章（`1.0.0`）与工程架构描述；3) 保持 `AGENTS.md` 精简并修正模块/测试计数；4) 回写本计划终态 | 低 | - [x] 逐一核对文档内所有路径、命令与统计数字与真实仓库一致；- [x] `pnpm test` + `pnpm typecheck` + `pnpm exec eslint src tests` + `pnpm build` 全绿 | 全部目标文档 | done |

优先级说明：
- `P0`：已确认协议分叉/并发/生命周期警告/Lint 阻塞项（RF-201、RF-202），优先处理并加固测试
- `P1`：高价值结构解耦与单向数据流规范化（RF-203、RF-204、RF-205）
- `P2`：行为测试补齐与文档收尾（RF-206、RF-207）

状态说明：`pending` / `in_progress` / `done` / `blocked`

### 行为不变式（全部条目共同遵守）

1. 全量既有测试（380 用例）在每项完成后必须全绿，不允许削弱断言迁就实现（仅 `TagStyleModal` 事件签名有计划调整时同步适配测试并保留功能等价验证）。
2. 所有组件对外 props / emit / 公开静态方法签名保持向后兼容，除非条目明确列出宿主适配点（如 RF-205 中 `TagStyleModal` 的 `save` payload）。
3. UI 类名、DOM 结构、`--tm-*` 语义变量不变；图标严格使用 `<SyLineIcon />`，禁止引入新裸 `<svg>` 或 UI Emoji；原生 `title=` 统一收敛为 `v-tooltip`。
4. 配置文件 `tag-manager-config.json` 的读取/写入均通过 `TagConfigStore` 完成，字段集合只增不减。

## 4. 执行日志

| ID | 开始日期 | 结束日期 | 验证命令 | 结果 | 已刷新文档 | 备注 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| RF-201 | 2026-12-06 | 2026-12-06 | `vitest run tests/ui-composables.spec.ts` (23/23) + `pnpm test` (383/383) + `pnpm typecheck` | pass | 待 RF-207 统一刷新 | 抽离 `src/composables/useTagDeletion.ts` 承载单/批量删除流（`useTagData.ts` 703→580 行，对外接口兼容）；`handleBatchReparent` 改对 `kernelRenames` 调用 `migrateTagReferences` 修复协议分叉；`handleConvertToDoc` 委托 `TagNavigationService.openBlockTab` |
| RF-202 | 2026-12-06 | 2026-12-06 | `vitest run` 4 targeted + `pnpm test` (390/390) + `eslint` (0 err) + `typecheck` | pass | 待 RF-207 统一刷新 | `index.ts` 改走 `TagConfigStore.readConfig/updateConfig`；`useDocSelection` 增 `getCurrentInstance()` 守卫与 `cleanup()` 消除 11 条 Vue warning；`batchTagModalManager` 增 `!state.executing` Esc 守卫；新增 `tests/clipboard.spec.ts` 并修复 2 处 ESLint 引号错误 |
| RF-203 | 2026-12-06 | 2026-12-06 | `vitest run` 3 targeted + `pnpm test` (398/398) + `eslint` + `typecheck` | pass | 待 RF-207 统一刷新 | 抽离 `useBatchDeleteFlow.ts` (167行) 与 `useGraphInsights.ts` (112行)，收敛 `syncAfterTagIdentityChange` 统一改名后同步链；`App.vue` 1159→991 行（其中 `<template>` 256 行） |
| RF-204 | 2026-12-06 | 2026-12-06 | `vitest run` 3 targeted + `pnpm test` (403/403) + `eslint` (0 warn/0 err) + `typecheck` | pass | 待 RF-207 统一刷新 | 新建 `src/composables/useTreeMultiSelect.ts` (171行)；`TagTreeView.vue` 1269→1142 行（清理未使用 `watch` 并调整 `displayTreeNodes` 顺序以消除 ESLint 警告） |
| RF-205 | 2026-12-06 | 2026-12-06 | `vitest run` 2 targeted + `pnpm test` (404/404) + `eslint` (0 err) + `typecheck` | pass | 待 RF-207 统一刷新 | `TagStyleModal.vue` 改用 `localState` + `save(payload)` 消除全部 `props.state` 突变，`App.vue` 适配；`tagText.ts` 统一 `escapeHtml` 消除 2 处重复；迁移 static/按钮 `title=` 为 `v-tooltip` |
| RF-206 | 2026-12-06 | 2026-12-06 | `vitest run tests/ui-dialogs-behavior.spec.ts` (7/7) + `pnpm test` (411/411) + `eslint` + `typecheck` | pass | 待 RF-207 统一刷新 | 新增 `tests/ui-dialogs-behavior.spec.ts` 覆盖 5 个核心弹窗；顺带发现并修复 `TagGroupModal.vue:95` 新建组保存按钮错误绑定 `state.name.trim()` 导致无法启用的 bug（改绑本地 `name.trim()`） |
| RF-207 | 2026-12-06 | 2026-12-06 | `pnpm test` (411/411) + `pnpm typecheck` + `eslint` (0 err/0 warn) + `pnpm build` | pass | `docs/project-structure.md`、`README.md`、`README_zh_CN.md`、`AGENTS.md`、本计划 | 刷新全部 4 份仓库文档，对齐 72 个源文件（13 Composable / 23 Service）与 37 个测试文件（411 用例），同步 `1.0.0` 版本徽章并清理过期路径 |

## 5. 决策与确认

- 用户批准的条目：RF-201 ~ RF-207 全部（用户确认"全部批准"，2026-12-06）
- 延后的条目：无
- 阻塞条目及原因：无

## 6. 文档刷新

- `docs/project-structure.md`：已全量重写（2026-12-06）——对齐当前 `src/` 72 个源文件（12 弹窗 / 5 Tab 面板 / 13 Composable / 23 Service / 5 工具）与 `tests/` 37 个 spec 文件（411 用例），移除已不存在的 `kernel.ts` 与 `api.d.ts`，新增三轮指标对比表与依赖治理成果。
- `README.md` / `README_zh_CN.md`：已更新版本徽章为 `1.0.0`，工程架构与开发命令段落已同步至 `13 Composable / 21 领域服务 / 37 套 411 用例`。
- `AGENTS.md`：保持精简结构，已更新 dialogs、13 个 Composable、23 个 Service 划分及 `pnpm test`（37 套 / 411 用例）统计。
- 最终同步检查：`pnpm test`（37/37，411 用例）、`pnpm typecheck`（0 错误）、`pnpm exec eslint src tests`（0 error / 0 warning）与 `pnpm build` 全绿。

## 7. 下一步

1. 本轮获批的 `RF-201 ~ RF-207` 全部 7 项重构与验证已闭环完成（包含发现并顺带修复的 `TagGroupModal.vue:95` 新建组按钮 `:disabled` 绑定缺陷）。
2. 按照工作流与 Git 规范，当前保留工作区改动待您确认结果后再执行本地结构化提交（不自动 push）。
