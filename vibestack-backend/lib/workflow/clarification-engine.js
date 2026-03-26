function buildQuestion({
  id,
  label,
  question,
  field,
  priority = 3,
  reason,
  options = [],
}) {
  return {
    id,
    label,
    question,
    field,
    priority,
    reason,
    options,
  };
}

function buildOption(value, label, description) {
  return { value, label, description };
}

function buildQuestionCatalog({ requirement = '', parsed = {}, entrepreneurProfile = {} }) {
  const raw = String(requirement || '').toLowerCase();
  const questions = [];
  const domains = (parsed?.userTags?.domain || []).map(item => String(item).toLowerCase());
  const requiredCapabilities = (parsed?.requiredCapabilities || []).map(item => String(item).toLowerCase());
  const deploymentPreferences = (parsed?.deploymentPreferences || []).map(item => String(item).toLowerCase());
  const complianceNeeds = (parsed?.complianceNeeds || []).map(item => String(item).toLowerCase());

  const isKnowledgeBase =
    raw.includes('知识库') ||
    raw.includes('knowledge base') ||
    raw.includes('文档问答') ||
    domains.includes('knowledge_base') ||
    domains.includes('rag');

  const isDashboard =
    raw.includes('数据仪表盘') ||
    raw.includes('仪表盘') ||
    raw.includes('数据看板') ||
    raw.includes('运营看板') ||
    raw.includes('图表') ||
    raw.includes('报表') ||
    raw.includes('可视化') ||
    raw.includes('dashboard') ||
    raw.includes('analytics') ||
    raw.includes('bi') ||
    domains.includes('data_dashboard') ||
    requiredCapabilities.includes('dashboard') ||
    requiredCapabilities.includes('visualization');
  const isCustomerService =
    raw.includes('客服') ||
    raw.includes('智能客服') ||
    raw.includes('在线客服') ||
    raw.includes('客户支持') ||
    raw.includes('售后') ||
    raw.includes('工单') ||
    raw.includes('ticket') ||
    raw.includes('helpdesk') ||
    raw.includes('support') ||
    domains.includes('ai-customer-service') ||
    requiredCapabilities.includes('chatbot');

  if (isDashboard) {
    questions.push(buildQuestion({
      id: 'dashboard_mode',
      label: '仪表盘形态',
      field: 'dashboardMode',
      priority: 1,
      reason: '数据仪表盘既可能是内部运营面板，也可能是嵌入产品给客户看的分析能力，选型差异很大。',
      question: '这个数据仪表盘更像哪一种？',
      options: [
        buildOption('internal_ops_dashboard', '内部运营看板', '给团队内部看运营、业务和监控数据'),
        buildOption('customer_facing_dashboard', '对外客户报表', '给客户或商家看业务数据、报表和分析结果'),
        buildOption('embedded_analytics', '嵌入现有产品', '把图表和分析能力嵌进你现在的产品界面'),
      ],
    }));

    questions.push(buildQuestion({
      id: 'dashboard_focus',
      label: '核心能力',
      field: 'dashboardFocus',
      priority: 1,
      reason: '仪表盘项目可能偏 BI、偏可视化组件，或者偏实时监控，需要先确认重点能力。',
      question: '你最看重哪一类能力？',
      options: [
        buildOption('analytics_reporting', '报表分析', '重点是图表、筛选、聚合分析和业务报表'),
        buildOption('realtime_monitoring', '实时监控', '重点是实时数据、告警、趋势和监控视图'),
        buildOption('embedded_components', '可嵌入组件', '重点是图表组件、SDK、嵌入式分析能力'),
      ],
    }));
  }

  if (isKnowledgeBase) {
    questions.push(buildQuestion({
      id: 'knowledge_base_mode',
      label: '知识库形态',
      field: 'productMode',
      priority: isCustomerService ? 2 : 1,
      reason: '知识库场景差异很大，先确认最终产品形态，后续匹配才不会跑偏。',
      question: '你要接入的更像哪一种知识库方案？',
      options: [
        buildOption('internal_copilot', '内部知识助手', '给团队内部用，重点是文档检索和 AI 问答'),
        buildOption('external_help_center', '对外帮助中心', '给客户或用户用，重点是文档展示、搜索和 FAQ'),
        buildOption('embedded_rag', '嵌入现有产品', '把知识库或问答能力嵌进你现在的产品里'),
      ],
    }));
  }

  if (isKnowledgeBase && !requiredCapabilities.some(item => /(knowledge-base|document|rag|search|retrieval)/.test(item))) {
    questions.push(buildQuestion({
      id: 'knowledge_core_capability',
      label: '核心能力',
      field: 'coreCapability',
      priority: isCustomerService ? 2 : 1,
      reason: '知识库类仓库既可能是文档系统，也可能是 RAG 问答平台，必须先收紧能力边界。',
      question: '你现在最看重哪一类能力？',
      options: [
        buildOption('doc_management', '文档管理', '重点是文档整理、分类、权限和后台管理'),
        buildOption('search_and_qa', '搜索加问答', '重点是全文搜索、语义检索和问答体验'),
        buildOption('api_embedding', 'API 接入', '重点是提供 API、SDK 或插件能力，接进现有产品'),
      ],
    }));
  }

  if (isCustomerService) {
    questions.push(buildQuestion({
      id: 'customer_service_entry',
      label: '会话入口',
      field: 'customerServiceEntry',
      priority: 1,
      reason: '客服系统的接入形态决定了后续选型是偏嵌入式聊天窗、消息中心，还是完整工单台。',
      question: '你希望用户主要通过什么入口发起客服会话？',
      options: [
        buildOption('web_chat_widget', '网页聊天窗', '通过网页右下角聊天窗口或产品内嵌组件发起咨询'),
        buildOption('in_app_message', '站内消息', '通过站内消息、应用内消息中心或私信入口发起咨询'),
        buildOption('ticket_center', '工单中心', '通过工单列表、问题单或服务台入口发起咨询'),
        buildOption('omnichannel', '多渠道接入', '需要同时支持网页、邮件、IM 或多渠道入口'),
      ],
    }));

    questions.push(buildQuestion({
      id: 'customer_service_handoff',
      label: '人工协同',
      field: 'customerServiceHandoff',
      priority: 1,
      reason: '机器人和人工协同策略会直接影响系统架构，是只要自动回复还是必须支持转人工。',
      question: '你期望的机器人与人工协作方式更接近哪一种？',
      options: [
        buildOption('bot_only', '仅机器人', '优先自动回复，不需要人工坐席协同'),
        buildOption('bot_with_human', '机器人 + 人工坐席', '机器人先接待，复杂问题可转人工处理'),
        buildOption('mandatory_ticket_handoff', '必须转工单', '对话只是入口，最终都要进入工单流转'),
      ],
    }));

    questions.push(buildQuestion({
      id: 'customer_service_knowledge_source',
      label: '知识接入',
      field: 'customerServiceKnowledgeSource',
      priority: 1,
      reason: '客服答案来源不同，系统会偏向 FAQ 检索、内部文档问答或混合知识策略。',
      question: '客服回答主要依赖哪种知识来源？',
      options: [
        buildOption('faq_help_center', 'FAQ / 帮助中心', '主要依赖已有 FAQ、帮助文档和标准答案'),
        buildOption('internal_docs_rag', '内部文档 / RAG', '主要依赖内部资料、知识库和语义检索问答'),
        buildOption('hybrid_knowledge', '混合知识', '同时使用 FAQ 与内部文档，按场景路由回答'),
      ],
    }));

    questions.push(buildQuestion({
      id: 'customer_service_ticket_mode',
      label: '工单联动',
      field: 'customerServiceTicketMode',
      priority: 2,
      reason: '工单深度决定是轻客服能力还是完整服务台能力，会影响推荐项目类型。',
      question: '你对工单体系的需求强度更接近哪一种？',
      options: [
        buildOption('no_ticket', '无需工单', '只做即时会话与自动回复，不需要工单流转'),
        buildOption('light_ticket', '简单工单', '需要基础工单登记、状态追踪和处理记录'),
        buildOption('full_helpdesk', '完整 Helpdesk', '需要完整服务台能力，如 SLA、分派、协同与审计'),
      ],
    }));
  }

  if ((parsed?.stage || 'unknown') === 'unknown' && !entrepreneurProfile.startupStage) {
    questions.push(buildQuestion({
      id: 'delivery_stage',
      label: '交付阶段',
      field: 'deliveryStage',
      priority: 2,
      reason: 'MVP 和生产级方案的选型差异很大，特别影响组件复杂度和维护成本。',
      question: '当前更偏哪种交付目标？',
      options: [
        buildOption('prototype', '先做 MVP', '优先快速搭起来，少折腾基础设施'),
        buildOption('production', '直接上线', '优先稳定、权限、可扩展和长期维护'),
        buildOption('unsure', '还在探索', '先给我轻量可试的方向'),
      ],
    }));
  }

  if (deploymentPreferences.length === 0 && !entrepreneurProfile.opsLevel) {
    questions.push(buildQuestion({
      id: 'deployment_preference',
      label: '部署方式',
      field: 'deploymentPreference',
      priority: 2,
      reason: '部署偏好会直接影响候选项目的过滤和排序。',
      question: '部署方式更偏向哪一种？',
      options: [
        buildOption('hosted', '云托管优先', '尽量少运维，能快速接入最好'),
        buildOption('docker', 'Docker 即可', '接受容器部署，但别太复杂'),
        buildOption('self_hosted', '私有化部署', '更关注数据可控和长期可维护'),
      ],
    }));
  }

  if (
    !entrepreneurProfile.teamStack &&
    (
      raw.includes('不懂代码') ||
      raw.includes('不会写代码') ||
      raw.includes('低代码') ||
      raw.includes('no code') ||
      (parsed?.painPoints || []).includes('learning')
    )
  ) {
    questions.push(buildQuestion({
      id: 'builder_preference',
      label: '实现方式',
      field: 'builderPreference',
      priority: 1,
      reason: '团队实现能力会直接影响推荐结果是偏“现成产品”还是“开发框架”。',
      question: '你更希望系统给你哪种方案？',
      options: [
        buildOption('ready_made', '现成产品优先', '尽量选开箱即用、少写代码的方案'),
        buildOption('low_code', '低代码接入', '允许少量配置或轻量二次开发'),
        buildOption('dev_friendly', '开发灵活优先', '更看重后续扩展能力和可定制性'),
      ],
    }));
  }

  if (
    complianceNeeds.length === 0 &&
    !raw.includes('开源协议') &&
    !raw.includes('商用') &&
    !raw.includes('隐私') &&
    !raw.includes('权限')
  ) {
    questions.push(buildQuestion({
      id: 'governance_priority',
      label: '治理要求',
      field: 'governancePriority',
      priority: 3,
      reason: '协议、权限和数据治理会显著影响创业组合栈的可落地性。',
      question: '你现在更关注哪种治理要求？',
      options: [
        buildOption('speed_first', '先跑通最快', '先把结果做出来，再补治理'),
        buildOption('commercial_safe', '商用合规', '优先协议友好、风险低的项目'),
        buildOption('privacy_first', '隐私与权限', '优先私有化、权限控制和数据可控'),
      ],
    }));
  }

  return questions.sort((a, b) => a.priority - b.priority);
}

function prioritizeQuestions(allQuestions = [], missingQuestionIds = []) {
  const catalog = new Map(allQuestions.map(item => [item.id, item]));
  const prioritized = [];

  for (const id of missingQuestionIds || []) {
    if (catalog.has(id)) prioritized.push(catalog.get(id));
  }

  const remaining = allQuestions.filter(item => !prioritized.some(question => question.id === item.id));
  return [...prioritized, ...remaining].slice(0, 4);
}

function generateClarificationQuestions({ requirement = '', parsed = {}, semanticFill = {}, entrepreneurProfile = {} }) {
  const catalog = buildQuestionCatalog({ requirement, parsed, entrepreneurProfile });
  const missingQuestionIds = Array.isArray(semanticFill?.missingQuestionIds) ? semanticFill.missingQuestionIds : [];
  return prioritizeQuestions(catalog, missingQuestionIds);
}

function hasClarificationAnswers(clarificationAnswers = {}) {
  return Object.values(clarificationAnswers || {}).some(value => {
    if (Array.isArray(value)) return value.length > 0;
    return String(value || '').trim().length > 0;
  });
}

function shouldAskClarification(parsed = {}, questions = [], clarificationAnswers = {}, semanticFill = {}) {
  if (hasClarificationAnswers(clarificationAnswers)) return false;
  if (questions.length === 0) return false;
  if ((semanticFill?.missingQuestionIds || []).length > 0) return true;

  const confidence = Number(
    parsed?.confidence ||
    parsed?.llm?.confidence ||
    parsed?.semanticParse?.coreScenario?.confidence ||
    0
  );

  if (confidence > 0 && confidence < 0.8) return true;
  if ((parsed?.stage || 'unknown') === 'unknown') return true;
  return questions.some(item => item.priority <= 2);
}

function mergeRequirementWithClarifications(requirement = '', clarificationAnswers = {}) {
  const answerMap = {
    internal_copilot: '目标是企业内部知识助手',
    external_help_center: '目标是对外帮助中心',
    embedded_rag: '目标是把知识库或问答能力嵌入现有产品',
    doc_management: '核心能力侧重文档管理、分类和权限',
    search_and_qa: '核心能力侧重搜索、语义检索和 AI 问答',
    api_embedding: '核心能力侧重 API、SDK 或插件接入',
    internal_ops_dashboard: '目标是内部运营和业务分析看板',
    customer_facing_dashboard: '目标是给客户或商家展示对外报表',
    embedded_analytics: '目标是把分析和图表能力嵌入现有产品',
    analytics_reporting: '核心能力侧重报表分析、图表和筛选',
    realtime_monitoring: '核心能力侧重实时监控、趋势和告警视图',
    embedded_components: '核心能力侧重可嵌入图表组件、SDK 和分析模块',
    prototype: '当前目标是快速做出 MVP',
    production: '当前目标是直接用于生产上线',
    unsure: '当前还在探索方案，希望先给轻量可试方向',
    hosted: '部署偏好是云托管和低运维',
    docker: '部署偏好是 Docker 级别即可',
    self_hosted: '部署偏好是私有化或自部署',
    ready_made: '实现偏好是现成产品优先，尽量少写代码',
    low_code: '实现偏好是低代码接入',
    dev_friendly: '实现偏好是后续二次开发灵活',
    speed_first: '当前优先快速交付',
    commercial_safe: '当前优先商用合规和协议安全',
    privacy_first: '当前优先隐私、权限和数据可控',
    web_chat_widget: '会话入口偏向网页聊天窗或内嵌聊天组件',
    in_app_message: '会话入口偏向站内消息或应用消息中心',
    ticket_center: '会话入口偏向工单中心或服务台',
    omnichannel: '会话入口偏向多渠道接入',
    bot_only: '协同方式偏向仅机器人自动回复',
    bot_with_human: '协同方式偏向机器人与人工坐席配合',
    mandatory_ticket_handoff: '协同方式要求最终转入工单流程',
    faq_help_center: '知识来源偏向 FAQ 或帮助中心',
    internal_docs_rag: '知识来源偏向内部文档与 RAG 检索',
    hybrid_knowledge: '知识来源采用 FAQ 与内部文档混合策略',
    no_ticket: '当前不需要工单系统联动',
    light_ticket: '当前需要轻量工单联动能力',
    full_helpdesk: '当前需要完整 Helpdesk 工单能力',
  };

  const extras = Object.entries(clarificationAnswers || {})
    .map(([, value]) => {
      if (Array.isArray(value)) {
        return value
          .map(item => answerMap[item] || String(item || '').trim())
          .filter(Boolean)
          .join('，');
      }
      return answerMap[value] || String(value || '').trim();
    })
    .filter(Boolean);

  if (extras.length === 0) return String(requirement || '').trim();
  return `${String(requirement || '').trim()}；补充说明：${extras.join('；')}`;
}

module.exports = {
  generateClarificationQuestions,
  hasClarificationAnswers,
  shouldAskClarification,
  mergeRequirementWithClarifications,
};
