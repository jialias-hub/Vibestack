/**
 * 查询理解 — Node.js 版
 */

const KEYWORD_MAP = {
  'AI聊天': ['chatbot', 'chat', 'conversational-ai'],
  'RAG': ['rag', 'retrieval-augmented', 'knowledge-base', 'vector-search'],
  '知识库': ['knowledge-base', 'knowledge-graph', 'vector-database'],
  '文档问答': ['document-qa', 'rag', 'question-answering'],
  '后台管理': ['admin', 'dashboard', 'management-system', 'admin-panel'],
  '管理系统': ['admin', 'management', 'erp', 'crm'],
  '博客': ['blog', 'cms', 'static-site'],
  '电商': ['ecommerce', 'e-commerce', 'shopping'],
  '低代码': ['low-code', 'no-code', 'visual-builder'],
  '微服务': ['microservice', 'service-mesh', 'api-gateway'],
  '容器': ['docker', 'container', 'kubernetes', 'k8s'],
  '监控': ['monitoring', 'observability', 'metrics', 'prometheus'],
  '认证': ['authentication', 'auth', 'sso', 'oauth'],
  '爬虫': ['web-scraping', 'crawler', 'spider'],
  '图表': ['chart', 'visualization', 'dashboard'],
  '组件库': ['component-library', 'ui-kit', 'design-system'],
  '测试': ['testing', 'test-framework', 'e2e'],
  '数据库': ['database', 'orm', 'sql', 'nosql'],
  'AI框架': ['ai-framework', 'machine-learning', 'deep-learning'],
  'LLM': ['large-language-model', 'llm', 'gpt', 'language-model'],
  'Agent': ['ai-agent', 'autonomous-agent', 'agent-framework'],
  '向量数据库': ['vector-database', 'vector-store', 'embedding-database'],
  'Web框架': ['web-framework', 'http-framework', 'web-server'],
};

export function enhanceQuery(query) {
  const matchedKeywords = [];
  let enhanced = query;
  for (const [cnKey, enKeys] of Object.entries(KEYWORD_MAP)) {
    if (query.includes(cnKey)) {
      enhanced = enhanced.replace(cnKey, '');
      matchedKeywords.push(...enKeys);
    }
  }
  const remove = ['找', '推荐', '有什么', '哪个好', '我要', '我想要', '我想', '我需要', '求', '最好的', '给我的产品', '给产品', '接入一个', '接入', '做一个'];
  for (const w of remove) enhanced = enhanced.replace(w, '');
  enhanced = enhanced.replace(/[，。；、]/g, ' ').replace(/\s+/g, ' ').trim();
  const english = [...new Set(matchedKeywords)].slice(0, 6);
  if (english.length > 0 && enhanced) {
    return `${enhanced} ${english.join(' ')}`.trim();
  }
  if (english.length > 0) {
    return english.join(' ');
  }
  return enhanced.trim() || query;
}
