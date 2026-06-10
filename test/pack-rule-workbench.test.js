"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const { createApp } = require("../api/server");
const { buildPackRuleWorkbenchViewModel } = require("../modules/dkb/product/pack-rule-workbench-view-model");
const {
  createSchoolSafetyV2PackRuleWorkbenchAdapters
} = require("../packs/school-safety-v2/pack-rule-workbench-adapter");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const WORKBENCH_ADAPTERS = createSchoolSafetyV2PackRuleWorkbenchAdapters();

function invoke(server, method, targetPath, payload = null) {
  return new Promise((resolve, reject) => {
    const body = payload ? JSON.stringify(payload) : "";
    const request = new PassThrough();
    request.method = method;
    request.url = targetPath;
    request.headers = {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(body),
      "host": "127.0.0.1"
    };

    const response = new EventEmitter();
    response.writeHead = (statusCode, headers) => {
      response.statusCode = statusCode;
      response.headers = headers;
    };
    response.end = (chunk) => {
      const text = chunk ? chunk.toString("utf8") : "";
      resolve({
        statusCode: response.statusCode,
        headers: response.headers,
        text,
        body: text && response.headers?.["Content-Type"]?.includes("json") ? JSON.parse(text) : null
      });
    };

    const handler = server.listeners("request")[0];
    Promise.resolve(handler(request, response)).catch(reject);
    process.nextTick(() => request.end(body));
  });
}

function buildSelection() {
  return {
    contextProfileRef: "traffic_safety",
    deliveryProfileRef: "dismissal_1m",
    audienceProfileRef: "student_oral",
    audienceSegmentRef: "lower_primary"
  };
}

function collectKeys(value, keys = []) {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectKeys(item, keys);
    }
    return keys;
  }
  if (!value || typeof value !== "object") {
    return keys;
  }
  for (const [key, nested] of Object.entries(value)) {
    keys.push(key);
    collectKeys(nested, keys);
  }
  return keys;
}

function composeTerm(...parts) {
  return parts.join("");
}

function assertNoBusinessTermsInContractKeys(viewModel) {
  const forbiddenTerms = [
    "school",
    "student",
    "teacher",
    "weather",
    "region",
    "locality",
    "district",
    "dismissal",
    "weekly",
    "holiday",
    "同学",
    "老师",
    "天气",
    "属地",
    "放学",
    "学校",
    "家长"
  ];
  const keyText = collectKeys(viewModel).join("\n");
  for (const term of forbiddenTerms) {
    assert.equal(keyText.includes(term), false, `工作台主合同字段仍包含业务词：${term}`);
  }
}

function hasObjectKey(value, targetKey) {
  if (Array.isArray(value)) {
    return value.some((item) => hasObjectKey(item, targetKey));
  }
  if (!value || typeof value !== "object") {
    return false;
  }
  if (Object.prototype.hasOwnProperty.call(value, targetKey)) {
    return true;
  }
  return Object.values(value).some((item) => hasObjectKey(item, targetKey));
}

function readDirectorySource(dirPath) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  return entries.map((entry) => {
    const entryPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      return readDirectorySource(entryPath);
    }
    return fs.readFileSync(entryPath, "utf8");
  }).join("\n");
}

function assertNoBusinessTermsInGenericSource(filePaths) {
  const englishTermPattern = /\b(school|weather|city|student|teacher)\b/iu;
  const chineseTerms = ["天气", "属地", "学生", "老师"];
  for (const filePath of filePaths) {
    const source = fs.readFileSync(filePath, "utf8");
    assert.equal(
      englishTermPattern.test(source),
      false,
      `通用工作台源码包含业务词：${filePath}`
    );
    for (const term of chineseTerms) {
      assert.equal(source.includes(term), false, `通用工作台源码包含业务词：${filePath}:${term}`);
    }
  }
}

function createGenericWorkbenchAdapters() {
  const adapter = {
    targetPackRef: "pack.generic.advisory",
    version: "test",
    loadSourceAssets: () => ({}),
    normalizeSelection: (selection = {}) => ({
      contextProfileRef: selection.contextProfileRef || "context_alpha",
      deliveryProfileRef: selection.deliveryProfileRef || "delivery_alpha",
      audienceProfileRef: selection.audienceProfileRef || "audience_alpha",
      audienceSegmentRef: selection.audienceSegmentRef || "segment_alpha"
    }),
    buildSelectorOptions: () => ({
      contextProfiles: [{ value: "context_alpha", label: "Context Alpha" }],
      deliveryProfiles: [{ value: "delivery_alpha", label: "Delivery Alpha" }],
      audienceProfiles: [{ value: "audience_alpha", label: "Audience Alpha" }],
      audienceSegments: [{ value: "segment_alpha", label: "Segment Alpha" }]
    }),
    buildFactCapabilityTemplates: () => [
      {
        templateId: "template_context_status",
        label: "Context status",
        description: "Attach current context status to the draft.",
        draft: {
          dynamicFactRequirementsDraft: [
            {
              requirementId: "fact_context_status",
              factRequirementType: "current_context_status",
              verificationIntent: "verify_before_model_use",
              freshnessPolicy: "requires_current_evidence",
              contextSignal: "context_status_signal",
              factBinding: {
                bindingRef: "generic.fact.context_status"
              },
              applicabilityScope: {
                selection: "current"
              }
            }
          ],
          contextualContentDraft: [
            {
              contentId: "context_status_instruction",
              contextSignal: "context_status_signal",
              contentRole: "model_facing_context_hint",
              modelFacingInstruction: "Use verified context status when it is available.",
              factBinding: {
                bindingRef: "generic.fact.context_status"
              },
              applicabilityScope: {
                selection: "current"
              }
            }
          ]
        }
      }
    ],
    buildPrepare: () => ({
      formalMainlineStatus: "prepared",
      bundleSummaryV2: {
        bundlePresent: true,
        missingContracts: []
      },
      activeContextV2: {
        formalInputStatus: "ready"
      },
      runtimeExecutionBundleV2: {
        firstDraftCard: {
          generationObligations: {
            requiredCorePoints: [
              {
                pointId: "required_1",
                coreMeaning: "Keep the advisory concise.",
                authorityLevel: "policy",
                obligationStrength: "required",
                blockingEligible: true
              }
            ],
            candidateCorePoints: [],
            optionalSupportPoints: [],
            outputContract: {
              titleInstruction: "Use a short title.",
              targetLengthRange: [80, 120],
              maxActionPointCount: 2
            },
            expressionPolicy: {
              taskSceneLabel: "generic advisory",
              toneGuidance: "Clear and direct."
            },
            audienceExecutionContract: {
              toneRequirement: "plain",
              directAddressSignals: ["team"]
            },
            openingRequirement: {
              acceptedSignals: ["notice"]
            }
          }
        },
        draftCheckCard: {
          validationObligations: {
            requiredPointIds: ["required_1"],
            candidatePointIds: [],
            blockingIssueTypes: []
          }
        }
      },
      firstDraftNodeResult: {
        modelMessageContract: {
          messageContractStatus: "ready",
          messages: [
            { role: "system", content: "System prompt." },
            { role: "user", content: "Generic model-facing task brief." }
          ]
        }
      }
    }),
    applyRuleDraft: ({ assets }) => assets
  };
  return {
    [adapter.targetPackRef]: adapter
  };
}

test("Pack 规则工作台页面使用 pack-neutral 端点和草案字段", async (t) => {
  const server = createApp({ responseContextTtlMs: 30000 });
  t.after(() => server.close());

  const response = await invoke(server, "GET", "/pack-rule-workbench");

  assert.equal(response.statusCode, 200);
  assert.match(response.text, /TAD OS Pack 规则工作台/u);
  assert.match(response.text, /\/api\/v0\/pack-rules\/workbench\/view-model/u);
  assert.match(response.text, /\/api\/v0\/pack-rules\/workbench\/preview/u);
  assert.match(response.text, /\/api\/v0\/pack-rules\/workbench\/run-preview/u);
  assert.match(response.text, /ruleDraft/u);
  assert.match(response.text, /audienceProfileOverrides/u);
  assert.match(response.text, /toneRequirement/u);
  assert.match(response.text, /toneGuidance/u);
  assert.match(response.text, /expressionPolicyDraft/u);
  assert.match(response.text, /dynamicFactRequirementsDraft/u);
  assert.match(response.text, /contextualContentDraft/u);
  assert.match(response.text, /factCapabilityTemplates/u);
  assert.match(response.text, /deliveryProfileDraft/u);
  assert.match(response.text, /当前内容/u);
  assert.match(response.text, /调整筛选/u);
  assert.match(response.text, /scenePromptInput/u);
  assert.match(response.text, /开始筛选/u);
  assert.match(response.text, /草案不会直接发布/u);
  assert.match(response.text, /拿当前草案试跑正式链/u);
  assert.doesNotMatch(response.text, /school-safety-v2|School Safety|modules\/pma|modules\/tr/u);
});

test("Pack 规则工作台合同层保持 pack-neutral", () => {
  const viewModel = buildPackRuleWorkbenchViewModel({
    selection: buildSelection(),
    adapters: WORKBENCH_ADAPTERS
  });

  assert.equal(viewModel.schemaVersion, "tad_os_pack_rule_workbench_view_model_v2");
  assert.ok(viewModel.targetPack.targetPackRef);
  assert.equal(viewModel.reviewBoundary.canAffectPack, false);
  assert.equal(viewModel.reviewBoundary.requiresHumanReview, true);
  assert.equal(viewModel.reviewBoundary.canWritePackFile, false);
  assert.equal(viewModel.reviewBoundary.canPublish, false);
  assert.equal(viewModel.preview.draftSafetyBoundary.emitsPatchArtifact, false);
  assert.equal(viewModel.preview.draftSafetyBoundary.emitsCompiledArtifact, false);
  assert.equal(viewModel.diagnostics.current.formalMainlineStatus, "prepared");
  assertNoBusinessTermsInContractKeys(viewModel);
  assert.equal(hasObjectKey(viewModel, "packPatch"), false);
  assert.equal(hasObjectKey(viewModel, "compiledPack"), false);
});

test("School Safety 工作台市级属地信号与运行期 Pack 信号命名一致", () => {
  const adapter = WORKBENCH_ADAPTERS["pack.school_safety.v2"];
  const templates = adapter.buildFactCapabilityTemplates({ selection: buildSelection() });
  const cityTemplate = templates.find((template) => template.templateId === "school_safety_v2_context_fact_city_profile");
  const requirementSignals = cityTemplate.draft.dynamicFactRequirementsDraft[0].factBinding.acceptedSignals;
  const contentSignals = cityTemplate.draft.contextualContentDraft[0].factBinding.acceptedSignals;

  for (const signals of [requirementSignals, contentSignals]) {
    assert.ok(signals.includes("waterfront_route_sections"));
    assert.equal(signals.includes("near_water_route_segment"), false);
  }
});

test("Pack 规则工作台核心模块不包含具体业务 Pack 选择值", () => {
  const coreSource = fs.readFileSync(
    path.join(PROJECT_ROOT, "modules/dkb/product/pack-rule-workbench-view-model.js"),
    "utf8"
  );
  for (const term of [
    "school-safety-v2",
    "traffic_safety",
    "dismissal_1m",
    "student_oral",
    "parent_group",
    "lower_primary",
    "upper_primary",
    "middle_school",
    "high_school"
  ]) {
    assert.equal(coreSource.includes(term), false, `工作台核心仍包含具体业务 Pack 选择值：${term}`);
  }
});

test("通用工作台源码不包含事实能力业务词或清洁化禁用词", () => {
  const genericFiles = [
    path.join(PROJECT_ROOT, "modules/dkb/product/pack-rule-workbench-view-model.js"),
    path.join(PROJECT_ROOT, "api/pack-rule-workbench-view.js")
  ];
  assertNoBusinessTermsInGenericSource(genericFiles);
  const source = genericFiles.map((filePath) => fs.readFileSync(filePath, "utf8")).join("\n");
  for (const term of [
    "fallback",
    composeTerm("lega", "cy"),
    composeTerm("sha", "dow"),
    "compat",
    "bridge",
    "runtime_default",
    "兜底",
    "回退",
    "兼容"
  ]) {
    assert.equal(source.includes(term), false, `通用工作台源码包含禁用词：${term}`);
  }
});

test("事实能力模板由 Pack adapter 暴露并进入 selectorOptions", () => {
  const adapter = Object.values(WORKBENCH_ADAPTERS)[0];
  const assets = adapter.loadSourceAssets();
  const selection = adapter.normalizeSelection(buildSelection(), assets);
  const adapterTemplateIds = adapter
    .buildFactCapabilityTemplates({ assets, selection })
    .map((template) => template.templateId);
  const viewModel = buildPackRuleWorkbenchViewModel({
    selection,
    adapters: WORKBENCH_ADAPTERS
  });
  const viewModelTemplateIds = viewModel.selectorOptions.factCapabilityTemplates
    .map((template) => template.templateId);

  assert.deepEqual(viewModelTemplateIds, adapterTemplateIds);
  assert.ok(viewModel.selectorOptions.factCapabilityTemplates.length > 0);
  assert.equal(viewModel.selectorOptions.factCapabilityTemplates[0].draft.dynamicFactRequirementsDraft[0].canAffectPack, false);
  assert.equal(viewModel.selectorOptions.factCapabilityTemplates[0].draft.dynamicFactRequirementsDraft[0].requiresHumanReview, true);
});

test("Pack 规则工作台显式非法选择会失败，不静默改成其他配置", () => {
  assert.throws(
    () => buildPackRuleWorkbenchViewModel({
      selection: {
        ...buildSelection(),
        audienceSegmentRef: "unknown_segment"
      },
      adapters: WORKBENCH_ADAPTERS
    }),
    /invalid_pack_rule_workbench_selection:audienceSegmentRef:unknown_segment/u
  );
});

test("Pack 草案可以表达受众称呼调整、禁用表达和表达替换", async (t) => {
  const server = createApp({ responseContextTtlMs: 30000 });
  t.after(() => server.close());

  const response = await invoke(server, "POST", "/api/v0/pack-rules/workbench/preview", {
    selection: buildSelection(),
    ruleDraft: {
      audienceProfileOverrides: {
        toneRequirement: "friendly_direct",
        preferredAddressSignals: ["伙伴们"],
        openingSignals: ["伙伴们注意"]
      },
      expressionPolicyDraft: {
        contextualTaskLabel: "当前即时提醒",
        toneGuidance: "语气要轻松、清楚、像当面说话。",
        bannedExpressionSignals: ["不要使用未声明场景"],
        forbiddenOpeningFrames: ["先铺垫背景再提醒"],
        replacementExpressionSignals: [
          {
            targetSignal: "旧称呼",
            replacementSignal: "伙伴们",
            replacementReason: "统一受众称呼"
          }
        ]
      }
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.reviewBoundary.canAffectPack, false);
  assert.equal(response.body.reviewBoundary.requiresHumanReview, true);
  assert.equal(response.body.preview.draftSafetyBoundary.canAffectPack, false);
  assert.equal(response.body.preview.draftSafetyBoundary.requiresHumanReview, true);
  assert.deepEqual(response.body.preview.ruleSet.audienceProfile.addressSignals, ["伙伴们"]);
  assert.equal(response.body.preview.ruleSet.audienceProfile.toneRequirement, "friendly_direct");
  assert.equal(response.body.preview.ruleSet.expressionPolicy.toneGuidance, "语气要轻松、清楚、像当面说话。");
  assert.equal(response.body.preview.ruleSet.expressionPolicy.bannedExpressionSignals.includes("不要使用未声明场景"), true);
  assert.match(response.body.preview.ruleSet.firstDraftPrompt.user, /语气要轻松、清楚、像当面说话/u);
  assert.match(response.body.preview.modelFacingDraft.messages[1].content, /优先称呼：伙伴们/u);
  assert.match(response.body.preview.modelFacingDraft.messages[1].content, /禁用表达：不要使用未声明场景/u);
  assert.match(response.body.preview.modelFacingDraft.messages[1].content, /替换目标：旧称呼；替换为：伙伴们/u);
  assert.equal(response.body.diffSummary.audienceProfileChanged, true);
  assert.equal(response.body.diffSummary.expressionPolicyChanged, true);
  assert.equal(hasObjectKey(response.body, "packPatch"), false);
  assert.equal(hasObjectKey(response.body, "compiledPack"), false);
});

test("事实能力模板形态的草案会保留事实绑定、上下文信号和适用范围", async (t) => {
  const server = createApp({ responseContextTtlMs: 30000 });
  t.after(() => server.close());

  const adapter = Object.values(WORKBENCH_ADAPTERS)[0];
  const assets = adapter.loadSourceAssets();
  const selection = adapter.normalizeSelection(buildSelection(), assets);
  const template = adapter.buildFactCapabilityTemplates({ assets, selection })[0];
  const response = await invoke(server, "POST", "/api/v0/pack-rules/workbench/preview", {
    selection,
    ruleDraft: template.draft
  });
  const factRequirement = response.body.ruleDraft.dynamicFactRequirementsDraft[0];
  const previewFactRequirement = response.body.preview.ruleSet.dynamicFactRequirements[0];
  const contextualContent = response.body.preview.ruleSet.contextualContent[0];

  assert.equal(response.statusCode, 200);
  assert.deepEqual(previewFactRequirement.factBinding, factRequirement.factBinding);
  assert.equal(previewFactRequirement.contextSignal, factRequirement.contextSignal);
  assert.deepEqual(previewFactRequirement.applicabilityScope, factRequirement.applicabilityScope);
  assert.deepEqual(contextualContent.factBinding, response.body.ruleDraft.contextualContentDraft[0].factBinding);
  assert.equal(contextualContent.contextSignal, response.body.ruleDraft.contextualContentDraft[0].contextSignal);
  assert.deepEqual(contextualContent.applicabilityScope, response.body.ruleDraft.contextualContentDraft[0].applicabilityScope);
  assert.match(response.body.preview.modelFacingDraft.messages[1].content, /动态事实需求草案/u);
  assert.match(response.body.preview.modelFacingDraft.messages[1].content, /事实绑定/u);
  assert.equal(response.body.diffSummary.dynamicFactRequirementsChanged, true);
  assert.equal(response.body.diffSummary.contextualContentChanged, true);
});

test("通用 adapter 形态也能提供事实能力模板并渲染草案预览", () => {
  const adapters = createGenericWorkbenchAdapters();
  const viewModel = buildPackRuleWorkbenchViewModel({
    targetPackRef: "pack.generic.advisory",
    adapters
  });
  const template = viewModel.selectorOptions.factCapabilityTemplates[0];
  const preview = buildPackRuleWorkbenchViewModel({
    targetPackRef: "pack.generic.advisory",
    adapters,
    ruleDraft: template.draft
  });

  assert.equal(template.templateId, "template_context_status");
  assert.equal(preview.ruleDraft.dynamicFactRequirementsDraft[0].factBinding.bindingRef, "generic.fact.context_status");
  assert.deepEqual(preview.preview.ruleSet.dynamicFactRequirements[0].applicabilityScope, { selection: "current" });
  assert.equal(preview.preview.ruleSet.dynamicFactRequirements[0].contextSignal, "context_status_signal");
  assert.equal(preview.preview.ruleSet.contextualContent[0].factBinding.bindingRef, "generic.fact.context_status");
  assert.match(preview.preview.modelFacingDraft.messages[1].content, /Generic model-facing task brief/u);
  assert.match(preview.preview.modelFacingDraft.messages[1].content, /动态事实需求草案/u);
});

test("Pack 草案可以表达动态事实需求，但不会写进 v2 主链源码", () => {
  const factRequirementType = "operational_status_signal";
  const viewModel = buildPackRuleWorkbenchViewModel({
    selection: buildSelection(),
    adapters: WORKBENCH_ADAPTERS,
    ruleDraft: {
      dynamicFactRequirementsDraft: [
        {
          requirementId: "fact_current_signal",
          factRequirementType,
          verificationIntent: "verify_before_model_use",
          freshnessPolicy: "requires_current_evidence",
          factBinding: {
            bindingRef: "generic.binding.current_state"
          },
          applicabilityScope: {
            selection: "current"
          }
        }
      ]
    }
  });

  assert.equal(viewModel.ruleDraft.dynamicFactRequirementsDraft[0].factRequirementType, factRequirementType);
  assert.equal(viewModel.ruleDraft.dynamicFactRequirementsDraft[0].canAffectPack, false);
  assert.equal(viewModel.ruleDraft.dynamicFactRequirementsDraft[0].requiresHumanReview, true);
  assert.equal(viewModel.preview.ruleSet.dynamicFactRequirements[0].factRequirementType, factRequirementType);
  assert.match(viewModel.preview.modelFacingDraft.messages[1].content, /动态事实需求草案/u);
  assert.match(viewModel.preview.modelFacingDraft.messages[1].content, new RegExp(factRequirementType, "u"));
  assert.equal(viewModel.diffSummary.dynamicFactRequirementsChanged, true);

  const mainChainSource = [
    "modules/pma-v2",
    "modules/active-context-v2",
    "modules/rnc-v2",
    "modules/tr-v2",
    "modules/runtime-v2"
  ].map((dir) => readDirectorySource(path.join(PROJECT_ROOT, dir))).join("\n");
  assert.equal(mainChainSource.includes(factRequirementType), false);
});

test("Pack 草案预览只改变 preview/model-facing draft，不改变正式 Pack 读取结果", () => {
  const current = buildPackRuleWorkbenchViewModel({
    selection: buildSelection(),
    adapters: WORKBENCH_ADAPTERS
  });
  const preview = buildPackRuleWorkbenchViewModel({
    selection: buildSelection(),
    adapters: WORKBENCH_ADAPTERS,
    ruleDraft: {
      audienceProfileOverrides: {
        preferredAddressSignals: ["伙伴们"]
      },
      contextualContentDraft: [
        {
          contentId: "context_hint",
          contextSignal: "nearby_resource",
          modelFacingInstruction: "结合当前上下文特色做一句自然提示。",
          applicabilityScope: {
            selection: "current"
          }
        }
      ]
    }
  });
  const currentAfterPreview = buildPackRuleWorkbenchViewModel({
    selection: buildSelection(),
    adapters: WORKBENCH_ADAPTERS
  });

  assert.notEqual(
    preview.preview.modelFacingDraft.messages[1].content,
    current.preview.modelFacingDraft.messages[1].content
  );
  assert.match(preview.preview.modelFacingDraft.messages[1].content, /上下文特色内容草案/u);
  assert.deepEqual(currentAfterPreview.currentRuleSet.audienceProfile, current.currentRuleSet.audienceProfile);
  assert.deepEqual(currentAfterPreview.currentRuleSet.expressionPolicy, current.currentRuleSet.expressionPolicy);
  assert.deepEqual(currentAfterPreview.currentRuleDraft, current.currentRuleDraft);
  assert.equal(hasObjectKey(preview, "packPatch"), false);
  assert.equal(hasObjectKey(preview, "compiledPack"), false);
});

test("Pack 规则工作台的 draft_preview_only 资产不得进入 formal prepare", () => {
  const adapter = WORKBENCH_ADAPTERS["pack.school_safety.v2"];
  const assets = adapter.loadSourceAssets();
  const selection = buildSelection();
  const draftAssets = adapter.applyRuleDraft({
    assets,
    selection,
    ruleDraft: {
      candidateCorePointTexts: ["预览专用候选动作点"]
    }
  });

  const prepareResult = adapter.buildPrepare({
    assets: draftAssets,
    selection
  });

  assert.equal(prepareResult.formalMainlineStatus, "blocked_preview_only_draft");
  assert.equal(prepareResult.formalMainlineFailureStage, "pack_rule_workbench_preview_boundary");
  assert.equal(
    prepareResult.formalMainlineFailureReason,
    "draft_preview_only_assets_cannot_enter_formal_prepare"
  );
  assert.equal(prepareResult.runtimeExecutionBundleV2, null);
  assert.deepEqual(prepareResult.activeContextV2.missingFormalInputs, [
    "packRuleWorkbenchPreviewBoundary"
  ]);
});
