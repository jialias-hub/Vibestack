"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const projectRoot = path.resolve(__dirname, "..");
const baseDir = path.join(projectRoot, "packs", "school-safety", "source-materials", "1530");
const sourceDocxPath = path.join(
  baseDir,
  "raw",
  "docs",
  "1530-all-theme-grade-action-point-rule-library.v1.source.docx"
);
const manifestPath = path.join(baseDir, "manifests", "source-manifest.v1.json");
const candidatePoolPath = path.join(
  baseDir,
  "extracted",
  "1530-all-theme-grade-action-candidate-pool.v1.json"
);
const reviewListPath = path.join(
  baseDir,
  "reviews",
  "1530-all-theme-grade-action-review-list.v1.md"
);
const extractionNotePath = path.join(
  baseDir,
  "notes",
  "all-theme-grade-action-candidate-pool-extraction-note.md"
);

const SOURCE_ID = "1530_all_theme_grade_action_point_rule_library_doubao_v1";
const AUTHORITY_LEVEL = "C";

const GRADE_BAND_MAP = {
  "小学低段（1-3年级）": {
    gradeBand: "lower_primary",
    sourceGradeLabel: "小学低段（1-3年级）"
  },
  "小学高段（4-6年级）": {
    gradeBand: "upper_primary",
    sourceGradeLabel: "小学高段（4-6年级）"
  },
  "初中段（7-9年级）": {
    gradeBand: "middle_school",
    sourceGradeLabel: "初中段（7-9年级）"
  },
  "高中段（10-12年级）": {
    gradeBand: "high_school",
    sourceGradeLabel: "高中段（10-12年级）"
  }
};

const THEME_MAPPING = {
  "交通安全": {
    mappedThemeId: "traffic_safety",
    mappingStatus: "mapped",
    mappingNotes: ["与当前 Pack themeId 直接对应。"],
    candidateThemeIds: ["traffic_safety"]
  },
  "防溺水安全": {
    mappedThemeId: "anti_drowning",
    mappingStatus: "mapped",
    mappingNotes: ["原文主题名与当前 Pack 运行时主题 anti_drowning 对应。"],
    candidateThemeIds: ["anti_drowning"]
  },
  "食品安全": {
    mappedThemeId: "food_safety",
    mappingStatus: "mapped",
    mappingNotes: ["与当前 Pack themeId 直接对应。"],
    candidateThemeIds: ["food_safety"]
  },
  "消防安全": {
    mappedThemeId: "fire_emergency_safety",
    mappingStatus: "mapped",
    mappingNotes: ["当前 Pack 运行时主题名为 fire_emergency_safety。"],
    candidateThemeIds: ["fire_emergency_safety"]
  },
  "防欺凌与校园暴力安全": {
    mappedThemeId: "anti_bullying",
    mappingStatus: "mapped",
    mappingNotes: ["当前 Pack 运行时主题名为 anti_bullying。"],
    candidateThemeIds: ["anti_bullying"]
  },
  "居家安全": {
    mappedThemeId: "home_safety",
    mappingStatus: "mapped",
    mappingNotes: ["与当前 Pack themeId 直接对应。"],
    candidateThemeIds: ["home_safety"]
  },
  "网络安全与防电信诈骗": {
    mappedThemeId: "network_safety",
    mappingStatus: "mapped",
    mappingNotes: ["当前 Pack 已存在 network_safety，但“防电信诈骗”边界仍需业务复核。"],
    candidateThemeIds: ["network_safety"]
  },
  "防灾减灾与极端天气安全": {
    mappedThemeId: "extreme_weather_general_safety",
    mappingStatus: "needsThemeMappingReview",
    mappingNotes: ["现有 Pack 仅覆盖 extreme_weather_general_safety，原文“防灾减灾”语义更宽。"],
    candidateThemeIds: ["extreme_weather_general_safety"]
  },
  "国家安全教育": {
    mappedThemeId: "national_security",
    mappingStatus: "mapped",
    mappingNotes: ["当前 Pack 已存在 national_security。"],
    candidateThemeIds: ["national_security"]
  },
  "心理健康安全": {
    mappedThemeId: "mental_health",
    mappingStatus: "mapped",
    mappingNotes: ["当前 Pack 已存在 mental_health。"],
    candidateThemeIds: ["mental_health"]
  },
  "防拐骗与人身安全": {
    mappedThemeId: null,
    mappingStatus: "needsThemeMappingReview",
    mappingNotes: ["当前 Pack 没有正式对应 themeId，旧资产里只有历史 anti_abduction 痕迹。"],
    candidateThemeIds: []
  },
  "禁毒与危险品安全": {
    mappedThemeId: null,
    mappingStatus: "needsThemeMappingReview",
    mappingNotes: ["当前 Pack 没有正式对应 themeId。"],
    candidateThemeIds: []
  },
  "校园活动与课间安全": {
    mappedThemeId: null,
    mappingStatus: "needsThemeMappingReview",
    mappingNotes: ["当前 Pack 没有正式对应 themeId，旧 weekly/holiday 资产里只有活动安全近似项。"],
    candidateThemeIds: []
  },
  "防性侵与自我保护安全": {
    mappedThemeId: null,
    mappingStatus: "needsThemeMappingReview",
    mappingNotes: ["当前 Pack 没有正式对应 themeId，且主题属于高风险业务边界。"],
    candidateThemeIds: []
  },
  "公共卫生与传染病防控安全": {
    mappedThemeId: null,
    mappingStatus: "needsThemeMappingReview",
    mappingNotes: ["当前 Pack 没有正式对应 themeId，且涉及公共卫生、医学和法定义务边界。"],
    candidateThemeIds: []
  }
};

const HIGH_RISK_THEME_PATTERNS = [
  /国家安全/u,
  /心理健康/u,
  /禁毒/u,
  /性侵/u,
  /公共卫生/u,
  /传染病/u,
  /防拐骗/u,
  /人身安全/u
];

const HIGH_RISK_ITEM_PATTERNS = [
  /急救/u,
  /就医/u,
  /检测/u,
  /核酸/u,
  /疫苗/u,
  /疾控/u,
  /传染病/u,
  /心理/u,
  /情绪/u,
  /抑郁/u,
  /自杀/u,
  /性侵/u,
  /隐私部位/u,
  /毒品/u,
  /危险品/u,
  /国家安全/u,
  /法律法规/u,
  /报警/u,
  /公安/u
];

const AMBIGUITY_PATTERNS = [
  /相关/u,
  /等/u,
  /基础的/u,
  /主动参与/u,
  /主动向身边人普及/u,
  /提升/u,
  /履行.*责任/u,
  /建设健康中国/u,
  /应急处置能力/u
];

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, payload) {
  fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

function decodeXmlText(text) {
  return String(text || "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'");
}

function unique(items) {
  return Array.from(new Set((items || []).filter(Boolean)));
}

function splitForbiddenItems(text) {
  return String(text || "")
    .split("、")
    .map((item) => item.trim())
    .filter(Boolean);
}

function isHighRiskTheme(themeName) {
  return HIGH_RISK_THEME_PATTERNS.some((pattern) => pattern.test(themeName));
}

function isHighRiskText(text) {
  return HIGH_RISK_ITEM_PATTERNS.some((pattern) => pattern.test(text));
}

function isAmbiguousText(text) {
  return AMBIGUITY_PATTERNS.some((pattern) => pattern.test(text));
}

function toStablePointId(theme, gradeBand, sectionKey, index) {
  const themeKey = theme.mappedThemeId || `theme_${String(theme.themeNumber).padStart(2, "0")}`;
  return `${themeKey}.${gradeBand}.${sectionKey}_${String(index).padStart(2, "0")}`;
}

function buildReviewRequiredItem({
  theme,
  gradeBand,
  itemId,
  text,
  itemType,
  sourceLabel,
  riskLevel,
  reviewReasons
}) {
  return {
    itemId,
    text,
    itemType,
    sourceLabel,
    sourceId: SOURCE_ID,
    authorityLevel: AUTHORITY_LEVEL,
    riskLevel,
    reviewRequired: true,
    reviewReasons: unique(reviewReasons),
    ambiguity: isAmbiguousText(text),
    runtimeMeaning: "candidate_not_required_by_default",
    mappedThemeId: theme.mappedThemeId,
    sourceGradeLabel: gradeBand.sourceGradeLabel
  };
}

function buildCandidatePoint({
  theme,
  gradeBand,
  pointId,
  text,
  sourceLabel
}) {
  return {
    pointId,
    text,
    sourceLabel,
    sourceId: SOURCE_ID,
    authorityLevel: AUTHORITY_LEVEL,
    runtimeMeaning: "candidate_not_required_by_default",
    ambiguity: isAmbiguousText(text)
  };
}

function buildForbiddenItem({
  theme,
  gradeBand,
  itemId,
  text
}) {
  const riskLevel = isHighRiskTheme(theme.themeName) || isHighRiskText(text) ? "high" : "normal";
  return {
    itemId,
    text,
    sourceId: SOURCE_ID,
    authorityLevel: AUTHORITY_LEVEL,
    riskLevel,
    reviewRequired: true,
    ambiguity: isAmbiguousText(text)
  };
}

function readDocxParagraphs(docxPath) {
  const xml = execFileSync(
    "unzip",
    ["-p", docxPath, "word/document.xml"],
    {
      encoding: "utf8",
      maxBuffer: 50 * 1024 * 1024
    }
  );

  return Array.from(xml.matchAll(/<w:p[\s\S]*?<\/w:p>/g))
    .map((match) => {
      const text = Array.from(match[0].matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g))
        .map((item) => item[1])
        .join("")
        .trim();
      return decodeXmlText(text);
    })
    .map((text) => text.trim())
    .filter(Boolean);
}

function parseDocxToPool(paragraphs) {
  const themes = [];
  let currentTheme = null;
  let currentGrade = null;
  let currentSection = null;

  function ensureTheme(themeName, themeNumber) {
    const mapping = THEME_MAPPING[themeName] || {
      mappedThemeId: null,
      mappingStatus: "needsThemeMappingReview",
      mappingNotes: ["当前没有预置映射，需要人工确认。"],
      candidateThemeIds: []
    };
    const theme = {
      themeNumber,
      themeId: mapping.mappedThemeId,
      themeName,
      sourceThemeLabel: `主题${themeNumber}：${themeName}`,
      themeCorePositioning: "",
      themeMappingStatus: mapping.mappingStatus,
      needsThemeMappingReview: mapping.mappingStatus !== "mapped",
      candidateThemeIds: mapping.candidateThemeIds,
      mappingNotes: mapping.mappingNotes,
      gradeBands: []
    };
    themes.push(theme);
    return theme;
  }

  function ensureGrade(theme, descriptor) {
    const existing = theme.gradeBands.find((item) => item.gradeBand === descriptor.gradeBand);
    if (existing) {
      return existing;
    }
    const gradeBand = {
      gradeBand: descriptor.gradeBand,
      sourceGradeLabel: descriptor.sourceGradeLabel,
      coreCandidatePoints: [],
      optionalSupportPoints: [],
      forbiddenCandidateItems: [],
      reviewRequiredItems: []
    };
    theme.gradeBands.push(gradeBand);
    return gradeBand;
  }

  for (const paragraph of paragraphs) {
    if (/^\|（注：文档部分内容可能由 AI 生成）/.test(paragraph)) {
      continue;
    }

    const themeMatch = paragraph.match(/^主题(\d+)：(.+)$/u);
    if (themeMatch) {
      currentTheme = ensureTheme(themeMatch[2].trim(), Number(themeMatch[1]));
      currentGrade = null;
      currentSection = null;
      continue;
    }

    if (!currentTheme) {
      continue;
    }

    if (paragraph === "主题核心定位") {
      currentSection = "themeCorePositioning";
      currentGrade = null;
      continue;
    }

    if (GRADE_BAND_MAP[paragraph]) {
      currentGrade = ensureGrade(currentTheme, GRADE_BAND_MAP[paragraph]);
      currentSection = null;
      continue;
    }

    if (paragraph === "必选核心动作点") {
      currentSection = "coreCandidatePoints";
      continue;
    }

    if (paragraph === "可选补充动作点") {
      currentSection = "optionalSupportPoints";
      continue;
    }

    const forbiddenMatch = paragraph.match(/^本学段绝对禁止内容：(.+)$/u);
    if (forbiddenMatch && currentGrade) {
      const parts = splitForbiddenItems(forbiddenMatch[1]);
      parts.forEach((text, index) => {
        const itemId = toStablePointId(currentTheme, currentGrade.gradeBand, "forbidden", currentGrade.forbiddenCandidateItems.length + index + 1);
        const forbiddenItem = buildForbiddenItem({
          theme: currentTheme,
          gradeBand: currentGrade,
          itemId,
          text
        });
        currentGrade.forbiddenCandidateItems.push(forbiddenItem);
        currentGrade.reviewRequiredItems.push(buildReviewRequiredItem({
          theme: currentTheme,
          gradeBand: currentGrade,
          itemId,
          text,
          itemType: "forbidden_candidate_item",
          sourceLabel: "本学段绝对禁止内容",
          riskLevel: forbiddenItem.riskLevel,
          reviewReasons: [
            "禁止项必须人工确认后才能进入强约束",
            currentTheme.needsThemeMappingReview ? "主题映射仍待确认" : null
          ]
        }));
      });
      currentSection = null;
      continue;
    }

    if (currentSection === "themeCorePositioning") {
      currentTheme.themeCorePositioning = currentTheme.themeCorePositioning
        ? `${currentTheme.themeCorePositioning} ${paragraph}`.trim()
        : paragraph;
      continue;
    }

    if (!currentGrade) {
      continue;
    }

    if (currentSection === "coreCandidatePoints") {
      const pointId = toStablePointId(
        currentTheme,
        currentGrade.gradeBand,
        "core",
        currentGrade.coreCandidatePoints.length + 1
      );
      const point = buildCandidatePoint({
        theme: currentTheme,
        gradeBand: currentGrade,
        pointId,
        text: paragraph,
        sourceLabel: "必选核心动作点"
      });
      currentGrade.coreCandidatePoints.push(point);
      if (isHighRiskTheme(currentTheme.themeName) || isHighRiskText(paragraph) || point.ambiguity || currentTheme.needsThemeMappingReview) {
        currentGrade.reviewRequiredItems.push(buildReviewRequiredItem({
          theme: currentTheme,
          gradeBand: currentGrade,
          itemId: pointId,
          text: paragraph,
          itemType: "core_candidate_point",
          sourceLabel: "必选核心动作点",
          riskLevel: isHighRiskTheme(currentTheme.themeName) || isHighRiskText(paragraph) ? "high" : "normal",
          reviewReasons: [
            isHighRiskTheme(currentTheme.themeName) ? "高风险主题候选点必须先做业务复核" : null,
            isHighRiskText(paragraph) ? "候选点文本含高风险业务边界词" : null,
            point.ambiguity ? "原文表述存在含糊或外延过宽成分" : null,
            currentTheme.needsThemeMappingReview ? "主题映射仍待确认" : null
          ]
        }));
      }
      continue;
    }

    if (currentSection === "optionalSupportPoints") {
      const pointId = toStablePointId(
        currentTheme,
        currentGrade.gradeBand,
        "optional",
        currentGrade.optionalSupportPoints.length + 1
      );
      const point = buildCandidatePoint({
        theme: currentTheme,
        gradeBand: currentGrade,
        pointId,
        text: paragraph,
        sourceLabel: "可选补充动作点"
      });
      currentGrade.optionalSupportPoints.push(point);
      if (isHighRiskTheme(currentTheme.themeName) || isHighRiskText(paragraph) || point.ambiguity || currentTheme.needsThemeMappingReview) {
        currentGrade.reviewRequiredItems.push(buildReviewRequiredItem({
          theme: currentTheme,
          gradeBand: currentGrade,
          itemId: pointId,
          text: paragraph,
          itemType: "optional_support_point",
          sourceLabel: "可选补充动作点",
          riskLevel: isHighRiskTheme(currentTheme.themeName) || isHighRiskText(paragraph) ? "high" : "normal",
          reviewReasons: [
            isHighRiskTheme(currentTheme.themeName) ? "高风险主题候选点必须先做业务复核" : null,
            isHighRiskText(paragraph) ? "候选点文本含高风险业务边界词" : null,
            point.ambiguity ? "原文表述存在含糊或外延过宽成分" : null,
            currentTheme.needsThemeMappingReview ? "主题映射仍待确认" : null
          ]
        }));
      }
    }
  }

  return themes.map((theme) => ({
    themeId: theme.themeId,
    themeName: theme.themeName,
    sourceThemeLabel: theme.sourceThemeLabel,
    themeCorePositioning: theme.themeCorePositioning,
    sourceId: SOURCE_ID,
    authorityLevel: AUTHORITY_LEVEL,
    themeMappingStatus: theme.themeMappingStatus,
    needsThemeMappingReview: theme.needsThemeMappingReview,
    candidateThemeIds: theme.candidateThemeIds,
    mappingNotes: theme.mappingNotes,
    gradeBands: theme.gradeBands.map((gradeBand) => ({
      ...gradeBand,
      reviewRequiredItems: gradeBand.reviewRequiredItems.filter((item, index, list) => {
        const dedupeKey = `${item.itemId}:${item.itemType}`;
        return list.findIndex((candidate) => `${candidate.itemId}:${candidate.itemType}` === dedupeKey) === index;
      })
    }))
  }));
}

function countPool(pool) {
  const themes = pool.themes.length;
  const gradeBands = pool.themes.reduce((total, theme) => total + theme.gradeBands.length, 0);
  const coreCandidatePoints = pool.themes.reduce(
    (total, theme) => total + theme.gradeBands.reduce((sum, gradeBand) => sum + gradeBand.coreCandidatePoints.length, 0),
    0
  );
  const optionalSupportPoints = pool.themes.reduce(
    (total, theme) => total + theme.gradeBands.reduce((sum, gradeBand) => sum + gradeBand.optionalSupportPoints.length, 0),
    0
  );
  const forbiddenCandidateItems = pool.themes.reduce(
    (total, theme) => total + theme.gradeBands.reduce((sum, gradeBand) => sum + gradeBand.forbiddenCandidateItems.length, 0),
    0
  );
  const reviewRequiredItems = pool.themes.reduce(
    (total, theme) => total + theme.gradeBands.reduce((sum, gradeBand) => sum + gradeBand.reviewRequiredItems.length, 0),
    0
  );

  return {
    themeCount: themes,
    gradeBandSliceCount: gradeBands,
    coreCandidatePointCount: coreCandidatePoints,
    optionalSupportPointCount: optionalSupportPoints,
    forbiddenCandidateItemCount: forbiddenCandidateItems,
    reviewRequiredItemCount: reviewRequiredItems
  };
}

function buildReviewListMarkdown(pool, counts) {
  const unmappedThemes = pool.themes.filter((theme) => theme.needsThemeMappingReview);
  const highRiskThemes = pool.themes.filter((theme) => isHighRiskTheme(theme.themeName));
  const riskLines = [];
  const conflictLines = [];

  for (const theme of pool.themes) {
    for (const gradeBand of theme.gradeBands) {
      for (const item of gradeBand.reviewRequiredItems) {
        if (riskLines.length < 80) {
          riskLines.push(`- ${theme.themeName} / ${gradeBand.sourceGradeLabel} / ${item.sourceLabel} / ${item.text}`);
        }
      }
    }
  }

  conflictLines.push("- 防灾减灾与极端天气安全：原文主题宽于当前 runtime 的 extreme_weather_general_safety，不能直接等价。");
  conflictLines.push("- 居家安全：如“独自在家不给陌生人开门”存在明显学段边界争议，不能直接推广到所有学段。");
  conflictLines.push("- 网络安全与防电信诈骗：当前 Pack 有 network_safety，但“防电信诈骗”是否进入 dismissal_1m 需业务复核。");
  conflictLines.push("- 国家安全教育、心理健康安全：当前运行时虽已有 themeId，但高风险表达边界仍需逐条业务确认。");
  conflictLines.push("- 防拐骗与人身安全、禁毒与危险品安全、校园活动与课间安全、防性侵与自我保护安全、公共卫生与传染病防控安全：当前没有正式 Pack themeId，不得直接投到运行时合同。");

  const lines = [];
  lines.push("# 1530 全主题分学段动作点业务复核清单");
  lines.push("");
  lines.push("## 抽取概览");
  lines.push("");
  lines.push(`- 主题数：${counts.themeCount}`);
  lines.push(`- 学段切片数：${counts.gradeBandSliceCount}`);
  lines.push(`- coreCandidatePoints：${counts.coreCandidatePointCount}`);
  lines.push(`- optionalSupportPoints：${counts.optionalSupportPointCount}`);
  lines.push(`- forbiddenCandidateItems：${counts.forbiddenCandidateItemCount}`);
  lines.push(`- reviewRequiredItems：${counts.reviewRequiredItemCount}`);
  lines.push("");
  lines.push("## 无法直接映射到当前 Pack themeId 的主题");
  lines.push("");
  for (const theme of unmappedThemes) {
    lines.push(`- ${theme.themeName}：${theme.mappingNotes.join("；")}`);
  }
  lines.push("");
  lines.push("## 高风险主题与动作点");
  lines.push("");
  lines.push("- 以下方向必须先做业务复核，再考虑是否进入 PDE/DPF：医疗、心理、禁毒、防性侵、急救、国家安全、公共卫生、传染病。");
  lines.push("- 即便文档写成“必选核心动作点”，在当前阶段也只能解释为 DKB 候选点。");
  lines.push("");
  for (const theme of highRiskThemes) {
    lines.push(`### ${theme.themeName}`);
    lines.push("");
    const gradeBands = theme.gradeBands.map((gradeBand) => `- ${gradeBand.sourceGradeLabel}`);
    lines.push(...gradeBands);
    lines.push("");
  }
  lines.push("### reviewRequiredItems 示例");
  lines.push("");
  lines.push(...riskLines);
  lines.push("");
  lines.push("## 本学段绝对禁止内容清单");
  lines.push("");
  for (const theme of pool.themes) {
    lines.push(`### ${theme.themeName}`);
    lines.push("");
    for (const gradeBand of theme.gradeBands) {
      const forbiddenTexts = gradeBand.forbiddenCandidateItems.map((item) => item.text);
      lines.push(`- ${gradeBand.sourceGradeLabel}：${forbiddenTexts.join("；") || "（无）"}`);
    }
    lines.push("");
  }
  lines.push("## 容易引起年龄段争议的候选项");
  lines.push("");
  lines.push("- 居家安全 / 小学低段：独自在家不给陌生人开门，是否能外推到高段与初中，需要业务明确。");
  lines.push("- 交通安全 / 小学高段：未满12周岁不得道路骑行自行车、共享单车，需确认与当前 Pack 受众边界如何结合。");
  lines.push("- 公共卫生与传染病防控 / 初高中：涉及核酸、疫苗、流调、隔离等法定和医学边界，必须人工核定。");
  lines.push("- 国家安全教育 / 初高中：涉及法律义务和信息边界，不能直接作为日常轻提示模板。");
  lines.push("- 防性侵与自我保护安全 / 全学段：表达边界和年龄适配风险极高，必须逐条复核。");
  lines.push("");
  lines.push("## 与现有 Pack Contract 可能冲突的项");
  lines.push("");
  lines.push(...conflictLines);
  lines.push("");
  lines.push("## 使用边界");
  lines.push("");
  lines.push("- 该清单只服务 DKB 候选池、PDE/DPF 预处理和人工复核。");
  lines.push("- 不得直接写入 prompt、checker、repair、Pack runtime policy。");
  lines.push("- 禁止项也不能直接升级为运行时拦截。");
  lines.push("");
  return `${lines.join("\n")}\n`;
}

function buildExtractionNoteMarkdown(counts) {
  const lines = [];
  lines.push("# 全主题分学段动作点候选池抽取说明");
  lines.push("");
  lines.push("## 本次抽取做了什么");
  lines.push("");
  lines.push(`- 从 docx 抽取 ${counts.themeCount} 个主题。`);
  lines.push(`- 标准化为 ${counts.gradeBandSliceCount} 个学段切片。`);
  lines.push(`- 形成 ${counts.coreCandidatePointCount} 条 coreCandidatePoints、${counts.optionalSupportPointCount} 条 optionalSupportPoints、${counts.forbiddenCandidateItemCount} 条 forbiddenCandidateItems。`);
  lines.push("");
  lines.push("## 必须坚持的解释边界");
  lines.push("");
  lines.push("- 文档里的“必选核心动作点”在 DKB 中只解释为 `coreCandidatePoints`。");
  lines.push("- `coreCandidatePoints` 不等于运行时 `requiredCorePoints`。");
  lines.push("- 后续每次生成只能由 Pack Contract 投影一个很小的 generation slice。");
  lines.push("- 禁止项必须人工确认后才能进入强约束。");
  lines.push("- 本任务不改变正式输出。");
  lines.push("");
  lines.push("## 本次没有做什么");
  lines.push("");
  lines.push("- 没有改 PMA。");
  lines.push("- 没有改 Active Context。");
  lines.push("- 没有改 RNC。");
  lines.push("- 没有改 TR。");
  lines.push("- 没有改 checker。");
  lines.push("- 没有改 repair / finisher。");
  lines.push("- 没有改 prompt 文案。");
  lines.push("- 没有把任何动作点直接写成 blocking required point。");
  lines.push("- 没有把任何“绝对禁止内容”直接变成运行时拦截。");
  lines.push("");
  lines.push("## 主题映射说明");
  lines.push("");
  lines.push("- 能直接映射到当前 Pack themeId 的主题，记录 `themeId`。");
  lines.push("- 语义仍有偏差或当前 Pack 不存在正式 themeId 的主题，保留原文主题名，并标记 `needsThemeMappingReview`。");
  lines.push("- 即便已经映射，也不代表可以直接进入 runtime contract。");
  lines.push("");
  return `${lines.join("\n")}\n`;
}

function buildPool(themes) {
  return {
    schemaVersion: "school_safety_1530_grade_action_candidate_pool_v1",
    sourceId: SOURCE_ID,
    authorityLevel: AUTHORITY_LEVEL,
    generatedAt: new Date().toISOString(),
    themes
  };
}

function main() {
  ensureDir(path.dirname(candidatePoolPath));
  ensureDir(path.dirname(reviewListPath));
  ensureDir(path.dirname(extractionNotePath));

  const manifest = readJson(manifestPath);
  const sourceExists = Array.isArray(manifest.sources)
    && manifest.sources.some((item) => item.sourceId === SOURCE_ID);
  if (!sourceExists) {
    throw new Error(`sourceId ${SOURCE_ID} 未在 source-manifest.v1.json 中登记。`);
  }

  const paragraphs = readDocxParagraphs(sourceDocxPath);
  const themes = parseDocxToPool(paragraphs);
  const pool = buildPool(themes);
  const counts = countPool(pool);
  const reviewMarkdown = buildReviewListMarkdown(pool, counts);
  const extractionNoteMarkdown = buildExtractionNoteMarkdown(counts);

  writeJson(candidatePoolPath, pool);
  fs.writeFileSync(reviewListPath, reviewMarkdown, "utf8");
  fs.writeFileSync(extractionNotePath, extractionNoteMarkdown, "utf8");

  process.stdout.write(
    `${JSON.stringify(
      {
        sourceId: SOURCE_ID,
        authorityLevel: AUTHORITY_LEVEL,
        counts,
        outputPaths: {
          candidatePoolPath,
          reviewListPath,
          extractionNotePath
        }
      },
      null,
      2
    )}\n`
  );
}

if (require.main === module) {
  main();
}
