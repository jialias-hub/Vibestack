export function analyzeAmbiguity(rawQuery = '', parsed = {}) {
  const points = [];
  const text = String(rawQuery || '').trim();
  const languages = parsed?.languages || [];
  const qualityLabels = (parsed?.qualities || []).map(item => String(item?.label || item?.filter || item));
  const lower = text.toLowerCase();

  if (qualityLabels.some(label => /轻量/.test(label)) && qualityLabels.some(label => /企业级|生产级/.test(label))) {
    points.push({
      point: '需求矛盾：轻量 与 企业级/生产级存在实现复杂度冲突',
      confidence: 0.94,
      suggestion: '优先保留轻量和快速落地，企业级能力建议在后续阶段逐步补齐',
    });
  }

  if (languages.length >= 2) {
    points.push({
      point: `技术栈存在多语言并行偏好：${languages.join(' / ')}`,
      confidence: 0.9,
      suggestion: '优先匹配团队最熟悉的主语言，其余语言作为兼容层或后续扩展',
    });
  } else if (/python/.test(lower) && /java/.test(lower)) {
    points.push({
      point: '技术栈矛盾：同时强调 Python 与 Java，可能增加实现复杂度',
      confidence: 0.88,
      suggestion: '若未明确分工，建议先以 Python 为主栈，Java 兼容需求后置',
    });
  }

  if ((parsed?.stage === 'prototype') && /企业级|高可用|大规模/.test(text)) {
    points.push({
      point: '阶段与目标存在张力：MVP/原型期 与 企业级/高可用诉求并不完全一致',
      confidence: 0.92,
      suggestion: '原型期优先验证核心场景，生产级能力可在成长期再补充',
    });
  }

  return {
    contentSafetyCheck: '合规',
    contentSafetyViolation: false,
    ambiguityAnalysis: {
      ambiguityPoints: points.length > 0 ? points : null,
      defaultSuggestion: points.length > 0
        ? '调用 Vibestack 规则型逻辑，优先采用高置信度且更轻量的需求信号，其余需求提示用户确认'
        : null,
      confidence: points.length > 0 ? Number((Math.max(...points.map(item => item.confidence)) * 0.96).toFixed(2)) : null,
    },
  };
}
