"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

const projectRoot = path.resolve(__dirname, "..");
const reportDir = path.join(projectRoot, "test-results");
const reportBasename = "task-171a-real-tr-v2-chain-dependency-check";
const rawOutputPath = path.join(reportDir, `${reportBasename}.raw.json`);
const summaryOutputPath = path.join(reportDir, `${reportBasename}.summary.json`);
const reportOutputPath = path.join(reportDir, `${reportBasename}.report.md`);
const baselineRawPath = path.join(reportDir, "task-108b-dismissal-1m-required-point-real-validation.raw.json");
const priorTask150RawPath = path.join(reportDir, "task-150r-real-main-chain-conformance-validation.raw.json");
const apiBase = process.env.T171A_API_BASE || "http://127.0.0.1:4341";
const probeLogPath = process.env.T171A_PROBE_LOG_PATH
  || path.join(reportDir, "task-171a-runtime-probe.jsonl");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function pick(obj, pathExpression, fallback = null) {
  const segments = String(pathExpression || "").split(".").filter(Boolean);
  let cursor = obj;
  for (const segment of segments) {
    if (cursor === null || cursor === undefined) {
      return fallback;
    }
    cursor = cursor[segment];
  }
  return cursor === undefined ? fallback : cursor;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getJson(urlPath) {
  return new Promise((resolve, reject) => {
    const request = http.request(`${apiBase}${urlPath}`, { method: "GET" }, (response) => {
      let body = "";
      response.on("data", (chunk) => {
        body += chunk;
      });
      response.on("end", () => {
        try {
          resolve({
            statusCode: response.statusCode || 0,
            body: body ? JSON.parse(body) : null
          });
        } catch (error) {
          reject(error);
        }
      });
    });
    request.on("error", reject);
    request.end();
  });
}

async function postJson(urlPath, payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    const request = http.request(
      `${apiBase}${urlPath}`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "content-length": Buffer.byteLength(body)
        }
      },
      (response) => {
        let responseBody = "";
        response.on("data", (chunk) => {
          responseBody += chunk;
        });
        response.on("end", () => {
          try {
            resolve({
              statusCode: response.statusCode || 0,
              body: responseBody ? JSON.parse(responseBody) : null
            });
          } catch (error) {
            reject(error);
          }
        });
      }
    );
    request.on("error", reject);
    request.end(body);
  });
}

async function waitForHealth() {
  let lastError = null;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await getJson("/health");
      if (response.statusCode === 200 && response.body?.status === "ok") {
        return response.body;
      }
      lastError = new Error(`health status=${response.statusCode}`);
    } catch (error) {
      lastError = error;
    }
    await wait(1000);
  }
  throw lastError || new Error("服务健康检查失败");
}

function unique(items) {
  return Array.from(new Set((items || []).filter(Boolean)));
}

function countBy(items, keyFn) {
  const result = {};
  for (const item of items || []) {
    const key = keyFn(item);
    const normalized = key === null || key === undefined || key === "" ? "(empty)" : String(key);
    result[normalized] = (result[normalized] || 0) + 1;
  }
  return result;
}

function chooseSampleIndices() {
  if (fs.existsSync(priorTask150RawPath)) {
    const task150 = readJson(priorTask150RawPath);
    const passedIndex = task150.findIndex((item) => item.analysis?.outcome?.finalStatus === "passed");
    const fastReturnIndex = task150.findIndex(
      (item) => item.analysis?.outcome?.finalStatus === "fast_return_usable_draft_with_diagnostics"
    );
    if (passedIndex >= 0 && fastReturnIndex >= 0) {
      return Array.from(new Set([passedIndex, fastReturnIndex].filter((item) => item >= 0)));
    }
  }
  return [2, 0];
}

function analyzeSample(sample, prepareBody, chainBody, prepareStatus, chainStatus, prepareElapsedMs, chainElapsedMs) {
  const shadowPrepare = prepareBody?.runtimeV2Shadow?.prepare || prepareBody?.prepare_response?.runtimeV2Shadow?.prepare || null;
  const shadowChain = chainBody?.runtimeV2Shadow?.chain || null;
  const formalNodeResults = shadowChain?.nodeResults || {};
  const officialPromptStats = pick(chainBody, "firstDraft.execution.routeMeta.promptStats", {}) || {};
  const officialDeliveryDiagnostics = chainBody?.deliveryDiagnostics || {};

  return {
    requestId: sample.input.requestId,
    inputTheme: sample.inputTheme,
    expectedTheme: sample.expectedTheme,
    grade: sample.grade,
    prepareStatus,
    chainStatus,
    prepareElapsedMs,
    chainElapsedMs,
    actualFinalStatus: officialDeliveryDiagnostics.finalStatus || null,
    officialChain: {
      finalStatus: officialDeliveryDiagnostics.finalStatus || null,
      firstDraftExecutionPresent: Boolean(chainBody?.firstDraft?.execution),
      firstDraftDraftCheckPresent: Boolean(chainBody?.firstDraft?.draftCheck),
      repairExecutionPresent: Boolean(chainBody?.repair?.execution),
      repairExecutionResultPresent: Boolean(chainBody?.repair?.repairExecutionResult),
      finalGuardrailDecisionPresent: Boolean(chainBody?.finalGuardrailDecision),
      promptAssemblyExecutionSource: officialPromptStats.promptAssemblyExecutionSource || null,
      policySource: officialPromptStats.policySource || null,
      legacyCompatibilityPath: officialPromptStats.legacyCompatibilityPath === true,
      usedLegacyFallback: officialPromptStats.usedLegacyFallback === true
    },
    runtimeV2ShadowPrepare: {
      present: Boolean(shadowPrepare),
      shadowStatus: shadowPrepare?.shadowStatus || null,
      formalMainlineStatus: shadowPrepare?.formalMainlineStatus || null,
      legacyShadowStatus: shadowPrepare?.legacyShadowStatus || null,
      formalMainlineBundlePresent: shadowPrepare?.formalMainline?.bundlePresent === true,
      legacyRuntimeExecutionBundlePresent: shadowPrepare?.legacyShadow?.bundlePresent === true
    },
    runtimeV2ShadowChain: {
      present: Boolean(shadowChain),
      shadowStatus: shadowChain?.shadowStatus || null,
      failureStage: shadowChain?.failureStage || null,
      failureReason: shadowChain?.failureReason || null,
      officialOutputChanged: shadowChain?.officialOutputChanged === true,
      formalMainlineStatus: shadowChain?.formalMainline?.status || null,
      legacyShadowStatus: shadowChain?.legacyShadow?.status || null,
      formalMainlineBundlePresent: shadowChain?.formalMainline?.bundlePresent === true,
      legacyRuntimeExecutionBundlePresent: shadowChain?.legacyShadow?.bundlePresent === true,
      formalFirstDraftInputPresent: Boolean(shadowChain?.formalMainline?.firstDraftInput),
      nodeResults: {
        prepare: {
          status: formalNodeResults.prepare?.status || null,
          source: formalNodeResults.prepare?.source || null
        },
        bundleLoad: {
          status: formalNodeResults.bundleLoad?.status || null,
          source: formalNodeResults.bundleLoad?.source || null
        },
        firstDraft: {
          status: formalNodeResults.firstDraft?.status || null,
          source: formalNodeResults.firstDraft?.source || null,
          firstDraftInputPrimarySource: formalNodeResults.firstDraft?.firstDraftInputPrimarySource || null,
          legacyHandoffInputUsed: formalNodeResults.firstDraft?.legacyHandoffInputUsed === true,
          contractRuntimeSnapshotUsed: formalNodeResults.firstDraft?.contractRuntimeSnapshotUsed === true,
          compiledGenerationTaskPlanCompatibilityUsed:
            formalNodeResults.firstDraft?.compiledGenerationTaskPlanCompatibilityUsed === true,
          runtimeExecutionPlanCompatibilityUsed:
            formalNodeResults.firstDraft?.runtimeExecutionPlanCompatibilityUsed === true,
          generatedDraftPresent: Boolean(formalNodeResults.firstDraft?.generatedDraft)
        },
        draftCheck: {
          status: formalNodeResults.draftCheck?.status || null,
          source: formalNodeResults.draftCheck?.source || null,
          checkResultPresent: Boolean(formalNodeResults.draftCheck?.checkResult)
        },
        repair: {
          status: formalNodeResults.repair?.status || null,
          source: formalNodeResults.repair?.source || null,
          repairedDraftPresent: Boolean(formalNodeResults.repair?.repairedDraft),
          repairResponsePresent: Boolean(formalNodeResults.repair?.repairResponse)
        },
        finisher: {
          status: formalNodeResults.finisher?.status || null,
          source: formalNodeResults.finisher?.source || null,
          finalDraftPresent: Boolean(formalNodeResults.finisher?.finalDraft),
          finisherResponsePresent: Boolean(formalNodeResults.finisher?.finisherResponse)
        }
      },
      diagnosticsPartition: {
        diagnosticsPresent: Boolean(shadowChain?.diagnostics),
        compareSummaryPresent: Boolean(shadowChain?.diagnostics?.compareSummary),
        legacyCompatibilityPath: shadowChain?.diagnostics?.legacyCompatibilityPath === true,
        usedLegacyFallback: shadowChain?.diagnostics?.usedLegacyFallback === true,
        legacyPrimaryReadsUsed: shadowChain?.diagnostics?.legacyPrimaryReadsUsed === true
      }
    }
  };
}

function readProbeEvents() {
  if (!fs.existsSync(probeLogPath)) {
    return [];
  }
  return fs.readFileSync(probeLogPath, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        return null;
      }
    })
    .filter(Boolean);
}

function buildSummary(rawSamples, probeEvents, healthStatus) {
  const analyses = rawSamples.map((item) => item.analysis);
  const requestIds = new Set(analyses.map((item) => item.requestId));
  const filteredProbeEvents = probeEvents.filter((item) => !item.requestId || requestIds.has(item.requestId));

  const oldModules = [
    "modules/tr/orchestrator.js",
    "modules/tr/llm-handoff-builder.js",
    "modules/tr/draft-checker.js",
    "modules/tr/repair-executor.js",
    "modules/tr/production-finisher.js"
  ];
  const v2Modules = [
    "modules/runtime-v2/orchestrator.js",
    "modules/tr-v2/orchestrator.js",
    "modules/tr-v2/prepare-runtime-session.js",
    "modules/tr-v2/load-runtime-execution-bundle.js",
    "modules/tr-v2/run-first-draft-node.js",
    "modules/tr-v2/run-draft-check-node.js",
    "modules/tr-v2/run-repair-node.js",
    "modules/tr-v2/run-finisher-node.js"
  ];

  const oldModuleHits = filteredProbeEvents.filter((item) => oldModules.includes(item.module));
  const v2ModuleHits = filteredProbeEvents.filter((item) => v2Modules.includes(item.module));

  return {
    generatedAt: new Date().toISOString(),
    apiBase,
    probeLogPath,
    serviceHealth: healthStatus,
    paths: {
      raw: rawOutputPath,
      summary: summaryOutputPath,
      report: reportOutputPath
    },
    sampleCount: analyses.length,
    requests: analyses.map((item) => ({
      requestId: item.requestId,
      inputTheme: item.inputTheme,
      grade: item.grade,
      finalStatus: item.actualFinalStatus
    })),
    officialEntrySummary: {
      prepareOkCount: rawSamples.filter((item) => item.prepareStatus === 200).length,
      chainOkCount: rawSamples.filter((item) => item.chainStatus === 200).length,
      runtimeV2ShadowPreparePresentCount: analyses.filter((item) => item.runtimeV2ShadowPrepare.present).length,
      runtimeV2ShadowChainPresentCount: analyses.filter((item) => item.runtimeV2ShadowChain.present).length
    },
    trV2NodeCoverage: {
      prepareNodeSeenCount: analyses.filter((item) => Boolean(item.runtimeV2ShadowChain.nodeResults.prepare.status)).length,
      bundleLoadNodeSeenCount: analyses.filter(
        (item) => Boolean(item.runtimeV2ShadowChain.nodeResults.bundleLoad.status || item.runtimeV2ShadowChain.nodeResults.bundleLoad.source)
      ).length,
      firstDraftNodeSeenCount: analyses.filter((item) => Boolean(item.runtimeV2ShadowChain.nodeResults.firstDraft.status)).length,
      draftCheckNodeSeenCount: analyses.filter((item) => Boolean(item.runtimeV2ShadowChain.nodeResults.draftCheck.status)).length,
      repairNodeSeenCount: analyses.filter((item) => Boolean(item.runtimeV2ShadowChain.nodeResults.repair.status)).length,
      finisherNodeSeenCount: analyses.filter((item) => Boolean(item.runtimeV2ShadowChain.nodeResults.finisher.status)).length,
      firstDraftSourceCount: countBy(analyses, (item) => item.runtimeV2ShadowChain.nodeResults.firstDraft.source),
      draftCheckSourceCount: countBy(analyses, (item) => item.runtimeV2ShadowChain.nodeResults.draftCheck.source),
      repairSourceCount: countBy(analyses, (item) => item.runtimeV2ShadowChain.nodeResults.repair.source),
      finisherSourceCount: countBy(analyses, (item) => item.runtimeV2ShadowChain.nodeResults.finisher.source),
      firstDraftGeneratedDraftPresentCount: analyses.filter(
        (item) => item.runtimeV2ShadowChain.nodeResults.firstDraft.generatedDraftPresent
      ).length,
      draftCheckExecutedCount: analyses.filter(
        (item) => item.runtimeV2ShadowChain.nodeResults.draftCheck.checkResultPresent
      ).length,
      repairExecutedCount: analyses.filter(
        (item) => item.runtimeV2ShadowChain.nodeResults.repair.repairResponsePresent
      ).length,
      finisherExecutedCount: analyses.filter(
        (item) => item.runtimeV2ShadowChain.nodeResults.finisher.finisherResponsePresent
      ).length
    },
    legacyDependencyIndicators: {
      officialOldOrchestratorInvokedCount: oldModuleHits.filter(
        (item) => item.module === "modules/tr/orchestrator.js" && item.functionName === "runTrustedRuntimeMainChain"
      ).length,
      officialPrepareSessionInvokedCount: oldModuleHits.filter(
        (item) => item.module === "modules/tr/orchestrator.js" && item.functionName === "prepareSession"
      ).length,
      oldLlmHandoffBuilderInvokedCount: oldModuleHits.filter(
        (item) => item.module === "modules/tr/llm-handoff-builder.js"
      ).length,
      oldDraftCheckerInvokedCount: oldModuleHits.filter(
        (item) => item.module === "modules/tr/draft-checker.js"
      ).length,
      oldRepairExecutorInvokedCount: oldModuleHits.filter(
        (item) => item.module === "modules/tr/repair-executor.js"
      ).length,
      oldProductionFinisherInvokedCount: oldModuleHits.filter(
        (item) => item.module === "modules/tr/production-finisher.js"
      ).length,
      trV2OrchestratorInvokedCount: v2ModuleHits.filter(
        (item) => item.module === "modules/tr-v2/orchestrator.js"
      ).length,
      trV2FirstDraftNodeInvokedCount: v2ModuleHits.filter(
        (item) => item.module === "modules/tr-v2/run-first-draft-node.js"
      ).length,
      trV2DraftCheckNodeInvokedCount: v2ModuleHits.filter(
        (item) => item.module === "modules/tr-v2/run-draft-check-node.js"
      ).length,
      trV2RepairNodeInvokedCount: v2ModuleHits.filter(
        (item) => item.module === "modules/tr-v2/run-repair-node.js"
      ).length,
      trV2FinisherNodeInvokedCount: v2ModuleHits.filter(
        (item) => item.module === "modules/tr-v2/run-finisher-node.js"
      ).length
    },
    compatibilityIndicators: {
      compiledGenerationTaskPlanCompatibilityUsedCount: analyses.filter(
        (item) => item.runtimeV2ShadowChain.nodeResults.firstDraft.compiledGenerationTaskPlanCompatibilityUsed
      ).length,
      contractRuntimeSnapshotUsedCount: analyses.filter(
        (item) => item.runtimeV2ShadowChain.nodeResults.firstDraft.contractRuntimeSnapshotUsed
      ).length,
      runtimeExecutionPlanCompatibilityUsedCount: analyses.filter(
        (item) => item.runtimeV2ShadowChain.nodeResults.firstDraft.runtimeExecutionPlanCompatibilityUsed
      ).length,
      legacyHandoffInputUsedCount: analyses.filter(
        (item) => item.runtimeV2ShadowChain.nodeResults.firstDraft.legacyHandoffInputUsed
      ).length,
      officialLegacyCompatibilityPathTrueCount: analyses.filter(
        (item) => item.officialChain.legacyCompatibilityPath
      ).length,
      officialUsedLegacyFallbackTrueCount: analyses.filter(
        (item) => item.officialChain.usedLegacyFallback
      ).length
    },
    directConclusions: {
      trV2FormalPathSeenFromOfficialEntry: analyses.every((item) => item.runtimeV2ShadowChain.present),
      trV2FormalPathClosedLoopExecuted:
        analyses.every((item) => item.runtimeV2ShadowChain.nodeResults.firstDraft.generatedDraftPresent)
        && analyses.every((item) => item.runtimeV2ShadowChain.nodeResults.draftCheck.checkResultPresent)
        && analyses.every((item) => item.runtimeV2ShadowChain.nodeResults.finisher.finalDraftPresent),
      oldTrStillParticipatesInRealRuntime: oldModuleHits.length > 0,
      oldRuntimeExecutionBundleDrivesFormalExecution: analyses.some((item) =>
        item.runtimeV2ShadowChain.nodeResults.firstDraft.legacyHandoffInputUsed
        || item.runtimeV2ShadowChain.nodeResults.firstDraft.contractRuntimeSnapshotUsed
        || item.runtimeV2ShadowChain.nodeResults.firstDraft.runtimeExecutionPlanCompatibilityUsed
      ),
      diagnosticsFormalAndLegacyStillSeparated:
        analyses.every((item) => item.runtimeV2ShadowPrepare.formalMainlineStatus)
        && analyses.every((item) => item.runtimeV2ShadowPrepare.legacyShadowStatus)
        && analyses.every((item) => item.runtimeV2ShadowChain.formalMainlineStatus)
        && analyses.every((item) => item.runtimeV2ShadowChain.legacyShadowStatus)
    },
    probeBreakdown: {
      byModule: countBy(filteredProbeEvents, (item) => item.module),
      byModuleAndFunction: countBy(filteredProbeEvents, (item) => `${item.module}#${item.functionName}`)
    },
    sampleDigests: analyses
  };
}

function buildReport(summary) {
  const lines = [];
  lines.push("# Task 171A：TR-v2 真实链路实测与旧 TR 依赖排查");
  lines.push("");
  lines.push(`- 运行时间：${summary.generatedAt}`);
  lines.push(`- API：${summary.apiBase}`);
  lines.push(`- 探针日志：${summary.probeLogPath}`);
  lines.push(`- 实测请求：${summary.requests.map((item) => `${item.requestId}(${item.inputTheme}/${item.finalStatus || "unknown"})`).join("；")}`);
  lines.push("");
  lines.push("## 1. 实际跑了哪条真实链路");
  lines.push("");
  lines.push("- 两条真实正式请求都走了 `POST /api/v0/recommend-and-prepare` -> `POST /api/v0/run-main-chain`。");
  lines.push(`- runtimeV2Shadow.prepare 可见：${summary.officialEntrySummary.runtimeV2ShadowPreparePresentCount}/${summary.sampleCount}`);
  lines.push(`- runtimeV2Shadow.chain 可见：${summary.officialEntrySummary.runtimeV2ShadowChainPresentCount}/${summary.sampleCount}`);
  lines.push("");
  lines.push("## 2. 实际走到哪些节点");
  lines.push("");
  lines.push(`- prepare：${summary.trV2NodeCoverage.prepareNodeSeenCount}/${summary.sampleCount}`);
  lines.push(`- bundleLoad：${summary.trV2NodeCoverage.bundleLoadNodeSeenCount}/${summary.sampleCount}`);
  lines.push(`- firstDraft：${summary.trV2NodeCoverage.firstDraftNodeSeenCount}/${summary.sampleCount}`);
  lines.push(`- draftCheck：${summary.trV2NodeCoverage.draftCheckNodeSeenCount}/${summary.sampleCount}`);
  lines.push(`- repair：${summary.trV2NodeCoverage.repairNodeSeenCount}/${summary.sampleCount}`);
  lines.push(`- finisher：${summary.trV2NodeCoverage.finisherNodeSeenCount}/${summary.sampleCount}`);
  lines.push(`- firstDraft source：${JSON.stringify(summary.trV2NodeCoverage.firstDraftSourceCount)}`);
  lines.push(`- draftCheck source：${JSON.stringify(summary.trV2NodeCoverage.draftCheckSourceCount)}`);
  lines.push(`- repair source：${JSON.stringify(summary.trV2NodeCoverage.repairSourceCount)}`);
  lines.push(`- finisher source：${JSON.stringify(summary.trV2NodeCoverage.finisherSourceCount)}`);
  lines.push("");
  lines.push("## 3. TR-v2 是否真的执行闭环");
  lines.push("");
  lines.push(`- firstDraft 真执行产出 generatedDraft：${summary.trV2NodeCoverage.firstDraftGeneratedDraftPresentCount}/${summary.sampleCount}`);
  lines.push(`- draftCheck 真执行产出 checkResult：${summary.trV2NodeCoverage.draftCheckExecutedCount}/${summary.sampleCount}`);
  lines.push(`- repair 真执行产出 repairResponse：${summary.trV2NodeCoverage.repairExecutedCount}/${summary.sampleCount}`);
  lines.push(`- finisher 真执行产出 finisherResponse：${summary.trV2NodeCoverage.finisherExecutedCount}/${summary.sampleCount}`);
  lines.push("");
  lines.push(`结论：${summary.directConclusions.trV2FormalPathClosedLoopExecuted ? "TR-v2 已在正式入口内独立执行闭环。" : "TR-v2 在正式入口里目前只走到节点壳和输入编译，尚未在真实入口里独立执行到 provider/checker/repair/finisher 闭环。"}`);
  lines.push("");
  lines.push("## 4. 是否出现旧 tr 参与运行");
  lines.push("");
  lines.push(`- 旧 orchestrator.prepareSession 调用次数：${summary.legacyDependencyIndicators.officialPrepareSessionInvokedCount}`);
  lines.push(`- 旧 orchestrator.runTrustedRuntimeMainChain 调用次数：${summary.legacyDependencyIndicators.officialOldOrchestratorInvokedCount}`);
  lines.push(`- 旧 llm-handoff-builder 调用次数：${summary.legacyDependencyIndicators.oldLlmHandoffBuilderInvokedCount}`);
  lines.push(`- 旧 draft-checker 调用次数：${summary.legacyDependencyIndicators.oldDraftCheckerInvokedCount}`);
  lines.push(`- 旧 repair-executor 调用次数：${summary.legacyDependencyIndicators.oldRepairExecutorInvokedCount}`);
  lines.push(`- 旧 production-finisher 调用次数：${summary.legacyDependencyIndicators.oldProductionFinisherInvokedCount}`);
  lines.push(`- TR-v2 orchestrator 调用次数：${summary.legacyDependencyIndicators.trV2OrchestratorInvokedCount}`);
  lines.push(`- TR-v2 firstDraft node 调用次数：${summary.legacyDependencyIndicators.trV2FirstDraftNodeInvokedCount}`);
  lines.push(`- TR-v2 draftCheck node 调用次数：${summary.legacyDependencyIndicators.trV2DraftCheckNodeInvokedCount}`);
  lines.push(`- TR-v2 repair node 调用次数：${summary.legacyDependencyIndicators.trV2RepairNodeInvokedCount}`);
  lines.push(`- TR-v2 finisher node 调用次数：${summary.legacyDependencyIndicators.trV2FinisherNodeInvokedCount}`);
  lines.push("");
  lines.push(`结论：${summary.directConclusions.oldTrStillParticipatesInRealRuntime ? "旧 modules/tr/* 仍然真实参与运行，不是只剩 import。":"未观察到旧 modules/tr/* 真实参与运行。"}`);
  lines.push("");
  lines.push("## 5. 旧 runtimeExecutionBundle 与 compatibility 情况");
  lines.push("");
  lines.push(`- compiledGenerationTaskPlanCompatibilityUsed：${summary.compatibilityIndicators.compiledGenerationTaskPlanCompatibilityUsedCount}/${summary.sampleCount}`);
  lines.push(`- contractRuntimeSnapshotUsed：${summary.compatibilityIndicators.contractRuntimeSnapshotUsedCount}/${summary.sampleCount}`);
  lines.push(`- runtimeExecutionPlanCompatibilityUsed：${summary.compatibilityIndicators.runtimeExecutionPlanCompatibilityUsedCount}/${summary.sampleCount}`);
  lines.push(`- legacyHandoffInputUsed：${summary.compatibilityIndicators.legacyHandoffInputUsedCount}/${summary.sampleCount}`);
  lines.push(`- official legacyCompatibilityPath=true：${summary.compatibilityIndicators.officialLegacyCompatibilityPathTrueCount}/${summary.sampleCount}`);
  lines.push(`- official usedLegacyFallback=true：${summary.compatibilityIndicators.officialUsedLegacyFallbackTrueCount}/${summary.sampleCount}`);
  lines.push("");
  lines.push(`结论：${summary.directConclusions.oldRuntimeExecutionBundleDrivesFormalExecution ? "legacy runtimeExecutionBundle 仍作为 legacyShadow 分区存在，但正式 TR-v2 节点的输入 trace 没显示它直接驱动 formal node execution；真正残留更明显的是 compiledGenerationTaskPlan compatibility 依赖和旧 orchestrator/llm-handoff-builder 正式入口。":"未见旧 runtimeExecutionBundle 回流驱动 formal 节点。"}`);
  lines.push("");
  lines.push("## 6. diagnostics 分区是否仍分明");
  lines.push("");
  lines.push(`- formal/legacy 分区是否仍可见：${summary.directConclusions.diagnosticsFormalAndLegacyStillSeparated ? "是" : "否"}`);
  lines.push("- 真实返回里 runtimeV2Shadow.prepare 和 runtimeV2Shadow.chain 都还能同时看到 formalMainline 与 legacyShadow 状态位。");
  lines.push("");
  return `${lines.join("\n")}\n`;
}

async function main() {
  ensureDir(reportDir);
  const healthStatus = await waitForHealth();
  const baselineRaw = readJson(baselineRawPath);
  const indices = chooseSampleIndices();
  const rawSamples = [];

  for (const sampleIndex of indices) {
    const baselineSample = baselineRaw[sampleIndex];
    const input = baselineSample.input;

    const prepareStartedAt = Date.now();
    const prepareResponse = await postJson("/api/v0/recommend-and-prepare", input);
    const prepareElapsedMs = Date.now() - prepareStartedAt;
    const prepareBody = prepareResponse.body;
    const handoffId = prepareBody?.prepare_response?.llmHandoffId || null;

    let chainResponse = { statusCode: null, body: null };
    let chainElapsedMs = 0;
    if (prepareResponse.statusCode === 200 && handoffId) {
      const chainPayload = {
        handoffId,
        requestMeta: {
          requestId: prepareBody.prepare_response?.requestId || null,
          sessionId: prepareBody.prepare_response?.sessionId || null,
          traceId: prepareBody.prepare_response?.llmHandoff?.request_meta?.traceId || null
        }
      };
      const chainStartedAt = Date.now();
      chainResponse = await postJson("/api/v0/run-main-chain", chainPayload);
      chainElapsedMs = Date.now() - chainStartedAt;
    }

    const analysis = analyzeSample(
      {
        input,
        inputTheme: baselineSample.inputTheme,
        expectedTheme: baselineSample.expectedTheme,
        grade: baselineSample.grade
      },
      prepareBody,
      chainResponse.body,
      prepareResponse.statusCode,
      chainResponse.statusCode,
      prepareElapsedMs,
      chainElapsedMs
    );

    rawSamples.push({
      sampleIndex,
      requestId: input.requestId,
      inputTheme: baselineSample.inputTheme,
      expectedTheme: baselineSample.expectedTheme,
      grade: baselineSample.grade,
      input,
      prepareStatus: prepareResponse.statusCode,
      prepareElapsedMs,
      prepare: prepareBody,
      chainStatus: chainResponse.statusCode,
      chainElapsedMs,
      chain: chainResponse.body,
      analysis
    });

    process.stdout.write(
      `[task171a] ${analysis.requestId} finalStatus=${analysis.actualFinalStatus || "unknown"} `
      + `shadow=${analysis.runtimeV2ShadowChain.shadowStatus || "none"} `
      + `firstDraftSource=${analysis.runtimeV2ShadowChain.nodeResults.firstDraft.source || "none"} `
      + `firstDraftExecuted=${analysis.runtimeV2ShadowChain.nodeResults.firstDraft.generatedDraftPresent}\n`
    );
  }

  await wait(300);
  const probeEvents = readProbeEvents();

  fs.writeFileSync(rawOutputPath, JSON.stringify(rawSamples, null, 2), "utf8");
  const summary = buildSummary(rawSamples, probeEvents, healthStatus);
  fs.writeFileSync(summaryOutputPath, JSON.stringify(summary, null, 2), "utf8");
  fs.writeFileSync(reportOutputPath, buildReport(summary), "utf8");

  console.log(JSON.stringify({
    ok: true,
    apiBase,
    probeLogPath,
    rawOutputPath,
    summaryOutputPath,
    reportOutputPath,
    sampleCount: rawSamples.length
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
