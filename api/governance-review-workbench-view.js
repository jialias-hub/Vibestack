"use strict";

const {
  WORKBENCH_CHROME_STYLE,
  renderWorkbenchTopNav
} = require("./workbench-chrome");

function renderGovernanceReviewWorkbenchShell() {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>TAD OS 治理审查工作台</title>
    <style>
      :root {
        color-scheme: dark;
        --bg: #101513;
        --surface: #18201c;
        --surface-strong: #202922;
        --surface-raised: rgba(27, 36, 31, 0.94);
        --card: rgba(255, 249, 232, 0.065);
        --ink: #f3eadc;
        --muted: #a6b1a9;
        --line: rgba(243, 234, 220, 0.16);
        --ready: #88d5a2;
        --ready-soft: rgba(88, 178, 119, 0.17);
        --evidence: #e4b861;
        --evidence-soft: rgba(205, 145, 39, 0.19);
        --boundary: #8fc4e8;
        --boundary-soft: rgba(74, 141, 184, 0.19);
        --blocked: #ef8d7c;
        --blocked-soft: rgba(199, 79, 63, 0.2);
        --neutral-soft: rgba(255, 249, 232, 0.075);
        --shadow: 0 26px 64px rgba(0, 0, 0, 0.38);
        --focus: rgba(143, 196, 232, 0.34);
        --ease: cubic-bezier(0.22, 1, 0.36, 1);
        --workbench-nav-bg: rgba(24, 32, 28, 0.88);
        --workbench-nav-line: rgba(243, 234, 220, 0.14);
        --workbench-nav-mark-bg: rgba(243, 234, 220, 0.1);
        --workbench-nav-mark-ink: #f3eadc;
        --workbench-nav-muted: #a6b1a9;
        --workbench-nav-pill-bg: rgba(255, 249, 232, 0.05);
        --workbench-nav-pill-line: rgba(243, 234, 220, 0.12);
        --workbench-nav-pill-active-bg: #f3eadc;
        --workbench-nav-pill-active-line: #f3eadc;
        --workbench-nav-pill-active-ink: #18201c;
      }

      * { box-sizing: border-box; }

      body {
        margin: 0;
        min-height: 100vh;
        color: var(--ink);
        font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
        background:
          radial-gradient(circle at 18% 0%, rgba(136, 213, 162, 0.08), transparent 30%),
          radial-gradient(circle at 84% 10%, rgba(143, 196, 232, 0.07), transparent 26%),
          linear-gradient(180deg, #18201c 0%, var(--bg) 50%, #0b0f0d 100%);
        background-attachment: fixed;
      }

      ::selection {
        color: var(--surface);
        background: var(--boundary);
      }

      button, summary {
        font: inherit;
      }

      button {
        min-height: 44px;
      }

      .shell {
        width: min(1280px, calc(100vw - 32px));
        margin: 0 auto;
        padding: 26px 0 42px;
      }

      ${WORKBENCH_CHROME_STYLE}

      .hero {
        border: 1px solid var(--line);
        background: var(--surface-raised);
        box-shadow: var(--shadow);
        border-radius: 22px;
        padding: clamp(20px, 4vw, 36px);
      }

      .topline {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 22px;
      }

      .eyebrow {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        color: var(--boundary);
        font-size: 13px;
        font-weight: 800;
      }

      .sync {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 8px;
        color: var(--muted);
        font-size: 13px;
      }

      .pill {
        border: 1px solid var(--line);
        border-radius: 999px;
        background: var(--neutral-soft);
        padding: 7px 11px;
      }

      .status-layout {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: clamp(18px, 4vw, 44px);
        align-items: end;
      }

      h1 {
        margin: 0;
        max-width: 780px;
        font-size: clamp(32px, 5vw, 58px);
        line-height: 1.08;
        letter-spacing: 0;
      }

      .reason {
        max-width: 760px;
        margin: 14px 0 0;
        color: var(--muted);
        font-size: clamp(16px, 2vw, 18px);
        line-height: 1.75;
      }

      .hero-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 22px;
      }

      .action-button {
        border: 1px solid var(--line);
        border-radius: 12px;
        background: var(--surface);
        color: var(--ink);
        cursor: pointer;
        padding: 10px 14px;
        transition: transform 180ms var(--ease), border-color 180ms var(--ease), background 180ms var(--ease);
      }

      .action-button:hover {
        transform: translateY(-1px);
      }

      .action-button:focus-visible {
        outline: 3px solid var(--focus);
        outline-offset: 2px;
      }

      .action-button.primary {
        background: var(--ink);
        border-color: var(--ink);
        color: var(--surface);
        font-weight: 800;
      }

      .status-mark {
        min-width: 170px;
        border: 1px solid var(--line);
        border-radius: 18px;
        padding: 16px;
        background: var(--neutral-soft);
      }

      .status-mark strong {
        display: block;
        margin-bottom: 6px;
        font-size: 14px;
      }

      .status-mark span {
        color: var(--muted);
        font-size: 13px;
        line-height: 1.5;
      }

      .home-grid {
        display: grid;
        grid-template-columns: minmax(0, 1.45fr) minmax(320px, 0.85fr);
        gap: 18px;
        margin-top: 18px;
        align-items: start;
      }

      .view[hidden] {
        display: none;
      }

      .panel {
        border: 1px solid var(--line);
        border-radius: 18px;
        background: rgba(24, 32, 28, 0.88);
        padding: 18px;
        box-shadow: 0 16px 36px rgba(0, 0, 0, 0.22);
      }

      .panel + .panel {
        margin-top: 18px;
      }

      .section-head {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        align-items: baseline;
        margin-bottom: 14px;
      }

      h2 {
        margin: 0;
        font-size: 20px;
        line-height: 1.25;
      }

      .hint {
        color: var(--muted);
        font-size: 13px;
        line-height: 1.55;
      }

      .action-groups {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 10px;
        margin-top: 18px;
      }

      .group-button {
        min-height: 118px;
        border: 1px solid var(--line);
        border-radius: 16px;
        background: var(--card);
        color: var(--ink);
        cursor: pointer;
        padding: 14px;
        text-align: left;
        transition: transform 180ms var(--ease), border-color 180ms var(--ease), background 180ms var(--ease);
      }

      .group-button:hover,
      .group-button.active {
        transform: translateY(-1px);
        border-color: rgba(243, 234, 220, 0.32);
        background: var(--surface-strong);
      }

      .group-button strong {
        display: flex;
        justify-content: space-between;
        gap: 10px;
        font-size: 16px;
      }

      .group-button b {
        font-size: 26px;
        line-height: 1;
      }

      .group-button p {
        margin: 9px 0 0;
        color: var(--muted);
        font-size: 13px;
        line-height: 1.5;
      }

      .group-button span {
        display: inline-block;
        margin-top: 10px;
        font-size: 12px;
        color: var(--muted);
      }

      .tone-ready { color: var(--ready); background: var(--ready-soft); }
      .tone-evidence { color: var(--evidence); background: var(--evidence-soft); }
      .tone-boundary { color: var(--boundary); background: var(--boundary-soft); }
      .tone-blocked { color: var(--blocked); background: var(--blocked-soft); }

      .badge {
        display: inline-flex;
        width: fit-content;
        align-items: center;
        border-radius: 999px;
        padding: 6px 10px;
        font-size: 12px;
        font-weight: 800;
      }

      .risk-list,
      .output-list,
      .evidence-list {
        display: grid;
        gap: 10px;
      }

      .risk-card,
      .output-card,
      .evidence-card {
        border: 1px solid var(--line);
        border-radius: 16px;
        background: var(--card);
        padding: 14px;
      }

      .risk-card {
        display: grid;
        gap: 10px;
      }

      .risk-card p,
      .output-card p,
      .evidence-card p {
        margin: 0;
        color: var(--muted);
        line-height: 1.58;
        font-size: 14px;
      }

      .risk-meta,
      .output-meta,
      .evidence-meta {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
        color: var(--muted);
        font-size: 13px;
      }

      .output-card {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(170px, 0.38fr);
        gap: 14px;
        align-items: start;
      }

      .output-card.detail-entry {
        cursor: pointer;
        transition: transform 180ms var(--ease), border-color 180ms var(--ease), background 180ms var(--ease);
      }

      .output-card.detail-entry:hover,
      .output-card.detail-entry:focus-visible {
        transform: translateY(-1px);
        border-color: rgba(243, 234, 220, 0.34);
        background: var(--surface-strong);
        outline: none;
      }

      .output-card h3 {
        margin: 10px 0 8px;
        font-size: 18px;
        line-height: 1.35;
      }

      .next-action {
        border-left: 3px solid rgba(243, 234, 220, 0.22);
        padding-left: 12px;
      }

      .next-action strong {
        display: block;
        margin-bottom: 6px;
      }

      .evidence-summary {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
        margin-bottom: 12px;
      }

      .evidence-stat {
        border: 1px solid var(--line);
        border-radius: 14px;
        background: var(--card);
        padding: 12px;
      }

      .evidence-stat strong {
        display: block;
        font-size: 24px;
        line-height: 1;
      }

      .evidence-stat span {
        color: var(--muted);
        font-size: 12px;
      }

      .detail-shell {
        display: grid;
        gap: 18px;
      }

      .detail-header {
        border: 1px solid var(--line);
        background: var(--surface-raised);
        box-shadow: var(--shadow);
        border-radius: 22px;
        padding: clamp(20px, 4vw, 34px);
      }

      .detail-nav {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-bottom: 20px;
      }

      .detail-meta,
      .detail-actions,
      .detail-status-line {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
      }

      .detail-status-line {
        margin-top: 16px;
      }

      .detail-actions {
        margin-top: 20px;
      }

      .detail-grid {
        display: grid;
        grid-template-columns: minmax(0, 1.08fr) minmax(320px, 0.92fr);
        gap: 18px;
        align-items: start;
      }

      .judgment-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }

      .judgment-item,
      .reason-block,
      .checklist-item,
      .missing-card {
        border: 1px solid var(--line);
        border-radius: 16px;
        background: var(--card);
        padding: 14px;
      }

      .judgment-item strong,
      .checklist-item strong {
        display: block;
        margin-bottom: 6px;
      }

      .reason-list,
      .checklist-list,
      .evidence-group {
        display: grid;
        gap: 10px;
      }

      .reason-block p,
      .checklist-item p,
      .missing-card p {
        margin: 8px 0 0;
        color: var(--muted);
        line-height: 1.6;
        font-size: 14px;
      }

      .evidence-path {
        margin-top: 8px;
        color: var(--muted);
        font-size: 12px;
        line-height: 1.45;
        word-break: break-word;
      }

      .empty {
        border: 1px dashed var(--line);
        border-radius: 16px;
        padding: 16px;
        color: var(--muted);
        background: var(--card);
        line-height: 1.6;
      }

      details.tech {
        margin-top: 18px;
        border: 1px solid var(--line);
        border-radius: 18px;
        background: rgba(24, 32, 28, 0.88);
        overflow: hidden;
      }

      details.tech summary {
        min-height: 58px;
        cursor: pointer;
        padding: 16px 18px;
        list-style: none;
      }

      details.tech summary::-webkit-details-marker {
        display: none;
      }

      .tech-title {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        align-items: center;
      }

      .tech-title strong {
        font-size: 18px;
      }

      .tech-title span {
        color: var(--muted);
        font-size: 13px;
      }

      .tech-body {
        border-top: 1px solid var(--line);
        padding: 16px 18px 18px;
      }

      pre {
        margin: 0;
        max-height: 420px;
        overflow: auto;
        white-space: pre-wrap;
        word-break: break-word;
        color: #d8e0d9;
        background: rgba(0, 0, 0, 0.22);
        border: 1px solid var(--line);
        border-radius: 14px;
        padding: 14px;
        font-size: 12px;
        line-height: 1.55;
      }

      @media (max-width: 980px) {
        .status-layout,
        .home-grid,
        .detail-grid,
        .output-card {
          grid-template-columns: 1fr;
        }

        .status-mark {
          min-width: 0;
        }

        .action-groups {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .judgment-grid {
          grid-template-columns: 1fr;
        }
      }

      @media (max-width: 620px) {
        .shell {
          width: min(100vw - 20px, 1280px);
          padding-top: 10px;
        }

        .hero,
        .detail-header,
        .panel,
        details.tech {
          border-radius: 14px;
        }

        .action-groups,
        .evidence-summary {
          grid-template-columns: 1fr;
        }

        .hero-actions {
          display: grid;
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
    <main class="shell">
      ${renderWorkbenchTopNav({
        activePath: "/governance-workbench",
        contextLabel: "治理审查",
        contextNote: "适合在发布前看风险、证据和人工确认项。"
      })}
      <section class="view" id="homeView">
        <section class="hero" aria-labelledby="statusTitle">
          <div class="topline">
            <div class="eyebrow">TAD OS 治理审查工作台</div>
            <div class="sync" aria-live="polite">
              <span class="pill" id="connectionState">正在连接</span>
              <span class="pill" id="refreshMode">自动刷新准备中</span>
              <span class="pill" id="updatedAt">最近更新：--</span>
            </div>
          </div>

          <div class="status-layout">
            <div>
              <h1 id="statusTitle">正在读取可信状态</h1>
              <p class="reason" id="statusReason">页面将读取展示合同，判断当前输出是否可复核、是否有阻断风险，以及下一步该谁处理。</p>
              <p class="hint">内部先用它审查 agent 输出可信度；首页只显示决策所需信息，技术诊断默认折叠。</p>
              <div class="hero-actions">
                <button class="action-button primary" id="primaryAction" type="button">查看可复核输出</button>
                <button class="action-button" id="secondaryAction" type="button">查看证据摘要</button>
              </div>
            </div>
            <div class="status-mark" id="statusMark">
              <strong>可信状态</strong>
              <span>当前可进入人工复核 / 需要先处理风险 / 存在不可用输出</span>
            </div>
          </div>
        </section>

        <section class="action-groups" id="actionGroups" aria-label="下一步动作"></section>

        <div class="home-grid">
          <div>
            <section class="panel" id="riskPanel">
              <div class="section-head">
                <div>
                  <h2>风险焦点</h2>
                  <div class="hint">最多显示 3 条最需要先处理的风险。</div>
                </div>
              </div>
              <div class="risk-list" id="riskFocus"></div>
            </section>

            <section class="panel" id="outputsPanel">
              <div class="section-head">
                <div>
                  <h2>输出列表</h2>
                  <div class="hint" id="outputFilterHint">默认按退回修正、澄清边界、补证据、可复核排序。</div>
                </div>
                <button class="action-button" id="clearFilter" type="button">显示全部</button>
              </div>
              <div class="output-list" id="outputs"></div>
            </section>
          </div>

          <aside>
            <section class="panel" id="evidencePanel">
              <div class="section-head">
                <div>
                  <h2>证据健康摘要</h2>
                  <div class="hint">首页只显示摘要，不展示原始证据正文。</div>
                </div>
              </div>
              <div class="evidence-summary" id="evidenceSummary"></div>
              <p class="reason" id="evidenceHealth"></p>
              <div class="evidence-list" id="evidenceIndex"></div>
            </section>
          </aside>
        </div>

        <details class="tech" id="technicalDetails">
          <summary>
            <div class="tech-title">
              <strong>技术诊断</strong>
              <span>给开发者查看原始检查项、快照版本和来源路径。</span>
            </div>
          </summary>
          <div class="tech-body">
            <pre id="technicalDiagnostics">等待展示合同返回技术诊断。</pre>
          </div>
        </details>
      </section>

      <section class="view detail-shell" id="detailView" hidden>
        <section class="detail-header" aria-labelledby="detailTitle">
          <div class="detail-nav">
            <button class="action-button" id="backToWorkbench" type="button">返回工作台</button>
            <button class="action-button" id="backToOutputs" type="button">返回输出列表</button>
          </div>
          <div id="detailHeaderContent">
            <h1 id="detailTitle">正在读取治理输出详情</h1>
            <p class="reason">详情页将读取单条详情展示合同，解释当前判断、证据和待处理动作。</p>
          </div>
          <div class="detail-actions" id="detailHeaderAction"></div>
        </section>

        <div class="empty" id="detailLoading" hidden>详情加载中。</div>
        <div class="empty" id="detailError" hidden>没有找到这条治理输出，请返回列表重新选择。</div>

        <div class="detail-grid" id="detailContent" hidden>
          <div>
            <section class="panel">
              <div class="section-head">
                <div>
                  <h2>当前判断</h2>
                  <div class="hint">先看结论，再看原因。</div>
                </div>
              </div>
              <div id="detailJudgment"></div>
            </section>

            <section class="panel">
              <div class="section-head">
                <div>
                  <h2>为什么这样判断</h2>
                  <div class="hint">每条原因都来自详情展示合同的人话解释。</div>
                </div>
              </div>
              <div class="reason-list" id="detailReasons"></div>
            </section>
          </div>

          <aside>
            <section class="panel">
              <div class="section-head">
                <div>
                  <h2>证据追溯</h2>
                  <div class="hint">只展示证据摘要，不展示原始证据正文。</div>
                </div>
              </div>
              <div id="detailEvidence"></div>
            </section>

            <section class="panel">
              <div class="section-head">
                <div>
                  <h2>待处理清单</h2>
                  <div class="hint">明确下一步谁处理，以及完成条件。</div>
                </div>
              </div>
              <div class="checklist-list" id="detailChecklist"></div>
            </section>

            <details class="tech" id="detailTechnicalDetails">
              <summary>
                <div class="tech-title">
                  <strong>技术诊断</strong>
                  <span>给开发者查看原始检查项、快照版本和来源路径。</span>
                </div>
              </summary>
              <div class="tech-body">
                <pre id="detailTechnicalDiagnostics">等待详情展示合同返回技术诊断。</pre>
              </div>
            </details>
          </aside>
        </div>
      </section>
    </main>

    <script>
      const VIEW_MODEL_ENDPOINT = '/api/v0/dkb/governance-workbench-view-model';
      const DETAIL_VIEW_MODEL_ENDPOINT = '/api/v0/dkb/governance-workbench-detail-view-model';
      const LIVE_SIGNAL_ENDPOINT = '/api/v0/dkb/governance-live-review-workbench/events';
      const GROUP_ORDER = ['return_for_correction', 'needs_boundary', 'needs_evidence', 'reviewable'];
      const GROUP_TONE_CLASS = {
        reviewable: 'tone-ready',
        needs_evidence: 'tone-evidence',
        needs_boundary: 'tone-boundary',
        return_for_correction: 'tone-blocked'
      };

      const els = {
        homeView: document.getElementById('homeView'),
        detailView: document.getElementById('detailView'),
        connectionState: document.getElementById('connectionState'),
        refreshMode: document.getElementById('refreshMode'),
        updatedAt: document.getElementById('updatedAt'),
        statusTitle: document.getElementById('statusTitle'),
        statusReason: document.getElementById('statusReason'),
        statusMark: document.getElementById('statusMark'),
        primaryAction: document.getElementById('primaryAction'),
        secondaryAction: document.getElementById('secondaryAction'),
        actionGroups: document.getElementById('actionGroups'),
        riskFocus: document.getElementById('riskFocus'),
        outputs: document.getElementById('outputs'),
        outputFilterHint: document.getElementById('outputFilterHint'),
        clearFilter: document.getElementById('clearFilter'),
        evidenceSummary: document.getElementById('evidenceSummary'),
        evidenceHealth: document.getElementById('evidenceHealth'),
        evidenceIndex: document.getElementById('evidenceIndex'),
        technicalDiagnostics: document.getElementById('technicalDiagnostics'),
        backToWorkbench: document.getElementById('backToWorkbench'),
        backToOutputs: document.getElementById('backToOutputs'),
        detailHeaderContent: document.getElementById('detailHeaderContent'),
        detailHeaderAction: document.getElementById('detailHeaderAction'),
        detailLoading: document.getElementById('detailLoading'),
        detailError: document.getElementById('detailError'),
        detailContent: document.getElementById('detailContent'),
        detailJudgment: document.getElementById('detailJudgment'),
        detailReasons: document.getElementById('detailReasons'),
        detailEvidence: document.getElementById('detailEvidence'),
        detailChecklist: document.getElementById('detailChecklist'),
        detailTechnicalDetails: document.getElementById('detailTechnicalDetails'),
        detailTechnicalDiagnostics: document.getElementById('detailTechnicalDiagnostics')
      };

      let currentModel = null;
      let activeGroup = null;
      let pollingTimer = null;
      let loadInFlight = false;
      let detailLoadInFlight = false;

      function escapeHtml(value) {
        return String(value == null ? '' : value)
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;')
          .replaceAll('"', '&quot;')
          .replaceAll("'", '&#39;');
      }

      function formatDateTime(value) {
        if (!value) return '--';
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return '--';
        return date.toLocaleString('zh-CN', { hour12: false });
      }

      function toneClassForGroup(group) {
        return GROUP_TONE_CLASS[group] || '';
      }

      function statusText(status) {
        if (status === 'ready') return '可复核';
        if (status === 'blocked') return '有阻断';
        return '需处理';
      }

      function scrollToPanel(panelName) {
        const panel = panelName === 'evidence'
          ? document.getElementById('evidencePanel')
          : panelName === 'risk_focus'
            ? document.getElementById('riskPanel')
            : document.getElementById('outputsPanel');
        panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }

      function showHome(shouldUpdateHash) {
        els.detailView.hidden = true;
        els.homeView.hidden = false;
        if (shouldUpdateHash && window.location.hash) {
          window.location.hash = '';
        }
      }

      function showDetailShell() {
        els.homeView.hidden = true;
        els.detailView.hidden = false;
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }

      function applyGroupFilter(group) {
        activeGroup = group || null;
        renderOutputs();
        renderActionGroups();
        if (activeGroup) {
          const match = (currentModel.actionGroups || []).find(function(item) { return item.group === activeGroup; });
          els.outputFilterHint.textContent = match
            ? '当前筛选：' + match.label + '。'
            : '当前筛选已更新。';
        } else {
          els.outputFilterHint.textContent = '默认按退回修正、澄清边界、补证据、可复核排序。';
        }
        scrollToPanel('outputs');
      }

      function wireAction(button, action) {
        button.textContent = action && action.label ? action.label : '查看输出';
        button.onclick = function() {
          if (action && action.targetGroup) {
            applyGroupFilter(action.targetGroup);
            return;
          }
          if (action && action.targetPanel) {
            scrollToPanel(action.targetPanel);
            return;
          }
          scrollToPanel('outputs');
        };
      }

      function renderHeadline(model) {
        const headline = model.headline || {};
        els.statusTitle.textContent = headline.label || '正在读取可信状态';
        els.statusReason.textContent = headline.reason || '等待治理工作台展示合同返回判断原因。';
        els.updatedAt.textContent = '最近更新：' + formatDateTime(model.generatedAt);
        els.refreshMode.textContent = model.refresh && model.refresh.mode ? model.refresh.mode : '自动刷新';
        els.statusMark.innerHTML =
          '<strong>' + escapeHtml(statusText(headline.status)) + '</strong>' +
          '<span>' + escapeHtml(model.refresh && model.refresh.label ? model.refresh.label : '展示合同已接入') + '</span>';
        wireAction(els.primaryAction, headline.primaryAction);
        wireAction(els.secondaryAction, headline.secondaryAction);
      }

      function renderActionGroups() {
        const groups = currentModel ? currentModel.actionGroups || [] : [];
        els.actionGroups.innerHTML = groups.map(function(group) {
          const active = group.group === activeGroup ? ' active' : '';
          return '<button class="group-button ' + active + '" type="button" data-group="' + escapeHtml(group.group) + '">' +
            '<strong><span>' + escapeHtml(group.label) + '</span><b>' + escapeHtml(group.count) + '</b></strong>' +
            '<p>' + escapeHtml(group.summary) + '</p>' +
            '<span>负责人：' + escapeHtml(group.ownerLabel) + '</span>' +
          '</button>';
        }).join('');

        els.actionGroups.querySelectorAll('button[data-group]').forEach(function(button) {
          button.addEventListener('click', function() {
            applyGroupFilter(button.getAttribute('data-group'));
          });
        });
      }

      function renderRiskFocus(model) {
        const risks = model.riskFocus || [];
        if (risks.length === 0) {
          els.riskFocus.innerHTML = '<div class="empty">当前没有阻断项，建议进入人工复核。</div>';
          return;
        }
        els.riskFocus.innerHTML = risks.slice(0, 3).map(function(risk) {
          const tone = risk.severity === 'high' ? 'tone-blocked' : 'tone-boundary';
          return '<article class="risk-card">' +
            '<span class="badge ' + tone + '">' + escapeHtml(risk.label) + '</span>' +
            '<p>' + escapeHtml(risk.reason) + '</p>' +
            '<div class="risk-meta"><span>下一步：' + escapeHtml(risk.nextActionLabel) + '</span><span>负责人：' + escapeHtml(risk.ownerLabel) + '</span></div>' +
          '</article>';
        }).join('');
      }

      function sortedOutputs() {
        const outputs = currentModel ? currentModel.outputs || [] : [];
        return outputs
          .filter(function(item) { return !activeGroup || item.reviewGroup === activeGroup; })
          .slice()
          .sort(function(left, right) {
            const leftIndex = GROUP_ORDER.indexOf(left.reviewGroup);
            const rightIndex = GROUP_ORDER.indexOf(right.reviewGroup);
            const orderDiff = (leftIndex < 0 ? 99 : leftIndex) - (rightIndex < 0 ? 99 : rightIndex);
            if (orderDiff !== 0) return orderDiff;
            return String(left.title || '').localeCompare(String(right.title || ''), 'zh-Hans-CN');
          });
      }

      function renderOutputs() {
        const outputs = sortedOutputs();
        if (outputs.length === 0) {
          els.outputs.innerHTML = '<div class="empty">当前筛选下没有输出。</div>';
          return;
        }

        els.outputs.innerHTML = outputs.map(function(output) {
          const evidence = output.evidenceDigest || {};
          const next = output.nextAction || {};
          const tone = toneClassForGroup(output.reviewGroup);
          return '<article class="output-card detail-entry" role="button" tabindex="0" data-sample-id="' + escapeHtml(output.sampleId) + '">' +
            '<div>' +
              '<div class="output-meta">' +
                '<span class="badge ' + tone + '">' + escapeHtml(output.statusLabel) + '</span>' +
                '<span>' + escapeHtml(output.sourceLabel) + '</span>' +
                '<span>' + escapeHtml(output.outputTypeLabel) + '</span>' +
              '</div>' +
              '<h3>' + escapeHtml(output.title || output.sampleId) + '</h3>' +
              '<p>' + escapeHtml(output.reason) + '</p>' +
              '<div class="output-meta" style="margin-top:10px">' +
                '<span>' + escapeHtml(evidence.count || 0) + ' 条证据引用</span>' +
                '<span>' + escapeHtml(evidence.healthLabel || '证据待确认') + '</span>' +
                (evidence.primaryEvidenceTitle ? '<span>关键证据：' + escapeHtml(evidence.primaryEvidenceTitle) + '</span>' : '') +
              '</div>' +
            '</div>' +
            '<div class="next-action">' +
              '<strong>' + escapeHtml(next.label || '待处理') + '</strong>' +
              '<p>负责人：' + escapeHtml(next.ownerLabel || '输出作者') + '</p>' +
              '<p>' + escapeHtml(next.completionCriteria || '') + '</p>' +
            '</div>' +
          '</article>';
        }).join('');

        els.outputs.querySelectorAll('[data-sample-id]').forEach(function(card) {
          function openFromCard() {
            openDetail(card.getAttribute('data-sample-id'), true);
          }
          card.addEventListener('click', openFromCard);
          card.addEventListener('keydown', function(event) {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              openFromCard();
            }
          });
        });
      }

      function renderEvidence(model) {
        const summary = model.evidenceSummary || {};
        const evidence = (model.evidenceIndex || []).slice(0, 4);
        els.evidenceSummary.innerHTML = [
          ['总证据引用数', summary.totalRefs || 0],
          ['有证据输出数', summary.outputsWithEvidence || 0],
          ['缺关键证据输出数', summary.outputsMissingKeyEvidence || 0]
        ].map(function(item) {
          return '<div class="evidence-stat"><strong>' + escapeHtml(item[1]) + '</strong><span>' + escapeHtml(item[0]) + '</span></div>';
        }).join('');
        els.evidenceHealth.textContent = (summary.healthLabel ? summary.healthLabel + '：' : '') + (summary.summaryText || '');

        if (evidence.length === 0) {
          els.evidenceIndex.innerHTML = '<div class="empty">当前没有证据摘要。</div>';
          return;
        }

        els.evidenceIndex.innerHTML = evidence.map(function(item) {
          return '<article class="evidence-card">' +
            '<div class="evidence-meta"><span class="badge tone-ready">' + escapeHtml(item.authorityLabel || '未标注') + '</span><span>' + escapeHtml(item.sourceLabel || '来源') + '</span></div>' +
            '<p style="margin-top:8px"><strong>' + escapeHtml(item.title) + '</strong></p>' +
            '<p>支撑：' + escapeHtml(item.supports || '治理输出') + '</p>' +
            '<p>被 ' + escapeHtml((item.usedBySampleIds || []).length) + ' 条输出引用</p>' +
          '</article>';
        }).join('');
      }

      function renderTechnical(model) {
        els.technicalDiagnostics.textContent = JSON.stringify(model.technicalDiagnostics || {}, null, 2);
      }

      function humanBoolean(value, yesText, noText) {
        return value ? yesText : noText;
      }

      function renderDetailHeader(detail) {
        const header = detail.header || {};
        const next = header.nextAction || {};
        const tone = toneClassForGroup(header.reviewGroup);
        els.detailHeaderContent.innerHTML =
          '<div class="detail-meta">' +
            '<span class="badge ' + tone + '">' + escapeHtml(header.statusLabel || '待判断') + '</span>' +
            '<span>' + escapeHtml(header.sourceLabel || '未知来源') + '</span>' +
            '<span>' + escapeHtml(header.sourceKindLabel || '治理样本') + '</span>' +
            '<span>' + escapeHtml(header.outputTypeLabel || '治理输出') + '</span>' +
          '</div>' +
          '<h1 id="detailTitle">' + escapeHtml(header.title || detail.sampleId || '治理输出详情') + '</h1>' +
          '<p class="reason">' + escapeHtml(header.reason || '等待详情展示合同返回判断原因。') + '</p>';
        els.detailHeaderAction.innerHTML =
          '<span class="badge ' + tone + '">' + escapeHtml(next.label || '待处理') + '</span>' +
          '<span class="pill">负责人：' + escapeHtml(next.ownerLabel || '输出作者') + '</span>' +
          '<span class="pill">' + escapeHtml(next.completionCriteria || '按详情展示合同处理。') + '</span>';
      }

      function renderDetailJudgment(detail) {
        const judgment = detail.judgment || {};
        els.detailJudgment.innerHTML =
          '<p class="reason">' + escapeHtml(judgment.summary || '等待详情展示合同返回判断摘要。') + '</p>' +
          '<div class="judgment-grid" style="margin-top:14px">' +
            '<div class="judgment-item"><strong>是否可以继续</strong><span>' + escapeHtml(humanBoolean(judgment.canProceed, '可以进入下一步复核', '需要先处理待办')) + '</span></div>' +
            '<div class="judgment-item"><strong>阻断状态</strong><span>' + escapeHtml(judgment.blockingLevel === 'blocked' ? '存在阻断项' : judgment.blockingLevel === 'attention' ? '需要关注' : '没有阻断项') + '</span></div>' +
            '<div class="judgment-item"><strong>人工复核</strong><span>' + escapeHtml(humanBoolean(judgment.humanReviewReady, '已具备人工复核条件', '暂不具备人工复核条件')) + '</span></div>' +
            '<div class="judgment-item"><strong>任务分发</strong><span>' + escapeHtml(humanBoolean(judgment.taskDispatchReady, '复核后可考虑进入分发', '不能进入正式分发')) + '</span></div>' +
          '</div>';
      }

      function renderReasonBlocks(detail) {
        const blocks = detail.reasonBlocks || [];
        if (blocks.length === 0) {
          els.detailReasons.innerHTML = '<div class="empty">暂无判断原因。</div>';
          return;
        }
        els.detailReasons.innerHTML = blocks.map(function(block) {
          const tone = block.tone === 'critical' ? 'tone-blocked' : block.tone === 'warning' ? 'tone-evidence' : 'tone-ready';
          return '<article class="reason-block">' +
            '<div class="risk-meta"><span class="badge ' + tone + '">' + escapeHtml(block.label) + '</span><span>' + escapeHtml(block.sourceCheckLabel || '审查说明') + '</span></div>' +
            '<p>' + escapeHtml(block.explanation) + '</p>' +
          '</article>';
        }).join('');
      }

      function renderEvidenceCards(items) {
        if (!items || items.length === 0) {
          return '<div class="empty">暂无证据摘要。</div>';
        }
        return items.map(function(item) {
          return '<article class="evidence-card">' +
            '<div class="evidence-meta"><span class="badge tone-ready">' + escapeHtml(item.authorityLabel || '未标注') + '</span><span>' + escapeHtml(item.sourceLabel || '来源') + '</span></div>' +
            '<p style="margin-top:8px"><strong>' + escapeHtml(item.title || '未命名证据') + '</strong></p>' +
            '<p>支撑：' + escapeHtml(item.supports || '治理输出') + '</p>' +
            '<p>' + escapeHtml(item.whyRelevant || '这条证据用于支撑当前判断。') + '</p>' +
            (item.path ? '<div class="evidence-path">路径：' + escapeHtml(item.path) + '</div>' : '') +
          '</article>';
        }).join('');
      }

      function renderMissingEvidence(items) {
        if (!items || items.length === 0) {
          return '<div class="empty">当前没有缺失证据提示。</div>';
        }
        return items.map(function(item) {
          return '<article class="missing-card">' +
            '<span class="badge tone-evidence">' + escapeHtml(item.label || '待补充') + '</span>' +
            '<p>' + escapeHtml(item.explanation || '需要补齐后再重新审查。') + '</p>' +
          '</article>';
        }).join('');
      }

      function renderDetailEvidence(detail) {
        const trail = detail.evidenceTrail || {};
        els.detailEvidence.innerHTML =
          '<p class="reason">' + escapeHtml(trail.evidenceHealthLabel || '等待证据摘要。') + '，共 ' + escapeHtml(trail.allEvidenceCount || 0) + ' 条证据引用。</p>' +
          '<div class="evidence-group" style="margin-top:14px">' +
            '<h3>关键证据</h3>' +
            renderEvidenceCards(trail.primaryEvidence || []) +
            '<h3>辅助证据</h3>' +
            renderEvidenceCards(trail.supportingEvidence || []) +
            '<h3>缺失证据</h3>' +
            renderMissingEvidence(trail.missingEvidence || []) +
          '</div>';
      }

      function renderDetailChecklist(detail) {
        const checklist = detail.actionChecklist || [];
        if (checklist.length === 0) {
          els.detailChecklist.innerHTML = '<div class="empty">当前没有待处理动作。</div>';
          return;
        }
        els.detailChecklist.innerHTML = checklist.map(function(item) {
          return '<article class="checklist-item">' +
            '<div class="risk-meta"><span class="badge ' + (item.isRequired ? 'tone-boundary' : 'tone-ready') + '">' + escapeHtml(item.isRequired ? '必须处理' : '可选') + '</span><span>负责人：' + escapeHtml(item.ownerLabel || '输出作者') + '</span></div>' +
            '<strong>' + escapeHtml(item.label || '待处理') + '</strong>' +
            '<p>' + escapeHtml(item.completionCriteria || '按详情展示合同完成。') + '</p>' +
          '</article>';
        }).join('');
      }

      function renderDetail(detail) {
        els.detailTechnicalDetails.removeAttribute('open');
        renderDetailHeader(detail);
        renderDetailJudgment(detail);
        renderReasonBlocks(detail);
        renderDetailEvidence(detail);
        renderDetailChecklist(detail);
        els.detailTechnicalDiagnostics.textContent = JSON.stringify(detail.technicalDiagnostics || {}, null, 2);
      }

      function setDetailState(state, message) {
        els.detailLoading.hidden = state !== 'loading';
        els.detailError.hidden = state !== 'error';
        els.detailContent.hidden = state !== 'ready';
        if (state === 'error') {
          els.detailError.textContent = message || '没有找到这条治理输出，请返回列表重新选择。';
        }
      }

      async function loadDetail(sampleId) {
        if (!sampleId || detailLoadInFlight) return;
        detailLoadInFlight = true;
        showDetailShell();
        setDetailState('loading');
        try {
          const response = await fetch(DETAIL_VIEW_MODEL_ENDPOINT, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              sampleId,
              sampleSource: 'agent_bus',
              embedding: { enabled: false }
            })
          });
          if (response.status === 404) {
            throw new Error('没有找到这条治理输出，请返回列表重新选择。');
          }
          if (!response.ok) {
            throw new Error('详情读取失败，请返回列表重新选择。');
          }
          renderDetail(await response.json());
          setDetailState('ready');
        } catch (error) {
          setDetailState('error', error.message || '网络失败，请返回列表重新选择。');
        } finally {
          detailLoadInFlight = false;
        }
      }

      function openDetail(sampleId, shouldUpdateHash) {
        if (!sampleId) return;
        if (shouldUpdateHash) {
          const nextHash = '#/outputs/' + encodeURIComponent(sampleId);
          if (window.location.hash === nextHash) {
            loadDetail(sampleId);
          } else {
            window.location.hash = nextHash;
          }
          return;
        }
        loadDetail(sampleId);
      }

      function handleHashRoute() {
        const match = window.location.hash.match(/^#\\/outputs\\/(.+)$/u);
        if (match) {
          loadDetail(decodeURIComponent(match[1]));
          return;
        }
        showHome(false);
      }

      function render(model) {
        currentModel = model;
        renderHeadline(model);
        renderActionGroups();
        renderRiskFocus(model);
        renderOutputs();
        renderEvidence(model);
        renderTechnical(model);
      }

      async function loadViewModel() {
        if (loadInFlight) return;
        loadInFlight = true;
        try {
          const response = await fetch(VIEW_MODEL_ENDPOINT, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              sampleSource: 'agent_bus',
              embedding: { enabled: false }
            })
          });
          if (!response.ok) {
            throw new Error('展示合同读取失败');
          }
          render(await response.json());
          els.connectionState.textContent = '已连接';
        } catch (error) {
          els.connectionState.textContent = error.message;
        } finally {
          loadInFlight = false;
        }
      }

      function startPolling() {
        if (pollingTimer) return;
        els.connectionState.textContent = '轮询更新中';
        loadViewModel();
        pollingTimer = setInterval(loadViewModel, 5000);
      }

      function startLiveSignal() {
        if (!window.EventSource) {
          startPolling();
          return;
        }
        const source = new EventSource(LIVE_SIGNAL_ENDPOINT);
        source.addEventListener('snapshot', function() {
          els.connectionState.textContent = '事件流更新中';
          loadViewModel();
        });
        source.addEventListener('heartbeat', function() {
          els.connectionState.textContent = '事件流保持连接';
        });
        source.onerror = function() {
          source.close();
          startPolling();
        };
      }

      els.clearFilter.addEventListener('click', function() {
        applyGroupFilter(null);
      });
      els.backToWorkbench.addEventListener('click', function() {
        showHome(true);
      });
      els.backToOutputs.addEventListener('click', function() {
        showHome(true);
        setTimeout(function() {
          scrollToPanel('outputs');
        }, 0);
      });
      window.addEventListener('hashchange', handleHashRoute);

      loadViewModel();
      handleHashRoute();
      startLiveSignal();
    </script>
  </body>
</html>`;
}

module.exports = {
  renderGovernanceReviewWorkbenchShell
};
