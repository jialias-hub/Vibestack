const { RENDER_INPUT_SCHEMA_VERSION, RENDER_OUTPUT_SCHEMA_VERSION } = require("./contracts");
const {
  buildCanonicalFactText,
  buildShortChannelPlan,
  getCompressedRequiredPointText,
  isShortChannel
} = require("./short-channel-policy");
const {
  getActiveTemplateProvider,
  getActiveExpressionContract
} = require("./pack-execution-context");

function buildTemplateTrace(nextId, sourceId, targetPath, summary) {
  return {
    traceId: nextId("trace"),
    traceType: "template",
    sourceId,
    sourceModule: "template_resolver",
    targetPath,
    summary
  };
}

function titleForScenario(scenario) {
  if (scenario === "anti_drowning") {
    return "防溺水安全提醒";
  }

  if (scenario === "anti_bullying") {
    return "防欺凌安全提醒";
  }

  if (scenario === "traffic_safety") {
    return "交通安全提醒";
  }

  if (scenario === "extreme_weather_general_safety") {
    return "天气安全提醒";
  }

  if (scenario === "fire_emergency_safety") {
    return "消防安全提醒";
  }

  if (scenario === "food_safety") {
    return "食品安全提醒";
  }

  if (scenario === "holiday_travel_safety") {
    return "假期出行安全提醒";
  }

  if (scenario === "activity_sports_safety") {
    return "活动体育安全提醒";
  }

  return "学校安全提醒";
}

function audienceLabel(primaryGroup) {
  const labels = {
    student: "学生",
    parent: "家长",
    teacher: "教师",
    staff: "教职工"
  };

  return labels[primaryGroup] || primaryGroup || "对象";
}

function dedupeTraceRefs(traceRefs) {
  const unique = new Map();

  for (const traceRef of traceRefs) {
    if (traceRef && !unique.has(traceRef.traceId)) {
      unique.set(traceRef.traceId, traceRef);
    }
  }

  return Array.from(unique.values());
}

function buildRiskSummary(requiredPoints) {
  return requiredPoints.map((point, index) => `${index + 1}. ${point.instruction}`).join("\n");
}

function buildContactSummary(factBindings) {
  return factBindings
    .filter((item) => item.factType === "emergency_contact")
    .map((item) => `${item.value.label}：${item.value.phoneNumber}`)
    .join("；");
}

function buildPolicySummary(factBindings) {
  const selected = factBindings
    .filter((item) => item.factType === "regional_policy_anchor")
    .slice(0, 2);

  return {
    content: selected
      .map((item) => item.value.documentNumber ? `${item.value.policyTitle}（${item.value.documentNumber}）` : item.value.policyTitle)
      .join("；"),
    items: selected
  };
}

function buildTimeSummary(timeFacts) {
  return timeFacts
    .filter((item) => item.freshnessStatus === "verified_current")
    .map((item) => item.value.shortText || item.value.label || item.timeFactId)
    .join("；");
}

function buildShortActionText(channelType, requiredPoints) {
  const phrases = requiredPoints.map((point) => getCompressedRequiredPointText(point.pointKey, point.instruction));

  if (channelType === "poster_copy") {
    return phrases.join("；");
  }

  if (channelType === "broadcast") {
    const firstSentence = phrases.slice(0, 2).join("，");
    const secondSentence = phrases.slice(2).join("，");
    return [firstSentence, secondSentence].filter(Boolean).join("。");
  }

  return phrases.join("；");
}

function buildCompressedPointList(requiredPoints, limit = 3) {
  return (requiredPoints || [])
    .slice(0, limit)
    .map((point, index) => `${index + 1}. ${getCompressedRequiredPointText(point.pointKey, point.instruction)}`)
    .join("\n");
}

function formatSignalList(signals, separator = "、") {
  return (signals || []).filter(Boolean).join(separator);
}

function appendDistrictSignals(sections, sectionKind, suffix, traceRefs) {
  const target = sections.find((section) => section.kind === sectionKind);
  if (!target || !suffix) {
    return false;
  }

  if (!target.content.includes(suffix)) {
    target.content = `${target.content}${suffix}`;
  }
  target.traceRefs = dedupeTraceRefs([...(target.traceRefs || []), ...(traceRefs || [])]);
  return true;
}

function applyRegionalLayerToSections({ layerFactContext, nextId, sections, upstreamCityActive }) {
  if (
    !layerFactContext?.active
    || layerFactContext.trustedForRuntime === false
    || layerFactContext.participatesInGeneration === false
  ) {
    return sections;
  }

  const preferredSignals = (layerFactContext.preferredSignals || [])
    .filter((signal) => !(layerFactContext.avoidSignals || []).includes(signal));
  if (preferredSignals.length === 0) {
    return sections;
  }

  const layerTraceRefs = dedupeTraceRefs(layerFactContext.traceRefs || []);
  const nextSections = sections.map((section) => ({
    ...section,
    traceRefs: [...(section.traceRefs || [])]
  }));
  const layerLabel = layerFactContext.layerType === "city"
    ? `${layerFactContext.layerName || "城市"}共用`
    : `${layerFactContext.layerName || "区级"}补点`;
  const isDistrictOnlyMode = layerFactContext.layerType === "district" && !upstreamCityActive;

  if (layerFactContext.packKind === "dismissal_1m") {
    const visibleSignals = preferredSignals.slice(0, 2);
    const districtHint = isDistrictOnlyMode
      ? `放学加点：${formatSignalList(visibleSignals)}`
      : `${layerLabel}：${formatSignalList(visibleSignals)}`;
    const patched = appendDistrictSignals(nextSections, "risk_tip", `；${districtHint}`, layerTraceRefs);

    if (!patched) {
      nextSections.splice(1, 0, {
        sectionId: nextId("sec"),
        kind: "risk_tip",
        contentMode: "hybrid",
        content: districtHint,
        traceRefs: layerTraceRefs
      });
    }

    return nextSections;
  }

  if (layerFactContext.packKind === "weekly_5m") {
    appendDistrictSignals(
      nextSections,
      layerFactContext.layerType === "city" ? "next_window_preview" : "action_list",
      isDistrictOnlyMode
        ? `，并兼顾${formatSignalList(preferredSignals.slice(0, 2))}`
        : `；${layerLabel}：${formatSignalList(preferredSignals.slice(0, 2))}`,
      layerTraceRefs
    );
    return nextSections;
  }

  if (layerFactContext.packKind === "holiday_30m") {
    appendDistrictSignals(
      nextSections,
      "policy_anchor",
      isDistrictOnlyMode
        ? `；区级侧重：${formatSignalList(preferredSignals.slice(0, 3))}`
        : `；${layerLabel}：${formatSignalList(preferredSignals.slice(0, 3))}`,
      layerTraceRefs
    );
    return nextSections;
  }

  return nextSections;
}

function buildRegionalAwareSections({ factOutput, nextId, sections }) {
  const cityPatchedSections = applyRegionalLayerToSections({
    layerFactContext: factOutput.cityFactContext,
    nextId,
    sections,
    upstreamCityActive: false
  });

  return applyRegionalLayerToSections({
    layerFactContext: factOutput.districtFactContext,
    nextId,
    sections: cityPatchedSections,
    upstreamCityActive: Boolean(factOutput.cityFactContext?.active)
  });
}

function buildWeekly5mAntiBullyingSections(requiredPoints) {
  const notAcceptable = getCompressedRequiredPointText(
    "anti_bullying.not_acceptable",
    findRequiredPointText(requiredPoints, "anti_bullying.not_acceptable", "欺凌零容忍")
  );
  const staffIntervene = getCompressedRequiredPointText(
    "anti_bullying.staff_intervene_and_protect",
    findRequiredPointText(requiredPoints, "anti_bullying.staff_intervene_and_protect", "先制止、先保护、再报告")
  );
  const seekHelp = getCompressedRequiredPointText(
    "anti_bullying.seek_trusted_help",
    findRequiredPointText(requiredPoints, "anti_bullying.seek_trusted_help", "遇事立刻告诉老师或家长")
  );
  const noForwarding = getCompressedRequiredPointText(
    "anti_bullying.no_forwarding_humiliation",
    findRequiredPointText(requiredPoints, "anti_bullying.no_forwarding_humiliation", "不拍不传不围观")
  );
  const familyCoordination = getCompressedRequiredPointText(
    "shared.school_family_coordination",
    findRequiredPointText(requiredPoints, "shared.school_family_coordination", "老师家长一起提醒")
  );

  return {
    recap: `这周重点是：${notAcceptable}，${staffIntervene}`,
    preview: `接下来几天要继续提醒：${seekHelp}，${noForwarding}；也请家长一起配合`,
    action: "继续盯紧起哄排挤苗头"
  };
}

function buildWeekly5mTrafficSections(requiredPoints) {
  const crossing = getCompressedRequiredPointText(
    "traffic_safety.road_crossing_boundary",
    findRequiredPointText(requiredPoints, "traffic_safety.road_crossing_boundary", "过马路走斑马线，不抢行不横穿")
  );
  const noChasing = getCompressedRequiredPointText(
    "traffic_safety.no_chasing_on_route",
    findRequiredPointText(requiredPoints, "traffic_safety.no_chasing_on_route", "上下学路上不追跑打闹")
  );
  const blindSpot = getCompressedRequiredPointText(
    "traffic_safety.vehicle_blind_spot",
    findRequiredPointText(requiredPoints, "traffic_safety.vehicle_blind_spot", "远离电动车和机动车盲区")
  );
  const pickup = getCompressedRequiredPointText(
    "traffic_safety.pickup_route_order",
    findRequiredPointText(requiredPoints, "traffic_safety.pickup_route_order", "家长按约定地点接送")
  );

  return {
    recap: `这周路上还是重点提醒两件事：${crossing}，${noChasing}`,
    preview: `接下来几天和周末外出都要继续记住：${blindSpot}，${pickup}`,
    action: "校门口慢一点、按点接送、别追跑"
  };
}

function buildWeekly5mExtremeWeatherSections(requiredPoints) {
  const weatherCheck = getCompressedRequiredPointText(
    "extreme_weather_general_safety.check_weather_warning",
    findRequiredPointText(requiredPoints, "extreme_weather_general_safety.check_weather_warning", "出门前先看天气和预警")
  );
  const reduceOutdoor = getCompressedRequiredPointText(
    "extreme_weather_general_safety.reduce_risky_outdoor_activity",
    findRequiredPointText(requiredPoints, "extreme_weather_general_safety.reduce_risky_outdoor_activity", "天气恶劣时少在室外停留")
  );
  const commute = getCompressedRequiredPointText(
    "extreme_weather_general_safety.commute_adjustment",
    findRequiredPointText(requiredPoints, "extreme_weather_general_safety.commute_adjustment", "上下学路上慢一点，避开积水和低洼处")
  );
  const home = getCompressedRequiredPointText(
    "extreme_weather_general_safety.home_weather_safety",
    findRequiredPointText(requiredPoints, "extreme_weather_general_safety.home_weather_safety", "在家注意用电和防雷")
  );

  return {
    recap: `这周天气变化大，先记住：${weatherCheck}，${reduceOutdoor}`,
    preview: `接下来几天如果还有高温、雷雨或大风，继续做到：${commute}；回家后也别忘了${home}`,
    action: "天气一变先看预警，再决定出门和活动安排"
  };
}

function buildWeekly5mFireSections(requiredPoints) {
  const noPlay = getCompressedRequiredPointText(
    "fire_emergency_safety.no_play_with_fire",
    findRequiredPointText(requiredPoints, "fire_emergency_safety.no_play_with_fire", "不玩火，不乱碰插座和电器")
  );
  const electrical = getCompressedRequiredPointText(
    "fire_emergency_safety.electrical_device_boundary",
    findRequiredPointText(requiredPoints, "fire_emergency_safety.electrical_device_boundary", "教室和家里都别乱碰插座、电器和插线板")
  );
  const leaveFirst = getCompressedRequiredPointText(
    "fire_emergency_safety.leave_and_report_first",
    findRequiredPointText(requiredPoints, "fire_emergency_safety.leave_and_report_first", "闻到烟味或看到火情先离开，再告诉老师或家长")
  );
  const escape = getCompressedRequiredPointText(
    "fire_emergency_safety.basic_escape_boundary",
    findRequiredPointText(requiredPoints, "fire_emergency_safety.basic_escape_boundary", "逃生不折返、不乘电梯")
  );
  const familyCoordination = "回家后也请家长再提醒一次，家里一起看看插座、电器和火源";

  return {
    recap: `这周消防安全还是先记住两件事：${noPlay}，${electrical}`,
    preview: `接下来几天和周末继续提醒孩子：${leaveFirst}；${escape}；${familyCoordination}`,
    action: "先离开、快报告；逃生不折返、不乘电梯"
  };
}

function buildWeekly5mFoodSections(requiredPoints) {
  const noUnknown = getCompressedRequiredPointText(
    "food_safety.no_unknown_food",
    findRequiredPointText(requiredPoints, "food_safety.no_unknown_food", "不买三无和来源不明小零食")
  );
  const handHygiene = getCompressedRequiredPointText(
    "food_safety.hand_hygiene_before_eating",
    findRequiredPointText(requiredPoints, "food_safety.hand_hygiene_before_eating", "吃东西前先洗手")
  );
  const spoilage = getCompressedRequiredPointText(
    "food_safety.heat_spoilage_alert",
    findRequiredPointText(requiredPoints, "food_safety.heat_spoilage_alert", "天热别吃久放变质的食物")
  );
  const discomfort = getCompressedRequiredPointText(
    "food_safety.report_discomfort_and_seek_help",
    findRequiredPointText(requiredPoints, "food_safety.report_discomfort_and_seek_help", "吃完不舒服及时告诉老师或家长")
  );

  return {
    recap: `这周饮食安全重点还是这两件：${noUnknown}，${handHygiene}`,
    preview: `接下来几天气温高，继续提醒孩子：${spoilage}；${discomfort}`,
    action: "少买路边零食，先洗手再吃"
  };
}

function buildWeekly5mHomeSections(requiredPoints) {
  const highPlace = getCompressedRequiredPointText(
    "home_safety.high_place_boundary",
    findRequiredPointText(requiredPoints, "home_safety.high_place_boundary", "不靠阳台窗边玩耍，不攀爬高处")
  );
  const dangerousItems = getCompressedRequiredPointText(
    "home_safety.dangerous_items_boundary",
    findRequiredPointText(requiredPoints, "home_safety.dangerous_items_boundary", "刀具、药品、清洁剂不乱碰不乱尝")
  );
  const strangerDoor = getCompressedRequiredPointText(
    "home_safety.stranger_door_boundary",
    findRequiredPointText(requiredPoints, "home_safety.stranger_door_boundary", "独自在家不给陌生人开门")
  );
  const appliance = getCompressedRequiredPointText(
    "home_safety.appliance_boundary",
    findRequiredPointText(requiredPoints, "home_safety.appliance_boundary", "电器不会用先找家长，不乱按不乱拆")
  );

  return {
    recap: `这周在家里还是重点提醒这两件事：${highPlace}，${dangerousItems}`,
    preview: `接下来几天和周末继续提醒孩子：${strangerDoor}；${appliance}；回家后也请家长再提醒一次、一起看看家里的高处和危险物品`,
    action: "在家先守住高处、危险物品和不开门这几条边界"
  };
}

function buildHoliday30mInteractionText({ scenario, requiredPoints }) {
  const interactionLead = getCompressedRequiredPointText(
    "pack.1530.30m.interaction_block",
    findRequiredPointText(requiredPoints, "pack.1530.30m.interaction_block", "互动问答")
  );

  if (scenario === "anti_bullying") {
    return `${interactionLead}：可直接追问孩子“如果看到同学被起哄、排挤或推搡，该怎么办？”要答出不围观、不起哄，先离开现场，再告诉老师或家长。`;
  }

  return `${interactionLead}：可直接追问孩子“如果看到同伴靠近河塘或水坑，该怎么办？”要答出先劝离、再呼救找大人，不盲目施救。`;
}

function buildHoliday30mFamilyText({ scenario, requiredPoints }) {
  const familyLead = getCompressedRequiredPointText(
    "pack.1530.30m.family_coordination",
    findRequiredPointText(requiredPoints, "pack.1530.30m.family_coordination", "家校协同")
  );

  if (scenario === "anti_bullying") {
    return `${familyLead}：老师提醒和家长配合要同向发力，假期里继续关注孩子交往状态和情绪变化。`;
  }

  return `${familyLead}：老师提醒和家长看护要同向发力，假期里继续盯紧孩子行踪。`;
}

function buildDismissal1mActionText({ scenario, requiredPoints }) {
  if (scenario === "anti_bullying") {
    const boundaryLead = getCompressedRequiredPointText(
      "anti_bullying.not_acceptable",
      findRequiredPointText(requiredPoints, "anti_bullying.not_acceptable", "欺凌零容忍")
    );
    const helpLead = getCompressedRequiredPointText(
      "anti_bullying.seek_trusted_help",
      findRequiredPointText(requiredPoints, "anti_bullying.seek_trusted_help", "遇到情况先离开，立刻告诉老师或家长")
    );
    return `${boundaryLead}；别围观、别起哄、别推搡；${helpLead}`;
  }

  if (scenario === "traffic_safety") {
    const crossing = getCompressedRequiredPointText(
      "traffic_safety.road_crossing_boundary",
      findRequiredPointText(requiredPoints, "traffic_safety.road_crossing_boundary", "过马路走斑马线，不抢行不横穿")
    );
    const pickup = getCompressedRequiredPointText(
      "traffic_safety.pickup_route_order",
      findRequiredPointText(requiredPoints, "traffic_safety.pickup_route_order", "家长按约定地点接送")
    );
    return `${crossing}；${pickup}`;
  }

  if (scenario === "extreme_weather_general_safety") {
    const weatherCheck = getCompressedRequiredPointText(
      "extreme_weather_general_safety.check_weather_warning",
      findRequiredPointText(requiredPoints, "extreme_weather_general_safety.check_weather_warning", "出门前先看天气和预警")
    );
    const commute = getCompressedRequiredPointText(
      "extreme_weather_general_safety.commute_adjustment",
      findRequiredPointText(requiredPoints, "extreme_weather_general_safety.commute_adjustment", "上下学路上慢一点，避开积水和低洼处")
    );
    return `${weatherCheck}；${commute}`;
  }

  if (scenario === "fire_emergency_safety") {
    const noPlay = getCompressedRequiredPointText(
      "fire_emergency_safety.no_play_with_fire",
      findRequiredPointText(requiredPoints, "fire_emergency_safety.no_play_with_fire", "不玩火，不乱碰插座和电器")
    );
    const leaveFirst = getCompressedRequiredPointText(
      "fire_emergency_safety.leave_and_report_first",
      findRequiredPointText(requiredPoints, "fire_emergency_safety.leave_and_report_first", "闻到烟味或看到火情先离开，再告诉老师或家长")
    );
    return `${noPlay}；${leaveFirst}`;
  }

  if (scenario === "food_safety") {
    const noUnknown = getCompressedRequiredPointText(
      "food_safety.no_unknown_food",
      findRequiredPointText(requiredPoints, "food_safety.no_unknown_food", "不买三无和来源不明小零食")
    );
    const spoilage = getCompressedRequiredPointText(
      "food_safety.heat_spoilage_alert",
      findRequiredPointText(requiredPoints, "food_safety.heat_spoilage_alert", "天热别吃久放变质的食物")
    );
    return `${noUnknown}；${spoilage}`;
  }

  if (scenario === "home_safety") {
    const highPlace = getCompressedRequiredPointText(
      "home_safety.high_place_boundary",
      findRequiredPointText(requiredPoints, "home_safety.high_place_boundary", "不靠阳台窗边玩耍，不攀爬高处")
    );
    const dangerousItems = getCompressedRequiredPointText(
      "home_safety.dangerous_items_boundary",
      findRequiredPointText(requiredPoints, "home_safety.dangerous_items_boundary", "刀具、药品、清洁剂不乱碰不乱尝")
    );
    const strangerDoor = getCompressedRequiredPointText(
      "home_safety.stranger_door_boundary",
      findRequiredPointText(requiredPoints, "home_safety.stranger_door_boundary", "独自在家不给陌生人开门")
    );
    const appliance = getCompressedRequiredPointText(
      "home_safety.appliance_boundary",
      findRequiredPointText(requiredPoints, "home_safety.appliance_boundary", "电器不会用先找家长，不乱按不乱拆")
    );
    const followUps = [];
    const hasHolidayPreLeaveEducation = requiredPoints.some(
      (point) => point.pointKey === "shared.holiday_pre_leave_education"
    );
    const hasSchoolFamilyCoordination = requiredPoints.some(
      (point) => point.pointKey === "shared.school_family_coordination"
    );

    if (hasHolidayPreLeaveEducation) {
      followUps.push(
        getCompressedRequiredPointText(
          "shared.holiday_pre_leave_education",
          findRequiredPointText(requiredPoints, "shared.holiday_pre_leave_education", "放假前讲安全")
        )
      );
    }

    if (hasSchoolFamilyCoordination) {
      followUps.push(
        getCompressedRequiredPointText(
          "shared.school_family_coordination",
          findRequiredPointText(requiredPoints, "shared.school_family_coordination", "回家后也请家长再提醒一次")
        )
      );
    }

    return `${highPlace}；${dangerousItems}；${strangerDoor}；${appliance}${followUps.length > 0 ? `；${followUps.join("；")}` : ""}`;
  }

  const noPrivateWater = getCompressedRequiredPointText(
    "anti_drowning.no_private_water",
    findRequiredPointText(requiredPoints, "anti_drowning.no_private_water", "不私自下水")
  );
  const seekHelpFirst = getCompressedRequiredPointText(
    "anti_drowning.seek_help_first",
    findRequiredPointText(requiredPoints, "anti_drowning.seek_help_first", "有人落水先呼救找大人，不盲目施救")
  );
  return `远离河塘水坑等危险水域，${noPrivateWater}；${seekHelpFirst}`;
}

function getTemplateSectionKinds(packKind, fallbackKinds) {
  const contract = getActiveExpressionContract().contracts?.[packKind];
  const templateSectionKinds = contract?.templateSectionKinds;
  return Array.isArray(templateSectionKinds) && templateSectionKinds.length > 0
    ? templateSectionKinds
    : fallbackKinds;
}

function findRequiredPoint(requiredPoints, pointKey) {
  return (requiredPoints || []).find((point) => point.pointKey === pointKey) || null;
}

function findRequiredPointText(requiredPoints, pointKey, fallbackText) {
  const point = findRequiredPoint(requiredPoints, pointKey);
  return point?.instruction || fallbackText || pointKey;
}

function buildPack1530TemplateSections({
  extension,
  ruleOutput,
  factOutput,
  nextId,
  titleText,
  titleTrace,
  riskTraceRefs,
  policyTraceRefs,
  timeTraceRefs
}) {
  const packRuntime = extension.policyContext.packRuntime || {};
  const sections = [];
  const expectedSectionKinds = new Set(getTemplateSectionKinds(packRuntime.packKind, [
    "title",
    "action_list"
  ]));
  const pushSection = (kind, contentMode, content, traceRefs, sourceId, summary) => {
    if (!content || !expectedSectionKinds.has(kind)) {
      return;
    }

    sections.push({
      sectionId: nextId("sec"),
      kind,
      contentMode,
      content,
      traceRefs: traceRefs && traceRefs.length > 0
        ? traceRefs
        : [buildTemplateTrace(nextId, sourceId, `renderPayload.sections[${sections.length}]`, summary)]
    });
  };

  pushSection("title", "template_slot", titleText, [titleTrace], "tpl_pack_1530_title", "1530 Pack 标题装配");

  if (packRuntime.packKind === "dismissal_1m") {
    const timeSummary = buildTimeSummary(factOutput.timeFacts || []);
    if (timeSummary) {
      pushSection(
        "risk_tip",
        "fact_slot",
        `当前提示：${timeSummary}`,
        dedupeTraceRefs(timeTraceRefs),
        "tpl_pack_1530_1m_risk_tip",
        "1530 1分钟风险提示装配"
      );
    }

    pushSection(
      "action_list",
      "hybrid",
      buildDismissal1mActionText({
        scenario: extension.scenario.primary,
        requiredPoints: ruleOutput.requiredPoints
      }),
      dedupeTraceRefs(riskTraceRefs),
      "tpl_pack_1530_1m_action",
      "1530 1分钟单块正文装配"
    );
  } else if (packRuntime.packKind === "weekly_5m") {
    const scenario = extension.scenario.primary;
    let weeklySections = null;

    if (scenario === "anti_bullying") {
      weeklySections = buildWeekly5mAntiBullyingSections(ruleOutput.requiredPoints);
    } else if (scenario === "traffic_safety") {
      weeklySections = buildWeekly5mTrafficSections(ruleOutput.requiredPoints);
    } else if (scenario === "extreme_weather_general_safety") {
      weeklySections = buildWeekly5mExtremeWeatherSections(ruleOutput.requiredPoints);
    } else if (scenario === "fire_emergency_safety") {
      weeklySections = buildWeekly5mFireSections(ruleOutput.requiredPoints);
    } else if (scenario === "food_safety") {
      weeklySections = buildWeekly5mFoodSections(ruleOutput.requiredPoints);
    } else if (scenario === "home_safety") {
      weeklySections = buildWeekly5mHomeSections(ruleOutput.requiredPoints);
    }

    pushSection(
      "weekly_recap",
      "hybrid",
      weeklySections
        ? weeklySections.recap
        : `${getCompressedRequiredPointText(
            "pack.1530.5m.weekly_recap",
            findRequiredPointText(ruleOutput.requiredPoints, "pack.1530.5m.weekly_recap", "这周要特别提醒")
          )}：${buildShortActionText(
            extension.channel.type,
            ruleOutput.requiredPoints.filter((point) => !String(point.pointKey || "").startsWith("pack.1530.5m.")).slice(0, 2)
          )}`,
      dedupeTraceRefs(riskTraceRefs),
      "tpl_pack_1530_5m_recap",
      "1530 5分钟周度复盘装配"
    );
    pushSection(
      "next_window_preview",
      "hybrid",
      weeklySections
        ? weeklySections.preview
        : `${getCompressedRequiredPointText(
            "pack.1530.5m.next_window_preview",
            findRequiredPointText(ruleOutput.requiredPoints, "pack.1530.5m.next_window_preview", "接下来几天要继续提醒")
          )}：${getCompressedRequiredPointText(
            ruleOutput.requiredPoints.find((point) => !String(point.pointKey || "").startsWith("pack.1530.5m.") && !String(point.pointKey || "").startsWith("shared."))?.pointKey,
            ruleOutput.requiredPoints.find((point) => !String(point.pointKey || "").startsWith("pack.1530.5m.") && !String(point.pointKey || "").startsWith("shared."))?.instruction
          ) || "延续重点提醒"}，也请家长一起提醒`,
      dedupeTraceRefs(riskTraceRefs),
      "tpl_pack_1530_5m_preview",
      "1530 5分钟前瞻装配"
    );
    pushSection(
      "action_list",
      "hybrid",
      weeklySections
        ? weeklySections.action
        : buildShortActionText(
            extension.channel.type,
            ruleOutput.requiredPoints.filter((point) => !String(point.pointKey || "").startsWith("pack.1530.5m.")).slice(0, 3)
          ),
      dedupeTraceRefs(riskTraceRefs),
      "tpl_pack_1530_5m_action",
      "1530 5分钟重点控制装配"
    );
  } else if (packRuntime.packKind === "holiday_30m") {
    const scenario = extension.scenario.primary;
    const isAntiBullying = scenario === "anti_bullying";
    const policySummary = buildPolicySummary(factOutput.factBindings);
    const seasonalOverlayPoint = ruleOutput.requiredPoints.find(
      (point) => point.pointKey === "anti_drowning.seasonal_high_risk_overlay"
    );
    const seasonalOverlayText = seasonalOverlayPoint
      ? getCompressedRequiredPointText(seasonalOverlayPoint.pointKey, seasonalOverlayPoint.instruction)
      : null;
    const topicPoints = ruleOutput.requiredPoints.filter(
      (point) => !String(point.pointKey || "").startsWith("pack.1530.30m.")
        && point.pointKey !== "anti_drowning.seasonal_high_risk_overlay"
    );

    pushSection(
      "policy_anchor",
      "hybrid",
      policySummary.content
        ? `政策依据：${policySummary.content}`
        : findRequiredPointText(ruleOutput.requiredPoints, "pack.1530.30m.policy_anchor", "补入可追溯的政策依据锚点。"),
      dedupeTraceRefs(policyTraceRefs),
      "tpl_pack_1530_30m_policy",
      "1530 30分钟政策锚点装配"
    );
    pushSection(
      "topic_explanation",
      "hybrid",
      topicPoints.length > 0
        ? `${getCompressedRequiredPointText(
            "pack.1530.30m.topic_explanation",
            findRequiredPointText(ruleOutput.requiredPoints, "pack.1530.30m.topic_explanation", "课堂讲解")
          )}：${seasonalOverlayText && !isAntiBullying ? `先提醒${seasonalOverlayText}；` : ""}重点讲清${buildCompressedPointList(topicPoints, 3).replace(/\n/g, "；")}${scenario === "anti_drowning" ? "；并反复强调不私自下水、遇人落水先呼救找大人，不盲目施救" : "；再把不围观、不起哄、不推搡，遇到情况先离开、立刻告诉老师或家长，不拍摄、不传播、不围观讲清楚"}`
        : "课堂讲解：围绕当前主题展开专题说明，重点讲清风险边界和应对动作。",
      dedupeTraceRefs(riskTraceRefs),
      "tpl_pack_1530_30m_topic",
      "1530 30分钟专题讲解装配"
    );
    pushSection(
      "interaction_block",
      "hybrid",
      buildHoliday30mInteractionText({
        scenario,
        requiredPoints: ruleOutput.requiredPoints
      }),
      dedupeTraceRefs(riskTraceRefs),
      "tpl_pack_1530_30m_interaction",
      "1530 30分钟互动结构装配"
    );
    pushSection(
      "family_coordination",
      "hybrid",
      buildHoliday30mFamilyText({
        scenario,
        requiredPoints: ruleOutput.requiredPoints
      }),
      dedupeTraceRefs(riskTraceRefs),
      "tpl_pack_1530_30m_family",
      "1530 30分钟家校协同装配"
    );
    pushSection(
      "record_requirement",
      "hybrid",
      `${getCompressedRequiredPointText(
        "pack.1530.30m.record_requirement",
        findRequiredPointText(ruleOutput.requiredPoints, "pack.1530.30m.record_requirement", "台账留痕")
      )}：请家长完成班级群回复或回执确认，配合学校做好台账留痕。`,
      dedupeTraceRefs(riskTraceRefs),
      "tpl_pack_1530_30m_record",
      "1530 30分钟台账留痕装配"
    );
  }

  return sections;
}

function buildShortTemplateSections({
  extension,
  ruleOutput,
  factOutput,
  nextId,
  titleText,
  titleTrace,
  riskTraceRefs,
  contactTraceRefs,
  timeTraceRefs
}) {
  const shortChannelPlan = buildShortChannelPlan({
    channelType: extension.channel.type,
    lengthBudget: extension.channel.lengthBudget,
    scenario: extension.scenario.primary,
    requiredPoints: ruleOutput.requiredPoints,
    factBindings: factOutput.factBindings,
    timeFacts: factOutput.timeFacts || [],
    titleText
  });
  const sections = [];
  const pushSection = (kind, contentMode, content, traceRefs, sourceId, summary) => {
    if (!content) {
      return;
    }

    sections.push({
      sectionId: nextId("sec"),
      kind,
      contentMode,
      content,
      traceRefs: traceRefs && traceRefs.length > 0
        ? traceRefs
        : [buildTemplateTrace(nextId, sourceId, `renderPayload.sections[${sections.length}]`, summary)]
    });
  };

  if (shortChannelPlan.immutableKinds.includes("title")) {
    pushSection("title", "template_slot", titleText, [titleTrace], "tpl_short_title", "短渠道标题装配");
  }

  if (shortChannelPlan.riskTipText) {
    pushSection(
      "risk_tip",
      "fact_slot",
      shortChannelPlan.riskTipText,
      dedupeTraceRefs(timeTraceRefs),
      "tpl_short_risk_tip",
      "短渠道风险提示装配"
    );
  }

  pushSection(
    "action_list",
    "hybrid",
    buildShortActionText(extension.channel.type, ruleOutput.requiredPoints),
    dedupeTraceRefs(riskTraceRefs),
    "tpl_short_action_list",
    "短渠道动作骨架装配"
  );

  const selectedContactText = shortChannelPlan.selectedFixedFactIds
    .map((factBindingId) => factOutput.factBindings.find((item) => item.factBindingId === factBindingId))
    .map((binding) => buildCanonicalFactText(binding))
    .filter(Boolean)
    .join("；");

  if (selectedContactText) {
    pushSection(
      "contact_block",
      "fact_slot",
      selectedContactText,
      dedupeTraceRefs(
        factOutput.factBindings
          .filter((item) => shortChannelPlan.selectedFixedFactIds.includes(item.factBindingId))
          .map((item) => item.traceRef)
      ),
      "tpl_short_contact",
      "短渠道主求助事实装配"
    );
  }

  return {
    sections,
    shortChannelPlan
  };
}

function resolveTemplate({
  sessionId,
  extension,
  ruleOutput,
  factOutput,
  nextId,
  clarificationOpen
}) {
  const input = {
    schemaVersion: RENDER_INPUT_SCHEMA_VERSION,
    sessionId,
    scenario: extension.scenario,
    audience: extension.audience,
    channel: extension.channel,
    requiredPoints: ruleOutput.requiredPoints,
    prohibitedClaims: ruleOutput.prohibitedClaims,
    factBindings: factOutput.factBindings,
    clarificationOpen
  };

  if (clarificationOpen) {
    return {
      input,
      output: {
        schemaVersion: RENDER_OUTPUT_SCHEMA_VERSION,
        sessionId,
        renderable: false,
        channel: {
          type: extension.channel.type
        },
        sections: [],
        compliance: {
          requiredPointsCovered: [],
          prohibitedClaimsAvoided: true
        }
      }
    };
  }

  const titleTrace = buildTemplateTrace(nextId, "tpl_minimal_title", "renderPayload.sections[0]", "模板标题装配");
  const riskTraceRefs = ruleOutput.requiredPoints.flatMap((item) => item.traceRefs || []);
  const contactTraceRefs = factOutput.factBindings
    .filter((item) => item.factType === "emergency_contact")
    .map((item) => item.traceRef);
  const policyTraceRefs = factOutput.factBindings
    .filter((item) => item.factType === "regional_policy_anchor")
    .map((item) => item.traceRef);
  const timeTraceRefs = (factOutput.timeFacts || [])
    .filter((item) => item.freshnessStatus === "verified_current")
    .map((item) => item.traceRef);
  const titleText = titleForScenario(extension.scenario.primary);
  const packRuntime = extension.policyContext.packRuntime || null;

  if (packRuntime?.packKind) {
    const templateProvider = getActiveTemplateProvider();
    const packSections = typeof templateProvider?.buildPackSections === "function"
      ? templateProvider.buildPackSections({
        extension,
        ruleOutput,
        factOutput,
        nextId,
        titleText,
        titleTrace,
        riskTraceRefs,
        policyTraceRefs,
        timeTraceRefs
      }, {
        buildTemplateTrace,
        dedupeTraceRefs,
        buildPolicySummary,
        buildTimeSummary,
        buildShortActionText,
        buildCompressedPointList,
        getCompressedRequiredPointText,
        findRequiredPointText
      })
      : null;
    const sections = buildRegionalAwareSections({
      factOutput,
      nextId,
      sections: packSections || buildPack1530TemplateSections({
        extension,
        ruleOutput,
        factOutput,
        nextId,
        titleText,
        titleTrace,
        riskTraceRefs,
        policyTraceRefs,
        timeTraceRefs
      })
    });

    return {
      input,
      output: {
        schemaVersion: RENDER_OUTPUT_SCHEMA_VERSION,
        sessionId,
        renderable: true,
        channel: {
          type: extension.channel.type
        },
        sections,
        compliance: {
          requiredPointsCovered: ruleOutput.requiredPoints.map((item) => item.pointKey),
          prohibitedClaimsAvoided: true
        }
      }
    };
  }

  if (isShortChannel(extension.channel)) {
    const shortTemplate = buildShortTemplateSections({
      extension,
      ruleOutput,
      factOutput,
      nextId,
      titleText,
      titleTrace,
      riskTraceRefs,
      contactTraceRefs,
      timeTraceRefs
    });

    return {
      input,
      output: {
        schemaVersion: RENDER_OUTPUT_SCHEMA_VERSION,
        sessionId,
        renderable: true,
        channel: {
          type: extension.channel.type
        },
        sections: shortTemplate.sections,
        shortChannelPolicy: {
          enabled: true,
          compressionMode: shortTemplate.shortChannelPlan.compressionMode,
          targetWordLimit: shortTemplate.shortChannelPlan.targetWordLimit,
          immutableKinds: shortTemplate.shortChannelPlan.immutableKinds,
          selectedFixedFactIds: shortTemplate.shortChannelPlan.selectedFixedFactIds,
          traceOnlyFactIds: shortTemplate.shortChannelPlan.traceOnlyFactIds
        },
        compliance: {
          requiredPointsCovered: ruleOutput.requiredPoints.map((item) => item.pointKey),
          prohibitedClaimsAvoided: true
        }
      }
    };
  }

  const sections = [
    {
      sectionId: nextId("sec"),
      kind: "title",
      contentMode: "template_slot",
      content: titleText,
      traceRefs: [titleTrace]
    },
    {
      sectionId: nextId("sec"),
      kind: "opening",
      contentMode: "template_slot",
      content: `面向${audienceLabel(extension.audience.primaryGroup)}的${titleForScenario(extension.scenario.primary)}结构化载荷已准备，可进入下游单稿生成。`,
      traceRefs: [buildTemplateTrace(nextId, "tpl_minimal_opening", "renderPayload.sections[1]", "模板开场装配")]
    },
    {
      sectionId: nextId("sec"),
      kind: "action_list",
      contentMode: "hybrid",
      content: buildRiskSummary(ruleOutput.requiredPoints),
      traceRefs: dedupeTraceRefs(riskTraceRefs)
    }
  ];

  const contactSummary = buildContactSummary(factOutput.factBindings);
  if (contactSummary) {
    sections.push({
      sectionId: nextId("sec"),
      kind: "contact_block",
      contentMode: "fact_slot",
      content: `公开应急求助路径：${contactSummary}`,
      traceRefs: dedupeTraceRefs(contactTraceRefs)
    });
  }

  const policySummary = buildPolicySummary(factOutput.factBindings);
  if (policySummary.content) {
    sections.push({
      sectionId: nextId("sec"),
      kind: "closing",
      contentMode: "hybrid",
      content: `政策锚点参考：${policySummary.content}`,
      traceRefs: dedupeTraceRefs(policySummary.items.map((item) => item.traceRef))
    });
  }

  const timeSummary = buildTimeSummary(factOutput.timeFacts || []);
  if (timeSummary) {
    sections.splice(2, 0, {
      sectionId: nextId("sec"),
      kind: "risk_tip",
      contentMode: "fact_slot",
      content: `当前时间事实提示：${timeSummary}`,
      traceRefs: dedupeTraceRefs(timeTraceRefs)
    });
  }

  return {
    input,
    output: {
      schemaVersion: RENDER_OUTPUT_SCHEMA_VERSION,
      sessionId,
      renderable: true,
      channel: {
        type: extension.channel.type
      },
      sections,
      compliance: {
        requiredPointsCovered: ruleOutput.requiredPoints.map((item) => item.pointKey),
        prohibitedClaimsAvoided: true
      }
    }
  };
}

module.exports = {
  resolveTemplate
};
