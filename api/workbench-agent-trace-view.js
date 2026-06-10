"use strict";

function renderWorkbenchAgentTraceShell({ initialOutputDir = "" } = {}) {
  const bootScript = JSON.stringify({
    initialOutputDir: typeof initialOutputDir === "string" ? initialOutputDir : ""
  })
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>TAD OS Agent Trace</title>
    <style>
      :root {
        color-scheme: dark;
        --bg: #07111a;
        --panel: #0d1823;
        --panel-strong: #101f2d;
        --line: rgba(131, 180, 255, 0.14);
        --text: #d9e7f3;
        --muted: #7f95a8;
        --accent: #8df7d3;
        --accent-strong: #58d8ff;
        --warn: #ffc979;
        --error: #ff8f8f;
        --ready: #8df7d3;
        --running: #58d8ff;
        --idle: #7f95a8;
        --mono: "SFMono-Regular", "JetBrains Mono", "IBM Plex Mono", "Menlo", monospace;
        --sans: "SF Pro Display", "PingFang SC", "Helvetica Neue", sans-serif;
      }

      * { box-sizing: border-box; }
      html, body { margin: 0; min-height: 100%; background: radial-gradient(circle at top, #102235 0%, var(--bg) 58%); color: var(--text); font-family: var(--sans); }
      body { padding: 24px; }
      .shell { max-width: 1600px; margin: 0 auto; display: grid; gap: 18px; }
      .toolbar, .panel, .console-line, .metric-card, .empty-card {
        border: 1px solid var(--line);
        background: rgba(9, 17, 26, 0.82);
        backdrop-filter: blur(18px);
        border-radius: 18px;
      }
      .toolbar { padding: 18px 20px; display: grid; gap: 14px; }
      .toolbar-top { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
      .title-wrap h1 { margin: 0; font-size: 24px; letter-spacing: 0.04em; }
      .title-wrap p { margin: 6px 0 0; color: var(--muted); font-size: 14px; }
      .toolbar-actions { display: flex; gap: 10px; flex-wrap: wrap; }
      .btn, .input, .toggle {
        border-radius: 12px;
        border: 1px solid var(--line);
        background: rgba(15, 31, 45, 0.88);
        color: var(--text);
        font: inherit;
      }
      .btn {
        padding: 10px 14px;
        cursor: pointer;
        transition: border-color 140ms ease, transform 140ms ease, background 140ms ease;
      }
      .btn:hover { border-color: rgba(141, 247, 211, 0.36); transform: translateY(-1px); }
      .btn-primary { background: linear-gradient(135deg, rgba(88, 216, 255, 0.18), rgba(141, 247, 211, 0.14)); }
      .toolbar-form { display: grid; grid-template-columns: minmax(320px, 1fr) auto auto; gap: 10px; align-items: center; }
      .input { width: 100%; padding: 12px 14px; font-family: var(--mono); font-size: 13px; }
      .toggle { display: inline-flex; align-items: center; gap: 8px; padding: 0 12px; height: 44px; white-space: nowrap; }
      .toggle input { accent-color: #8df7d3; }
      .status-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
      .metric-card { padding: 14px 16px; }
      .metric-card strong { display: block; font-size: 18px; margin-bottom: 4px; color: var(--accent); }
      .metric-card span { color: var(--muted); font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; }
      .grid { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(320px, 0.9fr); gap: 18px; align-items: start; }
      .panel { overflow: hidden; }
      .panel-head { display: flex; justify-content: space-between; align-items: center; padding: 16px 18px; border-bottom: 1px solid var(--line); gap: 12px; }
      .panel-head strong { font-size: 13px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--accent-strong); }
      .panel-head span { color: var(--muted); font-size: 12px; }
      .console { padding: 10px; display: grid; gap: 8px; max-height: calc(100vh - 260px); overflow: auto; }
      .console-line { padding: 12px 14px; cursor: pointer; transition: border-color 120ms ease, background 120ms ease; }
      .console-line:hover { border-color: rgba(88, 216, 255, 0.34); }
      .console-line.active { border-color: rgba(141, 247, 211, 0.44); background: rgba(13, 28, 39, 0.96); }
      .console-line-head { display: grid; grid-template-columns: 54px 90px minmax(0, 1fr) auto; gap: 12px; align-items: start; font-family: var(--mono); font-size: 12px; }
      .line-no { color: var(--muted); }
      .line-tag { color: var(--accent); }
      .line-stage { color: var(--accent-strong); }
      .line-time { color: var(--muted); }
      .line-summary { margin-top: 8px; font-family: var(--mono); font-size: 13px; line-height: 1.6; color: var(--text); white-space: pre-wrap; word-break: break-word; }
      .line-meta { margin-top: 10px; display: flex; gap: 8px; flex-wrap: wrap; }
      .chip {
        border: 1px solid var(--line);
        border-radius: 999px;
        padding: 4px 8px;
        font-family: var(--mono);
        font-size: 11px;
        color: var(--muted);
      }
      .tone-ready .line-tag, .badge.ready { color: var(--ready); }
      .tone-running .line-tag, .badge.running { color: var(--running); }
      .tone-error .line-tag, .badge.error { color: var(--error); }
      .tone-warn .line-tag, .badge.warn { color: var(--warn); }
      .tone-idle .line-tag, .badge.idle { color: var(--idle); }
      .detail-body { padding: 16px 18px 18px; display: grid; gap: 14px; }
      .detail-copy { color: var(--muted); font-size: 13px; line-height: 1.7; }
      .detail-meta { display: grid; gap: 8px; }
      .detail-row { display: flex; justify-content: space-between; gap: 12px; border-bottom: 1px dashed var(--line); padding-bottom: 8px; font-size: 13px; }
      .detail-row span:first-child { color: var(--muted); }
      .detail-pre {
        margin: 0;
        padding: 14px;
        border-radius: 14px;
        border: 1px solid rgba(141, 247, 211, 0.12);
        background: rgba(5, 10, 16, 0.88);
        color: #bfe4d8;
        font-family: var(--mono);
        font-size: 12px;
        line-height: 1.6;
        white-space: pre-wrap;
        word-break: break-word;
        max-height: calc(100vh - 420px);
        overflow: auto;
      }
      .empty-card { padding: 28px; color: var(--muted); line-height: 1.8; }
      .status-message {
        min-height: 20px;
        color: var(--muted);
        font-family: var(--mono);
        font-size: 12px;
      }
      .status-message.error { color: var(--error); }
      @media (max-width: 1100px) {
        .grid { grid-template-columns: 1fr; }
        .status-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @media (max-width: 720px) {
        body { padding: 14px; }
        .toolbar-form { grid-template-columns: 1fr; }
        .status-strip { grid-template-columns: 1fr; }
        .console-line-head { grid-template-columns: 46px 78px 1fr; }
        .line-time { grid-column: 2 / span 2; }
      }
    </style>
  </head>
  <body>
    <div class="shell">
      <section class="toolbar">
        <div class="toolbar-top">
          <div class="title-wrap">
            <h1>Agent Trace Console</h1>
            <p>独立测试面板。显示 agent 可见判断轨迹与实时事件流，不展示模型原始内部思维。</p>
          </div>
          <div class="toolbar-actions">
            <button class="btn" id="backWorkbenchBtn" type="button">返回工作台</button>
            <button class="btn btn-primary" id="refreshTraceBtn" type="button">立即刷新</button>
          </div>
        </div>
        <div class="toolbar-form">
          <input class="input" id="outputDirInput" placeholder="输入 outputDir，例如 /Users/rick/.../test-results/xxx" spellcheck="false">
          <label class="toggle"><input type="checkbox" id="autoPollInput" checked> 自动轮询</label>
          <button class="btn" id="applyOutputDirBtn" type="button">读取 Trace</button>
        </div>
        <div class="status-strip" id="statusStrip"></div>
        <div class="status-message" id="statusMessage">等待选择输出目录。</div>
      </section>

      <div class="grid">
        <section class="panel">
          <div class="panel-head">
            <strong>Trace Stream</strong>
            <span id="traceCountLabel">0 lines</span>
          </div>
          <div class="console" id="traceConsole"></div>
        </section>

        <section class="panel">
          <div class="panel-head">
            <strong>Raw Detail</strong>
            <span id="detailTitle">等待选择</span>
          </div>
          <div class="detail-body" id="detailPanel"></div>
        </section>
      </div>
    </div>

    <script>
      const BOOT = ${bootScript};
      const TRACE_ENDPOINT = "/api/v0/agent-harness/hermes/orchestration-trace";
      const TRACE_EVENTS_ENDPOINT = "/api/v0/agent-harness/hermes/orchestration-trace/events";
      const outputDirInput = document.getElementById("outputDirInput");
      const autoPollInput = document.getElementById("autoPollInput");
      const applyOutputDirBtn = document.getElementById("applyOutputDirBtn");
      const refreshTraceBtn = document.getElementById("refreshTraceBtn");
      const backWorkbenchBtn = document.getElementById("backWorkbenchBtn");
      const statusStrip = document.getElementById("statusStrip");
      const statusMessage = document.getElementById("statusMessage");
      const traceConsole = document.getElementById("traceConsole");
      const traceCountLabel = document.getElementById("traceCountLabel");
      const detailTitle = document.getElementById("detailTitle");
      const detailPanel = document.getElementById("detailPanel");

      const stageLabels = {
        evidence_collect: "evidence_collect",
        evidence_resolve: "evidence_resolve",
        conflict_review: "conflict_review",
        pack_synthesize: "pack_synthesize",
        cross_review: "cross_review"
      };

      const state = {
        outputDir: BOOT.initialOutputDir || "",
        trace: null,
        selectedIndex: 0,
        pollTimer: null,
        loading: false,
        eventSource: null
      };

      function escapeHtml(value) {
        return String(value == null ? "" : value)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#39;");
      }

      function normalizeText(value) {
        return typeof value === "string" ? value.trim() : "";
      }

      function formatDurationMs(value) {
        const numeric = Number(value);
        if (!Number.isFinite(numeric) || numeric <= 0) {
          return "0ms";
        }
        if (numeric < 1000) {
          return String(Math.round(numeric)) + "ms";
        }
        if (numeric < 60000) {
          return (numeric / 1000).toFixed(1).replace(/\\.0$/, "") + "s";
        }
        const minutes = Math.floor(numeric / 60000);
        const seconds = Math.round((numeric % 60000) / 1000);
        return String(minutes) + "m " + String(seconds) + "s";
      }

      function summarizeEmbedding(embedding) {
        if (!embedding || typeof embedding !== "object") {
          return "embedding=--";
        }
        const enabled = embedding.enabled === false ? "off" : embedding.enabled === true ? "on" : "--";
        const batchSize = Number(embedding.batchSize);
        const provider = normalizeText(embedding.provider);
        const model = normalizeText(embedding.model);
        return "embedding=" + enabled
          + (Number.isFinite(batchSize) && batchSize > 0 ? "/batch=" + String(batchSize) : "")
          + (provider ? "/provider=" + provider : "")
          + (model ? "/model=" + model : "");
      }

      function formatClock(value) {
        const text = normalizeText(value);
        if (!text) {
          return "--:--:--";
        }
        const date = new Date(text);
        if (Number.isNaN(date.getTime())) {
          return text;
        }
        return date.toLocaleTimeString("zh-CN", { hour12: false });
      }

      function countItems(value) {
        return Array.isArray(value) ? value.length : 0;
      }

      function describeCandidateResolution(item) {
        if (!item || typeof item !== "object") {
          return "未形成治理裁决。";
        }
        const evidenceResolution = normalizeText(item.evidenceResolution);
        if (evidenceResolution === "verified_with_public_evidence") {
          return "已拿到高权威公开补证。";
        }
        if (evidenceResolution === "verified") {
          return "已拿到补证结论。";
        }
        if (evidenceResolution === "partially_verified") {
          return "已拿到部分公开佐证，仍需继续补证。";
        }
        if (evidenceResolution === "unresolved_gap") {
          return "仍存在未解决证据缺口。";
        }
        if (normalizeText(item.conflictResolution) === "confirmed_conflict") {
          return "冲突已被确认，当前不能直接进入候选编译。";
        }
        if (normalizeText(item.conflictResolution) === "boundary_conflict") {
          return "存在边界冲突，需要先澄清范围。";
        }
        if (item.requiresHumanDecision === true) {
          return "需要人工裁决后才能继续。";
        }
        return "当前候选可继续回到 PDE 审查。";
      }

      function buildGovernanceCandidateLines(trace) {
        const zone = trace && trace.governanceResolutionZone && typeof trace.governanceResolutionZone === "object"
          ? trace.governanceResolutionZone
          : null;
        const items = Array.isArray(zone && zone.candidateResolutionIndex) ? zone.candidateResolutionIndex : [];
        if (items.length === 0) {
          return [];
        }
        const priorityRank = {
          unresolved_gap: 1,
          partially_verified: 2,
          confirmed_conflict: 3,
          boundary_conflict: 4,
          verified_with_public_evidence: 5,
          verified: 6
        };
        return items
          .slice()
          .sort((left, right) => {
            const leftKey = normalizeText(left.evidenceResolution) || normalizeText(left.conflictResolution) || (left.requiresHumanDecision ? "human" : "ready");
            const rightKey = normalizeText(right.evidenceResolution) || normalizeText(right.conflictResolution) || (right.requiresHumanDecision ? "human" : "ready");
            const leftRank = priorityRank[leftKey] || (left.requiresHumanDecision ? 4 : 9);
            const rightRank = priorityRank[rightKey] || (right.requiresHumanDecision ? 4 : 9);
            if (leftRank !== rightRank) {
              return leftRank - rightRank;
            }
            return normalizeText(left.candidateId).localeCompare(normalizeText(right.candidateId), "zh-Hans-CN");
          })
          .slice(0, 10)
          .map((item, index) => {
            const evidenceResolution = normalizeText(item.evidenceResolution) || "none";
            const conflictResolution = normalizeText(item.conflictResolution) || "none";
            const externalEvidenceSummary = item.externalEvidenceSummary || {};
            return {
              index: index + 1,
              tone: evidenceResolution === "verified_with_public_evidence" || evidenceResolution === "verified"
                ? "ready"
                : evidenceResolution === "partially_verified"
                  ? "warn"
                  : evidenceResolution === "unresolved_gap" || conflictResolution === "confirmed_conflict"
                    ? "error"
                    : item.requiresHumanDecision === true
                      ? "warn"
                      : "running",
              tag: "CAND",
              stage: normalizeText(item.candidateId) || "candidate",
              time: "--:--:--",
              summary: describeCandidateResolution(item),
              meta: [
                "evidence=" + evidenceResolution,
                "conflict=" + conflictResolution,
                item.requiresHumanDecision === true ? "human=required" : null,
                externalEvidenceSummary.topAuthorityLevel ? "topAuthority=" + externalEvidenceSummary.topAuthorityLevel : null,
                Number.isFinite(Number(externalEvidenceSummary.findingCount))
                  ? "findings=" + String(Number(externalEvidenceSummary.findingCount))
                  : null
              ].filter(Boolean),
              detail: item
            };
          });
      }

      function pickFirstReadableValue(source, paths) {
        if (!source || typeof source !== "object") {
          return "";
        }
        for (const path of paths) {
          let current = source;
          for (const key of path) {
            if (!current || typeof current !== "object") {
              current = "";
              break;
            }
            current = current[key];
          }
          if (typeof current === "string" && current.trim()) {
            return current.trim();
          }
          if (Array.isArray(current) && current.length > 0) {
            const first = current[0];
            if (typeof first === "string" && first.trim()) {
              return first.trim();
            }
          }
        }
        return "";
      }

      function summarizeStage(stageId, finalResponseJson) {
        if (!finalResponseJson) {
          return "当前还没有结构化返回。";
        }
        if (stageId === "evidence_collect") {
          return pickFirstReadableValue(finalResponseJson, [["evidence_summary"]]) || "已整理证据缺口。";
        }
        if (stageId === "evidence_resolve") {
          return pickFirstReadableValue(finalResponseJson, [["resolution_summary"], ["resolutionSummary"]]) || "已推进证据核查。";
        }
        if (stageId === "conflict_review") {
          return pickFirstReadableValue(finalResponseJson, [["conflict_summary"]]) || "已推进冲突裁决。";
        }
        if (stageId === "pack_synthesize") {
          return pickFirstReadableValue(finalResponseJson, [["pack_summary"]]) || "已综合建包。";
        }
        if (stageId === "cross_review") {
          return pickFirstReadableValue(finalResponseJson, [["review_verdict"]]) || "已完成交叉复审。";
        }
        return "该阶段已返回结果。";
      }

      function buildStatusCards(trace) {
        if (!trace) {
          return [
            ["状态", "未读取"],
            ["当前阶段", "--"],
            ["完成阶段", "0 / 0"],
            ["治理候选", "--"],
            ["补证推进", "--"],
            ["总耗时", "--"]
          ];
        }
        const summary = trace.traceSummary || {};
        const governanceSnapshot = trace.governanceSnapshot || {};
        const loopDecisionSummary = trace.loopDecisionSummary || {};
        const completedExecutionStageCount = Number(summary.completedExecutionStageCount);
        const baseStageCount = Number(summary.baseStageCount);
        const hasCycleExecution = Number.isFinite(completedExecutionStageCount)
          && Number.isFinite(baseStageCount)
          && completedExecutionStageCount > baseStageCount;
        const completedStageValue = hasCycleExecution
          ? String(completedExecutionStageCount)
          : String(summary.completedStageCount || 0) + " / " + String(summary.totalStageCount || 0);
        const completedStageLabel = hasCycleExecution ? "已跑阶段" : "完成阶段";
        return [
          ["状态", summary.status || "unknown"],
          ["当前阶段", summary.currentStageId || summary.failedStageId || "waiting"],
          ["循环决策", summary.loopAction ? (summary.loopAction + (summary.loopReason ? " / " + summary.loopReason : "")) : "--"],
          [completedStageLabel, completedStageValue],
          ["治理候选", String(governanceSnapshot.candidateResolutionCount || 0)],
          ["补证推进", String(governanceSnapshot.researchedItemCount || 0) + " / " + String(governanceSnapshot.publicResearchItemCount || 0)],
          ["总耗时", formatDurationMs(summary.totalDurationMs)]
        ];
      }

      function buildTraceLines(trace) {
        if (!trace) {
          return [];
        }
        const lines = [];
        const requestArtifact = trace.requestArtifact || {};
        const progressSnapshot = trace.progressSnapshot || {};
        const governanceSnapshot = trace.governanceSnapshot || {};
        const currentRound = progressSnapshot.currentRound || null;
        const stageResults = Array.isArray(trace.stageResults) ? trace.stageResults : [];
        const candidateLines = buildGovernanceCandidateLines(trace);

        lines.push({
          tone: "ready",
          tag: "BOOT",
          stage: "request",
          time: formatClock(progressSnapshot.executionSummary?.startedAt),
          summary: "goal=" + (requestArtifact.businessGoal || progressSnapshot.businessGoal || "unknown")
            + "\\nmode=" + (requestArtifact.continueUntilBuildable ? "continue_until_buildable" : "single_cycle")
            + "\\noutputDir=" + (trace.outputDir || "--"),
          meta: [
            "stageTimeout=" + String(requestArtifact.stageTimeoutMs || "--"),
            "topK=" + String(requestArtifact.topK || "--"),
            summarizeEmbedding(requestArtifact.embedding || progressSnapshot.embedding)
          ],
          detail: requestArtifact
        });

        lines.push({
          tone: progressSnapshot.status === "failed" ? "error" : progressSnapshot.status === "running" ? "running" : "ready",
          tag: "STATE",
          stage: progressSnapshot.currentStageId || progressSnapshot.failedStageId || "orchestration",
          time: formatClock(progressSnapshot.executionSummary?.completedAt || progressSnapshot.executionSummary?.startedAt),
          summary: "status=" + (progressSnapshot.status || "unknown")
            + "\\ncurrent=" + (progressSnapshot.currentStageId || "idle")
            + (currentRound ? "\\nround=" + String(currentRound.roundIndex || "--") + "/" + String(currentRound.maxRoundCount || "--") : "")
            + (progressSnapshot.errorMessage ? "\\nerror=" + progressSnapshot.errorMessage : ""),
          meta: [
            "completed=" + String((trace.traceSummary?.completedExecutionStageCount ?? trace.traceSummary?.completedStageCount) || 0),
            "baseStages=" + String((trace.traceSummary?.baseStageCount ?? trace.traceSummary?.totalStageCount) || 0),
            currentRound ? "batch=" + String(currentRound.batchItemCount || 0) : null,
            currentRound ? "queueLeft=" + String(currentRound.queueRemainingCount || 0) : null
          ].filter(Boolean),
          detail: progressSnapshot
        });

        if (governanceSnapshot.candidateResolutionCount > 0) {
          lines.push({
            tone: governanceSnapshot.unresolvedGapCandidateCount > 0
              || governanceSnapshot.confirmedConflictCandidateCount > 0
              ? "warn"
              : governanceSnapshot.verifiedCandidateCount > 0
                ? "ready"
                : "running",
            tag: "GOV",
            stage: "governance",
            time: formatClock(progressSnapshot.executionSummary?.completedAt || progressSnapshot.executionSummary?.startedAt),
            summary: "verified=" + String(governanceSnapshot.verifiedCandidateCount || 0)
              + "\\npublicVerified=" + String(governanceSnapshot.verifiedWithPublicEvidenceCandidateCount || 0)
              + "\\npartial=" + String(governanceSnapshot.partiallyVerifiedCandidateCount || 0)
              + " unresolved=" + String(governanceSnapshot.unresolvedGapCandidateCount || 0),
            meta: [
              "human=" + String(governanceSnapshot.humanDecisionCandidateCount || 0),
              "researched=" + String(governanceSnapshot.researchedItemCount || 0) + "/" + String(governanceSnapshot.publicResearchItemCount || 0),
              "highAuthority=" + String(governanceSnapshot.externalResearchHighAuthorityFindingCount || 0),
              "readyForReview=" + String(governanceSnapshot.refreshedReadyForPdeReviewCount || 0)
            ],
            detail: {
              governanceSnapshot,
              governanceResolutionZone: trace.governanceResolutionZone || null,
              postReviewSemantic: trace.postReviewSemantic || null
            }
          });
        }

        if (trace.loopDecisionSummary && typeof trace.loopDecisionSummary === "object") {
          const loopDecisionSummary = trace.loopDecisionSummary;
          lines.push({
            tone: loopDecisionSummary.action === "stop"
              ? "warn"
              : loopDecisionSummary.action === "continue"
                ? "running"
                : "idle",
            tag: "LOOP",
            stage: progressSnapshot.currentStageId || "governance_closed_loop",
            time: formatClock(progressSnapshot.executionSummary?.completedAt || progressSnapshot.executionSummary?.startedAt),
            summary: "action=" + (loopDecisionSummary.action || "--")
              + "\\nreason=" + (loopDecisionSummary.reason || "--")
              + (Array.isArray(loopDecisionSummary.progressSignals) && loopDecisionSummary.progressSignals.length > 0
                ? "\\nsignals=" + loopDecisionSummary.progressSignals.join(", ")
                : ""),
            meta: [
              Number.isFinite(Number(loopDecisionSummary.noProgressCycleStreak))
                ? "streak=" + String(loopDecisionSummary.noProgressCycleStreak)
                : null,
              Array.isArray(loopDecisionSummary.stageOrder) && loopDecisionSummary.stageOrder.length > 0
                ? "next=" + loopDecisionSummary.stageOrder.join(" > ")
                : null
            ].filter(Boolean),
            detail: loopDecisionSummary
          });
        }

        lines.push(...candidateLines);

        if (Array.isArray(trace.agentEvents) && trace.agentEvents.length > 0) {
          lines.push(...trace.agentEvents.map((event) => ({
            tone: normalizeText(event.tone) || "idle",
            tag: normalizeText(event.tag) || normalizeText(event.kind).toUpperCase() || "EVENT",
            stage: normalizeText(event.stageId)
              ? (Number.isFinite(Number(event.roundIndex))
                ? normalizeText(event.stageId) + "#r" + String(event.roundIndex)
                : normalizeText(event.stageId))
              : (normalizeText(event.currentPhase) || "orchestration"),
            time: formatClock(event.occurredAt),
            summary: normalizeText(event.summary) || normalizeText(event.title) || "已记录事件。",
            meta: Array.isArray(event.meta) ? event.meta : [],
            detail: event
          })));
          return lines.map((line, index) => ({
            ...line,
            index: index + 1
          }));
        }

        stageResults.forEach((stageResult) => {
          const stageId = normalizeText(stageResult.stageId) || "unknown_stage";
          lines.push({
            tone: stageResult.status === "completed" ? "ready" : "running",
            tag: "STAGE",
            stage: stageLabels[stageId] || stageId,
            time: formatClock(stageResult.completedAt || stageResult.startedAt),
            summary: summarizeStage(stageId, stageResult.finalResponseJson)
              + "\\nmodel=" + (stageResult.agentResponse?.model || "--")
              + "\\nrounds=" + String(countItems(stageResult.roundResults)),
            meta: [
              "duration=" + formatDurationMs(stageResult.durationMs),
              "task=" + (stageResult.taskType || "--")
            ],
            detail: stageResult
          });

          const roundResults = Array.isArray(stageResult.roundResults) ? stageResult.roundResults : [];
          roundResults.forEach((round) => {
            const batchItems = Array.isArray(round.executionResult?.executionRequest?.prompt?.batchItems)
              ? round.executionResult.executionRequest.prompt.batchItems
              : Array.isArray(round.executionResult?.executionRequest?.agentTaskWindow?.batchItems)
                ? round.executionResult.executionRequest.agentTaskWindow.batchItems
                : Array.isArray(round.executionResult?.requestSummary?.agentTaskWindow?.batchItems)
                  ? round.executionResult.requestSummary.agentTaskWindow.batchItems
                  : [];
            lines.push({
              tone: round.carryForwardItemCount > 0 ? "warn" : "running",
              tag: "ROUND",
              stage: stageId + "#r" + String(round.roundIndex || 0),
              time: formatClock(stageResult.completedAt || stageResult.startedAt),
              summary: "batch=" + String(round.batchItemCount || 0)
                + " dominant=" + (round.requestSummary?.dominantRoleHint || "--")
                + "\\ncarryForward=" + String(round.carryForwardItemCount || 0)
                + " remaining=" + String(round.queueRemainingCount || 0),
              meta: [
                "queue=" + String(round.requestSummary?.autonomousQueueItemCount || "--"),
                "selected=" + String(round.requestSummary?.autonomousQueueSelectedCount || "--")
              ],
              detail: {
                requestSummary: round.requestSummary || null,
                finalResponseJson: round.finalResponseJson || null,
                executionResult: round.executionResult || null,
                batchItems
              }
            });
          });
        });

        if (progressSnapshot.status === "running" && progressSnapshot.currentStageId) {
          lines.push({
            tone: "running",
            tag: "ACTIVE",
            stage: progressSnapshot.currentStageId,
            time: formatClock(new Date().toISOString()),
            summary: "当前阶段仍在执行中，面板会继续自动轮询。\\n如果这一行长期不动，就说明 agent 还卡在同一阶段。",
            meta: [
              "currentPhase=" + (progressSnapshot.currentPhase || "--")
            ],
            detail: {
              progressSnapshot,
              executionSummary: progressSnapshot.executionSummary || null
            }
          });
        }

        return lines.map((line, index) => ({
          ...line,
          index: index + 1
        }));
      }

      function renderStatusStrip(trace) {
        const cards = buildStatusCards(trace);
        statusStrip.innerHTML = cards.map(([label, value]) => (
          '<article class="metric-card"><strong>' + escapeHtml(value) + '</strong><span>' + escapeHtml(label) + '</span></article>'
        )).join("");
      }

      function renderDetailPanel(line) {
        if (!line) {
          detailTitle.textContent = "等待选择";
          detailPanel.innerHTML = '<div class="empty-card">点左边任意一行，就能看到这一段的原始 request/response/json。</div>';
          return;
        }
        detailTitle.textContent = line.tag + " · " + line.stage;
        detailPanel.innerHTML = '<div class="detail-copy">' + escapeHtml(line.summary) + '</div>' +
          '<div class="detail-meta">' +
            '<div class="detail-row"><span>标签</span><span>' + escapeHtml(line.tag) + '</span></div>' +
            '<div class="detail-row"><span>阶段</span><span>' + escapeHtml(line.stage) + '</span></div>' +
            '<div class="detail-row"><span>时间</span><span>' + escapeHtml(line.time) + '</span></div>' +
          '</div>' +
          '<pre class="detail-pre">' + escapeHtml(JSON.stringify(line.detail || null, null, 2)) + '</pre>';
      }

      function renderTrace(trace) {
        const lines = buildTraceLines(trace);
        traceCountLabel.textContent = String(lines.length) + " lines";
        renderStatusStrip(trace);
        if (lines.length === 0) {
          traceConsole.innerHTML = '<div class="empty-card">当前输出目录还没有可展示的 trace。</div>';
          renderDetailPanel(null);
          return;
        }
        if (state.selectedIndex >= lines.length) {
          state.selectedIndex = 0;
        }
        traceConsole.innerHTML = lines.map((line, index) => (
          '<article class="console-line tone-' + escapeHtml(line.tone || "idle") + (state.selectedIndex === index ? ' active' : '') + '" data-line-index="' + String(index) + '">' +
            '<div class="console-line-head">' +
              '<span class="line-no">' + escapeHtml(String(line.index).padStart(3, "0")) + '</span>' +
              '<span class="line-tag">' + escapeHtml(line.tag) + '</span>' +
              '<span class="line-stage">' + escapeHtml(line.stage) + '</span>' +
              '<span class="line-time">' + escapeHtml(line.time) + '</span>' +
            '</div>' +
            '<div class="line-summary">' + escapeHtml(line.summary) + '</div>' +
            '<div class="line-meta">' + (line.meta || []).map((item) => (
              '<span class="chip">' + escapeHtml(item) + '</span>'
            )).join("") + '</div>' +
          '</article>'
        )).join("");
        renderDetailPanel(lines[state.selectedIndex] || null);
      }

      async function requestTrace() {
        if (!state.outputDir || state.loading) {
          return;
        }
        state.loading = true;
        statusMessage.className = "status-message";
        statusMessage.textContent = "正在读取 " + state.outputDir;
        try {
          const response = await fetch(TRACE_ENDPOINT + "?outputDir=" + encodeURIComponent(state.outputDir), {
            headers: { "accept": "application/json" }
          });
          const body = await response.json();
          if (!response.ok) {
            throw new Error(Array.isArray(body.details) ? body.details.join("；") : (body.error || "trace_request_failed"));
          }
          state.trace = body;
          renderTrace(body);
          statusMessage.textContent = "最后刷新：" + new Date().toLocaleTimeString("zh-CN", { hour12: false });
        } catch (error) {
          state.trace = null;
          renderStatusStrip(null);
          traceConsole.innerHTML = '<div class="empty-card">读取失败：' + escapeHtml(error.message) + '</div>';
          renderDetailPanel(null);
          statusMessage.className = "status-message error";
          statusMessage.textContent = error.message;
        } finally {
          state.loading = false;
        }
      }

      function stopPolling() {
        if (state.pollTimer) {
          clearInterval(state.pollTimer);
          state.pollTimer = null;
        }
        if (state.eventSource) {
          state.eventSource.close();
          state.eventSource = null;
        }
      }

      function startPolling() {
        stopPolling();
        if (!autoPollInput.checked || !state.outputDir) {
          return;
        }
        if (typeof window.EventSource === "function") {
          const source = new EventSource(
            TRACE_EVENTS_ENDPOINT + "?outputDir=" + encodeURIComponent(state.outputDir) + "&intervalMs=1200"
          );
          source.addEventListener("trace", (event) => {
            try {
              const trace = JSON.parse(event.data);
              state.trace = trace;
              renderTrace(trace);
              statusMessage.className = "status-message";
              statusMessage.textContent = "实时流已连接：" + new Date().toLocaleTimeString("zh-CN", { hour12: false });
            } catch (error) {
              statusMessage.className = "status-message error";
              statusMessage.textContent = "实时流解析失败：" + error.message;
            }
          });
          source.addEventListener("heartbeat", () => {
            statusMessage.className = "status-message";
            statusMessage.textContent = "实时流已连接：" + new Date().toLocaleTimeString("zh-CN", { hour12: false });
          });
          source.addEventListener("error", () => {
            statusMessage.className = "status-message";
            statusMessage.textContent = "实时流短暂断开，正在回退到轮询。";
          });
          state.eventSource = source;
        }
        state.pollTimer = window.setInterval(() => {
          void requestTrace();
        }, 1500);
      }

      function applyOutputDir() {
        state.outputDir = normalizeText(outputDirInput.value);
        state.selectedIndex = 0;
        if (!state.outputDir) {
          stopPolling();
          state.trace = null;
          renderStatusStrip(null);
          traceConsole.innerHTML = '<div class="empty-card">先填 outputDir，再读取 trace。</div>';
          renderDetailPanel(null);
          statusMessage.className = "status-message";
          statusMessage.textContent = "等待选择输出目录。";
          return;
        }
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set("outputDir", state.outputDir);
        window.history.replaceState({}, "", nextUrl.toString());
        void requestTrace();
        startPolling();
      }

      applyOutputDirBtn.addEventListener("click", applyOutputDir);
      refreshTraceBtn.addEventListener("click", () => { void requestTrace(); });
      autoPollInput.addEventListener("change", startPolling);
      backWorkbenchBtn.addEventListener("click", () => {
        window.location.href = "/workbench";
      });
      outputDirInput.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          applyOutputDir();
        }
      });
      traceConsole.addEventListener("click", (event) => {
        const line = event.target.closest("[data-line-index]");
        if (!line) {
          return;
        }
        const index = Number(line.getAttribute("data-line-index"));
        if (!Number.isFinite(index)) {
          return;
        }
        state.selectedIndex = index;
        renderTrace(state.trace);
      });

      outputDirInput.value = state.outputDir;
      renderStatusStrip(null);
      renderDetailPanel(null);
      if (state.outputDir) {
        applyOutputDir();
      }
    </script>
  </body>
</html>`;
}

module.exports = {
  renderWorkbenchAgentTraceShell
};
