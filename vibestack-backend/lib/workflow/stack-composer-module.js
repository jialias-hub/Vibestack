function normalizeVariant(variant = {}) {
  return Object.entries(variant || {})
    .map(([role, item]) => {
      const repo = item?.repo || {};
      return {
        role,
        fullName: repo.full_name || repo.name || '未知项目',
        language: repo.language || 'Unknown',
        description: repo.description || '',
        score: Number(item?.score?.total || 0),
      };
    })
    .filter(item => item.fullName && item.fullName !== '未知项目');
}

function normalizeIntentValue(value = '') {
  return String(value || '').trim().toLowerCase();
}

function extractCompositionIntent(parsed = {}) {
  const semanticFill = parsed?.semanticFill || {};
  const overallIntent = semanticFill?.overallIntent || {};

  return {
    solutionShape: normalizeIntentValue(overallIntent.solutionShape),
    integrationMode: normalizeIntentValue(overallIntent.integrationMode),
    customerServiceEntry: normalizeIntentValue(overallIntent.customerServiceEntry),
    customerServiceHandoff: normalizeIntentValue(overallIntent.customerServiceHandoff),
    customerServiceTicketMode: normalizeIntentValue(overallIntent.customerServiceTicketMode),
    source: String(semanticFill?.source || '').trim() || 'none',
    confidence: Number(semanticFill?.confidence || 0),
  };
}

function inferNextGaps(parsed = {}, standard = [], compositionIntent = {}) {
  const roles = new Set(standard.map(item => item.role));
  const suggestions = [];
  const solutionShape = compositionIntent?.solutionShape || '';
  const integrationMode = compositionIntent?.integrationMode || '';
  const customerServiceEntry = compositionIntent?.customerServiceEntry || '';
  const customerServiceHandoff = compositionIntent?.customerServiceHandoff || '';
  const customerServiceTicketMode = compositionIntent?.customerServiceTicketMode || '';
  const wantsKnowledgeBase =
    String(parsed?.original || '').includes('知识库') ||
    (parsed?.userTags?.domain || []).includes('knowledge_base');

  if (solutionShape === 'embedded_analytics') {
    if (!roles.has('frontend')) {
      suggestions.push('当前组合缺少嵌入式前端层，建议补图表组件或可嵌入 UI SDK。');
    }
    if (!roles.has('backend')) {
      suggestions.push('建议补一个轻量 API/权限代理层，用于和宿主系统做身份与数据范围映射。');
    }
    if (integrationMode === 'existing_product') {
      suggestions.push('建议明确宿主系统集成清单：单点登录、组织隔离、埋点与回传接口。');
    }
    if (!roles.has('database')) {
      suggestions.push('若要支持历史趋势和多维分析，建议补事件存储或指标仓库。');
    }
  }

  if (solutionShape === 'knowledge_base_platform' || (wantsKnowledgeBase && !solutionShape)) {
    if (!roles.has('backend')) {
      suggestions.push('知识库平台建议补齐文档管理与权限服务层，避免只有检索能力。');
    }
    if (!roles.has('database')) {
      suggestions.push('建议补知识导入与索引存储链路，包括结构化元数据与检索索引。');
    }
    if (!roles.has('ai_ml')) {
      suggestions.push('如果后续强调问答或语义检索，建议补 RAG 编排或向量检索能力。');
    }
    if (integrationMode === 'existing_product') {
      suggestions.push('接入现有产品时，建议优先规划搜索 API、问答 API 与权限上下文透传。');
    }
  }

  if (solutionShape === 'support_workspace') {
    if (!roles.has('backend')) {
      suggestions.push('客服工作台至少需要会话编排与事件回调后端，建议优先补齐服务层。');
    }
    if (!roles.has('ai_ml')) {
      suggestions.push('建议补知识检索与问答能力，用于机器人回复和坐席辅助。');
    }

    if (customerServiceHandoff === 'bot_with_human') {
      suggestions.push('建议补人工协同链路：转人工触发条件、会话接管和坐席状态同步。');
    } else if (customerServiceHandoff === 'mandatory_ticket_handoff') {
      suggestions.push('强制转工单模式建议先定义工单状态机与会话-工单双向关联。');
    } else if (customerServiceHandoff === 'bot_only') {
      suggestions.push('纯机器人模式建议补兜底策略：低置信度降级、敏感问题拦截和人工入口预留。');
    }

    if (customerServiceTicketMode === 'full_helpdesk') {
      suggestions.push('完整工单模式建议补 SLA、分派规则、审计轨迹与通知机制。');
    } else if (customerServiceTicketMode === 'light_ticket') {
      suggestions.push('轻量工单模式建议先实现最小闭环：创建、分配、回执、关闭。');
    }

    if (customerServiceEntry === 'web_chat_widget') {
      suggestions.push('网页聊天窗场景建议优先打通嵌入 SDK、主题定制与前端埋点。');
    } else if (customerServiceEntry === 'omnichannel') {
      suggestions.push('多渠道场景建议先统一会话 ID 与渠道路由，再接入机器人策略。');
    }
  }

  if (roles.size <= 2) {
    suggestions.push('当前组合是最小可行栈，适合先验证，再根据真实场景扩充。');
  }

  return [...new Set(suggestions)].slice(0, 5);
}

function runStackComposerModule({ recommendation = {} }) {
  const composition = recommendation?.composition || {};
  const standard = normalizeVariant(composition?.stackVariants?.standard);
  const lean = normalizeVariant(composition?.stackVariants?.lean);
  const parsed = recommendation?.parsed || {};
  const compositionIntent = extractCompositionIntent(parsed);

  return {
    module: 'stack_composer',
    summary: composition?.summary || '',
    standard,
    lean,
    compositionIntent,
    projectCombinationAnalysis: recommendation?.projectCombinationAnalysis || null,
    nextGaps: inferNextGaps(parsed, standard, compositionIntent),
  };
}

module.exports = {
  runStackComposerModule,
};
