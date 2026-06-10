"use strict";

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function summarizeEvidence(result) {
  return (result?.results || []).map((item) => ({
    chunkId: item.chunkId,
    sourceId: item.sourceId,
    title: item.title,
    authorityLevel: item.authorityLevel,
    matchedBy: item.matchedBy,
    evidenceSummary: item.evidenceText,
    sourceRef: item.sourceRef,
    sourceRegistryRef: item.sourceRegistryRef || null
  }));
}

function collectCandidateAxes(result) {
  const axes = {
    domains: [],
    topics: [],
    audiences: [],
    timeWindows: [],
    riskPriorities: [],
    seasons: [],
    localityTags: []
  };

  for (const item of result?.results || []) {
    const metadata = item.metadata || {};
    axes.domains.push(metadata.domain);
    axes.topics.push(metadata.topic);
    axes.audiences.push(metadata.audience);
    axes.timeWindows.push(metadata.timeWindow);
    axes.riskPriorities.push(metadata.riskPriority);
    axes.seasons.push(metadata.season);
    axes.localityTags.push(metadata.localityTag);
  }

  return Object.fromEntries(
    Object.entries(axes).map(([key, values]) => [key, unique(values.flatMap((value) => Array.isArray(value) ? value : [value]))])
  );
}

function buildBoundaryAnswers() {
  return {
    lifecycle: "建包期能力，不进入请求期实时主链。",
    layer: "当前产物主归属 DKB，输出给 PDE 做策略定义，输出给 DPF 做 Pack 编译准备。",
    mainlineSemanticsRisk: "不把业务语义写回 modules 主链，只保留通用证据、来源、过滤维度和草案字段。",
    futurePackReuse: "接口按 source、chunk、evidence、prdDraft 建模，不绑定 School，可复用于其他 Pack。"
  };
}

function draftPackPrd({
  packCandidate = {},
  query,
  retrievalResult,
  pdeInputContract = null,
  generatedAt = new Date().toISOString()
}) {
  const evidence = summarizeEvidence(retrievalResult);
  const axes = collectCandidateAxes(retrievalResult);
  const packId = packCandidate.packId || packCandidate.id || "pack_candidate";
  const packName = packCandidate.packName || packCandidate.name || packId;

  return {
    schemaVersion: "tad_os_pack_prd_draft_v1",
    generatedBy: "Kepler",
    generatedAt,
    lifecycle: "build_time",
    ownerLayer: "DKB",
    targetConsumers: ["PDE", "DPF"],
    packCandidate: {
      packId,
      packName,
      domain: packCandidate.domain || axes.domains[0] || "generic",
      sourceQuery: query || retrievalResult?.query || ""
    },
    boundaryAnswers: buildBoundaryAnswers(),
    objectives: [
      "把外部知识资料整理成可追溯的 Pack 设计输入。",
      "为 PDE 提供策略问题、候选维度与证据依据。",
      "为 DPF 提供后续可编译资产的候选清单。"
    ],
    knowledgeInputs: {
      evidenceCount: evidence.length,
      candidateAxes: axes,
      evidence
    },
    proposedCapabilityScope: [
      "资料导入与来源追溯",
      "知识切片与检索",
      "候选事实和候选规则整理",
      "Pack PRD 草案生成"
    ],
    packContractBoundary: {
      allowed: [
        "把草案交给人工评审或 PDE 策略定义。",
        "把已评审规则再交给 DPF 编译为 Pack 产物。",
        "保留 sourceRef 以支持复核。"
      ],
      forbidden: [
        "不得把 RAG 结果直接写进生成 prompt。",
        "不得绕过 Pack Contract 形成运行时强规则。",
        "不得在 modules/pma 或 modules/tr 中新增业务语义默认值。"
      ]
    },
    pdeInput: pdeInputContract
      ? {
          contractRef: {
            schemaVersion: pdeInputContract.schemaVersion,
            generatedBy: pdeInputContract.generatedBy,
            generatedAt: pdeInputContract.generatedAt,
            ownerLayer: pdeInputContract.ownerLayer,
            targetLayer: pdeInputContract.targetLayer,
            packId: pdeInputContract.packCandidate?.packId || packId
          },
          themeStrategyInput: pdeInputContract.pdeTasks?.themeStrategyInput || [],
          ruleStrategyInput: pdeInputContract.pdeTasks?.ruleStrategyInput || [],
          riskAndFailureInput: pdeInputContract.pdeTasks?.riskAndFailureInput || [],
          policyContextInput: pdeInputContract.pdeTasks?.policyContextInput || []
        }
      : {
      strategyQuestions: [
        "哪些证据可以沉淀为 Pack 策略，哪些只作为背景材料？",
        "候选规则的适用范围、优先级和冲突处理如何定义？",
        "哪些字段需要进入 Pack build strategy，哪些字段留在资料层？"
      ],
      candidatePolicyAxes: axes
    },
    pdeInputContract,
    dpfInput: {
      candidateArtifacts: [
        "source-manifest",
        "knowledge-chunks",
        "evidence-map",
        "candidate-rule-inventory",
        "pack-build-strategy-draft"
      ],
      evidenceRefs: evidence.map((item) => ({
        chunkId: item.chunkId,
        sourceId: item.sourceId,
        authorityLevel: item.authorityLevel
      }))
    },
    openQuestions: [
      "哪些候选规则需要人工确认后才能进入 Pack Contract？",
      "当前资料是否覆盖目标 Pack 的核心使用场景？",
      "是否需要补充更高权威等级来源？"
    ]
  };
}

module.exports = {
  draftPackPrd,
  buildBoundaryAnswers
};
