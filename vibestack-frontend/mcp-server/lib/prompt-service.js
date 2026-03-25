import { assistPromptGeneration } from './llm-service.js';
import { assessContentSafety } from './content-safety.js';

export async function generateVibePrompt({ startupIdea, variantName = 'standard', stack, parsedQuery, options = {} }) {
  const safety = assessContentSafety(startupIdea);
  if (safety.contentSafetyViolation) {
    return {
      ...safety,
      prompt: '',
      summary: safety.violationReason,
      source: 'blocked',
      constraints: buildConstraints(parsedQuery, options),
      vibeCodingPrompt: null,
    };
  }

  const constraints = buildConstraints(parsedQuery, options);
  const stackSummary = buildStackSummary(stack);
  const basePrompt = buildBasePrompt({ startupIdea, variantName, stackSummary, constraints });

  if (options.enableLLM === false) {
    return {
      ...safety,
      prompt: basePrompt,
      summary: '规则生成的 Prompt',
      source: 'rules',
      constraints,
      vibeCodingPrompt: {
        content: basePrompt,
        toolCompatibilityCheck: '符合 Vibe Coding 工具解析规则的基础结构',
        confidence: 0.82,
      },
    };
  }

  const assisted = await assistPromptGeneration({
    startupIdea,
    variantName,
    stackSummary,
    constraints,
  });

  if (!assisted?.prompt) {
    return {
      ...safety,
      prompt: basePrompt,
      summary: '规则生成的 Prompt',
      source: 'rules',
      constraints,
      vibeCodingPrompt: {
        content: basePrompt,
        toolCompatibilityCheck: '符合 Vibe Coding 工具解析规则的基础结构',
        confidence: 0.82,
      },
    };
  }

  return {
    ...safety,
    prompt: assisted.prompt,
    summary: assisted.summary || 'LLM 增强生成的 Prompt',
    source: 'llm',
    constraints,
    vibeCodingPrompt: {
      content: assisted.prompt,
      toolCompatibilityCheck: '符合 Vibe Coding 工具解析规则：包含目标、约束、输出与部署要求',
      confidence: 0.9,
    },
  };
}

function buildStackSummary(stack = {}) {
  return Object.entries(stack).map(([category, item]) => ({
    category,
    repo: item?.repo?.full_name || '',
    language: item?.repo?.language || '',
    license: item?.repo?.license?.spdx_id || '',
    description: item?.repo?.description || '',
  }));
}

function buildConstraints(parsedQuery = {}, options = {}) {
  return {
    languages: parsedQuery?.languages || parsedQuery?.filters?.languages || [],
    stage: parsedQuery?.stage || parsedQuery?.constraints?.stage || 'unknown',
    license: parsedQuery?.license || parsedQuery?.filters?.license || {},
    qualities: (parsedQuery?.qualities || parsedQuery?.filters?.qualities || []).map(item => item.label || item.filter || item),
    avoidPaidDependencies: options.avoidPaidDependencies !== false,
    maxComplexity: options.maxComplexity || null,
  };
}

function buildBasePrompt({ startupIdea, variantName, stackSummary, constraints }) {
  const stackLines = stackSummary.map(item =>
    `- ${item.category}: ${item.repo} (${item.language || 'unknown'}, ${item.license || '未声明许可证'})`
  ).join('\n');

  const qualityLine = constraints.qualities?.length > 0 ? `质量要求：${constraints.qualities.join('、')}` : '质量要求：优先选择稳定、可维护、文档清晰的实现';
  const languageLine = constraints.languages?.length > 0 ? `团队偏好语言：${constraints.languages.join('、')}` : '团队偏好语言：优先沿用推荐组件已有主语言';
  const stageLine = `创业阶段：${constraints.stage || 'unknown'}`;
  const licenseLine = constraints.license?.isPermissive
    ? '许可证约束：优先商用友好协议'
    : constraints.license?.preferred
      ? `许可证约束：优先 ${constraints.license.preferred}`
      : '许可证约束：避免高法律风险依赖';

  return [
    `目标：基于以下开源项目组合，为“${startupIdea}”生成一套可以直接用于 Vibe Coding 的实现 Prompt。`,
    '',
    `方案版本：${variantName}`,
    stageLine,
    languageLine,
    licenseLine,
    qualityLine,
    '',
    '推荐技术栈：',
    stackLines,
    '',
    '请输出：',
    '1. 可运行的项目结构与关键文件',
    '2. 明确的前后端/数据层职责划分',
    '3. 开发步骤、依赖与环境要求',
    '4. 最小可运行版本的实现方案',
    '5. 必要的部署说明与约束',
    '',
    '额外约束：',
    '- 以推荐组件为主，不随意替换核心框架',
    '- 不使用未说明的付费服务',
    '- 输出应适合直接交给 Vibe Coding 工具继续生成代码',
  ].join('\n');
}
