"use strict";

const fs = require("node:fs");
const path = require("node:path");

const { buildRuntimeV2FormalPreparePayload } = require("../modules/runtime-v2/orchestrator");
const { createDeploymentBoundAssistantLlmClient } = require("../modules/runtime-v2/deployment-assistant-client");
const { buildRuntimeV2FormalChainInvokers } = require("../modules/tr-v2/orchestrator");
const { runDraftCheckNode } = require("../modules/tr-v2/run-draft-check-node");
const {
  createSchoolSafetyV2RuntimeSupport,
  buildSchoolSafetyV2FormalRequest
} = require("../packs/school-safety-v2");

const PROJECT_ROOT = path.join(__dirname, "..");
const PROBE_JSON = path.join(PROJECT_ROOT, "test-results", "dismissal-1m-bracket-theme-probe.json");
const OUT_JSON = path.join(PROJECT_ROOT, "test-results", "dismissal-1m-checker-benchmark.json");
const OUT_MD = path.join(PROJECT_ROOT, "test-results", "dismissal-1m-checker-benchmark.md");

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeComparableText(value) {
  return normalizeText(value)
    .replace(/[【】{}「」『』（）()\[\]，。！？；：、,.!?;:\s]/g, "")
    .toLowerCase();
}

function sentenceSplit(text) {
  return normalizeText(text)
    .split(/\n+/)
    .flatMap((line) => line.split(/[。！？!?；;]/))
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildCharacterBigrams(text) {
  const normalized = normalizeComparableText(text);
  if (normalized.length <= 1) {
    return normalized ? [normalized] : [];
  }
  const result = [];
  for (let index = 0; index < normalized.length - 1; index += 1) {
    result.push(normalized.slice(index, index + 2));
  }
  return result;
}

function diceSimilarity(left, right) {
  const leftBigrams = buildCharacterBigrams(left);
  const rightBigrams = buildCharacterBigrams(right);
  if (leftBigrams.length === 0 || rightBigrams.length === 0) {
    return 0;
  }
  const rightBucket = new Map();
  for (const item of rightBigrams) {
    rightBucket.set(item, (rightBucket.get(item) || 0) + 1);
  }
  let overlap = 0;
  for (const item of leftBigrams) {
    const count = rightBucket.get(item) || 0;
    if (count > 0) {
      overlap += 1;
      rightBucket.set(item, count - 1);
    }
  }
  return (2 * overlap) / (leftBigrams.length + rightBigrams.length);
}

function bestPhraseSimilarity(phrases = [], text = "") {
  let bestScore = 0;
  for (const phrase of phrases) {
    const normalizedPhrase = normalizeText(phrase);
    if (!normalizedPhrase) {
      continue;
    }
    const direct = normalizeComparableText(text).includes(normalizeComparableText(normalizedPhrase));
    if (direct) {
      return 1;
    }
    const score = diceSimilarity(normalizedPhrase, text);
    if (score > bestScore) {
      bestScore = score;
    }
  }
  return bestScore;
}

function collectPhraseCandidates(point = {}) {
  const values = [
    point.semanticLabel,
    point.coreMeaning,
    point.expressionHint,
    ...(Array.isArray(point.semanticAliases) ? point.semanticAliases : []),
    ...(Array.isArray(point.requiredEvidenceSlots) ? point.requiredEvidenceSlots : [])
  ];
  return Array.from(new Set(values.map(normalizeText).filter(Boolean)));
}

function buildSlotKeywords(slotText = "") {
  const normalized = normalizeComparableText(slotText);
  const stopwords = new Set([
    "今天",
    "有点",
    "有些",
    "的时候",
    "一定要",
    "不要",
    "可以",
    "然后",
    "就是",
    "一下",
    "一下子",
    "或者",
    "还有",
    "已经",
    "这个",
    "那个",
    "路面",
    "今天有",
    "今天下",
    "同学们",
    "小朋友们"
  ]);
  const keywords = new Set();
  for (let length = 2; length <= 4; length += 1) {
    for (let index = 0; index <= normalized.length - length; index += 1) {
      const fragment = normalized.slice(index, index + length);
      if (stopwords.has(fragment)) {
        continue;
      }
      if (/^[0-9a-z]+$/u.test(fragment)) {
        continue;
      }
      keywords.add(fragment);
    }
  }
  return Array.from(keywords);
}

function containsKeyword(text = "", keyword = "") {
  return normalizeComparableText(text).includes(normalizeComparableText(keyword));
}

function slotMatched(slotText = "", segments = []) {
  const directScore = Math.max(...segments.map((segment) => bestPhraseSimilarity([slotText], segment)), 0);
  if (directScore >= 0.38) {
    return true;
  }
  const keywords = buildSlotKeywords(slotText);
  return keywords.some((keyword) => containsKeyword(segments.join(""), keyword));
}

function evaluateContextualPoint(point = {}, bodyText = "") {
  const segments = sentenceSplit(bodyText);
  const slots = Array.isArray(point.requiredEvidenceSlots)
    ? point.requiredEvidenceSlots.map(normalizeText).filter(Boolean)
    : [];
  if (slots.length === 0) {
    return {
      matched: bestPhraseSimilarity(collectPhraseCandidates(point), bodyText) >= 0.38,
      matchedSlotCount: 0,
      requiredSlotCount: 0
    };
  }

  const matchedFlags = slots.map((slot) => slotMatched(slot, segments));
  const matchedSlotCount = matchedFlags.filter(Boolean).length;
  const backgroundMatched = matchedFlags[0] === true;
  const actionMatched = matchedFlags.slice(1).some(Boolean);

  return {
    matched: backgroundMatched && actionMatched,
    matchedSlotCount,
    requiredSlotCount: slots.length,
    matchedFlags
  };
}

function evaluateStandardPoint(point = {}, bodyText = "") {
  const phrases = collectPhraseCandidates(point);
  const segments = sentenceSplit(bodyText);
  const bestScore = Math.max(
    bestPhraseSimilarity(phrases, bodyText),
    ...segments.map((segment) => bestPhraseSimilarity(phrases, segment)),
    0
  );
  return {
    matched: bestScore >= 0.38,
    bestScore
  };
}

function matchesOpening(openingRequirement = null, draft = {}) {
  const title = normalizeText(draft.title);
  const body = normalizeText(draft.body);
  const openingWindow = `${title}\n${body}`.slice(0, 40);
  const signals = Array.isArray(openingRequirement?.acceptedSignals)
    ? openingRequirement.acceptedSignals.map(normalizeText).filter(Boolean)
    : [];
  if (signals.length === 0) {
    return true;
  }
  return signals.some((signal) => openingWindow.includes(signal));
}

function matchesClosure(closureRequirement = null, draft = {}) {
  const body = normalizeText(draft.body);
  const endingWindow = body.slice(Math.max(0, body.length - 40));
  const signals = Array.isArray(closureRequirement?.acceptedSignals)
    ? closureRequirement.acceptedSignals.map(normalizeText).filter(Boolean)
    : [];
  if (signals.length === 0) {
    return true;
  }
  return signals.some((signal) => endingWindow.includes(signal))
    || /(告诉老师|告诉家长|找老师|找家长|找大人|记住这几条)/u.test(endingWindow);
}

function collectAudienceDriftIssues(expressionPolicy = null, draft = {}) {
  const issues = [];
  const text = `${normalizeText(draft.title)}\n${normalizeText(draft.body)}`;
  const forbiddenSceneFrames = Array.isArray(expressionPolicy?.forbiddenSceneFrames)
    ? expressionPolicy.forbiddenSceneFrames.map(normalizeText).filter(Boolean)
    : [];
  if (forbiddenSceneFrames.some((item) => item && text.includes(item))) {
    issues.push({
      issueType: "audience_drift",
      severity: "blocking",
      blocksDirectPass: true,
      repairHint: "去掉放学、离校、回家等被禁止场景，保持老师当场提醒。"
    });
  }
  if (/(小树|小蜗牛|亮晶晶|小树懒)/u.test(text)) {
    issues.push({
      issueType: "audience_drift",
      severity: "blocking",
      blocksDirectPass: true,
      repairHint: "去掉低幼拟人化比喻，保持自然直接。"
    });
  }
  return issues;
}

function buildLocalCheckResult({ runtimeExecutionBundleV2 = null, draft = null }) {
  const firstDraftCard = runtimeExecutionBundleV2?.firstDraftCard || null;
  const draftCheckCard = runtimeExecutionBundleV2?.draftCheckCard || null;
  const generation = firstDraftCard?.generationObligations || null;
  const validation = draftCheckCard?.validationObligations || null;
  const requiredPoints = Array.isArray(generation?.requiredCorePoints)
    ? generation.requiredCorePoints.filter((point) => point?.blockingEligible !== false)
    : [];
  const issues = [];

  if (!matchesOpening(generation?.openingRequirement, draft)) {
    issues.push({
      issueType: "missing_opening",
      severity: "blocking",
      blocksDirectPass: true,
      repairHint: "开头先直接称呼目标受众，再进入提醒。"
    });
  }

  if (!matchesClosure(generation?.closureRequirement, draft)) {
    issues.push({
      issueType: "missing_closure",
      severity: "blocking",
      blocksDirectPass: true,
      repairHint: "结尾补一句行动或求助提醒。"
    });
  }

  issues.push(...collectAudienceDriftIssues(generation?.expressionPolicy, draft));

  for (const point of requiredPoints) {
    const evaluation = point.obligationStrength === "contextual_required"
      ? evaluateContextualPoint(point, draft?.body || "")
      : evaluateStandardPoint(point, draft?.body || "");
    if (!evaluation.matched) {
      issues.push({
        issueType: "missing_required_point",
        severity: "blocking",
        blocksDirectPass: true,
        linkedPointId: point.pointId,
        repairHint: point.expressionHint || point.coreMeaning || "补齐对应主干点。"
      });
    }
  }

  return {
    status: issues.length > 0 ? "fail" : "pass",
    issueCount: issues.length,
    blockingIssueCount: issues.filter((item) => item.blocksDirectPass === true).length,
    issues,
    repairInstruction: issues.length > 0
      ? {
          strategy: "local_semantic_patch_only",
          issueTypes: issues.map((item) => item.issueType),
          linkedPointIds: issues.map((item) => item.linkedPointId).filter(Boolean)
        }
      : null,
    repairInstructionPresent: issues.length > 0,
    checkerMode: "local_semantic_nlp_prototype",
    validationSource: validation?.source || null
  };
}

function buildSampleRequests() {
  return {
    traffic_rain_lower_primary: {
      requestId: "benchmark_traffic_rain_lower_primary",
      scenarioId: "traffic_safety",
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      gradeBand: "lower_primary",
      contextFactAdmission: {
        schemaVersion: "tad_os_fact_admission_snapshot_v2",
        admittedFacts: [
          {
            factId: "school_safety.weather.current.benchmark_traffic_rain_lower_primary",
            factType: "school_safety.weather.current_condition",
            admissionState: "ready",
            generationAllowed: true,
            attributes: {
              signals: ["rain", "slippery"],
              severity: "moderate",
              conditionText: "中雨"
            },
            modelFacingSummary: "今天中雨，路面有些湿滑。"
          }
        ],
        blockedFacts: [],
        factSources: ["provider:test.dismissal_1m_checker_benchmark"],
        preferredFactSource: "provider:test.dismissal_1m_checker_benchmark",
        decisionSource: "provider:test.dismissal_1m_checker_benchmark"
      }
    },
    anti_drowning_upper_primary: {
      requestId: "benchmark_anti_drowning_upper_primary",
      scenarioId: "anti_drowning",
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      gradeBand: "upper_primary"
    },
    anti_bullying_upper_primary: {
      requestId: "benchmark_anti_bullying_upper_primary",
      scenarioId: "anti_bullying",
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      gradeBand: "upper_primary"
    },
    fire_emergency_upper_primary: {
      requestId: "benchmark_fire_emergency_upper_primary",
      scenarioId: "fire_emergency_safety",
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      gradeBand: "upper_primary"
    },
    network_safety_upper_primary: {
      requestId: "benchmark_network_safety_upper_primary",
      scenarioId: "network_safety",
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      gradeBand: "upper_primary"
    },
    mental_health_middle_school: {
      requestId: "benchmark_mental_health_middle_school",
      scenarioId: "mental_health",
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      gradeBand: "middle_school"
    },
    home_safety_lower_primary: {
      requestId: "benchmark_home_safety_lower_primary",
      scenarioId: "home_safety",
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      gradeBand: "lower_primary"
    }
  };
}

function buildSyntheticCases(realResults = []) {
  const syntheticCases = [];
  const trafficSample = realResults.find((item) => item.sampleId === "traffic_rain_lower_primary");
  if (trafficSample?.generatedDraft) {
    syntheticCases.push({
      sampleId: "traffic_rain_lower_primary_missing_actions",
      sourceType: "synthetic_negative",
      requestKey: "traffic_rain_lower_primary",
      draft: {
        title: trafficSample.generatedDraft.title,
        body: "小朋友们，今天下雨了，路面有些湿滑。记住这几条，有情况马上告诉老师或家长。"
      }
    });
  }
  const mentalHealthSample = realResults.find((item) => item.sampleId === "mental_health_middle_school");
  if (mentalHealthSample?.generatedDraft) {
    syntheticCases.push({
      sampleId: "mental_health_middle_school_scene_drift",
      sourceType: "synthetic_negative",
      requestKey: "mental_health_middle_school",
      draft: {
        title: mentalHealthSample.generatedDraft.title,
        body: `${normalizeText(mentalHealthSample.generatedDraft.body)}\n放学回家以后再和家长慢慢说。`
      }
    });
  }
  return syntheticCases;
}

function summarizeIssueTypes(checkResult = null) {
  return Array.isArray(checkResult?.issues)
    ? Array.from(new Set(checkResult.issues.map((item) => item.issueType).filter(Boolean)))
    : [];
}

function buildMarkdown(results = [], summary = {}) {
  const lines = [
    "# dismissal_1m checker benchmark",
    "",
    `- 生成时间：${summary.generatedAt}`,
    `- 样本数：${summary.sampleCount}`,
    `- LLM checker 平均耗时：${summary.averageLlmCheckElapsedMs}ms`,
    `- 本地 NLP checker 平均耗时：${summary.averageLocalCheckElapsedMs}ms`,
    `- 结果完全一致数：${summary.exactMatchCount}/${summary.sampleCount}`,
    ""
  ];
  for (const item of results) {
    lines.push(`## ${item.sampleId}`);
    lines.push("");
    lines.push(`- sourceType: ${item.sourceType}`);
    lines.push(`- llmElapsedMs: ${item.llmCheck.elapsedMs}`);
    lines.push(`- localElapsedMs: ${item.localCheck.elapsedMs}`);
    lines.push(`- llmStatus: ${item.llmCheck.status}`);
    lines.push(`- localStatus: ${item.localCheck.status}`);
    lines.push(`- llmIssues: ${item.llmCheck.issueTypes.join(", ") || "none"}`);
    lines.push(`- localIssues: ${item.localCheck.issueTypes.join(", ") || "none"}`);
    lines.push(`- exactMatch: ${item.exactMatch}`);
    lines.push("");
    lines.push("```text");
    lines.push(`标题：${item.draft.title || ""}`);
    lines.push("");
    lines.push(item.draft.body || "");
    lines.push("```");
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}

async function main() {
  if (!fs.existsSync(PROBE_JSON)) {
    throw new Error(`missing_probe_json:${PROBE_JSON}`);
  }
  const probe = JSON.parse(fs.readFileSync(PROBE_JSON, "utf8"));
  const realResults = Array.isArray(probe?.results) ? probe.results : [];
  const requestMap = buildSampleRequests();
  const support = createSchoolSafetyV2RuntimeSupport();
  const assistantLlmClient = createDeploymentBoundAssistantLlmClient({
    env: process.env,
    bindingFilePath: process.env.TAD_OS_PROVIDER_BINDING_FILE
  });
  const { checkerInvoker } = buildRuntimeV2FormalChainInvokers({
    dependencies: { assistantLlmClient }
  });

  const cases = [
    ...realResults.map((item) => ({
      sampleId: item.sampleId,
      sourceType: "real_first_draft",
      requestKey: item.sampleId,
      draft: item.generatedDraft
    })),
    ...buildSyntheticCases(realResults)
  ];

  const results = [];
  for (const sample of cases) {
    const requestSeed = requestMap[sample.requestKey];
    if (!requestSeed) {
      continue;
    }
    const request = buildSchoolSafetyV2FormalRequest(requestSeed);
    const formalPrepare = buildRuntimeV2FormalPreparePayload({
      request,
      options: support,
      includeInternal: true
    });
    const runtimeExecutionBundleV2 = formalPrepare.runtimeExecutionBundleV2;

    const llmStartedAt = Date.now();
    const llmExecution = await runDraftCheckNode({
      runtimeExecutionBundleV2,
      checkerInvoker,
      currentDraft: sample.draft,
      firstDraftExecutionResult: {
        generatedDraft: sample.draft
      }
    });
    const llmElapsedMs = Date.now() - llmStartedAt;

    const localStartedAt = Date.now();
    const localCheckResult = buildLocalCheckResult({
      runtimeExecutionBundleV2,
      draft: sample.draft
    });
    const localElapsedMs = Date.now() - localStartedAt;

    const llmCheckResult = llmExecution?.checkResult || null;
    const llmIssueTypes = summarizeIssueTypes(llmCheckResult);
    const localIssueTypes = summarizeIssueTypes(localCheckResult);
    const exactMatch = (llmCheckResult?.status || null) === (localCheckResult?.status || null)
      && JSON.stringify(llmIssueTypes) === JSON.stringify(localIssueTypes);

    results.push({
      sampleId: sample.sampleId,
      sourceType: sample.sourceType,
      draft: sample.draft,
      llmCheck: {
        elapsedMs: llmElapsedMs,
        nodeStatus: llmExecution?.status || null,
        status: llmCheckResult?.status || null,
        issueTypes: llmIssueTypes,
        issueCount: llmCheckResult?.issueCount || 0,
        blockingIssueCount: llmCheckResult?.blockingIssueCount || 0
      },
      localCheck: {
        elapsedMs: localElapsedMs,
        status: localCheckResult?.status || null,
        issueTypes: localIssueTypes,
        issueCount: localCheckResult?.issueCount || 0,
        blockingIssueCount: localCheckResult?.blockingIssueCount || 0
      },
      exactMatch
    });
  }

  const average = (values = []) => {
    if (values.length === 0) {
      return null;
    }
    return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  };
  const summary = {
    generatedAt: new Date().toISOString(),
    sampleCount: results.length,
    averageLlmCheckElapsedMs: average(results.map((item) => item.llmCheck.elapsedMs)),
    averageLocalCheckElapsedMs: average(results.map((item) => item.localCheck.elapsedMs)),
    exactMatchCount: results.filter((item) => item.exactMatch).length
  };

  fs.writeFileSync(OUT_JSON, JSON.stringify({ summary, results }, null, 2));
  fs.writeFileSync(OUT_MD, buildMarkdown(results, summary));
  process.stdout.write(JSON.stringify({
    outJson: OUT_JSON,
    outMd: OUT_MD,
    summary
  }, null, 2));
}

main().catch((error) => {
  process.stderr.write(`${error.stack || error.message || String(error)}\n`);
  process.exitCode = 1;
});
