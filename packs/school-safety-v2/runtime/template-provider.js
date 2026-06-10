"use strict";

const fs = require("node:fs");
const path = require("node:path");

const {
  getActiveExpressionContract,
  getActivePackProfile
} = require("../../../modules/tr/pack-execution-context");
const {
  selectAudienceScopedArray
} = require("./audience-material-policy");

const BUSINESS_PROMPT_ASSET_SCHEMA_VERSION = "school_safety_business_prompt_asset_v1";
const businessPromptAssetCache = new Map();

function getBusinessPromptAssetRefs(promptConfig = null) {
  return promptConfig?.businessPromptAssets
    || getActivePackProfile().trAuthoringPrompt?.businessPromptAssets
    || {};
}

function resolveBusinessPromptAssetPath(packKind, promptConfig = null) {
  const refs = getBusinessPromptAssetRefs(promptConfig);
  const assetRef = refs?.[packKind] || null;

  if (!assetRef) {
    throw new Error(`缺少 ${packKind} 的业务原 Prompt 资产引用`);
  }

  return path.resolve(__dirname, "..", assetRef);
}

function getBusinessPromptAsset(packKind, promptConfig = null, options = {}) {
  const assetPath = resolveBusinessPromptAssetPath(packKind, promptConfig);

  if (!fs.existsSync(assetPath)) {
    throw new Error(`业务原 Prompt 资产不存在：${packKind} -> ${assetPath}`);
  }

  if (!businessPromptAssetCache.has(assetPath)) {
    const parsed = JSON.parse(fs.readFileSync(assetPath, "utf8"));
    if (parsed?.schemaVersion !== BUSINESS_PROMPT_ASSET_SCHEMA_VERSION) {
      throw new Error(`业务原 Prompt 资产 schemaVersion 非法：${assetPath}`);
    }
    businessPromptAssetCache.set(assetPath, {
      ...parsed,
      assetPath
    });
  }

  const cachedAsset = businessPromptAssetCache.get(assetPath);

  return {
    ...cachedAsset,
    promptLines: selectAudienceScopedArray(
      cachedAsset.promptLines,
      cachedAsset.promptLinesByAudienceMode,
      options.audienceMode
    )
  };
}

function getTemplateSectionKinds(packKind, fallbackKinds) {
  const contract = getActiveExpressionContract().contracts?.[packKind];
  const templateSectionKinds = contract?.templateSectionKinds;
  return Array.isArray(templateSectionKinds) && templateSectionKinds.length > 0
    ? templateSectionKinds
    : fallbackKinds;
}

function buildLocalityGuidanceText(extension, packKind) {
  const factors = Array.isArray(extension?.requestContext?.localityBaseline?.factors)
    ? extension.requestContext.localityBaseline.factors
    : [];
  const factorMap = {
    urban_order: {
      dismissal_1m: "校门口和路口都慢一点，接送时别挤别抢",
      weekly_5m: "校门口、路口和接送时都慢一点，别让孩子在门口追跑",
      holiday_30m: "外出和返校接送都先约好地点，校门口和路口不抢不挤"
    },
    pickup_congestion: {
      dismissal_1m: "接送时按约定地点等候，不在门口追跑扎堆",
      weekly_5m: "接送高峰时按约定地点等候，不在门口追跑扎堆",
      holiday_30m: "假前接送和外出集合都先约好地点，不在门口追跑扎堆"
    },
    road_crossing: {
      dismissal_1m: "路口和过街时先看清再走，别为了赶时间抢一步",
      weekly_5m: "接下来几天过路口和过街都要慢一点、先看清再走",
      holiday_30m: "假前外出和返校路上都先看清再走，不为了赶时间抢一步"
    },
    waterside_activity: {
      dismissal_1m: "雨后积水边和临水处都别靠近、别围观",
      weekly_5m: "这几天临水处和积水边都别靠近、别围观",
      holiday_30m: "假前外出时遇到临水处和积水边，先绕开、别围观"
    },
    crowd_flow: {
      dismissal_1m: "人多处跟紧大人，不往前挤不逆行乱跑",
      weekly_5m: "周末外出时人多处跟紧大人，不往前挤不逆行乱跑",
      holiday_30m: "假前外出和返程时人多处跟紧家长，不往前挤不逆行乱跑"
    },
    guardian_gap: {
      dismissal_1m: "放学后先按约定路线走，家长尽量提前接应",
      weekly_5m: "放学后先按约定路线走，家长尽量提前接应或约好到家报平安",
      holiday_30m: "假前出门和返程都先约好路线与联系人，孩子不单独绕路"
    }
  };

  for (const factor of factors) {
    const mapping = factorMap[factor];
    if (mapping) {
      return mapping[packKind] || mapping.weekly_5m || null;
    }
  }

  return null;
}

function readCompiledGenerationTaskPlan(extension) {
  return extension?.requestContext?.compiledGenerationTaskPlan
    || extension?.requestContext?.packRuntime?.compiledRequestContext?.compiledGenerationTaskPlan
    || null;
}

function getThemeScopedSharedRepairContract(extension, pointId) {
  const compiledGenerationTaskPlan = readCompiledGenerationTaskPlan(extension);
  return compiledGenerationTaskPlan?.themeScopedSharedRepairContracts?.[pointId] || null;
}

function canAppendDismissalSharedPoint(extension, pointId) {
  return Boolean(getThemeScopedSharedRepairContract(extension, pointId));
}

function allowFoodHeatWeatherModifier(extension) {
  const compiledGenerationTaskPlan = readCompiledGenerationTaskPlan(extension);
  return Boolean(compiledGenerationTaskPlan?.foodSafetyWeatherAdmission?.heatSpoilageAlert?.weatherModifierAllowed);
}

function resolveFoodHeatSpoilageText(requiredPoints, helpers, extension) {
  const pointEntry = (requiredPoints || []).find((item) => item?.pointKey === "food_safety.heat_spoilage_alert") || null;
  const instruction = pointEntry?.instruction || null;
  const fallbackText = allowFoodHeatWeatherModifier(extension)
    ? "高温天气下注意食物变质风险"
    : "不吃久放、过期或变质的食物";
  return helpers.getCompressedRequiredPointText(
    "food_safety.heat_spoilage_alert",
    instruction || fallbackText
  );
}

function resolveDismissalSharedPointText(requiredPoints, helpers, extension, pointId) {
  const contract = getThemeScopedSharedRepairContract(extension, pointId);
  if (!contract) {
    return null;
  }
  const compiledContractText = contract.renderText || contract.summary || contract.repairInstruction || null;
  if (contract.semanticIntent && !compiledContractText) {
    return null;
  }
  return helpers.getCompressedRequiredPointText(
    pointId,
    compiledContractText
  );
}

function buildWeekly5mAntiBullyingSections(requiredPoints, helpers) {
  const notAcceptable = helpers.getCompressedRequiredPointText(
    "anti_bullying.not_acceptable",
    helpers.findRequiredPointText(requiredPoints, "anti_bullying.not_acceptable", "欺凌零容忍")
  );
  const staffIntervene = helpers.getCompressedRequiredPointText(
    "anti_bullying.staff_intervene_and_protect",
    helpers.findRequiredPointText(requiredPoints, "anti_bullying.staff_intervene_and_protect", "先制止、先保护、再报告")
  );
  const seekHelp = helpers.getCompressedRequiredPointText(
    "anti_bullying.seek_trusted_help",
    helpers.findRequiredPointText(requiredPoints, "anti_bullying.seek_trusted_help", "遇事立刻告诉老师或家长")
  );
  const noForwarding = helpers.getCompressedRequiredPointText(
    "anti_bullying.no_forwarding_humiliation",
    helpers.findRequiredPointText(requiredPoints, "anti_bullying.no_forwarding_humiliation", "不拍不传不围观")
  );
  return {
    recap: `这周重点还是要提醒孩子：${notAcceptable}，${staffIntervene}`,
    preview: `接下来几天和周末都要继续提醒：${seekHelp}，${noForwarding}；回家后也请家长再问一句、再提醒一句`,
    action: "继续盯紧起哄排挤苗头"
  };
}

function buildWeekly5mTrafficSections(requiredPoints, helpers) {
  const crossing = helpers.getCompressedRequiredPointText(
    "traffic_safety.road_crossing_boundary",
    helpers.findRequiredPointText(requiredPoints, "traffic_safety.road_crossing_boundary", "过马路走斑马线，不抢行不横穿")
  );
  const noChasing = helpers.getCompressedRequiredPointText(
    "traffic_safety.no_chasing_on_route",
    helpers.findRequiredPointText(requiredPoints, "traffic_safety.no_chasing_on_route", "上下学路上不追跑打闹")
  );
  const blindSpot = helpers.getCompressedRequiredPointText(
    "traffic_safety.vehicle_blind_spot",
    helpers.findRequiredPointText(requiredPoints, "traffic_safety.vehicle_blind_spot", "远离电动车和机动车盲区")
  );
  const pickup = helpers.getCompressedRequiredPointText(
    "traffic_safety.pickup_route_order",
    helpers.findRequiredPointText(requiredPoints, "traffic_safety.pickup_route_order", "家长按约定地点接送")
  );

  return {
    recap: `这周路上还是重点提醒两件事：${crossing}，${noChasing}`,
    preview: `接下来几天和周末外出都要继续记住：${blindSpot}，${pickup}`,
    action: "校门口慢一点、按点接送、别追跑"
  };
}

function buildWeekly5mExtremeWeatherSections(requiredPoints, helpers, extension) {
  const weatherCheck = helpers.getCompressedRequiredPointText(
    "extreme_weather_general_safety.check_weather_warning",
    helpers.findRequiredPointText(requiredPoints, "extreme_weather_general_safety.check_weather_warning", "出门前先看天气和预警")
  );
  const reduceOutdoor = helpers.getCompressedRequiredPointText(
    "extreme_weather_general_safety.reduce_risky_outdoor_activity",
    helpers.findRequiredPointText(requiredPoints, "extreme_weather_general_safety.reduce_risky_outdoor_activity", "天气恶劣时少在室外停留")
  );
  const commute = helpers.getCompressedRequiredPointText(
    "extreme_weather_general_safety.commute_adjustment",
    helpers.findRequiredPointText(requiredPoints, "extreme_weather_general_safety.commute_adjustment", "上下学路上慢一点，避开积水和低洼处")
  );
  const home = helpers.getCompressedRequiredPointText(
    "extreme_weather_general_safety.home_weather_safety",
    helpers.findRequiredPointText(requiredPoints, "extreme_weather_general_safety.home_weather_safety", "在家注意用电和防雷")
  );
  const localityGuidance = buildLocalityGuidanceText(extension, "weekly_5m");

  return {
    recap: `这周天气变化大，先记住：${weatherCheck}，${reduceOutdoor}`,
    preview: `接下来几天如果还有高温、雷雨或大风，继续做到：${commute}；回家后也别忘了${home}${localityGuidance ? `；${localityGuidance}` : ""}；天气一变先调整出行和活动安排`,
    action: localityGuidance
      ? `天气一变先看预警，再决定出门和活动安排；${localityGuidance}`
      : "天气一变先看预警，再决定出门和活动安排；把关键要求记牢更重要"
  };
}

function buildWeekly5mFireSections(requiredPoints, helpers) {
  const noPlay = helpers.getCompressedRequiredPointText(
    "fire_emergency_safety.no_play_with_fire",
    helpers.findRequiredPointText(requiredPoints, "fire_emergency_safety.no_play_with_fire", "不玩火，不乱碰插座和电器")
  );
  const electrical = helpers.getCompressedRequiredPointText(
    "fire_emergency_safety.electrical_device_boundary",
    helpers.findRequiredPointText(requiredPoints, "fire_emergency_safety.electrical_device_boundary", "教室和家里都别乱碰插座、电器和插线板")
  );
  const leaveFirst = helpers.getCompressedRequiredPointText(
    "fire_emergency_safety.leave_and_report_first",
    helpers.findRequiredPointText(requiredPoints, "fire_emergency_safety.leave_and_report_first", "闻到烟味或看到火情先离开，再告诉老师或家长")
  );
  const escape = helpers.getCompressedRequiredPointText(
    "fire_emergency_safety.basic_escape_boundary",
    helpers.findRequiredPointText(requiredPoints, "fire_emergency_safety.basic_escape_boundary", "逃生不折返、不乘电梯")
  );
  const familyCoordination = "回家后也请家长再提醒一次，家里一起看看插座、电器和火源";

  return {
    recap: `这周消防安全还是先记住两件事：${noPlay}，${electrical}`,
    preview: `接下来几天和周末继续提醒孩子：${leaveFirst}；${escape}；${familyCoordination}`,
    action: "先离开、快报告；逃生不折返、不乘电梯"
  };
}

function buildWeekly5mFoodSections(requiredPoints, helpers) {
  const noUnknown = helpers.getCompressedRequiredPointText(
    "food_safety.no_unknown_food",
    helpers.findRequiredPointText(requiredPoints, "food_safety.no_unknown_food", "不买三无和来源不明小零食")
  );
  const handHygiene = helpers.getCompressedRequiredPointText(
    "food_safety.hand_hygiene_before_eating",
    helpers.findRequiredPointText(requiredPoints, "food_safety.hand_hygiene_before_eating", "吃东西前先洗手")
  );
  const spoilage = helpers.getCompressedRequiredPointText(
    "food_safety.heat_spoilage_alert",
    helpers.findRequiredPointText(requiredPoints, "food_safety.heat_spoilage_alert", "不吃久放、过期或变质的食物")
  );
  const discomfort = helpers.getCompressedRequiredPointText(
    "food_safety.report_discomfort_and_seek_help",
    helpers.findRequiredPointText(requiredPoints, "food_safety.report_discomfort_and_seek_help", "吃完不舒服及时告诉老师或家长")
  );

  return {
    recap: `这周饮食安全重点还是这两件：${noUnknown}，${handHygiene}`,
    preview: `接下来几天继续提醒孩子：${spoilage}；${discomfort}`,
    action: "少买路边零食，先洗手再吃"
  };
}

function buildWeekly5mAntiDrugSections(requiredPoints, helpers) {
  const rejectUnknown = helpers.getCompressedRequiredPointText(
    "anti_drug_safety.reject_unknown_food_drink_and_items",
    helpers.findRequiredPointText(requiredPoints, "anti_drug_safety.reject_unknown_food_drink_and_items", "陌生人递来的零食、饮料、药片和电子烟都不能拿也不能碰")
  );
  const refuseLure = helpers.getCompressedRequiredPointText(
    "anti_drug_safety.refuse_peer_or_stranger_lure",
    helpers.findRequiredPointText(requiredPoints, "anti_drug_safety.refuse_peer_or_stranger_lure", "有人怂恿你尝一口、带一下、替他保管一下，直接拒绝")
  );
  const reportFast = helpers.getCompressedRequiredPointText(
    "anti_drug_safety.report_suspicious_items_and_inducement",
    helpers.findRequiredPointText(requiredPoints, "anti_drug_safety.report_suspicious_items_and_inducement", "看到可疑物品、听到奇怪诱导，马上告诉老师或家长")
  );

  return {
    recap: `这周禁毒提醒先抓住两件事：${rejectUnknown}，${refuseLure}`,
    preview: `接下来几天继续和孩子强调：${reportFast}；拿不准的东西不替人拿、不替人藏`,
    action: "先拒绝、快报告，不替人试也不替人拿"
  };
}

function buildWeekly5mHomeSections(requiredPoints, helpers) {
  const highPlace = helpers.getCompressedRequiredPointText(
    "home_safety.high_place_boundary",
    helpers.findRequiredPointText(requiredPoints, "home_safety.high_place_boundary", "不靠阳台窗边玩耍，不攀爬高处，也不往楼下抛物")
  );
  const dangerousItems = helpers.getCompressedRequiredPointText(
    "home_safety.dangerous_items_boundary",
    helpers.findRequiredPointText(requiredPoints, "home_safety.dangerous_items_boundary", "刀具、药品、清洁剂不乱碰不乱尝，用不明白的东西先别动")
  );
  const strangerDoor = helpers.getCompressedRequiredPointText(
    "home_safety.stranger_door_boundary",
    helpers.findRequiredPointText(requiredPoints, "home_safety.stranger_door_boundary", "独自在家，陌生人敲门先不开门，也不说自己一个人在家")
  );
  const appliance = helpers.getCompressedRequiredPointText(
    "home_safety.appliance_boundary",
    helpers.findRequiredPointText(requiredPoints, "home_safety.appliance_boundary", "电器和插座不乱试，湿手不碰开关电源，不乱按不乱拆")
  );

  return {
    recap: `这周在家里还是重点提醒这两件事：${highPlace}，${dangerousItems}`,
    preview: `接下来几天继续守住：${strangerDoor}；${appliance}；拿不准先停下，再找老师、家长或其他可信大人求助`,
    action: "在家先守住高处、危险物品、门口和电器这几条要求"
  };
}

function buildWeekly5mHolidayTravelSections(requiredPoints, helpers) {
  const guardianship = helpers.getCompressedRequiredPointText(
    "holiday_travel_safety.travel_guardianship",
    helpers.findRequiredPointText(requiredPoints, "holiday_travel_safety.travel_guardianship", "假期出行孩子不离视线，提前约定集合点和联系人")
  );
  const routeOrder = helpers.getCompressedRequiredPointText(
    "holiday_travel_safety.route_order_boundary",
    helpers.findRequiredPointText(requiredPoints, "holiday_travel_safety.route_order_boundary", "外出途中不乱跑不脱队，上下车按顺序")
  );
  const weatherRoute = helpers.getCompressedRequiredPointText(
    "holiday_travel_safety.weather_and_route_check",
    helpers.findRequiredPointText(requiredPoints, "holiday_travel_safety.weather_and_route_check", "出门前先看天气、路线和预警提示")
  );
  const highRiskPlace = helpers.getCompressedRequiredPointText(
    "holiday_travel_safety.high_risk_place_boundary",
    helpers.findRequiredPointText(requiredPoints, "holiday_travel_safety.high_risk_place_boundary", "景区、水边、拥挤点不逗留不冒险")
  );

  return {
    recap: `假前这周先把出行要求讲清：${guardianship}，${routeOrder}`,
    preview: `接下来周末和假期外出前继续提醒：${weatherRoute}；${highRiskPlace}；回家后也请家长再把集合点、路线和看护要求说清楚`,
    action: "先约定、再出门；人多水边慢一点，不乱跑不冒险"
  };
}

function buildWeekly5mActivitySportsSections(requiredPoints, helpers) {
  const noPush = helpers.getCompressedRequiredPointText(
    "activity_sports_safety.no_push_and_crowd_boundary",
    helpers.findRequiredPointText(requiredPoints, "activity_sports_safety.no_push_and_crowd_boundary", "课间和集体活动不推挤、不猛冲、不起哄")
  );
  const equipment = helpers.getCompressedRequiredPointText(
    "activity_sports_safety.equipment_use_boundary",
    helpers.findRequiredPointText(requiredPoints, "activity_sports_safety.equipment_use_boundary", "器材按老师要求使用，不乱抢不逞强")
  );
  const sportsOrder = helpers.getCompressedRequiredPointText(
    "activity_sports_safety.sports_order_boundary",
    helpers.findRequiredPointText(requiredPoints, "activity_sports_safety.sports_order_boundary", "体育课和集体活动按顺序、听指令")
  );
  const weatherAdjust = helpers.getCompressedRequiredPointText(
    "activity_sports_safety.weather_activity_adjustment",
    helpers.findRequiredPointText(requiredPoints, "activity_sports_safety.weather_activity_adjustment", "天热、雨天、地滑时减少危险活动")
  );

  return {
    recap: `这周课间和活动里先守住两条：${noPush}，${equipment}`,
    preview: `接下来几天继续提醒孩子：${sportsOrder}；${weatherAdjust}；回家后也请家长问一句，活动前先想想今天适不适合跑跳和上器材`,
    action: "先听指令、再上器材；人多和天不好时都别硬冲"
  };
}

function buildHoliday30mWeatherTopicText(requiredPoints, helpers, extension) {
  const weatherCheck = helpers.getCompressedRequiredPointText(
    "extreme_weather_general_safety.check_weather_warning",
    helpers.findRequiredPointText(requiredPoints, "extreme_weather_general_safety.check_weather_warning", "出门前先看天气和预警")
  );
  const reduceOutdoor = helpers.getCompressedRequiredPointText(
    "extreme_weather_general_safety.reduce_risky_outdoor_activity",
    helpers.findRequiredPointText(requiredPoints, "extreme_weather_general_safety.reduce_risky_outdoor_activity", "雷雨暴雨大风时减少户外逗留")
  );
  const commute = helpers.getCompressedRequiredPointText(
    "extreme_weather_general_safety.commute_adjustment",
    helpers.findRequiredPointText(requiredPoints, "extreme_weather_general_safety.commute_adjustment", "上下学路上慢一点，避开积水和低洼处")
  );
  const homeSafety = helpers.getCompressedRequiredPointText(
    "extreme_weather_general_safety.home_weather_safety",
    helpers.findRequiredPointText(requiredPoints, "extreme_weather_general_safety.home_weather_safety", "在家注意用电和防雷")
  );
  const localityGuidance = buildLocalityGuidanceText(extension, "holiday_30m");

  return `课堂讲解：先把这几天天气变化和为什么要调整安排讲清，再重点说${weatherCheck}；${reduceOutdoor}；${commute}；${homeSafety}${localityGuidance ? `；也顺手提醒家长${localityGuidance}` : ""}。`;
}

function buildHoliday30mInteractionText({ scenario, helpers, requiredPoints }) {
  const interactionLead = helpers.getCompressedRequiredPointText(
    "pack.1530.30m.interaction_block",
    helpers.findRequiredPointText(requiredPoints, "pack.1530.30m.interaction_block", "互动问答")
  );

  if (scenario === "anti_bullying") {
    return `${interactionLead}：可直接追问孩子“如果看到同学被起哄、排挤或推搡，该怎么办？”要答出不围观、不起哄，先离开现场，再告诉老师或家长。`;
  }

  if (scenario === "holiday_travel_safety") {
    return `${interactionLead}：可直接追问孩子“如果在景区、水边或车站和家人走散了，或者前面人多又挤，该怎么办？”要答出先停下、找约定地点和大人，不往危险边缘挤，不自己乱跑。`;
  }

  if (scenario === "extreme_weather_general_safety") {
    return `${interactionLead}：可直接追问孩子“如果出门前看到雷雨大风预警，或者路上已经有积水，该怎么办？”要答出先停一停、先到安全处，再告诉家长或老师，不往积水、树下和临时搭建物旁边凑。`;
  }

  return `${interactionLead}：可直接追问孩子“如果看到同伴靠近河塘或水坑，该怎么办？”要答出先劝离、再呼救找大人，不盲目施救。`;
}

function buildHoliday30mClosingText({ scenario, helpers, requiredPoints }) {
  const closingLead = helpers.getCompressedRequiredPointText(
    "pack.1530.30m.closing",
    helpers.findRequiredPointText(requiredPoints, "pack.1530.30m.closing", "整体收束")
  );

  if (scenario === "anti_bullying") {
    return `${closingLead}：把不欺负、不旁观、遇到情况先离开再求助这几条真正记住，假期里也把交往分寸守住。`;
  }

  if (scenario === "holiday_travel_safety") {
    return `${closingLead}：外出前把路线、集合点和联系人记清，路上不冒险、不掉队，平安比赶时间更重要。`;
  }

  if (scenario === "extreme_weather_general_safety") {
    return `${closingLead}：遇到预警、积水、雷雨大风这些情况先停一步，先到安全处，再决定怎么走、怎么做。`;
  }

  return `${closingLead}：把刚才这些风险点和应对动作记住，假期里遇到情况先冷静、先判断、再求助。`;
}

function buildDismissal1mActionText({ scenario, requiredPoints, helpers, extension }) {
  if (scenario === "anti_bullying") {
    const boundaryLead = helpers.getCompressedRequiredPointText(
      "anti_bullying.not_acceptable",
      helpers.findRequiredPointText(requiredPoints, "anti_bullying.not_acceptable", "欺凌零容忍")
    );
    const helpLead = helpers.getCompressedRequiredPointText(
      "anti_bullying.seek_trusted_help",
      helpers.findRequiredPointText(requiredPoints, "anti_bullying.seek_trusted_help", "遇到情况先离开，立刻告诉老师或家长")
    );
    return `${boundaryLead}；别围观、别起哄、别推搡；${helpLead}`;
  }

  if (scenario === "traffic_safety") {
    const crossing = helpers.getCompressedRequiredPointText(
      "traffic_safety.road_crossing_boundary",
      helpers.findRequiredPointText(requiredPoints, "traffic_safety.road_crossing_boundary", "过马路走斑马线，不抢行不横穿")
    );
    const pickup = helpers.getCompressedRequiredPointText(
      "traffic_safety.pickup_route_order",
      helpers.findRequiredPointText(requiredPoints, "traffic_safety.pickup_route_order", "家长按约定地点接送")
    );
    return `${crossing}；${pickup}`;
  }

  if (scenario === "extreme_weather_general_safety") {
    const weatherCheck = helpers.getCompressedRequiredPointText(
      "extreme_weather_general_safety.check_weather_warning",
      helpers.findRequiredPointText(requiredPoints, "extreme_weather_general_safety.check_weather_warning", "出门前先看天气和预警")
    );
    const commute = helpers.getCompressedRequiredPointText(
      "extreme_weather_general_safety.commute_adjustment",
      helpers.findRequiredPointText(requiredPoints, "extreme_weather_general_safety.commute_adjustment", "上下学路上慢一点，避开积水和低洼处")
    );
    const localityGuidance = buildLocalityGuidanceText(extension, "dismissal_1m");
    return `${weatherCheck}；${commute}${localityGuidance ? `；${localityGuidance}` : ""}；回家后也请家长再提醒一句，天气一变先调整接送和到家安排`;
  }

  if (scenario === "fire_emergency_safety") {
    const noPlay = helpers.getCompressedRequiredPointText(
      "fire_emergency_safety.no_play_with_fire",
      helpers.findRequiredPointText(requiredPoints, "fire_emergency_safety.no_play_with_fire", "不玩火，不乱碰插座和电器")
    );
    const leaveFirst = helpers.getCompressedRequiredPointText(
      "fire_emergency_safety.leave_and_report_first",
      helpers.findRequiredPointText(requiredPoints, "fire_emergency_safety.leave_and_report_first", "闻到烟味或看到火情先离开，再告诉老师或家长")
    );
    return `${noPlay}；${leaveFirst}`;
  }

  if (scenario === "anti_drug_safety") {
    const rejectUnknown = helpers.getCompressedRequiredPointText(
      "anti_drug_safety.reject_unknown_food_drink_and_items",
      helpers.findRequiredPointText(requiredPoints, "anti_drug_safety.reject_unknown_food_drink_and_items", "陌生人递来的零食、饮料、药片和电子烟都不能拿也不能碰")
    );
    const refuseLure = helpers.getCompressedRequiredPointText(
      "anti_drug_safety.refuse_peer_or_stranger_lure",
      helpers.findRequiredPointText(requiredPoints, "anti_drug_safety.refuse_peer_or_stranger_lure", "有人怂恿你尝一口、带一下、替他保管一下，直接拒绝")
    );
    const reportFast = helpers.getCompressedRequiredPointText(
      "anti_drug_safety.report_suspicious_items_and_inducement",
      helpers.findRequiredPointText(requiredPoints, "anti_drug_safety.report_suspicious_items_and_inducement", "看到可疑物品、听到奇怪诱导，马上告诉老师或家长")
    );
    return `${rejectUnknown}；${refuseLure}；${reportFast}`;
  }

  if (scenario === "food_safety") {
    const noUnknown = helpers.getCompressedRequiredPointText(
      "food_safety.no_unknown_food",
      helpers.findRequiredPointText(requiredPoints, "food_safety.no_unknown_food", "不买三无和来源不明小零食")
    );
    const spoilage = resolveFoodHeatSpoilageText(requiredPoints, helpers, extension);
    return `${noUnknown}；${spoilage}`;
  }

  if (scenario === "home_safety") {
    const highPlace = helpers.getCompressedRequiredPointText(
      "home_safety.high_place_boundary",
      helpers.findRequiredPointText(requiredPoints, "home_safety.high_place_boundary", "不靠阳台窗边玩耍，不攀爬高处，也不往楼下抛物")
    );
    const dangerousItems = helpers.getCompressedRequiredPointText(
      "home_safety.dangerous_items_boundary",
      helpers.findRequiredPointText(requiredPoints, "home_safety.dangerous_items_boundary", "刀具、药品、清洁剂不乱碰不乱尝，用不明白的东西先别动")
    );
    const strangerDoor = helpers.getCompressedRequiredPointText(
      "home_safety.stranger_door_boundary",
      helpers.findRequiredPointText(requiredPoints, "home_safety.stranger_door_boundary", "独自在家，陌生人敲门先不开门，也不说自己一个人在家")
    );
    const appliance = helpers.getCompressedRequiredPointText(
      "home_safety.appliance_boundary",
      helpers.findRequiredPointText(requiredPoints, "home_safety.appliance_boundary", "电器和插座不乱试，湿手不碰开关电源，不乱按不乱拆")
    );
    const followUps = [];
    const hasHolidayPreLeaveEducation = requiredPoints.some(
      (point) => point.pointKey === "shared.holiday_pre_leave_education"
    );
    const hasSchoolFamilyCoordination = requiredPoints.some(
      (point) => point.pointKey === "shared.school_family_coordination"
    );

    if (hasHolidayPreLeaveEducation && canAppendDismissalSharedPoint(extension, "shared.holiday_pre_leave_education")) {
      const followUpText = resolveDismissalSharedPointText(
        requiredPoints,
        helpers,
        extension,
        "shared.holiday_pre_leave_education"
      );
      if (followUpText) {
        followUps.push(followUpText);
      }
    }

    if (hasSchoolFamilyCoordination && canAppendDismissalSharedPoint(extension, "shared.school_family_coordination")) {
      const followUpText = resolveDismissalSharedPointText(
        requiredPoints,
        helpers,
        extension,
        "shared.school_family_coordination"
      );
      if (followUpText) {
        followUps.push(followUpText);
      }
    }

    return `${highPlace}；${dangerousItems}；${strangerDoor}；${appliance}${followUps.length > 0 ? `；${followUps.join("；")}` : ""}`;
  }

  if (scenario === "activity_sports_safety") {
    const noPush = helpers.getCompressedRequiredPointText(
      "activity_sports_safety.no_push_and_crowd_boundary",
      helpers.findRequiredPointText(requiredPoints, "activity_sports_safety.no_push_and_crowd_boundary", "课间和集体活动不推挤、不猛冲、不起哄")
    );
    const equipment = helpers.getCompressedRequiredPointText(
      "activity_sports_safety.equipment_use_boundary",
      helpers.findRequiredPointText(requiredPoints, "activity_sports_safety.equipment_use_boundary", "器材按老师要求使用，不乱抢不逞强")
    );
    const sportsOrder = helpers.getCompressedRequiredPointText(
      "activity_sports_safety.sports_order_boundary",
      helpers.findRequiredPointText(requiredPoints, "activity_sports_safety.sports_order_boundary", "体育课和集体活动按顺序、听指令")
    );
    const weatherAdjust = helpers.getCompressedRequiredPointText(
      "activity_sports_safety.weather_activity_adjustment",
      helpers.findRequiredPointText(requiredPoints, "activity_sports_safety.weather_activity_adjustment", "天热、雨天、地滑时减少危险活动")
    );
    const followUps = [];
    const hasHolidayPreLeaveEducation = requiredPoints.some(
      (point) => point.pointKey === "shared.holiday_pre_leave_education"
    );
    const hasSchoolFamilyCoordination = requiredPoints.some(
      (point) => point.pointKey === "shared.school_family_coordination"
    );

    if (hasHolidayPreLeaveEducation && canAppendDismissalSharedPoint(extension, "shared.holiday_pre_leave_education")) {
      const followUpText = resolveDismissalSharedPointText(
        requiredPoints,
        helpers,
        extension,
        "shared.holiday_pre_leave_education"
      );
      if (followUpText) {
        followUps.push(followUpText);
      }
    }

    if (hasSchoolFamilyCoordination && canAppendDismissalSharedPoint(extension, "shared.school_family_coordination")) {
      const followUpText = resolveDismissalSharedPointText(
        requiredPoints,
        helpers,
        extension,
        "shared.school_family_coordination"
      );
      if (followUpText) {
        followUps.push(followUpText);
      }
    }

    return `${noPush}；${equipment}；${sportsOrder}；${weatherAdjust}${followUps.length > 0 ? `；${followUps.join("；")}` : ""}`;
  }

  const noPrivateWater = helpers.getCompressedRequiredPointText(
    "anti_drowning.no_private_water",
    helpers.findRequiredPointText(requiredPoints, "anti_drowning.no_private_water", "不私自下水")
  );
  const seekHelpFirst = helpers.getCompressedRequiredPointText(
    "anti_drowning.seek_help_first",
    helpers.findRequiredPointText(requiredPoints, "anti_drowning.seek_help_first", "有人落水先呼救找大人，不盲目施救")
  );
  return `远离河塘水坑等危险水域，${noPrivateWater}；${seekHelpFirst}`;
}

function buildPackSections(params, helpers) {
  const {
    extension,
    ruleOutput,
    factOutput,
    nextId,
    titleText,
    titleTrace,
    riskTraceRefs,
    policyTraceRefs,
    timeTraceRefs
  } = params;
  const packRuntime = extension.policyContext.packRuntime || {};

  if (packRuntime.packFamily !== "1530" || !packRuntime.packKind) {
    return null;
  }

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
        : [helpers.buildTemplateTrace(nextId, sourceId, `renderPayload.sections[${sections.length}]`, summary)]
    });
  };

  pushSection("title", "template_slot", titleText, [titleTrace], "tpl_pack_1530_title", "1530 Pack 标题装配");

  if (packRuntime.packKind === "dismissal_1m") {
    const timeSummary = helpers.buildTimeSummary(factOutput.timeFacts || []);
    if (timeSummary) {
      pushSection(
        "risk_tip",
        "fact_slot",
        `当前提示：${timeSummary}`,
        helpers.dedupeTraceRefs(timeTraceRefs),
        "tpl_pack_1530_1m_risk_tip",
        "1530 1分钟风险提示装配"
      );
    }

    pushSection(
      "action_list",
      "hybrid",
      buildDismissal1mActionText({
        scenario: extension.scenario.primary,
        requiredPoints: ruleOutput.requiredPoints,
        helpers,
        extension
      }),
      helpers.dedupeTraceRefs(riskTraceRefs),
      "tpl_pack_1530_1m_action",
      "1530 1分钟单块正文装配"
    );

    return sections;
  }

  if (packRuntime.packKind === "weekly_5m") {
    const scenario = extension.scenario.primary;
    let weeklySections = null;

    if (scenario === "anti_bullying") {
      weeklySections = buildWeekly5mAntiBullyingSections(ruleOutput.requiredPoints, helpers);
    } else if (scenario === "traffic_safety") {
      weeklySections = buildWeekly5mTrafficSections(ruleOutput.requiredPoints, helpers);
    } else if (scenario === "extreme_weather_general_safety") {
      weeklySections = buildWeekly5mExtremeWeatherSections(ruleOutput.requiredPoints, helpers, extension);
    } else if (scenario === "fire_emergency_safety") {
      weeklySections = buildWeekly5mFireSections(ruleOutput.requiredPoints, helpers);
    } else if (scenario === "anti_drug_safety") {
      weeklySections = buildWeekly5mAntiDrugSections(ruleOutput.requiredPoints, helpers);
    } else if (scenario === "food_safety") {
      weeklySections = buildWeekly5mFoodSections(ruleOutput.requiredPoints, helpers);
    } else if (scenario === "home_safety") {
      weeklySections = buildWeekly5mHomeSections(ruleOutput.requiredPoints, helpers);
    } else if (scenario === "holiday_travel_safety") {
      weeklySections = buildWeekly5mHolidayTravelSections(ruleOutput.requiredPoints, helpers);
    } else if (scenario === "activity_sports_safety") {
      weeklySections = buildWeekly5mActivitySportsSections(ruleOutput.requiredPoints, helpers);
    }

    pushSection(
      "weekly_recap",
      "hybrid",
      weeklySections
        ? weeklySections.recap
        : `${helpers.getCompressedRequiredPointText(
            "pack.1530.5m.weekly_recap",
            helpers.findRequiredPointText(ruleOutput.requiredPoints, "pack.1530.5m.weekly_recap", "这周安全提醒重点。")
          )}${helpers.buildShortActionText(
            extension.channel.type,
            ruleOutput.requiredPoints.filter((point) => !String(point.pointKey || "").startsWith("pack.1530.5m.")).slice(0, 2)
          )}`,
      helpers.dedupeTraceRefs(riskTraceRefs),
      "tpl_pack_1530_5m_recap",
      "1530 5分钟周度复盘装配"
    );
    pushSection(
      "next_window_preview",
      "hybrid",
      weeklySections
        ? weeklySections.preview
        : `${helpers.getCompressedRequiredPointText(
          "pack.1530.5m.next_window_preview",
          helpers.findRequiredPointText(ruleOutput.requiredPoints, "pack.1530.5m.next_window_preview", "接下来几天要继续盯紧的风险。")
        )}${helpers.getCompressedRequiredPointText(
          ruleOutput.requiredPoints.find((point) => !String(point.pointKey || "").startsWith("pack.1530.5m.") && !String(point.pointKey || "").startsWith("shared."))?.pointKey,
          ruleOutput.requiredPoints.find((point) => !String(point.pointKey || "").startsWith("pack.1530.5m.") && !String(point.pointKey || "").startsWith("shared."))?.instruction
        ) || "延续重点提醒"}，接下来几天也继续照着做`,
      helpers.dedupeTraceRefs(riskTraceRefs),
      "tpl_pack_1530_5m_preview",
      "1530 5分钟前瞻装配"
    );
    pushSection(
      "action_list",
      "hybrid",
      weeklySections
        ? weeklySections.action
        : helpers.buildShortActionText(
            extension.channel.type,
            ruleOutput.requiredPoints.filter((point) => !String(point.pointKey || "").startsWith("pack.1530.5m.")).slice(0, 3)
          ),
      helpers.dedupeTraceRefs(riskTraceRefs),
      "tpl_pack_1530_5m_action",
      "1530 5分钟重点控制装配"
    );

    return sections;
  }

  if (packRuntime.packKind === "holiday_30m") {
    const scenario = extension.scenario.primary;
    const isAntiBullying = scenario === "anti_bullying";
    const isHolidayTravel = scenario === "holiday_travel_safety";
    const isWeatherGeneral = scenario === "extreme_weather_general_safety";
    const policySummary = helpers.buildPolicySummary(factOutput.factBindings);
    const seasonalOverlayPoint = ruleOutput.requiredPoints.find(
      (point) => point.pointKey === "anti_drowning.seasonal_high_risk_overlay"
    );
    const seasonalOverlayText = seasonalOverlayPoint
      ? helpers.getCompressedRequiredPointText(seasonalOverlayPoint.pointKey, seasonalOverlayPoint.instruction)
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
        : helpers.findRequiredPointText(ruleOutput.requiredPoints, "pack.1530.30m.policy_anchor", "补入可追溯的政策依据锚点。"),
      helpers.dedupeTraceRefs(policyTraceRefs),
      "tpl_pack_1530_30m_policy",
      "1530 30分钟政策锚点装配"
    );
    pushSection(
      "topic_explanation",
      "hybrid",
      isWeatherGeneral
        ? buildHoliday30mWeatherTopicText(ruleOutput.requiredPoints, helpers, extension)
        : topicPoints.length > 0
        ? `${helpers.getCompressedRequiredPointText(
            "pack.1530.30m.topic_explanation",
            helpers.findRequiredPointText(ruleOutput.requiredPoints, "pack.1530.30m.topic_explanation", "课堂讲解")
          )}：${seasonalOverlayText && !isAntiBullying && !isHolidayTravel ? `先提醒${seasonalOverlayText}；` : ""}重点讲清${helpers.buildCompressedPointList(topicPoints, 3).replace(/\n/g, "；")}${scenario === "anti_drowning"
            ? "；并反复强调不私自下水、遇人落水先呼救找大人，不盲目施救"
            : (isAntiBullying
              ? "；再把不围观、不起哄、不推搡，遇到情况先离开、立刻告诉老师或家长，不拍摄、不传播、不围观讲清楚"
              : "；再把出门前看天气和路线、景区水边与拥挤点不逗留不冒险、外出途中跟紧大人和按约定集合点讲清楚")}`
        : "课堂讲解：围绕当前主题展开专题说明，重点讲清风险点和应对动作。",
      helpers.dedupeTraceRefs(riskTraceRefs),
      "tpl_pack_1530_30m_topic",
      "1530 30分钟专题讲解装配"
    );
    pushSection(
      "interaction_block",
      "hybrid",
      buildHoliday30mInteractionText({
        scenario,
        helpers,
        requiredPoints: ruleOutput.requiredPoints
      }),
      helpers.dedupeTraceRefs(riskTraceRefs),
      "tpl_pack_1530_30m_interaction",
      "1530 30分钟互动结构装配"
    );
    pushSection(
      "closing",
      "hybrid",
      buildHoliday30mClosingText({
        scenario,
        helpers,
        requiredPoints: ruleOutput.requiredPoints
      }),
      helpers.dedupeTraceRefs(riskTraceRefs),
      "tpl_pack_1530_30m_closing",
      "1530 30分钟整体收束装配"
    );

    return sections;
  }

  return null;
}

module.exports = {
  providerId: "school_safety_template_provider",
  buildPackSections,
  BUSINESS_PROMPT_ASSET_SCHEMA_VERSION,
  getBusinessPromptAsset,
  resolveBusinessPromptAssetPath
};
