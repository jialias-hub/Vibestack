const fs = require("node:fs");
const path = require("node:path");

// task_311: 本文件只服务看板和历史进度展示，不参与成稿执行链。
// 旧属地资料在这里的读取不具备运行时权威，新的属地增强方向以 scene-bundle-locality-overlay.v1.json 为准。

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) {
    return null;
  }

  return readJson(filePath);
}

function toRelative(projectRoot, absolutePath) {
  return path.relative(projectRoot, absolutePath).replaceAll(path.sep, "/");
}

function getDocumentPreview(projectRoot, relativePath) {
  const absolutePath = path.resolve(projectRoot, relativePath);
  const normalizedRoot = `${projectRoot}${path.sep}`;

  if (!absolutePath.startsWith(normalizedRoot) && absolutePath !== projectRoot) {
    throw new Error("document_path_out_of_bounds");
  }

  if (!fs.existsSync(absolutePath) || !fs.statSync(absolutePath).isFile()) {
    throw new Error("document_not_found");
  }

  return {
    relativePath,
    absolutePath,
    content: fs.readFileSync(absolutePath, "utf8")
  };
}

function countTasksByOwner(tasks) {
  const counts = {};

  for (const task of tasks) {
    counts[task.owner] = (counts[task.owner] || 0) + 1;
  }

  return Object.entries(counts)
    .map(([owner, count]) => ({ owner, count }))
    .sort((left, right) => right.count - left.count || left.owner.localeCompare(right.owner, "zh-CN"));
}

function pickTask(taskMap, taskId) {
  return taskMap.get(taskId) || null;
}

function buildStrategicTracks(taskMap) {
  return [
    {
      id: "tr_engineering",
      title: "TR 工程化进度",
      percent: 70,
      status: "原型已成型",
      summary: "当前已具备可真实消费单领域 Pack 的执行主链、推荐入口、动态事实受控链和区域层级接线，并已支撑杭州、宁波、温州三条区域复制链，但 transcript 真相源、独立 trusted_guardrail 执行层、通用 Pack ingestion 与恢复能力仍未完成。",
      nextMilestone: "把 Pack 扩展过程中沉淀出的通用接线能力继续抽回 TR 通用层。",
      evidence: ["task_036", "task_037", "task_045", "task_076", "task_081"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "pde_engineering",
      title: "PDE 决策层进度",
      percent: 99,
      status: "第二轮冻结波次已启动（未自动 verified）",
      summary: "当前 PDE 已完成上游自然需求归一、主题仲裁、表达规划与质量门槛接线，真实辅助 LLM、1530 时序感知、history_dedup、theme_ladder 与更深年级分层已进入主链；项目已具备把前端需求稳定编排成 Pack 可消费请求的能力，但真实模型配置与联调验收仍需继续完成。",
      nextMilestone: "完成真实辅助 LLM 配置后的联调验收，并继续收敛 PDE 与 Pack / TR 之间的稳定消费边界。",
      evidence: ["task_128", "task_129", "task_130", "task_131", "task_132", "task_133", "task_134", "task_135", "task_136", "task_137", "task_138", "task_139"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "school_pack_nationalization",
      title: "School Pack 全国化进度",
      percent: 99,
      status: "全国化已进入连续冻结波次",
      summary: "全国底座和多省首链回写基础上，School Pack 全国化已形成从候选对象到冻结后重排，再到后置 ready 提升、回补工作集、批量待评审输出、决策模板直填、批量填写工作包、执行桥、首轮真实 34/0 批量冻结执行、执行后收口分桶，以及第二轮冻结波次自动启动的闭环生产链视图。当前判断已从“能不能把人工填写接进执行入口”升级为“如何连续推进下一轮波次并持续清尾”。",
      nextMilestone: "完成第二轮真实冻结填写，并继续把尾项 5 条压缩到更小清零面。",
      evidence: ["task_058", "task_060", "task_069", "task_077", "task_082", "task_083", "task_087", "task_090", "task_092", "task_094", "task_096", "task_097", "task_098", "task_099", "task_100", "task_101", "task_102", "task_103", "task_104", "task_105", "task_106", "task_110", "task_111", "task_112", "task_113", "task_114", "task_115", "task_116", "task_117", "task_118", "task_119", "task_120"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "regional_replication",
      title: "区域复制验证进度",
      percent: 93,
      status: "浙江样板链 + 四个高流量省首链已回写",
      summary: "杭州、宁波、温州样板链已经验证了区域分层复制模式，现在河南、山西、广东、江苏四个高流量省又分别拿到首条 verified 省级扩面链，并已正式回写到编译产物与队列，复制验证已进入批量可回写阶段。",
      nextMilestone: "继续用统一模板扩挂剩余 planned 区域，并保持验收回写口径一致。",
      evidence: ["task_069", "task_077", "task_082", "task_087", "task_090", "task_092", "task_094", "task_098", "task_099"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    }
  ];
}

function buildCoverageSnapshot(projectRoot) {
  const indexPath = path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "index.json");

  if (!fs.existsSync(indexPath)) {
    return {
      totalPacks: 0,
      verifiedPacks: 0,
      plannedPacks: 0,
      layers: []
    };
  }

  const index = readJson(indexPath);
  const packs = Array.isArray(index.packs) ? index.packs : [];
  const verifiedPacks = packs.filter((pack) => pack.status === "verified").length;
  const plannedPacks = packs.filter((pack) => pack.status !== "verified").length;
  const layerOrder = ["national", "province", "city", "district"];
  const layers = layerOrder.map((layer) => {
    const layerPacks = packs.filter((pack) => pack.layer === layer);
    const verified = layerPacks.filter((pack) => pack.status === "verified").length;
    const total = layerPacks.length;

    return {
      id: layer,
      title:
        layer === "national"
          ? "全国层"
          : layer === "province"
            ? "省级层"
            : layer === "city"
              ? "城市层"
              : "区级层",
      verified,
      total,
      percent: total > 0 ? Math.round((verified / total) * 100) : 0
    };
  });

  return {
    totalPacks: packs.length,
    verifiedPacks,
    plannedPacks,
    layers
  };
}

function buildUpgradeQueue(projectRoot) {
  const queuePath = path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1", "upgrade-queue.json");

  if (!fs.existsSync(queuePath)) {
    return [];
  }

  const queue = readJson(queuePath);
  return (queue.items || []).map((item) => ({
    regionId: item.regionId,
    displayName: item.displayName,
    layer: item.layer,
    priorityTier: item.priorityTier,
    trafficTier: item.trafficTier,
    demandScore: item.demandScore,
    evidenceStatus: item.evidenceStatus,
    nextTask: item.nextTask,
    blockers: item.blockers || []
  }));
}

function buildPipelineStage(id, title, summary, sourceMode, counts, extra) {
  const modeToStatus = {
    file: "已写入文件",
    runtime_compile: "运行时估算",
    missing: "待生成"
  };
  const readinessByMode = {
    file: 100,
    runtime_compile: 72,
    missing: 0
  };

  return {
    id,
    title,
    status: modeToStatus[sourceMode] || "待生成",
    sourceMode,
    readinessPercent: readinessByMode[sourceMode] ?? 0,
    summary,
    counts,
    ...extra
  };
}

function buildFullyAutomaticPipeline(projectRoot) {
  const generatedDir = path.join(projectRoot, "modules/dpf/factory", "generated-region-packs-v1");
  const candidateQueuePath = path.join(generatedDir, "dkb-candidate-queue-v1.json");
  const assetDraftPath = path.join(generatedDir, "region-asset-draft-output-v1.json");
  const factDraftPath = path.join(generatedDir, "region-fact-draft-bundle-v1.json");
  const acceptanceAssistPath = path.join(generatedDir, "region-acceptance-assist-v1.json");
  const candidateQueue = readJsonIfExists(candidateQueuePath);

  let assetDraft = readJsonIfExists(assetDraftPath);
  let assetSourceMode = assetDraft ? "file" : "missing";
  let factDraft = readJsonIfExists(factDraftPath);
  let factSourceMode = factDraft ? "file" : "missing";
  let acceptanceAssist = readJsonIfExists(acceptanceAssistPath);
  let acceptanceSourceMode = acceptanceAssist ? "file" : "missing";

  if (!assetDraft && candidateQueue) {
    try {
      const { compileRegionAssetDrafts } = require(path.join(
        projectRoot,
        "modules/dpf/factory",
        "region-asset-draft-generator"
      ));
      const templates = readJson(
        path.join(projectRoot, "modules/dpf/factory", "region-asset-draft-templates-v1.json")
      );
      assetDraft = compileRegionAssetDrafts({
        candidateQueue,
        templates
      });
      assetSourceMode = "runtime_compile";
    } catch (error) {
      assetDraft = null;
    }
  }

  if (!factDraft && candidateQueue) {
    try {
      const { compileRegionFactDraftBundle } = require(path.join(
        projectRoot,
        "modules/dpf/factory",
        "region-fact-draft-generator"
      ));
      const automationContract = readJson(
        path.join(projectRoot, "modules/dpf/factory", "dkb-automation-contract-v1.json")
      );
      const draftContract = readJson(
        path.join(projectRoot, "modules/dpf/factory", "region-fact-draft-contract-v1.json")
      );
      factDraft = compileRegionFactDraftBundle({
        candidateQueue,
        automationContract,
        draftContract
      });
      factSourceMode = "runtime_compile";
    } catch (error) {
      factDraft = null;
    }
  }

  if (!acceptanceAssist && candidateQueue) {
    try {
      const { compileRegionAcceptanceAssist } = require(path.join(
        projectRoot,
        "modules/dpf/factory",
        "region-acceptance-assist-generator"
      ));
      const contract = readJson(
        path.join(projectRoot, "modules/dpf/factory", "region-acceptance-assist-contract-v1.json")
      );
      acceptanceAssist = compileRegionAcceptanceAssist({
        candidateQueue,
        contract
      });
      acceptanceSourceMode = "runtime_compile";
    } catch (error) {
      acceptanceAssist = null;
    }
  }

  const candidateStage = buildPipelineStage(
    "candidate_queue",
    "Candidate Queue",
    "区域候选对象入口，承接 DKB 需求信号并产出省/市/首区候选。",
    candidateQueue ? "file" : "missing",
    candidateQueue
      ? {
          total: Number(candidateQueue.summary.provinceCandidateCount || 0) +
            Number(candidateQueue.summary.cityCandidateCount || 0) +
            Number(candidateQueue.summary.districtBootstrapCandidateCount || 0),
          province: Number(candidateQueue.summary.provinceCandidateCount || 0),
          city: Number(candidateQueue.summary.cityCandidateCount || 0),
          district: Number(candidateQueue.summary.districtBootstrapCandidateCount || 0),
          ready: Number(candidateQueue.summary.readyCount || 0),
          review: Number(candidateQueue.summary.needsManualReviewCount || 0)
        }
      : {
          total: 0,
          province: 0,
          city: 0,
          district: 0,
          ready: 0,
          review: 0
        },
    {
      outputPath: candidateQueue ? "modules/dpf/factory/generated-region-packs-v1/dkb-candidate-queue-v1.json" : null
    }
  );

  const assetStage = buildPipelineStage(
    "asset_draft",
    "Asset Draft",
    "把候选对象转换为规则/模板草案骨架，不进入 verified。",
    assetSourceMode,
    assetDraft
      ? {
          total: Number(assetDraft.summary.provinceDraftCount || 0) +
            Number(assetDraft.summary.cityDraftCount || 0) +
            Number(assetDraft.summary.districtDraftCount || 0),
          province: Number(assetDraft.summary.provinceDraftCount || 0),
          city: Number(assetDraft.summary.cityDraftCount || 0),
          district: Number(assetDraft.summary.districtDraftCount || 0),
          ready: Number(assetDraft.summary.totalDraftReady || 0),
          review: Number(assetDraft.summary.totalPendingManualReview || 0)
        }
      : {
          total: 0,
          province: 0,
          city: 0,
          district: 0,
          ready: 0,
          review: 0
        },
    {
      outputPath:
        assetSourceMode === "file"
          ? "modules/dpf/factory/generated-region-packs-v1/region-asset-draft-output-v1.json"
          : null
    }
  );

  const factStage = buildPipelineStage(
    "fact_draft",
    "Fact Draft",
    "把候选对象转换为事实采集草案与 source hints，不做正式事实裁决。",
    factSourceMode,
    factDraft
      ? {
          total: Number(factDraft.summary.totalDraftCount || 0),
          province: Number(factDraft.summary.provinceDraftCount || 0),
          city: Number(factDraft.summary.cityDraftCount || 0),
          district: Number(factDraft.summary.districtDraftCount || 0),
          ready: Number(factDraft.summary.readyDraftCount || 0),
          review: Number(factDraft.summary.reviewDraftCount || 0)
        }
      : {
          total: 0,
          province: 0,
          city: 0,
          district: 0,
          ready: 0,
          review: 0
        },
    {
      outputPath:
        factSourceMode === "file"
          ? "modules/dpf/factory/generated-region-packs-v1/region-fact-draft-bundle-v1.json"
          : null
    }
  );

  const acceptanceStage = buildPipelineStage(
    "acceptance_assist",
    "Acceptance Assist",
    "自动产出最小验收检查项、三档位样本草案与辅助建议，不替代 TraceWatch。",
    acceptanceSourceMode,
    acceptanceAssist
      ? {
          total: Number(acceptanceAssist.summary.candidateCount || 0),
          province: Number(acceptanceAssist.summary.provinceCount || 0),
          city: Number(acceptanceAssist.summary.cityCount || 0),
          district: Number(acceptanceAssist.summary.districtCount || 0),
          ready: Number(acceptanceAssist.summary.suggestReadyForTracewatchCount || 0),
          review: Number(acceptanceAssist.summary.suggestContinueFreezeCount || 0)
        }
      : {
          total: 0,
          province: 0,
          city: 0,
          district: 0,
          ready: 0,
          review: 0
        },
    {
      outputPath:
        acceptanceSourceMode === "file"
          ? "modules/dpf/factory/generated-region-packs-v1/region-acceptance-assist-v1.json"
          : null
    }
  );

  const stages = [candidateStage, assetStage, factStage, acceptanceStage];
  const progressPercent = Math.round(
    stages.reduce((sum, stage) => sum + stage.readinessPercent, 0) / stages.length
  );
  const fileBackedStageCount = stages.filter((stage) => stage.sourceMode === "file").length;
  const runtimeComputedStageCount = stages.filter(
    (stage) => stage.sourceMode === "runtime_compile"
  ).length;
  const missingStageCount = stages.filter((stage) => stage.sourceMode === "missing").length;

  return {
    title: "Fully Automatic 第一阶段四段式视图",
    summary:
      "看板现在直接显示 candidate queue / asset draft / fact draft / acceptance assist 四段状态与数量，按“已落盘 > 运行时估算 > 待生成”分层识别稳定性。",
    progressPercent,
    fileBackedStageCount,
    runtimeComputedStageCount,
    missingStageCount,
    stages
  };
}

function buildRiskCards() {
  return [
    {
      id: "tr_gap",
      title: "TR 仍未工程化完成",
      level: "中高",
      summary: "当前 TR 已能消费 Pack，但 transcript 真相源、独立 trusted_guardrail 执行层、通用 Pack ingestion 与恢复能力还未完成。",
      owner: "Adrian / Verdo / Ampere"
    },
    {
      id: "pde_gap",
      title: "PDE 已成链但真实模型仍待验收",
      level: "高",
      summary: "当前 PDE 已能稳定生成 Pack 可消费决策包，但真实辅助模型尚未完成配置后联调闭环。不能把启发式回退稳定运行误读成真实模型验收已通过。",
      owner: "Adrian / Model / TraceWatch / Ampere"
    },
    {
      id: "regional_gap",
      title: "全国化已入批量计划但仍未大面积 verified",
      level: "中",
      summary: "浙江样板链与河南、山西、广东、江苏四条 verified 省级扩面链已经成立，但全国大面积省市区仍只是 planned / frozen，当前还不能把批量生成直接等同于全国 verified。",
      owner: "Adrian / Rule / Fact / TraceWatch"
    }
  ];
}

function buildModuleCards(taskMap) {
  return [
    {
      id: "dkb_demand_signals",
      title: "DKB 需求信号",
      status: "输入契约 + 自动候选已接通",
      summary: "前端活动参与分布已不再只做 demand rank，而是被标准化成 DKB 自动输入契约，并可自动生成下一批省 / 市 / 首区候选对象队列。",
      evidence: ["task_072", "task_073", "task_100"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "pack_factory",
      title: "区域 Pack 生成",
      status: "闭环工艺已成立（verified 仍人工冻结）",
      summary: "区域 Pack 工艺已从模板化批量生产推进到闭环执行：候选生成、草案编译、验收辅助、冻结结果回写、下一批重排、continue-freeze 自动回补工作集、TraceWatch 批量模板、决策执行桥、执行后收口分桶，以及第二轮波次自动启动都已接通。当前重点已从“让人工冻结填写后直接执行”转为“让执行结果持续驱动后续波次”。",
      evidence: ["task_070", "task_071", "task_072", "task_073", "task_074", "task_075", "task_076", "task_077", "task_078", "task_079", "task_080", "task_081", "task_082", "task_083", "task_095", "task_096", "task_097", "task_098", "task_104", "task_105", "task_106", "task_110", "task_111", "task_112", "task_113", "task_116", "task_118", "task_119", "task_120"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "tracewatch_freeze_loop",
      title: "TraceWatch 冻结闭环",
      status: "首轮真实执行完成，第二轮已启动",
      summary: "TraceWatch 冻结结论现在已具备完整真实后链：continue-freeze 收敛、34 条待评审批次、34 条决策模板、34 条可填写工作包，以及“填完工作包 -> merge -> writeback -> rerank”执行桥，并已完成首轮真实 34/0 批量冻结执行；同时已把 34 条推进对象承接为 baseline freeze handoff、6 条尾项对象承接为 tail clearance plan，并自动拉起第二轮 1 条待评审批次。正式 verified 仍由人工冻结，不被自动化替代。",
      evidence: ["task_110", "task_111", "task_112", "task_113", "task_114", "task_115", "task_116", "task_117", "task_118", "task_119", "task_120"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "continue_freeze_workset",
      title: "回补工作集",
      status: "已结构化",
      summary: "continue-freeze 已不再是笼统回补池，而是被拆成 post-bundle 提升、身份绑定、人工草案复核和结构元数据四类可执行工作集。",
      evidence: ["task_113"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "tracewatch_review_batch",
      title: "TraceWatch 评审批次",
      status: "第二轮已产出",
      summary: "待评审对象已不需要再手工挑选：首轮已稳定输出 34 个正式批次项，当前又已基于首轮执行结果自动产出第二轮 1 条正式待评审对象。",
      evidence: ["task_114", "task_120"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "tracewatch_decision_template",
      title: "决策模板",
      status: "第二轮已直填就绪",
      summary: "TraceWatch 现在不需要从零组织 decision bundle：首轮已输出 34 条与 writeback 兼容的决策模板，当前第二轮 1 条模板也已自动落盘，可直接填写 decision / reviewTaskId / baselineId / decisionAt。",
      evidence: ["task_115", "task_120"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "tracewatch_execution_bridge",
      title: "决策执行桥",
      status: "已完成首轮真实执行",
      summary: "已填的 TraceWatch 决策模板现在可以先做字段校验，再自动转换成正式 decision bundle，并直接触发 writeback 与 rerank；当前已完成首轮真实 34 条决策执行，且无非法项、无未匹配项。",
      evidence: ["task_116", "task_118"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "tracewatch_fill_workset",
      title: "批量填写工作包",
      status: "首轮完成，第二轮已就绪",
      summary: "TraceWatch 现在不需要再直接编辑全量模板 JSON：首轮已稳定输出 34 条可填写行和 2 个批次工作包，并已完成真实 34/0 填写；当前第二轮 1 条填写工作包也已自动就绪。",
      evidence: ["task_117", "task_118", "task_120"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "tracewatch_baseline_prep",
      title: "Baseline 准备包",
      status: "已承接为 handoff",
      summary: "首轮真实执行后的 34 条推进对象已经不只停留在 baseline freeze 准备包，而是进一步承接成正式 baseline freeze handoff，每条都显式带 verifiedLocked 与下一步基线冻结动作。",
      evidence: ["task_119", "task_120"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "tracewatch_tail_clearance",
      title: "尾项清零包",
      status: "已进入执行计划",
      summary: "首轮真实执行后的尾项对象已不只停留在 6 条工作包，而是进一步承接成正式 tail clearance plan：1 条 re-enter TraceWatch review，5 条继续按不同 backfill 动作清尾。",
      evidence: ["task_119", "task_120"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "pack_delivery",
      title: "Pack 试点交付",
      status: "已冻结",
      summary: "School Safety 已升级为试点交付版 Pack v1，学校侧交付物、入口策略和对外口径都已收住。",
      evidence: ["task_058", "task_059", "task_061"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "recommendation",
      title: "推荐入口",
      status: "正式通过",
      summary: "Recommend Entry 与 Direct Pack 双入口都已达到正式通过口径。",
      evidence: ["task_039", "task_041", "task_047", "task_057"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "pack_1530",
      title: "1530 三档位",
      status: "正式通过",
      summary: "dismissal_1m、weekly_5m、holiday_30m 已在 Pack -> TR 链路里跑通并完成真实验证。",
      evidence: ["task_044", "task_045", "task_050", "task_057"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "runtime_core",
      title: "TR 原型",
      status: "原型已成型",
      summary: "当前已具备可真实消费单领域 Pack 的 Trusted Runtime 原型，但仍不是完整 TAD OS。",
      evidence: ["task_036", "task_037", "task_045"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "district_replication",
      title: "区县复制验证",
      status: "已成立",
      summary: "余杭与临平已证明杭州层可复用、区县差异可补丁式挂载，杭州多区县复制验证已开始成立。",
      evidence: ["task_062", "task_063", "task_064", "task_065", "task_066", "task_068", "task_069"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "cross_city_replication",
      title: "浙江跨城市复制",
      status: "宁波-江北、温州-鹿城双链已验收",
      summary: "宁波-江北与温州-鹿城都已完成项目级复制验证基线，浙江层已具备两条非杭州跨城市 verified 样板链，可开始承接全国高流量 planned 队列的下一轮批量挂载。",
      evidence: ["task_070", "task_071", "task_072", "task_073", "task_074", "task_075", "task_076", "task_077", "task_078", "task_079", "task_080", "task_081", "task_082", "task_083"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "national_batch_queue",
      title: "全国首批升级队列",
      status: "升级队列已接入冻结后重排",
      summary: "高流量省份首链回写基础上，下一批对象已不只自动出队，还能接收 TraceWatch 冻结结果并进入三车道重排，形成可执行的批次推进节奏。",
      evidence: ["task_073", "task_078", "task_083", "task_084", "task_085", "task_087", "task_090", "task_092", "task_094", "task_098", "task_099", "task_100", "task_110", "task_111", "task_112"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "fact_layer",
      title: "事实治理",
      status: "持续收口",
      summary: "动态事实、城市事实、区县事实和表达边界已形成可复制治理方式，当前已支撑临平与江北两条区级样板接线。",
      evidence: ["task_026", "task_029", "task_066", "task_074", "task_075", "task_076"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    }
  ];
}

function buildRegionCards(taskMap) {
  return [
    {
      id: "national_base",
      title: "全国底座",
      status: "已冻结",
      summary: "全国底座 + 省/市/区县 Overlay + 动态事实层 + 保守降级 已冻结。",
      evidence: ["task_060"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "zhejiang",
      title: "浙江层",
      status: "三条样板链已成立",
      summary: "浙江层已完成杭州、宁波、温州三条样板链，成为当前区域 Pack 工艺的首个多城市 verified 省级层。",
      evidence: ["task_060", "task_062", "task_070", "task_074", "task_075", "task_076", "task_077", "task_078", "task_082"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "hangzhou",
      title: "杭州层",
      status: "已组装",
      summary: "杭州市级 Pack 已定义完成，承担共用 1530、动态事实规则和模板骨架。",
      evidence: ["task_062"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "yuhang",
      title: "余杭子包",
      status: "正式样板",
      summary: "余杭已从单点试点升级为杭州层下首个标准区县子包样板。",
      evidence: ["task_059", "task_061", "task_062"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "linping",
      title: "临平子包",
      status: "复制验证通过",
      summary: "临平已完成差异规则、最小事实包、最小接线与验收基线冻结，作为杭州第二个区县复制验证样板成立。",
      evidence: ["task_063", "task_064", "task_065", "task_066", "task_068", "task_069"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "ningbo",
      title: "宁波层",
      status: "已验收样板",
      summary: "宁波已成为浙江首个非杭州 verified 城市层样板，并继续承接江北等区级子包。",
      evidence: ["task_070", "task_071", "task_072", "task_073", "task_074", "task_076", "task_077"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "jiangbei",
      title: "江北子包",
      status: "已验收样板",
      summary: "江北区已作为浙江首个非杭州城市下的 verified 区级子包样板成立。",
      evidence: ["task_070", "task_071", "task_072", "task_073", "task_074", "task_075", "task_076", "task_077"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "wenzhou",
      title: "温州层",
      status: "已验收样板",
      summary: "温州已成为浙江第二条 verified 跨城市链的城市层样板，并继续承接鹿城及后续温州区级复制。",
      evidence: ["task_073", "task_078", "task_079", "task_081", "task_082"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    },
    {
      id: "lucheng",
      title: "鹿城子包",
      status: "已验收样板",
      summary: "鹿城区已作为温州层下首个 verified 区级子包样板成立，证明浙江第二条跨城市链的区级补丁式挂载成立。",
      evidence: ["task_078", "task_080", "task_081", "task_082"].map((taskId) => pickTask(taskMap, taskId)).filter(Boolean)
    }
  ];
}

function buildQuickLinks(projectRoot) {
  const relativePaths = [
    "docs/project-documents/SchoolSafety-progress-dashboard-webui-v0-task_067-Adrian.md",
    "docs/project-documents/SchoolSafety-pack-pilot-delivery-v1-task_058-Adrian.md",
    "docs/project-documents/SchoolSafety-杭州余杭小学1530试点落地包-v1-task_059-Adrian.md",
    "docs/project-documents/SchoolSafety-全国面实现蓝图与Pack分层投放策略-v1-task_060-Adrian.md",
    "docs/project-documents/SchoolSafety-杭州余杭小学1530试点学校侧交付模板与使用说明-v1-task_061-Verdo.md",
    "docs/project-documents/SchoolSafety-杭州市级Pack组装与余杭子包挂载方案-v1-task_062-Adrian.md",
    "docs/project-documents/SchoolSafety-杭州第二个区县复制验证对象选择与挂载预案-v1-task_063-Adrian.md",
    "docs/project-documents/SchoolSafety-临平子包最小差异资产清单与样本收口-v1-task_064-Adrian.md",
    "docs/project-documents/SchoolSafety-临平差异规则资产收口-v1-task_065-RuleSteward.md",
    "docs/project-documents/SchoolSafety-临平最小事实包收口-v1-task_066-FactSteward.md"
    ,
    "docs/project-documents/SchoolSafety-浙江首个非杭州城市复制验证对象与宁波首区挂载预案-v1-task_070-Adrian.md",
    "docs/project-documents/SchoolSafety-区域Pack生成模型与批量生成流水线-v1-task_071-Adrian.md",
    "docs/project-documents/SchoolSafety-区域Pack验证升级队列与批量投放优先级-v1-task_072-Adrian.md",
    "docs/project-documents/SchoolSafety-DKB活动参与分布需求信号接入区域Pack升级队列-v1-task_073-Adrian.md",
    "docs/project-documents/SchoolSafety-宁波市级Pack最小城市差异资产收口-v1-task_074-Adrian.md",
    "docs/project-documents/SchoolSafety-江北区首个区级差异子包清单与样本预案-v1-task_075-Adrian.md",
    "docs/project-documents/SchoolSafety-宁波-江北复制验证验收基线-v1-task_077-TraceWatch.md",
    "docs/project-documents/SchoolSafety-通用区域Pack生成工艺-v1与浙江第二城市批量挂载计划-task_078-Adrian.md",
    "docs/project-documents/SchoolSafety-温州市级Pack最小城市差异资产收口-v1-task_079-Adrian.md",
    "docs/project-documents/SchoolSafety-鹿城区首个区级差异子包清单与样本预案-v1-task_080-Adrian.md",
    "docs/project-documents/SchoolSafety-温州-鹿城复制验证验收基线-v1-task_082-TraceWatch.md",
    "docs/project-documents/SchoolSafety-首批全国高流量省市区域Pack批量挂载计划与工艺升级-v1-task_083-Adrian.md",
    "docs/project-documents/SchoolSafety-首批全国高流量省级Overlay最小资产收口-v1-task_084-Adrian.md",
    "docs/project-documents/SchoolSafety-郑州市级Pack最小城市差异资产收口-v1-task_085-Adrian.md",
    "docs/project-documents/SchoolSafety-全国区域Pack主键命名与层级标识规范升级-v1-task_095-Adrian.md",
    "docs/project-documents/SchoolSafety-全国区域Pack省市区差异模板统一-v1-task_096-Adrian.md",
    "docs/project-documents/SchoolSafety-全国区域Pack首区对象选择与最小资产模板化-v1-task_097-Adrian.md",
    "docs/project-documents/SchoolSafety-全国区域Pack验收回写与队列看板联动收口-v1-task_098-Adrian.md",
    "docs/project-documents/SchoolSafety-区域Pack生产内核-v1完整度冻结与fully-automatic路线切换计划-task_099-Adrian.md",
    "docs/project-documents/SchoolSafety-DKB自动化输入契约与区域候选对象自动生成-v1-task_100-Adrian.md",
    "docs/project-documents/SchoolSafety-TraceWatch冻结结果回写-v1-task_110-Adrian.md",
    "docs/project-documents/SchoolSafety-冻结结果后的下一批优先级重排-v1-task_111-Adrian.md",
    "docs/project-documents/SchoolSafety-全自动生产链闭环成立与项目级回写-v1-task_112-Adrian.md",
    "docs/project-documents/SchoolSafety-continue-freeze自动回补工作集与后置提升-v1-task_113-Adrian.md",
    "docs/project-documents/SchoolSafety-TraceWatch待评审批次批量输出-v1-task_114-Adrian.md",
    "docs/project-documents/SchoolSafety-TraceWatch冻结决策模板直填包-v1-task_115-Adrian.md",
    "docs/project-documents/SchoolSafety-TraceWatch决策模板回写执行桥-v1-task_116-Adrian.md",
    "docs/project-documents/SchoolSafety-TraceWatch批量填写工作包与一键执行入口-v1-task_117-Adrian.md",
    "docs/project-documents/SchoolSafety-TraceWatch首轮真实批量冻结填写与执行-v1-task_118-TraceWatch.md",
    "docs/project-documents/SchoolSafety-TraceWatch首轮执行后收口包-v1-task_119-Adrian.md",
    "docs/project-documents/SchoolSafety-TraceWatch尾项清零计划与第二轮冻结波次启动-v1-task_120-Adrian.md"
  ];

  return relativePaths
    .filter((relativePath) => fs.existsSync(path.resolve(projectRoot, relativePath)))
    .map((relativePath) => ({
      label: path.basename(relativePath),
      relativePath
    }));
}

function getDashboardData(projectRoot) {
  const busPath = path.join(projectRoot, ".school-safety-agent-bus.json");
  const bus = readJson(busPath);
  const taskMap = new Map(bus.tasks.map((task) => [task.id, task]));
  const recentTasks = bus.tasks.slice(-10).reverse();
  const ownerBreakdown = countTasksByOwner(bus.tasks);
  const testsDir = path.join(projectRoot, "test");
  const docsDir = path.join(projectRoot, "docs", "project-documents");
  const rulesDir = path.join(projectRoot, "packs/school-safety/knowledge/rule-library");
  const factDir = path.join(projectRoot, "packs/school-safety/knowledge/fact-source");
  const coverageSnapshot = buildCoverageSnapshot(projectRoot);
  const upgradeQueue = buildUpgradeQueue(projectRoot);
  const automationPipeline = buildFullyAutomaticPipeline(projectRoot);

  const summaryMetrics = [
    {
      label: "最新任务号",
      value: String(bus.lastTaskNumber),
      description: "当前账本最后一次冻结的任务编号"
    },
    {
      label: "任务总数",
      value: String(bus.tasks.length),
      description: "已记录到 agent-bus 的阶段任务数量"
    },
    {
      label: "文档资产",
      value: String(fs.readdirSync(docsDir).length),
      description: "当前 project-documents 目录中的文档数"
    },
    {
      label: "测试资产",
      value: String(fs.readdirSync(testsDir).length),
      description: "当前 test 目录中的测试与夹具文件数"
    },
    {
      label: "规则样例",
      value: String(fs.readdirSync(rulesDir).length),
      description: "当前 Pack 规则样例目录中的规则样例数"
    },
    {
      label: "事实样例",
      value: String(fs.readdirSync(factDir).length),
      description: "当前 Pack 事实样例目录中的事实样例数"
    }
  ];

  return {
    generatedAt: new Date().toISOString(),
    project: {
      name: "School Safety / TAD OS Progress Board",
      projectRoot,
      currentStage: bus.stageSummary.currentStage,
      currentFocus: bus.stageSummary.currentFocus,
      lastTaskNumber: bus.lastTaskNumber
    },
    strategicTracks: buildStrategicTracks(taskMap),
    automationPipeline,
    coverageSnapshot,
    upgradeQueue,
    riskCards: buildRiskCards(),
    summaryMetrics,
    ownerBreakdown,
    moduleCards: buildModuleCards(taskMap),
    regionCards: buildRegionCards(taskMap),
    recentTasks: recentTasks.map((task) => ({
      id: task.id,
      owner: task.owner,
      title: task.title,
      status: task.status,
      summary: task.summary,
      artifacts: (task.artifacts || []).map((absolutePath) => ({
        absolutePath,
        relativePath: toRelative(projectRoot, absolutePath)
      }))
    })),
    guardrails: [
      "School Safety 只是 Pack，不能反向定义 TR。",
      "1530 专属规则、模板、锚点、短语链都归 Pack，不归 TR 内核。",
      "TR 只负责装载、执行、校验、审计，不承载 School 专属业务语义。",
      "只服务 School Safety 的改动默认不能进 TR 主体，只能落在 Pack 或推荐层。"
    ],
    quickLinks: buildQuickLinks(projectRoot)
  };
}

module.exports = {
  getDashboardData,
  getDocumentPreview
};
