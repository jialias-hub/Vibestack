const fs = require('node:fs');
const path = require('node:path');

const projectRoot = process.cwd();
const docsRoot = path.join(projectRoot, 'docs', 'project-documents');
const seedRoot = path.join(docsRoot, 'dkb-seed');
const readmePath = path.join(docsRoot, 'README.md');
const corpusJsonPath = path.join(seedRoot, 'project-documents-corpus-v1.json');
const corpusMdPath = path.join(seedRoot, 'project-documents-corpus-v1.md');

function walk(dir) {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const absolutePath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      result.push(...walk(absolutePath));
      continue;
    }
    if (entry.isFile() && entry.name.endsWith('.md')) {
      result.push(absolutePath);
    }
  }
  return result;
}

function inferAuthorRole(fileName) {
  if (fileName.includes('-Verdo')) return '架构裁决';
  if (fileName.includes('-Tracewatch') || fileName.includes('-TraceWatch')) return '真实复验';
  if (fileName.includes('-Adrian')) return '技术治理';
  if (fileName.includes('-Pidan')) return '产品与总基线';
  if (fileName.includes('-Kepler')) return 'DKB / PDE';
  if (fileName.includes('-Ampere')) return '实现执行';
  if (fileName.includes('-Codex')) return '整理与迁移';
  return '未标注';
}

function includesAny(text, items) {
  return items.some((item) => text.includes(item));
}

function inferModulePrimary(relativePath) {
  const fileName = path.basename(relativePath);
  const normalized = relativePath.replaceAll('\\', '/');
  if (normalized.includes('/archive/school-safety/')) return 'school-pack';
  if (normalized.includes('/archive/tados-validations/')) return 'runtime-validation';
  if (normalized.includes('/archive/tmp/')) return 'temporary';
  if (includesAny(fileName, ['DKB', 'Source-Registry', 'Registry-Persistence', 'External-Connector', 'Webpage-Connector'])) return 'dkb';
  if (fileName.includes('PDE')) return 'pde';
  if (fileName.includes('PMA')) return 'pma';
  if (includesAny(fileName, ['Pack-Contract', 'SchoolPack', 'School Rule', 'SchoolPack-'])) return 'pack';
  if (includesAny(fileName, ['Repair', 'draft-checker', '天气', 'dismissal_1m', 'Task63后关键优化合并真实复验', '旧固定链路拆除后真实复验'])) return 'runtime';
  if (includesAny(fileName, ['主链', '核心架构', '总设计', '当前阶段', '总控看板', '清理与修护'])) return 'platform';
  if (includesAny(fileName, ['用户端产品控制台', 'TrustedAIDecisionOS'])) return 'product';
  if (fileName.includes('工作区迁移路径兼容')) return 'governance';
  if (fileName.includes('1530') || fileName.includes('gradeOralStylePlan')) return 'school-pack';
  return 'platform';
}

function inferDocType(relativePath) {
  const fileName = path.basename(relativePath);
  const normalized = relativePath.replaceAll('\\', '/');
  if (normalized.endsWith('/README.md')) return '目录说明';
  if (normalized.includes('/archive/tmp/')) return '临时检查';
  if (normalized.includes('/archive/')) return '历史归档';
  if (includesAny(fileName, ['核心架构', '总设计', '当前阶段', '总控看板', 'TrustedAIDecisionOS', '用户端产品控制台', '清理与修护'])) return '总基线';
  if (includesAny(fileName, ['主链宪法', 'Pack-Contract-v1-Adrian', '全盘架构冲突审计'])) return '治理基线';
  if (includesAny(fileName, ['裁决', '任务单', '升级清单', '改动顺序表'])) return '裁决 / 任务';
  if (includesAny(fileName, ['真实复验', '复验口径修正', '静态审计'])) return '复验 / 审计';
  if (includesAny(fileName, ['DKB', 'PDE'])) return '建包期设计';
  if (fileName.includes('工作区迁移路径兼容')) return '迁移治理';
  return '专题文档';
}

function inferStatus(relativePath) {
  const normalized = relativePath.replaceAll('\\', '/');
  if (normalized.includes('/archive/tmp/')) return 'archive-temp';
  if (normalized.includes('/archive/school-safety/')) return 'archive-school';
  if (normalized.includes('/archive/tados-validations/')) return 'archive-validation';
  if (normalized.includes('/archive/')) return 'archive';
  return 'active';
}

function inferKnowledgeTier(relativePath, docType, status) {
  const fileName = path.basename(relativePath);
  if (status === 'archive-temp') return 'tier_4_temp';
  if (status.startsWith('archive')) return 'tier_3_history';
  if (includesAny(fileName, ['核心架构', '总设计', '当前阶段', '主链宪法', 'Pack-Contract-v1-Adrian', 'TrustedAIDecisionOS', '用户端产品控制台', '清理与修护', '总控看板'])) {
    return 'tier_1_foundation';
  }
  if (includesAny(docType, ['裁决 / 任务', '治理基线', '建包期设计'])) return 'tier_2_decision';
  if (docType === '复验 / 审计') return 'tier_2_validation';
  return 'tier_2_decision';
}

function inferUseCases(entry) {
  const tags = [];
  if (entry.knowledgeTier === 'tier_1_foundation') tags.push('先读基线');
  if (entry.docType === '裁决 / 任务') tags.push('做任务前先看');
  if (entry.docType === '复验 / 审计') tags.push('复盘问题时看');
  if (entry.modulePrimary === 'dkb') tags.push('建包期知识链');
  if (entry.modulePrimary === 'pma') tags.push('请求期策略入口');
  if (entry.modulePrimary === 'runtime') tags.push('运行期排障');
  if (entry.status.startsWith('archive')) tags.push('历史追溯');
  return tags;
}

function inferKeywords(entry) {
  const fileName = path.basename(entry.relativePath, '.md');
  const base = fileName
    .replace(/^TADOS-/, '')
    .replace(/^SchoolSafety-/, '')
    .replace(/^SchoolPack-/, '')
    .replace(/-v\d.*$/, '')
    .split(/[-_]/)
    .filter(Boolean);
  const keywords = new Set(base.concat([
    entry.modulePrimary,
    entry.docType,
    entry.authorRole,
    entry.status
  ]));
  return Array.from(keywords).slice(0, 12);
}

function deriveEntry(relativePath) {
  const fileName = path.basename(relativePath);
  const title = fileName.replace(/\.md$/, '');
  const authorRole = inferAuthorRole(fileName);
  const modulePrimary = inferModulePrimary(relativePath);
  const docType = inferDocType(relativePath);
  const status = inferStatus(relativePath);
  const knowledgeTier = inferKnowledgeTier(relativePath, docType, status);
  const entry = {
    docId: title
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '_')
      .replace(/^_+|_+$/g, ''),
    title,
    relativePath: relativePath.replaceAll(path.sep, '/'),
    status,
    docType,
    modulePrimary,
    authorRole,
    knowledgeTier
  };
  entry.useCases = inferUseCases(entry);
  entry.keywords = inferKeywords(entry);
  return entry;
}

function groupBy(entries, key) {
  const map = new Map();
  for (const entry of entries) {
    const groupKey = entry[key];
    if (!map.has(groupKey)) map.set(groupKey, []);
    map.get(groupKey).push(entry);
  }
  return map;
}

function sortEntries(entries) {
  const tierOrder = ['tier_1_foundation', 'tier_2_decision', 'tier_2_validation', 'tier_3_history', 'tier_4_temp'];
  const statusOrder = ['active', 'archive-validation', 'archive-school', 'archive', 'archive-temp'];
  return entries.slice().sort((a, b) => {
    const tierDiff = tierOrder.indexOf(a.knowledgeTier) - tierOrder.indexOf(b.knowledgeTier);
    if (tierDiff !== 0) return tierDiff;
    const statusDiff = statusOrder.indexOf(a.status) - statusOrder.indexOf(b.status);
    if (statusDiff !== 0) return statusDiff;
    if (a.modulePrimary !== b.modulePrimary) return a.modulePrimary.localeCompare(b.modulePrimary, 'zh-CN');
    return a.title.localeCompare(b.title, 'zh-CN');
  });
}

function buildReadme(entries) {
  const activeEntries = entries.filter((item) => item.status === 'active');
  const archiveEntries = entries.filter((item) => item.status !== 'active');
  const byModule = groupBy(activeEntries, 'modulePrimary');
  const foundation = activeEntries.filter((item) => item.knowledgeTier === 'tier_1_foundation');
  const decision = activeEntries.filter((item) => item.knowledgeTier === 'tier_2_decision');
  const validation = activeEntries.filter((item) => item.knowledgeTier === 'tier_2_validation');

  const quickRead = [
    '如果你要先理解 TAD OS 整体方向：先读 `TADOS-核心架构图谱与数据流基线-v1-Pidan.md`、`TADOS-总设计基线与阶段路线-v1-Pidan.md`、`TADOS-当前阶段评估与下一阶段路线图-v2-Pidan.md`。',
    '如果你要先理解主链边界：先读 `TADOS-主链宪法-v1-Adrian.md`、`TADOS-Pack-Contract-v1-Adrian.md`、`TADOS-主链与SchoolPack全盘架构冲突审计-v1-Adrian.md`。',
    '如果你要查 DKB / PDE：先读 `TADOS-DKBv1-Kepler建包期知识链MVP-v1-task_034-Kepler.md`、`TADOS-PDE-Input-Contract-v1-task_035-Kepler.md`。',
    '如果你要查运行期问题：先看 `TADOS-obligation单一化与admitted-fact通用桥合并裁决-v1-task_077-Verdo.md`、天气和 dismissal 相关真实复验文档。',
    '如果你要追历史 School 试点细节：进入 `archive/school-safety/`，不要把那里的文档当成现役基线。'
  ];

  const moduleTitles = {
    platform: '平台与总基线',
    product: '产品与长期边界',
    dkb: 'DKB 建包期知识链',
    pde: 'PDE 决策层',
    pma: 'PMA 请求策略层',
    pack: 'Pack 合同与治理',
    'school-pack': 'School 试点专项',
    runtime: '运行期与生成链',
    'runtime-validation': '历史复验',
    governance: '治理与迁移',
    temporary: '临时检查'
  };

  const lines = [];
  lines.push('# Project Documents 导航索引');
  lines.push('');
  lines.push('这不是普通目录清单，而是 `docs/project-documents` 的知识导航层。');
  lines.push('目标有三个：');
  lines.push('');
  lines.push('- 让人可以按内容、用途、模块快速找到文档');
  lines.push('- 让现役基线、裁决、复验、历史归档彼此分开');
  lines.push('- 让这一目录天然可以作为 `DKB` 的第一块试验田');
  lines.push('');
  lines.push('## 一、当前结构');
  lines.push('');
  lines.push(`- 现役文档：${activeEntries.length} 份`);
  lines.push(`- 历史归档：${archiveEntries.length} 份`);
  lines.push(`- DKB 种子清单：\`${path.relative(docsRoot, corpusJsonPath).replaceAll(path.sep, '/')}\``);
  lines.push(`- DKB 人工清单：\`${path.relative(docsRoot, corpusMdPath).replaceAll(path.sep, '/')}\``);
  lines.push('- DKB 试验田说明：`dkb-seed/README.md`');
  lines.push('');
  lines.push('## 二、分类规则');
  lines.push('');
  lines.push('| 维度 | 含义 |');
  lines.push('| --- | --- |');
  lines.push('| `knowledgeTier` | 知识层级：总基线 / 裁决 / 复验 / 历史归档 / 临时检查 |');
  lines.push('| `docType` | 文档用途：总基线、治理基线、裁决、复验、建包期设计等 |');
  lines.push('| `modulePrimary` | 主归属模块：platform / dkb / pde / pma / pack / runtime / product |');
  lines.push('| `status` | 文档状态：active / archive-* |');
  lines.push('| `authorRole` | 作者在项目中的角色：产品基线、技术治理、架构裁决、真实复验等 |');
  lines.push('');
  lines.push('## 三、最快读法');
  lines.push('');
  for (const item of quickRead) {
    lines.push(`- ${item}`);
  }
  lines.push('');
  lines.push('## 四、现役文档按知识层级');
  lines.push('');
  const tierSections = [
    ['tier_1_foundation', 'Tier 1 / 现役总基线', foundation],
    ['tier_2_decision', 'Tier 2 / 裁决与治理', decision],
    ['tier_2_validation', 'Tier 2 / 真实复验', validation]
  ];
  for (const [, title, sectionEntries] of tierSections) {
    lines.push(`### ${title}`);
    lines.push('');
    for (const entry of sortEntries(sectionEntries)) {
      lines.push(`- \`${entry.relativePath}\`｜${entry.modulePrimary}｜${entry.docType}｜${entry.authorRole}`);
    }
    lines.push('');
  }
  lines.push('## 五、现役文档按模块');
  lines.push('');
  for (const [moduleName, sectionEntries] of Array.from(byModule.entries()).sort((a, b) => a[0].localeCompare(b[0], 'zh-CN'))) {
    lines.push(`### ${moduleTitles[moduleName] || moduleName}`);
    lines.push('');
    for (const entry of sortEntries(sectionEntries)) {
      lines.push(`- \`${entry.relativePath}\`｜${entry.docType}｜${entry.authorRole}`);
    }
    lines.push('');
  }
  lines.push('## 六、归档区说明');
  lines.push('');
  lines.push('- `archive/school-safety/`：School 试点历史过程文档，只用于追溯，不再作为现役基线');
  lines.push('- `archive/tados-validations/`：已归档的 TAD OS 历史复验文档');
  lines.push('- `archive/tmp/`：临时检查和中间草稿，不应进入现役知识判断');
  lines.push('');
  lines.push('## 七、作为 DKB 试验田怎么用');
  lines.push('');
  lines.push('- 首先把 `project-documents-corpus-v1.json` 当作文档注册表');
  lines.push('- `tier_1_foundation` 作为高权重基线知识');
  lines.push('- `tier_2_decision` 作为裁决与模块边界知识');
  lines.push('- `tier_2_validation` 作为复验证据知识');
  lines.push('- `tier_3_history` 只作为低权重历史追溯，不参与主判');
  lines.push('- `tier_4_temp` 默认不入主知识库');
  lines.push('');
  lines.push('## 八、维护规则');
  lines.push('');
  lines.push('- 新文档进入 `project-documents` 时，优先判断它是基线、裁决、复验还是归档');
  lines.push('- 现役文档只保留真正会改变当前判断的内容');
  lines.push('- 历史过程文档优先进入 `archive/`，不要继续堆在主区');
  lines.push('- 更新目录后，重新运行：`node scripts/build-project-documents-catalog.js`');
  lines.push('');
  return `${lines.join('\n')}\n`;
}

function buildCorpusMarkdown(entries) {
  const lines = [];
  lines.push('# Project Documents Corpus v1');
  lines.push('');
  lines.push('这份文档是 `project-documents-corpus-v1.json` 的人工可读版，用于把 `project-documents` 直接当作 DKB 试验田。');
  lines.push('');
  lines.push('## 推荐入库权重');
  lines.push('');
  lines.push('- `tier_1_foundation`：最高权重');
  lines.push('- `tier_2_decision`：高权重');
  lines.push('- `tier_2_validation`：中高权重');
  lines.push('- `tier_3_history`：低权重，仅作追溯');
  lines.push('- `tier_4_temp`：默认不入主库');
  lines.push('');
  lines.push('## 文档清单');
  lines.push('');
  lines.push('| 标题 | 路径 | 层级 | 用途 | 模块 | 状态 |');
  lines.push('| --- | --- | --- | --- | --- | --- |');
  for (const entry of entries) {
    lines.push(`| ${entry.title} | \`${entry.relativePath}\` | ${entry.knowledgeTier} | ${entry.docType} | ${entry.modulePrimary} | ${entry.status} |`);
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
}

const allDocs = walk(docsRoot)
  .map((absolutePath) => path.relative(projectRoot, absolutePath))
  .filter((relativePath) => !relativePath.startsWith(`docs${path.sep}project-documents${path.sep}dkb-seed${path.sep}`))
  .filter((relativePath) => relativePath !== path.join('docs', 'project-documents', 'README.md'));

const entries = sortEntries(allDocs.map(deriveEntry));
const corpus = {
  schemaVersion: 'tados_project_documents_corpus_v1',
  generatedAt: new Date().toISOString(),
  root: 'docs/project-documents',
  notes: [
    '本清单用于把 project-documents 当作 DKB 第一块试验田。',
    'tier_1_foundation 是现役基线，tier_3_history 只用于低权重追溯。',
    'tier_4_temp 默认不进入主知识库。'
  ],
  entries
};

fs.mkdirSync(seedRoot, { recursive: true });
fs.writeFileSync(readmePath, buildReadme(entries), 'utf8');
fs.writeFileSync(corpusJsonPath, `${JSON.stringify(corpus, null, 2)}\n`, 'utf8');
fs.writeFileSync(corpusMdPath, buildCorpusMarkdown(entries), 'utf8');

console.log(`generated ${entries.length} catalog entries`);
