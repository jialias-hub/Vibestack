"use strict";

const path = require("node:path");
const fs = require("node:fs");

const {
  loadRuleLibrary,
  loadFactSource,
  loadDynamicFactSource,
  loadDynamicFactPack,
  createSessionStore,
  createDynamicFactDetector,
  createDynamicFactVerificationExecutor,
  getPackRegistry,
  clearPackRegistryCache
} = require("../../modules/runtime-v2");

const projectRoot = path.resolve(__dirname, "../..");

function convertLegacyPrepareRequest(example = {}) {
  if (example?.schemaVersion !== "school_safety_request_contract_v1") {
    return example;
  }

  return {
    schemaVersion: "runtime_prepare_request_contract_v1",
    requestId: example.requestId,
    intent: example.intent || {},
    inputSlots: {
      subject: example.audience || {},
      applicabilityScope: example.region || {},
      delivery: {
        mode: example.channel?.type || null,
        lengthBudget: example.channel?.lengthBudget || null,
        tone: example.channel?.tone || null
      },
      temporalContext: example.timeContext || {}
    },
    requestContext: example.requestContext || {},
    preferences: example.preferences || {}
  };
}

function readExample(name) {
  const example = JSON.parse(fs.readFileSync(path.join(projectRoot, "api", "examples", name), "utf8"));
  return convertLegacyPrepareRequest(example);
}

function createPrepareDependencies(overrides = {}) {
  clearPackRegistryCache();
  const packRegistry = overrides.packRegistry || getPackRegistry(projectRoot);
  const packId = typeof overrides.packId === "string" && overrides.packId.trim().length > 0
    ? overrides.packId.trim()
    : null;
  const packBundle = overrides.packBundle || (packId ? packRegistry.getActivePack(packId) : null);

  if (!packBundle || !packId) {
    throw new Error("runtime-v2 严格测试夹具必须显式提供 packId，并与 packBundle 对齐。");
  }

  return {
    packRegistry,
    packBundle,
    ruleLibrary: overrides.ruleLibrary || loadRuleLibrary(projectRoot, { packId }),
    factSource: overrides.factSource || loadFactSource(projectRoot, { packId }),
    dynamicFactSource: overrides.dynamicFactSource || loadDynamicFactSource(projectRoot, { packId }),
    dynamicFactPack: overrides.dynamicFactPack || loadDynamicFactPack(projectRoot, { packId }),
    dynamicFactDetector: overrides.dynamicFactDetector || createDynamicFactDetector(),
    sessionStore: overrides.sessionStore || createSessionStore(),
    dynamicFactVerificationExecutor: overrides.dynamicFactVerificationExecutor || createDynamicFactVerificationExecutor()
  };
}

function buildDeterministicTransportClient(draftFactory) {
  return {
    async invokeJson({ messages }) {
      const prompt = messages?.[1]?.content || "";
      return draftFactory(prompt);
    }
  };
}

function readRuntimeV2UserPayload(messages = []) {
  try {
    return JSON.parse(messages?.[1]?.content || "{}");
  } catch {
    return {};
  }
}

function redactRuntimeV2SecretText(text) {
  return String(text || "")
    .replace(/task\d+-secret-token/giu, "[redacted]")
    .replace(/Authorization/giu, "[redacted]")
    .replace(/apiKey/giu, "[redacted]")
    .replace(/providerCredentials/giu, "[redacted]");
}

function sanitizeRuntimeV2Draft(draft = null) {
  if (!draft || typeof draft !== "object") {
    return null;
  }

  return {
    title: redactRuntimeV2SecretText(draft.title || ""),
    body: redactRuntimeV2SecretText(draft.body || ""),
    sections: Array.isArray(draft.sections)
      ? draft.sections.map((section) => {
        if (typeof section === "string") {
          return redactRuntimeV2SecretText(section);
        }
        if (section && typeof section === "object") {
          return {
            ...section,
            content: redactRuntimeV2SecretText(section.content || "")
          };
        }
        return section;
      })
      : []
  };
}

function buildDeterministicRuntimeV2AssistantClient(transportClient) {
  return {
    async invokeJsonDetailed({ messages, config }) {
      const systemMessage = String(messages?.[0]?.content || "");
      const userPayload = readRuntimeV2UserPayload(messages);
      let modelOutput = null;

      if (systemMessage.includes("草稿校验器")) {
        const currentDraftText = JSON.stringify(userPayload.currentDraft || {});
        const needsRepair = /secret|authorization|apikey|providercredentials/iu.test(currentDraftText);
        modelOutput = needsRepair
          ? {
              status: "fail",
              issues: [
                {
                  issueType: "provider_secret_marker",
                  severity: "blocking",
                  blocksDirectPass: true,
                  targetPath: "currentDraft.body",
                  linkedPointId: "repair",
                  source: "deterministic_check"
                }
              ],
              repairInstruction: {
                summary: "去掉所有敏感标记并保留可交付正文。"
              },
              summary: "deterministic_check_failed"
            }
          : {
              status: "pass",
              issues: [],
              repairInstruction: null,
              summary: "deterministic_check_passed"
            };
      } else if (systemMessage.includes("草稿修复器")) {
        modelOutput = {
          repairedDraft: sanitizeRuntimeV2Draft(userPayload.currentDraft || null)
        };
      } else if (systemMessage.includes("收尾器")) {
        modelOutput = {
          finalDraft: sanitizeRuntimeV2Draft(userPayload.currentDraft || null)
        };
      } else if (typeof transportClient?.invokeJsonDetailed === "function") {
        const detailed = await transportClient.invokeJsonDetailed({ messages, config });
        modelOutput = detailed?.modelOutput || null;
      } else if (typeof transportClient?.invokeJson === "function") {
        modelOutput = await transportClient.invokeJson({ messages, config });
      }

      return {
        providerResponse: {
          ok: true
        },
        modelOutput,
        usage: {
          inputTokens: 0,
          outputTokens: 0
        }
      };
    }
  };
}

module.exports = {
  readExample,
  createPrepareDependencies,
  buildDeterministicTransportClient,
  buildDeterministicRuntimeV2AssistantClient
};
