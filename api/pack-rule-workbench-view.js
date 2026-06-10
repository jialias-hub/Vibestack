"use strict";

const {
  WORKBENCH_CHROME_STYLE,
  renderWorkbenchTopNav
} = require("./workbench-chrome");

const SERVER_DIFF_LABELS = {
  requiredChanged: "核心要求有变化",
  candidateChanged: "补充要点有变化",
  optionalChanged: "补充信息有变化",
  deliveryProfileChanged: "数量边界有变化",
  audienceProfileChanged: "表达对象有变化",
  expressionPolicyChanged: "表达口径有变化",
  dynamicFactRequirementsChanged: "事实要求有变化",
  contextualContentChanged: "背景说明有变化"
};

const DELIVERY_LABELS = {
  dismissal_1m: "即时短提醒",
  weekly_5m: "周度短讲",
  holiday_30m: "专题长提醒"
};

const TONE_LABELS = {
  warm_simple_child_facing: "温和、简短、面向低龄对象",
  friendly_direct: "自然、直接",
  audience_friendly_direct: "自然、直接"
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

function serializeForInlineScript(value) {
  return JSON.stringify(value ?? null)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function formatStatusLabelForView(value) {
  if (value === "blocked_preview_only_draft") return "仅可预览，不能直接生效";
  if (value === "prepared") return "现行规则可用";
  if (value === "ready") return "可进入人工确认";
  if (value === "failed") return "当前状态异常";
  if (value === "completed") return "当前流程已完成";
  return "状态待确认";
}

function humanizeDeliveryLabel(value) {
  return DELIVERY_LABELS[value] || value || "";
}

function humanizeToneLabel(value) {
  return TONE_LABELS[value] || value || "";
}

function issueHeadingForView(issue) {
  if (issue?.severity === "blocking") return "先处理这项问题";
  if (issue?.severity === "review") return "需要人工确认";
  if (issue?.severity === "warning") return "建议再看一眼";
  return "需要关注";
}

function renderOptionTags(options = [], selectedValue = "", kind = "") {
  return (options || []).map((option) => {
    const selected = option.value === selectedValue ? " selected" : "";
    const rawLabel = option.label || option.value;
    const label = kind === "delivery" && rawLabel === option.value
      ? humanizeDeliveryLabel(option.value)
      : rawLabel;
    return `<option value="${escapeHtml(option.value)}"${selected}>${escapeHtml(label)}</option>`;
  }).join("");
}

function activeSelectionLabelsForView(viewModel) {
  const options = viewModel?.selectorOptions || {};
  const selected = viewModel?.selection || {};
  const groups = [
    ["contextProfiles", selected.contextProfileRef],
    ["deliveryProfiles", selected.deliveryProfileRef],
    ["audienceProfiles", selected.audienceProfileRef],
    ["audienceSegments", selected.audienceSegmentRef]
  ];
  return groups.map(([key, value]) => {
    const item = (options[key] || []).find((option) => option.value === value);
    if (!item) return key === "deliveryProfiles" ? humanizeDeliveryLabel(value) : value;
    const rawLabel = item.label || item.value;
    if (key === "deliveryProfiles" && rawLabel === item.value) {
      return humanizeDeliveryLabel(item.value);
    }
    return rawLabel;
  }).filter(Boolean);
}

function renderSelectionSummaryHtml(viewModel) {
  if (!viewModel) return "";
  const labels = activeSelectionLabelsForView(viewModel);
  const targetPack = viewModel.targetPack || {};
  const extras = [
    targetPack.editableScope === "draft_preview_only" ? "预览模式" : ""
  ].filter(Boolean);
  return labels.concat(extras).map((item) => (
    `<span class="summary-pill">${escapeHtml(item)}</span>`
  )).join("");
}

function renderBoundaryRowsHtml(viewModel) {
  const boundary = viewModel?.reviewBoundary || {};
  return [
    ["直接改正式配置", boundary.canAffectPack ? "是" : "否"],
    ["需要人工确认", boundary.requiresHumanReview ? "是" : "否"],
    ["可直接生效", boundary.canPublish ? "是" : "否"]
  ].map(([label, value]) => (
    `<div class="boundary-row"><span>${escapeHtml(label)}</span><span>${escapeHtml(value)}</span></div>`
  )).join("");
}

function truncateViewText(value, maxLength = 34) {
  const text = String(value || "").trim();
  if (!text) return "";
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}...` : text;
}

function summarizeSceneDecisionForView(viewModel) {
  const issues = viewModel?.diagnostics?.validationIssues || [];
  const diffSummary = viewModel?.diffSummary || {};
  const changedKeys = Object.keys(diffSummary).filter((key) => diffSummary[key]);
  const blockingCount = issues.filter((item) => item.severity === "blocking").length;
  const reviewCount = issues.filter((item) => item.severity === "review").length;

  if (blockingCount > 0) {
    return {
      headline: "先处理风险",
      explanation: "当前有阻断项，先处理再继续。",
      nextActionTitle: "去状态页处理",
      nextActionDetail: `当前有 ${blockingCount + reviewCount} 项待处理。`,
      toneClass: "danger",
      changedKeys
    };
  }

  if (reviewCount > 0 || changedKeys.length > 0) {
    return {
      headline: "先确认这次改动",
      explanation: changedKeys.length > 0
        ? "当前草案已经改过，建议先确认影响范围。"
        : "当前没有阻断项，但还有内容需要人工确认。",
      nextActionTitle: "去状态页确认",
      nextActionDetail: reviewCount > 0
        ? `当前有 ${reviewCount} 项待确认。`
        : `当前有 ${changedKeys.length} 处改动。`,
      toneClass: "warning",
      changedKeys
    };
  }

  return {
    headline: "当前内容已就绪",
    explanation: "场景已对上，可以继续去草案或影响页查看。",
    nextActionTitle: "继续看草案",
    nextActionDetail: "先调整内容，再看影响结果。",
    toneClass: "ok",
    changedKeys
  };
}

function renderSceneOverviewCardsHtml(viewModel, sceneIntent = "") {
  if (!viewModel) {
    return [
      ["当前场景", "等待读取", "请先选择筛选条件。", ""],
      ["当前判断", "等待读取", "页面会在读取后列出当前内容。", ""],
      ["适用内容", "--", "等规则加载后显示。", ""],
      ["下一步", "等待刷新", "读取后再决定下一步。", ""]
    ].map(([label, value, note, tone]) => (
      `<article class="scene-summary-card${tone ? ` ${tone}` : ""}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong><p>${escapeHtml(note)}</p></article>`
    )).join("");
  }

  const labels = activeSelectionLabelsForView(viewModel);
  const ruleSet = viewModel.currentRuleSet || {};
  const decision = summarizeSceneDecisionForView(viewModel);
  const requiredCount = Array.isArray(ruleSet.requiredCorePoints) ? ruleSet.requiredCorePoints.length : 0;
  const candidateCount = Array.isArray(ruleSet.candidateCorePoints) ? ruleSet.candidateCorePoints.length : 0;
  const optionalCount = Array.isArray(ruleSet.optionalSupportPoints) ? ruleSet.optionalSupportPoints.length : 0;
  const totalCount = requiredCount + candidateCount + optionalCount;
  const cards = [
    {
      label: "当前场景",
      value: labels[0] || "未选择",
      note: labels.slice(1).join(" · ") || "请先选择筛选条件。"
    },
    {
      label: "当前判断",
      value: decision.headline,
      note: decision.explanation,
      tone: decision.toneClass
    },
    {
      label: "适用内容",
      value: `${totalCount} 条`,
      note: `核心要求 ${requiredCount} 条 · 补充要点 ${candidateCount} 条 · 补充信息 ${optionalCount} 条`
    },
    {
      label: sceneIntent ? "补充说明" : "下一步",
      value: sceneIntent ? truncateViewText(sceneIntent, 30) : decision.nextActionTitle,
      note: sceneIntent ? "本次查看重点。" : decision.nextActionDetail
    }
  ];

  return cards.map((card) => (
    `<article class="scene-summary-card${card.tone ? ` ${escapeHtml(card.tone)}` : ""}"><span>${escapeHtml(card.label)}</span><strong>${escapeHtml(card.value)}</strong><p>${escapeHtml(card.note)}</p></article>`
  )).join("");
}

function renderSceneContentSummaryHtml(viewModel) {
  const ruleSet = viewModel?.currentRuleSet || {};
  const expressionRows = [
    humanizeToneLabel(ruleSet.audienceProfile?.toneRequirement),
    (ruleSet.audienceProfile?.addressSignals || []).join("、"),
    (ruleSet.audienceProfile?.openingSignals || []).join("、")
  ].filter(Boolean);
  const items = [
    {
      label: "必须保留",
      count: Array.isArray(ruleSet.requiredCorePoints) ? ruleSet.requiredCorePoints.length : 0,
      text: (ruleSet.requiredCorePoints || []).slice(0, 2).map((point) => point.text).filter(Boolean).join("；")
    },
    {
      label: "可补充要点",
      count: Array.isArray(ruleSet.candidateCorePoints) ? ruleSet.candidateCorePoints.length : 0,
      text: (ruleSet.candidateCorePoints || []).slice(0, 2).map((point) => point.text).filter(Boolean).join("；")
    },
    {
      label: "补充信息",
      count: Array.isArray(ruleSet.optionalSupportPoints) ? ruleSet.optionalSupportPoints.length : 0,
      text: (ruleSet.optionalSupportPoints || []).slice(0, 2).map((point) => point.text).filter(Boolean).join("；")
    },
    {
      label: "表达口径",
      count: expressionRows.length,
      text: expressionRows.join(" · ")
    }
  ];

  return items.map((item) => (
    `<article class="scene-list-item"><div class="scene-list-meta"><span>${escapeHtml(item.label)}</span><span>${escapeHtml(item.count ? `${item.count} 项` : "待补充")}</span></div><strong>${escapeHtml(item.text || "当前没有这一类内容。")}</strong></article>`
  )).join("");
}

function renderSceneFocusSummaryHtml(viewModel, sceneIntent = "") {
  const boundary = viewModel?.reviewBoundary || {};
  const decision = summarizeSceneDecisionForView(viewModel);
  const issues = viewModel?.diagnostics?.validationIssues || [];
  const focusItems = [];

  if (sceneIntent) {
    focusItems.push({
      label: "本次重点",
      title: sceneIntent,
      note: "只作为本次查看备注。"
    });
  }

  focusItems.push({
    label: "处理边界",
    title: boundary.canPublish ? "允许直接生效" : "仍需人工确认",
    note: [
      boundary.canAffectPack ? "允许改正式配置" : "只改草案",
      boundary.requiresHumanReview ? "需要人工确认" : "可继续下发",
      boundary.canPublish ? "可直接生效" : "不能直接生效"
    ].join(" · ")
  });

  if (issues.length) {
    for (const issue of issues.slice(0, 2)) {
      focusItems.push({
        label: issueHeadingForView(issue),
        title: issue.message,
        note: issue.severity === "blocking" ? "需要先处理。" : "建议人工再确认。"
      });
    }
  } else {
    focusItems.push({
      label: "当前提醒",
      title: "当前没有需要先处理的问题",
      note: "可以继续查看草案或影响。"
    });
  }

  focusItems.push({
    label: "下一步",
    title: decision.nextActionTitle,
    note: decision.changedKeys.length
      ? decision.changedKeys.slice(0, 3).map((key) => (SERVER_DIFF_LABELS[key] || "有一项变化").replace("有变化", "已调整")).join(" · ")
      : decision.nextActionDetail
  });

  return focusItems.map((item) => (
    `<article class="scene-list-item"><div class="scene-list-meta"><span>${escapeHtml(item.label)}</span></div><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.note)}</p></article>`
  )).join("");
}

function renderDecisionView(viewModel) {
  if (!viewModel) {
    return {
      badgeText: "等待读取",
      badgeClass: "status-pill neutral",
      summaryHtml: "",
      changeSummaryHtml: ""
    };
  }
  const issues = viewModel.diagnostics?.validationIssues || [];
  const diffSummary = viewModel.diffSummary || {};
  const changedKeys = Object.keys(diffSummary).filter((key) => diffSummary[key]);
  const blockingCount = issues.filter((item) => item.severity === "blocking").length;
  const reviewCount = issues.filter((item) => item.severity === "review").length;
  const headline = blockingCount > 0
    ? "先处理问题"
    : changedKeys.length > 0
      ? "可提交人工确认"
      : "当前没有新变更";
  const explanation = blockingCount > 0
    ? "有问题未处理，先修正再继续。"
    : changedKeys.length > 0
      ? "本次改动只影响草案预览，不会直接生效。"
      : "现行规则和当前草案一致。";
  const status = formatStatusLabelForView(viewModel.diagnostics?.preview?.formalMainlineStatus);
  const badgeClass = "status-pill " + (blockingCount > 0 ? "danger" : changedKeys.length > 0 ? "warning" : "neutral");
  const summaryHtml = [
    '<div class="decision-headline">',
    `<strong>${escapeHtml(headline)}</strong>`,
    `<p class="decision-footnote">${escapeHtml(explanation)}</p>`,
    "</div>",
    '<div class="decision-grid">',
    `<div class="decision-card"><span>草案状态</span><strong>${escapeHtml(status)}</strong></div>`,
    `<div class="decision-card"><span>变更项</span><strong>${escapeHtml(changedKeys.length || 0)}</strong></div>`,
    `<div class="decision-card"><span>待确认</span><strong>${escapeHtml(reviewCount + blockingCount)}</strong></div>`,
    "</div>"
  ].join("");
  const changeSummaryHtml = changedKeys.length
    ? changedKeys.slice(0, 4).map((key) => (
      `<div class="change-card"><span>变更范围</span><strong>${escapeHtml((SERVER_DIFF_LABELS[key] || "有一项内容发生变化").replace("有变化", ""))}</strong></div>`
    )).join("")
    : '<div class="empty-state">当前没有新的变更范围。</div>';
  return {
    badgeText: status,
    badgeClass,
    summaryHtml,
    changeSummaryHtml
  };
}

function renderRuleMetricsHtml(viewModel) {
  const ruleSet = viewModel?.currentRuleSet || {};
  const selectorOptions = viewModel?.selectorOptions || {};
  const requiredCount = Array.isArray(ruleSet.requiredCorePoints) ? ruleSet.requiredCorePoints.length : 0;
  const candidateCount = Array.isArray(ruleSet.candidateCorePoints) ? ruleSet.candidateCorePoints.length : 0;
  const optionalCount = Array.isArray(ruleSet.optionalSupportPoints) ? ruleSet.optionalSupportPoints.length : 0;
  const templateCount = Array.isArray(selectorOptions.factCapabilityTemplates) ? selectorOptions.factCapabilityTemplates.length : 0;
  return [
    ["核心要求", requiredCount],
    ["补充要点", candidateCount],
    ["补充信息", optionalCount],
    ["可用模板", templateCount]
  ].map(([label, value]) => (
    `<div class="metric-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`
  )).join("");
}

function renderRuleListHtml(viewModel) {
  const ruleSet = viewModel?.currentRuleSet || {};
  const groups = [
    ["必须保留", ruleSet.requiredCorePoints],
    ["可补充要点", ruleSet.candidateCorePoints],
    ["补充信息", ruleSet.optionalSupportPoints]
  ];
  const ruleHtml = groups.map(([title, points]) => {
    const safePoints = points || [];
    const items = safePoints.slice(0, 2).map((point) => (
      `<div class="rule-item"><strong>${escapeHtml(point.text)}</strong></div>`
    )).join("");
    const rest = safePoints.length > 2
      ? `<div class="rule-item rule-item-quiet"><small>其余 ${escapeHtml(safePoints.length - 2)} 条在现行规则中查看</small></div>`
      : "";
    return `<section class="rule-section"><h3>${escapeHtml(title)}<span class="section-count">${escapeHtml(safePoints.length)}</span></h3><div class="rule-items">${
      items || '<div class="empty-state">当前没有这一类内容。</div>'
    }${rest}</div></section>`;
  }).join("");

  const expression = ruleSet.expressionPolicy || {};
  const audience = ruleSet.audienceProfile || {};
  const expressionRows = [
    ["整体语气", humanizeToneLabel(audience.toneRequirement)],
    ["优先称呼", (audience.addressSignals || []).join("、")],
    ["开头参考", (audience.openingSignals || []).join("、")]
  ].filter((item) => item[1]);
  const expressionHtml = expressionRows.length
    ? `<section class="rule-section"><h3>表达口径<span class="section-count">${escapeHtml(expressionRows.length)}</span></h3><div class="rule-items">${expressionRows.map(([title, value]) => (
      `<div class="rule-item"><strong>${escapeHtml(title)}</strong><small>${escapeHtml(value)}</small></div>`
    )).join("")}</div></section>`
    : "";
  return ruleHtml + expressionHtml;
}

function renderIssuesHtml(viewModel) {
  const issues = viewModel?.diagnostics?.validationIssues || [];
  return issues.length
    ? issues.map((issue) => (
      `<div class="issue ${escapeHtml(issue?.severity === "blocking" ? "danger" : issue?.severity === "review" ? "review" : issue?.severity === "warning" ? "warning" : "neutral")}"><strong>${escapeHtml(issueHeadingForView(issue))}</strong><p>${escapeHtml(issue.message)}</p></div>`
    )).join("")
    : '<div class="issue-note">当前没有需要先处理的问题。</div>';
}

function renderDiffSummaryHtml(viewModel) {
  const entries = Object.entries(viewModel?.diffSummary || {}).filter(([, value]) => value);
  return entries.length
    ? entries.map(([key]) => (
      `<span class="tag">${escapeHtml((SERVER_DIFF_LABELS[key] || "一项内容").replace("有变化", "已改"))}</span>`
    )).join("")
    : '<span class="tag ok">当前没有新的变更范围</span>';
}

function renderFactTemplateListHtml(viewModel) {
  const templates = viewModel?.selectorOptions?.factCapabilityTemplates || [];
  return templates.length
    ? templates.map((template, index) => (
      `<div class="template-item"><strong>${escapeHtml(template.label || template.templateId)}</strong><small>${escapeHtml(template.description || template.templateId)}</small><div class="button-row"><button class="button secondary" type="button" data-template-index="${escapeHtml(index)}">直接加入</button></div></div>`
    )).join("")
    : '<div class="empty-state">当前没有可直接套用的事实模板。</div>';
}

function renderPreviewView(viewModel) {
  if (!viewModel) {
    return {
      badgeText: "等待读取",
      badgeClass: "status-pill neutral",
      summaryHtml: "",
      promptText: "等待读取。",
      technicalHtml: ""
    };
  }
  const preview = viewModel.preview?.ruleSet || {};
  const prompt = preview.firstDraftPrompt || {};
  const sections = preview.modelFacingDraft?.sections || [];
  const issueCount = (viewModel.diagnostics?.validationIssues || []).length;
  const changedCount = Object.values(viewModel.diffSummary || {}).filter(Boolean).length;
  const badgeText = issueCount > 0 ? "先处理问题" : changedCount > 0 ? "已有明确变化" : "暂未改动";
  const summaryHtml = [
    `<div class="preview-card"><span>影响判断</span><strong>${escapeHtml(
      issueCount > 0
        ? "先处理问题"
        : changedCount > 0
          ? "本次草案会影响输出口径"
          : "当前没有新的影响变化"
    )}</strong></div>`,
    '<div class="prompt-stats">',
    `<div class="preview-card"><span>变更范围</span><strong>${escapeHtml(changedCount)} 项</strong></div>`,
    `<div class="preview-card"><span>待处理</span><strong>${escapeHtml(issueCount)} 项</strong></div>`,
    `<div class="preview-card"><span>新增说明</span><strong>${escapeHtml(sections.length)} 段</strong></div>`,
    "</div>"
  ].join("");
  const technicalHtml = [
    ["正式规则状态", formatStatusLabelForView(viewModel.diagnostics?.current?.formalMainlineStatus)],
    ["草案状态", formatStatusLabelForView(viewModel.diagnostics?.preview?.formalMainlineStatus)],
    ["生成说明状态", viewModel.diagnostics?.preview?.firstDraftMessageStatus || "未声明"],
    ["上下文准备情况", viewModel.diagnostics?.preview?.activeContextStatus || "未声明"],
    ["允许直接改正式配置", viewModel.reviewBoundary?.canWritePackFile ? "允许" : "不允许"]
  ].map(([label, value]) => (
    `<div class="technical-row"><span>${escapeHtml(label)}</span><span>${escapeHtml(value)}</span></div>`
  )).join("");
  return {
    badgeText,
    badgeClass: "status-pill " + (issueCount > 0 ? "warning" : "neutral"),
    summaryHtml,
    promptText: `系统说明：\n${prompt.system || ""}\n\n任务说明：\n${prompt.user || ""}`,
    technicalHtml
  };
}

function renderPackRuleWorkbenchShell(options = {}) {
  const initialViewModel = options.initialViewModel || null;
  const initialDecision = renderDecisionView(initialViewModel);
  const initialPreview = renderPreviewView(initialViewModel);
  const initialDraft = initialViewModel?.ruleDraft || initialViewModel?.currentRuleDraft || {};
  const initialViewModelScript = serializeForInlineScript(initialViewModel);
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>TAD OS Pack 规则工作台</title>
    <style>
      :root {
        color-scheme: dark;
        --page: #111512;
        --page-strong: #171c19;
        --panel: rgba(24, 31, 27, 0.94);
        --panel-strong: #202722;
        --panel-soft: rgba(29, 37, 32, 0.88);
        --ink: #edf1e7;
        --muted: #9ba59b;
        --forest: #87b19a;
        --forest-strong: #9bc1ab;
        --moss: #25352c;
        --moss-strong: #304238;
        --amber: #d0a15d;
        --amber-soft: rgba(93, 70, 35, 0.42);
        --rose: #dd8f87;
        --rose-soft: rgba(104, 50, 45, 0.42);
        --line: rgba(237, 241, 231, 0.09);
        --line-strong: rgba(237, 241, 231, 0.16);
        --radius-xl: 18px;
        --radius-lg: 16px;
        --radius-md: 12px;
        --radius-sm: 10px;
        --ease: cubic-bezier(0.22, 1, 0.36, 1);
        --workbench-nav-bg: rgba(24, 31, 27, 0.84);
        --workbench-nav-line: rgba(237, 241, 231, 0.09);
        --workbench-nav-mark-bg: rgba(237, 241, 231, 0.1);
        --workbench-nav-mark-ink: #edf1e7;
        --workbench-nav-muted: #9ba59b;
        --workbench-nav-pill-bg: rgba(255, 255, 255, 0.04);
        --workbench-nav-pill-line: rgba(237, 241, 231, 0.12);
        --workbench-nav-pill-active-bg: #edf1e7;
        --workbench-nav-pill-active-line: #edf1e7;
        --workbench-nav-pill-active-ink: #1b231f;
      }

      * {
        box-sizing: border-box;
      }

      html {
        scroll-behavior: smooth;
      }

      body {
        margin: 0;
        min-height: 100vh;
        color: var(--ink);
        font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
        background: linear-gradient(180deg, var(--page-strong) 0%, var(--page) 100%);
      }

      ${WORKBENCH_CHROME_STYLE}

      button,
      input,
      select,
      textarea {
        font: inherit;
      }

      button,
      select,
      input,
      textarea {
        border: 1px solid var(--line);
      }

      button {
        min-height: 42px;
        cursor: pointer;
      }

      button:focus-visible,
      select:focus-visible,
      input:focus-visible,
      textarea:focus-visible,
      summary:focus-visible {
        outline: 3px solid rgba(29, 71, 59, 0.16);
        outline-offset: 2px;
      }

      .shell {
        width: min(1520px, calc(100vw - 40px));
        margin: 0 auto 0 120px;
        padding: 18px 0 40px;
      }

      .workspace-shell {
        width: 100%;
        min-height: 100vh;
      }

      .workspace-sidebar {
        position: fixed;
        top: 0;
        left: 0;
        bottom: 0;
        width: 104px;
        display: grid;
        align-content: start;
        gap: 18px;
        padding: 18px 14px 24px;
        border-right: 1px solid var(--line);
        background:
          linear-gradient(180deg, rgba(20, 26, 23, 0.98), rgba(17, 21, 18, 0.96));
        z-index: 5;
      }

      .workspace-sidebar-brand {
        display: grid;
        justify-items: center;
        gap: 8px;
        padding: 10px 6px 4px;
      }

      .workspace-brand-mark {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 48px;
        height: 48px;
        border-radius: 16px;
        background: rgba(135, 177, 154, 0.12);
        color: var(--ink);
        font-size: 14px;
        font-weight: 800;
      }

      .workspace-brand-copy {
        color: var(--muted);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.04em;
      }

      .workspace-sidebar-nav {
        display: grid;
        gap: 10px;
      }

      .workspace-nav-button {
        display: grid;
        place-items: center;
        min-height: 48px;
        padding: 0 10px;
        border-radius: 16px;
        border: 1px solid transparent;
        background: rgba(255, 255, 255, 0.03);
        color: var(--muted);
        font-size: 13px;
        font-weight: 700;
        transition:
          transform 180ms var(--ease),
          border-color 180ms var(--ease),
          background 180ms var(--ease),
          color 180ms var(--ease);
      }

      .workspace-nav-button:hover {
        transform: translateX(2px);
        color: var(--ink);
        background: rgba(255, 255, 255, 0.05);
      }

      .workspace-nav-button.active {
        color: var(--ink);
        border-color: rgba(135, 177, 154, 0.26);
        background: rgba(135, 177, 154, 0.12);
      }

      .topbar,
      .selection-panel,
      .panel {
        border: 1px solid var(--line);
        border-radius: var(--radius-xl);
        background: var(--panel);
      }

      .topbar {
        padding: 20px 22px;
        background:
          linear-gradient(180deg, rgba(24, 31, 27, 0.96), rgba(24, 31, 27, 0.92));
      }

      .topbar-main {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 24px;
      }

      .title-cluster {
        min-width: 0;
        display: grid;
        gap: 10px;
      }

      .eyebrow,
      .eyebrow-muted,
      .summary-pill,
      .status-pill,
      .tag,
      .mini-tag {
        display: inline-flex;
        align-items: center;
        white-space: nowrap;
        border-radius: 999px;
      }

      .eyebrow,
      .eyebrow-muted {
        padding: 6px 10px;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.04em;
      }

      .eyebrow {
        width: fit-content;
        background: rgba(135, 177, 154, 0.12);
        color: var(--forest-strong);
      }

      h1 {
        margin: 0;
        font-size: clamp(26px, 3vw, 36px);
        line-height: 1.18;
        letter-spacing: 0;
        color: var(--ink);
      }

      .boundary-card {
        min-width: 360px;
        display: grid;
        gap: 10px;
        padding: 14px 16px;
        border: 1px solid var(--line);
        border-radius: var(--radius-lg);
        background: var(--panel-soft);
      }

      .boundary-card strong {
        font-size: 13px;
        color: var(--ink);
      }

      .boundary-card p {
        margin: 0;
        color: var(--muted);
        font-size: 13px;
        line-height: 1.58;
      }

      .boundary-list {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
      }

      .boundary-row {
        display: grid;
        gap: 4px;
        padding: 10px 12px;
        border-radius: var(--radius-md);
        background: rgba(135, 177, 154, 0.07);
        border: 1px solid rgba(237, 241, 231, 0.06);
      }

      .boundary-row span:first-child {
        color: var(--muted);
        font-size: 11px;
        line-height: 1.45;
      }

      .boundary-row span:last-child {
        color: var(--ink);
        font-size: 13px;
        font-weight: 700;
      }

      .selection-summary {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }

      .selection-summary-inline {
        margin-top: 2px;
      }

      .summary-pill {
        padding: 6px 10px;
        background: rgba(237, 241, 231, 0.05);
        color: var(--ink);
        font-size: 12px;
        font-weight: 700;
      }

      .selection-panel {
        margin-top: 14px;
        padding: 14px 16px;
        background: rgba(20, 26, 23, 0.92);
      }

      .selection-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(150px, 1fr)) auto;
        gap: 12px;
        align-items: end;
      }

      label {
        display: grid;
        gap: 6px;
        color: var(--muted);
        font-size: 12px;
        font-weight: 700;
      }

      .field-label {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }

      select,
      input,
      textarea {
        width: 100%;
        min-width: 0;
        border-radius: var(--radius-md);
        background: var(--panel-strong);
        color: var(--ink);
        padding: 11px 12px;
        outline: none;
        transition: border-color 180ms var(--ease), background 180ms var(--ease);
      }

      textarea {
        min-height: 124px;
        resize: vertical;
        line-height: 1.62;
      }

      select:focus,
      input:focus,
      textarea:focus {
        border-color: rgba(135, 177, 154, 0.45);
        background: #242d27;
      }

      .feedback {
        margin-top: 14px;
        border: 1px solid var(--line);
        border-radius: var(--radius-md);
        background: rgba(27, 35, 31, 0.9);
        padding: 12px 14px;
        line-height: 1.6;
      }

      .feedback.is-error {
        border-color: rgba(155, 74, 66, 0.18);
        background: rgba(239, 214, 209, 0.72);
        color: var(--rose);
      }

      .feedback.is-info {
        color: var(--forest);
      }

      .button-row,
      .action-row {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }

      .button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 12px;
        background: #2b3b33;
        color: var(--ink);
        padding: 11px 16px;
        font-weight: 800;
        transition: background 180ms var(--ease), border-color 180ms var(--ease), transform 180ms var(--ease);
      }

      .button:hover {
        background: #34473d;
        transform: translateY(-1px);
      }

      .button.secondary {
        background: transparent;
        color: var(--muted);
        border-color: var(--line-strong);
      }

      .button.secondary:hover {
        background: rgba(237, 241, 231, 0.04);
        color: var(--ink);
      }

      .button.ghost {
        background: rgba(255, 255, 255, 0.03);
        color: var(--muted);
        border-color: rgba(237, 241, 231, 0.06);
      }

      .button.ghost:hover {
        background: rgba(255, 255, 255, 0.05);
        color: var(--ink);
      }

      .button[disabled] {
        cursor: wait;
        opacity: 0.72;
        transform: none;
      }

      .overview-layout {
        display: grid;
        grid-template-columns: minmax(0, 1.15fr) minmax(320px, 0.85fr);
        gap: 16px;
        margin-top: 16px;
        align-items: start;
      }

      .workbench-layout {
        display: grid;
        grid-template-columns: minmax(0, 1.22fr) minmax(320px, 0.78fr);
        gap: 18px;
        margin-top: 16px;
        align-items: start;
      }

      .workspace-pages {
        margin-top: 16px;
      }

      .workspace-page {
        display: none;
      }

      .workspace-page.is-active {
        display: block;
        animation: rise-in 220ms var(--ease);
      }

      .page-stack {
        display: grid;
        gap: 16px;
      }

      .page-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
        padding: 2px 2px 0;
      }

      .page-title-block {
        display: grid;
        gap: 6px;
        min-width: 0;
      }

      .page-kicker {
        color: var(--muted);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.04em;
      }

      .page-title {
        margin: 0;
        color: var(--ink);
        font-size: 26px;
        line-height: 1.18;
      }

      .page-note {
        margin: 0;
        color: var(--muted);
        font-size: 14px;
        line-height: 1.6;
      }

      .page-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        justify-content: flex-end;
      }

      .scene-results-panel,
      .scene-composer-panel {
        overflow: hidden;
      }

      .scene-results-panel {
        padding-bottom: 18px;
      }

      .scene-results-body {
        display: grid;
        gap: 14px;
        padding: 16px 18px 0;
      }

      .scene-summary-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 12px;
      }

      .scene-summary-card,
      .scene-detail-card,
      .scene-list-item {
        min-width: 0;
        border: 1px solid rgba(237, 241, 231, 0.06);
        border-radius: var(--radius-md);
        background: rgba(255, 255, 255, 0.03);
      }

      .scene-summary-card {
        display: grid;
        align-content: start;
        gap: 8px;
        min-height: 138px;
        padding: 14px;
      }

      .scene-summary-card span,
      .scene-list-meta span,
      .field-help {
        color: var(--muted);
        font-size: 11px;
        font-weight: 700;
        line-height: 1.45;
      }

      .scene-summary-card strong {
        font-size: 20px;
        line-height: 1.3;
        overflow-wrap: break-word;
      }

      .scene-summary-card p,
      .scene-list-item p {
        margin: 0;
        color: var(--muted);
        font-size: 13px;
        line-height: 1.58;
      }

      .scene-summary-card.ok {
        border-color: rgba(135, 177, 154, 0.22);
        background: rgba(135, 177, 154, 0.08);
      }

      .scene-summary-card.warning {
        border-color: rgba(200, 163, 94, 0.24);
        background: rgba(200, 163, 94, 0.1);
      }

      .scene-summary-card.danger {
        border-color: rgba(155, 74, 66, 0.22);
        background: rgba(155, 74, 66, 0.12);
      }

      .scene-detail-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
      }

      .scene-detail-card {
        display: grid;
        gap: 12px;
        align-content: start;
        min-height: 100%;
        padding: 14px;
      }

      .scene-card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }

      .scene-list-grid,
      .scene-list {
        display: grid;
        gap: 10px;
      }

      .scene-list-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .scene-list-item {
        display: grid;
        gap: 8px;
        align-content: start;
        padding: 12px;
        min-height: 108px;
      }

      .scene-list-meta {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }

      .scene-list-item strong {
        font-size: 13px;
        line-height: 1.58;
        overflow-wrap: break-word;
      }

      .scene-composer-panel {
        margin-top: 0;
        padding: 18px;
        display: grid;
        gap: 14px;
      }

      .scene-composer-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
      }

      .scene-composer-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 12px;
      }

      .scene-intent-field {
        display: grid;
        gap: 8px;
      }

      .scene-intent-field textarea {
        min-height: 118px;
      }

      .scene-composer-actions {
        justify-content: flex-start;
      }

      .workspace-page .panel,
      .workspace-page .selection-panel {
        width: 100%;
      }

      .workspace-page[data-workspace-page="status"] .status-panel,
      .workspace-page[data-workspace-page="rules"] .rules-panel,
      .workspace-page[data-workspace-page="preview"] .preview-panel {
        min-height: 640px;
      }

      .workspace-page[data-workspace-page="preview"] .preview-panel {
        position: static;
      }

      .panel {
        overflow: hidden;
        background: var(--panel);
      }

      .panel-head,
      .editor-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        padding: 16px 18px 14px;
        border-bottom: 1px solid var(--line);
        min-height: 72px;
      }

      h2 {
        margin: 0;
        font-size: 18px;
        line-height: 1.28;
        color: var(--ink);
      }

      h3 {
        margin: 0;
        font-size: 14px;
        line-height: 1.35;
        color: var(--ink);
      }

      .rule-section h3 {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }

      .section-count {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 24px;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.04);
        color: var(--muted);
        font-size: 11px;
        font-weight: 700;
      }

      .hint {
        margin: 4px 0 0;
        color: var(--muted);
        font-size: 12px;
        line-height: 1.55;
      }

      .status-pill {
        padding: 6px 10px;
        font-size: 11px;
        font-weight: 800;
        background: var(--moss);
        color: #b8d4c3;
      }

      .status-pill.warning {
        background: var(--amber-soft);
        color: var(--amber);
      }

      .status-pill.danger {
        background: var(--rose-soft);
        color: var(--rose);
      }

      .status-pill.neutral {
        background: rgba(135, 177, 154, 0.12);
        color: var(--forest-strong);
      }

      #decisionSummary,
      #changeSummary,
      #ruleMetrics,
      #currentRules,
      #issues,
      #diffSummary,
      .editor-meta,
      .section-switcher,
      .editor-sections,
      #previewSummary,
      details.disclosure,
      .panel-section {
        margin-left: 18px;
        margin-right: 18px;
      }

      #decisionSummary,
      #ruleMetrics,
      #issues,
      #previewSummary {
        margin-top: 16px;
      }

      #changeSummary,
      #diffSummary,
      .panel-section {
        margin-top: 12px;
        margin-bottom: 18px;
      }

      .panel-section {
        display: grid;
        gap: 10px;
        padding-top: 16px;
        border-top: 1px solid var(--line);
      }

      .section-caption {
        color: var(--muted);
        font-size: 12px;
        font-weight: 700;
      }

      .decision-summary {
        display: grid;
        gap: 14px;
      }

      .decision-headline {
        display: grid;
        gap: 8px;
      }

      .decision-headline strong {
        font-size: 24px;
        line-height: 1.3;
        letter-spacing: 0;
      }

      .decision-footnote,
      .issue p,
      .technical-row span:first-child,
      .technical-row span:last-child,
      .prompt-stats span {
        margin: 0;
        line-height: 1.58;
      }

      .decision-grid,
      .metric-grid,
      .change-grid,
      .prompt-stats {
        display: grid;
        gap: 8px;
      }

      .decision-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }

      .change-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }

      .metric-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .rules-metric-grid {
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }

      .decision-card,
      .metric-card,
      .change-card,
      .preview-card {
        min-width: 0;
        display: grid;
        align-content: start;
        gap: 4px;
        padding: 10px 12px;
        border: 1px solid rgba(237, 241, 231, 0.06);
        border-radius: var(--radius-md);
        background: rgba(255, 255, 255, 0.03);
        min-height: 88px;
      }

      .decision-card span,
      .metric-card span,
      .change-card span,
      .preview-card span {
        color: var(--muted);
        font-size: 11px;
        line-height: 1.45;
      }

      .decision-card strong,
      .metric-card strong,
      .change-card strong,
      .preview-card strong {
        font-size: 14px;
        line-height: 1.42;
      }

      .rule-groups,
      .issue-list,
      .technical-list {
        display: grid;
        gap: 10px;
      }

      .rule-groups {
        margin-top: 12px;
        margin-bottom: 18px;
      }

      .compact-rule-groups {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
      }

      .rule-section {
        display: grid;
        gap: 8px;
      }

      .rule-items {
        display: grid;
        gap: 8px;
      }

      .rule-item {
        display: grid;
        align-content: start;
        gap: 4px;
        min-width: 0;
        padding: 11px 12px;
        border: 1px solid rgba(237, 241, 231, 0.06);
        border-radius: var(--radius-md);
        background: rgba(255, 255, 255, 0.03);
        min-height: 88px;
      }

      .rule-item strong,
      .issue strong {
        min-width: 0;
        overflow-wrap: break-word;
        font-size: 13px;
        line-height: 1.52;
      }

      .rule-item small {
        color: var(--muted);
        line-height: 1.5;
      }

      .rule-item-quiet {
        background: rgba(255, 255, 255, 0.02);
      }

      .tag-row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }

      .tag {
        padding: 6px 10px;
        background: rgba(135, 177, 154, 0.11);
        color: var(--ink);
        font-size: 11px;
        font-weight: 800;
      }

      .tag.ok {
        background: rgba(237, 241, 231, 0.05);
        color: var(--muted);
      }

      .issue {
        display: grid;
        gap: 6px;
        padding: 11px 12px;
        border-radius: var(--radius-md);
        background: var(--rose-soft);
        color: var(--rose);
      }

      .issue.warning,
      .issue.review {
        background: rgba(239, 225, 189, 0.72);
        color: var(--amber);
      }

      .issue.neutral {
        background: rgba(255, 255, 255, 0.04);
        color: var(--ink);
      }

      .issue-note,
      .empty-state {
        padding: 11px 12px;
        border-radius: var(--radius-md);
        background: rgba(255, 255, 255, 0.04);
        color: var(--muted);
        line-height: 1.6;
      }

      .editor-panel {
        padding-bottom: 18px;
        min-height: 760px;
      }

      .editor-head {
        align-items: center;
      }

      .editor-meta {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 14px;
      }

      .mini-tag {
        padding: 5px 10px;
        background: rgba(237, 241, 231, 0.05);
        color: var(--muted);
        font-size: 11px;
        font-weight: 700;
      }

      .section-switcher {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 8px;
        margin-top: 14px;
      }

      .switcher-button {
        border: 1px solid transparent;
        border-radius: 14px;
        background: rgba(255, 255, 255, 0.03);
        color: var(--muted);
        min-height: 46px;
        padding: 10px 12px;
        font-weight: 800;
      }

      .switcher-button:hover {
        color: var(--ink);
        background: rgba(255, 255, 255, 0.05);
      }

      .switcher-button.active {
        color: var(--ink);
        border-color: rgba(135, 177, 154, 0.3);
        background: rgba(135, 177, 154, 0.12);
      }

      .editor-sections {
        margin-top: 18px;
        display: grid;
        gap: 14px;
      }

      .editor-section {
        display: none;
      }

      .editor-section.active {
        display: block;
        animation: rise-in 240ms var(--ease);
      }

      .editor-block {
        display: grid;
        gap: 14px;
      }

      .editor-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 14px;
      }

      .number-row {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 14px;
      }

      .editor-section label {
        align-content: start;
        gap: 8px;
        padding: 14px;
        border: 1px solid rgba(237, 241, 231, 0.06);
        border-radius: var(--radius-md);
        background: rgba(255, 255, 255, 0.025);
        min-height: 100%;
      }

      .editor-section textarea {
        min-height: 176px;
      }

      .editor-section input {
        min-height: 46px;
      }

      .editor-section .number-row label {
        min-height: auto;
      }

      .editor-section .number-row input {
        min-height: 48px;
      }

      .inline-note {
        margin: 0 0 10px;
        color: var(--muted);
        font-size: 12px;
        line-height: 1.55;
      }

      .template-list {
        display: grid;
        gap: 8px;
      }

      .template-item {
        display: grid;
        align-content: start;
        gap: 8px;
        padding: 12px;
        border: 1px solid rgba(237, 241, 231, 0.06);
        border-radius: var(--radius-md);
        background: rgba(255, 255, 255, 0.03);
        min-height: 104px;
      }

      .template-item small {
        color: var(--muted);
        line-height: 1.5;
      }

      .runtime-preview-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 14px;
      }

      .runtime-preview-grid label,
      .runtime-preview-card {
        align-content: start;
        gap: 8px;
        padding: 14px;
        border: 1px solid rgba(237, 241, 231, 0.06);
        border-radius: var(--radius-md);
        background: rgba(255, 255, 255, 0.025);
      }

      .runtime-preview-status {
        margin: 0;
        color: var(--muted);
        font-size: 13px;
        line-height: 1.6;
      }

      .runtime-preview-card h3 {
        margin: 0 0 10px;
        font-size: 15px;
      }

      .preview-panel {
        padding-bottom: 18px;
        min-height: 760px;
      }

      .preview-summary {
        display: grid;
        gap: 8px;
      }

      .prompt-stats {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }

      .preview-disclosure {
        margin-bottom: 0;
      }

      .status-panel,
      .rules-panel {
        min-height: 392px;
      }

      details.disclosure {
        margin-top: 12px;
        border: 1px solid rgba(237, 241, 231, 0.06);
        border-radius: var(--radius-md);
        background: rgba(255, 255, 255, 0.03);
        overflow: hidden;
      }

      details.disclosure summary {
        cursor: pointer;
        padding: 12px 14px;
        list-style: none;
        font-weight: 800;
        color: var(--ink);
      }

      details.disclosure summary::-webkit-details-marker {
        display: none;
      }

      details.disclosure[open] summary {
        border-bottom: 1px solid rgba(237, 241, 231, 0.06);
      }

      .disclosure-body {
        padding: 12px 14px 14px;
      }

      pre {
        margin: 0;
        overflow: auto;
        border-radius: var(--radius-md);
        background: #101512;
        color: #e8ece1;
        padding: 14px;
        line-height: 1.6;
        white-space: pre-wrap;
        word-break: break-word;
      }

      .technical-row {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        padding: 8px 0;
        border-bottom: 1px solid rgba(237, 241, 231, 0.06);
      }

      .technical-row:last-child {
        border-bottom: 0;
        padding-bottom: 0;
      }

      .technical-row span:first-child {
        color: var(--muted);
        font-size: 12px;
      }

      .technical-row span:last-child {
        color: var(--ink);
        font-size: 12px;
        font-weight: 700;
        text-align: right;
      }

      .rise {
        animation: rise-in 220ms var(--ease);
      }

      @keyframes rise-in {
        from {
          opacity: 0;
          transform: translateY(8px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }

      @media (max-width: 1320px) {
        .workspace-sidebar {
          width: 88px;
          padding-left: 10px;
          padding-right: 10px;
        }

        .shell {
          width: min(1480px, calc(100vw - 28px));
          margin-left: 100px;
        }

        .overview-layout,
        .workbench-layout {
          grid-template-columns: 1fr;
        }
      }

      @media (max-width: 1180px) {
        .workspace-sidebar {
          position: static;
          width: auto;
          grid-template-columns: auto 1fr;
          align-items: center;
          gap: 14px;
          padding: 14px 16px;
          border-right: 0;
          border-bottom: 1px solid var(--line);
        }

        .workspace-sidebar-brand {
          justify-items: start;
          grid-auto-flow: column;
          align-items: center;
          gap: 10px;
          padding: 0;
        }

        .workspace-brand-mark {
          width: 40px;
          height: 40px;
          border-radius: 14px;
        }

        .workspace-sidebar-nav {
          grid-template-columns: repeat(5, minmax(0, 1fr));
        }

        .shell {
          width: min(100vw - 24px, 1600px);
          margin-left: auto;
        }

        .topbar-main,
        .selection-grid,
        .scene-summary-grid,
        .scene-detail-grid,
        .scene-composer-grid,
        .decision-grid,
        .change-grid,
        .editor-grid,
        .number-row,
        .prompt-stats,
        .runtime-preview-grid {
          grid-template-columns: 1fr;
        }

        .topbar-main {
          display: grid;
        }

        .boundary-card {
          min-width: 0;
        }

        .boundary-list {
          grid-template-columns: 1fr;
        }

        .rules-metric-grid,
        .compact-rule-groups {
          grid-template-columns: 1fr 1fr;
        }

        .scene-list-grid {
          grid-template-columns: 1fr;
        }
      }

      @media (max-width: 760px) {
        .workspace-sidebar {
          grid-template-columns: 1fr;
        }

        .workspace-sidebar-brand {
          justify-items: center;
        }

        .workspace-sidebar-nav {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }

        .workspace-nav-button {
          min-height: 42px;
          border-radius: 14px;
          font-size: 12px;
        }

        .shell {
          width: min(100vw - 18px, 1600px);
          padding-bottom: 28px;
        }

        .topbar,
        .selection-panel,
        .panel {
          border-radius: 14px;
        }

        .metric-grid {
          grid-template-columns: 1fr 1fr;
        }

        .rules-metric-grid,
        .compact-rule-groups,
        .change-grid,
        .scene-list-grid {
          grid-template-columns: 1fr;
        }

        .field-label {
          display: grid;
          gap: 4px;
        }

        .section-switcher {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 6px;
          border-bottom: 0;
        }

        .switcher-button {
          border: 1px solid var(--line);
          border-radius: 10px;
          padding: 10px 12px;
          min-height: 44px;
        }

        .switcher-button.active {
          border-color: var(--forest);
          background: rgba(135, 177, 154, 0.12);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after {
          animation-duration: 0.01ms !important;
          animation-iteration-count: 1 !important;
          scroll-behavior: auto !important;
          transition-duration: 0.01ms !important;
        }
      }
    </style>
  </head>
  <body>
    <main class="workspace-shell">
      <aside class="workspace-sidebar rise" aria-label="工作台导航">
        <div class="workspace-sidebar-brand">
          <span class="workspace-brand-mark">Pack</span>
          <span class="workspace-brand-copy">规则台</span>
        </div>
        <div class="workspace-sidebar-nav" id="workspaceNav">
          <button class="workspace-nav-button active" type="button" data-workspace-page="scene">场景</button>
          <button class="workspace-nav-button" type="button" data-workspace-page="status">状态</button>
          <button class="workspace-nav-button" type="button" data-workspace-page="rules">现行</button>
          <button class="workspace-nav-button" type="button" data-workspace-page="editor">草案</button>
          <button class="workspace-nav-button" type="button" data-workspace-page="preview">影响</button>
        </div>
      </aside>

      <div class="shell">
      ${renderWorkbenchTopNav({
        activePath: "/pack-rule-workbench",
        links: [
          { href: "/workbench", label: "企业工作台" },
          { href: "/pack-rule-workbench", label: "规则预览" },
          { href: "/governance-workbench", label: "治理审查" },
          { href: "/playground", label: "合同测试" }
        ],
        contextLabel: "规则预览",
        contextNote: "这页只改草案视图，不直接改正式 Pack。"
      })}
      <header class="topbar rise">
        <div class="topbar-main">
          <div class="title-cluster">
            <h1>规则工作台</h1>
            <div class="selection-summary selection-summary-inline" id="selectionSummary">${renderSelectionSummaryHtml(initialViewModel)}</div>
          </div>
          <aside class="boundary-card" id="boundaryCard">
            <div>
              <strong>处理边界</strong>
              <p>这里只改草案，正式配置仍需人工确认。</p>
            </div>
            <div class="boundary-list" id="boundaryList">
              ${renderBoundaryRowsHtml(initialViewModel)}
            </div>
          </aside>
        </div>
      </header>

      <div class="feedback" id="feedbackBanner" aria-live="polite" hidden></div>

      <section class="workspace-pages" id="workspacePages">
        <div class="workspace-page is-active" data-workspace-page="scene">
          <div class="page-stack">
            <div class="page-header">
              <div class="page-title-block">
                <span class="page-kicker">场景页</span>
                <h2 class="page-title">场景与范围</h2>
                <p class="page-note">先看当前适用内容，再决定要不要继续修改草案。</p>
              </div>
              <div class="page-actions">
                <button class="button ghost" type="button" data-open-page="status">看当前判断</button>
                <button class="button ghost" type="button" data-open-page="editor">去改草案</button>
              </div>
            </div>
            <article class="panel scene-results-panel rise" id="sceneResultsPanel">
              <div class="panel-head">
                <div>
                  <h2>当前内容</h2>
                  <p class="hint">上面先看结果，下面再换筛选条件。</p>
                </div>
                <div class="page-actions">
                  <button class="button ghost" type="button" data-open-page="status">看处理项</button>
                  <button class="button ghost" type="button" data-open-page="preview">看影响</button>
                </div>
              </div>
              <div class="scene-results-body">
                <div class="scene-summary-grid" id="sceneOverviewCards">${renderSceneOverviewCardsHtml(initialViewModel)}</div>
                <div class="scene-detail-grid">
                  <section class="scene-detail-card">
                    <div class="scene-card-head">
                      <h3>当前适用内容</h3>
                    </div>
                    <div class="scene-list-grid" id="sceneContentList">${renderSceneContentSummaryHtml(initialViewModel)}</div>
                  </section>
                  <section class="scene-detail-card">
                    <div class="scene-card-head">
                      <h3>当前关注点</h3>
                    </div>
                    <div class="scene-list" id="sceneFocusList">${renderSceneFocusSummaryHtml(initialViewModel)}</div>
                  </section>
                </div>
              </div>
            </article>
            <section class="selection-panel scene-composer-panel rise" id="selectionPanel" aria-label="Pack 规则选择">
              <div class="scene-composer-head">
                <div>
                  <h2>调整筛选</h2>
                  <p class="hint">换场景条件或补充一句说明，然后更新上方结果。</p>
                </div>
              </div>
              <div class="scene-composer-grid">
                <label><span class="field-label"><span>场景版本</span></span>
                  <select id="contextProfileSelect">${renderOptionTags(initialViewModel?.selectorOptions?.contextProfiles, initialViewModel?.selection?.contextProfileRef)}</select>
                </label>
                <label><span class="field-label"><span>交付方式</span></span>
                  <select id="deliveryProfileSelect">${renderOptionTags(initialViewModel?.selectorOptions?.deliveryProfiles, initialViewModel?.selection?.deliveryProfileRef, "delivery")}</select>
                </label>
                <label><span class="field-label"><span>表达风格</span></span>
                  <select id="audienceProfileSelect">${renderOptionTags(initialViewModel?.selectorOptions?.audienceProfiles, initialViewModel?.selection?.audienceProfileRef)}</select>
                </label>
                <label><span class="field-label"><span>适用层级</span></span>
                  <select id="audienceSegmentSelect">${renderOptionTags(initialViewModel?.selectorOptions?.audienceSegments, initialViewModel?.selection?.audienceSegmentRef)}</select>
                </label>
              </div>
              <label class="scene-intent-field">
                <span class="field-label"><span>补充说明</span><span class="field-help">选填</span></span>
                <textarea id="scenePromptInput" placeholder="例如：先看这次适不适合直接给一线同事使用，重点关注语气和动作条数。"></textarea>
              </label>
              <div class="button-row scene-composer-actions">
                <button class="button" id="loadButton" type="button">开始筛选</button>
              </div>
            </section>
          </div>
        </div>

        <div class="workspace-page" data-workspace-page="status">
          <div class="page-stack">
            <div class="page-header">
              <div class="page-title-block">
                <span class="page-kicker">状态页</span>
                <h2 class="page-title">当前判断</h2>
                <p class="page-note">先确认这次改动能不能继续，再决定是回到草案修改还是进入影响查看。</p>
              </div>
              <div class="page-actions">
                <button class="button ghost" type="button" data-open-page="editor">去改草案</button>
                <button class="button ghost" type="button" data-open-page="preview">看影响</button>
              </div>
            </div>
            <article class="panel status-panel rise" id="statusPanel">
              <div class="panel-head">
                <div>
                  <h2>当前判断</h2>
                </div>
                <span class="${escapeHtml(initialDecision.badgeClass)}" id="statusBadge">${escapeHtml(initialDecision.badgeText)}</span>
              </div>
              <div class="decision-summary" id="decisionSummary">${initialDecision.summaryHtml}</div>
              <div class="change-grid" id="changeSummary">${initialDecision.changeSummaryHtml}</div>
              <div class="panel-section">
                <div class="section-caption">需要处理</div>
                <div class="issue-list" id="issues">${renderIssuesHtml(initialViewModel)}</div>
                <div class="tag-row" id="diffSummary">${renderDiffSummaryHtml(initialViewModel)}</div>
              </div>
            </article>
          </div>
        </div>

        <div class="workspace-page" data-workspace-page="rules">
          <div class="page-stack">
            <div class="page-header">
              <div class="page-title-block">
                <span class="page-kicker">现行页</span>
                <h2 class="page-title">现行规则参考</h2>
                <p class="page-note">这里只看当前基线，帮助你判断草案改动是不是偏离了原本的规则意图。</p>
              </div>
              <div class="page-actions">
                <button class="button ghost" type="button" data-open-page="editor">基于现行规则修改</button>
              </div>
            </div>
            <article class="panel rules-panel rise" id="rulesPanel">
              <div class="panel-head">
                <div>
                  <h2>现行规则参考</h2>
                </div>
              </div>
              <div class="metric-grid rules-metric-grid" id="ruleMetrics">${renderRuleMetricsHtml(initialViewModel)}</div>
              <div class="rule-groups compact-rule-groups" id="currentRules">${renderRuleListHtml(initialViewModel)}</div>
            </article>
          </div>
        </div>

        <div class="workspace-page" data-workspace-page="editor">
        <div class="page-stack">
        <div class="page-header">
          <div class="page-title-block">
            <span class="page-kicker">草案页</span>
            <h2 class="page-title">规则草案</h2>
            <p class="page-note">在这里调整规则内容。改动只进入草案预览，不会直接改动正式配置。</p>
          </div>
          <div class="page-actions">
            <button class="button" id="previewButton" type="button">计算影响</button>
            <button class="button ghost" type="button" data-open-page="preview">打开影响页</button>
          </div>
        </div>
        <article class="panel editor-panel rise" id="editorPanel">
          <div class="editor-head">
            <div>
              <h2>规则草案</h2>
            </div>
            <div class="action-row">
              <button class="button secondary" id="resetButton" type="button">恢复</button>
            </div>
          </div>

          <div class="editor-meta">
            <span class="mini-tag">草案不会直接发布</span>
            <span class="mini-tag">需人工确认</span>
          </div>

          <div class="section-switcher" id="editorNav">
            <button class="switcher-button active" type="button" data-section="core">核心要求</button>
            <button class="switcher-button" type="button" data-section="expression">表达口径</button>
            <button class="switcher-button" type="button" data-section="facts">事实与补充</button>
            <button class="switcher-button" type="button" data-section="advanced">数量边界</button>
          </div>

          <div class="editor-sections">
            <section class="editor-section active" data-section="core">
              <div class="editor-block">
                <div class="editor-grid">
                  <label>
                    <span class="field-label">
                      <span>必须保留</span>
                    </span>
                    <textarea id="requiredInput">${escapeHtml((initialDraft.requiredCorePointTexts || []).join("\n"))}</textarea>
                  </label>
                  <label>
                    <span class="field-label">
                      <span>可补充要点</span>
                    </span>
                    <textarea id="candidateInput">${escapeHtml((initialDraft.candidateCorePointTexts || []).join("\n"))}</textarea>
                  </label>
                </div>
                <label>
                  <span class="field-label">
                    <span>补充信息</span>
                  </span>
                  <textarea id="optionalInput">${escapeHtml((initialDraft.optionalSupportPointTexts || []).join("\n"))}</textarea>
                </label>
              </div>
            </section>

            <section class="editor-section" data-section="expression">
              <div class="editor-block">
                <div class="editor-grid">
                  <label>
                    <span class="field-label">
                      <span>优先称呼</span>
                    </span>
                    <textarea id="preferredAddressInput" placeholder="例如：伙伴们">${escapeHtml((initialDraft.audienceProfileOverrides?.preferredAddressSignals || []).join("\n"))}</textarea>
                  </label>
                  <label>
                    <span class="field-label">
                      <span>开头参考</span>
                    </span>
                    <textarea id="openingSignalsInput" placeholder="例如：伙伴们注意">${escapeHtml((initialDraft.audienceProfileOverrides?.openingSignals || []).join("\n"))}</textarea>
                  </label>
                </div>
                <div class="editor-grid">
                  <label>
                    <span class="field-label">
                      <span>整体语气</span>
                    </span>
                    <input id="toneRequirementInput" placeholder="例如：直接、自然、少官话" value="${escapeHtml(initialDraft.audienceProfileOverrides?.toneRequirement || "")}" />
                  </label>
                  <label>
                    <span class="field-label">
                      <span>表达提示</span>
                    </span>
                    <textarea id="toneGuidanceInput" placeholder="例如：短句、自然、像当面提醒">${escapeHtml(initialDraft.expressionPolicyDraft?.toneGuidance || "")}</textarea>
                  </label>
                </div>
                <label>
                  <span class="field-label">
                    <span>适用场景</span>
                  </span>
                  <input id="contextualTaskLabelInput" placeholder="例如：当前即时提醒" value="${escapeHtml(initialDraft.expressionPolicyDraft?.contextualTaskLabel || "")}" />
                </label>
                <label>
                  <span class="field-label">
                    <span>禁用说法</span>
                  </span>
                  <textarea id="bannedExpressionInput" placeholder="每行一个禁用表达">${escapeHtml((initialDraft.expressionPolicyDraft?.bannedExpressionSignals || []).join("\n"))}</textarea>
                </label>
                <label>
                  <span class="field-label">
                    <span>禁用开头</span>
                  </span>
                  <textarea id="forbiddenOpeningInput" placeholder="每行一个不建议使用的开头方式">${escapeHtml((initialDraft.expressionPolicyDraft?.forbiddenOpeningFrames || []).join("\n"))}</textarea>
                </label>
                <label>
                  <span class="field-label">
                    <span>替换建议</span>
                  </span>
                  <textarea id="replacementExpressionInput" placeholder="原说法 => 建议说法">${escapeHtml((initialDraft.expressionPolicyDraft?.replacementExpressionSignals || []).map((item) => [item.targetSignal, item.replacementSignal].filter(Boolean).join(" => ")).join("\n"))}</textarea>
                </label>
              </div>
            </section>

            <section class="editor-section" data-section="facts">
              <div class="editor-block">
                <label>
                  <span class="field-label">
                    <span>事实核对</span>
                  </span>
                  <textarea id="dynamicFactRequirementsInput" placeholder="每行写一个需要额外核对的事实要求">${escapeHtml((initialDraft.dynamicFactRequirementsDraft || []).map((item) => JSON.stringify(item)).join("\n"))}</textarea>
                </label>
                <label>
                  <span class="field-label">
                    <span>背景说明</span>
                  </span>
                  <textarea id="contextualContentInput" placeholder="每行写一条需要补充的背景说明">${escapeHtml((initialDraft.contextualContentDraft || []).map((item) => JSON.stringify(item)).join("\n"))}</textarea>
                </label>
                <div>
                  <span class="field-label">
                    <span>可用模板</span>
                  </span>
                  <p class="inline-note">可直接带入当前草案。</p>
                  <div id="factCapabilityTemplates" class="template-list">${renderFactTemplateListHtml(initialViewModel)}</div>
                </div>
              </div>
            </section>

            <section class="editor-section" data-section="advanced">
              <div class="editor-block">
                <div class="number-row">
                  <label>
                    <span class="field-label">
                      <span>建议字数</span>
                    </span>
                    <input id="targetWordCountInput" type="number" min="1" value="${escapeHtml(initialDraft.deliveryProfileDraft?.targetWordCount || "")}" />
                  </label>
                  <label>
                    <span class="field-label">
                      <span>最多字数</span>
                    </span>
                    <input id="hardCeilingInput" type="number" min="1" value="${escapeHtml(initialDraft.deliveryProfileDraft?.hardCeiling || "")}" />
                  </label>
                  <label>
                    <span class="field-label">
                      <span>最多行动点</span>
                    </span>
                    <input id="maxActionInput" type="number" min="1" value="${escapeHtml(initialDraft.deliveryProfileDraft?.maxActionPointCount || "")}" />
                  </label>
                </div>
              </div>
            </section>
          </div>
        </article>
        </div>
        </div>

        <div class="workspace-page" data-workspace-page="preview">
        <div class="page-stack">
        <div class="page-header">
          <div class="page-title-block">
            <span class="page-kicker">影响页</span>
            <h2 class="page-title">影响预览</h2>
            <p class="page-note">这里看草案会怎样改变输出口径，再决定要不要返回草案页继续调整。</p>
          </div>
          <div class="page-actions">
            <button class="button ghost" type="button" data-open-page="editor">返回草案</button>
            <button class="button ghost" type="button" data-open-page="status">看当前判断</button>
          </div>
        </div>
        <article class="panel preview-panel rise" id="previewPanel">
          <div class="panel-head">
            <div>
              <h2>影响预览</h2>
            </div>
            <span class="${escapeHtml(initialPreview.badgeClass)}" id="previewBadge">${escapeHtml(initialPreview.badgeText)}</span>
          </div>

          <div class="preview-summary" id="previewSummary">${initialPreview.summaryHtml}</div>

          <details class="disclosure preview-disclosure">
            <summary>预览文本</summary>
            <div class="disclosure-body">
              <pre id="promptPreview">${escapeHtml(initialPreview.promptText)}</pre>
            </div>
          </details>

          <details class="disclosure preview-disclosure">
            <summary>技术诊断</summary>
            <div class="disclosure-body">
              <div class="technical-list" id="technicalSummary">${initialPreview.technicalHtml}</div>
            </div>
          </details>

          <details class="disclosure preview-disclosure" open>
            <summary>正式链试跑</summary>
            <div class="disclosure-body">
              <p class="runtime-preview-status" id="runtimePreviewStatus">当前还没有把草案送进正式链试跑。</p>
              <div class="runtime-preview-grid" style="margin-top: 14px;">
                <label>
                  <span class="field-label">
                    <span>请求时间</span>
                  </span>
                  <input id="runtimePreviewRequestTimeInput" type="datetime-local" />
                </label>
                <label>
                  <span class="field-label">
                    <span>事实模式</span>
                  </span>
                  <select id="runtimePreviewFactPresetInput"></select>
                </label>
                <label>
                  <span class="field-label">
                    <span>区域一级</span>
                  </span>
                  <input id="runtimePreviewRegionLevel1Input" value="广东省" />
                </label>
                <label>
                  <span class="field-label">
                    <span>区域二级</span>
                  </span>
                  <input id="runtimePreviewRegionLevel2Input" value="广州市" />
                </label>
                <label>
                  <span class="field-label">
                    <span>区域三级</span>
                  </span>
                  <input id="runtimePreviewRegionLevel3Input" value="" />
                </label>
              </div>
              <div class="button-row" style="margin-top: 14px;">
                <button class="button" id="runRuntimePreviewButton" type="button">拿当前草案试跑正式链</button>
              </div>
              <div class="runtime-preview-grid" style="margin-top: 14px;">
                <article class="runtime-preview-card">
                  <h3>终稿</h3>
                  <pre id="runtimePreviewFinalDraft">暂无结果。</pre>
                </article>
                <article class="runtime-preview-card">
                  <h3>首稿</h3>
                  <pre id="runtimePreviewFirstDraft">暂无结果。</pre>
                </article>
                <article class="runtime-preview-card">
                  <h3>首稿 Prompt</h3>
                  <pre id="runtimePreviewPrompt">暂无结果。</pre>
                </article>
                <article class="runtime-preview-card">
                  <h3>Check / Repair</h3>
                  <pre id="runtimePreviewCheck">暂无结果。</pre>
                </article>
              </div>
            </div>
          </details>
        </article>
        </div>
        </div>
      </section>
      </div>
    </main>

    <script>
      const INITIAL_VIEW_MODEL = window.__PACK_RULE_WORKBENCH_BOOT__ || ${initialViewModelScript};
      const VIEW_ENDPOINT = "/api/v0/pack-rules/workbench/view-model";
      const PREVIEW_ENDPOINT = "/api/v0/pack-rules/workbench/preview";
      const DRAFT_RUNTIME_PREVIEW_ENDPOINT = "/api/v0/pack-rules/workbench/run-preview";
      const DRAFT_RUNTIME_FACT_OPTIONS = [
        ["none", "不注入事实模拟"],
        ["real_strict", "实时条件 API（严格）"],
        ["rain", "小雨 / 路滑"],
        ["heavy_rain", "中雨 / 积水"],
        ["fog", "有雾 / 视线差"],
        ["high_temperature", "高温"],
        ["strong_wind", "大风"]
      ];
      const WORKSPACE_PAGES = ["scene", "status", "rules", "editor", "preview"];
      const state = {
        viewModel: null,
        activeSection: "core",
        activeWorkspacePage: "scene",
        sceneIntent: "",
        busy: false
      };

      const DIFF_LABELS = {
        requiredChanged: "核心要求有变化",
        candidateChanged: "补充要点有变化",
        optionalChanged: "补充信息有变化",
        deliveryProfileChanged: "数量边界有变化",
        audienceProfileChanged: "表达对象有变化",
        expressionPolicyChanged: "表达口径有变化",
        dynamicFactRequirementsChanged: "事实要求有变化",
        contextualContentChanged: "背景说明有变化"
      };

      const DELIVERY_LABELS = {
        dismissal_1m: "即时短提醒",
        weekly_5m: "周度短讲",
        holiday_30m: "专题长提醒"
      };

      const TONE_LABELS = {
        warm_simple_child_facing: "温和、简短、面向低龄对象",
        friendly_direct: "自然、直接",
        audience_friendly_direct: "自然、直接"
      };

      const $ = (id) => document.getElementById(id);

      function lines(value) {
        return String(value || "").split(/\\r?\\n/).map((item) => item.trim()).filter(Boolean);
      }

      function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, (char) => ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;"
        }[char]));
      }

      function fillSelect(select, options, value) {
        select.innerHTML = "";
        for (const option of options || []) {
          const el = document.createElement("option");
          el.value = option.value;
          const rawLabel = option.label || option.value;
          const label = select.id === "deliveryProfileSelect" && rawLabel === option.value
            ? (DELIVERY_LABELS[option.value] || option.value)
            : rawLabel;
          el.textContent = label;
          select.appendChild(el);
        }
        if (value) select.value = value;
      }

      function fillPairOptions(select, options, value) {
        select.innerHTML = "";
        for (const [optionValue, label] of options || []) {
          const el = document.createElement("option");
          el.value = optionValue;
          el.textContent = label;
          select.appendChild(el);
        }
        if (value) select.value = value;
      }

      function nowForInput() {
        const now = new Date();
        const offset = now.getTimezoneOffset();
        const local = new Date(now.getTime() - offset * 60000);
        return local.toISOString().slice(0, 16);
      }

      function selection() {
        return {
          contextProfileRef: $("contextProfileSelect").value,
          deliveryProfileRef: $("deliveryProfileSelect").value,
          audienceProfileRef: $("audienceProfileSelect").value,
          audienceSegmentRef: $("audienceSegmentSelect").value
        };
      }

      function activeSelectionLabels(viewModel) {
        const options = viewModel?.selectorOptions || {};
        const selected = viewModel?.selection || {};
        const groups = [
          ["contextProfiles", selected.contextProfileRef],
          ["deliveryProfiles", selected.deliveryProfileRef],
          ["audienceProfiles", selected.audienceProfileRef],
          ["audienceSegments", selected.audienceSegmentRef]
        ];
        return groups.map(([key, value]) => {
          const item = (options[key] || []).find((option) => option.value === value);
          if (!item) return key === "deliveryProfiles" ? (DELIVERY_LABELS[value] || value) : value;
          const rawLabel = item.label || item.value;
          return key === "deliveryProfiles" && rawLabel === item.value
            ? (DELIVERY_LABELS[item.value] || item.value)
            : rawLabel;
        }).filter(Boolean);
      }

      function formatStatusLabel(value) {
        if (value === "blocked_preview_only_draft") return "仅可预览，不能直接生效";
        if (value === "prepared") return "现行规则可用";
        if (value === "ready") return "可进入人工确认";
        if (value === "failed") return "当前状态异常";
        if (value === "completed") return "当前流程已完成";
        return value ? "状态待确认" : "状态待确认";
      }

      function truncateText(value, maxLength = 34) {
        const text = String(value || "").trim();
        if (!text) return "";
        return text.length > maxLength ? text.slice(0, maxLength - 1) + "..." : text;
      }

      function summarizeSceneDecision(viewModel) {
        const issues = viewModel?.diagnostics?.validationIssues || [];
        const diffSummary = viewModel?.diffSummary || {};
        const changedKeys = Object.keys(diffSummary).filter((key) => diffSummary[key]);
        const blockingCount = issues.filter((item) => item.severity === "blocking").length;
        const reviewCount = issues.filter((item) => item.severity === "review").length;

        if (blockingCount > 0) {
          return {
            headline: "先处理风险",
            explanation: "当前有阻断项，先处理再继续。",
            nextActionTitle: "去状态页处理",
            nextActionDetail: "当前有 " + String(blockingCount + reviewCount) + " 项待处理。",
            toneClass: "danger",
            changedKeys
          };
        }

        if (reviewCount > 0 || changedKeys.length > 0) {
          return {
            headline: "先确认这次改动",
            explanation: changedKeys.length > 0
              ? "当前草案已经改过，建议先确认影响范围。"
              : "当前没有阻断项，但还有内容需要人工确认。",
            nextActionTitle: "去状态页确认",
            nextActionDetail: reviewCount > 0
              ? "当前有 " + String(reviewCount) + " 项待确认。"
              : "当前有 " + String(changedKeys.length) + " 处改动。",
            toneClass: "warning",
            changedKeys
          };
        }

        return {
          headline: "当前内容已就绪",
          explanation: "场景已对上，可以继续去草案或影响页查看。",
          nextActionTitle: "继续看草案",
          nextActionDetail: "先调整内容，再看影响结果。",
          toneClass: "ok",
          changedKeys
        };
      }

      function severityTone(issue) {
        if (issue?.severity === "blocking") return "danger";
        if (issue?.severity === "review") return "review";
        if (issue?.severity === "warning") return "warning";
        return "neutral";
      }

      function issueHeading(issue) {
        if (issue?.severity === "blocking") return "先处理这项问题";
        if (issue?.severity === "review") return "需要人工确认";
        if (issue?.severity === "warning") return "建议再看一眼";
        return "需要关注";
      }

      function replacementSignalsFromEditor() {
        return lines($("replacementExpressionInput").value).map((item) => {
          const parts = item.split("=>").map((part) => (part || "").trim());
          const targetSignal = parts[0] || "";
          const replacementSignal = parts[1] || "";
          return { targetSignal, replacementSignal };
        }).filter((item) => item.targetSignal || item.replacementSignal);
      }

      function parseJsonLine(value) {
        const text = String(value || "").trim();
        if (!text.startsWith("{")) return null;
        try {
          const parsed = JSON.parse(text);
          return parsed && typeof parsed === "object" ? parsed : null;
        } catch {
          return null;
        }
      }

      function draftLine(value) {
        if (!value || typeof value !== "object") return String(value || "");
        return JSON.stringify(value);
      }

      function dynamicFactRequirementsFromEditor() {
        return lines($("dynamicFactRequirementsInput").value).map((item, index) => {
          const parsed = parseJsonLine(item);
          if (parsed) return parsed;
          return {
            requirementId: "fact_requirement_" + String(index + 1).padStart(2, "0"),
            factRequirementType: item,
            verificationIntent: "verify_before_model_use",
            freshnessPolicy: "requires_current_evidence",
            applicabilityScope: {
              selection: "current"
            }
          };
        });
      }

      function contextualContentFromEditor() {
        return lines($("contextualContentInput").value).map((item, index) => {
          const parsed = parseJsonLine(item);
          if (parsed) return parsed;
          return {
            contentId: "contextual_content_" + String(index + 1).padStart(2, "0"),
            contextSignal: "editor_input",
            contentRole: "model_facing_context_hint",
            modelFacingInstruction: item,
            applicabilityScope: {
              selection: "current"
            }
          };
        });
      }

      function ruleDraftFromEditor() {
        return {
          requiredCorePointTexts: lines($("requiredInput").value),
          candidateCorePointTexts: lines($("candidateInput").value),
          optionalSupportPointTexts: lines($("optionalInput").value),
          deliveryProfileDraft: {
            targetWordCount: Number($("targetWordCountInput").value || 0) || null,
            hardCeiling: Number($("hardCeilingInput").value || 0) || null,
            maxActionPointCount: Number($("maxActionInput").value || 0) || null
          },
          audienceProfileOverrides: {
            toneRequirement: $("toneRequirementInput").value.trim(),
            preferredAddressSignals: lines($("preferredAddressInput").value),
            openingSignals: lines($("openingSignalsInput").value)
          },
          expressionPolicyDraft: {
            contextualTaskLabel: $("contextualTaskLabelInput").value.trim(),
            toneGuidance: $("toneGuidanceInput").value.trim(),
            bannedExpressionSignals: lines($("bannedExpressionInput").value),
            forbiddenOpeningFrames: lines($("forbiddenOpeningInput").value),
            replacementExpressionSignals: replacementSignalsFromEditor()
          },
          dynamicFactRequirementsDraft: dynamicFactRequirementsFromEditor(),
          contextualContentDraft: contextualContentFromEditor()
        };
      }

      async function postJson(endpoint, payload) {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload || {})
        });
        const body = await response.json();
        if (!response.ok) {
          throw new Error((body.details || [body.error || "请求失败"]).join("\\n"));
        }
        return body;
      }

      function setBusy(isBusy, button) {
        state.busy = isBusy;
        for (const control of [$("loadButton"), $("previewButton"), $("resetButton"), $("runRuntimePreviewButton")]) {
          control.disabled = isBusy;
        }
        if (!button) return;
        if (button === $("loadButton")) {
          button.textContent = isBusy ? "筛选中..." : "开始筛选";
        }
        if (button === $("previewButton")) {
          button.textContent = isBusy ? "计算中..." : "计算影响";
        }
        if (button === $("runRuntimePreviewButton")) {
          button.textContent = isBusy ? "试跑中..." : "拿当前草案试跑正式链";
        }
      }

      function showFeedback(message, tone) {
        const banner = $("feedbackBanner");
        if (!message) {
          banner.hidden = true;
          banner.className = "feedback";
          banner.textContent = "";
          return;
        }
        banner.hidden = false;
        banner.className = "feedback " + (tone === "error" ? "is-error" : "is-info");
        banner.textContent = message;
      }

      function updateBoundary(viewModel) {
        const boundary = viewModel.reviewBoundary || {};
        $("boundaryList").innerHTML = [
          ["直接改正式配置", boundary.canAffectPack ? "是" : "否"],
          ["需要人工确认", boundary.requiresHumanReview ? "是" : "否"],
          ["可直接生效", boundary.canPublish ? "是" : "否"]
        ].map((item) => (
          '<div class="boundary-row"><span>' + escapeHtml(item[0]) + '</span><span>' + escapeHtml(item[1]) + "</span></div>"
        )).join("");
      }

      function renderSelectionSummary(viewModel) {
        const labels = activeSelectionLabels(viewModel);
        const targetPack = viewModel.targetPack || {};
        const extras = [
          targetPack.editableScope === "draft_preview_only" ? "预览模式" : ""
        ].filter(Boolean);
        $("selectionSummary").innerHTML = labels.concat(extras).map((item) => (
          '<span class="summary-pill">' + escapeHtml(item) + "</span>"
        )).join("");
      }

      function renderSceneResults(viewModel) {
        const labels = activeSelectionLabels(viewModel);
        const ruleSet = viewModel?.currentRuleSet || {};
        const decision = summarizeSceneDecision(viewModel);
        const requiredCount = Array.isArray(ruleSet.requiredCorePoints) ? ruleSet.requiredCorePoints.length : 0;
        const candidateCount = Array.isArray(ruleSet.candidateCorePoints) ? ruleSet.candidateCorePoints.length : 0;
        const optionalCount = Array.isArray(ruleSet.optionalSupportPoints) ? ruleSet.optionalSupportPoints.length : 0;
        const totalCount = requiredCount + candidateCount + optionalCount;
        const intent = state.sceneIntent;
        const expressionRows = [
          TONE_LABELS[ruleSet.audienceProfile?.toneRequirement] || ruleSet.audienceProfile?.toneRequirement || "",
          (ruleSet.audienceProfile?.addressSignals || []).join("、"),
          (ruleSet.audienceProfile?.openingSignals || []).join("、")
        ].filter(Boolean);
        const overviewCards = [
          {
            label: "当前场景",
            value: labels[0] || "未选择",
            note: labels.slice(1).join(" · ") || "请先选择筛选条件。"
          },
          {
            label: "当前判断",
            value: decision.headline,
            note: decision.explanation,
            tone: decision.toneClass
          },
          {
            label: "适用内容",
            value: String(totalCount) + " 条",
            note: "核心要求 " + String(requiredCount) + " 条 · 补充要点 " + String(candidateCount) + " 条 · 补充信息 " + String(optionalCount) + " 条"
          },
          {
            label: intent ? "补充说明" : "下一步",
            value: intent ? truncateText(intent, 30) : decision.nextActionTitle,
            note: intent ? "本次查看重点。" : decision.nextActionDetail
          }
        ];
        $("sceneOverviewCards").innerHTML = overviewCards.map((card) => (
          '<article class="scene-summary-card' + (card.tone ? " " + escapeHtml(card.tone) : "") + '"><span>' + escapeHtml(card.label) + '</span><strong>' + escapeHtml(card.value) + '</strong><p>' + escapeHtml(card.note) + "</p></article>"
        )).join("");

        const contentItems = [
          {
            label: "必须保留",
            count: Array.isArray(ruleSet.requiredCorePoints) ? ruleSet.requiredCorePoints.length : 0,
            text: (ruleSet.requiredCorePoints || []).slice(0, 2).map((point) => point.text).filter(Boolean).join("；")
          },
          {
            label: "可补充要点",
            count: Array.isArray(ruleSet.candidateCorePoints) ? ruleSet.candidateCorePoints.length : 0,
            text: (ruleSet.candidateCorePoints || []).slice(0, 2).map((point) => point.text).filter(Boolean).join("；")
          },
          {
            label: "补充信息",
            count: Array.isArray(ruleSet.optionalSupportPoints) ? ruleSet.optionalSupportPoints.length : 0,
            text: (ruleSet.optionalSupportPoints || []).slice(0, 2).map((point) => point.text).filter(Boolean).join("；")
          },
          {
            label: "表达口径",
            count: expressionRows.length,
            text: expressionRows.join(" · ")
          }
        ];
        $("sceneContentList").innerHTML = contentItems.map((item) => (
          '<article class="scene-list-item"><div class="scene-list-meta"><span>' + escapeHtml(item.label) + '</span><span>' + escapeHtml(item.count ? String(item.count) + " 项" : "待补充") + '</span></div><strong>' + escapeHtml(item.text || "当前没有这一类内容。") + "</strong></article>"
        )).join("");

        const boundary = viewModel?.reviewBoundary || {};
        const issues = viewModel?.diagnostics?.validationIssues || [];
        const focusItems = [];
        if (intent) {
          focusItems.push({
            label: "本次重点",
            title: intent,
            note: "只作为本次查看备注。"
          });
        }
        focusItems.push({
          label: "处理边界",
          title: boundary.canPublish ? "允许直接生效" : "仍需人工确认",
          note: [
            boundary.canAffectPack ? "允许改正式配置" : "只改草案",
            boundary.requiresHumanReview ? "需要人工确认" : "可继续下发",
            boundary.canPublish ? "可直接生效" : "不能直接生效"
          ].join(" · ")
        });
        if (issues.length) {
          for (const issue of issues.slice(0, 2)) {
            focusItems.push({
              label: issueHeading(issue),
              title: issue.message,
              note: issue.severity === "blocking" ? "需要先处理。" : "建议人工再确认。"
            });
          }
        } else {
          focusItems.push({
            label: "当前提醒",
            title: "当前没有需要先处理的问题",
            note: "可以继续查看草案或影响。"
          });
        }
        focusItems.push({
          label: "下一步",
          title: decision.nextActionTitle,
          note: decision.changedKeys.length
            ? decision.changedKeys.slice(0, 3).map((key) => (DIFF_LABELS[key] || "有一项变化").replace("有变化", "已调整")).join(" · ")
            : decision.nextActionDetail
        });
        $("sceneFocusList").innerHTML = focusItems.map((item) => (
          '<article class="scene-list-item"><div class="scene-list-meta"><span>' + escapeHtml(item.label) + '</span></div><strong>' + escapeHtml(item.title) + '</strong><p>' + escapeHtml(item.note) + "</p></article>"
        )).join("");
      }

      function renderDecision(viewModel) {
        const issues = viewModel.diagnostics?.validationIssues || [];
        const diffSummary = viewModel.diffSummary || {};
        const changedKeys = Object.keys(diffSummary).filter((key) => diffSummary[key]);
        const blockingCount = issues.filter((item) => item.severity === "blocking").length;
        const reviewCount = issues.filter((item) => item.severity === "review").length;
        const headline = blockingCount > 0
          ? "先处理问题"
          : changedKeys.length > 0
            ? "可提交人工确认"
            : "当前没有新变更";
        const explanation = blockingCount > 0
          ? "有问题未处理，先修正再继续。"
          : changedKeys.length > 0
            ? "本次改动只影响草案预览，不会直接生效。"
            : "现行规则和当前草案一致。";

        const status = formatStatusLabel(viewModel.diagnostics?.preview?.formalMainlineStatus);
        const badge = $("statusBadge");
        badge.textContent = status;
        badge.className = "status-pill " + (blockingCount > 0 ? "danger" : changedKeys.length > 0 ? "warning" : "neutral");

        $("decisionSummary").innerHTML = [
          '<div class="decision-headline">',
          '<strong>' + escapeHtml(headline) + "</strong>",
          '<p class="decision-footnote">' + escapeHtml(explanation) + "</p>",
          "</div>",
          '<div class="decision-grid">',
          '<div class="decision-card"><span>草案状态</span><strong>' + escapeHtml(status) + "</strong></div>",
          '<div class="decision-card"><span>变更项</span><strong>' + escapeHtml(changedKeys.length || 0) + "</strong></div>",
          '<div class="decision-card"><span>待确认</span><strong>' + escapeHtml(reviewCount + blockingCount) + "</strong></div>",
          "</div>"
        ].join("");

        $("changeSummary").innerHTML = changedKeys.length
          ? changedKeys.slice(0, 4).map((key) => (
            '<div class="change-card"><span>变更范围</span><strong>' + escapeHtml((DIFF_LABELS[key] || "有一项内容发生变化").replace("有变化", "")) + "</strong></div>"
          )).join("")
          : '<div class="empty-state">当前没有新的变更范围。</div>';
      }

      function renderRuleMetrics(ruleSet, selectorOptions) {
        const requiredCount = Array.isArray(ruleSet.requiredCorePoints) ? ruleSet.requiredCorePoints.length : 0;
        const candidateCount = Array.isArray(ruleSet.candidateCorePoints) ? ruleSet.candidateCorePoints.length : 0;
        const optionalCount = Array.isArray(ruleSet.optionalSupportPoints) ? ruleSet.optionalSupportPoints.length : 0;
        const templateCount = Array.isArray(selectorOptions.factCapabilityTemplates) ? selectorOptions.factCapabilityTemplates.length : 0;
        $("ruleMetrics").innerHTML = [
          ["核心要求", requiredCount],
          ["补充要点", candidateCount],
          ["补充信息", optionalCount],
          ["可用模板", templateCount]
        ].map((item) => (
          '<div class="metric-card"><span>' + escapeHtml(item[0]) + '</span><strong>' + escapeHtml(item[1]) + "</strong></div>"
        )).join("");
      }

      function renderRuleList(ruleSet) {
        const groups = [
          ["必须保留", ruleSet.requiredCorePoints],
          ["可补充要点", ruleSet.candidateCorePoints],
          ["补充信息", ruleSet.optionalSupportPoints]
        ];
        const ruleHtml = groups.map(([title, points]) => {
          const safePoints = points || [];
          const items = safePoints.slice(0, 2).map((point) => (
            '<div class="rule-item"><strong>' + escapeHtml(point.text) + "</strong></div>"
          )).join("");
          const rest = safePoints.length > 2
            ? '<div class="rule-item rule-item-quiet"><small>其余 ' + escapeHtml(safePoints.length - 2) + ' 条在现行规则中查看</small></div>'
            : "";
          return '<section class="rule-section"><h3>' + escapeHtml(title) + '<span class="section-count">' + escapeHtml(safePoints.length) + '</span></h3><div class=\"rule-items\">' +
            (items || '<div class="empty-state">当前没有这一类内容。</div>') +
            rest +
          "</div></section>";
        }).join("");

        const expression = ruleSet.expressionPolicy || {};
        const audience = ruleSet.audienceProfile || {};
        const expressionRows = [
          ["整体语气", TONE_LABELS[audience.toneRequirement] || audience.toneRequirement],
          ["优先称呼", (audience.addressSignals || []).join("、")],
          ["开头参考", (audience.openingSignals || []).join("、")]
        ].filter((item) => item[1]);

        const expressionHtml = expressionRows.length
          ? '<section class="rule-section"><h3>表达口径<span class="section-count">' + escapeHtml(expressionRows.length) + '</span></h3><div class="rule-items">' +
            expressionRows.map(([title, value]) => (
              '<div class="rule-item"><strong>' + escapeHtml(title) + '</strong><small>' + escapeHtml(value) + "</small></div>"
            )).join("") +
            "</div></section>"
          : "";

        $("currentRules").innerHTML = ruleHtml + expressionHtml;
      }

      function appendJsonLines(textarea, items) {
        const nextLines = [
          ...lines(textarea.value),
          ...(items || []).map(draftLine)
        ].filter(Boolean);
        textarea.value = nextLines.join("\\n");
      }

      function renderFactCapabilityTemplates(viewModel) {
        const templates = viewModel.selectorOptions?.factCapabilityTemplates || [];
        $("factCapabilityTemplates").innerHTML = templates.length
          ? templates.map((template, index) => (
            '<div class="template-item"><strong>' + escapeHtml(template.label || template.templateId) + '</strong><small>' +
            escapeHtml(template.description || template.templateId) +
            '</small><div class="button-row"><button class="button secondary" type="button" data-template-index="' + index + '">直接加入</button></div></div>'
          )).join("")
          : '<div class="empty-state">当前没有可直接套用的事实模板。</div>';
        for (const button of $("factCapabilityTemplates").querySelectorAll("[data-template-index]")) {
          button.addEventListener("click", () => {
            const template = templates[Number(button.dataset.templateIndex)];
            appendJsonLines($("dynamicFactRequirementsInput"), template?.draft?.dynamicFactRequirementsDraft || []);
            appendJsonLines($("contextualContentInput"), template?.draft?.contextualContentDraft || []);
            showFeedback("模板内容已经加入，你可以继续补充细节。", "info");
            setActiveSection("facts");
          });
        }
      }

      function renderIssues(viewModel) {
        const issues = viewModel.diagnostics?.validationIssues || [];
        $("issues").innerHTML = issues.length
          ? issues.map((issue) => (
            '<div class="issue ' + escapeHtml(severityTone(issue)) + '"><strong>' +
            escapeHtml(issueHeading(issue)) + "</strong><p>" + escapeHtml(issue.message) + "</p></div>"
          )).join("")
          : '<div class="issue-note">当前没有需要先处理的问题。</div>';

        const diff = viewModel.diffSummary || {};
        const entries = Object.entries(diff).filter(([, value]) => value);
        $("diffSummary").innerHTML = entries.length
          ? entries.map(([key]) => (
            '<span class="tag">' +
            escapeHtml((DIFF_LABELS[key] || "一项内容").replace("有变化", "已改")) +
            "</span>"
          )).join("")
          : '<span class="tag ok">当前没有新的变更范围</span>';
      }

      function writeEditorFromProposal(proposal) {
        $("requiredInput").value = (proposal.requiredCorePointTexts || []).join("\\n");
        $("candidateInput").value = (proposal.candidateCorePointTexts || []).join("\\n");
        $("optionalInput").value = (proposal.optionalSupportPointTexts || []).join("\\n");
        $("targetWordCountInput").value = proposal.deliveryProfileDraft?.targetWordCount || "";
        $("hardCeilingInput").value = proposal.deliveryProfileDraft?.hardCeiling || "";
        $("maxActionInput").value = proposal.deliveryProfileDraft?.maxActionPointCount || "";
        $("contextualTaskLabelInput").value = proposal.expressionPolicyDraft?.contextualTaskLabel || "";
        $("toneRequirementInput").value = proposal.audienceProfileOverrides?.toneRequirement || "";
        $("toneGuidanceInput").value = proposal.expressionPolicyDraft?.toneGuidance || "";
        $("preferredAddressInput").value = (proposal.audienceProfileOverrides?.preferredAddressSignals || []).join("\\n");
        $("openingSignalsInput").value = (proposal.audienceProfileOverrides?.openingSignals || []).join("\\n");
        $("bannedExpressionInput").value = (proposal.expressionPolicyDraft?.bannedExpressionSignals || []).join("\\n");
        $("forbiddenOpeningInput").value = (proposal.expressionPolicyDraft?.forbiddenOpeningFrames || []).join("\\n");
        $("replacementExpressionInput").value = (proposal.expressionPolicyDraft?.replacementExpressionSignals || [])
          .map((item) => [item.targetSignal, item.replacementSignal].filter(Boolean).join(" => "))
          .join("\\n");
        $("dynamicFactRequirementsInput").value = (proposal.dynamicFactRequirementsDraft || [])
          .map(draftLine)
          .filter(Boolean)
          .join("\\n");
        $("contextualContentInput").value = (proposal.contextualContentDraft || [])
          .map(draftLine)
          .filter(Boolean)
          .join("\\n");
      }

      function renderPreview(viewModel) {
        const preview = viewModel.preview?.ruleSet || {};
        const prompt = preview.firstDraftPrompt || {};
        const sections = preview.modelFacingDraft?.sections || [];
        const issueCount = (viewModel.diagnostics?.validationIssues || []).length;
        const changedCount = Object.values(viewModel.diffSummary || {}).filter(Boolean).length;
        const previewBadge = $("previewBadge");

        previewBadge.textContent = issueCount > 0 ? "先处理问题" : changedCount > 0 ? "已有明确变化" : "暂未改动";
        previewBadge.className = "status-pill " + (issueCount > 0 ? "warning" : changedCount > 0 ? "neutral" : "neutral");

        $("previewSummary").innerHTML = [
          '<div class="preview-card"><span>影响判断</span><strong>' +
          escapeHtml(issueCount > 0 ? "先处理问题" : changedCount > 0 ? "本次草案会影响输出口径" : "当前没有新的影响变化") +
          "</strong></div>",
          '<div class="prompt-stats">' +
            '<div class="preview-card"><span>变更范围</span><strong>' + escapeHtml(changedCount) + " 项</strong></div>" +
            '<div class="preview-card"><span>待处理</span><strong>' + escapeHtml(issueCount) + " 项</strong></div>" +
            '<div class="preview-card"><span>新增说明</span><strong>' + escapeHtml(sections.length) + " 段</strong></div>" +
          "</div>"
        ].join("");

        $("promptPreview").textContent = "系统说明：\\n" + (prompt.system || "") + "\\n\\n任务说明：\\n" + (prompt.user || "");

        const currentDiagnostics = viewModel.diagnostics?.current || {};
        const previewDiagnostics = viewModel.diagnostics?.preview || {};
        $("technicalSummary").innerHTML = [
          ["正式规则状态", formatStatusLabel(currentDiagnostics.formalMainlineStatus)],
          ["草案状态", formatStatusLabel(previewDiagnostics.formalMainlineStatus)],
          ["生成说明状态", previewDiagnostics.firstDraftMessageStatus || "未声明"],
          ["上下文准备情况", previewDiagnostics.activeContextStatus || "未声明"],
          ["允许直接改正式配置", viewModel.reviewBoundary?.canWritePackFile ? "允许" : "不允许"]
        ].map((item) => (
          '<div class="technical-row"><span>' + escapeHtml(item[0]) + '</span><span>' + escapeHtml(item[1]) + "</span></div>"
        )).join("");
      }

      function joinDraftText(draft) {
        if (!draft) return "暂无结果。";
        return [draft.title || "", draft.body || ""].filter(Boolean).join("\\n");
      }

      function renderRuntimePreview(result) {
        if (!result) {
          $("runtimePreviewStatus").textContent = "当前还没有把草案送进正式链试跑。";
          $("runtimePreviewFinalDraft").textContent = "暂无结果。";
          $("runtimePreviewFirstDraft").textContent = "暂无结果。";
          $("runtimePreviewPrompt").textContent = "暂无结果。";
          $("runtimePreviewCheck").textContent = "暂无结果。";
          return;
        }

        $("runtimePreviewStatus").textContent = [
          result.summaryText || "本轮试跑已完成。",
          result.timings?.totalElapsedMs != null ? "总耗时 " + String(result.timings.totalElapsedMs) + "ms" : null,
          result.weatherResolution?.value?.condition ? "条件 " + result.weatherResolution.value.condition : null
        ].filter(Boolean).join("；");
        $("runtimePreviewFinalDraft").textContent = joinDraftText(result.finalDraft);
        $("runtimePreviewFirstDraft").textContent = joinDraftText(result.firstDraft);
        $("runtimePreviewPrompt").textContent = [
          "system:",
          result.firstDraftPrompt?.system || "",
          "",
          "user:",
          result.firstDraftPrompt?.user || ""
        ].join("\\n");
        $("runtimePreviewCheck").textContent = JSON.stringify({
          draftCheck: result.draftCheck || null,
          postFinisherCheck: result.postFinisherCheck || null,
          repair: result.repair || null,
          finalGuardrail: result.finalGuardrail || null
        }, null, 2);
      }

      function runtimePreviewRequestFromEditor() {
        return {
          requestTimeLocal: $("runtimePreviewRequestTimeInput").value,
          factPreset: $("runtimePreviewFactPresetInput").value,
          regionLevel1: $("runtimePreviewRegionLevel1Input").value.trim(),
          regionLevel2: $("runtimePreviewRegionLevel2Input").value.trim(),
          regionLevel3: $("runtimePreviewRegionLevel3Input").value.trim()
        };
      }

      function setActiveSection(sectionId) {
        state.activeSection = sectionId;
        for (const button of $("editorNav").querySelectorAll("[data-section]")) {
          button.classList.toggle("active", button.dataset.section === sectionId);
        }
        for (const section of document.querySelectorAll(".editor-section")) {
          section.classList.toggle("active", section.dataset.section === sectionId);
        }
      }

      function normalizeWorkspacePage(value) {
        return WORKSPACE_PAGES.includes(value) ? value : "scene";
      }

      function workspacePageFromHash() {
        const hash = String(window.location.hash || "").replace(/^#/, "");
        const page = hash.startsWith("page-") ? hash.slice(5) : hash;
        return normalizeWorkspacePage(page);
      }

      function setActiveWorkspacePage(page, options = {}) {
        const nextPage = normalizeWorkspacePage(page);
        state.activeWorkspacePage = nextPage;

        for (const node of document.querySelectorAll("[data-workspace-page]")) {
          const isActive = node.dataset.workspacePage === nextPage;
          if (node.classList.contains("workspace-page")) {
            node.classList.toggle("is-active", isActive);
            node.hidden = !isActive;
          } else {
            node.classList.toggle("active", isActive);
            node.setAttribute("aria-pressed", isActive ? "true" : "false");
          }
        }

        if (options.syncHash !== false) {
          const nextHash = "#page-" + nextPage;
          if (window.location.hash !== nextHash) {
            window.location.hash = nextHash;
          }
        }
      }

      function bindWorkspaceNav() {
        const nav = $("workspaceNav");
        if (!nav) return;
        const buttons = Array.from(nav.querySelectorAll("[data-workspace-page]"));

        for (const button of buttons) {
          button.addEventListener("click", () => {
            setActiveWorkspacePage(button.dataset.workspacePage);
          });
        }

        window.addEventListener("hashchange", () => {
          setActiveWorkspacePage(workspacePageFromHash(), { syncHash: false });
        });

        setActiveWorkspacePage(workspacePageFromHash(), { syncHash: false });
      }

      function bindWorkspacePageActions() {
        for (const button of document.querySelectorAll("[data-open-page]")) {
          button.addEventListener("click", () => {
            setActiveWorkspacePage(button.dataset.openPage);
          });
        }
      }

      function render(viewModel, shouldResetEditor) {
        state.viewModel = viewModel;
        const options = viewModel.selectorOptions;
        fillSelect($("contextProfileSelect"), options.contextProfiles, viewModel.selection.contextProfileRef);
        fillSelect($("deliveryProfileSelect"), options.deliveryProfiles, viewModel.selection.deliveryProfileRef);
        fillSelect($("audienceProfileSelect"), options.audienceProfiles, viewModel.selection.audienceProfileRef);
        fillSelect($("audienceSegmentSelect"), options.audienceSegments, viewModel.selection.audienceSegmentRef);
        $("scenePromptInput").value = state.sceneIntent;
        updateBoundary(viewModel);
        renderSelectionSummary(viewModel);
        renderSceneResults(viewModel);
        renderDecision(viewModel);
        renderRuleMetrics(viewModel.currentRuleSet, options);
        renderRuleList(viewModel.currentRuleSet);
        renderFactCapabilityTemplates(viewModel);
        renderIssues(viewModel);
        if (shouldResetEditor) writeEditorFromProposal(viewModel.ruleDraft);
        renderPreview(viewModel);
        setActiveSection(state.activeSection || "core");
      }

      async function loadViewModel() {
        const button = $("loadButton");
        state.sceneIntent = $("scenePromptInput").value.trim();
        setBusy(true, button);
        showFeedback("", "");
        try {
          const viewModel = await postJson(VIEW_ENDPOINT, { selection: selection() });
          render(viewModel, true);
          showFeedback("筛选结果已更新。", "info");
        } catch (error) {
          showFeedback(error.message, "error");
          $("promptPreview").textContent = error.message;
        } finally {
          setBusy(false, button);
        }
      }

      async function previewDraft() {
        const button = $("previewButton");
        setBusy(true, button);
        showFeedback("", "");
        try {
          const viewModel = await postJson(PREVIEW_ENDPOINT, {
            selection: selection(),
            ruleDraft: ruleDraftFromEditor()
          });
          render(viewModel, false);
          showFeedback("影响结果已更新。", "info");
        } catch (error) {
          showFeedback(error.message, "error");
        } finally {
          setBusy(false, button);
        }
      }

      async function runRuntimePreview() {
        const button = $("runRuntimePreviewButton");
        setBusy(true, button);
        showFeedback("", "");
        try {
          const result = await postJson(DRAFT_RUNTIME_PREVIEW_ENDPOINT, {
            targetPackRef: state.viewModel?.targetPack?.targetPackRef || null,
            selection: selection(),
            ruleDraft: ruleDraftFromEditor(),
            runtimeRequest: runtimePreviewRequestFromEditor()
          });
          renderRuntimePreview(result);
          showFeedback("草案已经按正式链试跑完成。", "info");
        } catch (error) {
          renderRuntimePreview(null);
          $("runtimePreviewStatus").textContent = "正式链试跑失败：" + error.message;
          $("runtimePreviewCheck").textContent = error.message;
          showFeedback(error.message, "error");
        } finally {
          setBusy(false, button);
        }
      }

      $("loadButton").addEventListener("click", () => loadViewModel());
      $("scenePromptInput").addEventListener("keydown", (event) => {
        if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && !state.busy) {
          loadViewModel();
        }
      });
      $("previewButton").addEventListener("click", () => previewDraft());
      $("runRuntimePreviewButton").addEventListener("click", () => runRuntimePreview());
      $("resetButton").addEventListener("click", () => {
        if (state.viewModel) {
          writeEditorFromProposal(state.viewModel.currentRuleDraft || {});
          showFeedback("内容已经恢复到当前规则对应的初始状态。", "info");
        }
      });
      for (const button of $("editorNav").querySelectorAll("[data-section]")) {
        button.addEventListener("click", () => setActiveSection(button.dataset.section));
      }

      bindWorkspaceNav();
      bindWorkspacePageActions();
      fillPairOptions($("runtimePreviewFactPresetInput"), DRAFT_RUNTIME_FACT_OPTIONS, "none");
      $("runtimePreviewRequestTimeInput").value = nowForInput();
      renderRuntimePreview(null);

      if (INITIAL_VIEW_MODEL) {
        render(INITIAL_VIEW_MODEL, true);
      }

      loadViewModel();
    </script>
  </body>
</html>`;
}

module.exports = {
  renderPackRuleWorkbenchShell
};
