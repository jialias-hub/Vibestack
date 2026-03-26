const algorithmProvider = require('../providers/vibestack-algorithm-provider');

const QUESTION_IDS = [
  'dashboard_mode',
  'dashboard_focus',
  'knowledge_base_mode',
  'knowledge_core_capability',
  'customer_service_entry',
  'customer_service_handoff',
  'customer_service_knowledge_source',
  'customer_service_ticket_mode',
  'delivery_stage',
  'deployment_preference',
  'builder_preference',
  'governance_priority',
];

const SLOT_LABELS = {
  primaryScenario: '核心场景',
  integrationMode: '接入方式',
  userSkillLevel: '实现能力',
  solutionShape: '方案形态',
  deliveryStage: '交付阶段',
  deploymentPreference: '部署方式',
  governancePriority: '治理要求',
  dashboardMode: '仪表盘形态',
  dashboardFocus: '核心能力',
  productMode: '知识库形态',
  coreCapability: '核心能力',
  customerServiceEntry: '会话入口',
  customerServiceHandoff: '人工协同',
  customerServiceKnowledgeSource: '知识接入',
  customerServiceTicketMode: '工单联动',
  builderPreference: '实现方式',
};

const VALUE_LABELS = {
  knowledge_base: '知识库 / 帮助中心',
  rag: 'RAG / 语义检索',
  'ai-customer-service': '智能客服 / 支持系统',
  saas: 'SaaS / 多租户产品',
  data_dashboard: '数据仪表盘 / 分析看板',
  admin: '管理后台 / 控制台',
  auth: '认证 / 权限体系',
  data_collection: '数据采集 / 爬虫',
  deployment: '部署 / 私有化',
  existing_product: '接入现有产品',
  standalone_system: '独立系统',
  non_technical: '非技术用户 / 不懂代码',
  technical: '具备开发能力',
  embedded_analytics: '嵌入式分析能力',
  analytics_dashboard: '独立分析看板',
  embedded_knowledge_capability: '嵌入式知识能力',
  knowledge_base_platform: '独立知识库平台',
  support_workspace: '客服工作台',
  prototype: '先做 MVP',
  growth: '直接走生产级',
  hosted: '云托管优先',
  docker: 'Docker 即可',
  'self-hosted': '私有化部署',
  commercial_safe: '商用合规优先',
  privacy_first: '隐私与权限优先',
  ready_made_or_low_code: '现成产品 / 低代码优先',
  internal_ops_dashboard: '内部运营看板',
  customer_facing_dashboard: '对外客户报表',
  analytics_reporting: '报表分析',
  realtime_monitoring: '实时监控',
  embedded_components: '可嵌入组件',
  internal_copilot: '内部知识助手',
  external_help_center: '对外帮助中心',
  embedded_rag: '嵌入现有产品',
  doc_management: '文档管理',
  search_and_qa: '搜索加问答',
  api_embedding: 'API / SDK 接入',
  ready_made: '现成产品优先',
  low_code: '低代码接入',
  dev_friendly: '开发灵活优先',
  web_chat_widget: '网页聊天窗',
  in_app_message: '站内消息',
  ticket_center: '工单中心',
  omnichannel: '多渠道接入',
  bot_only: '仅机器人',
  bot_with_human: '机器人 + 人工坐席',
  mandatory_ticket_handoff: '必须转工单',
  faq_help_center: 'FAQ / 帮助中心',
  internal_docs_rag: '内部文档 / RAG',
  hybrid_knowledge: '混合知识',
  no_ticket: '无需工单',
  light_ticket: '简单工单',
  full_helpdesk: '完整 Helpdesk',
};

const ANSWER_SLOT_MAP = {
  dashboard_mode: { field: 'dashboardMode' },
  dashboard_focus: { field: 'dashboardFocus' },
  knowledge_base_mode: { field: 'productMode' },
  knowledge_core_capability: { field: 'coreCapability' },
  customer_service_entry: { field: 'customerServiceEntry' },
  customer_service_handoff: { field: 'customerServiceHandoff' },
  customer_service_knowledge_source: { field: 'customerServiceKnowledgeSource' },
  customer_service_ticket_mode: { field: 'customerServiceTicketMode' },
  delivery_stage: { field: 'deliveryStage' },
  deployment_preference: { field: 'deploymentPreference' },
  builder_preference: { field: 'builderPreference' },
  governance_priority: { field: 'governancePriority' },
};

function containsAny(text = '', patterns = []) {
  const source = String(text || '').toLowerCase();
  return patterns.some(pattern => source.includes(String(pattern || '').toLowerCase()));
}

function scoreScenarioCandidate({ scenario = '', raw = '', requiredCapabilities = [] }) {
  const capabilities = Array.isArray(requiredCapabilities) ? requiredCapabilities.map(item => String(item || '').toLowerCase()) : [];
  const hasDashboard = containsAny(raw, ['仪表盘', '数据看板', '运营看板', '报表', '图表', '可视化', 'dashboard', 'analytics', 'bi']);
  const hasSaas = containsAny(raw, ['saas', '多租户', '租户', '商家']) || capabilities.includes('multi-tenant');
  const hasHelpCenter = containsAny(raw, ['知识库', '帮助中心', 'help center', 'faq', '文档', '搜文档', '文档搜索', '全文检索', '自助']);
  const hasTicket = containsAny(raw, ['工单', 'ticket', 'helpdesk']);
  const hasSupportWorkspace = containsAny(raw, ['客服', '智能客服', '在线客服', '人工客服', '坐席', '会话', '聊天机器人', 'chatbot', 'chat widget', '公众号', '微信']);
  const helpCenterFallbackTicket = hasHelpCenter && hasTicket && !hasSupportWorkspace;

  switch (String(scenario || '').trim()) {
    case 'data_dashboard':
      return (hasDashboard ? 5 : 0)
        + (hasSaas && hasDashboard ? 4 : 0)
        + (capabilities.includes('dashboard') ? 2 : 0)
        + (capabilities.includes('visualization') ? 1 : 0);
    case 'saas':
      return (hasSaas ? 4 : 0)
        + (hasSaas && hasDashboard ? 1 : 0)
        + (capabilities.includes('multi-tenant') ? 2 : 0);
    case 'knowledge_base':
      return (hasHelpCenter ? 5 : 0)
        + (helpCenterFallbackTicket ? 4 : 0)
        + (capabilities.includes('knowledge-base') ? 2 : 0)
        + (capabilities.includes('document-qa') ? 1 : 0)
        + (capabilities.includes('search') ? 1 : 0);
    case 'ai-customer-service':
      return (hasSupportWorkspace ? 6 : 0)
        + (hasTicket ? 1 : 0)
        + (capabilities.includes('chatbot') ? (hasSupportWorkspace ? 2 : 0) : 0)
        - (helpCenterFallbackTicket ? 4 : 0);
    default:
      return 0;
  }
}

function selectPrimaryScenario({ raw = '', domains = [], requiredCapabilities = [] }) {
  const candidates = [...new Set((Array.isArray(domains) ? domains : []).map(item => String(item || '').trim()).filter(Boolean))];
  if (candidates.length <= 1) {
    return candidates[0] || '';
  }

  return candidates
    .map((scenario, index) => ({
      scenario,
      index,
      score: scoreScenarioCandidate({
        scenario,
        raw,
        requiredCapabilities,
      }),
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.index - b.index;
    })[0]?.scenario || candidates[0] || '';
}

function getScenario(parsed = {}, requirement = '') {
  const domains = Array.isArray(parsed?.userTags?.domain) ? parsed.userTags.domain.map(item => String(item || '').trim()) : [];
  const raw = String(requirement || '');
  return selectPrimaryScenario({
    raw,
    domains: domains.length > 0 ? domains : [parsed?.scenarios?.[0]?.label || ''],
    requiredCapabilities: parsed?.requiredCapabilities || [],
  });
}

function getValueLabel(value = '') {
  return VALUE_LABELS[value] || String(value || '').trim();
}

function createSlot({
  field,
  value,
  label,
  source = 'inferred',
  confidence = 0.7,
  rationale = '',
}) {
  if (!field || !value) return null;
  return {
    field: String(field),
    label: String(label || SLOT_LABELS[field] || field),
    value: String(value),
    displayValue: getValueLabel(value),
    source,
    confidence: clampConfidence(confidence),
    rationale: String(rationale || '').trim(),
  };
}

function clampConfidence(value) {
  const num = Number(value);
  if (Number.isNaN(num)) return null;
  return Math.min(1, Math.max(0, Math.round(num * 100) / 100));
}

function dedupeByKey(items = [], keyBuilder = item => JSON.stringify(item)) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    if (!item) continue;
    const key = keyBuilder(item);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

function normalizeSlotItems(items = [], sourceFallback = 'inferred') {
  return dedupeByKey(
    (Array.isArray(items) ? items : [])
      .map(item => {
        if (!item || typeof item !== 'object') return null;
        return createSlot({
          field: item.field,
          value: item.value,
          label: item.label,
          source: item.source || sourceFallback,
          confidence: item.confidence,
          rationale: item.rationale,
        });
      })
      .filter(Boolean),
    item => `${item.field}::${item.value}`
  );
}

function normalizeQuestionIds(ids = []) {
  return dedupeByKey(
    (Array.isArray(ids) ? ids : [])
      .map(item => String(item || '').trim())
      .filter(item => QUESTION_IDS.includes(item))
  );
}

function buildFallbackSemanticFill({
  requirement = '',
  parsed = {},
  entrepreneurProfile = {},
  clarificationAnswers = {},
}) {
  const raw = String(requirement || '').trim();
  const domains = parsed?.userTags?.domain || [];
  const requiredCapabilities = parsed?.requiredCapabilities || [];
  const deployments = parsed?.deploymentPreferences || [];
  const compliance = parsed?.complianceNeeds || [];
  const painPoints = parsed?.painPoints || [];
  const stage = parsed?.stage || 'unknown';
  const scenario = getScenario(parsed, raw);
  const explicitSlots = [];
  const inferredSlots = [];
  const answered = new Set(Object.keys(clarificationAnswers || {}).filter(Boolean));

  const explicitIntegrationMode = containsAny(raw, ['接入', '接一个', '接个', '接到', '集成', '嵌入'])
    ? 'existing_product'
    : containsAny(raw, ['独立', '单独', '后台', '平台'])
      ? 'standalone_system'
      : '';
  const inferredIntegrationMode = !explicitIntegrationMode && (
    containsAny(raw, ['商家登录后', '用户登录后', '客户登录后', '登录后看到', '给客户看报表', '给商家看报表', '商家后台', '客户后台']) ||
    (
      containsAny(raw, ['商家', '客户', '租户']) &&
      containsAny(raw, ['报表', '仪表盘', '看板', 'dashboard', 'analytics'])
    )
  )
    ? 'existing_product'
    : '';
  const integrationMode = explicitIntegrationMode || inferredIntegrationMode;
  const userSkillLevel = containsAny(raw, ['不懂代码', '不会写代码', 'no code', '低代码'])
    ? 'non_technical'
    : entrepreneurProfile?.teamStack
      ? 'technical'
      : '';

  if (scenario) {
    const scenarioIsExplicit =
      (scenario === 'data_dashboard' && containsAny(raw, ['仪表盘', '看板', '报表', '图表', 'dashboard', 'analytics'])) ||
      (scenario === 'knowledge_base' && containsAny(raw, ['知识库', '帮助中心', '文档'])) ||
      (scenario === 'rag' && containsAny(raw, ['rag', '语义检索', '向量检索', 'embedding'])) ||
      (scenario === 'ai-customer-service' && containsAny(raw, ['客服', '支持机器人', '聊天机器人', '工单', 'ticket', 'helpdesk']));
    const slot = createSlot({
      field: 'primaryScenario',
      label: SLOT_LABELS.primaryScenario,
      value: scenario,
      source: scenarioIsExplicit ? 'explicit' : 'inferred',
      confidence: scenarioIsExplicit ? 0.96 : parsed?.confidence || 0.72,
      rationale: scenarioIsExplicit ? '' : '基于语义分类与能力标签推断核心场景。',
    });
    if (slot) {
      (scenarioIsExplicit ? explicitSlots : inferredSlots).push(slot);
    }
  }

  if (explicitIntegrationMode) {
    explicitSlots.push(createSlot({
      field: 'integrationMode',
      value: explicitIntegrationMode,
      source: 'explicit',
      confidence: 0.95,
    }));
  } else if (inferredIntegrationMode) {
    inferredSlots.push(createSlot({
      field: 'integrationMode',
      value: inferredIntegrationMode,
      source: 'inferred',
      confidence: 0.78,
      rationale: '用户描述的是现有 SaaS / 产品中的登录后报表体验，更像嵌入现有产品的能力。',
    }));
  }

  if (userSkillLevel) {
    explicitSlots.push(createSlot({
      field: 'userSkillLevel',
      value: userSkillLevel,
      source: 'explicit',
      confidence: 0.96,
    }));
  }

  if (scenario === 'data_dashboard') {
    inferredSlots.push(createSlot({
      field: 'solutionShape',
      value: integrationMode === 'existing_product' ? 'embedded_analytics' : 'analytics_dashboard',
      source: 'inferred',
      confidence: integrationMode === 'existing_product' ? 0.84 : 0.72,
      rationale: integrationMode === 'existing_product'
        ? '用户表达是“给产品接一个仪表盘”，更像嵌入式分析能力。'
        : '当前更像独立的数据分析看板或 BI 面板。',
    }));
  } else if (scenario === 'knowledge_base' || scenario === 'rag') {
    inferredSlots.push(createSlot({
      field: 'solutionShape',
      value: integrationMode === 'existing_product' ? 'embedded_knowledge_capability' : 'knowledge_base_platform',
      source: 'inferred',
      confidence: integrationMode === 'existing_product' ? 0.82 : 0.72,
      rationale: integrationMode === 'existing_product'
        ? '用户更像要把知识能力嵌入当前产品。'
        : '当前更像单独建设知识库或帮助中心平台。',
    }));
  } else if (scenario === 'ai-customer-service') {
    inferredSlots.push(createSlot({
      field: 'solutionShape',
      value: 'support_workspace',
      source: 'inferred',
      confidence: 0.7,
      rationale: '更像客服工作台、机器人与知识能力的组合系统。',
    }));

    if (containsAny(raw, ['聊天窗', '聊天窗口', 'chat widget', 'widget', '内嵌聊天', '网页客服'])) {
      inferredSlots.push(createSlot({
        field: 'customerServiceEntry',
        value: 'web_chat_widget',
        source: 'inferred',
        confidence: 0.78,
        rationale: '需求更接近网页聊天窗或内嵌客服组件入口。',
      }));
    } else if (containsAny(raw, ['站内消息', '消息中心', '私信', 'in-app'])) {
      inferredSlots.push(createSlot({
        field: 'customerServiceEntry',
        value: 'in_app_message',
        source: 'inferred',
        confidence: 0.74,
        rationale: '需求更接近站内消息或应用内消息中心入口。',
      }));
    } else if (containsAny(raw, ['工单中心', '服务台', 'ticket center', 'helpdesk'])) {
      inferredSlots.push(createSlot({
        field: 'customerServiceEntry',
        value: 'ticket_center',
        source: 'inferred',
        confidence: 0.78,
        rationale: '需求更接近工单中心或服务台入口。',
      }));
    } else if (containsAny(raw, ['多渠道', '多通道', 'omnichannel', '邮件', 'whatsapp', '电话'])) {
      inferredSlots.push(createSlot({
        field: 'customerServiceEntry',
        value: 'omnichannel',
        source: 'inferred',
        confidence: 0.72,
        rationale: '需求更接近多渠道接入客服会话。',
      }));
    }

    if (containsAny(raw, ['转人工', '人工坐席', '人工客服', '坐席'])) {
      inferredSlots.push(createSlot({
        field: 'customerServiceHandoff',
        value: 'bot_with_human',
        source: 'inferred',
        confidence: 0.84,
        rationale: '明确包含人工协同诉求，建议机器人与坐席联动。',
      }));
    } else if (containsAny(raw, ['必须转工单', '强制工单', '进入工单'])) {
      inferredSlots.push(createSlot({
        field: 'customerServiceHandoff',
        value: 'mandatory_ticket_handoff',
        source: 'inferred',
        confidence: 0.8,
        rationale: '需求倾向对话后必须转入工单流程。',
      }));
    } else if (containsAny(raw, ['自动回复', '纯机器人', '机器人客服'])) {
      inferredSlots.push(createSlot({
        field: 'customerServiceHandoff',
        value: 'bot_only',
        source: 'inferred',
        confidence: 0.74,
        rationale: '需求倾向机器人优先，不强调人工协同。',
      }));
    }

    if (containsAny(raw, ['faq', '帮助中心', '常见问题'])) {
      inferredSlots.push(createSlot({
        field: 'customerServiceKnowledgeSource',
        value: 'faq_help_center',
        source: 'inferred',
        confidence: 0.78,
        rationale: '知识来源更偏 FAQ 与帮助中心。',
      }));
    } else if (containsAny(raw, ['内部文档', '企业文档', 'rag', '语义检索', '向量检索'])) {
      inferredSlots.push(createSlot({
        field: 'customerServiceKnowledgeSource',
        value: 'internal_docs_rag',
        source: 'inferred',
        confidence: 0.8,
        rationale: '知识来源更偏内部文档与 RAG 检索。',
      }));
    } else if (containsAny(raw, ['知识库', '文档']) && containsAny(raw, ['faq', 'rag', '检索'])) {
      inferredSlots.push(createSlot({
        field: 'customerServiceKnowledgeSource',
        value: 'hybrid_knowledge',
        source: 'inferred',
        confidence: 0.74,
        rationale: '需求同时提到 FAQ 与文档检索，适合混合知识策略。',
      }));
    }

    if (containsAny(raw, ['完整 helpdesk', '完整工单系统', 'sla', '分派', '服务台'])) {
      inferredSlots.push(createSlot({
        field: 'customerServiceTicketMode',
        value: 'full_helpdesk',
        source: 'inferred',
        confidence: 0.8,
        rationale: '需求倾向完整服务台与工单协同能力。',
      }));
    } else if (containsAny(raw, ['工单', 'ticket'])) {
      inferredSlots.push(createSlot({
        field: 'customerServiceTicketMode',
        value: 'light_ticket',
        source: 'inferred',
        confidence: 0.72,
        rationale: '需求包含工单诉求，适合轻量工单联动。',
      }));
    } else if (containsAny(raw, ['无需工单', '不要工单'])) {
      inferredSlots.push(createSlot({
        field: 'customerServiceTicketMode',
        value: 'no_ticket',
        source: 'inferred',
        confidence: 0.82,
        rationale: '需求明确排除工单体系。',
      }));
    }
  }

  if (stage !== 'unknown') {
    const stageExplicit = containsAny(raw, ['mvp', '原型', '试水', '快速上线', '生产', '企业级', '长期扩展']);
    const slot = createSlot({
      field: 'deliveryStage',
      value: stage,
      source: stageExplicit ? 'explicit' : 'inferred',
      confidence: stageExplicit ? 0.92 : 0.68,
      rationale: stageExplicit ? '' : '结合需求表述与创业阶段规则推断当前交付目标。',
    });
    if (slot) {
      (stageExplicit ? explicitSlots : inferredSlots).push(slot);
    }
  }

  if (deployments[0]) {
    const deploymentExplicit = containsAny(raw, ['私有化', 'docker', '容器', '云托管', '自部署', '本地部署']);
    const slot = createSlot({
      field: 'deploymentPreference',
      value: deployments[0] === 'self-hosted' ? 'self-hosted' : deployments[0],
      source: deploymentExplicit ? 'explicit' : 'inferred',
      confidence: deploymentExplicit ? 0.93 : 0.66,
      rationale: deploymentExplicit ? '' : '根据运维诉求与解析结果推断部署偏好。',
    });
    if (slot) {
      (deploymentExplicit ? explicitSlots : inferredSlots).push(slot);
    }
  }

  if (userSkillLevel === 'non_technical' || painPoints.includes('learning')) {
    inferredSlots.push(createSlot({
      field: 'builderPreference',
      value: 'ready_made_or_low_code',
      source: userSkillLevel === 'non_technical' ? 'inferred' : 'inferred',
      confidence: 0.84,
      rationale: '用户明确提到不懂代码或低学习成本，适合优先推荐现成产品或低代码方案。',
    }));
  }

  if (compliance.includes('privacy')) {
    inferredSlots.push(createSlot({
      field: 'governancePriority',
      value: 'privacy_first',
      source: 'inferred',
      confidence: 0.76,
      rationale: '当前需求明显关注私有化、权限或数据可控。',
    }));
  } else if (compliance.includes('commercial-friendly')) {
    inferredSlots.push(createSlot({
      field: 'governancePriority',
      value: 'commercial_safe',
      source: 'inferred',
      confidence: 0.7,
      rationale: '当前需求明显关注商用协议与合规风险。',
    }));
  }

  for (const [questionId, info] of Object.entries(ANSWER_SLOT_MAP)) {
    const answerValue = clarificationAnswers?.[questionId];
    if (!answerValue) continue;
    explicitSlots.push(createSlot({
      field: info.field,
      value: answerValue,
      source: 'explicit',
      confidence: 0.99,
      rationale: '用户已通过澄清问题明确给出该槽位答案。',
    }));
  }

  const missingQuestionIds = [];
  if (scenario === 'data_dashboard') {
    if (!answered.has('dashboard_mode') && !clarificationAnswers?.dashboard_mode) missingQuestionIds.push('dashboard_mode');
    if (!answered.has('dashboard_focus') && !clarificationAnswers?.dashboard_focus) missingQuestionIds.push('dashboard_focus');
  }
  if (scenario === 'ai-customer-service') {
    if (!answered.has('customer_service_entry') && !clarificationAnswers?.customer_service_entry) {
      missingQuestionIds.push('customer_service_entry');
    }
    if (!answered.has('customer_service_handoff') && !clarificationAnswers?.customer_service_handoff) {
      missingQuestionIds.push('customer_service_handoff');
    }
    if (!answered.has('customer_service_knowledge_source') && !clarificationAnswers?.customer_service_knowledge_source) {
      missingQuestionIds.push('customer_service_knowledge_source');
    }
    if (!answered.has('customer_service_ticket_mode') && !clarificationAnswers?.customer_service_ticket_mode) {
      missingQuestionIds.push('customer_service_ticket_mode');
    }
  }
  if (scenario === 'knowledge_base' || scenario === 'rag') {
    if (!answered.has('knowledge_base_mode') && !clarificationAnswers?.knowledge_base_mode) missingQuestionIds.push('knowledge_base_mode');
    if (
      !requiredCapabilities.some(item => /(knowledge-base|document|rag|search|retrieval)/.test(String(item || ''))) &&
      !answered.has('knowledge_core_capability') &&
      !clarificationAnswers?.knowledge_core_capability
    ) {
      missingQuestionIds.push('knowledge_core_capability');
    }
  }
  if (stage === 'unknown' && !entrepreneurProfile?.startupStage && !answered.has('delivery_stage')) {
    missingQuestionIds.push('delivery_stage');
  }
  if ((deployments || []).length === 0 && !entrepreneurProfile?.opsLevel && !answered.has('deployment_preference')) {
    missingQuestionIds.push('deployment_preference');
  }
  if (
    (userSkillLevel === 'non_technical' || painPoints.includes('learning')) &&
    !entrepreneurProfile?.teamStack &&
    !answered.has('builder_preference')
  ) {
    missingQuestionIds.push('builder_preference');
  }
  if (
    (compliance || []).length === 0 &&
    !containsAny(raw, ['商用', '隐私', '权限', '审计', '协议']) &&
    !answered.has('governance_priority')
  ) {
    missingQuestionIds.push('governance_priority');
  }

  const explicit = normalizeSlotItems(explicitSlots, 'explicit');
  const inferred = normalizeSlotItems(inferredSlots, 'inferred');

  const getSlotValue = (field) =>
    explicit.find(item => item.field === field)?.value ||
    inferred.find(item => item.field === field)?.value ||
    '';

  const overallIntent = {
    primaryScenario: scenario || '',
    integrationMode: getSlotValue('integrationMode') || integrationMode,
    userSkillLevel: getSlotValue('userSkillLevel') || userSkillLevel,
    solutionShape: getSlotValue('solutionShape'),
    customerServiceEntry: getSlotValue('customerServiceEntry'),
    customerServiceHandoff: getSlotValue('customerServiceHandoff'),
    customerServiceTicketMode: getSlotValue('customerServiceTicketMode'),
  };

  return {
    source: 'rules',
    summary: buildFallbackSummary({ explicitSlots: explicit, inferredSlots: inferred, overallIntent }),
    confidence: clampConfidence(parsed?.confidence || 0.68),
    explicitSlots: explicit,
    inferredSlots: inferred,
    missingQuestionIds: normalizeQuestionIds(missingQuestionIds),
    overallIntent,
  };
}

function buildFallbackSummary({ explicitSlots = [], inferredSlots = [], overallIntent = {} }) {
  const segments = [];
  if (overallIntent.primaryScenario) {
    segments.push(`核心场景更像${getValueLabel(overallIntent.primaryScenario)}`);
  }
  if (overallIntent.integrationMode) {
    segments.push(`当前更偏${getValueLabel(overallIntent.integrationMode)}`);
  }
  if (overallIntent.solutionShape) {
    segments.push(`方案形态推断为${getValueLabel(overallIntent.solutionShape)}`);
  }
  if (overallIntent.customerServiceEntry) {
    segments.push(`会话入口偏向${getValueLabel(overallIntent.customerServiceEntry)}`);
  }
  if (overallIntent.customerServiceHandoff) {
    segments.push(`协同方式偏向${getValueLabel(overallIntent.customerServiceHandoff)}`);
  }
  if (explicitSlots.length === 0 && inferredSlots.length === 0) {
    return '已完成规则级语义填充，但当前信息仍然偏少。';
  }
  return `已完成语义填充：${segments.join('，')}。`;
}

function mergeSlotLists(primary = [], secondary = []) {
  return dedupeByKey([...normalizeSlotItems(primary), ...normalizeSlotItems(secondary)], item => `${item.field}::${item.value}`);
}

function mergeSemanticFill(fallback = {}, assisted = null, runtime = null, enableLLM = true) {
  const explicitSlots = assisted?.explicitSlots?.length
    ? mergeSlotLists(assisted.explicitSlots, fallback.explicitSlots)
    : normalizeSlotItems(fallback.explicitSlots, 'explicit');
  const inferredSlots = assisted?.inferredSlots?.length
    ? mergeSlotLists(assisted.inferredSlots, fallback.inferredSlots)
    : normalizeSlotItems(fallback.inferredSlots, 'inferred');
  const missingQuestionIds = normalizeQuestionIds([
    ...(assisted?.missingQuestionIds || []),
    ...(fallback?.missingQuestionIds || []),
  ]);
  const overallIntent = {
    primaryScenario: String(assisted?.overallIntent?.primaryScenario || fallback?.overallIntent?.primaryScenario || '').trim(),
    integrationMode: String(assisted?.overallIntent?.integrationMode || fallback?.overallIntent?.integrationMode || '').trim(),
    userSkillLevel: String(assisted?.overallIntent?.userSkillLevel || fallback?.overallIntent?.userSkillLevel || '').trim(),
    solutionShape: String(assisted?.overallIntent?.solutionShape || fallback?.overallIntent?.solutionShape || '').trim(),
    customerServiceEntry: String(assisted?.overallIntent?.customerServiceEntry || fallback?.overallIntent?.customerServiceEntry || '').trim(),
    customerServiceHandoff: String(assisted?.overallIntent?.customerServiceHandoff || fallback?.overallIntent?.customerServiceHandoff || '').trim(),
    customerServiceTicketMode: String(assisted?.overallIntent?.customerServiceTicketMode || fallback?.overallIntent?.customerServiceTicketMode || '').trim(),
  };

  return {
    source: assisted ? 'llm' : (fallback?.source || 'rules'),
    summary: String(assisted?.summary || fallback?.summary || '').trim(),
    confidence: clampConfidence(
      assisted?.confidence != null
        ? assisted.confidence
        : fallback?.confidence
    ),
    explicitSlots,
    inferredSlots,
    missingQuestionIds,
    overallIntent,
    architecture: {
      used: Boolean(assisted),
      llmEnabled: Boolean(enableLLM),
      provider: runtime?.provider || 'rules',
      adapter: runtime?.adapter || (assisted ? 'llm' : 'rules'),
      model: runtime?.model || '',
      modelCandidates: runtime?.modelCandidates || [],
      apiUrl: runtime?.apiUrl || '',
    },
  };
}

async function runSemanticFillModule({
  requirement,
  parsed = {},
  enableLLM = true,
  uiFilters = {},
  entrepreneurProfile = {},
  clarificationAnswers = {},
}) {
  const fallback = buildFallbackSemanticFill({
    requirement,
    parsed,
    entrepreneurProfile,
    clarificationAnswers,
  });

  const runtime = await algorithmProvider.getRuntimeInfo().catch(() => null);
  let assisted = null;

  if (enableLLM) {
    assisted = await algorithmProvider.assistSemanticFill({
      rawQuery: requirement,
      contextualQuery: requirement,
      parsedQuery: parsed,
      uiFilters,
      entrepreneurProfile,
      clarificationAnswers,
    }).catch(() => null);
  }

  return {
    module: 'semantic_fill',
    ...mergeSemanticFill(fallback, assisted, runtime, enableLLM),
  };
}

module.exports = {
  QUESTION_IDS,
  SLOT_LABELS,
  runSemanticFillModule,
};
