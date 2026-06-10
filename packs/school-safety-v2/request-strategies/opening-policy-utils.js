"use strict";

function normalizeText(value) {
  return String(value || "").trim();
}

function uniqueTextList(items = []) {
  return Array.from(new Set(
    (Array.isArray(items) ? items : [])
      .map((item) => normalizeText(item))
      .filter(Boolean)
  ));
}

function formatQuotedList(items = []) {
  const normalized = uniqueTextList(items);
  if (normalized.length === 0) {
    return "";
  }
  return `“${normalized.join("、")}”`;
}

function listOpeningPolicyDisallowedPhrases(openingPolicy = null) {
  return uniqueTextList([
    ...(Array.isArray(openingPolicy?.disallowedEmptyBridgePhrases)
      ? openingPolicy.disallowedEmptyBridgePhrases
      : []),
    ...(Array.isArray(openingPolicy?.disallowedSelfReferentialLeadPhrases)
      ? openingPolicy.disallowedSelfReferentialLeadPhrases
      : [])
  ]);
}

function listOpeningPolicyPromptExamples(openingPolicy = null) {
  const phrases = listOpeningPolicyDisallowedPhrases(openingPolicy);
  const examples = [];
  const pushIfAnyStartsWith = (prefix, example = prefix) => {
    if (phrases.some((phrase) => phrase.startsWith(prefix))) {
      examples.push(example);
    }
  };

  if (phrases.includes("趁着这个节点")) {
    examples.push("趁着这个节点");
  }
  if (phrases.includes("借这个机会")) {
    examples.push("借这个机会");
  }
  if (phrases.includes("借这个时间")) {
    examples.push("借这个时间");
  }
  if (phrases.includes("借着这个状况")) {
    examples.push("借着这个状况");
  } else if (phrases.includes("借着这个情况")) {
    examples.push("借着这个情况");
  } else if (phrases.includes("借着这个天气")) {
    examples.push("借着这个天气");
  }
  if (phrases.includes("趁着这个状况")) {
    examples.push("趁着这个状况");
  } else if (phrases.includes("趁着这个情况")) {
    examples.push("趁着这个情况");
  } else if (phrases.includes("趁着这个天气")) {
    examples.push("趁着这个天气");
  }
  if (phrases.includes("今天我们来讲")) {
    examples.push("今天我们来讲");
  }
  if (phrases.includes("今天我们说的，就是")) {
    examples.push("今天我们说的，就是");
  }
  if (phrases.includes("今天讲的")) {
    examples.push("今天讲的");
  }
  if (phrases.includes("今天要说的")) {
    examples.push("今天要说的");
  }
  pushIfAnyStartsWith("今天我们一起", "今天我们一起");
  pushIfAnyStartsWith("我们今天一起", "我们今天一起");
  pushIfAnyStartsWith("今天我们专门", "今天我们专门");
  pushIfAnyStartsWith("我们今天专门", "我们今天专门");
  if (phrases.includes("我们今天就来")) {
    examples.push("我们今天就来");
  } else if (phrases.includes("今天我们就来")) {
    examples.push("今天我们就来");
  }
  if (phrases.includes("今天我们先")) {
    examples.push("今天我们先");
  }
  if (phrases.includes("今天先从")) {
    examples.push("今天先从");
  }
  if (phrases.includes("今天先来")) {
    examples.push("今天先来");
  }
  if (phrases.includes("今天就先")) {
    examples.push("今天就先");
  }
  if (phrases.includes("今天的安全提醒")) {
    examples.push("今天的安全提醒");
  }
  if (phrases.includes("接下来就给大家讲一讲")) {
    examples.push("接下来就给大家讲一讲");
  }
  if (phrases.some((phrase) => phrase.startsWith("今天专门"))) {
    examples.push("今天专门");
  }

  return uniqueTextList(examples.length > 0 ? examples : phrases.slice(0, 4));
}

function formatOpeningSentenceWindow(limit) {
  const normalized = Number(limit);
  if (!Number.isFinite(normalized) || normalized <= 0) {
    return "开头";
  }
  const mapping = {
    1: "第一句",
    2: "前两句",
    3: "前三句"
  };
  return mapping[normalized] || `前${normalized}句`;
}

function buildOpeningPolicyLeadInstruction(openingPolicy = null, options = {}) {
  const hasOpeningPriority = options.hasOpeningPriority === true;
  const hasWeatherOpeningPriority = options.hasWeatherOpeningPriority === true;
  const hasEducationEventOpeningPriority = options.hasEducationEventOpeningPriority === true;
  const topicLeadRequired = openingPolicy?.topicLeadRequired === true;
  const factTransitionRequired = openingPolicy?.factTransitionRequired === true;
  const educationEventBeforeUserTheme = openingPolicy?.educationEventBeforeUserThemeWhenAdmitted === true;
  const topicWindowText = formatOpeningSentenceWindow(openingPolicy?.topicEntrySentenceLimit);

  if (hasEducationEventOpeningPriority && educationEventBeforeUserTheme) {
    return `开头${topicWindowText}先自然点出当天这个日子或临近的日期主题，并立刻落到今天最该防的风险、要紧处或动作上；如果还有天气或别的当前事实，只顺带一句，不要再补“今天我们来讲”“今天我们说的，就是”“今天讲的”“今天要说的”“今天专门提醒大家”这类解释句，也不要把开头写成说明今天为什么要讲。`;
  }

  if (hasOpeningPriority && factTransitionRequired) {
    return `开头${topicWindowText}先用一句自然点出当天情况，再马上转到今天要讲的主题或最该注意的风险，不要只报背景。`;
  }

  if (topicLeadRequired || hasWeatherOpeningPriority) {
    return `开头${topicWindowText}直接点明今天讲什么，不要先铺一层“今天我们来讲什么”“今天我们说的，就是”“今天讲的”“今天要说的”“今天专门提醒大家”这种说明。`;
  }

  return "";
}

function buildOpeningPolicyAcceptanceNote(openingPolicy = null, options = {}) {
  const hasOpeningPriority = options.hasOpeningPriority === true;
  const hasEducationEventOpeningPriority = options.hasEducationEventOpeningPriority === true;
  const factTransitionRequired = openingPolicy?.factTransitionRequired === true;
  const educationEventBeforeUserTheme = openingPolicy?.educationEventBeforeUserThemeWhenAdmitted === true;

  if (hasEducationEventOpeningPriority && educationEventBeforeUserTheme) {
    return "只要开头已经做到先点当天这个日子或临近的日期主题，并直接落到本次最该提醒的风险、要紧处或动作上，就算通过；不要求另铺一层说明“今天为什么来讲”。";
  }

  if (hasOpeningPriority && factTransitionRequired) {
    return "只要开头已经做到先点当天情况、再进入今天的主题或风险重点，就算通过；不要求写成“今天我们说的，就是”“今天讲的”“今天要说的”“今天专门提醒大家”这类说明腔。";
  }

  return "只要开头直接进入今天讲什么，就算通过；不要求额外铺一层“今天我们来讲”“今天我们说的，就是”“今天讲的”“今天要说的”“今天专门提醒大家”的说明。";
}

module.exports = {
  normalizeText,
  uniqueTextList,
  formatQuotedList,
  formatOpeningSentenceWindow,
  listOpeningPolicyDisallowedPhrases,
  listOpeningPolicyPromptExamples,
  buildOpeningPolicyLeadInstruction,
  buildOpeningPolicyAcceptanceNote
};
