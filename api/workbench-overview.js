"use strict";

const fs = require("node:fs");
const path = require("node:path");

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function readSimpleEnvFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return {};
  }

  const source = fs.readFileSync(filePath, "utf8");
  const result = {};

  for (const rawLine of source.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const separatorIndex = line.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }
    const key = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1).trim();
    result[key] = value;
  }

  return result;
}

function resolveHermesStatus(projectRoot, env = process.env) {
  const envFilePath = path.resolve(projectRoot, ".env.hermes-mvp");
  const fileEnv = readSimpleEnvFile(envFilePath);
  const merged = {
    ...fileEnv,
    ...env
  };

  const model = normalizeText(merged.TAD_OS_HERMES_MODEL);
  const host = normalizeText(merged.TAD_OS_HERMES_HOST) || "127.0.0.1";
  const port = normalizeText(merged.TAD_OS_HERMES_PORT) || "8787";
  const apiKeyConfigured = Boolean(normalizeText(merged.OPENROUTER_API_KEY));
  const envFilePresent = fs.existsSync(envFilePath);

  let status = "not_configured";
  let detail = "当前还没有检测到 Hermes sidecar 配置。";

  if (envFilePresent && model && apiKeyConfigured) {
    status = "ready";
    detail = `Hermes sidecar 已准备，可指向 ${host}:${port} 并发起 agent 任务。`;
  } else if (envFilePresent && model) {
    status = "needs_api_key";
    detail = "Hermes sidecar 配置文件已存在，但还没有可用模型密钥。";
  } else if (envFilePresent) {
    status = "partial";
    detail = "Hermes sidecar 配置文件已存在，但模型字段还不完整。";
  }

  return {
    envFilePresent,
    model: model || null,
    host,
    port,
    apiKeyConfigured,
    status,
    detail
  };
}

function buildWorkbenchOverview({
  projectRoot,
  env = process.env
} = {}) {
  if (!projectRoot) {
    throw new Error("buildWorkbenchOverview requires projectRoot");
  }

  const hermes = resolveHermesStatus(projectRoot, env);
  const queueBackend = normalizeText(env.TAD_OS_WORKBENCH_JOB_QUEUE_BACKEND) || "not_configured";
  const workerRegistryBackend = normalizeText(env.TAD_OS_WORKBENCH_WORKER_REGISTRY_BACKEND) || "not_configured";
  const responseContextTtlMs = Number(env.TAD_OS_RESPONSE_CONTEXT_TTL_MS || 0);

  return {
    schemaVersion: "tad_os_enterprise_workbench_overview_v1",
    generatedAt: new Date().toISOString(),
    positioning: {
      audience: "toB",
      productRole: "trusted_ai_middleware",
      currentFocus: "统一企业建包与可信运行验证工作台",
      operatingMode: "buildtime_first_with_runtime_validation"
    },
    tracks: [
      {
        trackId: "pack_studio",
        label: "企业建包",
        path: "/workbench",
        status: "ready",
        summary: "DKB → PDE → DPF → DPA → 审查视图已串成同一页操作路径。"
      },
      {
        trackId: "pack_rule_preview",
        label: "规则预览",
        path: "/pack-rule-workbench",
        status: "ready",
        summary: "适合逐条看规则草案，但不直接改正式 Pack。"
      },
      {
        trackId: "governance_review",
        label: "治理审查",
        path: "/governance-workbench",
        status: "ready",
        summary: "用于风险聚合、证据追溯和人工审查。"
      },
      {
        trackId: "runtime_validation",
        label: "运行验证",
        path: "/school-safety-v2-workbench",
        status: "scoped",
        summary: "当前已接一条业务运行验证页，可继续扩成多 Pack 运行验证层。"
      }
    ],
    capabilities: [
      {
        capabilityId: "dkb_pipeline",
        label: "前置链构建",
        status: "ready",
        detail: "已接入 DKB 资料拆解、PDE 语义分级、DPF 候选编译、DPA 装配以及审查视图。"
      },
      {
        capabilityId: "dkb_maturity_baseline",
        label: "DKB 成熟基线",
        status: "ready",
        detail: "已接入统一成熟度对象，可直接判断 source / retrieval / DPF / DPA / governance / storage 的完整度。"
      },
      {
        capabilityId: "governance_review",
        label: "治理审查链",
        status: "ready",
        detail: "已接入首页视图、详情视图和实时事件流。"
      },
      {
        capabilityId: "runtime_validation",
        label: "运行验证链",
        status: "scoped",
        detail: "当前验证页仍是按业务 Pack 接入，不代表平台运行链已经完全泛化。"
      },
      {
        capabilityId: "runtime_async",
        label: "异步运行能力",
        status: queueBackend === "not_configured" ? "needs_setup" : "ready",
        detail: queueBackend === "not_configured"
          ? "还没有检测到 job queue backend。"
          : `当前 job queue backend = ${queueBackend}。`
      },
      {
        capabilityId: "worker_registry",
        label: "执行 Worker 注册",
        status: workerRegistryBackend === "not_configured" ? "needs_setup" : "ready",
        detail: workerRegistryBackend === "not_configured"
          ? "还没有检测到 worker registry backend。"
          : `当前 worker registry backend = ${workerRegistryBackend}。`
      },
      {
        capabilityId: "agent_harness",
        label: "Agent Harness Sidecar",
        status: hermes.status,
        detail: hermes.detail
      }
    ],
    runtimeReadiness: {
      responseContextTtlMs: Number.isFinite(responseContextTtlMs) && responseContextTtlMs > 0
        ? responseContextTtlMs
        : null,
      queueBackend,
      workerRegistryBackend
    },
    harness: {
      kind: "hermes_mvp",
      ...hermes
    },
    boundaries: [
      "工作台只组织建包、审查和验证，不直接改主链。",
      "规则草案默认先进入预览态，不直接写回正式 Pack。",
      "运行验证页当前是业务接入层，不把业务语义重新塞回平台主链。"
    ],
    quickLinks: [
      { label: "企业工作台", path: "/workbench" },
      { label: "规则预览", path: "/pack-rule-workbench" },
      { label: "治理审查", path: "/governance-workbench" },
      { label: "运行验证", path: "/school-safety-v2-workbench" },
      { label: "合同测试", path: "/playground" }
    ]
  };
}

module.exports = {
  buildWorkbenchOverview
};
