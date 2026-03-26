function pickFeedbackQuestions(parsed = {}, semanticFill = {}, stackComposition = {}, scoring = {}) {
  const questions = [];
  const original = String(parsed?.original || '');
  const scenario = String(
    semanticFill?.overallIntent?.primaryScenario ||
    parsed?.userTags?.domain?.[0] ||
    ''
  ).toLowerCase();

  if (scenario.includes('knowledge') || original.includes('知识库')) {
    questions.push('你更偏“文档管理”还是“AI 问答/RAG”能力？');
    questions.push('最终是嵌入现有产品，还是单独搭一套知识库后台？');
  }

  if (scenario.includes('dashboard') || scenario.includes('data_dashboard') || original.includes('仪表盘')) {
    questions.push('这个仪表盘最终是给内部团队看，还是给客户看？');
    questions.push('你更优先要报表分析、实时监控，还是可嵌入图表组件？');
  }

  if (scenario.includes('ai-customer-service') || original.includes('客服') || original.includes('工单')) {
    questions.push('你希望客服入口优先是网页聊天窗、站内消息，还是工单中心？');
    questions.push('复杂问题是直接转人工，还是必须转工单再流转处理？');
  }

  if ((stackComposition?.standard || []).length <= 2) {
    questions.push('你是否还需要权限、用户体系、API 接入或多租户能力？');
  }

  if ((scoring?.overview?.excellentCount || 0) === 0) {
    questions.push('如果可以牺牲一点灵活性，你是否更愿意选择开箱即用的现成产品？');
  }

  questions.push('如果我给你继续收窄结果，最优先想收窄的是部署方式、技术栈还是权限能力？');
  return [...new Set(questions)].slice(0, 4);
}

function buildRagSnapshot(inputSemantic = {}, scoring = {}, stackComposition = {}) {
  return {
    requirement: inputSemantic?.effectiveRequirement || inputSemantic?.originalRequirement || '',
    refinedQuery: inputSemantic?.refinedQuery || '',
    parsedConstraints: inputSemantic?.parsed?.constraints || {},
    selectedStack: stackComposition?.standard || [],
    topCandidates: (scoring?.scoredRepos || []).slice(0, 5).map(item => ({
      fullName: item.fullName,
      totalScore: item.totalScore,
      reasons: item.reasons || [],
      cautions: item.cautions || [],
    })),
  };
}

function runFeedbackRagModule({ inputSemantic, scoring, stackComposition }) {
  return {
    module: 'feedback_rag',
    feedbackQuestions: pickFeedbackQuestions(
      inputSemantic?.parsed || {},
      inputSemantic?.semanticFill || {},
      stackComposition || {},
      scoring || {},
    ),
    ragSnapshot: buildRagSnapshot(inputSemantic, scoring, stackComposition),
  };
}

module.exports = {
  runFeedbackRagModule,
};
