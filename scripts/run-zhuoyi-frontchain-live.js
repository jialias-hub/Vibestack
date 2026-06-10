"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");

const { createKeplerDkbAgent } = require("../modules/dkb");
const { createFrontchainBuildtimeAgent } = require("../api/frontchain-buildtime-agent");
const { createHermesMvpClient } = require("../api/hermes-mvp-client");
const { runWorkbenchHermesPackOrchestration } = require("../api/workbench-hermes-orchestration");

async function main() {
  const projectRoot = path.resolve(__dirname, "..");
  const sourceRoot = "/Users/rick/Desktop/工作/pic/卓异环境介绍材料20260507";
  const timestamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  const outputDir = path.join(projectRoot, "test-results", `zhuoyi-env-hermes-live-${timestamp}-roundfix`);

  await fs.mkdir(outputDir, { recursive: true });

  const dkbAgent = createKeplerDkbAgent({
    projectRoot,
    env: process.env,
    fetchFn: globalThis.fetch
  });
  const frontchainAgent = createFrontchainBuildtimeAgent({ dkbAgent });
  const hermesClient = createHermesMvpClient({ projectRoot, env: process.env });

  const result = await runWorkbenchHermesPackOrchestration({
    dkbAgent,
    frontchainAgent,
    hermesClient,
    payload: {
      businessGoal: "基于企业业务资料建立可信业务 pack 候选，并持续推进直到形成可审查建包基础",
      businessConstraints: "不要直接改正式 pack；只允许在前置链里做候选构建、补证、冲突审查与治理回写。",
      sourceRoot,
      outputDir,
      sourceMode: "local_directory",
      sourceOptions: {
        tenantId: "zhuoyi",
        projectId: "environment_intro",
        domainId: "industrial_materials"
      },
      continueUntilBuildable: true,
      maxCycleCount: 2,
      orchestrationStageTimeoutMs: 240000,
      webSearchBinding: {
        provider: "searxng",
        baseUrl: process.env.TAD_OS_SEARXNG_BASE_URL || "http://127.0.0.1:8890",
        searchPath: process.env.TAD_OS_SEARXNG_SEARCH_PATH || "/search",
        enginePoolProfile: process.env.TAD_OS_SEARXNG_ENGINE_POOL_PROFILE || "zh_cn_general",
        language: "zh-CN",
        timeoutMs: 25000,
        maxItemsPerRound: 2,
        maxQueriesPerItem: 1,
        maxQueriesPerRound: 2,
        resultsPerQuery: 3,
        maxFindingsPerItem: 4
      }
    }
  });

  const summary = {
    outputDir,
    orchestrationStatus: result.orchestrationSummary?.status || result.orchestrationStatus || null,
    continueUntilBuildable: result.orchestrationSummary?.continueUntilBuildable ?? null,
    webSearchProvider: result.orchestrationSummary?.webSearchBinding?.provider || null,
    stageOrder: result.orchestrationSummary?.stageOrder || [],
    loopOutcome: result.orchestrationSummary?.loopOutcome || null
  };
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
}

main().catch((error) => {
  console.error(error?.stack || error?.message || String(error));
  process.exitCode = 1;
});
