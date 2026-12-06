import { TagApiClient } from './TagApiClient';
import { stripTagHash, parseIalTags, escapeSql } from '../utils/tagText';
import type {
  ITagBatchDeleteResult,
  ITagDeleteAffectedBlock,
  ITagDeleteAffectedBlocksResult,
  ITagDeleteAffectedDocGroup,
  ITagDeleteConfig,
  ITagDeleteImpact,
  ITagDeleteResult,
  ITagItem,
} from '../types/tag';
import { DEFAULT_TAG_DELETE_CONFIG } from '../types/tag';

/**
 * 标签删除与格式化清洗领域服务
 *
 * 核心特性：
 * 1. 严格支持段落内标签剥离“#”保持文字、用指定字符替代“#”及彻底删除三种模式；
 * 2. 区分正文块（非文档级）与文档根块（文档级标签属性）；
 * 3. 容错处理：批量更新时异常块跳过并汇总记录，保障全库数据安全。
 */
export class TagDeletionService {
  /**
   * 转义正则表达式特殊字符
   */
  public static escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * 获取删除模式的可读提示描述
   */
  public static getDeleteModeDescription(config: ITagDeleteConfig): string {
    const mode = config?.mode || DEFAULT_TAG_DELETE_CONFIG.mode;
    if (mode === 'remove_all') {
      return '彻底删除#及标签文字';
    }
    if (mode === 'replace_hash') {
      const rep = config.replaceWith || '';
      return rep ? `用"${rep}"替代#` : '保留文字并剥离#';
    }
    return '保留文字并剥离#';
  }

  /**
   * 将 Markdown 文本中指定的精确标签按删除策略进行格式化转换
   *
   * @param markdown 原始块 Markdown 文本
   * @param label 待删除的纯标签名称（无前后 #）
   * @param config 删除偏好配置
   */
  public static formatMarkdownForTagDeletion(
    markdown: string,
    label: string,
    config: ITagDeleteConfig,
  ): string {
    if (!markdown || !label) {
      return markdown;
    }

    const cleanLabel = stripTagHash(label);
    if (!cleanLabel) {
      return markdown;
    }

    // 精准匹配思源行内标签格式：#label#，避免误伤包含子路径的标签或普通文本
    const regex = new RegExp(`#${TagDeletionService.escapeRegex(cleanLabel)}#`, 'g');
    const mode = config?.mode || DEFAULT_TAG_DELETE_CONFIG.mode;

    if (mode === 'remove_all') {
      // 彻底删除模式：清除 #tag#，并适当压缩可能留下的多余连续空格
      return markdown.replace(regex, '').replace(/ {2,}/g, ' ');
    }

    if (mode === 'replace_hash') {
      const rep = config?.replaceWith !== undefined ? config.replaceWith : '';
      return markdown.replace(regex, `${rep}${cleanLabel}${rep}`);
    }

    // 默认 strip_hash 模式：剥离前后“#”，保留正文文字
    return markdown.replace(regex, cleanLabel);
  }

  /**
   * 清洗文档根块 IAL 中的 tags 属性字符串，移除指定标签
   *
   * @param existingTagsAttr 逗号分隔的现有标签字符串，如 "tech,vue,note"
   * @param label 待移除的标签
   */
  public static cleanDocTagsAttr(existingTagsAttr: string, label: string): string {
    if (!existingTagsAttr || !label) {
      return '';
    }
    const cleanLabel = stripTagHash(label);
    const tags = existingTagsAttr
      .split(',')
      .map(t => t.trim())
      .filter(t => Boolean(t) && t !== cleanLabel);

    return tags.join(',');
  }

  /**
   * 执行标签删除操作，协调非文档级正文块与文档级属性更新
   *
   * @param label 待删除的标签名称
   * @param config 标签删除策略配置
   * @param client API 通信客户端（支持测试注入）
   */
  public static async executeDeleteTag(
    label: string,
    config: ITagDeleteConfig,
    client: typeof TagApiClient = TagApiClient,
  ): Promise<ITagDeleteResult> {
    if (!label) {
      return { success: false, affectedBlocks: 0, errors: ['待删除的标签名不能为空'] };
    }

    const cleanLabel = stripTagHash(label);
    const mode = config?.mode || DEFAULT_TAG_DELETE_CONFIG.mode;

    // 若配置为彻底删除模式，直接委托给内核原生 removeTag 接口
    if (mode === 'remove_all') {
      try {
        await client.removeTag(cleanLabel);
        return { success: true, affectedBlocks: 1, errors: [] };
      } catch (err: any) {
        return { success: false, affectedBlocks: 0, errors: [`调用内核删除失败: ${err.message || err}`] };
      }
    }

    // 针对 strip_hash 与 replace_hash 模式：分别处理正文块与文档级标签
    const errors: string[] = [];
    let affectedBlocks = 0;
    const escapedLabel = escapeSql(cleanLabel);

    try {
      // 1. 查询全库引用该标签的非文档级正文块 (type != 'd')
      const blockQuerySql = `SELECT b.id, b.type, b.markdown `
        + `FROM spans s `
        + `INNER JOIN blocks b ON s.block_id = b.id `
        + `WHERE s.type LIKE '%tag%' AND s.content = '${escapedLabel}' AND b.type != 'd' `
        + `GROUP BY b.id;`;

      const blockRows: Array<{ id: string; type: string; markdown: string }> =
        await client.sqlQuery<{ id: string; type: string; markdown: string }>(blockQuerySql).catch(() => []);

      // 逐个更新非文档级正文块
      for (const row of blockRows) {
        try {
          let currentMd = row.markdown;
          if (!currentMd) {
            currentMd = await client.getBlockMarkdown(row.id);
          }
          const updatedMd = TagDeletionService.formatMarkdownForTagDeletion(currentMd, cleanLabel, config);
          if (updatedMd !== currentMd) {
            await client.updateBlock(row.id, updatedMd);
            affectedBlocks++;
          }
        } catch (blockErr: any) {
          errors.push(`更新正文块 [${row.id}] 失败: ${blockErr.message || blockErr}`);
        }
      }

      // 2. 查询包含该标签属性的文档根块 (type == 'd')
      const docQuerySql = `SELECT id, ial FROM blocks `
        + `WHERE type = 'd' AND ial LIKE '%tags=%${escapedLabel}%';`;

      const docRows: Array<{ id: string; ial: string }> =
        await client.sqlQuery<{ id: string; ial: string }>(docQuerySql).catch(() => []);

      for (const doc of docRows) {
        try {
          const rawTags = parseIalTags(doc.ial);
          if (rawTags) {
            const tagsList = rawTags.split(',').map(t => t.trim());
            if (tagsList.includes(cleanLabel)) {
              const cleanedTags = TagDeletionService.cleanDocTagsAttr(rawTags, cleanLabel);
              await client.setBlockAttrs(doc.id, { tags: cleanedTags });
              affectedBlocks++;
            }
          }
        } catch (docErr: any) {
          errors.push(`更新文档属性 [${doc.id}] 失败: ${docErr.message || docErr}`);
        }
      }

      return {
        success: errors.length === 0,
        affectedBlocks,
        errors,
      };
    } catch (err: any) {
      return {
        success: false,
        affectedBlocks,
        errors: [...errors, `删除标签全局任务异常: ${err.message || err}`],
      };
    }
  }

  /**
   * 清洗并去重标签名列表（保持首次出现顺序）
   */
  public static normalizeUniqueLabels(labels: string[]): string[] {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const raw of labels || []) {
      const clean = stripTagHash(raw);
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        result.push(clean);
      }
    }
    return result;
  }

  /**
   * 查询删除指定标签集合前的影响范围（非重复块数与文档数）
   * - 单标签优先复用内存中的 blockCount / docCount
   * - 多标签通过 SQL DISTINCT 聚合精确去重，失败时降级为内存估算
   */
  public static async queryDeleteImpact(
    labels: string[],
    allTags: ITagItem[] = [],
    client: typeof TagApiClient = TagApiClient,
  ): Promise<ITagDeleteImpact> {
    const cleanLabels = TagDeletionService.normalizeUniqueLabels(labels);
    if (cleanLabels.length === 0) {
      return { blockCount: 0, docCount: 0, tagCount: 0, estimated: false };
    }

    const tagMap = new Map<string, ITagItem>();
    for (const item of allTags) {
      tagMap.set(item.label, item);
    }

    if (cleanLabels.length === 1) {
      const hit = tagMap.get(cleanLabels[0]);
      if (hit && hit.blockCount !== undefined && hit.docCount !== undefined) {
        return {
          blockCount: hit.blockCount,
          docCount: hit.docCount,
          tagCount: 1,
          estimated: false,
        };
      }
    }

    try {
      const inClause = cleanLabels.map(l => `'${escapeSql(l)}'`).join(', ');
      const sql = `SELECT count(DISTINCT b.id) AS block_count, count(DISTINCT b.root_id) AS doc_count `
        + `FROM spans s `
        + `INNER JOIN blocks b ON s.block_id = b.id `
        + `WHERE s.type LIKE '%tag%' AND s.content IN (${inClause});`;

      const rows = await client.sqlQuery<{ block_count?: number; doc_count?: number }>(sql);
      return {
        blockCount: Number(rows?.[0]?.block_count ?? 0),
        docCount: Number(rows?.[0]?.doc_count ?? 0),
        tagCount: cleanLabels.length,
        estimated: false,
      };
    } catch {
      let blockCount = 0;
      let docCount = 0;
      for (const lbl of cleanLabels) {
        const hit = tagMap.get(lbl);
        if (hit) {
          blockCount += hit.blockCount ?? hit.count ?? 0;
          docCount += hit.docCount ?? hit.count ?? 0;
        }
      }
      return {
        blockCount,
        docCount,
        tagCount: cleanLabels.length,
        estimated: true,
      };
    }
  }

  /**
   * 查询待删除标签集合命中的块明细并按所属文档归类
   * - 默认最多加载 2000 条非重复块，传 limit=0 可拉取全量（用于复制全部引用）
   */
  public static async queryAffectedBlocks(
    labels: string[],
    client: typeof TagApiClient = TagApiClient,
    options: { limit?: number } = {},
  ): Promise<ITagDeleteAffectedBlocksResult> {
    const cleanLabels = TagDeletionService.normalizeUniqueLabels(labels);
    if (cleanLabels.length === 0) {
      return { groups: [], totalBlocks: 0, truncated: false };
    }

    const rawLimit = options.limit === undefined ? 2000 : options.limit;
    const limit = rawLimit > 0 ? Math.floor(rawLimit) : 0;
    const inClause = cleanLabels.map(l => `'${escapeSql(l)}'`).join(', ');
    const limitClause = limit > 0 ? ` LIMIT ${limit + 1}` : '';

    const sql = `SELECT b.id, b.root_id AS rootId, b.type, b.content, b.markdown, b.ial, d.content AS docTitle, `
      + `GROUP_CONCAT(DISTINCT s.content) AS matchedTagsRaw `
      + `FROM spans s `
      + `INNER JOIN blocks b ON s.block_id = b.id `
      + `LEFT JOIN blocks d ON b.root_id = d.id `
      + `WHERE s.type LIKE '%tag%' AND s.content IN (${inClause}) `
      + `GROUP BY b.id `
      + `ORDER BY d.content COLLATE NOCASE ASC, b.root_id ASC, b.sort ASC, b.updated DESC${limitClause};`;

    try {
      const rows = await client.sqlQuery<{
        id: string;
        rootId?: string;
        type?: string;
        content?: string;
        markdown?: string;
        ial?: string;
        docTitle?: string;
        matchedTagsRaw?: string;
      }>(sql);

      const safeRows = Array.isArray(rows) ? rows : [];
      const truncated = limit > 0 && safeRows.length > limit;
      const effectiveRows = truncated ? safeRows.slice(0, limit) : safeRows;

      const labelOrder = new Map<string, number>();
      cleanLabels.forEach((lbl, idx) => labelOrder.set(lbl, idx));

      const groups: ITagDeleteAffectedDocGroup[] = [];
      const groupMap = new Map<string, ITagDeleteAffectedDocGroup>();

      for (const row of effectiveRows) {
        if (!row?.id) continue;
        const rootId = row.rootId || row.id;
        const isDocAttr = row.type === 'd';
        const docTitle = (row.docTitle || (isDocAttr ? row.content : '') || '').trim() || '未命名文档';

        const rawMatched = String(row.matchedTagsRaw || '')
          .split(',')
          .map(s => s.trim())
          .filter(Boolean);
        const matchedSet = new Set<string>(rawMatched);
        const matchedTags = cleanLabels.filter(lbl => matchedSet.has(lbl));
        for (const t of rawMatched) {
          if (!labelOrder.has(t) && !matchedTags.includes(t)) {
            matchedTags.push(t);
          }
        }

        const block: ITagDeleteAffectedBlock = {
          id: row.id,
          rootId,
          docTitle,
          type: row.type || 'p',
          content: row.content || '',
          markdown: row.markdown || '',
          isDocAttr,
          matchedTags,
        };

        let group = groupMap.get(rootId);
        if (!group) {
          group = {
            rootId,
            docTitle,
            blocks: [],
          };
          groupMap.set(rootId, group);
          groups.push(group);
        }
        group.blocks.push(block);
      }

      return {
        groups,
        totalBlocks: effectiveRows.length,
        truncated,
      };
    } catch {
      return { groups: [], totalBlocks: 0, truncated: false };
    }
  }

  /**
   * 提取受影响块的单行缩略文本
   * 传入 focusLabels 时，若命中的 #标签# 位于长文本靠后位置，则自动截取标签前后上下文
   */
  public static getBlockThumbnailText(
    block: Pick<ITagDeleteAffectedBlock, 'content' | 'markdown' | 'isDocAttr' | 'matchedTags' | 'docTitle'>,
    focusLabels?: string[],
  ): string {
    if (block.isDocAttr) {
      const tagsText = (block.matchedTags || []).map(t => `#${t}#`).join(' ');
      return tagsText ? `文档属性: ${tagsText}` : `${block.docTitle || '未命名文档'}（文档属性）`;
    }
    const raw = (block.content || block.markdown || '').replace(/\s+/g, ' ').trim();
    if (!raw) {
      return '（空块 / 媒体块）';
    }

    const candidates = focusLabels && focusLabels.length > 0 ? focusLabels : (block.matchedTags || []);
    if (raw.length > 90 && candidates.length > 0) {
      let earliestIdx = -1;
      for (const lbl of candidates) {
        const clean = stripTagHash(lbl);
        if (!clean) continue;
        const idx = raw.indexOf(`#${clean}#`);
        if (idx !== -1 && (earliestIdx === -1 || idx < earliestIdx)) {
          earliestIdx = idx;
        }
      }
      if (earliestIdx > 60) {
        const start = Math.max(0, earliestIdx - 24);
        return `${start > 0 ? '...' : ''}${raw.slice(start)}`;
      }
    }

    return raw;
  }

  /**
   * 将按文档归类的受影响块格式化为思源双链引用列表 Markdown
   * 格式：## 文档名 \n\n - ((块ID "缩略文本"))
   */
  public static formatBatchDeleteRefsMarkdown(groups: ITagDeleteAffectedDocGroup[]): string {
    if (!groups || groups.length === 0) {
      return '';
    }

    const sections: string[] = [];
    for (const group of groups) {
      if (!group.blocks || group.blocks.length === 0) continue;
      const heading = `## ${(group.docTitle || '未命名文档').replace(/\s+/g, ' ').trim()}`;
      const lines = group.blocks.map((block) => {
        const rawText = TagDeletionService.getBlockThumbnailText(block);
        // 思源双链锚文本不允许换行与未转义英文双引号
        const sanitized = rawText.replace(/"/g, '\'').replace(/\s+/g, ' ').trim();
        const anchor = sanitized.length > 60 ? `${sanitized.slice(0, 57)}...` : sanitized;
        return `- ((${block.id} "${anchor || block.id}"))`;
      });
      sections.push(`${heading}\n\n${lines.join('\n')}`);
    }

    return sections.join('\n\n');
  }

  /**
   * 批量删除多个标签（支持进度回调与正文/文档属性合并写回优化）
   */
  public static async executeBatchDeleteTags(
    labels: string[],
    config: ITagDeleteConfig,
    onProgress?: (current: number, total: number, currentLabel: string) => void,
    client: typeof TagApiClient = TagApiClient,
  ): Promise<ITagBatchDeleteResult> {
    const cleanLabels = TagDeletionService.normalizeUniqueLabels(labels);
    if (cleanLabels.length === 0) {
      return { success: true, affectedBlocks: 0, deletedTags: [], errors: [] };
    }

    const mode = config?.mode || DEFAULT_TAG_DELETE_CONFIG.mode;
    const total = cleanLabels.length;

    // 彻底删除模式：逐个调用内核 removeTag（内核自带历史生成与防抖，逐条汇报进度）
    if (mode === 'remove_all') {
      const errors: string[] = [];
      const deletedTags: string[] = [];
      let affectedBlocks = 0;

      for (let i = 0; i < total; i++) {
        const label = cleanLabels[i];
        onProgress?.(i + 1, total, label);
        try {
          await client.removeTag(label);
          deletedTags.push(label);
          affectedBlocks++;
        } catch (err: any) {
          errors.push(`删除标签 "${label}" 失败: ${err?.message || err}`);
        }
      }

      return {
        success: errors.length === 0,
        affectedBlocks,
        deletedTags,
        errors,
      };
    }

    // strip_hash / replace_hash 模式：按块与文档合并更新，避免同块多次读写竞争
    const errors: string[] = [];
    let affectedBlocks = 0;
    const inClause = cleanLabels.map(l => `'${escapeSql(l)}'`).join(', ');
    const targetSet = new Set(cleanLabels);

    try {
      onProgress?.(0, total, cleanLabels[0]);

      const blockQuerySql = `SELECT b.id, b.type, b.markdown `
        + `FROM spans s `
        + `INNER JOIN blocks b ON s.block_id = b.id `
        + `WHERE s.type LIKE '%tag%' AND s.content IN (${inClause}) AND b.type != 'd' `
        + `GROUP BY b.id;`;

      const blockRows: Array<{ id: string; type: string; markdown: string }> =
        await client.sqlQuery<{ id: string; type: string; markdown: string }>(blockQuerySql).catch(() => []);

      const docQuerySql = `SELECT id, ial FROM blocks WHERE type = 'd' AND ial LIKE '%tags=%';`;
      const docRows: Array<{ id: string; ial: string }> =
        await client.sqlQuery<{ id: string; ial: string }>(docQuerySql).catch(() => []);

      const totalOps = Math.max(1, blockRows.length + docRows.length);
      let completedOps = 0;
      const reportOpProgress = () => {
        completedOps++;
        const mappedStep = Math.min(total, Math.max(1, Math.ceil((completedOps / totalOps) * total)));
        onProgress?.(mappedStep, total, cleanLabels[mappedStep - 1]);
      };

      for (const row of blockRows) {
        try {
          let currentMd = row.markdown;
          if (!currentMd) {
            currentMd = await client.getBlockMarkdown(row.id);
          }
          let updatedMd = currentMd;
          for (const lbl of cleanLabels) {
            updatedMd = TagDeletionService.formatMarkdownForTagDeletion(updatedMd, lbl, config);
          }
          if (updatedMd !== currentMd) {
            await client.updateBlock(row.id, updatedMd);
            affectedBlocks++;
          }
        } catch (blockErr: any) {
          errors.push(`更新正文块 [${row.id}] 失败: ${blockErr?.message || blockErr}`);
        }
        reportOpProgress();
      }

      for (const doc of docRows) {
        try {
          const rawTags = parseIalTags(doc.ial);
          if (rawTags) {
            const tagsList = rawTags.split(',').map(t => t.trim());
            const matched = tagsList.filter(t => targetSet.has(t));
            if (matched.length > 0) {
              let cleanedTags = rawTags;
              for (const lbl of matched) {
                cleanedTags = TagDeletionService.cleanDocTagsAttr(cleanedTags, lbl);
              }
              await client.setBlockAttrs(doc.id, { tags: cleanedTags });
              affectedBlocks++;
            }
          }
        } catch (docErr: any) {
          errors.push(`更新文档属性 [${doc.id}] 失败: ${docErr?.message || docErr}`);
        }
        reportOpProgress();
      }

      onProgress?.(total, total, cleanLabels[total - 1]);

      return {
        success: errors.length === 0,
        affectedBlocks,
        deletedTags: errors.length === 0 ? [...cleanLabels] : [],
        errors,
      };
    } catch (err: any) {
      return {
        success: false,
        affectedBlocks,
        deletedTags: [],
        errors: [...errors, `批量删除标签任务异常: ${err?.message || err}`],
      };
    }
  }
}
