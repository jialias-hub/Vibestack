"use strict";

const expressionContract = require("../profiles/school-safety-1530-expression-contract-v1.json");
const {
  listDismissalForbiddenSceneWords,
  resolveDismissalContentUnitLabel
} = require("./dismissal-1m-schema-policy");

const FORBIDDEN_FORCED_SCENE_SIGNAL_TEXTS = Array.from(new Set([
  ...listDismissalForbiddenSceneWords(),
  "基于放学后展开",
  "放学后先回家",
  "走出校门",
  "校门外",
  "离校前",
  "离校时"
]));

const DEFAULT_RUNTIME_EXPRESSION_POLICIES = {
  global: {
    forbiddenSceneFrames: FORBIDDEN_FORCED_SCENE_SIGNAL_TEXTS
  },
  byRecipientMode: {
    student_oral: {
      toneRequirement: "teacher_direct_natural_oral"
    },
    parent_group: {
      toneRequirement: "clear_actionable_family_sync",
      directAddressSignals: ["各位家长", "请家长"],
      openingSignals: ["各位家长", "请家长"]
    }
  },
  byGradeBand: {
    lower_primary: {
      toneRequirement: "warm_simple_child_facing",
      directAddressSignals: ["小朋友们"],
      openingSignals: ["小朋友们"],
      toneGuidance: "语气要温和、简单、顺口，多用短句和日常词；允许一点节奏感和对称句，不要故意卖萌，也不要用卡通比喻、游戏画面或摊位画面包装动作。"
    },
    upper_primary: {
      toneRequirement: "clear_primary_actionable",
      directAddressSignals: ["同学们"],
      openingSignals: ["同学们"],
      toneGuidance: "语气清楚、直接、有行动感；可带一句为什么，但重点还是具体动作，不要写成行政通知。"
    },
    middle_school: {
      toneRequirement: "respectful_reasoned_actionable",
      directAddressSignals: ["同学们"],
      openingSignals: ["同学们"],
      toneGuidance: "语气要尊重、克制，讲清风险理由；重点放在该怎么做和后果，不要低幼化，也不要堆口号。"
    },
    high_school: {
      toneRequirement: "concise_autonomy_responsibility",
      directAddressSignals: ["同学们"],
      openingSignals: ["同学们"],
      toneGuidance: "语气要成熟、简洁，强调判断和责任感；不要幼化，也不要居高临下。"
    }
  }
};

const PACKKIND_DEFAULT_THEME_STYLE_POLICIES = {
  dismissal_1m: {
    openingHint: "先把眼前最要紧的风险和注意点说清楚",
    focusHint: "只围绕当前主风险场景展开，把孩子马上能做的动作讲明白。",
    bracketExamples: ["先看清再做", "危险地方别凑近", "记住这一步"]
  },
  weekly_5m: {
    openingHint: "先把这周最该记住的几条重点带出来",
    focusHint: "按重点逐条展开，每条都讲风险和正确做法，必要时补一句接下来几天怎么继续做。",
    bracketExamples: ["先记这一条", "这个地方别大意", "接下来几天照着做"]
  },
  holiday_30m: {
    openingHint: "先把假前最容易出险的风险锚点立起来",
    focusHint: "按主题分段讲清风险和正确做法，必要时带一句为什么。",
    bracketExamples: ["先把风险看清", "先把动作做对", "遇到情况先这样做"],
    forbiddenPhrases: [
      "提醒家长更换出行方式",
      "让家长更换出行方式",
      "请家长帮忙安排"
    ]
  }
};

const LONGFORM_THEME_LABEL_MAP = Object.freeze({
  traffic_safety: "交通安全",
  anti_drowning: "防溺水",
  food_safety: "饮食安全",
  fire_emergency_safety: "消防安全",
  anti_drug_safety: "禁毒安全",
  anti_bullying: "防欺凌",
  home_safety: "居家安全",
  network_safety: "网络安全",
  national_security: "国家安全",
  mental_health: "心理健康",
  extreme_weather_general_safety: "天气安全",
  holiday_travel_safety: "假期出行安全",
  activity_sports_safety: "活动安全"
});

const DISMISSAL_THEME_STYLE_POLICIES = {
  traffic_safety: {
    openingHint: "先把路上最容易出危险的几个地方记好",
    focusHint: "先讲眼前路上的风险，再讲出行时最容易做错的动作。",
    longformTopicFocus: "整篇围绕过路口先判断、乘车先坐稳、靠近车辆先留出距离这条出行主线展开。",
    longformTopicFlow: "展开顺序优先按“先讲过路口判断 -> 再讲乘车和戴好头盔 -> 最后讲车辆旁边、盲区和打闹风险”往下推。",
    longformTopicBoundary: "不要自然扩成假期出游、防溺水或居家专题，只保留和道路通行直接相关的场景。",
    bracketExamples: ["过路先看清", "先停一下", "别和车抢"]
  },
  anti_drowning: {
    openingHint: "看到水边先把脚步收住，别往前凑",
    focusHint: "先讲离水边远一点，再讲遇到危险时该怎么求助。",
    longformTopicFocus: "整篇围绕离水远一点、不私自下水、见人落水先喊人这条防溺水主线展开。",
    longformTopicFlow: "展开顺序优先按“先讲看到水边先退开 -> 再讲没人带着绝不下水 -> 最后讲落水时只求助不盲救”往下推。",
    longformTopicBoundary: "不要漂到假期出游、消防或普通活动安全，只保留和水域直接相关的风险。",
    bracketExamples: ["不去水边玩", "看到水边先离远", "有人落水先喊人"]
  },
  anti_bullying: {
    openingHint: "同学之间先记住分寸",
    focusHint: "先讲不能做什么，再讲怎么离开、求助。",
    bracketExamples: ["不欺负不起哄", "先离开再告诉", "不拍不乱传"]
  },
  fire_emergency_safety: {
    openingHint: "火和电最不能乱碰的地方，先记清楚",
    focusHint: "先讲平时别碰什么，再讲真遇到烟火时先离开、先报告。",
    longformTopicFocus: "整篇围绕远离起火诱因、见烟见火先撤离再求助这条主线展开。",
    longformTopicFlow: "展开顺序优先按“平时不乱碰什么 -> 发现烟火先怎么撤 -> 假期场景里还要额外避开什么”往下推。",
    longformTopicBoundary: "不要扩成泛居家安全或假期综合安全大全，只保留和火、电、逃生直接相关的场景。",
    bracketExamples: ["火源别乱碰", "看到烟火先离开", "逃生不折返"],
    toneBoundaryHint: "只讲学生自己远离火源、乱电和起火时先撤先求助这些动作；不要扩成管理长辈抽烟、家里用火习惯、成人消防职责或家庭检查清单。",
    forbiddenPhrases: [
      "卧床或者睡前抽烟",
      "躺着抽烟",
      "提醒家里长辈坐起来抽",
      "家里长辈躺着抽烟",
      "帮家里大人管抽烟"
    ]
  },
  anti_drug_safety: {
    openingHint: "别人递来的东西和奇怪要求，先学会拒绝",
    focusHint: "先讲什么东西不能接不能试，再讲遇到诱导和可疑情况时怎么拒绝、怎么报告。",
    longformTopicFocus: "整篇围绕可疑东西不接不碰、奇怪要求直接拒绝、不对劲马上离开求助这条自保主线展开。",
    longformTopicFlow: "展开顺序优先按“先讲什么不能拿不能碰 -> 再讲诱导要求怎么拒绝 -> 最后讲可疑物品和异常情况怎么报告”往下推。",
    longformTopicBoundary: "不要扩成法律宣传、办案故事或抽象说教，只保留和学生当下识别、拒绝、求助直接相关的动作。",
    bracketExamples: ["陌生东西别接", "奇怪要求先拒绝", "拿不准马上报告"],
    toneBoundaryHint: "讲清拒绝、离开、报告这些动作就够了；不要用“沾一次就毁掉一生”“彻底毁掉人生”这类恐吓或绝对化说法，也不要编造暗访、伪装侦破这类剧情。",
    forbiddenPhrases: [
      "沾一次就毁掉一生",
      "彻底毁掉你的人生",
      "彻底毁掉你的身体和生活",
      "一碰人生就完了",
      "只要沾一次"
    ]
  },
  food_safety: {
    openingHint: "入口的东西先看清，别图省事乱吃",
    focusHint: "先讲入口前要把好的关，再讲身体不舒服时该怎么求助。",
    longformTopicFocus: "整篇围绕入口前先把关、入口后有异常立刻求助这条主线展开。",
    longformTopicFlow: "展开顺序优先按“先看来源 -> 再看卫生和变质风险 -> 最后落到不适时马上求助”往下推。",
    longformTopicBoundary: "不要漂到交通、居家、消防这类并列专题，只保留和吃进嘴里的东西直接相关的风险。",
    bracketExamples: ["入口先看清", "吃前先洗手", "不舒服快告诉"],
    toneBoundaryHint: "只讲入口前把关、入口后不适时求助这些学生能立刻做到的动作；不要扩成医学机制、毒理解释、住院后果、储存时长公式或大人采购处置指南。",
    forbiddenPhrases: [
      "细菌繁殖速度",
      "有害毒素",
      "急性肠胃炎",
      "泡在医院",
      "放了超过半天"
    ]
  },
  home_safety: {
    openingHint: "在家里有几样地方和东西最不能乱碰",
    focusHint: "先讲家里不能乱碰的地方和东西，再讲一个人在家时该怎么做。",
    longformTopicFocus: "整篇围绕家里危险东西不乱碰、独自在家不开门、窗边高处不冒险这条居家主线展开。",
    longformTopicFlow: "展开顺序优先按“先讲门口怎么应对 -> 再讲家里危险物和高处附近别乱碰 -> 最后讲用电和异常时怎么停下来求助”往下推。",
    longformTopicBoundary: "不要扩成家长检查清单、物业处置或报警流程，只保留学生自己能立刻做到的居家做法。",
    bracketExamples: ["窗边别打闹", "危险东西别乱碰", "陌生人别开门"],
    toneBoundaryHint: "只讲学生自己要做和不要做的事，以及求助动作；不展开家长检查清单、物业确认、燃气处置或报警流程；不开门就够了，不要编造家里谁在不在、什么时候回来这类门外应对话术。",
    forbiddenPhrases: [
      "出门玩之前",
      "临走的时候",
      "没人时候的安全隐患",
      "关好阳台的窗户",
      "放回原位",
      "家长现在不方便",
      "联系物业确认",
      "找物业求助",
      "找家长或者物业求助",
      "请家长帮忙操作",
      "给爸爸妈妈打电话确认",
      "由家长处理",
      "大人在休息",
      "等大人来处理",
      "等家长回来",
      "等家长回来再联系",
      "改时间再来",
      "有事情等家长回来再来找",
      "等家长回来再来找",
      "家长回来再来",
      "等会儿再来",
      "等之后再来",
      "改天再来"
    ]
  },
  network_safety: {
    openingHint: "上网先把几条不能乱点乱发的事记住",
    focusHint: "先讲上网前要记住的规矩，再讲遇到陌生链接和可疑内容时怎么处理。",
    bracketExamples: ["信息别乱发", "链接别乱点", "不对劲先退出"],
    toneBoundaryHint: "重点放在信息保护、链接判断、异常退出和及时求助；不要写成家长审批流程，也不要堆法律条文、技术术语或办案剧情。",
    forbiddenPhrases: [
      "必须经过爸爸妈妈同意",
      "先经过家长同意",
      "严格遵守网络安全法",
      "个人信息保护法"
    ]
  },
  national_security: {
    openingHint: "哪些内容不能乱说乱拍，先记清楚",
    focusHint: "先讲哪些信息和场景不能乱碰，再讲看到异常时该怎么报告。",
    bracketExamples: ["不该说的不乱说", "不该拍的不乱拍", "看到异常先报告"]
  },
  mental_health: {
    openingHint: "心里不舒服的时候，先记住要开口",
    focusHint: "先讲情绪不舒服时怎么开口，再讲同伴相处和日常作息怎么调整。",
    bracketExamples: ["难受早点说", "同学之间好好说", "作息规律一点"]
  },
  extreme_weather_general_safety: {
    openingHint: "天气一变，先把最容易出事的地方躲开",
    focusHint: "先讲出门前要先看什么，再讲天气不好时哪些动作要收住。",
    longformTopicFocus: "整篇围绕先看天气预警、坏天气少逗留、遇到异常先躲开再求助这条天气应对主线展开。",
    longformTopicFlow: "展开顺序优先按“先讲出门前先看什么 -> 再讲当前这类天气下哪些地方别去 -> 最后讲在家和求助时该怎么做”往下推。",
    longformTopicBoundary: "不要扩成泛假期安全大全，也不要把天气只当一句背景，要围绕当前天气本身往下讲。",
    bracketExamples: ["先看天气预警", "坏天气少逗留", "积水路段绕着走"]
  },
  holiday_travel_safety: {
    openingHint: "出门在外，先把最容易走散和出险的地方记住",
    focusHint: "先讲出门前要约定什么，再讲路上和景区里哪些动作要收住。",
    longformTopicFocus: "整篇围绕跟队不走散、路上不乱挤、危险地方不冒险这条出行主线展开。",
    longformTopicFlow: "展开顺序优先按“先约定集合和同行规则 -> 再讲途中秩序 -> 最后讲景区和拥挤区域的风险点”往下推。",
    longformTopicBoundary: "不要自然扩成防溺水、消防、居家这些并列专题，只保留和外出同行直接相关的场景。",
    bracketExamples: ["先约好集合点", "上下车按顺序", "危险地方别逗留"]
  },
  activity_sports_safety: {
    openingHint: "活动一热闹，先把最容易撞到摔到的时候收住",
    focusHint: "先讲人多时怎么收住动作，再讲器材和活动顺序怎么守。",
    bracketExamples: ["人多别猛冲", "器材轮到再用", "活动听口令"]
  }
};

const LONGFORM_PACK_THEME_STYLE_OVERRIDES = Object.freeze({
  holiday_30m: {
    traffic_safety: {
      openingHint: "外出路上和人多车多的地方，先把最容易出险的动作收住",
      focusHint: "先讲外出途中和过路口的风险，再讲乘车候车、靠近车辆时怎么留出距离。",
      longformTopicFocus: "整篇围绕外出时先判断路口、乘车候车守秩序、靠近车辆先留出距离这条假前出行主线展开。",
      longformTopicFlow: "展开顺序优先按“先讲过路口判断 -> 再讲乘车候车顺序 -> 最后讲人多车多和车辆盲区附近别乱跑”往下推。",
      longformTopicBoundary: "不要写成校门口接送、上下学或放学路上，也不要扩成居家、消防、防溺水这些并列专题。",
      bracketExamples: ["过路口先判断", "乘车候车守秩序", "靠近车辆先拉开"]
    }
  }
});

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeText(value) {
  return String(value || "").trim();
}

function stripTrailingPunctuation(value) {
  return normalizeText(value).replace(/[。！？；，、]+$/u, "");
}

function uniqueTextList(items = []) {
  return Array.from(
    new Set(
      items.map((item) => normalizeText(item)).filter(Boolean)
    )
  );
}

function mergePlainObjects(...sources) {
  const merged = {};
  for (const source of sources) {
    if (!isPlainObject(source)) {
      continue;
    }
    for (const [key, value] of Object.entries(source)) {
      if (isPlainObject(value) && isPlainObject(merged[key])) {
        merged[key] = mergePlainObjects(merged[key], value);
        continue;
      }
      if (Array.isArray(value)) {
        merged[key] = value.slice();
        continue;
      }
      merged[key] = value;
    }
  }
  return merged;
}

function stripBraceText(value) {
  return normalizeText(value).replace(/^【/, "").replace(/】$/, "");
}

function formatBracketExamples(examples = []) {
  return uniqueTextList(examples).map((item) => `【${stripBraceText(item)}】`);
}

function resolveLongformThemeLabel(scenarioId = "") {
  return normalizeText(LONGFORM_THEME_LABEL_MAP[normalizeText(scenarioId)] || "");
}

function listPackThemeStylePolicyEntries(normalizedScenarioIds = [], packKind) {
  if (!["dismissal_1m", "weekly_5m", "holiday_30m"].includes(packKind)) {
    return [];
  }

  return normalizedScenarioIds
    .map((scenarioId) => ({
      scenarioId,
      themeLabel: resolveLongformThemeLabel(scenarioId) || resolveDismissalContentUnitLabel(scenarioId) || scenarioId,
      stylePolicy: DISMISSAL_THEME_STYLE_POLICIES[scenarioId] || null
    }))
    .filter((item) => isPlainObject(item.stylePolicy));
}

function buildMergedThemeToneBoundaryHint(themeStyleEntries = [], defaultStylePolicy = null) {
  const scopedHints = themeStyleEntries
    .map((item) => {
      const hint = normalizeText(item?.stylePolicy?.toneBoundaryHint);
      if (!hint) {
        return null;
      }
      return {
        text: `涉及${normalizeText(item.themeLabel)}时，${hint}`,
        priority: item?.scenarioId === "home_safety"
          || /家长检查清单|什么时候回来|门外应对话术|家里谁在不在/u.test(hint)
          ? 0
          : 1
      };
    })
    .filter(Boolean);

  if (scopedHints.length > 0) {
    return scopedHints
      .sort((left, right) => left.priority - right.priority)
      .map((item) => item.text)
      .join(" ");
  }

  return normalizeText(defaultStylePolicy?.toneBoundaryHint) || null;
}

function buildMergedThemeForbiddenPhrases(themeStyleEntries = [], defaultStylePolicy = null) {
  return uniqueTextList([
    ...(Array.isArray(defaultStylePolicy?.forbiddenPhrases) ? defaultStylePolicy.forbiddenPhrases : []),
    ...themeStyleEntries.flatMap((item) =>
      Array.isArray(item?.stylePolicy?.forbiddenPhrases) ? item.stylePolicy.forbiddenPhrases : []
    )
  ])
    .map((text, index) => ({
      text,
      index,
      priority: /家长|大人|物业|开门|回来|再来|回家|放学|离校/u.test(text) ? 0 : 1
    }))
    .sort((left, right) => {
      if (left.priority !== right.priority) {
        return left.priority - right.priority;
      }
      return left.index - right.index;
    })
    .map((item) => item.text)
    .slice(0, 12);
}

function buildDismissalThemeStructureGuidance(stylePolicy = {}) {
  const focusHint = normalizeText(stylePolicy.focusHint);
  const openingHint = normalizeText(stylePolicy.openingHint);
  return [
    "这次优先写成 2 到 3 个自然小段。",
    "开场前两句先自然带出今天讲什么；有当天事实时，点一下再转主题，后半句别再重复时间词。",
    openingHint ? `开场起法可以参考这层意思，但不要照抄：${openingHint}。` : null,
    "每段一个重点，先讲风险再讲动作。",
    focusHint ? `重点：${focusHint}` : null,
    "顺着场景说，不铺大道理。"
  ].filter(Boolean).join(" ");
}

function buildDismissalThemeBracketGuidance(stylePolicy = {}) {
  const bracketExamples = formatBracketExamples(stylePolicy.bracketExamples);
  return [
    "正文按自然小段展开，每段前带一个 4 到 8 个字的【】提示。",
    bracketExamples.length > 0 ? `可参考：${bracketExamples.join("、")}。` : null,
    "【】只概括动作或重点，不写成长句、不编号；每个【】单独起一行。"
  ].filter(Boolean).join(" ");
}

function buildDismissalMultiThemeStructureGuidance(themeLabels = []) {
  const labels = uniqueTextList(themeLabels);
  return [
    "这次是多主题提醒，优先写成按主题分开的 2 到 3 个自然小段。",
    labels.length > 0 ? `本次主题有：${labels.join("、")}。` : null,
    "先把一个主题完整讲清，再用一句很短的过渡切到下一个主题；不要把不同主题的动作点揉进同一句。",
    "开场说明单独成段；每个主题只抓 1 到 2 个最要紧的动作，主题块之间空一行。"
  ].filter(Boolean).join(" ");
}

function buildDismissalMultiThemeBracketGuidance(themeLabels = []) {
  const labels = uniqueTextList(themeLabels).map((item) => `【${item}】`);
  return [
    "多主题时，每个主题单独起一段；如果用了【】提示词，优先用主题级【】做段首提示。",
    labels.length > 0 ? `可参考：${labels.join("、")}。` : null,
    "一个主题段里先把这个主题说完整，再换下一个主题；每个【主题】单独起一行。"
  ].filter(Boolean).join(" ");
}

function buildHolidayMultiThemeStructureGuidance(themeStyleEntries = [], themeLabels = []) {
  const labels = uniqueTextList(themeLabels);
  return [
    labels.length > 0 ? `这次按${labels.join("、")}分段展开。` : "这次按已选主题分段展开。",
    "每个主题先立住风险主线再讲动作要点，不要让某个主题只剩一句带过，也不要把几个主题揉进同一句。"
  ].filter(Boolean).join(" ");
}

function buildPackKindThemeStructureGuidance(stylePolicy = {}, packKind, contract = {}) {
  if (packKind === "dismissal_1m") {
    return buildDismissalThemeStructureGuidance(stylePolicy);
  }
  if (packKind === "weekly_5m") {
    const focusHint = normalizeText(stylePolicy.focusHint);
    const openingHint = normalizeText(stylePolicy.openingHint);
    return [
      openingHint ? `开场起法可参考这层意思，但不要照抄：${openingHint}。` : null,
      focusHint ? `重点顺着这条线展开：${focusHint}` : null,
      "相近动作可以自然合并，不要堆成生硬清单。"
    ].filter(Boolean).join(" ");
  }

  const focusHint = normalizeText(stylePolicy.focusHint);
  const openingHint = normalizeText(stylePolicy.openingHint);
  const longformTopicFocus = normalizeText(stylePolicy.longformTopicFocus);
  const longformTopicFlow = normalizeText(stylePolicy.longformTopicFlow);
  const longformTopicBoundary = normalizeText(stylePolicy.longformTopicBoundary);
  const structure = Array.isArray(contract.structure) ? contract.structure.slice(0, 6) : [];
  const preferredRange = Array.isArray(contract.lengthPolicy?.targetRange) ? contract.lengthPolicy.targetRange : [];
  const paragraphHint = packKind === "holiday_30m"
    ? "这次优先写成 4 到 6 个自然段或模块段，像老师现场展开讲。"
    : "这次优先写成 2 到 3 个自然段，先回看，再提醒接下来几天。";

  return [
    packKind === "holiday_30m" && longformTopicFocus ? `专题主线先抓这层意思：${longformTopicFocus}` : null,
    packKind === "holiday_30m" && longformTopicFlow ? `展开顺序优先这样走：${longformTopicFlow}` : null,
    paragraphHint,
    openingHint ? `开头先顺势带出这层意思，但不要照抄：${openingHint}。` : null,
    focusHint ? `内容重点放在：${focusHint}` : null,
    packKind === "holiday_30m" && longformTopicBoundary ? `不要写散：${longformTopicBoundary}` : null,
    structure.length > 0 ? `可参考的结构顺序：${structure.join("、")}。` : null,
    preferredRange.length === 2 ? `整体篇幅以约 ${preferredRange[0]} 到 ${preferredRange[1]} 字的表达密度来把握。` : null,
    "相近动作可以自然合并，不要堆成生硬清单，也不要改写成工作通知。"
  ].filter(Boolean).join(" ");
}

function buildPackKindThemeBracketGuidance(stylePolicy = {}, packKind) {
  if (packKind === "dismissal_1m") {
    return buildDismissalThemeBracketGuidance(stylePolicy);
  }
  const bracketExamples = formatBracketExamples(stylePolicy.bracketExamples);
  return [
    packKind === "holiday_30m"
      ? "如果用了【】提示词，让每个模块前只有一个简短提示，帮助听的人快速抓住重点。"
      : "如果用了【】提示词，每段前只放一个 4 到 8 个字的小提醒，帮助一下抓住重点。",
    bracketExamples.length > 0 ? `可参考：${bracketExamples.join("、")}。` : null,
    "【】里只概括意思，不写成长句，不编号，不连续套同一种口号模板。"
  ].filter(Boolean).join(" ");
}

function readSchoolPackKindThemeStylePolicyDetails({ scenarioIds = [], packKind, recipientMode }) {
  if (recipientMode !== "student_oral") {
    return null;
  }
  const normalizedScenarioIds = uniqueTextList(scenarioIds);
  const themeLabels = normalizedScenarioIds.map((scenarioId) => (
    resolveLongformThemeLabel(scenarioId) || resolveDismissalContentUnitLabel(scenarioId) || scenarioId
  ));
  const expressionContractEntry = expressionContract?.contracts?.[packKind] || {};
  const defaultStylePolicy = PACKKIND_DEFAULT_THEME_STYLE_POLICIES[packKind] || null;
  const themeStyleEntries = listPackThemeStylePolicyEntries(normalizedScenarioIds, packKind);
  const canUseThemeSpecificStyle = normalizedScenarioIds.length === 1
    && ["dismissal_1m", "weekly_5m", "holiday_30m"].includes(packKind);
  const stylePolicy = canUseThemeSpecificStyle
    ? (
      LONGFORM_PACK_THEME_STYLE_OVERRIDES?.[packKind]?.[normalizedScenarioIds[0]]
      || DISMISSAL_THEME_STYLE_POLICIES[normalizedScenarioIds[0]]
      || defaultStylePolicy
    )
    : defaultStylePolicy;
  if (!stylePolicy) {
    return null;
  }

  return {
    packKind,
    scenarioIds: normalizedScenarioIds,
    openingHint: normalizeText(stylePolicy.openingHint) || null,
    focusHint: normalizeText(stylePolicy.focusHint) || null,
    toneBoundaryHint: normalizedScenarioIds.length > 1
      ? buildMergedThemeToneBoundaryHint(themeStyleEntries, defaultStylePolicy)
      : (normalizeText(stylePolicy.toneBoundaryHint) || null),
    forbiddenPhrases: normalizedScenarioIds.length > 1
      ? buildMergedThemeForbiddenPhrases(themeStyleEntries, defaultStylePolicy)
      : uniqueTextList(stylePolicy.forbiddenPhrases || []),
    bracketExamples: uniqueTextList(stylePolicy.bracketExamples || []),
    structureGuidance: packKind === "dismissal_1m" && normalizedScenarioIds.length > 1
      ? buildDismissalMultiThemeStructureGuidance(themeLabels)
      : (packKind === "holiday_30m" && normalizedScenarioIds.length > 1
        ? buildHolidayMultiThemeStructureGuidance(themeStyleEntries, themeLabels)
        : buildPackKindThemeStructureGuidance(stylePolicy, packKind, expressionContractEntry)),
    bracketLabelGuidance: packKind === "dismissal_1m" && normalizedScenarioIds.length > 1
      ? buildDismissalMultiThemeBracketGuidance(themeLabels)
      : buildPackKindThemeBracketGuidance(stylePolicy, packKind)
  };
}

function readSchoolRuntimeExpressionPolicy({ packProfile = {}, selection = {} }) {
  const declaredPolicies = isPlainObject(packProfile.runtimeExpressionPolicies)
    ? packProfile.runtimeExpressionPolicies
    : {};
  const merged = mergePlainObjects(
    DEFAULT_RUNTIME_EXPRESSION_POLICIES.global,
    DEFAULT_RUNTIME_EXPRESSION_POLICIES.byPackKind?.[selection.packKind],
    DEFAULT_RUNTIME_EXPRESSION_POLICIES.byRecipientMode?.[selection.recipientMode],
    selection.recipientMode === "student_oral"
      ? DEFAULT_RUNTIME_EXPRESSION_POLICIES.byGradeBand?.[selection.gradeBand]
      : null,
    DEFAULT_RUNTIME_EXPRESSION_POLICIES.bySelection?.[selection.selectionKey],
    declaredPolicies.global,
    declaredPolicies.byPackKind?.[selection.packKind],
    declaredPolicies.byRecipientMode?.[selection.recipientMode],
    selection.recipientMode === "student_oral"
      ? declaredPolicies.byGradeBand?.[selection.gradeBand]
      : null,
    declaredPolicies.bySelection?.[selection.selectionKey]
  );

  return {
    ...merged,
    forbiddenSceneFrames: uniqueTextList([
      ...FORBIDDEN_FORCED_SCENE_SIGNAL_TEXTS,
      ...(Array.isArray(merged.forbiddenSceneFrames) ? merged.forbiddenSceneFrames : [])
    ])
  };
}

function readSchoolPackKindThemeStylePolicy({ scenarioIds = [], packKind, recipientMode }) {
  const styleDetails = readSchoolPackKindThemeStylePolicyDetails({
    scenarioIds,
    packKind,
    recipientMode
  });
  if (!styleDetails) {
    return null;
  }

  return {
    structureGuidance: styleDetails.structureGuidance,
    bracketLabelGuidance: styleDetails.bracketLabelGuidance,
    toneBoundaryHint: styleDetails.toneBoundaryHint,
    forbiddenPhrases: styleDetails.forbiddenPhrases
  };
}

function getSchoolDefaultOpeningSignals(recipientMode) {
  return recipientMode === "parent_group"
    ? ["各位家长", "请家长"]
    : ["同学们注意", "今天重点记住"];
}

function getSchoolDefaultDirectAddressSignals(recipientMode) {
  return recipientMode === "parent_group"
    ? ["各位家长", "请家长"]
    : ["同学们", "大家"];
}

function containsSchoolForbiddenSceneSignal(text) {
  const normalized = normalizeText(text);
  return FORBIDDEN_FORCED_SCENE_SIGNAL_TEXTS.some((signal) => normalized.includes(signal));
}

function filterSchoolForbiddenSceneSignals(items = []) {
  return uniqueTextList(items).filter((item) => !containsSchoolForbiddenSceneSignal(item));
}

function buildSchoolOpeningPriorityLeadExample(point = {}) {
  const explicitLeadExample = normalizeText(point?.openingLeadExample);
  if (explicitLeadExample) {
    return explicitLeadExample;
  }
  const pointId = typeof point?.pointId === "string" ? point.pointId : "";
  const coreMeaning = normalizeText(point?.coreMeaning) || normalizeText(point?.expressionHint);
  if (!coreMeaning) {
    return null;
  }

  if (pointId.includes(".weather.rain_slippery_route") || /下雨|积水|湿滑/u.test(coreMeaning)) {
    return "今天下雨了，路面有些湿滑，先把路上的安全动作记清楚。";
  }
  if (pointId.includes(".weather.fog_low_visibility_route") || /有雾|能见度低/u.test(coreMeaning)) {
    return "今天有雾，看东西没那么清楚，先把过路口时该怎么做讲清楚。";
  }
  if (pointId.includes(".weather.high_temperature_route") || /高温/u.test(coreMeaning)) {
    return "今天天气很热，走路和活动都更容易不舒服，先把今天的提醒记住。";
  }
  if (pointId.includes(".weather.strong_wind_route") || /大风/u.test(coreMeaning)) {
    return "今天风大，路上有些地方不太稳当，先把要避开的危险位置讲清楚。";
  }
  if (pointId.includes(".city.peak_traffic_route_attention") || /车流|早高峰/u.test(coreMeaning)) {
    return "今天本市早高峰车多。";
  }
  if (pointId.includes(".city.e_bike_density_route_attention") || /电动车/u.test(coreMeaning)) {
    return "今天路上电动车多。";
  }
  if (pointId.includes(".city.waterfront_route_attention") || /临水/u.test(coreMeaning)) {
    return "今天有些路段靠近水边。";
  }
  if (pointId.includes(".city.roadwork_or_control_route_attention") || /施工|围挡|临时管控/u.test(coreMeaning)) {
    return "今天有些路段在施工或临时管控。";
  }

  return `今天先注意：${coreMeaning}。`;
}

module.exports = {
  FORBIDDEN_FORCED_SCENE_SIGNAL_TEXTS,
  getSchoolDefaultDirectAddressSignals,
  getSchoolDefaultOpeningSignals,
  readSchoolRuntimeExpressionPolicy,
  readSchoolPackKindThemeStylePolicyDetails,
  readSchoolPackKindThemeStylePolicy,
  containsSchoolForbiddenSceneSignal,
  filterSchoolForbiddenSceneSignals,
  buildSchoolOpeningPriorityLeadExample
};
