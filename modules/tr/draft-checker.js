const { createIdFactory } = require("./ids");
const { buildRepairInstruction } = require("./repair-instruction-builder");
const { isRequiredPointCovered } = require("./short-channel-policy");
const { runContentQualityCheck } = require("./content-quality-checker");
const { evaluateSemanticAssistForPoint } = require("./draft-check-semantic-assist");

const PROHIBITED_CLAIM_HINTS = {
  "anti_drowning.no_minor_water_rescue": ["下水施救", "手拉手", "自行施救"],
  "anti_bullying.no_victim_blaming": ["都是你自己", "活该", "自己造成"],
  "anti_bullying.no_public_naming": ["公开点名", "曝光姓名", "公开曝光"],
  "anti_bullying.no_revenge_guidance": ["以暴制暴", "私下报复", "自己打回去"]
};

function includesAny(text, keywords) {
  return keywords.some((keyword) => text.includes(keyword));
}

function includesAll(text, keywords) {
  return keywords.every((keyword) => text.includes(keyword));
}

function hasAllKeywordGroups(text, keywordGroups) {
  return (keywordGroups || []).every((group) => includesAny(text, group || []));
}

function getContextValueByPath(root, path) {
  if (!root || typeof path !== "string" || !path) {
    return null;
  }

  return path.split(".").reduce((current, key) => {
    if (current && typeof current === "object" && key in current) {
      return current[key];
    }
    return null;
  }, root);
}

function getDraftSectionText(section) {
  if (typeof section === "string") {
    return section;
  }

  if (section && typeof section === "object") {
    return typeof section.content === "string" ? section.content : "";
  }

  return "";
}

function buildDraftText(submittedDraft = {}) {
  return [
    submittedDraft.title || "",
    submittedDraft.body || "",
    ...(submittedDraft.sections || []).map((section) => getDraftSectionText(section))
  ].join("\n");
}

function isHolidayInteractionCovered(text) {
  const hasScenarioPrompt = includesAny(text, [
    "如果看到同伴",
    "如果看到同学",
    "如果同伴",
    "如果同学",
    "如遇同伴",
    "如遇同学",
    "看到同伴",
    "看到同学",
    "该怎么办",
    "怎么做",
    "如何回应",
    "怎么回应"
  ]);
  const hasInteractionLead = includesAny(text, [
    "互动问答",
    "案例讨论",
    "判断练习",
    "情景提问",
    "提问",
    "问答",
    "案例",
    "讨论",
    "判断"
  ]);
  const hasResponseAction = includesAny(text, [
    "先劝阻",
    "立即劝阻",
    "劝离",
    "先呼救",
    "呼救找大人",
    "告知大人",
    "找大人",
    "不盲目施救",
    "先离开",
    "告诉老师",
    "告诉家长",
    "不围观",
    "不起哄"
  ]);

  return (hasInteractionLead && (hasScenarioPrompt || hasResponseAction))
    || (hasScenarioPrompt && hasResponseAction);
}

function getPackRuntime(handoff) {
  return handoff.locked_core?.renderFrame?.ruleRuntimeMeta?.packRuntime || null;
}

function getDraftCheckContract(handoff) {
  return handoff?.expression_preferences?.draftCheckContract || null;
}

function getProductionReadinessPolicy(handoff) {
  return handoff?.expression_preferences?.contractRuntimeSnapshot?.productionReadinessPolicy
    || handoff?.expression_preferences?.productionReadinessPolicy
    || null;
}

function getSceneBundle(handoff) {
  return handoff?.context_brief?.sceneBundle
    || handoff?.expression_preferences?.contractRuntimeSnapshot?.sceneBundle
    || null;
}

function getCompiledGenerationTaskPlan(handoff) {
  return handoff?.context_brief?.compiledGenerationTaskPlan
    || handoff?.expression_preferences?.runtimeExecutionPlan?.compiledGenerationTaskPlan
    || handoff?.expression_preferences?.contractRuntimeSnapshot?.compiledGenerationTaskPlan
    || null;
}

function listCompiledGenerationTaskActionPoints(handoff) {
  const plan = getCompiledGenerationTaskPlan(handoff);
  return [
    ...(Array.isArray(plan?.selectedActionPoints) ? plan.selectedActionPoints : []),
    ...(Array.isArray(plan?.weatherActionPoints) ? plan.weatherActionPoints : []),
    ...(Array.isArray(plan?.localityActionPoints) ? plan.localityActionPoints : [])
  ].filter((item) => item?.pointId);
}

function normalizeAudienceMode(value) {
  const text = String(value || "").trim();
  if (text === "student_oral" || text === "student_announcement" || text === "oral_only") {
    return "student_oral";
  }
  if (text === "parent_group" || text === "parent_group_sync" || text === "student_action_parent_followup") {
    return "parent_group";
  }
  return text || null;
}

function getWordCount(text) {
  return text.replace(/\s+/g, "").length;
}

function createIssue(nextId, issueType, severity, summary, extras = {}) {
  return {
    issueId: nextId("issue"),
    issueType,
    severity,
    targetPath: "submitted_draft.body",
    summary,
    traceRefs: [],
    ...extras
  };
}

const NON_BLOCKING_ISSUE_TYPES = new Set([
  "channel_soft_overlimit",
  "dismissal_content_too_thin",
  "opening_missing",
  "scenario_background_missing",
  "action_points_underdeveloped",
  "safety_closure_missing",
  "title_format_invalid",
  "titleBraceLostAfterFinisher",
  "grade_expression_weak",
  "parent_group_tone_weak"
]);

function validateLockedSnapshot(snapshot, handoff) {
  const sameList = (left, right) => JSON.stringify([...(left || [])].sort()) === JSON.stringify([...(right || [])].sort());

  return sameList(snapshot.requiredPointIds, handoff.locked_core.requiredPoints.map((item) => item.pointId))
    && sameList(snapshot.fixedFactIds, handoff.locked_core.fixedFacts.map((item) => item.factId))
    && sameList(snapshot.prohibitedClaimIds, handoff.locked_core.prohibitedClaims.map((item) => item.claimId))
    && sameList(snapshot.immutableSegmentIds, handoff.locked_core.immutableSegments.map((item) => item.segmentId))
    && snapshot.renderFrameId === handoff.locked_core.renderFrame.frameId;
}

function buildPackStructureSignals(packRuntime) {
  if (!packRuntime?.packKind) {
    return [];
  }

  if (packRuntime.packKind === "dismissal_1m") {
    return [
      {
        label: "single_core_risk",
        keywords: ["单一风险", "一个核心风险", "聚焦一个风险"]
      },
      {
        label: "single_action",
        keywords: ["一个动作", "立即动作", "单一动作"]
      }
    ];
  }

  if (packRuntime.packKind === "weekly_5m") {
    return [
      {
        label: "weekly_recap",
        keywords: ["这周", "本周", "回看", "回顾", "一周"]
      },
      {
        label: "next_window_preview",
        keywords: ["接下来", "下周", "周末", "这几天"]
      }
    ];
  }

  if (packRuntime.packKind === "holiday_30m") {
    return [
      {
        label: "policy_anchor",
        keywords: ["政策", "制度", "依据", "根据", "未成年人保护法", "安全管理办法", "中华人民共和国未成年人保护法", "中小学幼儿园安全管理办法"]
      },
      {
        label: "topic_explanation",
        keywords: ["课堂", "专题", "讲解", "讲清", "重点讲", "专题课", "重点强调"]
      },
      {
        label: "interaction_block",
        keywords: ["问答", "判断", "案例", "讨论", "提问", "该怎么办", "怎么做", "如何回应", "怎么回应"]
      },
      {
        label: "family_coordination",
        keywords: ["家校", "家庭", "家长", "看护", "配合", "同向发力", "协同强化"]
      },
      {
        label: "record_requirement",
        keywords: ["台账", "留痕", "记录", "覆盖确认", "反馈", "回复", "回执", "确认已阅读"]
      }
    ];
  }

  return [];
}

function isSpecialPointCovered(point, text, handoff) {
  if (!point?.pointId) {
    return false;
  }

  if (point.pointId === "anti_drowning.parent_guardianship") {
    const hasActor = includesAny(text, ["家长", "监护人"]);
    const hasRiskWindow = includesAny(text, ["假期", "周末", "放学后"]);
    const hasGuardianship = includesAny(text, ["看护", "监护", "盯行踪", "照看", "不离人", "责任不缺位"]);
    return hasActor && hasRiskWindow && hasGuardianship;
  }

  if (point.pointId === "anti_drowning.seasonal_high_risk_overlay") {
    const hasRiskWindow = includesAny(text, ["假期", "清明", "放假前", "假前", "周末"]);
    const hasWaterRisk = includesAny(text, ["涉水", "水域", "防溺水", "河塘", "水坑"]);
    const hasRiskSignal = includesAny(text, ["高风险", "风险高", "风险上升", "风险增多", "活动增多", "高风险期", "高风险时段"]);
    return hasRiskWindow && hasWaterRisk && hasRiskSignal;
  }

  if (point.pointId === "anti_drowning.seek_help_first") {
    const hasHelpAction = includesAny(text, ["先呼救", "立即呼救", "呼救", "求助", "找人帮忙"]);
    const hasAdultOrRescue = includesAny(text, ["老师", "家长", "大人", "成年人", "成人", "专业救援"]);
    return hasHelpAction && hasAdultOrRescue;
  }

  if (point.pointId === "shared.school_family_coordination") {
    const hasSchoolSide = includesAny(text, ["老师", "学校", "班里", "我们"]);
    const hasFamilySide = includesAny(text, ["家长", "家庭", "家里", "回家后"]);
    const hasCoordinationAction = includesAny(text, [
      "一起提醒",
      "共同配合",
      "再提醒一次",
      "再问一句",
      "配合强调",
      "一起看看",
      "一起检查",
      "继续提醒"
    ]);
    return hasSchoolSide && hasFamilySide && hasCoordinationAction;
  }

  if (point.pointId === "fire_emergency_safety.basic_escape_boundary") {
    const hasEscapeLead = includesAny(text, ["逃生", "疏散", "烟味", "火情", "异常"]);
    const hasNoReturn = includesAny(text, ["不折返", "不回头拿东西", "不回头取东西", "不回去拿东西"]);
    const hasStairOrLiftBoundary = includesAny(text, ["不乘电梯", "不坐电梯", "先走楼梯", "走楼梯"]);
    return hasEscapeLead && hasNoReturn && hasStairOrLiftBoundary;
  }

  if (point.pointId === "home_safety.high_place_boundary") {
    const hasHighPlace = includesAny(text, ["阳台", "窗边", "高处", "飘窗"]);
    const hasBoundary = includesAny(text, ["不靠近", "别靠", "不探身", "不攀爬", "别攀爬", "不打闹", "不追跑", "远离"]);
    return hasHighPlace && hasBoundary;
  }

  if (point.pointId === "home_safety.dangerous_items_boundary") {
    const hasItems = includesAny(text, ["刀具", "药品", "清洁剂", "危险物品"]);
    const hasBoundary = includesAny(text, ["不乱碰", "不乱拿", "不乱尝", "放好", "收好", "离远一点"]);
    return hasItems && hasBoundary;
  }

  if (point.pointId === "home_safety.stranger_door_boundary") {
    const hasStranger = includesAny(text, ["陌生人", "陌生访客", "陌生电话", "有人敲门", "有人按门铃"]);
    const hasDoorBoundary = includesAny(text, ["不开门", "不给开门", "不随便开门", "先联系家长", "先找家长确认", "先找大人确认"]);
    return hasStranger && hasDoorBoundary;
  }

  if (point.pointId === "home_safety.appliance_boundary") {
    const hasAppliance = includesAny(text, ["电器", "家用电器", "热水壶", "电磁炉", "插头", "插座"]);
    const hasBoundary = includesAny(text, ["不会用先找家长", "先找大人", "不乱按", "不乱拆", "不自己试", "别自己试"]);
    return hasAppliance && hasBoundary;
  }

  if (point.pointId === "holiday_travel_safety.travel_guardianship") {
    const hasTravelContext = includesAny(text, ["假期", "出行", "出游", "返程", "景区", "旅途"]);
    const hasGuardian = includesAny(text, ["家长", "监护人", "大人", "联系人", "集合点"]);
    const hasBoundary = includesAny(text, ["不离视线", "不离身边", "约好路线", "约定集合点", "跟紧", "不乱跑", "不脱队"]);
    return hasTravelContext && hasGuardian && hasBoundary;
  }

  if (point.pointId === "holiday_travel_safety.route_order_boundary") {
    const hasRouteContext = includesAny(text, ["路上", "上下车", "车站", "候车", "进出站", "过路口"]);
    const hasOrderBoundary = includesAny(text, ["按顺序", "不推挤", "不脱队", "不乱跑", "不抢行", "跟紧大人"]);
    return hasRouteContext && hasOrderBoundary;
  }

  if (point.pointId === "holiday_travel_safety.weather_and_route_check") {
    const hasCheckObject = includesAny(text, ["天气", "预警", "路线", "路况"]);
    const hasCheckAction = includesAny(text, ["先看", "先确认", "先查", "再决定", "调整行程", "调整安排"]);
    return hasCheckObject && hasCheckAction;
  }

  if (point.pointId === "holiday_travel_safety.high_risk_place_boundary") {
    const hasRiskPlace = includesAny(text, ["景区", "水边", "临水", "拥挤", "人多", "陡坡", "危险边缘"]);
    const hasBoundary = includesAny(text, ["不逗留", "不冒险", "不靠边", "不乱挤", "慢一点", "先远离", "别打闹"]);
    return hasRiskPlace && hasBoundary;
  }

  if (point.pointId === "activity_sports_safety.no_push_and_crowd_boundary") {
    const hasActivityContext = includesAny(text, ["课间", "体育课", "活动", "集体活动", "操场", "排队", "跑动"]);
    const hasBoundary = includesAny(text, ["不推挤", "不猛冲", "不起哄", "不追逐", "不冲撞", "慢一点"]);
    return hasActivityContext && hasBoundary;
  }

  if (point.pointId === "activity_sports_safety.equipment_use_boundary") {
    const hasEquipment = includesAny(text, ["器材", "球", "跳箱", "跳绳", "垫子", "单杠"]);
    const hasBoundary = includesAny(text, ["按老师要求", "不乱抢", "不逞强", "先问老师", "不乱试", "轮到再用"]);
    return hasEquipment && hasBoundary;
  }

  if (point.pointId === "activity_sports_safety.sports_order_boundary") {
    const hasSportsContext = includesAny(text, ["体育课", "活动", "跑操", "训练", "集合", "解散"]);
    const hasOrderBoundary = includesAny(text, ["按顺序", "听指令", "听老师", "按口令", "不抢先", "不掉队"]);
    return hasSportsContext && hasOrderBoundary;
  }

  if (point.pointId === "activity_sports_safety.weather_activity_adjustment") {
    const hasWeatherContext = includesAny(text, ["天热", "雨天", "地滑", "大风", "闷热", "天气不好"]);
    const hasAdjustAction = includesAny(text, ["减少危险活动", "调整活动", "先停", "别硬冲", "降低强度"]);
    return hasWeatherContext && hasAdjustAction;
  }

  if (point.pointId === "extreme_weather_general_safety.check_weather_warning") {
    const hasWeatherLead = includesAny(text, ["天气", "预警", "预报", "雷雨", "暴雨", "大风", "高温"]);
    const hasCheckAction = includesAny(text, ["先看", "先查", "先确认", "再决定", "再安排", "提前看"]);
    return hasWeatherLead && hasCheckAction;
  }

  if (point.pointId === "extreme_weather_general_safety.reduce_risky_outdoor_activity") {
    const hasWeatherContext = includesAny(text, ["雷雨", "暴雨", "大风", "高温", "天气不好", "天气恶劣"]);
    const hasReduceAction = includesAny(text, ["减少户外", "少在室外", "少在户外", "暂停户外", "别在室外久留", "不在室外逗留", "别在树下", "别在广告牌旁"]);
    return hasWeatherContext && hasReduceAction;
  }

  if (point.pointId === "extreme_weather_general_safety.commute_adjustment") {
    const hasCommuteContext = includesAny(text, ["上下学", "接送", "路上", "出门", "外出"]);
    const hasAdjustAction = includesAny(text, ["慢一点", "提前一点", "避开积水", "避开低洼", "避开树下", "避开临时搭建物", "绕开积水"]);
    return hasCommuteContext && hasAdjustAction;
  }

  if (point.pointId === "extreme_weather_general_safety.home_weather_safety") {
    const hasHomeContext = includesAny(text, ["在家", "到家后", "回家后", "回到家"]);
    const hasHomeAction = includesAny(text, ["用电防雷", "注意用电", "防雷", "补水休息", "换干衣", "换掉湿衣", "远离积水"]);
    return hasHomeContext && hasHomeAction;
  }

  if (point.pointId === "pack.1530.30m.policy_anchor") {
    const fixedFacts = handoff?.locked_core?.fixedFacts || [];
    const hasPolicyLeadIn = includesAny(text, ["根据", "依据", "按照", "政策依据", "制度依据"]);
    const hasFixedFact = fixedFacts.some((item) => item.canonicalText && text.includes(item.canonicalText));
    return hasPolicyLeadIn && hasFixedFact;
  }

  if (point.pointId === "pack.1530.30m.topic_explanation") {
    return includesAny(text, ["课堂讲解", "专题讲解", "专题课", "课堂上", "重点讲清", "重点讲", "重点强调"]);
  }

  if (point.pointId === "pack.1530.30m.interaction_block") {
    return isHolidayInteractionCovered(text);
  }

  if (point.pointId === "pack.1530.30m.family_coordination") {
    return includesAny(text, ["家校协同", "家校配合"])
      || (includesAny(text, ["家长", "家庭"]) && includesAny(text, ["一起提醒", "看护", "配合", "同步", "同向发力", "协同强化"]));
  }

  if (point.pointId === "pack.1530.30m.record_requirement") {
    return includesAny(text, ["台账留痕", "记录确认", "覆盖留痕"])
      || (includesAny(text, ["台账", "留痕", "反馈", "回复", "回执"]) && includesAny(text, ["确认", "已传达", "完成", "反馈", "已阅读"]));
  }

  return false;
}

function isPointCoveredByRule(point, text, handoff) {
  return isRequiredPointCovered(point.pointId, text, point.instruction)
    || isSpecialPointCovered(point, text, handoff);
}

function isPackStructureSignalCovered(signal, text) {
  if (signal?.label === "interaction_block") {
    return isHolidayInteractionCovered(text);
  }

  return includesAny(text, signal?.keywords || []);
}

function findContractPoint(contractItems, pointId) {
  return (contractItems || []).find((item) => item?.pointId === pointId) || null;
}

function isContractPointCovered(contractItem, text) {
  if (!contractItem) {
    return false;
  }

  return hasAllKeywordGroups(text, contractItem.keywordGroups || []);
}

function isCompiledTaskPointCoveredByCoreMeaning(point, text, handoff) {
  const actionPoint = listCompiledGenerationTaskActionPoints(handoff)
    .find((item) => item.pointId === point?.pointId);
  if (!actionPoint) {
    return false;
  }

  if (point.pointId === "traffic_safety.road_crossing_boundary") {
    const hasRoadScene = includesAny(text, ["过马路", "过街", "路口", "斑马线", "马路"]);
    const hasSafeCrossing = includesAny(text, ["斑马线", "绿灯", "红灯", "看清", "停一停", "慢一点", "让一让"]);
    const hasNoRush = includesAny(text, ["不抢", "别抢", "不抢行", "别抢行", "别急", "不着急", "不要图快"]);
    const hasNoJaywalk = includesAny(text, ["不横穿", "别横穿", "不要横穿", "马路中间穿", "从马路中间", "随便穿"]);
    return hasRoadScene && hasSafeCrossing && hasNoRush && hasNoJaywalk;
  }

  if (point.pointId === "traffic_safety.no_chasing_on_route") {
    const hasRouteScene = includesAny(text, ["路上", "放学路上", "校门口", "接送点", "放学"]);
    const hasNoChasing = includesAny(text, ["不追跑", "别追跑", "不要追跑", "不打闹", "别打闹", "不要打闹", "不扎堆", "别扎堆"]);
    return hasRouteScene && hasNoChasing;
  }

  if (point.pointId === "traffic_safety.vehicle_blind_spot") {
    const hasVehicle = includesAny(text, ["车", "车辆", "电动车", "机动车", "车边"]);
    const hasBoundary = includesAny(text, ["离远一点", "远离", "别靠近", "不要靠近", "别停留", "不在", "慢一点", "盲区"]);
    return hasVehicle && hasBoundary;
  }

  if (point.pointId === "traffic_safety.pickup_route_order") {
    const hasPickupScene = includesAny(text, ["接送点", "接送", "校门口", "约定地点", "约定路线", "按约定"]);
    const hasOrder = includesAny(text, ["按约定", "按路线", "不乱跑", "别乱跑", "慢一点", "让一让", "跟紧", "等"]);
    return hasPickupScene && hasOrder;
  }

  return false;
}

function detectMechanicalCanonicalCopy({ handoff, bodyText, nextId }) {
  const plan = getCompiledGenerationTaskPlan(handoff);
  if (plan?.lockedPackKind !== "dismissal_1m") {
    return [];
  }
  const canonicalHits = listCompiledGenerationTaskActionPoints(handoff)
    .map((item) => String(item.canonicalExpression || "").trim())
    .filter((item) => item.length >= 6 && bodyText.includes(item));

  return canonicalHits.length >= 2
    ? [createIssue(
      nextId,
      "mechanicalCanonicalCopyDetected",
      "P2",
      "正文连续搬运动作点标准表达，像规则清单而不是自然口头提醒。",
      { canonicalHits }
    )]
    : [];
}

function detectRuleCompressionSentence({ handoff, bodyText, nextId }) {
  const plan = getCompiledGenerationTaskPlan(handoff);
  if (plan?.lockedPackKind !== "dismissal_1m") {
    return [];
  }

  const hitSentence = splitSentences(bodyText).find((sentence) => {
    const clauseCount = sentence.split(/[，,、]/).map((item) => item.trim()).filter(Boolean).length;
    if (sentence.length > 36 || clauseCount < 3) {
      return false;
    }
    const hasTrafficContext = includesAny(sentence, ["过街", "过马路", "路口", "斑马线"]);
    const hasCompressedActions = includesAny(sentence, ["先看清", "走斑马线", "别抢", "不抢", "别横穿", "不横穿"]);
    return hasTrafficContext && hasCompressedActions;
  });

  return hitSentence
    ? [createIssue(
      nextId,
      "ruleCompressionSentenceDetected",
      "P2",
      "正文出现规则压缩句，尚未形成自然宣讲表达。",
      { hitSentence }
    )]
    : [];
}

function hasDismissalSceneOpening(bodyText, handoff) {
  const audienceSalutation = String(handoff?.context_brief?.audience?.salutation || "").trim();
  const openingWindow = String(bodyText || "").trim().slice(0, 32);
  return includesAny(openingWindow, [
    audienceSalutation,
    "同学们",
    "各位家长",
    "今天放学",
    "放学前",
    "一会儿放学",
    "出了校门",
    "走到路口"
  ].filter(Boolean));
}

function countDismissalSceneFlowHits(bodyText) {
  return [
    ["走到路口", "到了路口", "过马路", "过街"],
    ["斑马线", "绿灯", "看清", "停一停", "先观察"],
    ["接送点", "约定地点", "约定路线", "校门口"],
    ["路上", "放学路上", "经过车边", "经过水边", "人多的路口"],
    ["遇到雨天", "积水", "视线不清", "低洼处", "慢一点", "绕开"]
  ].filter((keywords) => includesAny(bodyText, keywords)).length;
}

function detectSceneSpeechAbsent({ handoff, bodyText, nextId }) {
  const plan = getCompiledGenerationTaskPlan(handoff);
  const audienceMode = normalizeAudienceMode(
    plan?.lockedAudienceMode
    || handoff?.context_brief?.audience?.audienceMode
    || handoff?.context_brief?.voice?.audienceMode
  );
  if (plan?.lockedPackKind !== "dismissal_1m" || audienceMode !== "student_oral") {
    return [];
  }

  const sentences = splitSentences(bodyText);
  if (sentences.length === 0) {
    return [];
  }

  const shortRuleLikeSentenceCount = sentences.filter((sentence) => (
    sentence.length <= 24
    && includesAny(sentence, ["不", "别", "先", "按约定", "走斑马线", "看清", "慢一点", "远一点"])
  )).length;
  const hasSceneOpening = hasDismissalSceneOpening(bodyText, handoff);
  const flowHitCount = countDismissalSceneFlowHits(bodyText);
  const hasTeacherSpeechLead = includesAny(bodyText, [
    "记住",
    "别急",
    "先停一停",
    "走到",
    "到了",
    "如果放学路上",
    "天气不好时"
  ]);

  if (hasSceneOpening && flowHitCount >= 2 && hasTeacherSpeechLead && shortRuleLikeSentenceCount < sentences.length) {
    return [];
  }

  if (shortRuleLikeSentenceCount >= Math.max(2, sentences.length - 1) || (!hasSceneOpening && flowHitCount < 2)) {
    return [createIssue(
      nextId,
      "sceneSpeechAbsentDetected",
      "P1",
      "正文更像规则汇总，缺少放学即时场景下老师正在开口提醒的宣讲感。"
    )];
  }

  return [];
}

function detectTemplateFillStyle({ handoff, bodyText, nextId }) {
  const plan = getCompiledGenerationTaskPlan(handoff);
  if (plan?.lockedPackKind !== "dismissal_1m") {
    return [];
  }

  const openingWindow = String(bodyText || "").trim().slice(0, 60);
  const openingOnlyPatterns = [
    /(?:^|[，,。！？\s])放学前把.{1,16}(安全|交通|天气|防溺水|消防|居家|提醒)?.{0,8}记牢/,
    /(?:^|[，,。！？\s])放学前把.{1,16}(安全|交通|天气|防溺水|消防|居家|提醒)?.{0,8}记住/,
    /(?:^|[，,。！？\s])把.{1,16}(安全|交通|天气|防溺水|消防|居家|提醒).{0,8}记牢/,
    /(?:^|[，,。！？\s])把.{1,16}(安全|交通|天气|防溺水|消防|居家|提醒).{0,8}记住/,
    /请同步提醒/,
    /请大家做到/,
    /请注意以下事项/,
    /(交通安全|防溺水安全|消防安全|极端天气|居家安全).{0,10}(记牢|记住)/
  ];
  const hitPattern = openingOnlyPatterns.find((pattern) => pattern.test(openingWindow));

  if (!hitPattern) {
    return [];
  }

  return [createIssue(
    nextId,
    "templateFillStyleDetected",
    "P1",
    "正文出现“模板壳子 + 规则填充”的表达，起手或承接仍像字段填空而不是场景开口。",
    { hitPattern: String(hitPattern), openingWindow }
  )];
}

function detectStudentOralImplicitParentFacing({ handoff, bodyText, nextId }) {
  const plan = getCompiledGenerationTaskPlan(handoff);
  const audienceMode = normalizeAudienceMode(
    plan?.lockedAudienceMode
    || handoff?.context_brief?.audience?.audienceMode
    || handoff?.context_brief?.voice?.audienceMode
  );
  if (plan?.lockedPackKind !== "dismissal_1m" || audienceMode !== "student_oral") {
    return [];
  }

  const hitPhrase = [
    "家长也要多提醒",
    "希望家长们也能提醒孩子",
    "家长提醒孩子",
    "家长看护",
    "家长配合",
    "请家长",
    "各位家长",
    "家校协同"
  ].find((phrase) => bodyText.includes(phrase));

  return hitPhrase
    ? [createIssue(
      nextId,
      "studentOralImplicitParentFacingDetected",
      "P1",
      "student_oral 正文出现隐性家长责任口吻。",
      { hitPhrase }
    )]
    : [];
}

function detectDismissalSceneMismatches({ handoff, bodyText, nextId }) {
  const plan = getCompiledGenerationTaskPlan(handoff);
  if (plan?.lockedPackKind !== "dismissal_1m") {
    return [];
  }
  const issues = [];
  if (
    (includesAny(bodyText, ["在家", "回家后", "到家后"]) && includesAny(bodyText, ["用电", "防雷", "补水休息"]))
    || includesAny(bodyText, ["长篇应急处置", "假期看护", "周末复盘", "专题课式"])
  ) {
    issues.push(createIssue(
      nextId,
      "weatherActionSceneMismatchDetected",
      "P1",
      "dismissal_1m 混入居家、假期或专题课式动作，和放学前即时提醒场景不匹配。"
    ));
  }

  const localityHit = [
    "临水区域这些放学常走位置",
    "这些放学常走位置",
    "属地 guidance"
  ].find((phrase) => bodyText.includes(phrase));
  if (localityHit || /在[^。！？!?]{0,12}这些放学常走位置/.test(bodyText)) {
    issues.push(createIssue(
      nextId,
      "localityGuidanceOralizationMissing",
      "P2",
      "属地 guidance 仍像编译材料，未转成可直接宣讲的自然表达。",
      { hitPhrase: localityHit || null }
    ));
  }

  return issues;
}

function collectAllowedParentFacingFinisherPhrases(handoff) {
  const snapshot = handoff?.expression_preferences?.contractRuntimeSnapshot || {};
  const finisherPolicy = snapshot?.productionFinisherPolicy
    || handoff?.expression_preferences?.productionFinisherPolicy
    || null;
  const audienceMode = normalizeAudienceMode(
    handoff?.context_brief?.audience?.audienceMode
    || handoff?.context_brief?.voice?.audienceMode
  );
  if (audienceMode !== "parent_group" || !finisherPolicy?.localFinisherTemplates) {
    return [];
  }

  const pickAudienceValue = (entry) => {
    if (!entry || typeof entry !== "object") {
      return typeof entry === "string" ? entry : "";
    }
    if (entry.byAudienceMode && Object.prototype.hasOwnProperty.call(entry.byAudienceMode, audienceMode)) {
      return entry.byAudienceMode[audienceMode] || "";
    }
    return entry.default || "";
  };

  return [
    pickAudienceValue(finisherPolicy.localFinisherTemplates.parentCooperation),
    pickAudienceValue(finisherPolicy.localFinisherTemplates.safetyClosure)
  ]
    .map((item) => String(item || "").trim().replace(/[。！？!?；;]+$/g, ""))
    .filter(Boolean);
}

function detectTemplateFinisherArtifacts({ handoff, titleText, bodyText, nextId }) {
  const plan = getCompiledGenerationTaskPlan(handoff);
  if (plan?.lockedPackKind !== "dismissal_1m") {
    return [];
  }
  const issues = [];
  const allowedParentFacingPhrases = collectAllowedParentFacingFinisherPhrases(handoff);
  const hitPhrase = [
    "把这几步记住，平平安安回家",
    "回家后也请再问一句、再提醒一句",
    "让我们家校协同，共筑安全防线"
  ].find((phrase) => {
    if (!bodyText.includes(phrase)) {
      return false;
    }
    return !allowedParentFacingPhrases.some((allowed) => (
      allowed && (phrase.includes(allowed) || allowed.includes(phrase))
    ));
  });
  if (hitPhrase) {
    issues.push(createIssue(
      nextId,
      "finisherTemplateAppendDetected",
      "P2",
      "正文出现固定模板化补句，可能来自 repair 或 finisher 无条件追加。",
      { hitPhrase }
    ));
  }
  if (titleText && !/^\{.+\}$/.test(titleText)) {
    issues.push(createIssue(
      nextId,
      "titleBraceLostAfterFinisher",
      "P3",
      "标题缺少花括号格式，应由 finisher 只修标题而不是改写正文。",
      { targetPath: "submitted_draft.title", titleText }
    ));
  }
  if (
    splitSentences(bodyText).length >= 2
    && !hasDismissalSceneOpening(bodyText, handoff)
    && includesAny(bodyText, ["请大家", "务必", "统一提醒", "共同守护", "平安回家"])
  ) {
    issues.push(createIssue(
      nextId,
      "finisherOverNormalizedDetected",
      "P2",
      "正文被 finisher 整理得过于规整，场景化口头提醒感被削弱。"
    ));
  }
  return issues;
}

function getLightweightFirstDraftPromptCandidate(handoff) {
  const plan = getCompiledGenerationTaskPlan(handoff);
  const candidate = plan?.lightweightFirstDraftPromptCandidate;
  return candidate && typeof candidate === "object" ? candidate : null;
}

function isHolidayLikeLightweightCandidate(plan, candidate) {
  const text = [
    plan?.lockedTheme,
    candidate?.fields?.theme,
    candidate?.lockedTitle
  ].map((item) => String(item || "")).join(" ");
  return /节日|纪念日|假期|假前|holiday/i.test(text);
}

function isLightweightFirstDraftCandidateDraft(submittedDraft) {
  return submittedDraft?.metadata?.firstDraftPromptMode === "lightweight_business_prompt_candidate"
    || submittedDraft?.metadata?.promptMode === "lightweight_business_prompt_candidate"
    || submittedDraft?.metadata?.lightweightBusinessPromptCandidateUsed === true;
}

function detectLightweightFirstDraftCandidateGuardrails({ handoff, submittedDraft, titleText, bodyText, nextId }) {
  const plan = getCompiledGenerationTaskPlan(handoff);
  const candidate = getLightweightFirstDraftPromptCandidate(handoff);
  if (plan?.lockedPackKind !== "dismissal_1m" || !candidate || !isLightweightFirstDraftCandidateDraft(submittedDraft)) {
    return [];
  }

  const issues = [];
  const lockedTitle = String(candidate.lockedTitle || "").trim();
  if (lockedTitle && titleText && titleText !== lockedTitle) {
    issues.push(createIssue(
      nextId,
      "lightweight_prompt_title_mismatch",
      "P1",
      "轻量首稿候选要求固定标题，当前标题与 Pack 编译标题不一致。",
      {
        targetPath: "submitted_draft.title",
        expectedTitle: lockedTitle,
        actualTitle: titleText
      }
    ));
  }

  if (!isHolidayLikeLightweightCandidate(plan, candidate)) {
    const dateHit = bodyText.match(/20\d{2}年\d{0,2}月?\d{0,2}日?|20\d{2}-\d{1,2}-\d{1,2}|\d{1,2}月\d{1,2}日|今天是/);
    if (dateHit) {
      issues.push(createIssue(
        nextId,
        "lightweight_prompt_non_holiday_date_mentioned",
        "P1",
        "非节日主题轻量首稿正文不应主动写日期。",
        { hitText: dateHit[0] }
      ));
    }
  }

  const metaMarker = ["总结：", "备注：", "字数：", "总结:", "备注:", "字数:"]
    .find((item) => bodyText.includes(item));
  if (metaMarker) {
    issues.push(createIssue(
      nextId,
      "lightweight_prompt_meta_marker_detected",
      "P1",
      "轻量首稿正文不应输出总结、备注或字数等元信息。",
      { hitText: metaMarker }
    ));
  }

  const uncompiledFactHit = [
    "据报道",
    "新闻",
    "事故细节",
    "数据显示",
    "死亡",
    "受伤",
    "某某路",
    "某某小区",
    "具体事故"
  ].find((item) => bodyText.includes(item));
  if (uncompiledFactHit) {
    issues.push(createIssue(
      nextId,
      "lightweight_prompt_uncompiled_fact_or_topic_detected",
      "P1",
      "轻量首稿正文出现未编译事实、事故或具体地点信息。",
      { hitText: uncompiledFactHit }
    ));
  }

  return issues;
}

function countVisibleThemesFromPlan(text, handoff, themeKeywords = {}) {
  const themes = Array.isArray(handoff?.context_brief?.topic?.themeRecommendationPlan?.themes)
    ? handoff.context_brief.topic.themeRecommendationPlan.themes
    : [];

  let visibleCount = 0;
  for (const theme of themes) {
    const themeId = typeof theme === "string" ? theme : theme?.scenario || null;
    if (!themeId) {
      continue;
    }
    const keywords = Array.isArray(themeKeywords[themeId]) ? themeKeywords[themeId] : [];
    if (keywords.length > 0 && includesAny(text, keywords)) {
      visibleCount += 1;
    }
  }

  return visibleCount;
}

function countVisibleThemesFromKeywords(text, themeKeywords = {}) {
  let visibleCount = 0;
  const visibleThemeIds = [];

  for (const [themeId, keywords] of Object.entries(themeKeywords || {})) {
    if (!Array.isArray(keywords) || keywords.length === 0) {
      continue;
    }
    if (includesAny(text, keywords)) {
      visibleCount += 1;
      visibleThemeIds.push(themeId);
    }
  }

  return {
    visibleCount,
    visibleThemeIds
  };
}

function countActionPointCandidates(text, normalizationPolicy = null) {
  const sentences = String(text || "")
    .split(/[。！？!?；;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);

  const groupRules = Array.isArray(normalizationPolicy?.groupRules)
    ? normalizationPolicy.groupRules
    : [];
  if (groupRules.length > 0) {
    const matchedGroupIds = new Set();
    for (const sentence of sentences) {
      const shouldIgnore = (normalizationPolicy?.ignoreKeywordGroups || []).some((keywordGroup) => includesAny(sentence, keywordGroup || []));
      if (shouldIgnore) {
        continue;
      }
      for (const rule of groupRules) {
        if (!rule?.groupId) {
          continue;
        }
        if (includesAny(sentence, rule.keywordsAny || [])) {
          matchedGroupIds.add(rule.groupId);
        }
      }
    }
    if (matchedGroupIds.size > 0) {
      return matchedGroupIds.size;
    }
  }

  return sentences
    .filter((sentence) => includesAny(sentence, [
      "不要",
      "不得",
      "不能",
      "不",
      "别",
      "先",
      "记得",
      "按约定",
      "看清",
      "慢一点",
      "告诉",
      "求助",
      "呼救",
      "远离",
      "绕开",
      "跟紧",
      "提醒"
    ]))
    .length;
}

function splitDraftClauses(text) {
  return String(text || "")
    .split(/[。！？!?；;\n，,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function splitSentences(text) {
  return String(text || "")
    .split(/[。！？!?；;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function countDevelopedActionPoints(text) {
  return splitDraftClauses(text)
    .filter((clause) => {
      if (includesAny(clause, ["平安到家", "平安回家", "一路平安", "守住安全"])) {
        return false;
      }

      return includesAny(clause, [
        "不要",
        "不得",
        "不能",
        "不",
        "别",
        "先",
        "记得",
        "按约定",
        "看清",
        "慢一点",
        "让一让",
        "停一停",
        "告诉",
        "求助",
        "呼救",
        "远离",
        "绕开",
        "跟紧",
        "接送",
        "陪同"
      ]);
    })
    .length;
}

function hasDismissalOpening(bodyText, handoff, rule) {
  const openingWindow = String(bodyText || "").trim().slice(0, 24);
  const salutation = String(handoff?.context_brief?.audience?.salutation || "").trim();
  if (rule?.useAudienceSalutation && salutation && openingWindow.includes(salutation)) {
    return true;
  }

  return includesAny(openingWindow, rule?.keywordsAny || []);
}

function hasDismissalSafetyClosure(bodyText, rule) {
  const closingWindow = String(bodyText || "").trim().slice(-28);
  return includesAny(closingWindow, rule?.keywordsAny || []);
}

function isWeeklyOrHolidayShapeLeakingIntoDismissal(text) {
  return includesAny(text, [
    "本周复盘",
    "这周回顾",
    "周末预警",
    "四大模块",
    "风险警示",
    "行为规范",
    "应急处置",
    "专题教育",
    "专题班会"
  ]);
}

function buildContractMatrixIssues({ draftCheckContract, handoff, text, submittedDraft, nextId }) {
  const matrix = draftCheckContract?.validationMatrix;
  if (!matrix) {
    return [];
  }

  const issues = [];
  const contextRoot = handoff || {};
  const productionReadinessPolicy = getProductionReadinessPolicy(handoff);
  const titleText = String(submittedDraft?.title || "").trim();
  const bodyText = String(submittedDraft?.body || "").trim();
  const totalCount = getWordCount(text);
  const lengthPolicy = handoff?.expression_preferences?.lengthPolicy || null;
  const sceneBundle = getSceneBundle(handoff);

  issues.push(
    ...detectMechanicalCanonicalCopy({ handoff, bodyText, nextId }),
    ...detectRuleCompressionSentence({ handoff, bodyText, nextId }),
    ...detectSceneSpeechAbsent({ handoff, bodyText, nextId }),
    ...detectTemplateFillStyle({ handoff, bodyText, nextId }),
    ...detectStudentOralImplicitParentFacing({ handoff, bodyText, nextId }),
    ...detectDismissalSceneMismatches({ handoff, bodyText, nextId }),
    ...detectTemplateFinisherArtifacts({ handoff, titleText, bodyText, nextId }),
    ...detectLightweightFirstDraftCandidateGuardrails({ handoff, submittedDraft, titleText, bodyText, nextId })
  );

  const shouldRunRule = (rule) => {
    if (!rule) {
      return false;
    }
    if (!rule.requiredWhenContextPath) {
      return true;
    }
    return Boolean(getContextValueByPath(contextRoot, rule.requiredWhenContextPath));
  };

  const pushIssue = (rule, extras = {}) => {
    issues.push(createIssue(
      nextId,
      rule.issueType,
      rule.severity || "P2",
      rule.summary,
      extras
    ));
  };

  if (matrix.titleFormat && shouldRunRule(matrix.titleFormat)) {
    const rule = matrix.titleFormat;
    if (!titleText || !includesAny(titleText, rule.keywordsAny || [])) {
      pushIssue(rule, { targetPath: "submitted_draft.title" });
    }
  }

  if (matrix.titleFormatStrict && shouldRunRule(matrix.titleFormatStrict)) {
    const rule = matrix.titleFormatStrict;
    const match = titleText.match(/^\{(.+)\}$/);
    const innerTitle = match ? String(match[1] || "").trim() : "";
    const titleValid = Boolean(match)
      && innerTitle.length > 0
      && (!Number.isFinite(rule.maxInnerLength) || innerTitle.length <= rule.maxInnerLength)
      && (!Array.isArray(rule.keywordsAny) || rule.keywordsAny.length === 0 || includesAny(innerTitle, rule.keywordsAny));
    if (!titleValid) {
      pushIssue(rule, {
        targetPath: "submitted_draft.title",
        titleText
      });
    }
  }

  if (matrix.themeCount && shouldRunRule(matrix.themeCount)) {
    const rule = matrix.themeCount;
    const plannedThemeCount = Number(handoff?.context_brief?.topic?.plannedThemeCount || 0);
    if (rule.minVisibleThemesFromPlan && plannedThemeCount > 1) {
      const visibleThemes = countVisibleThemesFromPlan(text, handoff, rule.themeKeywords || {});
      if (visibleThemes < plannedThemeCount) {
        pushIssue(rule, {
          visibleThemes,
          plannedThemeCount
        });
      }
    }
  }

  if (matrix.packkindScene && shouldRunRule(matrix.packkindScene)) {
    const packKind = handoff?.locked_core?.renderFrame?.ruleRuntimeMeta?.packRuntime?.packKind || null;
    if (packKind === "dismissal_1m" && isWeeklyOrHolidayShapeLeakingIntoDismissal(text)) {
      pushIssue(matrix.packkindScene, {
        packKind,
        reasonCode: "weekly_or_holiday_shape_leaked_into_dismissal"
      });
    }
  }

  if (matrix.singleSceneLimit && shouldRunRule(matrix.singleSceneLimit)) {
    const rule = matrix.singleSceneLimit;
    const maxVisibleThemes = Number(rule.maxVisibleThemes || 1);
    const visibleResult = countVisibleThemesFromKeywords(text, rule.themeKeywords || {});
    if (visibleResult.visibleCount > maxVisibleThemes) {
      pushIssue(rule, {
        visibleThemes: visibleResult.visibleCount,
        visibleThemeIds: visibleResult.visibleThemeIds,
        maxVisibleThemes
      });
    }
  }

  if (matrix.actionPointLimit && shouldRunRule(matrix.actionPointLimit)) {
    const rule = matrix.actionPointLimit;
    const generationPlan = handoff?.expression_preferences?.runtimeExecutionPlan?.generationPlan
      || handoff?.context_brief?.topic
      || {};
    const requestedLimit = rule.useRequestedActionPointCount
      ? Number(sceneBundle?.actionPointLimit || generationPlan.requestedActionPointCount || 0)
      : 0;
    const hardCap = Number(rule.hardCap || 0);
    const limit = Math.max(1, Math.min(
      hardCap > 0 ? hardCap : Number.POSITIVE_INFINITY,
      requestedLimit > 0 ? requestedLimit : (hardCap || 3)
    ));
    const normalizedLimit = Math.max(
      limit,
      Number(productionReadinessPolicy?.actionPointNormalizationPolicy?.minimumActionPointLimit || 0)
    );
    const actionPointCount = countActionPointCandidates(
      bodyText || text,
      productionReadinessPolicy?.actionPointNormalizationPolicy || null
    );
    if (actionPointCount > normalizedLimit) {
      pushIssue(rule, {
        actionPointCount,
        actionPointLimit: normalizedLimit
      });
    }
  }

  if (matrix.weeklyRecap && shouldRunRule(matrix.weeklyRecap)) {
    const rule = matrix.weeklyRecap;
    if (!includesAny(text, rule.keywordsAny || [])) {
      pushIssue(rule);
    }
  }

  if (matrix.homeSchoolReminder && shouldRunRule(matrix.homeSchoolReminder)) {
    const rule = matrix.homeSchoolReminder;
    if (!hasAllKeywordGroups(text, rule.keywordGroups || [])) {
      pushIssue(rule);
    }
  }

  if (matrix.holidayRequiredModules && shouldRunRule(matrix.holidayRequiredModules)) {
    const rule = matrix.holidayRequiredModules;
    const missingModules = (rule.moduleRules || [])
      .filter((moduleRule) => !hasAllKeywordGroups(text, moduleRule.keywordGroups || []))
      .map((moduleRule) => moduleRule.module)
      .filter(Boolean);
    if (missingModules.length > 0) {
      pushIssue(rule, {
        missingModules
      });
    }
  }

  if (matrix.localityVisibility && shouldRunRule(matrix.localityVisibility)) {
    const rule = matrix.localityVisibility;
    if (!includesAny(text, rule.keywordsAny || [])) {
      pushIssue(rule);
    }
  }

  if (matrix.weatherRole && shouldRunRule(matrix.weatherRole)) {
    const rule = matrix.weatherRole;
    const compiledWeatherRole = sceneBundle?.weatherRole?.role || null;
    const weatherRole = compiledWeatherRole === "primary_line" || compiledWeatherRole === "primary_or_core_enhancement"
      ? "primary"
      : (handoff?.context_brief?.dynamicFacts?.weatherRole || null);
    if (weatherRole === "primary" && !includesAny(text, rule.keywordsAny || [])) {
      pushIssue(rule);
    }
  }

  if (matrix.localityExpression && shouldRunRule(matrix.localityExpression)) {
    const rule = matrix.localityExpression;
    const hitPhrase = (rule.forbiddenPhrases || []).find((phrase) => phrase && text.includes(phrase));
    if (hitPhrase) {
      pushIssue(rule, {
        hitPhrase
      });
    }
  }

  if (matrix.audienceMode && shouldRunRule(matrix.audienceMode)) {
    const rule = matrix.audienceMode;
    const studentSignalOk = !Array.isArray(rule.studentFirstKeywordGroups)
      || rule.studentFirstKeywordGroups.length === 0
      || hasAllKeywordGroups(text, rule.studentFirstKeywordGroups);
    const parentSignalOk = !Array.isArray(rule.parentFollowupKeywordGroups)
      || rule.parentFollowupKeywordGroups.length === 0
      || hasAllKeywordGroups(text, rule.parentFollowupKeywordGroups);
    if (!studentSignalOk || !parentSignalOk) {
      pushIssue(rule, {
        studentSignalOk,
        parentSignalOk
      });
    }
  }

  if (matrix.toneFit && shouldRunRule(matrix.toneFit)) {
    const rule = matrix.toneFit;
    const hitPhrase = (rule.forbiddenPhrases || []).find((phrase) => phrase && text.includes(phrase));
    if (hitPhrase) {
      pushIssue(rule, {
        hitPhrase
      });
    }
  }

  if (matrix.parentGroupTone && shouldRunRule(matrix.parentGroupTone)) {
    const rule = matrix.parentGroupTone;
    const hasToneKeyword = includesAny(text, rule.keywordsAny || []);
    const hasForbidden = includesAny(text, rule.forbiddenPhrases || []);
    if (!hasToneKeyword || hasForbidden) {
      pushIssue(rule, {
        hasToneKeyword,
        hasForbidden
      });
    }
  }

  if (matrix.gradeFit && shouldRunRule(matrix.gradeFit)) {
    const rule = matrix.gradeFit;
    const audienceDepth = handoff?.context_brief?.audience?.gradeAudienceDepth || null;
    const gradeBand = handoff?.context_brief?.audience?.gradeConsumptionBand || null;
    const shouldEnforceLowGrade = audienceDepth === "low"
      || gradeBand === "primary_lower"
      || handoff?.request_meta?.scenario === "traffic_safety";
    if (shouldEnforceLowGrade && !includesAny(text, rule.keywordsAny || [])) {
      pushIssue(rule);
    }
  }

  if (matrix.actionBoundary && shouldRunRule(matrix.actionBoundary)) {
    const rule = matrix.actionBoundary;
    if (!hasAllKeywordGroups(text, rule.keywordGroups || [])) {
      pushIssue(rule);
    }
  }

  if (matrix.opening && shouldRunRule(matrix.opening)) {
    const rule = matrix.opening;
    if (!hasDismissalOpening(bodyText, handoff, rule)) {
      pushIssue(rule);
    }
  }

  if (matrix.scenarioBackground && shouldRunRule(matrix.scenarioBackground)) {
    const rule = matrix.scenarioBackground;
    if (!includesAny(bodyText, rule.keywordsAny || [])) {
      pushIssue(rule);
    }
  }

  if (matrix.actionPointDensity && shouldRunRule(matrix.actionPointDensity)) {
    const rule = matrix.actionPointDensity;
    const generationPlan = handoff?.expression_preferences?.runtimeExecutionPlan?.generationPlan
      || handoff?.context_brief?.topic
      || {};
    const requestedCount = rule.useRequestedActionPointCount
      ? Number(generationPlan.requestedActionPointCount || 0)
      : 0;
    const requiredCount = Math.max(
      Number(rule.minimumFloor || 0),
      requestedCount > 0 ? requestedCount : 0
    );
    const developedActionPoints = countDevelopedActionPoints(bodyText || text);
    if (developedActionPoints < Math.max(1, requiredCount)) {
      pushIssue(rule, {
        developedActionPoints,
        requiredActionPoints: Math.max(1, requiredCount)
      });
    }
  }

  if (matrix.safetyClosure && shouldRunRule(matrix.safetyClosure)) {
    const rule = matrix.safetyClosure;
    if (!hasDismissalSafetyClosure(bodyText, rule)) {
      pushIssue(rule);
    }
  }

  if (matrix.contentDensity && shouldRunRule(matrix.contentDensity)) {
    const rule = matrix.contentDensity;
    const minCount = Number(rule.minCount || 0);
    if (minCount > 0 && totalCount < minCount) {
      pushIssue(rule, {
        totalCount,
        minCount
      });
    }
  }

  if (matrix.lengthBudget && shouldRunRule(matrix.lengthBudget)) {
    const rule = matrix.lengthBudget;
    if (rule.useLengthPolicy && Number.isFinite(lengthPolicy?.hardCeiling) && totalCount > lengthPolicy.hardCeiling) {
      pushIssue(rule, {
        totalCount,
        hardCeiling: lengthPolicy.hardCeiling
      });
    }
  }

  if (matrix.forbidden && shouldRunRule(matrix.forbidden)) {
    const rule = matrix.forbidden;
    if (includesAny(text, rule.forbiddenPhrases || [])) {
      pushIssue(rule);
    }
  }

  const productionReadinessChecks = productionReadinessPolicy?.productionReadinessChecks || {};
  if (productionReadinessChecks.gradeTone) {
    const rule = productionReadinessChecks.gradeTone;
    const gradeBand = handoff?.context_brief?.audience?.gradeConsumptionBand || null;
    const keywordsAny = rule?.keywordsAnyByGradeBand?.[gradeBand] || [];
    if (keywordsAny.length > 0 && !includesAny(bodyText || text, keywordsAny)) {
      pushIssue(rule);
    }
  }

  if (productionReadinessChecks.audienceTone) {
    const rule = productionReadinessChecks.audienceTone;
    const hasKeyword = !Array.isArray(rule.keywordsAny)
      || rule.keywordsAny.length === 0
      || includesAny(bodyText || text, rule.keywordsAny);
    const hasForbidden = includesAny(bodyText || text, rule.forbiddenPhrases || []);
    if (!hasKeyword || hasForbidden) {
      pushIssue(rule, {
        hasKeyword,
        hasForbidden
      });
    }
  }

  if (matrix.strictImmutable && shouldRunRule(matrix.strictImmutable)) {
    const rule = matrix.strictImmutable;
    const strictImmutableKinds = new Set(draftCheckContract?.strictImmutableKinds || []);
    for (const segment of handoff?.locked_core?.immutableSegments || []) {
      if (!strictImmutableKinds.has(segment.kind)) {
        continue;
      }
      if (!text.includes(segment.content)) {
        pushIssue(rule, {
          linkedSegmentId: segment.segmentId,
          linkedSegmentKind: segment.kind
        });
      }
    }
  }

  if (!bodyText) {
    issues.push(createIssue(
      nextId,
      "dismissal_body_empty",
      "P0",
      "正文为空，无法进入后续交付判断。",
      { targetPath: "submitted_draft.body" }
    ));
  }

  return issues;
}

function runDraftCheck({
  request,
  handoffRecord,
  semanticAssistRunner = null,
  semanticAssistProfile = null
}) {
  const nextId = createIdFactory();

  if (!validateLockedSnapshot(request.locked_core_snapshot, handoffRecord.handoff)) {
    return {
      status: "needs_manual_review",
      issueCount: 0,
      issues: [],
      repairInstruction: null,
      semanticAssist: []
    };
  }

  const text = buildDraftText(request.submitted_draft);

  const issues = [];
  const semanticAssistDecisions = [];
  const compressionMode = handoffRecord.handoff.expression_preferences?.compressionMode || null;
  const targetWordLimit = handoffRecord.handoff.expression_preferences?.targetWordLimit
    || handoffRecord.handoff.expression_preferences?.wordLimit
    || 300;
  const packRuntime = getPackRuntime(handoffRecord.handoff);
  const draftCheckContract = getDraftCheckContract(handoffRecord.handoff);
  const strictImmutableKinds = new Set(draftCheckContract?.strictImmutableKinds || []);

  if (request.check_options.checkRequiredPoints) {
    for (const point of handoffRecord.handoff.locked_core.requiredPoints) {
      const semanticContractPoint = findContractPoint(draftCheckContract?.semanticRequired, point.pointId);
      const exactContractPoint = findContractPoint(draftCheckContract?.exactRequired, point.pointId);

      if (isPointCoveredByRule(point, text, handoffRecord.handoff)
        || isContractPointCovered(semanticContractPoint, text)
        || isContractPointCovered(exactContractPoint, text)
        || isCompiledTaskPointCoveredByCoreMeaning(point, text, handoffRecord.handoff)) {
        semanticAssistDecisions.push({
          requiredPointId: point.pointId,
          invoked: false,
          skipReason: isCompiledTaskPointCoveredByCoreMeaning(point, text, handoffRecord.handoff)
            ? "compiled_task_core_meaning_hit"
            : (semanticContractPoint || exactContractPoint ? "contract_hit" : "rule_hit"),
          semanticOutcome: semanticContractPoint || exactContractPoint || isCompiledTaskPointCoveredByCoreMeaning(point, text, handoffRecord.handoff)
            ? "semantic_assisted_pass"
            : "semantic_no_match"
        });
        continue;
      }

      const semanticDecision = evaluateSemanticAssistForPoint({
        point,
        text,
        handoff: handoffRecord.handoff,
        semanticAssistProfile,
        semanticAssistRunner
      });
      semanticAssistDecisions.push(semanticDecision);

      if (semanticDecision.semanticOutcome === "semantic_assisted_pass") {
        continue;
      }

      issues.push(
        createIssue(
          nextId,
          "missing_required_point",
          "P1",
          `缺少必含要点：${(semanticContractPoint || exactContractPoint)?.summary || point.pointKey || point.pointId}。`,
          {
            linkedPointId: point.pointId,
            semanticAssistOutcome: semanticDecision.semanticOutcome,
            semanticAssist: semanticDecision.invoked ? semanticDecision : null,
            repairHint: semanticDecision.semanticOutcome === "semantic_uncertain_repair_hint"
              ? semanticDecision.repairHint
              : null
          }
        )
      );
    }
  }

  if (request.check_options.checkFixedFacts) {
    for (const fact of handoffRecord.handoff.locked_core.fixedFacts) {
      if (fact.canonicalText && !text.includes(fact.canonicalText)) {
        issues.push(
          createIssue(
            nextId,
            "fact_drift",
            "P1",
            `缺少已锁定事实短语：${fact.canonicalText}。`,
            { linkedFactId: fact.factId }
          )
        );
      }
    }
  }

  if (request.check_options.checkProhibitedClaims) {
    for (const claim of handoffRecord.handoff.locked_core.prohibitedClaims) {
      const hints = PROHIBITED_CLAIM_HINTS[claim.claimId] || [];
      if (hints.length > 0 && includesAny(text, hints)) {
        issues.push(
          createIssue(
            nextId,
            "prohibited_claim",
            "P0",
            `出现禁止表达：${claim.claimKey || claim.claimId}。`
          )
        );
      }
    }
  }

  if (request.check_options.checkImmutableSegments) {
    for (const segment of handoffRecord.handoff.locked_core.immutableSegments) {
      if (draftCheckContract && !strictImmutableKinds.has(segment.kind)) {
        continue;
      }

      if (!text.includes(segment.content)) {
        issues.push(
          createIssue(
            nextId,
            "immutable_segment_changed",
            "P1",
            `锁定片段已被改写：${segment.kind}。`,
            {
              linkedSegmentId: segment.segmentId,
              linkedSegmentKind: segment.kind
            }
          )
        );
      }
    }
  }

  if (draftCheckContract) {
    issues.push(
      ...buildContractMatrixIssues({
        draftCheckContract,
        handoff: handoffRecord.handoff,
        text,
        submittedDraft: request.submitted_draft,
        nextId
      })
    );
  }

  if (request.check_options.checkDynamicFacts) {
    for (const timeFact of handoffRecord.prepareContext.timeFacts) {
      if (timeFact.freshnessStatus !== "verified_current" && includesAny(text, timeFact.overreachKeywords || [])) {
        issues.push(
          createIssue(
            nextId,
            "time_fact_overreach",
            "P0",
            `草稿越权使用了未核验的时间/预警结论：${timeFact.timeFactId}。`
          )
        );
      }
    }
  }

  if (request.check_options.checkWordLimit) {
    const wordLimit = handoffRecord.handoff.expression_preferences.wordLimit || 300;
    const lengthPolicy = handoffRecord.handoff.expression_preferences.lengthPolicy || null;
    const softCeiling = Number.isFinite(lengthPolicy?.softCeiling) ? lengthPolicy.softCeiling : null;
    const hardCeiling = Number.isFinite(lengthPolicy?.hardCeiling) ? lengthPolicy.hardCeiling : null;
    const checkCeiling = Number.isFinite(hardCeiling) ? hardCeiling : wordLimit;
    const textLength = getWordCount(text);

    if (Number.isFinite(softCeiling) && textLength > softCeiling && textLength <= checkCeiling) {
      issues.push(
        createIssue(
          nextId,
          "channel_soft_overlimit",
          "P3",
          `草稿长度已超过建议上限 ${softCeiling} 字，应进一步收紧表达。`,
          {
            wordLimit: checkCeiling,
            targetWordLimit,
            compressionMode,
            softCeiling,
            hardCeiling
          }
        )
      );
    }

    if (textLength > checkCeiling) {
      issues.push(
        createIssue(
          nextId,
          "channel_overlimit",
          "P2",
          `草稿长度超出当前渠道限制 ${checkCeiling} 字。`,
          {
            wordLimit: checkCeiling,
            targetWordLimit,
            compressionMode,
            softCeiling,
            hardCeiling
          }
        )
      );
    }
  }

  if (packRuntime?.packKind) {
    const packSignals = buildPackStructureSignals(packRuntime);

    if (packRuntime.packKind === "weekly_5m") {
      const hasRecap = includesAny(text, packSignals[0]?.keywords || []);
      const hasPreview = includesAny(text, packSignals[1]?.keywords || []);
      if (!hasRecap || !hasPreview) {
        issues.push(
          createIssue(
            nextId,
            "pack_structure_missing",
            "P1",
            "5分钟周度提醒必须同时体现复盘与前瞻。",
            {
              packKind: packRuntime.packKind,
              expectedStructure: packRuntime.requiredStructure || [],
              expectedSignals: packSignals.map((item) => item.label)
            }
          )
        );
      }
    }

    if (packRuntime.packKind === "holiday_30m") {
      const missingSignals = packSignals.filter((signal) => !isPackStructureSignalCovered(signal, text));
      if (missingSignals.length > 0) {
        issues.push(
          createIssue(
            nextId,
            "pack_structure_missing",
            "P1",
            `30分钟专题缺少结构信号：${missingSignals.map((item) => item.label).join("、")}。`,
            {
              packKind: packRuntime.packKind,
              expectedStructure: packRuntime.requiredStructure || [],
              expectedSignals: packSignals.map((item) => item.label)
            }
          )
        );
      }
    }
  }

  issues.push(
    ...runContentQualityCheck({
      handoff: handoffRecord.handoff,
      text,
      nextId,
      draftCheckContract
    })
  );

  const blockingIssues = issues.filter((item) => !NON_BLOCKING_ISSUE_TYPES.has(item.issueType));
  const status = blockingIssues.length > 0 ? "fail" : "pass";
  const repairInstruction = status === "fail"
    ? buildRepairInstruction({
        draftCheckRequest: request,
        issues: blockingIssues,
        handoffRecord,
        nextId
      })
    : null;

  return {
    status,
    issueCount: issues.length,
    issues,
    repairInstruction,
    semanticAssist: semanticAssistDecisions
  };
}

module.exports = {
  runDraftCheck
};
