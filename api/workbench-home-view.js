"use strict";

const { WORKBENCH_CHROME_STYLE } = require("./workbench-chrome");
const { WORKBENCH_HOME_STYLE } = require("./workbench-home-styles");

const WORKBENCH_HOME_REPAIR_STYLE = String.raw`
:root {
  --font-sans: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif;
  --font-display: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif;
  --font-mono: ui-monospace, "SFMono-Regular", Menlo, Monaco, Consolas, monospace;
  --wb-bg: #f6f8fc;
  --wb-bg-soft: #eef2fb;
  --wb-panel: rgba(255, 255, 255, 0.96);
  --wb-panel-soft: rgba(248, 250, 255, 0.96);
  --wb-line: rgba(148, 163, 184, 0.20);
  --wb-line-strong: rgba(99, 102, 241, 0.18);
  --wb-text: #162033;
  --wb-text-soft: #5f6b84;
  --wb-text-muted: #8592ac;
  --wb-accent: #6366f1;
  --wb-accent-2: #8b5cf6;
  --wb-accent-soft: rgba(99, 102, 241, 0.10);
  --wb-success: #15803d;
  --wb-warn: #b45309;
  --wb-danger: #b91c1c;
  --wb-shadow-sm: 0 12px 28px rgba(15, 23, 42, 0.05);
  --wb-shadow-md: 0 22px 44px rgba(15, 23, 42, 0.08);
}

body.view-home,
body.view-run,
body.view-results,
body.view-candidates,
body.view-compare,
body.view-settings {
  background:
    radial-gradient(circle at top left, rgba(99, 102, 241, 0.08), transparent 26%),
    radial-gradient(circle at top right, rgba(139, 92, 246, 0.08), transparent 24%),
    linear-gradient(180deg, #fafbff 0%, #f3f6fc 100%) !important;
  color: var(--wb-text) !important;
}

body.view-home::before,
body.view-run::before,
body.view-results::before,
body.view-candidates::before,
body.view-compare::before,
body.view-settings::before,
body.view-home::after,
body.view-run::after,
body.view-results::after,
body.view-candidates::after,
body.view-compare::after,
body.view-settings::after {
  content: none !important;
  display: none !important;
  background: none !important;
  opacity: 0 !important;
}

body,
button,
input,
textarea,
select {
  font-family: var(--font-sans) !important;
}

.hero-title,
.brand-text,
.result-card h2,
.view-toolbar h2 {
  font-family: var(--font-display) !important;
}

.main-content {
  padding: 0 32px 18px 252px;
}

.app-sidebar {
  border-right: 1px solid rgba(226, 232, 240, 0.88) !important;
  background: rgba(250, 251, 255, 0.92) !important;
  backdrop-filter: saturate(1.1) blur(18px) !important;
  -webkit-backdrop-filter: saturate(1.1) blur(18px) !important;
  box-shadow: inset -1px 0 0 rgba(255, 255, 255, 0.84), 20px 0 40px rgba(15, 23, 42, 0.04) !important;
}

.sidebar-brand .brand-text {
  background: linear-gradient(135deg, var(--wb-accent) 0%, var(--wb-accent-2) 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent !important;
}

.sidebar-panel-title,
.sidebar-note,
.sidebar-scenes-copy,
.hero-subtitle,
.composer-stage-desc,
.doc-file-meta,
.query-inline-copy,
.result-card p,
.result-card li,
.result-card summary,
.metric-row span:first-child,
.section-note {
  color: var(--wb-text-soft) !important;
}

.sidebar-new-btn,
.nav-btn,
.nav-btn.active,
.sidebar-scenes-drawer,
.stage-card,
.capability-item,
.meta-item,
.boundary-item,
.history-item,
.category-card,
.decision-card,
.setting-group,
.view-toolbar,
.results-top-panel,
.results-search-box,
.composer-dropzone,
.checkbox-row,
.profile-field input,
.profile-field textarea,
.profile-field select,
.search-mode-switch,
.status-box,
.result-card,
.hero-category-card,
.result-cluster.stage-cluster,
.doc-file-card,
.result-summary-panel,
.result-inline-card,
.result-doc-item,
.query-inline-card {
  border-radius: 22px !important;
}

.sidebar-new-btn,
.composer-submit-btn,
.search-btn,
.compose-btn,
.btn-primary {
  border: none !important;
  background: linear-gradient(135deg, var(--wb-accent) 0%, var(--wb-accent-2) 100%) !important;
  color: #ffffff !important;
  box-shadow: 0 14px 30px rgba(99, 102, 241, 0.22) !important;
}

.sidebar-new-btn:hover,
.composer-submit-btn:hover,
.search-btn:hover,
.compose-btn:hover,
.btn-primary:hover {
  transform: translateY(-1px);
  box-shadow: 0 18px 34px rgba(99, 102, 241, 0.28) !important;
}

.nav-btn {
  color: var(--wb-text-soft) !important;
  border-color: transparent !important;
  background: transparent !important;
}

.nav-btn:hover {
  color: var(--wb-text) !important;
  background: rgba(99, 102, 241, 0.06) !important;
  border-color: rgba(99, 102, 241, 0.08) !important;
  box-shadow: none !important;
  transform: none !important;
}

.nav-btn.active {
  background: linear-gradient(135deg, var(--wb-accent) 0%, var(--wb-accent-2) 100%) !important;
  border-color: transparent !important;
  color: #ffffff !important;
  box-shadow: 0 14px 30px rgba(99, 102, 241, 0.18) !important;
}

.nav-btn.active::after {
  display: none !important;
}

.nav-btn.active .nav-btn-label,
.nav-btn.active .nav-btn-expand-icon {
  color: #ffffff !important;
}

.sidebar-scenes-drawer,
.stage-card,
.capability-item,
.meta-item,
.boundary-item,
.history-item,
.category-card,
.decision-card,
.setting-group,
.view-toolbar,
.results-top-panel,
.results-search-box,
.result-card,
.hero-category-card,
.result-cluster.stage-cluster {
  background: var(--wb-panel) !important;
  border: 1px solid var(--wb-line) !important;
  box-shadow: var(--wb-shadow-sm) !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

.hero {
  min-height: auto;
  padding: 8px 0 8px;
  max-width: 1080px;
}

.hero-copy {
  gap: 10px;
}

.hero-logo-stage {
  display: flex;
  justify-content: center;
  margin-bottom: 0;
}

.hero-wordmark {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 104px;
  width: min(100%, 640px);
}

.hero-wordmark::before {
  content: "";
  position: absolute;
  left: 50%;
  top: 50%;
  width: min(90vw, 980px);
  height: 196px;
  transform: translate(-50%, -52%);
  border-radius: 999px;
  background: radial-gradient(circle, rgba(99, 102, 241, 0.38) 0%, rgba(125, 211, 252, 0.3) 32%, rgba(255, 255, 255, 0) 78%);
  filter: blur(58px);
  opacity: 1;
  pointer-events: none;
}

.hero-wordmark-svg {
  position: relative;
  z-index: 1;
  width: min(100%, 540px);
}

.hero-wordmark-text {
  filter: drop-shadow(0 8px 22px rgba(99, 102, 241, 0.18));
}

.hero-title {
  font-size: clamp(30px, 4.4vw, 42px);
  letter-spacing: -0.06em;
  background: linear-gradient(135deg, #2b2f7f 0%, var(--wb-accent) 42%, var(--wb-accent-2) 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent !important;
}

.hero-subtitle {
  max-width: 620px;
  margin: 0 auto;
  font-size: 14px;
  line-height: 1.4;
}

.home-composer-shell {
  width: min(940px, calc(100vw - 344px));
}

.home-composer {
  margin-top: 0;
}

.composer-input-shell {
  display: grid;
  gap: 12px;
  padding: 16px;
  border-radius: 30px !important;
  border: 1px solid rgba(226, 232, 240, 0.92) !important;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(248, 250, 255, 0.96)) !important;
  box-shadow: var(--wb-shadow-md), inset 0 1px 0 rgba(255, 255, 255, 0.92) !important;
}

.composer-stage-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}

.composer-stage-copy {
  display: none;
}

.composer-stage-label,
.doc-file-title,
.result-card h2,
.result-card h3,
.result-card strong,
.query-inline-copy strong,
.metric-row span:last-child {
  color: var(--wb-text) !important;
}

.search-mode-switch {
  padding: 5px;
  border-radius: 999px !important;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.44), rgba(234, 241, 255, 0.28)) !important;
  border: 1px solid rgba(255, 255, 255, 0.54) !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.86),
    0 14px 32px rgba(148, 163, 184, 0.12) !important;
  backdrop-filter: blur(20px) saturate(1.14) !important;
  -webkit-backdrop-filter: blur(20px) saturate(1.14) !important;
}

.search-mode-btn {
  border-radius: 999px;
  color: #60708d !important;
  font-weight: 700 !important;
  letter-spacing: -0.01em;
  transition: transform 160ms ease, box-shadow 160ms ease, background 160ms ease, color 160ms ease;
}

.search-mode-btn:hover {
  transform: translateY(-1px);
  color: #455571 !important;
  background: rgba(255, 255, 255, 0.34) !important;
}

.search-mode-btn.active {
  background:
    linear-gradient(135deg, rgba(111, 109, 255, 0.86), rgba(112, 206, 255, 0.5)) !important;
  color: #ffffff !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.24),
    0 16px 28px rgba(97, 108, 255, 0.24) !important;
}

.composer-textarea,
.composer-source-textarea,
.profile-field input,
.profile-field textarea,
.profile-field select,
.results-search-box input {
  font-family: var(--font-sans) !important;
}

.composer-textarea,
.composer-source-textarea,
.profile-field input,
.profile-field textarea,
.profile-field select,
.results-search-box,
.results-search-box input {
  background: #ffffff !important;
  color: var(--wb-text) !important;
}

.composer-textarea::placeholder,
.composer-source-textarea::placeholder,
.profile-field input::placeholder,
.profile-field textarea::placeholder,
#resultsSearchInput::placeholder {
  color: var(--wb-text-muted) !important;
}

.composer-upload-stack {
  display: grid;
  gap: 14px;
}

.composer-core-card {
  display: grid;
  gap: 10px;
  padding: 12px;
  border-radius: 24px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.52), rgba(243, 247, 255, 0.36)),
    radial-gradient(circle at top right, rgba(110, 214, 255, 0.14), transparent 36%);
  border: 1px solid rgba(255, 255, 255, 0.56);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.84),
    0 24px 48px rgba(148, 163, 184, 0.1);
  backdrop-filter: blur(22px) saturate(1.12);
  -webkit-backdrop-filter: blur(22px) saturate(1.12);
}

.composer-upload-shell {
  display: grid;
  gap: 10px;
  padding: 10px;
  border-radius: 20px;
  border: 1px solid rgba(255, 255, 255, 0.52);
  background:
    radial-gradient(circle at top right, rgba(113, 205, 255, 0.12), transparent 36%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.44), rgba(241, 246, 255, 0.28));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.82),
    0 14px 28px rgba(148, 163, 184, 0.08);
  backdrop-filter: blur(18px) saturate(1.1);
  -webkit-backdrop-filter: blur(18px) saturate(1.1);
}

.composer-upload-actions {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 12px;
}

.composer-dropzone {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 52px;
  padding: 0 20px;
  border: 1px dashed rgba(160, 188, 255, 0.34) !important;
  border-radius: 20px !important;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.34), rgba(239, 244, 255, 0.2)) !important;
  color: #5f6e89 !important;
  text-align: center;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.82),
    0 10px 24px rgba(148, 163, 184, 0.08) !important;
  backdrop-filter: blur(14px) saturate(1.08) !important;
  -webkit-backdrop-filter: blur(14px) saturate(1.08) !important;
}

.composer-dropzone.is-dragover {
  border-color: rgba(128, 170, 255, 0.54) !important;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.5), rgba(233, 240, 255, 0.32)) !important;
  color: #3f4f6d !important;
}

.composer-toolbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 14px;
  padding-top: 6px;
  border-top: none;
}

.composer-toolbar-left {
  display: none;
}

.composer-submit-btn,
.results-back-btn,
.compose-btn,
.search-btn,
.composer-refine-btn,
.composer-tool,
.btn-ghost,
.btn-primary {
  border-radius: 999px !important;
}

.composer-refine-btn,
.composer-tool,
.btn-ghost,
.results-back-btn {
  border: 1px solid rgba(226, 232, 240, 0.92) !important;
  background: #ffffff !important;
  color: var(--wb-text) !important;
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.04) !important;
}

.composer-doc-list,
.results-container,
.result-stack,
.metric-list,
.result-doc-grid {
  display: grid;
  gap: 12px;
}

.composer-doc-list {
  gap: 8px;
  max-height: 124px;
  overflow: auto;
  padding-right: 2px;
}

.composer-doc-list:empty {
  display: none;
}

.composer-option-shell {
  position: relative;
  display: grid;
  gap: 0;
  padding-top: 6px;
}

.composer-option-inline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 6px 8px;
  border-radius: 999px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.28), rgba(239, 244, 255, 0.18));
  border: 1px solid rgba(255, 255, 255, 0.42);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.78),
    0 14px 26px rgba(148, 163, 184, 0.08);
  backdrop-filter: blur(16px) saturate(1.1);
  -webkit-backdrop-filter: blur(16px) saturate(1.1);
}

.composer-option-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  min-width: 0;
  flex: 1 1 auto;
}

.composer-option-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex: 0 0 auto;
}

.composer-option-trigger {
  position: relative;
  min-height: 42px;
  padding: 0 18px;
  border: 1px solid rgba(255, 255, 255, 0.46);
  border-radius: 999px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.34), rgba(237, 243, 255, 0.18));
  color: #66758f;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: -0.01em;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.7),
    0 10px 22px rgba(148, 163, 184, 0.1);
  backdrop-filter: blur(16px) saturate(1.12);
  -webkit-backdrop-filter: blur(16px) saturate(1.12);
  transition: transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease, background 160ms ease, color 160ms ease;
}

.composer-option-trigger:hover {
  transform: translateY(-1px);
  border-color: rgba(255, 255, 255, 0.62);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.48), rgba(240, 245, 255, 0.26));
  color: #495978;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.82),
    0 14px 26px rgba(148, 163, 184, 0.14);
}

.composer-option-trigger.active {
  border-color: rgba(173, 221, 255, 0.34);
  background:
    linear-gradient(135deg, rgba(119, 122, 255, 0.54), rgba(131, 222, 255, 0.32)),
    linear-gradient(180deg, rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0.04));
  color: #ffffff;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.24),
    0 18px 32px rgba(112, 125, 255, 0.22);
}

.composer-option-trigger:focus,
.composer-option-trigger:focus-visible {
  outline: none;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.84),
    0 0 0 1px rgba(137, 180, 255, 0.42),
    0 16px 30px rgba(108, 122, 255, 0.2);
}

.composer-option-panel-shell {
  position: absolute;
  left: 0;
  top: calc(100% + 14px);
  z-index: 14;
  display: none;
  width: min(100%, 760px);
  padding: 22px;
  border: 1px solid rgba(255, 255, 255, 0.54);
  border-radius: 28px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.48), rgba(242, 247, 255, 0.26)),
    radial-gradient(circle at top right, rgba(110, 214, 255, 0.14), transparent 42%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.74),
    0 28px 56px rgba(125, 145, 186, 0.14);
  backdrop-filter: blur(26px) saturate(1.18);
  -webkit-backdrop-filter: blur(26px) saturate(1.18);
}

.composer-option-panel-shell[data-open="true"] {
  display: block;
}

.composer-option-panel {
  display: grid;
  gap: 12px;
  padding: 0;
}

.composer-option-panel:not(.active) {
  display: none !important;
}

.composer-option-panel[hidden],
.composer-source-field[hidden],
.composer-source-toggle[hidden] {
  display: none !important;
}

.composer-option-panel-head {
  display: none;
}

.option-chip-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.option-choice {
  min-height: 42px;
  padding: 0 17px;
  border: 1px solid rgba(255, 255, 255, 0.48);
  border-radius: 999px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.34), rgba(239, 244, 255, 0.18));
  color: #63738f;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: -0.01em;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.72),
    0 10px 24px rgba(148, 163, 184, 0.1);
  backdrop-filter: blur(16px) saturate(1.12);
  -webkit-backdrop-filter: blur(16px) saturate(1.12);
  transition: transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease, background 160ms ease, color 160ms ease;
}

.option-choice:hover {
  transform: translateY(-1px);
  border-color: rgba(255, 255, 255, 0.62);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.46), rgba(242, 247, 255, 0.24));
  color: #4d5e7d;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.82),
    0 14px 24px rgba(148, 163, 184, 0.14);
}

.option-choice.active {
  border-color: rgba(170, 220, 255, 0.34);
  background:
    linear-gradient(135deg, rgba(119, 122, 255, 0.52), rgba(131, 222, 255, 0.28)),
    linear-gradient(180deg, rgba(255, 255, 255, 0.14), rgba(255, 255, 255, 0.02));
  color: #ffffff;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.24),
    0 16px 28px rgba(112, 125, 255, 0.18);
}

.option-choice:focus,
.option-choice:focus-visible {
  outline: none;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.84),
    0 0 0 1px rgba(137, 180, 255, 0.42),
    0 16px 30px rgba(108, 122, 255, 0.2);
}

.composer-source-entry {
  display: grid;
  gap: 10px;
}

.composer-source-toggle {
  justify-self: flex-start;
  min-height: 40px;
  padding: 0 14px;
  border: 1px solid rgba(255, 255, 255, 0.48);
  border-radius: 999px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.32), rgba(239, 244, 255, 0.16));
  color: #62728d;
  font-size: 12px;
  font-weight: 700;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.74),
    0 10px 22px rgba(148, 163, 184, 0.1);
  backdrop-filter: blur(16px) saturate(1.12);
  -webkit-backdrop-filter: blur(16px) saturate(1.12);
}

.composer-source-field {
  padding: 14px;
  border-radius: 22px;
  border: 1px solid rgba(255, 255, 255, 0.44);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.28), rgba(241, 246, 255, 0.14));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.68),
    0 14px 28px rgba(148, 163, 184, 0.08);
  backdrop-filter: blur(20px) saturate(1.12);
  -webkit-backdrop-filter: blur(20px) saturate(1.12);
}

.composer-source-textarea {
  min-height: 108px;
  border-radius: 20px !important;
  border: 1px solid rgba(255, 255, 255, 0.42) !important;
  padding: 14px 16px;
  background: rgba(255, 255, 255, 0.24) !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.76) !important,
    0 10px 20px rgba(148, 163, 184, 0.06) !important;
  backdrop-filter: blur(14px) saturate(1.08);
  -webkit-backdrop-filter: blur(14px) saturate(1.08);
}

.composer-option-panel .profile-field span {
  margin-bottom: 10px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: #60708d !important;
}

.composer-option-panel textarea::placeholder,
.composer-option-panel input::placeholder {
  color: #91a0bb !important;
  font-size: 13px;
}

.composer-source-textarea:focus,
.profile-field textarea:focus,
.profile-field input:focus {
  outline: none;
  border-color: rgba(155, 190, 255, 0.52) !important;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.94) !important,
    0 0 0 1px rgba(155, 190, 255, 0.34),
    0 16px 34px rgba(148, 163, 184, 0.14) !important;
}

.composer-advanced-grid,
.composer-grid {
  display: grid;
  gap: 14px !important;
}

.composer-selection-summary {
  display: none !important;
}

.profile-field span {
  color: var(--wb-text) !important;
}

.field-note {
  display: block;
  margin-top: 6px;
  color: var(--wb-text-muted);
  font-size: 12px;
}

.resume-only-field[hidden] {
  display: none !important;
}

.doc-file-card,
.result-doc-item,
.result-inline-card,
.query-inline-card,
.result-summary-panel {
  background: var(--wb-panel-soft) !important;
  border: 1px solid rgba(226, 232, 240, 0.92) !important;
  box-shadow: none !important;
}

.doc-file-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 16px !important;
}

.doc-file-main {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
}

.doc-file-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1 1 auto;
}

.doc-file-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  line-height: 1.25;
}

.doc-file-meta {
  margin: 0;
  flex: 0 0 auto;
  font-size: 12px;
  line-height: 1;
  color: var(--wb-text-muted) !important;
}

.doc-file-badge,
.query-inline-label,
.result-status-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  background: rgba(99, 102, 241, 0.10) !important;
  color: var(--wb-accent) !important;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.doc-file-state {
  display: none;
}

.doc-file-remove {
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.05) !important;
  color: #64748b !important;
  font-size: 14px;
  cursor: pointer;
}

.doc-file-remove:hover {
  background: rgba(220, 38, 38, 0.10) !important;
  color: var(--wb-danger) !important;
}

@media (max-width: 960px) {
  .composer-upload-actions {
    grid-template-columns: 1fr;
  }

  #addDocBtn,
  .composer-dropzone {
    width: 100%;
  }
}

@media (min-width: 761px) {
  body.view-home {
    overflow: hidden;
  }

  body.view-home .app-shell,
  body.view-home .app-stage,
  body.view-home #homeView {
    height: 100vh;
    overflow: hidden;
  }

  body.view-home .hero {
    height: calc(100vh - 18px);
  }
}

.status-box {
  min-height: 46px;
  display: flex;
  align-items: center;
  padding: 0 14px;
  background: rgba(248, 250, 255, 0.96) !important;
  border: 1px solid rgba(226, 232, 240, 0.92) !important;
  color: var(--wb-text-soft) !important;
  box-shadow: none !important;
}

.status-box.is-idle {
  display: none !important;
}

.status-box.warn {
  background: rgba(255, 247, 237, 0.98) !important;
  border-color: rgba(251, 191, 36, 0.26) !important;
  color: var(--wb-warn) !important;
}

.status-box.error {
  background: rgba(254, 242, 242, 0.98) !important;
  border-color: rgba(248, 113, 113, 0.24) !important;
  color: var(--wb-danger) !important;
}

.results-top-panel {
  padding: 18px 20px;
  border-radius: 28px !important;
}

.results-search-bar {
  align-items: stretch;
}

.result-cluster.stage-cluster {
  padding: 18px 20px;
  border-radius: 28px !important;
}

.section-head.compact {
  margin-bottom: 12px;
}

.orchestration-canvas {
  display: grid;
  gap: 14px;
}

.orchestration-status-card,
.orchestration-signal-card,
.orchestration-placeholder {
  padding: 20px 22px;
  border-radius: 24px;
  border: 1px solid rgba(226, 232, 240, 0.92);
  background: rgba(248, 250, 255, 0.96);
}

.orchestration-status-card {
  display: grid;
  gap: 16px;
}

.orchestration-status-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.orchestration-status-title {
  display: grid;
  gap: 6px;
}

.orchestration-status-title h2,
.orchestration-signal-card h3 {
  margin: 0;
  font-size: 22px;
  line-height: 1.3;
}

.orchestration-status-copy,
.orchestration-signal-card p,
.orchestration-placeholder p,
.orchestration-path {
  color: var(--wb-text-soft) !important;
  line-height: 1.75;
}

.orchestration-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.orchestration-metric-card {
  padding: 16px 18px;
  border-radius: 20px;
  border: 1px solid rgba(226, 232, 240, 0.88);
  background: rgba(255, 255, 255, 0.98);
}

.orchestration-metric-card strong {
  display: block;
  margin-bottom: 6px;
  font-size: 22px;
  line-height: 1.2;
}

.orchestration-metric-card span {
  color: var(--wb-text-soft) !important;
  font-size: 13px;
}

.orchestration-signal-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.stage-pill-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.stage-pill {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 18px;
  border: 1px solid rgba(226, 232, 240, 0.9);
  background: rgba(255, 255, 255, 0.96);
  color: var(--wb-text);
}

.role-lead,
.role-next-step {
  margin-top: 14px;
}

.role-next-step strong {
  display: block;
  margin-bottom: 6px;
  font-size: 13px;
}

.orchestration-placeholder strong {
  display: block;
  margin-bottom: 8px;
  font-size: 18px;
}

body.view-run {
  background:
    radial-gradient(circle at 12% 12%, rgba(44, 120, 97, 0.24), transparent 24%),
    radial-gradient(circle at 88% 18%, rgba(181, 135, 44, 0.16), transparent 22%),
    radial-gradient(circle at 50% 110%, rgba(66, 121, 145, 0.22), transparent 32%),
    linear-gradient(180deg, #0a1116 0%, #0d151d 38%, #101b24 100%) !important;
  color: #edf5f1 !important;
}

body.view-run .app-sidebar {
  background:
    linear-gradient(180deg, rgba(11, 19, 25, 0.94), rgba(13, 22, 29, 0.98)) !important;
  border-right: 1px solid rgba(110, 151, 143, 0.18) !important;
  box-shadow: inset -1px 0 0 rgba(255, 255, 255, 0.03), 24px 0 42px rgba(0, 0, 0, 0.24) !important;
}

body.view-run .sidebar-brand .brand-text {
  background: none !important;
  color: #f3f7f3 !important;
}

body.view-run .nav-btn,
body.view-run .sidebar-note,
body.view-run .hero-subtitle,
body.view-run .section-note,
body.view-run .doc-file-meta,
body.view-run .query-inline-copy,
body.view-run .metric-row span:first-child,
body.view-run .result-card p,
body.view-run .result-card li,
body.view-run .result-card summary {
  color: rgba(188, 207, 199, 0.74) !important;
}

body.view-run .nav-btn:hover {
  background: rgba(109, 153, 143, 0.08) !important;
  border-color: rgba(109, 153, 143, 0.12) !important;
  color: #eff7f2 !important;
}

body.view-run .nav-btn.active,
body.view-run .sidebar-new-btn,
body.view-run .search-btn,
body.view-run .compose-btn,
body.view-run .btn-primary {
  background: linear-gradient(135deg, #1d6a5b 0%, #2b8c77 100%) !important;
  box-shadow: 0 16px 34px rgba(13, 81, 67, 0.28) !important;
  color: #effbf7 !important;
}

body.view-run .results-top-panel,
body.view-run .result-cluster.stage-cluster,
body.view-run .results-search-box {
  background:
    linear-gradient(180deg, rgba(13, 22, 29, 0.94), rgba(16, 28, 36, 0.98)) !important;
  border: 1px solid rgba(108, 149, 142, 0.18) !important;
  box-shadow:
    0 24px 48px rgba(2, 6, 10, 0.28),
    inset 0 1px 0 rgba(255, 255, 255, 0.04) !important;
}

body.view-run .results-search-box {
  background: rgba(10, 18, 24, 0.94) !important;
}

body.view-run .run-hud-panel {
  position: relative;
  overflow: hidden;
}

body.view-run .run-hud-panel::before {
  content: "";
  position: absolute;
  inset: 0;
  background:
    linear-gradient(90deg, transparent 0%, rgba(160, 215, 197, 0.03) 18%, transparent 36%, transparent 100%),
    linear-gradient(rgba(160, 215, 197, 0.04) 1px, transparent 1px),
    linear-gradient(90deg, rgba(160, 215, 197, 0.04) 1px, transparent 1px);
  background-size: auto, 18px 18px, 18px 18px;
  mask-image: linear-gradient(180deg, rgba(0, 0, 0, 0.42), transparent 82%);
  pointer-events: none;
}

body.view-run .run-hud-toolbar,
body.view-run .run-hud-overview,
body.view-run .run-hud-statusbar {
  position: relative;
  z-index: 1;
}

body.view-run .run-hud-heading {
  align-items: flex-start;
}

body.view-run .run-hud-heading .result-count {
  letter-spacing: 0.04em;
}

body.view-run .run-hud-meta {
  font-family: var(--font-mono);
  font-size: 12px;
  letter-spacing: 0.03em;
}

body.view-run .run-hud-search {
  border-radius: 22px !important;
}

body.view-run .run-console-container {
  gap: 20px;
}

body.view-run .results-search-box input,
body.view-run #runStatusInput {
  color: #f0f8f3 !important;
}

body.view-run .results-search-box input::placeholder,
body.view-run #runStatusInput::placeholder {
  color: rgba(188, 207, 199, 0.52) !important;
}

body.view-run .results-overview-heading,
body.view-run .result-count,
body.view-run .view-toolbar h2,
body.view-run .orchestration-status-title h2,
body.view-run .orchestration-focus-title h3,
body.view-run .orchestration-signal-card h3,
body.view-run .orchestration-role-board h3,
body.view-run .orchestration-flow-head h3,
body.view-run .stage-card strong {
  color: #f2fbf5 !important;
}

body.view-run .results-container {
  display: grid;
  gap: 18px;
}

body.view-run .result-cluster.stage-cluster {
  border-radius: 30px !important;
}

body.view-run .stage-card,
body.view-run .orchestration-status-card,
body.view-run .orchestration-signal-card,
body.view-run .orchestration-placeholder,
body.view-run .orchestration-flow-rail,
body.view-run .orchestration-focus-card,
body.view-run .orchestration-role-board,
body.view-run .orchestration-metric-card,
body.view-run .stage-pill,
body.view-run .query-inline-card {
  background:
    linear-gradient(180deg, rgba(16, 26, 34, 0.92), rgba(15, 24, 31, 0.98)) !important;
  border: 1px solid rgba(109, 153, 143, 0.14) !important;
  box-shadow:
    0 18px 36px rgba(0, 0, 0, 0.18),
    inset 0 1px 0 rgba(255, 255, 255, 0.03) !important;
}

body.view-run .orchestration-status-card {
  padding: 28px 30px;
  border-radius: 28px;
  overflow: hidden;
  position: relative;
}

body.view-run .orchestration-status-card::before {
  content: "";
  position: absolute;
  inset: 0 0 auto 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(162, 220, 198, 0.58), transparent);
}

body.view-run .orchestration-console {
  display: grid;
  gap: 18px;
}

body.view-run .orchestration-console-grid {
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}

body.view-run .orchestration-console-main {
  display: grid;
  gap: 18px;
}

body.view-run .orchestration-flow-rail,
body.view-run .orchestration-focus-card,
body.view-run .orchestration-role-board {
  padding: 22px 22px 24px;
  border-radius: 26px;
}

body.view-run .orchestration-flow-head,
body.view-run .orchestration-focus-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 18px;
}

body.view-run .orchestration-focus-copy,
body.view-run .orchestration-status-copy,
body.view-run .orchestration-path,
body.view-run .orchestration-signal-card p,
body.view-run .orchestration-role-board p,
body.view-run .stage-top p,
body.view-run .role-next-step,
body.view-run .role-lead,
body.view-run .query-inline-copy {
  color: rgba(196, 214, 206, 0.76) !important;
}

body.view-run .orchestration-flow-list {
  display: grid;
  gap: 10px;
}

body.view-run .orchestration-flow-node {
  position: relative;
  display: grid;
  gap: 10px;
  padding: 14px 14px 14px 16px;
  border-radius: 22px;
  background: rgba(12, 20, 26, 0.84);
  border: 1px solid rgba(109, 153, 143, 0.10);
}

body.view-run .orchestration-flow-node::after {
  content: "";
  position: absolute;
  left: 23px;
  top: calc(100% + 2px);
  width: 1px;
  height: 10px;
  background: linear-gradient(180deg, rgba(109, 153, 143, 0.52), transparent);
}

body.view-run .orchestration-flow-node:last-child::after {
  display: none;
}

body.view-run .orchestration-flow-node-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

body.view-run .orchestration-flow-index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 999px;
  background: rgba(152, 192, 181, 0.12);
  color: #e9f5ef;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

body.view-run .orchestration-flow-node-main {
  display: grid;
  gap: 3px;
}

body.view-run .orchestration-flow-node-main strong {
  font-size: 14px;
}

body.view-run .orchestration-flow-node-main span,
body.view-run .orchestration-flow-meta {
  color: rgba(188, 207, 199, 0.7) !important;
  font-size: 12px;
}

body.view-run .orchestration-focus-grid,
body.view-run .orchestration-signal-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

body.view-run .orchestration-handoff-list {
  display: grid;
  gap: 10px;
}

body.view-run .orchestration-handoff-item {
  padding: 14px 16px;
  border-radius: 18px;
  background: rgba(8, 14, 19, 0.84);
  border: 1px solid rgba(109, 153, 143, 0.1);
}

body.view-run .orchestration-handoff-item strong {
  display: block;
  margin-bottom: 5px;
  font-size: 13px;
  color: #f2fbf5 !important;
}

body.view-run .orchestration-handoff-item p,
body.view-run .orchestration-handoff-item span {
  margin: 0;
  color: rgba(188, 207, 199, 0.72) !important;
  font-size: 12px;
  line-height: 1.7;
}

body.view-run .orchestration-handoff-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 7px;
}

body.view-run .orchestration-handoff-tag {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  background: rgba(108, 149, 142, 0.1);
  color: #bfe6d8;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

body.view-run .orchestration-focus-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

body.view-run .orchestration-focus-block,
body.view-run .orchestration-focus-note {
  padding: 16px 18px;
  border-radius: 20px;
  background: rgba(9, 16, 21, 0.82);
  border: 1px solid rgba(109, 153, 143, 0.12);
}

body.view-run .orchestration-focus-block strong,
body.view-run .orchestration-focus-note strong {
  display: block;
  margin-bottom: 7px;
  font-size: 13px;
  color: #f2fbf5 !important;
}

body.view-run .orchestration-metrics {
  grid-template-columns: repeat(6, minmax(0, 1fr));
}

body.view-run .orchestration-metric-card {
  background:
    linear-gradient(180deg, rgba(9, 16, 21, 0.92), rgba(15, 25, 31, 0.98)) !important;
}

body.view-run .orchestration-metric-card strong {
  color: #f1fcf6 !important;
  font-size: 20px;
}

body.view-run .orchestration-metric-card span {
  color: rgba(188, 207, 199, 0.66) !important;
}

body.view-run .stage-pill-grid {
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

body.view-run .stage-pill {
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  min-height: 96px;
  border-radius: 22px;
}

body.view-run .stage-pill span:last-child {
  color: #eef8f2;
  line-height: 1.5;
}

body.view-run .role-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

body.view-run .orchestration-role-board h3 {
  margin: 0 0 14px;
  font-size: 20px;
}

body.view-run .metric-row {
  border-bottom-color: rgba(109, 153, 143, 0.12) !important;
}

body.view-run .metric-row span:last-child {
  color: #eff8f3 !important;
}

body.view-run .badge.ready {
  background: rgba(61, 169, 131, 0.16) !important;
  color: #9ce3c7 !important;
}

body.view-run .badge.running {
  background: rgba(210, 160, 71, 0.18) !important;
  color: #f2d28f !important;
  box-shadow: 0 0 0 1px rgba(210, 160, 71, 0.12), 0 0 24px rgba(210, 160, 71, 0.08);
}

body.view-run .badge.warn {
  background: rgba(210, 160, 71, 0.18) !important;
  color: #f2d28f !important;
}

body.view-run .badge.error {
  background: rgba(179, 83, 83, 0.18) !important;
  color: #ffb1b1 !important;
}

body.view-run .badge.idle {
  background: rgba(98, 116, 120, 0.22) !important;
  color: rgba(214, 226, 221, 0.76) !important;
}

body.view-run .query-inline-card,
body.view-run .results-search-box,
body.view-run .orchestration-flow-node,
body.view-run .orchestration-focus-block,
body.view-run .orchestration-focus-note {
  backdrop-filter: blur(0) !important;
}

@media (max-width: 1180px) {
  body.view-run .orchestration-console-grid {
    grid-template-columns: 1fr;
  }

  body.view-run .stage-pill-grid,
  body.view-run .orchestration-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.stage-grid,
.decision-grid,
.role-grid,
.result-summary-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.result-summary-card {
  padding: 28px;
}

.result-stack {
  gap: 18px;
}

.result-cluster.frontchain-cluster {
  padding: 18px 20px;
  border-radius: 28px !important;
}

.result-cluster.frontchain-cluster .section-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 14px;
}

.result-cluster-main {
  display: grid;
  gap: 4px;
}

.result-cluster-main strong {
  font-size: 18px;
}

.result-cluster-lead,
.result-cluster-note {
  color: var(--wb-text-soft) !important;
  line-height: 1.7;
}

.result-cluster-note {
  font-size: 12px;
  white-space: nowrap;
}

.result-card-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.result-card-grid .result-card {
  height: 100%;
}

.result-card {
  padding: 22px;
  color: var(--wb-text) !important;
  border-radius: 28px !important;
}

.result-summary-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px;
  margin-bottom: 16px;
}

.result-summary-title {
  display: grid;
  gap: 6px;
}

.result-summary-kicker {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--wb-text-muted) !important;
  text-transform: uppercase;
}

.result-summary-title h2 {
  font-size: 26px;
  line-height: 1.25;
}

.result-summary-copy,
.result-inline-card p,
.result-summary-panel p,
.stage-top p {
  color: var(--wb-text-soft) !important;
  line-height: 1.75;
}

.result-summary-panel strong,
.result-inline-card strong {
  display: block;
  margin-bottom: 6px;
  font-size: 13px;
}

.result-list {
  margin: 14px 0 0;
  padding-left: 18px;
  display: grid;
  gap: 8px;
}

.result-list li {
  line-height: 1.7;
}

.result-card details {
  margin-top: 16px;
  padding: 14px 16px 16px;
  border: 1px solid rgba(226, 232, 240, 0.92) !important;
  border-radius: 20px !important;
  background: rgba(248, 250, 255, 0.92) !important;
}

.result-card summary {
  cursor: pointer;
  font-weight: 700;
  color: #334155 !important;
  list-style: none;
}

.result-card summary::-webkit-details-marker {
  display: none;
}

.result-card pre {
  margin-top: 12px;
  padding: 16px;
  border-radius: 20px;
  background: #111827 !important;
  color: #e5edf8 !important;
  overflow-x: auto;
  font-size: 12px;
  line-height: 1.65;
}

.metric-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 10px;
  border-bottom: 1px solid rgba(226, 232, 240, 0.92) !important;
}

.stage-card,
.decision-card {
  min-height: 0;
  padding: 16px 18px;
}

.stage-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.stage-meta .metric-row {
  padding-bottom: 7px;
}

.stage-meta .metric-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.badge.ready,
.badge.running,
.badge.warn,
.badge.idle,
.badge.error,
.result-status-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  padding: 0 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
}

.badge.ready { background: rgba(34, 197, 94, 0.12) !important; color: var(--wb-success) !important; }
.badge.running { background: rgba(251, 191, 36, 0.16) !important; color: var(--wb-warn) !important; }
.badge.warn { background: rgba(251, 191, 36, 0.16) !important; color: var(--wb-warn) !important; }
.badge.idle { background: rgba(148, 163, 184, 0.14) !important; color: #64748b !important; }
.badge.error { background: rgba(248, 113, 113, 0.14) !important; color: var(--wb-danger) !important; }

.query-inline-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
}

.query-inline-copy {
  min-width: 0;
  line-height: 1.7;
}

@media (max-width: 1120px) {
  .main-content {
    padding: 0 18px 28px;
  }

  .app-sidebar,
  .sidebar-scenes-drawer {
    display: none;
  }

  .home-composer-shell {
    width: 100%;
  }
}

@media (max-width: 760px) {
  .composer-upload-row,
  .composer-toolbar,
  .results-search-bar,
  .orchestration-metrics,
  .orchestration-signal-grid,
  .stage-pill-grid,
  .result-card-grid,
  .result-summary-grid,
  .stage-grid,
  .decision-grid,
  .role-grid {
    grid-template-columns: 1fr;
    flex-direction: column;
  }

  .composer-submit-btn,
  .search-btn,
  .compose-btn,
  .results-back-btn {
    width: 100%;
  }

  .composer-option-inline,
  .composer-option-actions,
  .composer-option-row {
    width: 100%;
  }

  .composer-option-inline {
    flex-direction: column;
    align-items: stretch;
  }

  .composer-option-actions {
    justify-content: stretch;
  }

  .composer-option-panel-shell {
    position: static;
    width: 100%;
    margin-top: 12px;
  }

  .result-summary-head,
  .query-inline-card {
    flex-direction: column;
    align-items: flex-start;
  }
}
`;

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function serializeInline(value) {
  return JSON.stringify(value ?? null)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function renderWorkbenchHomeShell({ initialOverview = null } = {}) {
  const overviewScript = serializeInline(initialOverview);
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>TAD OS 企业工作台</title>
    <style>
      ${WORKBENCH_CHROME_STYLE}
      ${WORKBENCH_HOME_STYLE}
      ${WORKBENCH_HOME_REPAIR_STYLE}
    </style>
  </head>
  <body class="view-home">
    <a class="skip-link" href="#mainStage">跳到主内容</a>
    <main class="main-content">
      <div class="app-shell">
        <aside class="app-sidebar">
          <button class="sidebar-brand nav-brand" id="brandHomeBtn" type="button" aria-label="返回工作台首页">
            <span class="sidebar-brand-mark">
              <span class="brand-icon" aria-hidden="true">
                <span class="brand-text">TAD OS</span>
              </span>
            </span>
          </button>

          <button class="sidebar-new-btn" id="newSearchBtn" type="button">新建任务</button>

          <div class="sidebar-panel sidebar-nav-panel">
            <div class="sidebar-nav">
              <button class="nav-btn active" id="navHome" type="button" title="首页"><span class="nav-btn-label">首页</span></button>
              <button class="nav-btn" id="navCandidates" type="button" title="候选">
                <span class="nav-btn-label">候选</span>
                <span class="badge" id="candidateCount" style="display:none">0</span>
              </button>
              <button class="nav-btn" id="navCompare" type="button" title="对比">
                <span class="nav-btn-label">对比</span>
                <span class="badge" id="compareCount" style="display:none">0</span>
              </button>
              <button class="nav-btn" id="navSettings" type="button" title="设置"><span class="nav-btn-label">设置</span></button>
            </div>
          </div>
        </aside>

        <div class="app-stage" id="mainStage">
          <div class="view active" id="homeView">
            <section class="hero" aria-labelledby="workbenchHomeTitle">
              <div class="hero-center">
                <div class="hero-copy">
                  <div class="hero-logo-stage" aria-hidden="true">
                    <div class="hero-wordmark">
                      <svg class="hero-wordmark-svg" viewBox="0 0 760 144" role="img" aria-label="TAD OS" preserveAspectRatio="xMidYMid meet">
                        <defs>
                          <linearGradient id="workbenchWordmarkGradient" x1="8%" y1="18%" x2="88%" y2="82%">
                            <stop offset="0%" stop-color="#5f63f2"></stop>
                            <stop offset="46%" stop-color="#7d82ff"></stop>
                            <stop offset="100%" stop-color="#57c8ff"></stop>
                          </linearGradient>
                        </defs>
                        <text class="hero-wordmark-text" x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" fill="url(#workbenchWordmarkGradient)">TAD&#160;OS</text>
                      </svg>
                    </div>
                  </div>
                  <div class="hero-text-stack">
                    <h1 class="hero-title hero-title-brand" id="workbenchHomeTitle">企业建包工作台</h1>
                    <p class="hero-subtitle hero-value-prop">上传资料，选目标和约束，直接开始建包。</p>
                  </div>
                </div>
              </div>

              <section class="home-composer-shell" aria-label="建包输入区">
                <div class="home-composer">
                  <section class="composer-input-shell">
                    <div class="composer-stage-head">
                      <p class="visually-hidden" id="searchModeHint">上传资料并设置建包参数。</p>
                      <div class="search-mode-switch" id="searchModeSwitch" role="group" aria-label="工作方式">
                        <button class="search-mode-btn active" type="button" aria-pressed="true" data-work-mode="build" aria-label="开始建包">标准建包</button>
                        <button class="search-mode-btn" type="button" aria-pressed="false" data-work-mode="orchestrate" aria-label="多角色编排建包">多角色编排</button>
                        <button class="search-mode-btn" type="button" aria-pressed="false" data-work-mode="resume" aria-label="继续未完成编排">继续编排</button>
                      </div>
                    </div>

                    <div class="composer-core-card">
                      <div class="composer-upload-stack">
                        <div class="composer-upload-shell">
                          <div class="composer-upload-actions">
                            <input id="docFileInput" type="file" hidden multiple accept=".md,.markdown,.txt,.json,.csv,.html,.htm,.xml,.yaml,.yml,.docx,.pdf" />
                            <button class="composer-refine-btn" id="addDocBtn" type="button">添加资料文件</button>
                            <label class="composer-dropzone" id="docDropzone" for="docFileInput">拖拽上传资料文件，或点击这里选择</label>
                          </div>
                        </div>
                        <div class="composer-doc-list" id="docList"></div>
                      </div>

                      <p class="visually-hidden" id="searchInputHint">支持上传本地资料文件，也支持补充本地目录或网页地址。</p>

                      <section class="composer-option-shell" aria-label="目标和约束">
                        <div class="composer-option-inline">
                          <div class="composer-option-row">
                            <button class="composer-option-trigger" type="button" data-option-panel-toggle="goal">业务目标</button>
                            <button class="composer-option-trigger" type="button" data-option-panel-toggle="constraint">业务约束</button>
                            <button class="composer-option-trigger" type="button" data-option-panel-toggle="source">资料类型</button>
                            <button class="composer-option-trigger" type="button" data-option-panel-toggle="scope">资料归属</button>
                            <button class="composer-option-trigger" type="button" data-option-panel-toggle="llm">模型策略</button>
                            <button class="composer-option-trigger" type="button" data-option-panel-toggle="advanced">补充要求</button>
                          </div>
                          <div class="composer-option-actions">
                            <button class="composer-submit-btn" id="composerSubmitButton" type="button" aria-label="开始建包">
                              <span class="composer-submit-label" id="composerSubmitLabel">开始建包</span>
                              <span class="composer-submit-icon" aria-hidden="true"></span>
                            </button>
                          </div>
                        </div>
                        <div class="composer-option-panel-shell" id="composerOptionPanelShell" hidden aria-hidden="true">
                          <section class="composer-option-panel active" data-option-panel="source">
                            <div class="option-chip-grid">
                              <button class="option-choice active" type="button" data-source-choice="local_directory">优先本地资料</button>
                              <button class="option-choice" type="button" data-source-choice="webpage">网页资料建包</button>
                            </div>
                            <div class="composer-source-entry">
                              <button class="composer-source-toggle" id="sourceEntryToggle" type="button" aria-expanded="false">补充资料位置</button>
                              <label class="profile-field span-2 composer-source-field" id="sourceRootField" hidden style="display:none">
                                <span id="sourceRootFieldLabel">资料目录或网址</span>
                                <textarea id="sourceRootInput" class="composer-source-textarea" spellcheck="false" aria-describedby="searchModeHint searchInputHint sourceRootFieldHint" placeholder="/Users/rick/Desktop/工作/pic"></textarea>
                                <small class="field-note" id="sourceRootFieldHint"></small>
                              </label>
                            </div>
                          </section>
                          <section class="composer-option-panel" data-option-panel="goal" hidden style="display:none">
                            <div class="option-chip-grid">
                              <button class="option-choice" type="button" data-goal-label="建立初版业务包" data-goal-value="基于当前业务资料建立一个可审查的初版业务包。">建立初版业务包</button>
                              <button class="option-choice" type="button" data-goal-label="先做成熟度判断" data-goal-value="先判断当前资料是否足够支撑后续建包。">先做成熟度判断</button>
                              <button class="option-choice" type="button" data-goal-label="做审查与补证据" data-goal-value="把候选内容整理成可审查、可补证据的结果。">做审查与补证据</button>
                              <button class="option-choice" type="button" data-goal-label="启动多角色编排" data-goal-value="让多角色 agent 协作完成补证据、冲突排查和综合建包。">启动多角色编排</button>
                            </div>
                          </section>
                          <section class="composer-option-panel" data-option-panel="constraint" hidden style="display:none">
                            <div class="option-chip-grid">
                              <button class="option-choice" type="button" data-constraint-label="不改运行链" data-constraint-value="不改运行链">不改运行链</button>
                              <button class="option-choice" type="button" data-constraint-label="保留人工复核" data-constraint-value="保留人工复核">保留人工复核</button>
                              <button class="option-choice" type="button" data-constraint-label="只输出草案" data-constraint-value="只输出草案">只输出草案</button>
                              <button class="option-choice" type="button" data-constraint-label="面向业务交付" data-constraint-value="面向业务交付">面向业务交付</button>
                              <button class="option-choice" type="button" data-constraint-label="保持通用" data-constraint-value="保持通用，不写死业务语义">保持通用</button>
                            </div>
                          </section>
                          <section class="composer-option-panel" data-option-panel="scope" hidden style="display:none">
                            <div class="composer-advanced-grid">
                              <label class="profile-field">
                                <span>企业标识</span>
                                <input id="sourceScopeTenantInput" placeholder="例如 zhuoyi" spellcheck="false" />
                              </label>
                              <label class="profile-field">
                                <span>项目标识</span>
                                <input id="sourceScopeProjectInput" placeholder="例如 generic_pack_bootstrap" spellcheck="false" />
                              </label>
                              <label class="profile-field">
                                <span>业务域</span>
                                <input id="sourceScopeDomainInput" placeholder="例如 industrial_go_to_market" spellcheck="false" />
                              </label>
                              <label class="profile-field">
                                <span>资料集合</span>
                                <input id="sourceScopeCollectionInput" placeholder="例如 zhuoyi_business_materials" spellcheck="false" />
                              </label>
                              <label class="profile-field span-2">
                                <span>资料批次</span>
                                <input id="sourceScopeSourceSetInput" placeholder="例如 zhuoyi_business_materials_batch_a" spellcheck="false" />
                                <small class="field-note">这些字段只用于界定资料归属与隔离范围，不会改运行链。</small>
                              </label>
                              <div class="composer-option-actions span-2">
                                <button class="composer-refine-btn" id="sourceScopeSuggestButton" type="button">自动建议归属</button>
                                <div class="section-note" id="sourceScopeSuggestionBox">上传资料后，系统会按文档范围标记和资料来源给出建议。</div>
                              </div>
                            </div>
                          </section>
                          <section class="composer-option-panel" data-option-panel="advanced" hidden style="display:none">
                            <div class="composer-advanced-grid">
                              <label class="profile-field span-2">
                                <span>补充要求</span>
                                <textarea id="hermesExtraInstructionsInput" spellcheck="false" placeholder="例如：先给判断，再给原因；输出必须便于业务方直接复核。"></textarea>
                              </label>
                              <label class="profile-field span-2 resume-only-field" id="resumeOutputField" hidden>
                                <span>继续编排目录</span>
                                <input id="outputDirInput" placeholder="只有继续编排时才需要，例如 test-results/pack-studio" />
                                <small class="field-note">只有“继续编排”模式才需要填写。</small>
                              </label>
                            </div>
                          </section>
                          <section class="composer-option-panel" data-option-panel="llm" hidden style="display:none">
                            <div class="option-chip-grid">
                              <button class="option-choice active" type="button" data-llm-mode="default">沿用服务默认</button>
                              <button class="option-choice" type="button" data-llm-mode="custom">显式指定模型</button>
                            </div>
                            <div class="composer-advanced-grid" id="llmBindingFields" hidden style="display:none">
                              <label class="profile-field">
                                <span>供应商协议</span>
                                <input id="llmProviderKindInput" list="llmProviderKindOptions" placeholder="openai-compatible" spellcheck="false" value="openai-compatible" />
                                <datalist id="llmProviderKindOptions">
                                  <option value="openai-compatible"></option>
                                  <option value="openai"></option>
                                  <option value="azure-openai"></option>
                                  <option value="anthropic"></option>
                                </datalist>
                              </label>
                              <label class="profile-field">
                                <span>模型名称</span>
                                <input id="llmModelInput" placeholder="doubao-seed-2.0-pro" spellcheck="false" value="doubao-seed-2.0-pro" />
                              </label>
                              <div class="profile-field span-2">
                                <span>思考模式</span>
                                <div class="option-chip-grid">
                                  <button class="option-choice active" type="button" data-thinking-choice="enabled">开启思考</button>
                                  <button class="option-choice" type="button" data-thinking-choice="disabled">关闭思考</button>
                                </div>
                              </div>
                              <div class="composer-source-entry span-2">
                                <button class="composer-source-toggle" id="llmAdvancedToggle" type="button" aria-expanded="false">高级连接参数</button>
                              </div>
                              <label class="profile-field span-2" id="llmProviderBaseUrlField" hidden style="display:none">
                                <span>供应商 Base URL</span>
                                <input id="llmProviderBaseUrlInput" placeholder="https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions" spellcheck="false" />
                              </label>
                              <label class="profile-field span-2" id="llmProviderApiKeyEnvNameField" hidden style="display:none">
                                <span>密钥环境变量名</span>
                                <input id="llmProviderApiKeyEnvNameInput" placeholder="ARK_API_KEY" spellcheck="false" />
                              </label>
                            </div>
                          </section>
                        </div>
                        <div class="composer-selection-summary" id="composerSelectionSummary">默认按本地资料建包；需要更明确目标或限制时，再补充下面这些选项。</div>
                      </section>

                      <textarea id="businessGoalInput" hidden></textarea>
                      <textarea id="businessConstraintsInput" hidden></textarea>
                      <select id="sourceModeSelect" hidden>
                        <option value="local_directory" selected>本地目录</option>
                        <option value="webpage">网页列表</option>
                      </select>
                      <input id="registryRootInput" type="hidden" value="" />
                      <input id="topKInput" type="hidden" value="6" />
                      <input id="embeddingEnabledInput" type="checkbox" hidden />

                      <div class="status-box is-idle" id="statusBox">待开始</div>
                    </div>
                  </section>
                </div>
              </section>
            </section>
          </div>

          <div class="view run-view" id="runView">
            <div class="results-top-panel run-hud-panel">
              <div class="results-search-bar run-hud-toolbar">
                <button id="backFromRunBtn" class="btn-ghost results-back-btn" type="button">返回首页</button>
                <div class="search-box results-search-box run-hud-search">
                  <span class="search-icon"></span>
                  <input type="text" id="runStatusInput" placeholder="这里展示当前运行中的资料输入与状态" autocomplete="off" readonly>
                  <button id="openResultsFromRunBtn" class="search-btn" type="button">查看结果</button>
                </div>
                <button id="runComposeBackBtn" class="btn-primary compose-btn" type="button">回到首页重配</button>
              </div>
              <div class="results-overview-bar run-hud-overview">
                <div class="results-overview-main">
                  <div class="results-overview-heading run-hud-heading">
                    <span id="runViewTitle" class="result-count">运行中</span>
                    <span class="results-overview-hint">先看过程，再看最终结果</span>
                  </div>
                  <div id="runViewMeta" class="results-search-meta run-hud-meta"></div>
                </div>
              </div>
              <div id="runViewStatusBar" class="query-analysis run-hud-statusbar" style="display:none"></div>
            </div>
            <div class="results-container run-console-container">
              <section class="result-cluster stage-cluster" id="orchestrationLiveSection">
                <div class="section-head compact">
                  <strong>Agent 运行画布</strong>
                  <span class="section-note">运行中会自动刷新</span>
                </div>
                <div id="orchestrationLiveContainer"></div>
              </section>
              <section class="result-cluster stage-cluster">
                <div class="section-head compact">
                  <strong>建包阶段</strong>
                  <span class="section-note">前置链产物</span>
                </div>
                <div class="stage-grid" id="runStageGrid"></div>
              </section>
            </div>
          </div>

          <div class="view view-results" id="resultsView">
            <div class="results-top-panel">
              <div class="results-search-bar">
                <button id="backToHomeBtn" class="btn-ghost results-back-btn" type="button">返回</button>
                <div class="search-box results-search-box">
                  <span class="search-icon"></span>
                  <input type="text" id="resultsSearchInput" placeholder="继续调整资料目录或网页 URL" autocomplete="off">
                  <button id="resultsSearchBtn" class="search-btn" type="button">重新执行</button>
                </div>
                <button id="composeStackBtn" class="btn-primary compose-btn" type="button">返回首页重配</button>
              </div>
              <div class="results-overview-bar">
                <div class="results-overview-main">
                  <div class="results-overview-heading">
                    <span id="resultCount" class="result-count"></span>
                    <span class="results-overview-hint">按建包阶段与可继续推进程度整理</span>
                  </div>
                  <div id="resultsSearchMeta" class="results-search-meta"></div>
                </div>
              </div>
              <div id="queryAnalysis" class="query-analysis" style="display:none"></div>
            </div>
            <div class="results-container" id="resultsContainer">
              <section class="result-cluster stage-cluster">
                <div class="section-head compact">
                  <strong>建包阶段</strong>
                  <span class="section-note">前置链产物</span>
                </div>
                <div class="stage-grid" id="stageGrid"></div>
              </section>
              <section class="result-stack" id="resultStack" hidden></section>
            </div>
          </div>

          <div class="view settings-view" id="settingsPanel">
            <div class="settings-content">
              <div class="view-toolbar settings-toolbar">
                <button class="btn-ghost" id="backFromSettings" type="button">返回</button>
                <h2>设置与状态</h2>
                <span class="toolbar-spacer"></span>
              </div>

              <div class="setting-group">
                <h3>Hermes 状态</h3>
                <p class="setting-desc">这里只放系统状态，不再占首页主视线。</p>
                <div class="status-box" id="hermesStatusBox">正在读取状态。</div>
              </div>

              <div class="setting-group">
                <h3>平台总览</h3>
                <p class="setting-desc">当前工作台能力、执行准备度和边界。</p>
                <div class="capability-list" id="capabilityList"></div>
              </div>

              <div class="setting-group">
                <h3>运行准备度</h3>
                <div class="meta-list" id="metaList"></div>
              </div>

              <div class="setting-group">
                <h3>硬边界</h3>
                <div class="boundary-list" id="boundaryList"></div>
              </div>
            </div>
          </div>

          <div class="view candidates-view" id="candidatesPanel">
            <div class="view-toolbar">
              <button class="btn-ghost" id="backFromCandidates" type="button">返回</button>
              <h2>候选资产</h2>
              <div>
                <button class="btn-ghost" id="refreshCandidates" type="button">刷新</button>
              </div>
            </div>
            <div class="candidates-summary" id="candidatesSummary"></div>
            <div id="candidatesContainer" class="candidates-container"></div>
          </div>
        </div>
      </div>
    </main>
    <div class="detail-panel" id="detailPanel"></div>
    <div class="panel-overlay" id="panelOverlay"></div>
    <div class="view compare-view" id="comparePanel">
      <div class="view-toolbar">
        <button class="btn-ghost" id="backFromCompare" type="button">返回</button>
        <h2>结果对比</h2>
        <div>
          <button class="btn-ghost" id="clearCompare" type="button">清空</button>
          <button class="btn-ghost" id="closeCompare" type="button">关闭</button>
        </div>
      </div>
      <div id="compareContent"></div>
    </div>

    <script>
      const INITIAL_OVERVIEW = ${overviewScript};
      const OVERVIEW_ENDPOINT = "/api/v0/workbench/overview";
      const CANDIDATE_ENDPOINT = "/api/v0/dkb/source-candidate-pool";
      const MATURITY_ENDPOINT = "/api/v0/dkb/maturity-baseline";
      const GRADING_ENDPOINT = "/api/v0/pde/semantic-grading";
      const PATCH_ENDPOINT = "/api/v0/dpf/pack-patch-candidate";
      const REVIEW_ENDPOINT = "/api/v0/dpf/pack-review-workbench-view-model";
      const SCOPE_SUGGESTION_ENDPOINT = "/api/v0/dkb/source-scope-suggestion";
      const PIPELINE_ENDPOINT = "/api/v0/workbench/pack-bootstrap-pipeline";
      const HERMES_STATE_ENDPOINT = "/api/v0/agent-harness/hermes/state";
      const HERMES_RUN_ENDPOINT = "/api/v0/agent-harness/hermes/run-workbench-task";
      const HERMES_ORCHESTRATION_ENDPOINT = "/api/v0/agent-harness/hermes/run-pack-orchestration";
      const HERMES_ORCHESTRATION_RESUME_ENDPOINT = "/api/v0/agent-harness/hermes/resume-pack-orchestration";
      const HERMES_ORCHESTRATION_PROGRESS_ENDPOINT = "/api/v0/agent-harness/hermes/orchestration-progress";

      const sourceRootInput = document.getElementById("sourceRootInput");
      const docFileInput = document.getElementById("docFileInput");
      const addDocBtn = document.getElementById("addDocBtn");
      const docDropzone = document.getElementById("docDropzone");
      const docList = document.getElementById("docList");
      const sourceModeSelect = document.getElementById("sourceModeSelect");
      const registryRootInput = document.getElementById("registryRootInput");
      const outputDirInput = document.getElementById("outputDirInput");
      const topKInput = document.getElementById("topKInput");
      const embeddingEnabledInput = document.getElementById("embeddingEnabledInput");
      const businessGoalInput = document.getElementById("businessGoalInput");
      const businessConstraintsInput = document.getElementById("businessConstraintsInput");
      const hermesExtraInstructionsInput = document.getElementById("hermesExtraInstructionsInput");
      const statusBox = document.getElementById("statusBox");
      const hermesStatusBox = document.getElementById("hermesStatusBox");
      const homeView = document.getElementById("homeView");
      const runView = document.getElementById("runView");
      const resultsView = document.getElementById("resultsView");
      const settingsPanel = document.getElementById("settingsPanel");
      const candidatesPanel = document.getElementById("candidatesPanel");
      const comparePanel = document.getElementById("comparePanel");
      const navHome = document.getElementById("navHome");
      const navQuickScenes = document.getElementById("navQuickScenes");
      const navCandidates = document.getElementById("navCandidates");
      const navCompare = document.getElementById("navCompare");
      const navSettings = document.getElementById("navSettings");
      const candidateCount = document.getElementById("candidateCount");
      const compareCount = document.getElementById("compareCount");
      const sidebarScenesDrawer = document.getElementById("sidebarScenesDrawer");
      const categoriesGridSidebar = document.getElementById("categoriesGridSidebar");
      const historyContainer = document.getElementById("historyContainer");
      const backToHomeBtn = document.getElementById("backToHomeBtn");
      const backFromSettings = document.getElementById("backFromSettings");
      const backFromCandidates = document.getElementById("backFromCandidates");
      const refreshCandidates = document.getElementById("refreshCandidates");
      const backFromCompare = document.getElementById("backFromCompare");
      const clearCompare = document.getElementById("clearCompare");
      const closeCompare = document.getElementById("closeCompare");
      const resultsSearchInput = document.getElementById("resultsSearchInput");
      const resultsSearchBtn = document.getElementById("resultsSearchBtn");
      const composeStackBtn = document.getElementById("composeStackBtn");
      const resultCount = document.getElementById("resultCount");
      const resultsSearchMeta = document.getElementById("resultsSearchMeta");
      const queryAnalysis = document.getElementById("queryAnalysis");
      const resultsContainer = document.getElementById("resultsContainer");
      const candidatesSummary = document.getElementById("candidatesSummary");
      const candidatesContainer = document.getElementById("candidatesContainer");
      const compareContent = document.getElementById("compareContent");
      const detailPanel = document.getElementById("detailPanel");
      const panelOverlay = document.getElementById("panelOverlay");
      const backFromRunBtn = document.getElementById("backFromRunBtn");
      const openResultsFromRunBtn = document.getElementById("openResultsFromRunBtn");
      const runComposeBackBtn = document.getElementById("runComposeBackBtn");
      const runStatusInput = document.getElementById("runStatusInput");
      const runViewTitle = document.getElementById("runViewTitle");
      const runViewMeta = document.getElementById("runViewMeta");
      const runViewStatusBar = document.getElementById("runViewStatusBar");
      const orchestrationLiveSection = document.getElementById("orchestrationLiveSection");
      const orchestrationLiveContainer = document.getElementById("orchestrationLiveContainer");
      const stageGrid = document.getElementById("stageGrid");
      const runStageGrid = document.getElementById("runStageGrid");
      const resultStack = document.getElementById("resultStack");
      const capabilityList = document.getElementById("capabilityList");
      const metaList = document.getElementById("metaList");
      const boundaryList = document.getElementById("boundaryList");
      const runMaturityBaselineButton = document.getElementById("runMaturityBaselineButton");
      const runReviewStageButton = document.getElementById("runReviewStageButton");
      const openPackRuleWorkbenchButton = document.getElementById("openPackRuleWorkbenchButton");
      const composerSubmitButton = document.getElementById("composerSubmitButton");
      const composerSubmitLabel = document.getElementById("composerSubmitLabel");
      const composerSelectionSummary = document.getElementById("composerSelectionSummary");
      const resumeOutputField = document.getElementById("resumeOutputField");
      const sourceScopeTenantInput = document.getElementById("sourceScopeTenantInput");
      const sourceScopeProjectInput = document.getElementById("sourceScopeProjectInput");
      const sourceScopeDomainInput = document.getElementById("sourceScopeDomainInput");
      const sourceScopeCollectionInput = document.getElementById("sourceScopeCollectionInput");
      const sourceScopeSourceSetInput = document.getElementById("sourceScopeSourceSetInput");
      const sourceScopeSuggestButton = document.getElementById("sourceScopeSuggestButton");
      const sourceScopeSuggestionBox = document.getElementById("sourceScopeSuggestionBox");
      const llmBindingFields = document.getElementById("llmBindingFields");
      const llmProviderKindInput = document.getElementById("llmProviderKindInput");
      const llmModelInput = document.getElementById("llmModelInput");
      const llmAdvancedToggle = document.getElementById("llmAdvancedToggle");
      const llmProviderBaseUrlField = document.getElementById("llmProviderBaseUrlField");
      const llmProviderBaseUrlInput = document.getElementById("llmProviderBaseUrlInput");
      const llmProviderApiKeyEnvNameField = document.getElementById("llmProviderApiKeyEnvNameField");
      const llmProviderApiKeyEnvNameInput = document.getElementById("llmProviderApiKeyEnvNameInput");
      const composerOptionShell = document.querySelector(".composer-option-shell");
      const composerOptionPanelShell = document.getElementById("composerOptionPanelShell");
      const optionPanelButtons = Array.from(document.querySelectorAll("[data-option-panel-toggle]"));
      const optionPanels = Array.from(document.querySelectorAll("[data-option-panel]"));
      const sourceRootField = document.getElementById("sourceRootField");
      const sourceRootFieldLabel = document.getElementById("sourceRootFieldLabel");
      const sourceRootFieldHint = document.getElementById("sourceRootFieldHint");
      const sourceEntryToggle = document.getElementById("sourceEntryToggle");
      const goalChoiceButtons = Array.from(document.querySelectorAll("[data-goal-value]"));
      const constraintChoiceButtons = Array.from(document.querySelectorAll("[data-constraint-value]"));
      const sourceChoiceButtons = Array.from(document.querySelectorAll("[data-source-choice]"));
      const llmModeButtons = Array.from(document.querySelectorAll("[data-llm-mode]"));
      const llmThinkingButtons = Array.from(document.querySelectorAll("[data-thinking-choice]"));

      const state = {
        overview: INITIAL_OVERVIEW,
        attachedDocuments: [],
        activeView: "home",
        workMode: "build",
        busyStage: null,
        lastCompletedStage: null,
        compareSelection: [],
        dkbMaturityBaseline: null,
        businessKnowledgeBase: null,
        scopeSuggestion: null,
        sourceCandidatePool: null,
        semanticGrading: null,
        packPatch: null,
        dpfVnextBlueprint: null,
        dpfVnextAssetGraph: null,
        dpfVnextAssetBundle: null,
        reviewWorkbench: null,
        pipelineResult: null,
        agentOrchestrationResult: null,
        agentOrchestrationProgress: null,
        agentOrchestrationProgressArtifactPath: "",
        agentOrchestrationOutputDir: "",
        agentProgressPollTimer: null,
        agentProgressRequestInFlight: false,
        evidenceWriteback: null,
        agentHarnessState: null,
        agentTaskResult: null,
        agentBusyTask: null,
        activeOptionPanel: null,
        forceSourceEntryVisible: false,
        forceLlmAdvancedVisible: false,
        sourceScopeSuggestTimer: null,
        error: "",
        agentError: ""
      };

      const DEFAULT_SELECTION_SUMMARY = "默认按本地资料建包；需要更明确目标或限制时，再补充下面这些选项。";
      const DEFAULT_LLM_BINDING = Object.freeze({
        providerKind: "openai-compatible",
        model: "doubao-seed-2.0-pro",
        thinkingType: "enabled"
      });

      const stageDefinitions = [
        {
          id: "candidate",
          label: "第 1 步：DKB 资料拆解",
          note: "DKB"
        },
        {
          id: "grading",
          label: "第 2 步：PDE 语义分级",
          note: "PDE"
        },
        {
          id: "patch",
          label: "第 3 步：DPF 候选编译",
          note: "DPF"
        },
        {
          id: "review",
          label: "第 4 步：DPF 审查视图",
          note: "审查"
        }
      ];

      const orchestrationRoleDefinitions = {
        evidence_collect: {
          label: "角色 1：补证据",
          note: "补证据"
        },
        evidence_resolve: {
          label: "角色 2：证据推进",
          note: "联网补证"
        },
        conflict_review: {
          label: "角色 3：审冲突",
          note: "审冲突"
        },
        pack_synthesize: {
          label: "角色 4：综合建包",
          note: "综合建包"
        },
        cross_review: {
          label: "角色 5：交叉复审",
          note: "交叉复审"
        }
      };

      function escapeHtml(value) {
        return String(value ?? "")
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;")
          .replaceAll('"', "&quot;")
          .replaceAll("'", "&#39;");
      }

      function parseSourceRootByMode(options = {}) {
        const raw = sourceRootInput.value.trim();
        const hasAttachedDocuments = Array.isArray(state.attachedDocuments) && state.attachedDocuments.length > 0;
        if (!raw) {
          if (hasAttachedDocuments && sourceModeSelect.value !== "webpage") {
            return {
              sourceRoot: null,
              connector: null
            };
          }
          if (options.required === false) {
            return {
              sourceRoot: null,
              connector: null
            };
          }
          throw new Error(sourceModeSelect.value === "webpage"
            ? "请先提供至少一个网页 URL。"
            : "请先添加本地资料，或填写资料目录 / 网页 URL。");
        }

        if (sourceModeSelect.value === "webpage") {
          const items = raw
            .split(/\\r?\\n/u)
            .map((item) => item.trim())
            .filter(Boolean);
          if (items.length === 0) {
            throw new Error("网页模式下至少要提供一个 URL。");
          }
          return {
            sourceRoot: items,
            connector: {
              connectorType: "webpage"
            }
          };
        }

        return {
          sourceRoot: raw,
          connector: null
        };
      }

      function readOptionalNumber(value) {
        const numeric = Number(value);
        return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
      }

      const WORKBENCH_SUPPORTED_UPLOAD_EXTENSIONS = new Set([
        ".md",
        ".markdown",
        ".txt",
        ".json",
        ".csv",
        ".html",
        ".htm",
        ".xml",
        ".yaml",
        ".yml",
        ".docx",
        ".pdf"
      ]);

      function readPathValue(source, path) {
        return path.reduce((current, key) => {
          if (!current || typeof current !== "object") {
            return undefined;
          }
          return current[key];
        }, source);
      }

      function normalizeText(value) {
        return typeof value === "string" ? value.trim() : "";
      }

      function listStrings(value) {
        if (!Array.isArray(value)) {
          return [];
        }
        return value
          .map((item) => normalizeText(item))
          .filter(Boolean);
      }

      function pickFirstReadableValue(source, paths) {
        for (const path of paths) {
          const value = readPathValue(source, path);
          const text = normalizeText(value);
          if (text) {
            return text;
          }
          const items = listStrings(value);
          if (items.length > 0) {
            return items.join("、");
          }
        }
        return "";
      }

      function countItems(value) {
        return Array.isArray(value) ? value.filter((item) => item !== null && item !== undefined).length : 0;
      }

      function buildAttachedDocumentSummary(file) {
        const sizeKb = Number.isFinite(file.size) ? Math.max(1, Math.round(file.size / 1024)) : 0;
        return {
          id: String(Date.now()) + "_" + Math.random().toString(16).slice(2, 8),
          name: file.name || "未命名文档",
          sizeLabel: sizeKb > 0 ? String(sizeKb) + " KB" : "",
          type: file.type || "",
          size: Number.isFinite(file.size) ? file.size : null,
          lastModified: Number.isFinite(file.lastModified) ? file.lastModified : null,
          contentBase64: ""
        };
      }

      function formatDocumentTypeLabel(item) {
        const explicitType = normalizeText(item.type);
        if (explicitType) {
          if (explicitType.includes("markdown")) {
            return "Markdown";
          }
          if (explicitType.includes("json")) {
            return "JSON";
          }
          if (explicitType.includes("csv")) {
            return "CSV";
          }
          if (explicitType.includes("html")) {
            return "HTML";
          }
          if (explicitType.includes("xml")) {
            return "XML";
          }
          if (explicitType.includes("yaml")) {
            return "YAML";
          }
          if (explicitType.includes("plain")) {
            return "TXT";
          }
          if (explicitType.includes("word") || explicitType.includes("docx")) {
            return "DOCX";
          }
          if (explicitType.includes("pdf")) {
            return "PDF";
          }
        }

        const extension = normalizeText((item.name || "").split(".").pop());
        return extension ? extension.toUpperCase() : "文件";
      }

      function getFileExtension(fileName) {
        const normalized = normalizeText(fileName);
        const lastDot = normalized.lastIndexOf(".");
        if (lastDot < 0) {
          return "";
        }
        return normalized.slice(lastDot).toLowerCase();
      }

      function isSupportedWorkbenchFile(file) {
        return WORKBENCH_SUPPORTED_UPLOAD_EXTENSIONS.has(getFileExtension(file?.name || ""));
      }

      function readFileAsBase64(file) {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const result = typeof reader.result === "string" ? reader.result : "";
            const [, base64 = ""] = result.split(",", 2);
            resolve(base64);
          };
          reader.onerror = () => reject(reader.error || new Error("读取本地文件失败"));
          reader.readAsDataURL(file);
        });
      }

      function setOptionPanel(panelId) {
        const nextPanelId = typeof panelId === "string" && panelId ? panelId : null;
        state.activeOptionPanel = nextPanelId;
        optionPanelButtons.forEach((button) => {
          button.classList.toggle("active", button.dataset.optionPanelToggle === nextPanelId);
        });
        optionPanels.forEach((panel) => {
          const isActive = panel.dataset.optionPanel === nextPanelId;
          panel.hidden = !isActive;
          panel.classList.toggle("active", isActive);
          panel.style.display = isActive ? "grid" : "none";
        });
        if (composerOptionPanelShell) {
          const isOpen = Boolean(nextPanelId);
          composerOptionPanelShell.hidden = !isOpen;
          composerOptionPanelShell.dataset.open = isOpen ? "true" : "false";
          composerOptionPanelShell.setAttribute("aria-hidden", isOpen ? "false" : "true");
        }
      }

      function updateComposerSelectionSummary() {
        if (!composerSelectionSummary) {
          return;
        }
        const goalLabel = goalChoiceButtons.find((button) => button.classList.contains("active"))?.dataset.goalLabel || "";
        const constraintLabels = constraintChoiceButtons
          .filter((button) => button.classList.contains("active"))
          .map((button) => button.dataset.constraintLabel)
          .filter(Boolean);
        const sourceLabel = sourceChoiceButtons.find((button) => button.classList.contains("active"))?.textContent?.trim() || "本地资料建包";
        const scopeParts = [
          normalizeText(sourceScopeTenantInput?.value),
          normalizeText(sourceScopeProjectInput?.value),
          normalizeText(sourceScopeDomainInput?.value)
        ].filter(Boolean);
        const parts = [sourceLabel];
        if (goalLabel) {
          parts.push(goalLabel);
        }
        if (constraintLabels.length > 0) {
          parts.push(constraintLabels.join("、"));
        }
        if (scopeParts.length > 0) {
          parts.push("归属 " + scopeParts.join(" / "));
        }
        const llmSummary = summarizeLlmBinding();
        if (llmSummary) {
          parts.push(llmSummary);
        }
        composerSelectionSummary.textContent = parts.length > 1
          ? "当前设置：" + parts.join(" · ")
          : DEFAULT_SELECTION_SUMMARY;
      }

      function readActiveLlmMode() {
        return llmModeButtons.find((button) => button.classList.contains("active"))?.dataset.llmMode || "default";
      }

      function readActiveThinkingType() {
        return llmThinkingButtons.find((button) => button.classList.contains("active"))?.dataset.thinkingChoice || DEFAULT_LLM_BINDING.thinkingType;
      }

      function updateLlmBindingVisibility() {
        if (!llmBindingFields) {
          return;
        }
        const isCustomMode = readActiveLlmMode() === "custom";
        llmBindingFields.hidden = !isCustomMode;
        llmBindingFields.style.display = isCustomMode ? "grid" : "none";
        updateLlmAdvancedVisibility();
      }

      function updateLlmAdvancedVisibility() {
        const isCustomMode = readActiveLlmMode() === "custom";
        const shouldShow = isCustomMode && state.forceLlmAdvancedVisible;
        if (llmProviderBaseUrlField) {
          llmProviderBaseUrlField.hidden = !shouldShow;
          llmProviderBaseUrlField.style.display = shouldShow ? "grid" : "none";
        }
        if (llmProviderApiKeyEnvNameField) {
          llmProviderApiKeyEnvNameField.hidden = !shouldShow;
          llmProviderApiKeyEnvNameField.style.display = shouldShow ? "grid" : "none";
        }
        if (llmAdvancedToggle) {
          llmAdvancedToggle.hidden = !isCustomMode;
          llmAdvancedToggle.style.display = isCustomMode ? "inline-flex" : "none";
          llmAdvancedToggle.setAttribute("aria-expanded", shouldShow ? "true" : "false");
        }
      }

      function buildLlmBindingPayload() {
        if (readActiveLlmMode() !== "custom") {
          return null;
        }
        const payload = {
          providerKind: normalizeText(llmProviderKindInput?.value) || DEFAULT_LLM_BINDING.providerKind,
          model: normalizeText(llmModelInput?.value) || DEFAULT_LLM_BINDING.model,
          thinkingType: readActiveThinkingType()
        };
        const providerBaseUrl = normalizeText(llmProviderBaseUrlInput?.value);
        const providerApiKeyEnvName = normalizeText(llmProviderApiKeyEnvNameInput?.value);
        if (providerBaseUrl) {
          payload.providerBaseUrl = providerBaseUrl;
        }
        if (providerApiKeyEnvName) {
          payload.providerApiKeyEnvName = providerApiKeyEnvName;
        }
        return payload;
      }

      function summarizeLlmBinding() {
        const llmBinding = buildLlmBindingPayload();
        if (!llmBinding) {
          return "";
        }
        const provider = llmBinding.providerKind || DEFAULT_LLM_BINDING.providerKind;
        const model = llmBinding.model || DEFAULT_LLM_BINDING.model;
        const thinking = llmBinding.thinkingType === "disabled" ? "关闭思考" : "开启思考";
        return "模型 " + provider + " / " + model + " / " + thinking;
      }

      function buildSourceOptionsPayload() {
        const payload = {};
        const entries = [
          ["tenantId", sourceScopeTenantInput?.value],
          ["projectId", sourceScopeProjectInput?.value],
          ["domainId", sourceScopeDomainInput?.value],
          ["collectionId", sourceScopeCollectionInput?.value],
          ["sourceSetId", sourceScopeSourceSetInput?.value]
        ];
        for (const [key, value] of entries) {
          const text = normalizeText(value);
          if (text) {
            payload[key] = text;
          }
        }
        return payload;
      }

      function renderSourceScopeSuggestion() {
        if (!sourceScopeSuggestionBox) {
          return;
        }
        const suggestion = state.scopeSuggestion;
        if (!suggestion?.suggestedScope) {
          sourceScopeSuggestionBox.textContent = "上传资料后，系统会按文档范围标记和资料来源给出建议。";
          return;
        }
        const suggestedScope = suggestion.suggestedScope || {};
        const scopeParts = [
          suggestedScope.tenantId,
          suggestedScope.projectId,
          suggestedScope.domainId
        ].filter(Boolean);
        const missingFields = Array.isArray(suggestion.missingFields) ? suggestion.missingFields : [];
        const conflictingFields = Array.isArray(suggestion.conflictingFields) ? suggestion.conflictingFields : [];
        const notes = [];
        if (scopeParts.length > 0) {
          notes.push("建议：" + scopeParts.join(" / "));
        }
        if (conflictingFields.length > 0) {
          notes.push("冲突：" + conflictingFields.join("、"));
        }
        if (missingFields.length > 0) {
          notes.push("待确认：" + missingFields.join("、"));
        }
        sourceScopeSuggestionBox.textContent = notes.length > 0
          ? notes.join(" · ")
          : (suggestion.recommendedAction || "当前建议值可直接作为资料归属初稿。");
      }

      function applySourceScopeSuggestion(suggestion, options = {}) {
        if (!suggestion || typeof suggestion !== "object") {
          return;
        }
        const overwriteEmptyOnly = options.overwriteEmptyOnly !== false;
        const mapping = [
          [sourceScopeTenantInput, suggestion.tenantId],
          [sourceScopeProjectInput, suggestion.projectId],
          [sourceScopeDomainInput, suggestion.domainId],
          [sourceScopeCollectionInput, suggestion.collectionId],
          [sourceScopeSourceSetInput, suggestion.sourceSetId]
        ];
        for (const [input, value] of mapping) {
          if (!input || !normalizeText(value)) {
            continue;
          }
          if (overwriteEmptyOnly && normalizeText(input.value)) {
            continue;
          }
          input.value = value;
        }
        updateComposerSelectionSummary();
      }

      function buildScopeSuggestionPayload() {
        const sourceConfig = parseSourceRootByMode({ required: false });
        return {
          ...sourceConfig,
          attachedDocuments: state.attachedDocuments.map((item) => ({
            name: item.name,
            sizeLabel: item.sizeLabel,
            type: item.type,
            size: item.size,
            lastModified: item.lastModified,
            contentBase64: item.contentBase64
          })),
          sourceOptions: buildSourceOptionsPayload()
        };
      }

      async function requestSourceScopeSuggestion(options = {}) {
        const silent = options.silent === true;
        const autoApply = options.autoApply !== false;
        const hasAttachedDocuments = countItems(state.attachedDocuments) > 0;
        const hasSourceRoot = normalizeText(sourceRootInput?.value).length > 0;
        if (!hasAttachedDocuments && !hasSourceRoot) {
          state.scopeSuggestion = null;
          renderSourceScopeSuggestion();
          return null;
        }

        const result = await requestJson(SCOPE_SUGGESTION_ENDPOINT, buildScopeSuggestionPayload());
        state.scopeSuggestion = result;
        if (autoApply) {
          applySourceScopeSuggestion(result.suggestedScope || {}, {
            overwriteEmptyOnly: true
          });
        }
        renderSourceScopeSuggestion();
        if (!silent) {
          setStatus(result.recommendedAction || "资料归属建议已更新。", false);
        }
        return result;
      }

      function scheduleSourceScopeSuggestion() {
        if (state.sourceScopeSuggestTimer) {
          clearTimeout(state.sourceScopeSuggestTimer);
        }
        state.sourceScopeSuggestTimer = setTimeout(async () => {
          try {
            await requestSourceScopeSuggestion({
              silent: true,
              autoApply: true
            });
          } catch (error) {
            state.scopeSuggestion = null;
            renderSourceScopeSuggestion();
          } finally {
            state.sourceScopeSuggestTimer = null;
          }
        }, 240);
      }

      function syncGoalSelection(button) {
        goalChoiceButtons.forEach((item) => {
          item.classList.toggle("active", item === button);
        });
        businessGoalInput.value = button ? (button.dataset.goalValue || "") : "";
        updateComposerSelectionSummary();
      }

      function syncConstraintSelection() {
        const values = constraintChoiceButtons
          .filter((button) => button.classList.contains("active"))
          .map((button) => button.dataset.constraintValue)
          .filter(Boolean);
        businessConstraintsInput.value = values.join("；");
        updateComposerSelectionSummary();
      }

      function syncSourceSelection(button) {
        sourceChoiceButtons.forEach((item) => {
          item.classList.toggle("active", item === button);
        });
        sourceModeSelect.value = button?.dataset.sourceChoice || "local_directory";
        if (sourceModeSelect.value === "webpage") {
          state.forceSourceEntryVisible = true;
        }
        updateSourceEntryVisibility();
        updateComposerSelectionSummary();
      }

      function syncLlmModeSelection(button) {
        llmModeButtons.forEach((item) => {
          item.classList.toggle("active", item === button);
        });
        if (button?.dataset.llmMode !== "custom") {
          state.forceLlmAdvancedVisible = false;
        }
        updateLlmBindingVisibility();
        updateComposerSelectionSummary();
      }

      function syncLlmThinkingSelection(button) {
        llmThinkingButtons.forEach((item) => {
          item.classList.toggle("active", item === button);
        });
        updateComposerSelectionSummary();
      }

      function updateSourceEntryVisibility() {
        if (!sourceRootField || !sourceRootInput) {
          return;
        }
        const isWebpageMode = sourceModeSelect.value === "webpage";
        const hasValue = normalizeText(sourceRootInput.value).length > 0;
        const shouldShow = isWebpageMode || state.forceSourceEntryVisible || hasValue;
        sourceRootField.hidden = !shouldShow;
        sourceRootField.style.display = shouldShow ? "grid" : "none";

        if (sourceEntryToggle) {
          sourceEntryToggle.hidden = isWebpageMode;
          sourceEntryToggle.style.display = isWebpageMode ? "none" : "inline-flex";
          sourceEntryToggle.setAttribute("aria-expanded", shouldShow ? "true" : "false");
          sourceEntryToggle.textContent = isWebpageMode
            ? "填写网页 URL"
            : shouldShow
              ? "资料位置"
              : "补充资料位置";
        }

        if (sourceRootFieldLabel) {
          sourceRootFieldLabel.textContent = isWebpageMode ? "网页 URL" : "资料目录或网址";
        }
        if (sourceRootFieldHint) {
          sourceRootFieldHint.textContent = isWebpageMode
            ? ""
            : "";
        }
        sourceRootInput.placeholder = isWebpageMode
          ? "https://example.com/policy\\nhttps://example.com/guide"
          : "/Users/rick/Desktop/工作/pic";
      }

      function updateAdvancedFieldVisibility() {
        if (!resumeOutputField) {
          return;
        }
        resumeOutputField.hidden = state.workMode !== "resume";
      }

      function resetComposerSelections() {
        goalChoiceButtons.forEach((button) => button.classList.remove("active"));
        constraintChoiceButtons.forEach((button) => button.classList.remove("active"));
        llmModeButtons.forEach((button) => {
          button.classList.toggle("active", button.dataset.llmMode === "default");
        });
        llmThinkingButtons.forEach((button) => {
          button.classList.toggle("active", button.dataset.thinkingChoice === DEFAULT_LLM_BINDING.thinkingType);
        });
        businessGoalInput.value = "";
        businessConstraintsInput.value = "";
        hermesExtraInstructionsInput.value = "";
        registryRootInput.value = "";
        sourceRootInput.value = "";
        if (llmProviderKindInput) llmProviderKindInput.value = DEFAULT_LLM_BINDING.providerKind;
        if (llmModelInput) llmModelInput.value = DEFAULT_LLM_BINDING.model;
        if (llmProviderBaseUrlInput) llmProviderBaseUrlInput.value = "";
        if (llmProviderApiKeyEnvNameInput) llmProviderApiKeyEnvNameInput.value = "";
        if (sourceScopeTenantInput) sourceScopeTenantInput.value = "";
        if (sourceScopeProjectInput) sourceScopeProjectInput.value = "";
        if (sourceScopeDomainInput) sourceScopeDomainInput.value = "";
        if (sourceScopeCollectionInput) sourceScopeCollectionInput.value = "";
        if (sourceScopeSourceSetInput) sourceScopeSourceSetInput.value = "";
        state.scopeSuggestion = null;
        state.forceSourceEntryVisible = false;
        state.forceLlmAdvancedVisible = false;
        outputDirInput.value = "";
        topKInput.value = "6";
        embeddingEnabledInput.checked = false;
        const defaultSourceButton = sourceChoiceButtons.find((button) => button.dataset.sourceChoice === "local_directory") || null;
        syncSourceSelection(defaultSourceButton);
        updateLlmBindingVisibility();
        setOptionPanel(null);
        updateAdvancedFieldVisibility();
        updateComposerSelectionSummary();
        renderSourceScopeSuggestion();
      }

      function renderAttachedDocuments() {
        if (!docList) {
          return;
        }
        if (!Array.isArray(state.attachedDocuments) || state.attachedDocuments.length === 0) {
          docList.innerHTML = "";
          updateSourceEntryVisibility();
          return;
        }

        docList.innerHTML = state.attachedDocuments.map((item) => (
          '<article class="doc-file-card">' +
            '<div class="doc-file-main">' +
              '<div class="doc-file-head">' +
                '<span class="doc-file-badge">' + escapeHtml(formatDocumentTypeLabel(item)) + '</span>' +
                '<strong class="doc-file-title">' + escapeHtml(item.name) + '</strong>' +
              '</div>' +
              '<p class="doc-file-meta">' + escapeHtml(item.sizeLabel ? item.sizeLabel : "未识别大小") + '</p>' +
            '</div>' +
            '<button class="doc-file-remove" type="button" data-doc-remove="' + escapeHtml(item.id) + '" aria-label="移除文档">×</button>' +
          '</article>'
        )).join("");

        docList.querySelectorAll("[data-doc-remove]").forEach((button) => {
          button.addEventListener("click", () => {
            state.attachedDocuments = state.attachedDocuments.filter((item) => item.id !== button.dataset.docRemove);
            renderAttachedDocuments();
            scheduleSourceScopeSuggestion();
          });
        });

        updateSourceEntryVisibility();
      }

      async function appendFiles(files) {
        const localFiles = Array.from(files || []).filter((file) => file && file.name);
        if (localFiles.length === 0) {
          return;
        }
        const unsupportedFiles = localFiles.filter((file) => !isSupportedWorkbenchFile(file));
        if (unsupportedFiles.length > 0) {
          state.error = "当前工作台上传暂只支持 md、txt、json、csv、html、xml、yml、yaml、docx、pdf 以及 tad.source-scope.json，暂不支持：" + unsupportedFiles.map((file) => file.name).join("、");
          setStatus(state.error, true);
          renderResultStack();
          goToResultsView();
          return;
        }
        state.error = "";
        setStatus("正在读取本地资料…", false);
        const nextItems = await Promise.all(localFiles.map(async (file) => {
          const summary = buildAttachedDocumentSummary(file);
          summary.contentBase64 = await readFileAsBase64(file);
          return summary;
        }));
        if (nextItems.length === 0) {
          return;
        }
        state.attachedDocuments = state.attachedDocuments.concat(nextItems);
        if (sourceModeSelect.value !== "webpage" && !normalizeText(sourceRootInput.value)) {
          state.forceSourceEntryVisible = false;
        }
        renderAttachedDocuments();
        setStatus("已接入 " + String(state.attachedDocuments.length) + " 份本地资料。", false);
        scheduleSourceScopeSuggestion();
      }

      function setActiveView(viewId) {
        state.activeView = viewId;
        [homeView, runView, resultsView, settingsPanel, candidatesPanel, comparePanel].forEach((view) => {
          if (!view) {
            return;
          }
          view.classList.toggle("active", view.id === viewId);
        });
        document.body.classList.toggle("view-home", viewId === "homeView");
        document.body.classList.toggle("view-run", viewId === "runView");
        document.body.classList.toggle("view-results", viewId === "resultsView");
        document.body.classList.toggle("view-candidates", viewId === "candidatesPanel");
        document.body.classList.toggle("view-compare", viewId === "comparePanel");
        document.body.classList.toggle("view-settings", viewId === "settingsPanel");
        if (navHome) navHome.classList.toggle("active", viewId === "homeView");
        if (navCandidates) navCandidates.classList.toggle("active", viewId === "candidatesPanel");
        if (navCompare) navCompare.classList.toggle("active", viewId === "comparePanel");
        if (navSettings) navSettings.classList.toggle("active", viewId === "settingsPanel");
      }

      function toggleScenesDrawer(forceOpen = null) {
        if (!sidebarScenesDrawer || !navQuickScenes) {
          return;
        }
        const willOpen = typeof forceOpen === "boolean"
          ? forceOpen
          : sidebarScenesDrawer.hidden || sidebarScenesDrawer.classList.contains("active") === false;
        sidebarScenesDrawer.hidden = !willOpen;
        sidebarScenesDrawer.setAttribute("aria-hidden", willOpen ? "false" : "true");
        sidebarScenesDrawer.classList.toggle("active", willOpen);
        navQuickScenes.setAttribute("aria-expanded", willOpen ? "true" : "false");
      }

      function updateResultsHeader() {
        if (resultCount) {
          const totalCards = [
            state.dkbMaturityBaseline,
            state.businessKnowledgeBase,
            state.sourceCandidatePool,
            state.semanticGrading,
            state.packPatch,
            state.dpfVnextBlueprint,
            state.dpfVnextAssetGraph,
            state.dpfVnextAssetBundle,
            state.reviewWorkbench,
            state.evidenceWriteback?.evidenceWriteback,
            state.agentTaskResult,
            state.agentOrchestrationResult,
            state.pipelineResult
          ].filter(Boolean).length;
          resultCount.textContent = totalCards > 0 ? ("已生成 " + String(totalCards) + " 个阶段结果") : "还没有结果";
        }
        if (resultsSearchMeta) {
          const sourceRoot = normalizeText(sourceRootInput.value);
          const attachedCount = countItems(state.attachedDocuments);
          const modeLabel = state.workMode === "orchestrate"
            ? "多角色编排"
            : state.workMode === "resume"
              ? "继续编排"
              : "标准建包";
          const inputLabel = attachedCount > 0
            ? ("已接入 " + String(attachedCount) + " 份本地资料" + (sourceRoot ? " · " + sourceRoot : ""))
            : (sourceRoot || "等待输入资料");
          resultsSearchMeta.textContent = modeLabel + " · " + inputLabel;
        }
        if (queryAnalysis) {
          const hasAnyResult = Boolean(
            state.dkbMaturityBaseline
            || state.businessKnowledgeBase
            || state.sourceCandidatePool
            || state.semanticGrading
            || state.packPatch
            || state.reviewWorkbench
            || state.agentOrchestrationResult
          );
          queryAnalysis.style.display = hasAnyResult ? "block" : "none";
          queryAnalysis.innerHTML = hasAnyResult
            ? '<div class="query-inline-card">'
              + '<span class="query-inline-label">本轮执行</span>'
              + '<div class="query-inline-copy"><strong>'
              + escapeHtml(state.workMode === "orchestrate" ? "多角色编排" : state.workMode === "resume" ? "继续编排" : "标准建包")
              + '</strong><br>'
              + escapeHtml(resultsSearchMeta.textContent || "等待输入资料")
              + '</div></div>'
            : "";
        }
        if (resultsSearchInput) {
          resultsSearchInput.value = sourceRootInput.value;
        }
      }

      function buildHistoryItems() {
        return [];
      }

      function renderHistoryContainer() {
        if (!historyContainer) {
          return;
        }
        const items = buildHistoryItems();
        historyContainer.innerHTML = items.map((item) => (
          '<article class="history-item">' +
            '<strong>' + escapeHtml(item.value) + '</strong>' +
            '<p>' + escapeHtml(item.label) + '</p>' +
          '</article>'
        )).join("");
      }

      function getFlatCandidateItems() {
        const pool = state.sourceCandidatePool?.candidatePool || {};
        const items = [
          ...(pool.candidateFacts || []),
          ...(pool.candidateRules || []),
          ...(pool.candidateActionPoints || []),
          ...(pool.candidateConstraints || [])
        ];
        const gradedById = new Map((state.semanticGrading?.semanticGrading?.gradedCandidates || []).map((item) => [item.candidateId, item]));
        return items.map((item) => ({
          ...item,
          semantic: gradedById.get(item.candidateId) || null
        }));
      }

      function openDetailPanel(title, payload) {
        if (!detailPanel || !panelOverlay) {
          return;
        }
        detailPanel.innerHTML = '<div class="detail-panel-body">' +
          '<div class="detail-panel-head">' +
            '<strong>' + escapeHtml(title) + '</strong>' +
            '<button class="btn-ghost" id="closeDetailPanelBtn" type="button">关闭</button>' +
          '</div>' +
          '<pre>' + escapeHtml(JSON.stringify(payload, null, 2)) + '</pre>' +
        '</div>';
        detailPanel.classList.add("active");
        panelOverlay.classList.add("active");
        panelOverlay.hidden = false;
        const closeButton = document.getElementById("closeDetailPanelBtn");
        if (closeButton) {
          closeButton.addEventListener("click", closeDetailPanel);
        }
      }

      function closeDetailPanel() {
        if (!detailPanel || !panelOverlay) {
          return;
        }
        detailPanel.classList.remove("active");
        panelOverlay.classList.remove("active");
        panelOverlay.hidden = true;
      }

      function renderCandidatesPanel() {
        if (!candidatesSummary || !candidatesContainer) {
          return;
        }
        const items = getFlatCandidateItems();
        const reviewCount = items.filter((item) => item.requiresHumanReview).length;
        candidatesSummary.innerHTML = renderMetricRows([
          ["候选总数", String(items.length)],
          ["人工复核", String(reviewCount)],
          ["已分级", String((state.semanticGrading?.semanticGrading?.gradedCandidates || []).length)]
        ]);

        if (candidateCount) {
          candidateCount.style.display = items.length > 0 ? "inline-flex" : "none";
          candidateCount.textContent = String(items.length);
        }

        if (items.length === 0) {
          candidatesContainer.innerHTML = '<section class="result-card"><h2>还没有候选资产</h2><p>先在首页执行标准建包，或者直接生成成熟基线。</p></section>';
          return;
        }

        candidatesContainer.innerHTML = items.map((item, index) => {
          const semantic = item.semantic || {};
          const tag = semantic.pdeClass || item.candidateType || "candidate";
          const note = semantic.reviewLane || item.status || "review_required";
          return '<article class="result-card candidate-card" data-candidate-id="' + escapeHtml(item.candidateId) + '">' +
            '<div class="stage-top">' +
              '<div><strong>#' + String(index + 1) + ' · ' + escapeHtml(item.label || tag) + '</strong><p>' + escapeHtml(tag) + ' · ' + escapeHtml(note) + '</p></div>' +
              '<span class="badge ready">' + escapeHtml(item.authorityLevel || item.trustLevel || "C") + '</span>' +
            '</div>' +
            '<p>' + escapeHtml(item.statement || item.reviewReason || "暂无说明") + '</p>' +
            renderMetricRows([
              ["推荐去向", item.recommendedDestination || semantic.dpfEligibility || "待定"],
              ["证据数", String((item.evidenceIds || []).length)],
              ["来源", item.sourceType || "未知"]
            ]) +
            '<button class="btn-ghost candidate-detail-btn" type="button" data-detail-id="' + escapeHtml(item.candidateId) + '">查看详情</button>' +
          '</article>';
        }).join("");

        candidatesContainer.querySelectorAll(".candidate-detail-btn").forEach((button) => {
          button.addEventListener("click", () => {
            const item = items.find((entry) => entry.candidateId === button.dataset.detailId);
            if (item) {
              openDetailPanel(item.label || item.candidateId, item);
            }
          });
        });
      }

      function updateCompareBadge() {
        if (!compareCount) {
          return;
        }
        const count = state.compareSelection.length;
        compareCount.style.display = count > 0 ? "inline-flex" : "none";
        compareCount.textContent = String(count);
      }

      function buildCompareSelection() {
        return [
          state.dkbMaturityBaseline?.baseline
            ? { id: "maturity", label: "DKB 成熟基线", payload: state.dkbMaturityBaseline.baseline }
            : null,
          state.businessKnowledgeBase?.knowledgeBase
            ? { id: "business_knowledge_base", label: "业务知识库", payload: state.businessKnowledgeBase.knowledgeBase }
            : null,
          state.sourceCandidatePool
            ? { id: "candidate_pool", label: "资料候选池", payload: state.sourceCandidatePool }
            : null,
          state.semanticGrading
            ? { id: "semantic_grading", label: "PDE 语义分级", payload: state.semanticGrading }
            : null,
          state.packPatch
            ? { id: "patch_candidate", label: "DPF 候选编译", payload: state.packPatch }
            : null,
          state.reviewWorkbench
            ? { id: "review_workbench", label: "DPF 审查视图", payload: state.reviewWorkbench }
            : null
        ].filter(Boolean);
      }

      function renderComparePanel() {
        if (!compareContent) {
          return;
        }
        state.compareSelection = buildCompareSelection();
        updateCompareBadge();
        if (state.compareSelection.length === 0) {
          compareContent.innerHTML = '<section class="result-card"><h2>还没有可对比结果</h2><p>先在首页执行一次建包或成熟基线生成。</p></section>';
          return;
        }
        compareContent.innerHTML = '<div class="role-grid">' + state.compareSelection.map((item) => (
          '<article class="result-card">' +
            '<h2>' + escapeHtml(item.label) + '</h2>' +
            renderMetricRows([
              ["schemaVersion", item.payload.schemaVersion || "未知"],
              ["generatedAt", item.payload.generatedAt || "未知"],
              ["拥有字段数", String(Object.keys(item.payload || {}).length)]
            ]) +
            '<button class="btn-ghost compare-detail-btn" type="button" data-compare-id="' + escapeHtml(item.id) + '">查看详情</button>' +
          '</article>'
        )).join("") + '</div>';
        compareContent.querySelectorAll(".compare-detail-btn").forEach((button) => {
          button.addEventListener("click", () => {
            const item = state.compareSelection.find((entry) => entry.id === button.dataset.compareId);
            if (item) {
              openDetailPanel(item.label, item.payload);
            }
          });
        });
      }

      function renderQuickScenes() {
        return;
      }

      async function handleQuickAction(action) {
        toggleScenesDrawer(false);
        if (action === "build") {
          state.workMode = "build";
          document.querySelectorAll("[data-work-mode]").forEach((item) => {
            const isActive = item.dataset.workMode === "build";
            item.classList.toggle("active", isActive);
            item.setAttribute("aria-pressed", isActive ? "true" : "false");
          });
          updateComposerSubmitButton();
          setActiveView("homeView");
          setStatus("已切到标准建包。", false);
          return;
        }
        if (action === "orchestrate") {
          state.workMode = "orchestrate";
          document.querySelectorAll("[data-work-mode]").forEach((item) => {
            const isActive = item.dataset.workMode === "orchestrate";
            item.classList.toggle("active", isActive);
            item.setAttribute("aria-pressed", isActive ? "true" : "false");
          });
          updateComposerSubmitButton();
          setActiveView("homeView");
          setStatus("已切到多角色编排。", false);
          return;
        }
        if (action === "resume") {
          state.workMode = "resume";
          document.querySelectorAll("[data-work-mode]").forEach((item) => {
            const isActive = item.dataset.workMode === "resume";
            item.classList.toggle("active", isActive);
            item.setAttribute("aria-pressed", isActive ? "true" : "false");
          });
          updateComposerSubmitButton();
          setActiveView("homeView");
          setStatus("已切到继续编排。", false);
          return;
        }
        if (action === "maturity") {
          await handleMaturityBaselineSubmit();
        }
      }

      function formatDurationMs(value) {
        if (!Number.isFinite(value) || value < 0) {
          return "未知";
        }
        if (value < 1000) {
          return String(Math.round(value)) + " ms";
        }
        const seconds = value / 1000;
        if (seconds < 60) {
          return seconds.toFixed(seconds >= 10 ? 1 : 2) + " s";
        }
        const minutes = Math.floor(seconds / 60);
        const remainSeconds = Math.round(seconds % 60);
        return String(minutes) + " 分 " + String(remainSeconds) + " 秒";
      }

      function buildDefaultAgentOrchestrationOutputDir() {
        const now = new Date();
        const year = String(now.getFullYear());
        const month = String(now.getMonth() + 1).padStart(2, "0");
        const date = String(now.getDate()).padStart(2, "0");
        const hours = String(now.getHours()).padStart(2, "0");
        const minutes = String(now.getMinutes()).padStart(2, "0");
        const seconds = String(now.getSeconds()).padStart(2, "0");
        return "test-results/hermes-workbench/"
          + year + month + date + "-"
          + hours + minutes + seconds + "-"
          + String(Date.now());
      }

      function ensureAgentOrchestrationOutputDir(options = {}) {
        const existing = normalizeText(outputDirInput?.value);
        if (existing && options.forceNew !== true) {
          state.agentOrchestrationOutputDir = existing;
          return existing;
        }
        const nextOutputDir = buildDefaultAgentOrchestrationOutputDir();
        if (outputDirInput) {
          outputDirInput.value = nextOutputDir;
        }
        state.agentOrchestrationOutputDir = nextOutputDir;
        return nextOutputDir;
      }

      function getActiveAgentOrchestrationOutputDir() {
        return normalizeText(state.agentOrchestrationOutputDir)
          || normalizeText(outputDirInput?.value);
      }

      function stopAgentProgressPolling(options = {}) {
        if (state.agentProgressPollTimer) {
          clearInterval(state.agentProgressPollTimer);
          state.agentProgressPollTimer = null;
        }
        state.agentProgressRequestInFlight = false;
        if (options.keepProgress !== true) {
          state.agentOrchestrationProgress = null;
          state.agentOrchestrationProgressArtifactPath = "";
        }
      }

      async function fetchAgentOrchestrationProgressOnce(options = {}) {
        const outputDir = normalizeText(options.outputDir) || getActiveAgentOrchestrationOutputDir();
        if (!outputDir || state.agentProgressRequestInFlight) {
          return null;
        }
        state.agentProgressRequestInFlight = true;
        try {
          const endpoint = HERMES_ORCHESTRATION_PROGRESS_ENDPOINT + "?outputDir=" + encodeURIComponent(outputDir);
          const result = await requestJson(endpoint, null, "GET");
          state.agentOrchestrationOutputDir = outputDir;
          state.agentOrchestrationProgress = result.progress || null;
          state.agentOrchestrationProgressArtifactPath = result.progressArtifactPath || "";
          return result.progress || null;
        } catch (error) {
          const message = normalizeText(error.message);
          if (message && message !== "orchestration_progress_not_found" && message !== "missing_output_dir") {
            state.agentError = state.agentError || message;
          }
          if (options.raise === true) {
            throw error;
          }
          return null;
        } finally {
          state.agentProgressRequestInFlight = false;
          if (state.activeView === "resultsView") {
            renderStageCards();
            renderResultStack();
          } else if (state.activeView === "runView") {
            renderRunView();
          } else {
            renderOrchestrationLiveSection();
          }
        }
      }

      function delay(ms) {
        return new Promise((resolve) => window.setTimeout(resolve, ms));
      }

      function isTerminalOrchestrationStatus(status) {
        return ["completed", "failed", "blocked_preflight"].includes(normalizeText(status));
      }

      async function waitForAgentOrchestrationTerminal(outputDir) {
        while (true) {
          const progress = await fetchAgentOrchestrationProgressOnce({
            outputDir
          });
          if (isTerminalOrchestrationStatus(progress?.status)) {
            return progress;
          }
          await delay(1500);
        }
      }

      function applyAgentOrchestrationResult(result) {
        state.agentOrchestrationResult = result;
        state.agentOrchestrationProgressArtifactPath = normalizeText(result.progressArtifactPath);
        state.evidenceWriteback = result.stageResults?.evidenceWriteback || null;
        state.pipelineResult = {
          pipelineSummary: result.pipelineSummary || null
        };
        state.businessKnowledgeBase = result.stageResults?.knowledgeBase || state.businessKnowledgeBase;
        state.sourceCandidatePool = result.stageResults?.candidate || state.sourceCandidatePool;
        state.semanticGrading = result.stageResults?.semantic || state.semanticGrading;
        state.packPatch = result.stageResults?.patch || state.packPatch;
        state.dpfVnextBlueprint = result.stageResults?.blueprint || state.dpfVnextBlueprint;
        state.dpfVnextAssetGraph = result.stageResults?.assetGraph || state.dpfVnextAssetGraph;
        state.dpfVnextAssetBundle = result.stageResults?.assetBundle || state.dpfVnextAssetBundle;
      }

      function startAgentProgressPolling(outputDir) {
        const normalizedOutputDir = normalizeText(outputDir);
        if (!normalizedOutputDir) {
          return;
        }
        stopAgentProgressPolling({
          keepProgress: true
        });
        state.agentOrchestrationOutputDir = normalizedOutputDir;
        void fetchAgentOrchestrationProgressOnce({
          outputDir: normalizedOutputDir
        });
        state.agentProgressPollTimer = window.setInterval(() => {
          void fetchAgentOrchestrationProgressOnce({
            outputDir: normalizedOutputDir
          });
        }, 1500);
      }

      function getOrchestrationStageOrder(progressSnapshot = null, orchestrationResult = null) {
        if (Array.isArray(progressSnapshot?.stageOrder) && progressSnapshot.stageOrder.length > 0) {
          return progressSnapshot.stageOrder;
        }
        const resultStageOrder = orchestrationResult?.orchestrationSummary?.stageOrder;
        if (Array.isArray(resultStageOrder) && resultStageOrder.length > 0) {
          return resultStageOrder;
        }
        return Object.keys(orchestrationRoleDefinitions);
      }

      function getOrchestrationStageStatus(progressSnapshot, stageId, stageResult = null) {
        if (stageResult?.finalResponseJson || stageResult?.status === "completed") {
          return {
            tone: "ready",
            label: "已完成"
          };
        }
        if (normalizeText(progressSnapshot?.failedStageId) === stageId || (
          progressSnapshot?.status === "failed" && normalizeText(progressSnapshot?.currentStageId) === stageId
        )) {
          return {
            tone: "error",
            label: "失败"
          };
        }
        if (progressSnapshot?.status === "running" && normalizeText(progressSnapshot?.currentStageId) === stageId) {
          const currentRound = progressSnapshot.currentRound || null;
          return {
            tone: "running",
            label: currentRound?.stageId === stageId && currentRound.roundIndex
              ? "第 " + String(currentRound.roundIndex) + " 轮"
              : "运行中"
          };
        }
        if (progressSnapshot?.status === "blocked_preflight") {
          return {
            tone: "warn",
            label: "待澄清"
          };
        }
        return {
          tone: "idle",
          label: "待执行"
        };
      }

      function getAgentHarnessMonitorHeadline() {
        const progressSnapshot = state.agentOrchestrationProgress;
        if (progressSnapshot?.status === "running") {
          return {
            tone: "running",
            label: "运行中",
            title: "多角色编排正在推进",
            summary: "页面会自动刷新每个 agent 当前跑到哪一段，不需要等全部结束才看结果。"
          };
        }
        if (progressSnapshot?.status === "failed") {
          return {
            tone: "error",
            label: "失败",
            title: "多角色编排在中途停下了",
            summary: normalizeText(progressSnapshot.errorMessage) || normalizeText(state.agentError) || "这轮编排没有跑完。"
          };
        }
        if (progressSnapshot?.status === "blocked_preflight") {
          return {
            tone: "warn",
            label: "待澄清",
            title: "当前资料还不能继续自动推进",
            summary: normalizeText(progressSnapshot.errorMessage) || "资料边界、证据或隔离条件还没满足。"
          };
        }
        if (state.agentBusyTask) {
          return {
            tone: "running",
            label: "运行中",
            title: "Hermes 正在执行",
            summary: "当前任务：" + state.agentBusyTask
          };
        }
        if (state.agentOrchestrationResult) {
          return {
            tone: "ready",
            label: "已完成",
            title: "多角色编排已经完成",
            summary: "每个角色的阶段结果已经整理好了，可以直接看具体判断。"
          };
        }
        if (state.agentError) {
          return {
            tone: "error",
            label: "失败",
            title: "这轮 Hermes 编排没有成功启动",
            summary: state.agentError
          };
        }
        return {
          tone: "idle",
          label: "待开始",
          title: "还没有启动多角色编排",
          summary: "开始编排后，这里会实时显示 agent 角色、当前阶段、完成进度和卡住原因。"
        };
      }

      function getOrchestrationRole(stageId) {
        return orchestrationRoleDefinitions[stageId] || {
          label: stageId || "未知角色",
          note: ""
        };
      }

      function getOrchestrationVerdict(finalRecommendation) {
        return pickFirstReadableValue(finalRecommendation, [
          ["review_verdict"],
          ["final_recommendation", "status"],
          ["status"]
        ]) || "已完成";
      }

      function getOrchestrationNextStep(finalRecommendation, orchestrationStages) {
        const explicitNextStep = pickFirstReadableValue(finalRecommendation, [
          ["final_recommendation", "nextStep"],
          ["nextStep"],
          ["next_step"],
          ["nextAction"],
          ["next_action"],
          ["next_actions"]
        ]);
        if (explicitNextStep) {
          return explicitNextStep;
        }

        const synthesizeStage = orchestrationStages.find((item) => item.stageId === "pack_synthesize");
        return pickFirstReadableValue(synthesizeStage?.finalResponseJson, [
          ["next_actions"],
          ["nextActions"],
          ["approval_gates"]
        ]) || "回到结果页，确认还要不要继续补证据。";
      }

      function getOrchestrationReason(finalRecommendation, orchestrationStages) {
        const releaseBlockerCount = countItems(finalRecommendation?.release_blockers);
        if (releaseBlockerCount > 0) {
          return "当前还有 " + String(releaseBlockerCount) + " 个发布阻断项，所以不能直接进入正式发布。";
        }

        const disagreementCount = countItems(finalRecommendation?.disagreement_points);
        if (disagreementCount > 0) {
          return "当前还有 " + String(disagreementCount) + " 个分歧点，建议先人工确认边界。";
        }

        const synthesizeStage = orchestrationStages.find((item) => item.stageId === "pack_synthesize");
        const unresolvedCount = countItems(synthesizeStage?.finalResponseJson?.unresolved_items);
        if (unresolvedCount > 0) {
          return "当前还有 " + String(unresolvedCount) + " 个待处理事项，补齐后再复审会更稳。";
        }

        return "当前所有角色都已完成，这份结果可以直接拿去做人工审查。";
      }

      function getOrchestrationGovernanceSummary(orchestration = null) {
        const summary = orchestration?.governanceClosedLoop?.summary || {};
        const zoneSummary = orchestration?.governanceClosedLoop?.governanceResolutionZone?.resolutionSummary || {};
        const semanticSummary = orchestration?.governanceClosedLoop?.postReviewSemantic?.gradingSummary || {};
        const evidenceWritebackSummary = orchestration?.evidenceWriteback?.evidenceWriteback?.candidateTaskQueueSummary
          || orchestration?.evidenceWriteback?.candidateTaskQueueSummary
          || {};
        return {
          candidateResolutionCount: Number(summary.candidateResolutionCount ?? zoneSummary.candidateResolutionCount ?? 0),
          verifiedCandidateCount: Number(summary.verifiedCandidateCount ?? zoneSummary.verifiedCandidateCount ?? 0),
          verifiedWithPublicEvidenceCandidateCount: Number(zoneSummary.verifiedWithPublicEvidenceCandidateCount ?? 0),
          partiallyVerifiedCandidateCount: Number(zoneSummary.partiallyVerifiedCandidateCount ?? 0),
          unresolvedGapCandidateCount: Number(summary.unresolvedGapCandidateCount ?? zoneSummary.unresolvedGapCandidateCount ?? 0),
          humanDecisionCandidateCount: Number(zoneSummary.humanDecisionCandidateCount ?? 0),
          finalRecommendationStatus: normalizeText(summary.finalRecommendationStatus || zoneSummary.finalRecommendationStatus) || null,
          refreshedReadyForPdeReviewCount: Number(summary.refreshedReadyForPdeReviewCount ?? semanticSummary.readyForPdeReviewCount ?? 0),
          publicResearchItemCount: Number(evidenceWritebackSummary.publicResearchItemCount ?? 0),
          researchedItemCount: Number(evidenceWritebackSummary.researchedItemCount ?? 0)
        };
      }

      function describeGovernanceCandidateState(candidate = {}) {
        const evidenceResolution = normalizeText(candidate.evidenceResolution);
        const conflictResolution = normalizeText(candidate.conflictResolution);
        if (evidenceResolution === "verified_with_public_evidence") {
          return "已拿到高权威公开补证";
        }
        if (evidenceResolution === "verified") {
          return "已拿到补证结论";
        }
        if (evidenceResolution === "partially_verified") {
          return "已拿到部分公开佐证";
        }
        if (evidenceResolution === "unresolved_gap") {
          return "仍缺关键证据";
        }
        if (conflictResolution === "confirmed_conflict") {
          return "已确认真实冲突";
        }
        if (conflictResolution === "boundary_conflict") {
          return "存在边界冲突";
        }
        if (candidate.requiresHumanDecision === true) {
          return "待人工裁决";
        }
        return "可继续回到 PDE 审查";
      }

      function collectGovernanceCandidateHighlights(orchestration = null, limit = 5) {
        const items = Array.isArray(orchestration?.governanceClosedLoop?.governanceResolutionZone?.candidateResolutionIndex)
          ? orchestration.governanceClosedLoop.governanceResolutionZone.candidateResolutionIndex
          : [];
        const gradedCandidates = Array.isArray(orchestration?.governanceClosedLoop?.postReviewSemantic?.gradedCandidates)
          ? orchestration.governanceClosedLoop.postReviewSemantic.gradedCandidates
          : [];
        const gradedById = new Map(gradedCandidates.map((item) => [normalizeText(item.candidateId), item]));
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
          .slice(0, limit)
          .map((item) => {
            const graded = gradedById.get(normalizeText(item.candidateId)) || null;
            const statement = normalizeText(graded?.statement || graded?.label);
            const externalEvidenceSummary = item.externalEvidenceSummary || {};
            const suffix = [];
            if (externalEvidenceSummary.topAuthorityLevel) {
              suffix.push("最高来源 " + externalEvidenceSummary.topAuthorityLevel);
            }
            if (Number.isFinite(Number(externalEvidenceSummary.findingCount)) && Number(externalEvidenceSummary.findingCount) > 0) {
              suffix.push(String(Number(externalEvidenceSummary.findingCount)) + " 条线索");
            }
            return (statement || item.candidateId || "未命名候选")
              + "：" + describeGovernanceCandidateState(item)
              + (suffix.length > 0 ? "（" + suffix.join("，") + "）" : "");
          });
      }

      function renderGovernanceClosurePreview(orchestration = null) {
        const highlights = collectGovernanceCandidateHighlights(orchestration, 5);
        if (highlights.length === 0) {
          return '<p>这轮还没有形成 candidate 级治理裁决。</p>';
        }
        return '<p>下面这些是这轮最值得优先关注的候选，不需要先钻进原始 JSON 才能判断补证进度。</p>' +
          '<ul class="compact-list">' + highlights.map((item) => (
            '<li>' + escapeHtml(item) + '</li>'
          )).join("") + '</ul>';
      }

      function summarizeOrchestrationStage(stageId, finalResponseJson) {
        if (!finalResponseJson) {
          return "当前轮次还没有返回结果。";
        }

        if (stageId === "evidence_collect") {
          return pickFirstReadableValue(finalResponseJson, [["evidence_summary"]])
            || "已整理证据。";
        }
        if (stageId === "evidence_resolve") {
          return pickFirstReadableValue(finalResponseJson, [["resolution_summary"], ["resolutionSummary"]])
            || "已推进证据核查。";
        }
        if (stageId === "conflict_review") {
          return pickFirstReadableValue(finalResponseJson, [["conflict_summary"]])
            || "已拆分冲突。";
        }
        if (stageId === "pack_synthesize") {
          return pickFirstReadableValue(finalResponseJson, [["pack_summary"]])
            || "已形成初版方案。";
        }
        if (stageId === "cross_review") {
          return pickFirstReadableValue(finalResponseJson, [["review_verdict"]])
            || "已完成复审。";
        }
        return "该角色已输出结果。";
      }

      function getOrchestrationStageNextStep(stageId, finalResponseJson) {
        if (!finalResponseJson) {
          return "等待当前轮次完成。";
        }

        if (stageId === "evidence_collect") {
          return pickFirstReadableValue(finalResponseJson, [
            ["verification_steps"],
            ["dkb_writeback_plan"],
            ["recommended_sources"],
            ["major_uncertainties"]
          ]) || "继续补证据。";
        }
        if (stageId === "evidence_resolve") {
          return pickFirstReadableValue(finalResponseJson, [
            ["followup_actions"],
            ["unresolved_gaps"],
            ["conflict_inputs"],
            ["source_candidates"]
          ]) || "继续推进证据核查。";
        }
        if (stageId === "conflict_review") {
          return pickFirstReadableValue(finalResponseJson, [
            ["arbitration_plan"],
            ["human_decisions_required"],
            ["boundary_conflicts"]
          ]) || "交给人工裁决。";
        }
        if (stageId === "pack_synthesize") {
          return pickFirstReadableValue(finalResponseJson, [
            ["next_actions"],
            ["nextActions"],
            ["approval_gates"],
            ["unresolved_items"]
          ]) || "进入下一轮审查。";
        }
        if (stageId === "cross_review") {
          return pickFirstReadableValue(finalResponseJson, [
            ["final_recommendation", "nextStep"],
            ["missing_evidence"],
            ["release_blockers"]
          ]) || "继续补证据并复审。";
        }
        return "等待人工确认下一步。";
      }

      function summarizeOrchestrationStageMetrics(stageId, stageResult) {
        const finalResponseJson = stageResult?.finalResponseJson || null;
        const model = stageResult?.agentResponse?.model || stageResult?.agentResponse?.profile || "未知";
        const durationLabel = formatDurationMs(stageResult?.durationMs);

        if (!finalResponseJson) {
          return [
            ["状态", "待返回"],
            ["模型", model],
            ["用时", durationLabel],
            ["重点", "等待执行"]
          ];
        }

        if (stageId === "evidence_collect") {
          return [
            ["用时", durationLabel],
            ["证据缺口", String(countItems(finalResponseJson.evidence_gaps))],
            ["建议来源", String(countItems(finalResponseJson.recommended_sources))],
            ["核查动作", String(countItems(finalResponseJson.verification_steps))]
          ];
        }
        if (stageId === "evidence_resolve") {
          return [
            ["用时", durationLabel],
            ["已验证", String(countItems(finalResponseJson.verified_findings))],
            ["未解决", String(countItems(finalResponseJson.unresolved_gaps))],
            ["冲突输入", String(countItems(finalResponseJson.conflict_inputs))]
          ];
        }
        if (stageId === "conflict_review") {
          return [
            ["用时", durationLabel],
            ["确认冲突", String(countItems(finalResponseJson.confirmed_conflicts))],
            ["边界问题", String(countItems(finalResponseJson.boundary_conflicts))],
            ["人工裁决", String(countItems(finalResponseJson.human_decisions_required))]
          ];
        }
        if (stageId === "pack_synthesize") {
          return [
            ["用时", durationLabel],
            ["范围项", String(countItems(finalResponseJson.pack_scope))],
            ["审批点", String(countItems(finalResponseJson.approval_gates))],
            ["待处理项", String(countItems(finalResponseJson.unresolved_items))]
          ];
        }
        if (stageId === "cross_review") {
          return [
            ["用时", durationLabel],
            ["一致点", String(countItems(finalResponseJson.agreement_points))],
            ["分歧点", String(countItems(finalResponseJson.disagreement_points))],
            ["发布阻断", String(countItems(finalResponseJson.release_blockers))]
          ];
        }
        return [
          ["状态", "已完成"],
          ["模型", model],
          ["用时", durationLabel],
          ["字段数", String(Object.keys(finalResponseJson).length)]
        ];
      }

      function summarizeOrchestrationProgressStageMetrics(stageId, stageResult, progressSnapshot) {
        const stageStatus = getOrchestrationStageStatus(progressSnapshot, stageId, stageResult);
        const model = normalizeText(stageResult?.model)
          || normalizeText(stageResult?.profile?.profile_id)
          || normalizeText(stageResult?.profile)
          || "等待执行";
        const finalKeys = Array.isArray(stageResult?.finalKeys) ? stageResult.finalKeys : [];
        return [
          ["状态", stageStatus.label],
          ["模型", model],
          ["轮次", stageResult?.roundCount ? String(stageResult.roundCount) : (stageStatus.tone === "running" ? "进行中" : "未开始")],
          ["用时", formatDurationMs(stageResult?.durationMs)],
          ["返回字段", finalKeys.length > 0 ? finalKeys.slice(0, 3).join("、") : "等待返回"]
        ];
      }

      function renderOrchestrationStagePills(stageOrder, stagesById, progressSnapshot = null) {
        return '<div class="stage-pill-grid">' + stageOrder.map((stageId) => {
          const stage = stagesById.get(stageId);
          const role = getOrchestrationRole(stageId);
          const status = getOrchestrationStageStatus(progressSnapshot, stageId, stage);
          return '<div class="stage-pill">' +
            '<span class="badge ' + status.tone + '">' + escapeHtml(status.label) + '</span>' +
            '<span>' + escapeHtml(role.label + (stage?.durationMs ? " · " + formatDurationMs(stage.durationMs) : "")) + '</span>' +
          '</div>';
        }).join("") + "</div>";
      }

      function renderOrchestrationRoleCards(stageOrder, stagesById) {
        return '<div class="role-grid">' + stageOrder.map((stageId) => {
          const role = getOrchestrationRole(stageId);
          const stage = stagesById.get(stageId) || null;
          const status = stage ? { tone: "ready", label: "已完成" } : { tone: "idle", label: "待返回" };
          const summary = summarizeOrchestrationStage(stageId, stage?.finalResponseJson || null);
          const nextStep = getOrchestrationStageNextStep(stageId, stage?.finalResponseJson || null);

          return '<article class="stage-card">' +
            '<div class="stage-top">' +
              '<div><strong>' + escapeHtml(role.label) + '</strong><p>' + escapeHtml(role.note) + '</p></div>' +
              '<span class="badge ' + status.tone + '">' + escapeHtml(status.label) + '</span>' +
            '</div>' +
            '<p class="role-lead">' + escapeHtml(summary) + '</p>' +
            '<div class="role-next-step"><strong>完成情况</strong>' + escapeHtml(nextStep) + '</div>' +
            renderMetricRows(summarizeOrchestrationStageMetrics(stageId, stage)) +
          '</article>';
        }).join("") + "</div>";
      }

      function renderOrchestrationProgressRoleCards(stageOrder, stagesById, progressSnapshot) {
        return '<div class="role-grid">' + stageOrder.map((stageId) => {
          const role = getOrchestrationRole(stageId);
          const stage = stagesById.get(stageId) || null;
          const status = getOrchestrationStageStatus(progressSnapshot, stageId, stage);
          const summary = stage
            ? "这一角色已经完成当前轮次，系统正在保留它的中间结论。"
            : status.tone === "running"
              ? "当前角色正在执行中，完成后会自动刷新具体判断。"
              : status.tone === "error"
                ? "这一角色所在阶段出错了，先看失败原因。"
                : "还没有轮到这一角色。";
          const nextStep = status.tone === "running"
            ? "当前由 Hermes 执行中，请稍等自动刷新。"
            : status.tone === "error"
              ? (normalizeText(progressSnapshot?.errorMessage) || "先处理失败原因，再继续。")
              : stage
                ? "已经完成当前轮次。"
                : "等待进入当前角色。";

          return '<article class="stage-card">' +
            '<div class="stage-top">' +
              '<div><strong>' + escapeHtml(role.label) + '</strong><p>' + escapeHtml(role.note) + '</p></div>' +
              '<span class="badge ' + status.tone + '">' + escapeHtml(status.label) + '</span>' +
            '</div>' +
            '<p class="role-lead">' + escapeHtml(summary) + '</p>' +
            '<div class="role-next-step"><strong>当前情况</strong>' + escapeHtml(nextStep) + '</div>' +
            renderMetricRows(summarizeOrchestrationProgressStageMetrics(stageId, stage, progressSnapshot)) +
          '</article>';
        }).join("") + "</div>";
      }

      function renderOrchestrationFlowRail(stageOrder, stagesById, progressSnapshot) {
        return '<section class="orchestration-flow-rail">' +
          '<div class="orchestration-flow-head">' +
            '<div>' +
              '<div class="result-summary-kicker">Agent Flow</div>' +
              '<h3>编排轨道</h3>' +
            '</div>' +
            '<span class="section-note">按交接顺序推进</span>' +
          '</div>' +
          '<div class="orchestration-flow-list">' +
            stageOrder.map((stageId, index) => {
              const role = getOrchestrationRole(stageId);
              const stage = stagesById.get(stageId) || null;
              const status = getOrchestrationStageStatus(progressSnapshot, stageId, stage);
              const meta = stage?.durationMs
                ? ("已完成 · " + formatDurationMs(stage.durationMs))
                : status.tone === "running"
                  ? "当前正在执行"
                  : status.tone === "error"
                    ? "当前在这里中断"
                    : "等待上一角色交接";
              return '<article class="orchestration-flow-node">' +
                '<div class="orchestration-flow-node-head">' +
                  '<span class="orchestration-flow-index">' + escapeHtml(String(index + 1).padStart(2, "0")) + '</span>' +
                  '<span class="badge ' + status.tone + '">' + escapeHtml(status.label) + '</span>' +
                '</div>' +
                '<div class="orchestration-flow-node-main">' +
                  '<strong>' + escapeHtml(role.label) + '</strong>' +
                  '<span>' + escapeHtml(role.note || "运行角色") + '</span>' +
                '</div>' +
                '<div class="orchestration-flow-meta">' + escapeHtml(meta) + '</div>' +
              '</article>';
            }).join("") +
          '</div>' +
        '</section>';
      }

      function renderOrchestrationRecentHandoffs(stageOrder, stagesById, progressSnapshot) {
        const items = stageOrder
          .map((stageId, index) => {
            const stage = stagesById.get(stageId) || null;
            const status = getOrchestrationStageStatus(progressSnapshot, stageId, stage);
            if (!stage && status.tone !== "running" && status.tone !== "error") {
              return null;
            }
            const role = getOrchestrationRole(stageId);
            const nextRole = stageOrder[index + 1] ? getOrchestrationRole(stageOrder[index + 1]).label : "结果页";
            const summary = stage
              ? summarizeOrchestrationStage(stageId, stage.finalResponseJson || null)
              : (status.tone === "running"
                ? "当前角色正在整理本轮判断。"
                : "这一段在交接前中断了。");
            return {
              stageId,
              status,
              roleLabel: role.label,
              nextRole,
              summary,
              durationLabel: stage?.durationMs ? formatDurationMs(stage.durationMs) : null
            };
          })
          .filter(Boolean)
          .slice(-3)
          .reverse();

        if (items.length === 0) {
          return '<div class="orchestration-handoff-list">' +
            '<article class="orchestration-handoff-item">' +
              '<strong>最近交接</strong>' +
              '<p>运行开始后，这里会显示最近几个 agent 的交接内容。</p>' +
            '</article>' +
          '</div>';
        }

        return '<div class="orchestration-handoff-list">' + items.map((item) => (
          '<article class="orchestration-handoff-item">' +
            '<div class="orchestration-handoff-row">' +
              '<span class="orchestration-handoff-tag">' + escapeHtml(item.roleLabel) + '</span>' +
              '<span class="badge ' + item.status.tone + '">' + escapeHtml(item.status.label) + '</span>' +
            '</div>' +
            '<strong>交给 ' + escapeHtml(item.nextRole) + '</strong>' +
            '<p>' + escapeHtml(item.summary) + '</p>' +
            '<span>' + escapeHtml(item.durationLabel || (item.status.tone === "running" ? "正在处理" : "等待用时")) + '</span>' +
          '</article>'
        )).join("") + '</div>';
      }

      function renderOrchestrationFocusPanel({
        currentStageId,
        currentRole,
        stagesById,
        progressSnapshot,
        headline,
        outputDir,
        progressPath,
        stageOrder
      } = {}) {
        const stage = currentStageId ? stagesById.get(currentStageId) || null : null;
        const focusSummary = currentStageId
          ? summarizeOrchestrationStage(currentStageId, stage?.finalResponseJson || null)
          : headline.summary;
        const nextStep = currentStageId
          ? getOrchestrationStageNextStep(currentStageId, stage?.finalResponseJson || null)
          : "等待系统进入下一角色。";
        return '<section class="orchestration-focus-card">' +
          '<div class="orchestration-focus-head">' +
            '<div class="orchestration-focus-title">' +
              '<div class="result-summary-kicker">Current Focus</div>' +
              '<h3>' + escapeHtml(currentRole || "等待下一角色") + '</h3>' +
            '</div>' +
            (currentStageId
              ? '<span class="badge ' + getOrchestrationStageStatus(progressSnapshot, currentStageId, stage).tone + '">' +
                  escapeHtml(getOrchestrationStageStatus(progressSnapshot, currentStageId, stage).label) +
                '</span>'
              : "") +
          '</div>' +
          '<p class="orchestration-focus-copy">' + escapeHtml(focusSummary || "当前还没有可展示的阶段摘要。") + '</p>' +
          '<div class="orchestration-focus-grid">' +
            '<div class="orchestration-focus-block">' +
              '<strong>当前判断</strong>' +
              '<p>' + escapeHtml(focusSummary || "等待输出") + '</p>' +
            '</div>' +
            '<div class="orchestration-focus-block">' +
              '<strong>下一步交接</strong>' +
              '<p>' + escapeHtml(nextStep || "等待下一轮") + '</p>' +
            '</div>' +
          '</div>' +
          '<div class="orchestration-focus-strip">' +
            '<div class="orchestration-focus-note"><strong>当前阶段 ID</strong><p>' + escapeHtml(currentStageId || "waiting") + '</p></div>' +
            '<div class="orchestration-focus-note"><strong>输出目录</strong><p>' + escapeHtml(outputDir || "未生成") + '</p></div>' +
            '<div class="orchestration-focus-note"><strong>进度文件</strong><p>' + escapeHtml(progressPath || "等待写入") + '</p></div>' +
          '</div>' +
          '<div class="orchestration-focus-block">' +
            '<strong>最近交接</strong>' +
            renderOrchestrationRecentHandoffs(stageOrder || [], stagesById, progressSnapshot) +
          '</div>' +
        '</section>';
      }

      function renderOrchestrationLiveSection() {
        if (!orchestrationLiveSection || !orchestrationLiveContainer) {
          return;
        }

        const progressSnapshot = state.agentOrchestrationProgress;
        const orchestrationResult = state.agentOrchestrationResult;
        const stageOrder = getOrchestrationStageOrder(progressSnapshot, orchestrationResult);
        const completedStages = orchestrationResult?.stageResults?.orchestration
          || progressSnapshot?.executionSummary?.stageTimeline
          || [];
        const stagesById = new Map(completedStages.map((item) => [item.stageId, item]));
        const headline = getAgentHarnessMonitorHeadline();
        const currentStageId = normalizeText(progressSnapshot?.currentStageId)
          || stageOrder.find((stageId) => !stagesById.has(stageId))
          || null;
        const currentRole = currentStageId ? getOrchestrationRole(currentStageId).label : "等待中";
        const executionSummary = progressSnapshot?.executionSummary
          || orchestrationResult?.orchestrationSummary?.executionSummary
          || null;
        const pipelineSummary = progressSnapshot?.pipelineSummary
          || orchestrationResult?.pipelineSummary
          || null;
        const trustSnapshot = pipelineSummary?.currentTrustSnapshot
          || orchestrationResult?.orchestrationSummary?.pipelineCurrentTrustSnapshot
          || null;
        const evidenceSummary = progressSnapshot?.evidenceWritebackSummary
          || orchestrationResult?.evidenceWriteback?.writebackSummary
          || null;
        const governanceSummary = getOrchestrationGovernanceSummary(orchestrationResult);
        const governanceHighlights = collectGovernanceCandidateHighlights(orchestrationResult, 4);
        const hasContext = Boolean(
          progressSnapshot
          || orchestrationResult
          || state.agentBusyTask
          || state.agentError
          || getActiveAgentOrchestrationOutputDir()
        );

        if (!hasContext) {
          orchestrationLiveSection.hidden = false;
          orchestrationLiveContainer.innerHTML = '<div class="orchestration-placeholder">' +
            '<strong>多角色编排还没开始</strong>' +
            '<p>开始编排后，这里会持续显示当前角色、进度、补证据数量、冲突状态和失败原因。</p>' +
          '</div>';
          return;
        }

        const trustedSignals = collectReadableItems(trustSnapshot?.trustedSignals || [], 4);
        const openRisks = collectReadableItems(trustSnapshot?.openRisks || [], 4);
        const outputDir = getActiveAgentOrchestrationOutputDir();
        const progressPath = normalizeText(state.agentOrchestrationProgressArtifactPath)
          || normalizeText(orchestrationResult?.progressArtifactPath);

        orchestrationLiveSection.hidden = false;
        orchestrationLiveContainer.innerHTML = '<div class="orchestration-console">' +
          '<section class="orchestration-status-card">' +
            '<div class="orchestration-status-head">' +
              '<div class="orchestration-status-title">' +
                '<div class="result-summary-kicker">Trusted Orchestration</div>' +
                '<h2>' + escapeHtml(headline.title) + '</h2>' +
              '</div>' +
              '<span class="badge ' + headline.tone + '">' + escapeHtml(headline.label) + '</span>' +
            '</div>' +
            '<p class="orchestration-status-copy">' + escapeHtml(headline.summary) + '</p>' +
            '<div class="orchestration-metrics">' +
              '<article class="orchestration-metric-card"><strong>' + escapeHtml(currentRole) + '</strong><span>当前角色</span></article>' +
              '<article class="orchestration-metric-card"><strong>' + escapeHtml(String(executionSummary?.completedStageCount ?? completedStages.length) + " / " + String(stageOrder.length || completedStages.length || 0)) + '</strong><span>完成阶段</span></article>' +
              '<article class="orchestration-metric-card"><strong>' + escapeHtml(formatDurationMs(executionSummary?.totalDurationMs)) + '</strong><span>累计耗时</span></article>' +
              '<article class="orchestration-metric-card"><strong>' + escapeHtml(String(evidenceSummary?.candidateTaskQueueCount ?? evidenceSummary?.itemCount ?? 0)) + '</strong><span>待推进任务</span></article>' +
              '<article class="orchestration-metric-card"><strong>' + escapeHtml(String(governanceSummary.verifiedCandidateCount || 0)) + '</strong><span>已验证候选</span></article>' +
              '<article class="orchestration-metric-card"><strong>' + escapeHtml(String(governanceSummary.unresolvedGapCandidateCount || 0)) + '</strong><span>仍缺证据</span></article>' +
              '<article class="orchestration-metric-card"><strong>' + escapeHtml(String(governanceSummary.humanDecisionCandidateCount || 0)) + '</strong><span>待人工裁决</span></article>' +
              '<article class="orchestration-metric-card"><strong>' + escapeHtml(String(countItems(trustSnapshot?.openRisks))) + '</strong><span>开放风险</span></article>' +
            '</div>' +
            renderOrchestrationStagePills(stageOrder, stagesById, progressSnapshot) +
          '</section>' +
          '<div class="orchestration-console-grid">' +
            renderOrchestrationFlowRail(stageOrder, stagesById, progressSnapshot) +
            '<div class="orchestration-console-main">' +
              renderOrchestrationFocusPanel({
                currentStageId,
                currentRole,
                stagesById,
                progressSnapshot,
                headline,
                outputDir,
                progressPath,
                stageOrder
              }) +
              '<div class="orchestration-signal-grid">' +
                '<section class="orchestration-signal-card">' +
                  '<h3>当前可信信号</h3>' +
                  '<p>' + escapeHtml(trustedSignals.length > 0 ? "这些信号说明系统已经确认了哪些部分。" : "当前还没有稳定信号。") + '</p>' +
                  renderResultList(trustedSignals) +
                '</section>' +
                '<section class="orchestration-signal-card">' +
                  '<h3>当前风险与阻断</h3>' +
                  '<p>' + escapeHtml(openRisks.length > 0 ? "这些问题是 agent 还在继续处理或需要人工介入的地方。" : "当前没有明显阻断。") + '</p>' +
                  renderResultList(openRisks) +
                '</section>' +
                '<section class="orchestration-signal-card">' +
                  '<h3>治理闭环状态</h3>' +
                  '<p>' + escapeHtml(governanceSummary.candidateResolutionCount > 0
                    ? "这里直接显示补证、冲突和人工裁决推进到了什么程度。"
                    : "当前还没有形成治理闭环摘要。") + '</p>' +
                  renderResultList([
                    governanceSummary.candidateResolutionCount > 0 ? "治理候选：" + String(governanceSummary.candidateResolutionCount) + " 条" : "",
                    governanceSummary.verifiedWithPublicEvidenceCandidateCount > 0 ? "高权威补证：" + String(governanceSummary.verifiedWithPublicEvidenceCandidateCount) + " 条" : "",
                    governanceSummary.partiallyVerifiedCandidateCount > 0 ? "部分补证：" + String(governanceSummary.partiallyVerifiedCandidateCount) + " 条" : "",
                    governanceSummary.unresolvedGapCandidateCount > 0 ? "仍缺证据：" + String(governanceSummary.unresolvedGapCandidateCount) + " 条" : "",
                    governanceSummary.refreshedReadyForPdeReviewCount > 0 ? "可回到 PDE：" + String(governanceSummary.refreshedReadyForPdeReviewCount) + " 条" : "",
                    governanceSummary.publicResearchItemCount > 0 ? "补证推进率：" + String(governanceSummary.researchedItemCount) + " / " + String(governanceSummary.publicResearchItemCount) : ""
                  ].filter(Boolean)) +
                '</section>' +
              '</div>' +
              (governanceHighlights.length > 0
                ? '<section class="orchestration-role-board">' +
                    '<div class="orchestration-focus-head">' +
                      '<div class="orchestration-focus-title">' +
                        '<div class="result-summary-kicker">Governance Focus</div>' +
                        '<h3>重点候选</h3>' +
                      '</div>' +
                      '<span class="section-note">直接看补证状态</span>' +
                    '</div>' +
                    renderResultList(governanceHighlights) +
                  '</section>'
                : '') +
              '<section class="orchestration-role-board">' +
                '<div class="orchestration-focus-head">' +
                  '<div class="orchestration-focus-title">' +
                    '<div class="result-summary-kicker">Role Board</div>' +
                    '<h3>角色交接面板</h3>' +
                  '</div>' +
                  '<span class="section-note">每个 agent 的当前状态</span>' +
                '</div>' +
                (orchestrationResult
                  ? renderOrchestrationRoleCards(stageOrder, stagesById)
                  : renderOrchestrationProgressRoleCards(stageOrder, stagesById, progressSnapshot || null)) +
              '</section>' +
            '</div>' +
          '</div>' +
        '</div>';
      }

      function buildBasePayload() {
        const sourceConfig = parseSourceRootByMode();
        const payload = {
          ...sourceConfig,
          attachedDocuments: state.attachedDocuments.map((item) => ({
            name: item.name,
            sizeLabel: item.sizeLabel,
            type: item.type,
            size: item.size,
            lastModified: item.lastModified,
            contentBase64: item.contentBase64
          })),
          topK: readOptionalNumber(topKInput.value) || 6,
          embedding: {
            enabled: Boolean(embeddingEnabledInput.checked)
          }
        };
        const sourceOptions = buildSourceOptionsPayload();

        const registryRoot = registryRootInput.value.trim();
        const outputDir = outputDirInput.value.trim();

        if (registryRoot) {
          payload.registryRoot = registryRoot;
        }
        if (outputDir) {
          payload.outputDir = outputDir;
        }
        if (Object.keys(sourceOptions).length > 0) {
          payload.sourceOptions = sourceOptions;
        }

        return payload;
      }

      async function requestJson(endpoint, payload, method = "POST") {
        const response = await fetch(endpoint, {
          method,
          headers: {
            "content-type": "application/json"
          },
          body: method === "GET" ? undefined : JSON.stringify(payload || {})
        });
        const text = await response.text();
        const body = text ? JSON.parse(text) : null;
        if (!response.ok) {
          const detail = Array.isArray(body?.details) ? body.details.join("；") : body?.error || "请求失败";
          throw new Error(detail);
        }
        return body;
      }

      function describeStageStatus(stageId) {
        const stageIndex = stageDefinitions.findIndex((stage) => stage.id === stageId);
        const hasStageResult = (
          (stageId === "candidate" && Boolean(state.sourceCandidatePool))
          || (stageId === "grading" && Boolean(state.semanticGrading))
          || (stageId === "patch" && Boolean(state.packPatch))
          || (stageId === "review" && Boolean(state.reviewWorkbench))
        );
        const lastResolvedStageIndex = stageDefinitions.reduce((resolvedIndex, stage, index) => {
          if (stage.id === "candidate" && state.sourceCandidatePool) {
            return index;
          }
          if (stage.id === "grading" && state.semanticGrading) {
            return index;
          }
          if (stage.id === "patch" && state.packPatch) {
            return index;
          }
          if (stage.id === "review" && state.reviewWorkbench) {
            return index;
          }
          return resolvedIndex;
        }, -1);

        if (hasStageResult) {
          return { tone: "ready", label: "已完成" };
        }
        if (state.busyStage === stageId || state.busyStage === "pipeline") {
          return { tone: "running", label: "运行中" };
        }
        if (state.error) {
          const failedStageIndex = Math.min(lastResolvedStageIndex + 1, stageDefinitions.length - 1);
          if (stageIndex === failedStageIndex || lastResolvedStageIndex < 0) {
            return { tone: "error", label: "失败" };
          }
        }
        return { tone: "idle", label: "待执行" };
      }

      function summarizeCandidateStage() {
        const result = state.sourceCandidatePool;
        if (!result) {
          return [
            ["候选源", "待执行"],
            ["人工复核", "待执行"],
            ["证据摘要", "待执行"]
          ];
        }

        return [
          ["候选源", String(result.candidateSummary?.totalCandidates || result.candidateSummary?.total || 0)],
          ["人工复核", String(result.reviewRequiredCount || 0)],
          ["证据摘要", escapeHtml(result.sourceSummary?.headline || result.candidateSummary?.headline || "已生成")]
        ];
      }

      function summarizeGradingStage() {
        const result = state.semanticGrading;
        if (!result) {
          return [
            ["语义项", "待执行"],
            ["冲突", "待执行"],
            ["证据缺口", "待执行"]
          ];
        }

        return [
          ["语义项", String(result.gradingSummary?.totalCandidates || result.gradingSummary?.gradedCount || 0)],
          ["冲突", String((result.conflictFindings || []).length)],
          ["证据缺口", String((result.evidenceGaps || []).length)]
        ];
      }

      function summarizePatchStage() {
        const result = state.packPatch;
        if (!result) {
          return [
            ["Patch 项", "待执行"],
            ["目标区域", "待执行"],
            ["策略来源", "待执行"]
          ];
        }

        return [
          ["Patch 项", String((result.candidateChanges || []).length)],
          ["目标区域", String((result.targetPackAreaSuggestions || []).length)],
          ["策略来源", result.patchCandidate?.sourceBuildStrategyRef?.schemaVersion || "未知"]
        ];
      }

      function summarizeReviewStage() {
        const result = state.reviewWorkbench;
        if (!result) {
          return [
            ["审查标题", "待执行"],
            ["动作分组", "待执行"],
            ["优先队列", "待执行"]
          ];
        }

        return [
          ["审查标题", escapeHtml(result.headline?.title || result.headline?.label || "已生成")],
          ["动作分组", String((result.actionGroups || []).length)],
          ["优先队列", String((result.priorityQueue || []).length)]
        ];
      }

      function summarizeBlueprintMetrics() {
        const result = state.dpfVnextBlueprint;
        if (!result) {
          return [
            ["编译状态", "待执行"],
            ["绑定位", "待执行"],
            ["交付面", "待执行"]
          ];
        }

        return [
          ["编译状态", result.compilationGate?.status || "未知"],
          ["绑定位", String((result.bindingSlots || []).length)],
          ["交付面", String((result.deliverySurfaces || []).length)]
        ];
      }

      function summarizeAssetGraphMetrics() {
        const result = state.dpfVnextAssetGraph;
        if (!result) {
          return [
            ["节点数", "待执行"],
            ["边数", "待执行"],
            ["未匹配绑定面", "待执行"]
          ];
        }

        return [
          ["节点数", String(result.graphSummary?.nodeCount || 0)],
          ["边数", String(result.graphSummary?.edgeCount || 0)],
          ["未匹配绑定面", String(result.graphSummary?.unmatchedBindingSurfaceCount || 0)]
        ];
      }

      function summarizeAssetBundleMetrics() {
        const result = state.dpfVnextAssetBundle;
        if (!result) {
          return [
            ["资产条目", "待执行"],
            ["绑定条目", "待执行"],
            ["开放绑定位", "待执行"]
          ];
        }

        return [
          ["资产条目", String((result.assetBundleCandidate?.manifest?.assetEntries || []).length)],
          ["绑定条目", String((result.assetBundleCandidate?.manifest?.bindingEntries || []).length)],
          ["开放绑定位", String((result.assetBundleCandidate?.reviewChecklist?.openBindings || []).length)]
        ];
      }

      function summarizeEvidenceWritebackMetrics() {
        const artifact = state.evidenceWriteback?.evidenceWriteback || null;
        if (!artifact) {
          return [
            ["回写任务", "待执行"],
            ["证据缺口", "待执行"],
            ["核查步骤", "待执行"]
          ];
        }

        const writebackItems = Array.isArray(artifact.writebackItems) ? artifact.writebackItems : [];
        return [
          ["回写任务", String(artifact.writebackSummary?.itemCount || writebackItems.length || 0)],
          ["证据缺口", String(artifact.writebackSummary?.evidenceGapCount || 0)],
          ["核查步骤", String(artifact.writebackSummary?.verificationStepCount || 0)],
          ["建议来源", String(artifact.writebackSummary?.recommendedSourceCount || 0)]
        ];
      }

      function renderEvidenceWritebackPreview(artifact) {
        const items = Array.isArray(artifact?.writebackItems) ? artifact.writebackItems.slice(0, 5) : [];
        if (items.length === 0) {
          return '<p>这轮还没有展开出可执行的证据任务。</p>';
        }
        return '<p>系统已经把证据补充建议展开成下面这些候选任务，后面可以继续接自动补证据链，而不是只停在统计数字。</p>' +
          '<ul class="compact-list">' + items.map((item) => (
            '<li><strong>' + escapeHtml(item.title || item.itemType || "未命名任务") + '</strong>' +
            (normalizeText(item.summary) ? '：' + escapeHtml(item.summary) : '') + '</li>'
          )).join("") + '</ul>';
      }

      function renderMetricRows(items) {
        return '<div class="metric-list">' + items.map(([label, value]) => (
          '<div class="metric-row"><span>' + escapeHtml(label) + '</span><span>' + escapeHtml(value) + '</span></div>'
        )).join("") + "</div>";
      }

      function pickReadableItemLabel(item) {
        if (item == null) {
          return "";
        }
        if (typeof item === "string") {
          return item.trim();
        }
        if (typeof item !== "object") {
          return "";
        }
        return pickFirstReadableValue(item, [
          ["title"],
          ["label"],
          ["summary"],
          ["description"],
          ["reason"],
          ["candidateName"],
          ["candidateId"],
          ["name"]
        ]);
      }

      function collectReadableItems(items, limit = 3) {
        if (!Array.isArray(items)) {
          return [];
        }
        return items
          .map((item) => pickReadableItemLabel(item))
          .filter(Boolean)
          .slice(0, limit);
      }

      function renderResultList(items) {
        const normalized = items.filter(Boolean);
        if (normalized.length === 0) {
          return "";
        }
        return '<ul class="result-list">' + normalized.map((item) => (
          '<li>' + escapeHtml(item) + '</li>'
        )).join("") + "</ul>";
      }

      function renderResultCard(options = {}) {
        const summary = normalizeText(options.summary) || "已生成当前阶段结果。";
        const highlights = Array.isArray(options.highlights) ? options.highlights.filter(Boolean) : [];
        const metrics = Array.isArray(options.metrics) ? options.metrics : [];
        const detailsPayload = options.detailsPayload ?? null;
        const detailsTitle = normalizeText(options.detailsTitle) || "技术详情";
        const extraSections = Array.isArray(options.extraSections) ? options.extraSections.filter(Boolean).join("") : "";
        return '<section class="result-card' + (options.summaryCard ? ' result-summary-card' : '') + '">' +
          (options.eyebrow ? '<div class="result-summary-kicker">' + escapeHtml(options.eyebrow) + '</div>' : '') +
          '<h2>' + escapeHtml(options.title || "结果") + '</h2>' +
          '<p class="result-summary-copy">' + escapeHtml(summary) + '</p>' +
          (metrics.length > 0 ? renderMetricRows(metrics) : "") +
          renderResultList(highlights) +
          extraSections +
          (detailsPayload !== null
            ? '<details><summary>' + escapeHtml(detailsTitle) + '</summary><pre>' + escapeHtml(JSON.stringify(detailsPayload, null, 2)) + '</pre></details>'
            : "") +
        '</section>';
      }

      function renderResultCluster(options = {}) {
        const cards = Array.isArray(options.cards) ? options.cards.filter(Boolean) : [];
        if (cards.length === 0) {
          return "";
        }
        return '<section class="result-cluster frontchain-cluster">' +
          '<div class="section-head">' +
            '<div class="result-cluster-main">' +
              '<strong>' + escapeHtml(options.title || "结果分组") + '</strong>' +
              (options.summary
                ? '<p class="result-cluster-lead">' + escapeHtml(options.summary) + '</p>'
                : "") +
            '</div>' +
            (options.note
              ? '<span class="result-cluster-note">' + escapeHtml(options.note) + '</span>'
              : "") +
          '</div>' +
          '<div class="result-card-grid">' + cards.join("") + '</div>' +
        '</section>';
      }

      function summarizeOutcomeStatus() {
        if (state.error) {
          return {
            statusLabel: "执行失败",
            title: "这轮建包被中断了",
            summary: state.error,
            nextStep: "先看报错原因，修正输入或服务配置后再重新开始。"
          };
        }
        if (state.agentOrchestrationProgress?.status === "failed") {
          return {
            statusLabel: "编排失败",
            title: "多角色编排在中途停下了",
            summary: normalizeText(state.agentOrchestrationProgress.errorMessage)
              || normalizeText(state.agentError)
              || "这轮编排没有完成。",
            nextStep: "先看运行画布里卡住的角色和失败原因，再决定是继续编排还是重新开始。"
          };
        }
        if (state.agentOrchestrationProgress?.status === "running" || state.agentBusyTask) {
          const currentStageId = normalizeText(state.agentOrchestrationProgress?.currentStageId);
          return {
            statusLabel: "编排进行中",
            title: "多角色编排正在运行",
            summary: currentStageId
              ? ("当前正在执行 " + getOrchestrationRole(currentStageId).label + "。")
              : "系统已经开始编排，运行画布会持续刷新当前进度。",
            nextStep: "先直接看上面的 Agent 运行画布，不需要等最终结果。"
          };
        }
        if (state.agentOrchestrationProgress?.status === "blocked_preflight") {
          return {
            statusLabel: "待澄清",
            title: "资料还不满足继续自动推进的条件",
            summary: normalizeText(state.agentOrchestrationProgress.errorMessage) || "资料边界、证据或隔离条件还有缺口。",
            nextStep: "先看运行画布里的风险与阻断，再补资料或调整范围。"
          };
        }
        if (state.agentError) {
          return {
            statusLabel: "编排失败",
            title: "Hermes 编排没有成功启动",
            summary: state.agentError,
            nextStep: "先看 Hermes 状态和运行画布，再决定是否重试。"
          };
        }
        if (state.agentOrchestrationResult) {
          const orchestration = state.agentOrchestrationResult;
          const finalRecommendation = orchestration.orchestrationSummary?.finalRecommendation || null;
          return {
            statusLabel: getOrchestrationVerdict(finalRecommendation),
            title: "多角色编排已完成",
            summary: getOrchestrationReason(finalRecommendation, orchestration.stageResults?.orchestration || []),
            nextStep: getOrchestrationNextStep(finalRecommendation, orchestration.stageResults?.orchestration || [])
          };
        }
        if (state.reviewWorkbench) {
          return {
            statusLabel: "可进入人工审查",
            title: "DPF 审查视图已准备好",
            summary: state.reviewWorkbench.headline?.title || state.reviewWorkbench.headline?.label || "系统已经整理出当前阶段的审查重点。",
            nextStep: "先看审查重点，再决定要不要继续补证据或改规则。"
          };
        }
        if (state.packPatch) {
          return {
            statusLabel: "DPF 候选已形成",
            title: "DPF 候选编译已经生成",
            summary: "这轮已经形成可审查的候选变更，下一步主要看 DPF 审查视图给出的审批、风险和验证计划。",
            nextStep: "继续查看 DPA 蓝图装配、DPA 关系装配和 DPF 审查视图。"
          };
        }
        if (state.semanticGrading) {
          const conflictCount = (state.semanticGrading.conflictFindings || []).length;
          const gapCount = (state.semanticGrading.evidenceGaps || []).length;
          return {
            statusLabel: "PDE 分级已完成",
            title: "PDE 语义分级已经跑完",
            summary: conflictCount > 0 || gapCount > 0
              ? "当前已经找出需要继续判断的冲突和证据缺口。"
              : "当前候选语义没有明显冲突，可以继续进入 DPF 候选编译。",
            nextStep: conflictCount > 0 || gapCount > 0 ? "先处理冲突和证据缺口。": "继续生成 DPF 候选编译结果。"
          };
        }
        if (state.businessKnowledgeBase) {
          return {
            statusLabel: state.businessKnowledgeBase.isolationBoundary?.isolated ? "资料已隔离" : "资料待隔离",
            title: "业务知识库已经形成",
            summary: state.businessKnowledgeBase.isolationBoundary?.isolated
              ? "这批资料的归属与隔离范围已经明确，可以继续进入后续建包判断。"
              : "系统已经形成业务知识库，但这批资料的归属或混域问题还需要先处理。",
            nextStep: state.businessKnowledgeBase.isolationBoundary?.isolated
              ? "继续看 PDE 语义分级和 DPF 候选编译。"
              : "先处理资料归属、混域或缺失范围信息。"
          };
        }
        if (state.sourceCandidatePool) {
          return {
            statusLabel: "资料已拆解",
            title: "资料已经拆成候选",
            summary: state.sourceCandidatePool.sourceSummary?.headline || state.sourceCandidatePool.candidateSummary?.headline || "系统已经从资料中拆出第一轮候选内容。",
            nextStep: "继续做 PDE 语义分级，确认哪些候选能进入 DPF 阶段。"
          };
        }
        if (state.dkbMaturityBaseline) {
          return {
            statusLabel: state.dkbMaturityBaseline.summary?.maturityLabel || "已生成成熟基线",
            title: "知识底座已经评估",
            summary: state.dkbMaturityBaseline.baseline?.summary?.maturityLabel || "系统已经判断当前资料是否足够支撑后续建包。",
            nextStep: "根据成熟度缺口决定是继续补资料，还是直接进入建包。"
          };
        }
        return {
          statusLabel: "待开始",
          title: "还没有结果",
          summary: "先把资料接进来，再开始建包。",
          nextStep: "上传本地资料，或填写资料目录。"
        };
      }

      function renderOutcomeSummaryCard() {
        const outcome = summarizeOutcomeStatus();
        const inputSummary = normalizeText(sourceRootInput.value) || (state.attachedDocuments.length > 0
          ? "已接入 " + String(state.attachedDocuments.length) + " 份本地资料"
          : "等待输入资料");
        return '<section class="result-card result-summary-card">' +
          '<div class="result-summary-head">' +
            '<div class="result-summary-title">' +
              '<div class="result-summary-kicker">当前判断</div>' +
              '<h2>' + escapeHtml(outcome.title) + '</h2>' +
            '</div>' +
            '<span class="result-status-badge">' + escapeHtml(outcome.statusLabel) + '</span>' +
          '</div>' +
          '<p class="result-summary-copy">' + escapeHtml(outcome.summary) + '</p>' +
          '<div class="result-summary-grid">' +
            '<article class="result-summary-panel"><strong>下一步</strong><p>' + escapeHtml(outcome.nextStep) + '</p></article>' +
            '<article class="result-summary-panel"><strong>当前输入</strong><p>' + escapeHtml(inputSummary) + '</p></article>' +
          '</div>' +
        '</section>';
      }

      function formatAttachedDocumentNames(limit = 3) {
        const names = (state.attachedDocuments || [])
          .map((item) => normalizeText(item.name))
          .filter(Boolean);
        if (names.length === 0) {
          return "";
        }
        const visible = names.slice(0, limit);
        return visible.join("、") + (names.length > limit ? " 等 " + String(names.length) + " 份" : "");
      }

      function renderInputSourceCard() {
        const attachedCount = countItems(state.attachedDocuments);
        const sourceRoot = normalizeText(sourceRootInput.value);
        const documentItems = (state.attachedDocuments || []).slice(0, 4);
        const sourceOptions = buildSourceOptionsPayload();
        const scopeSummary = [
          sourceOptions.tenantId,
          sourceOptions.projectId,
          sourceOptions.domainId
        ].filter(Boolean).join(" / ");
        const inputSummary = attachedCount > 0
          ? "这轮已经接入本地资料，可以直接建包，不需要再让用户猜系统到底读了什么。"
          : sourceRoot
            ? "这轮将从资料目录或网页地址读取内容。"
            : "当前还没有新的输入资料。";
        const highlights = [];
        if (attachedCount > 0) {
          highlights.push("已接入：" + formatAttachedDocumentNames());
        }
        if (sourceRoot) {
          highlights.push("补充来源：" + sourceRoot);
        }
        if (scopeSummary) {
          highlights.push("资料归属：" + scopeSummary);
        }

        return renderResultCard({
          eyebrow: "本轮输入",
          title: "资料已经接进来了",
          summary: inputSummary,
          metrics: [
            ["本地文件", attachedCount > 0 ? String(attachedCount) + " 份" : "未上传"],
            ["目录或网页", sourceRoot || "未填写"],
            ["资料来源类型", sourceModeSelect.value === "webpage" ? "网页列表" : "本地目录"],
            ["资料归属", scopeSummary || "未填写"],
            ["检索上限", String(readOptionalNumber(topKInput.value) || 6)]
          ],
          highlights,
          extraSections: documentItems.length > 0
            ? [
              '<div class="result-doc-grid">' + documentItems.map((item) => (
                '<article class="result-doc-item">' +
                  '<strong>' + escapeHtml(item.name || "未命名资料") + '</strong>' +
                  '<p>' + escapeHtml(formatDocumentTypeLabel(item) + (item.sizeLabel ? " · " + item.sizeLabel : "")) + '</p>' +
                '</article>'
              )).join("") + '</div>'
            ]
            : []
        });
      }

      function extractAgentPreviewSummary(result) {
        const parsedJson = result?.finalResponseJson || null;
        const structuredText = pickFirstReadableValue(parsedJson, [
          ["summary"],
          ["reason"],
          ["title"],
          ["headline"],
          ["label"],
          ["overview"]
        ]);
        if (structuredText) {
          return structuredText;
        }
        const text = normalizeText(result?.agentResponse?.finalResponse || "");
        return text.split(/\\r?\\n+/u).map((item) => item.trim()).find(Boolean) || "";
      }

      function renderStageCards() {
        const html = stageDefinitions.map((stage) => {
          const status = describeStageStatus(stage.id);
          const metrics = stage.id === "candidate"
            ? summarizeCandidateStage()
            : stage.id === "grading"
              ? summarizeGradingStage()
              : stage.id === "patch"
                ? summarizePatchStage()
                : summarizeReviewStage();

          return '<article class="stage-card">' +
            '<div class="stage-top">' +
              '<div><strong>' + escapeHtml(stage.label) + '</strong><p>' + escapeHtml(stage.note) + '</p></div>' +
              '<span class="badge ' + status.tone + '">' + escapeHtml(status.label) + '</span>' +
            '</div>' +
            '<div class="stage-meta">' + renderMetricRows(metrics) + '</div>' +
          '</article>';
        }).join("");
        if (stageGrid) {
          stageGrid.innerHTML = html;
        }
        if (runStageGrid) {
          runStageGrid.innerHTML = html;
        }
        renderHistoryContainer();
      }

      function renderRunView() {
        if (runStatusInput) {
          const attachedCount = countItems(state.attachedDocuments);
          const sourceRoot = normalizeText(sourceRootInput?.value);
          runStatusInput.value = attachedCount > 0
            ? ("已接入 " + String(attachedCount) + " 份资料" + (sourceRoot ? " · " + sourceRoot : ""))
            : (sourceRoot || "等待输入资料");
        }
        if (runViewTitle) {
          runViewTitle.textContent = state.agentBusyTask
            ? "可信编排控制台"
            : state.busyStage
              ? "可信建包控制台"
              : state.agentOrchestrationResult || state.pipelineResult
                ? "可信运行控制台"
                : "可信编排控制台";
        }
        if (runViewMeta) {
          const modeLabel = state.workMode === "orchestrate"
            ? "多角色编排"
            : state.workMode === "resume"
              ? "继续编排"
              : "标准建包";
          const phaseLabel = state.agentOrchestrationProgress?.currentStageId
            ? ("当前角色：" + getOrchestrationRole(state.agentOrchestrationProgress.currentStageId).label)
            : state.busyStage
              ? ("当前阶段：" + state.busyStage)
              : (state.agentOrchestrationProgress?.status === "failed"
                ? "当前状态：失败"
                : (state.agentOrchestrationResult || state.pipelineResult ? "当前状态：已完成" : "当前状态：等待"));
          runViewMeta.textContent = modeLabel + " · " + phaseLabel + " · 面向企业可信建包";
        }
        if (runViewStatusBar) {
          const statusMessage = normalizeText(statusBox?.textContent);
          const shouldShow = Boolean(statusMessage) && statusMessage !== "待开始";
          runViewStatusBar.style.display = shouldShow ? "block" : "none";
          runViewStatusBar.innerHTML = shouldShow
            ? ('<div class="query-inline-card"><span class="query-inline-label">运行提示</span><div class="query-inline-copy"><strong>'
              + escapeHtml(statusMessage)
              + "</strong></div></div>")
            : "";
        }
        if (openResultsFromRunBtn) {
          const canOpenResults = !state.busyStage && !state.agentBusyTask && Boolean(
            state.error
            || state.agentError
            || state.pipelineResult
            || state.agentOrchestrationResult
            || state.reviewWorkbench
            || state.packPatch
            || state.semanticGrading
            || state.sourceCandidatePool
          );
          openResultsFromRunBtn.disabled = !canOpenResults;
        }
        renderStageCards();
        renderOrchestrationLiveSection();
      }

      function renderOverview() {
        const overview = state.overview;
        if (!overview) {
          capabilityList.innerHTML = '<div class="capability-item"><strong>总览尚未加载</strong><p>稍后会自动重试。</p></div>';
          metaList.innerHTML = "";
          boundaryList.innerHTML = "";
          return;
        }

        capabilityList.innerHTML = (overview.capabilities || []).map((item) => (
          '<article class="capability-item">' +
            '<strong>' + escapeHtml(item.label) + '</strong>' +
            '<p><span class="meta-label">状态</span> ' + escapeHtml(item.status || "unknown") + '</p>' +
            '<p>' + escapeHtml(item.detail || "") + '</p>' +
          '</article>'
        )).join("");

        metaList.innerHTML = [
          ["ResponseContext TTL", overview.runtimeReadiness?.responseContextTtlMs ? String(overview.runtimeReadiness.responseContextTtlMs) + " ms" : "未配置"],
          ["Job Queue Backend", overview.runtimeReadiness?.queueBackend || "未配置"],
          ["Worker Registry Backend", overview.runtimeReadiness?.workerRegistryBackend || "未配置"],
          ["Hermes Sidecar", overview.harness?.status || "未配置"],
          ["Hermes Model", overview.harness?.model || "未配置"]
        ].map(([label, value]) => (
          '<article class="meta-item"><strong>' + escapeHtml(value) + '</strong><p><span class="meta-label">' + escapeHtml(label) + '</span></p></article>'
        )).join("");

        boundaryList.innerHTML = (overview.boundaries || []).map((item) => (
          '<article class="boundary-item"><strong>边界</strong><p>' + escapeHtml(item) + '</p></article>'
        )).join("");
      }

      function renderResultStack() {
        const hasErrorOnly = Boolean(state.error);
        const hasAgentLiveState = Boolean(
          state.agentBusyTask
          || state.agentError
          || state.agentOrchestrationProgress
          || state.agentOrchestrationResult
          || getActiveAgentOrchestrationOutputDir()
        );
        const hasAnyResult = Boolean(
          hasErrorOnly
          || countItems(state.attachedDocuments) > 0
          || normalizeText(sourceRootInput.value)
          || state.dkbMaturityBaseline
          || state.businessKnowledgeBase
          || state.sourceCandidatePool
          || state.semanticGrading
          || state.packPatch
          || state.dpfVnextBlueprint
          || state.dpfVnextAssetGraph
          || state.dpfVnextAssetBundle
          || state.reviewWorkbench
          || state.evidenceWriteback?.evidenceWriteback
          || state.agentTaskResult
          || state.agentOrchestrationResult
          || state.agentOrchestrationProgress
          || state.agentError
          || state.agentBusyTask
          || state.pipelineResult?.pipelineSummary
        );
        const overviewCards = [];
        const dkbCards = [];
        const decisionCards = [];
        const assemblyCards = [];
        const harnessCards = [];
        renderOrchestrationLiveSection();

        if (!hasAnyResult) {
          resultStack.innerHTML = "";
          resultStack.hidden = true;
          if (!hasAgentLiveState && orchestrationLiveSection) {
            orchestrationLiveSection.hidden = true;
          }
          updateResultsHeader();
          renderCandidatesPanel();
          renderComparePanel();
          return;
        }

        overviewCards.push(renderOutcomeSummaryCard());

        if (countItems(state.attachedDocuments) > 0 || normalizeText(sourceRootInput.value)) {
          overviewCards.push(renderInputSourceCard());
        }

        if (state.pipelineResult?.pipelineSummary) {
          const pipelineSummary = state.pipelineResult.pipelineSummary;
          overviewCards.push(renderResultCard({
            eyebrow: "自动建包",
            title: "流水线已经跑完当前阶段",
            summary: (pipelineSummary.completedStageCount || 0) > 0
              ? "DKB、PDE、DPF、DPA 和审查视图已经串起来了，接下来主要看哪里还需要人工判断。"
              : "系统已经开始建包，但还没有形成可用的阶段结果。",
            metrics: [
              ["完成阶段", String(pipelineSummary.completedStageCount || 0)],
              ["资料隔离", pipelineSummary.knowledgeIsolationReady ? "已完成" : "待处理"],
              ["DPA 装配", pipelineSummary.blueprintCompilationStatus || "未知"],
              ["执行模型", pipelineSummary.executionModel || "未执行"]
            ],
            highlights: Object.keys(state.pipelineResult.stageResults || {}).map((stageId) => {
              const labelMap = {
                candidate: "DKB 资料拆解",
                knowledgeBase: "DKB 业务知识库",
                semantic: "PDE 语义分级",
                strategy: "PDE 策略草案",
                patch: "DPF 候选编译",
                review: "DPF 审查视图",
                blueprint: "DPA 蓝图装配",
                assetGraph: "DPA 关系装配",
                assetBundle: "DPA 交付装配",
                agentHarness: "Agent Harness 初版"
              };
              return "已生成：" + (labelMap[stageId] || stageId);
            }).slice(0, 6),
            detailsPayload: state.pipelineResult,
            detailsTitle: "查看自动建包原始结果"
          }));
        }

        if (state.dkbMaturityBaseline?.baseline) {
          const baseline = state.dkbMaturityBaseline.baseline;
          dkbCards.push(renderResultCard({
            eyebrow: "知识底座",
            title: "DKB 成熟基线",
            summary: baseline.summary?.maturityLabel || state.dkbMaturityBaseline.summary?.maturityLabel || "系统已经对当前资料做了成熟度判断。",
            metrics: [
              ["成熟度", state.dkbMaturityBaseline.summary?.maturityLabel || "已生成"],
              ["资料数", String(baseline.sourceLayer?.sourceDocumentCount || 0)],
              ["候选数", String(baseline.productBridge?.candidatePool?.candidateCount || 0)],
              ["开放缺口", String((state.dkbMaturityBaseline.maturityGaps || []).length)]
            ],
            highlights: collectReadableItems(state.dkbMaturityBaseline.maturityGaps || [], 4),
            detailsPayload: state.dkbMaturityBaseline,
            detailsTitle: "查看成熟基线原始结果"
          }));
        }

        if (state.businessKnowledgeBase?.knowledgeBase) {
          const knowledgeBase = state.businessKnowledgeBase.knowledgeBase;
          const knowledgeScope = state.businessKnowledgeBase.knowledgeScope || knowledgeBase.knowledgeScope || {};
          const isolationBoundary = state.businessKnowledgeBase.isolationBoundary || {};
          const isolationIssueCount = Array.isArray(isolationBoundary.isolationIssues)
            ? isolationBoundary.isolationIssues.length
            : 0;
          dkbCards.push(renderResultCard({
            eyebrow: "业务知识库",
            title: isolationBoundary.isolated ? "资料归属已经明确" : "资料归属还需要处理",
            summary: isolationBoundary.isolated
              ? "这批资料已经形成带归属边界的业务知识库，后续 PDE 分级和前置链建包都能直接引用。"
              : "系统已经形成业务知识库，但仍检测到归属缺失或跨域混入，不能直接当成正式企业知识库。",
            metrics: [
              ["企业标识", knowledgeScope.tenantId || "未确定"],
              ["项目标识", knowledgeScope.projectId || "未确定"],
              ["业务域", knowledgeScope.domainId || "未确定"],
              ["隔离状态", isolationBoundary.isolated ? "已完成" : "待处理"],
              ["隔离问题", String(isolationIssueCount)]
            ],
            highlights: isolationBoundary.isolated
              ? [
                  "资料集合：" + (knowledgeScope.collectionId || "未确定"),
                  "资料批次：" + (knowledgeScope.sourceSetId || "未确定")
                ]
              : collectReadableItems(isolationBoundary.isolationIssues || [], 4),
            detailsPayload: state.businessKnowledgeBase,
            detailsTitle: "查看业务知识库原始结果"
          }));
        }

        if (state.sourceCandidatePool) {
          const sourceDocuments = state.sourceCandidatePool.candidatePool?.sourceDocuments || [];
          dkbCards.push(renderResultCard({
            eyebrow: "资料拆解",
            title: "系统已经把资料拆成候选",
            summary: state.sourceCandidatePool.sourceSummary?.headline
              || state.sourceCandidatePool.candidateSummary?.headline
              || "第一轮候选已经整理出来，可以继续看哪些内容能进入 PDE 和 DPF。",
            metrics: [
              ["候选源条数", String(state.sourceCandidatePool.candidateSummary?.totalCandidates || state.sourceCandidatePool.candidateSummary?.total || 0)],
              ["人工复核条数", String(state.sourceCandidatePool.reviewRequiredCount || 0)],
              ["来源文档", String(sourceDocuments.length)],
              ["诊断输出", state.sourceCandidatePool.diagnostics ? "已提供" : "无"]
            ],
            highlights: collectReadableItems(sourceDocuments, 4).length > 0
              ? collectReadableItems(sourceDocuments, 4)
              : collectReadableItems(getFlatCandidateItems(), 4),
            detailsPayload: state.sourceCandidatePool,
            detailsTitle: "查看资料候选原始结果"
          }));
        }

        if (state.semanticGrading) {
          const conflictCount = (state.semanticGrading.conflictFindings || []).length;
          const gapCount = (state.semanticGrading.evidenceGaps || []).length;
          decisionCards.push(renderResultCard({
            eyebrow: "PDE 语义分级",
            title: "PDE 已经把冲突和证据缺口圈出来了",
            summary: conflictCount > 0 || gapCount > 0
              ? "这一步不是失败，而是把需要继续判断的地方提前暴露出来。"
              : "当前候选语义没有明显冲突，可以继续生成 DPF 候选编译结果。",
            metrics: [
              ["冲突数", String(conflictCount)],
              ["证据缺口数", String(gapCount)],
              ["人工复核队列", String((state.semanticGrading.humanReviewQueue || []).length)],
              ["已评分候选", String((state.semanticGrading.semanticGrading?.gradedCandidates || []).length)]
            ],
            highlights: [
              ...collectReadableItems(state.semanticGrading.conflictFindings || [], 3),
              ...collectReadableItems(state.semanticGrading.evidenceGaps || [], 3)
            ].slice(0, 5),
            detailsPayload: state.semanticGrading,
            detailsTitle: "查看 PDE 语义分级原始结果"
          }));
        }

        if (state.packPatch) {
          decisionCards.push(renderResultCard({
            eyebrow: "DPF 候选编译",
            title: "DPF 候选变更已经整理出来了",
            summary: "这一步只负责形成可编译候选，不负责裁决阻断项、审批要求和风险。",
            metrics: [
              ["候选改动", String((state.packPatch.candidateChanges || []).length)],
              ["目标区域", String((state.packPatch.targetPackAreaSuggestions || []).length)],
              ["策略来源", state.packPatch.patchCandidate?.sourceBuildStrategyRef?.schemaVersion || "未知"]
            ],
            highlights: [
              ...collectReadableItems(state.packPatch.candidateChanges || [], 3),
              ...collectReadableItems(state.packPatch.targetPackAreaSuggestions || [], 2)
            ].slice(0, 5),
            detailsPayload: state.packPatch,
            detailsTitle: "查看 DPF 候选编译原始结果"
          }));
        }

        if (state.dpfVnextBlueprint) {
          assemblyCards.push(renderResultCard({
            eyebrow: "DPA 蓝图装配",
            title: "DPA 蓝图已经生成",
            summary: state.dpfVnextBlueprint.compilationGate?.status === "ready"
              ? "结构层已经具备继续审查的基础。"
              : "结构层已经生成，但还需要继续检查绑定和交付面。",
            metrics: summarizeBlueprintMetrics(),
            highlights: [
              ...collectReadableItems(state.dpfVnextBlueprint.bindingSlots || [], 3),
              ...collectReadableItems(state.dpfVnextBlueprint.deliverySurfaces || [], 2)
            ].slice(0, 5),
            detailsPayload: state.dpfVnextBlueprint,
            detailsTitle: "查看 DPA 蓝图装配原始结果"
          }));
        }

        if (state.dpfVnextAssetGraph) {
          assemblyCards.push(renderResultCard({
            eyebrow: "DPA 关系装配",
            title: "DPA 关系装配已经展开",
            summary: "这里看的是资产和绑定位怎么对应，不是运行时执行图。",
            metrics: summarizeAssetGraphMetrics(),
            highlights: collectReadableItems(state.dpfVnextAssetGraph.assetRelations || [], 4),
            detailsPayload: state.dpfVnextAssetGraph,
            detailsTitle: "查看 DPA 关系装配原始结果"
          }));
        }

        if (state.dpfVnextAssetBundle) {
          assemblyCards.push(renderResultCard({
            eyebrow: "DPA 交付装配",
            title: "DPA 交付包已经整理出来",
            summary: "这一步主要确认最终要交给业务方的结构清单是否完整。",
            metrics: summarizeAssetBundleMetrics(),
            highlights: [
              ...collectReadableItems(state.dpfVnextAssetBundle.assetBundleCandidate?.manifest?.assetEntries || [], 3),
              ...collectReadableItems(state.dpfVnextAssetBundle.assetBundleCandidate?.reviewChecklist?.openBindings || [], 2)
            ].slice(0, 5),
            detailsPayload: state.dpfVnextAssetBundle,
            detailsTitle: "查看 DPA 交付装配原始结果"
          }));
        }

        if (state.reviewWorkbench) {
          decisionCards.push(renderResultCard({
            eyebrow: "DPF 审查视图",
            title: "DPF 审查入口已经准备好",
            summary: state.reviewWorkbench.headline?.title
              || state.reviewWorkbench.headline?.label
              || "系统已经把最值得先看的审查项排出来了。",
            metrics: [
              ["动作分组", String((state.reviewWorkbench.actionGroups || []).length)],
              ["优先队列", String((state.reviewWorkbench.priorityQueue || []).length)],
              ["审查分区", String((state.reviewWorkbench.reviewSections || []).length)]
            ],
            highlights: [
              ...collectReadableItems(state.reviewWorkbench.priorityQueue || [], 3),
              ...collectReadableItems(state.reviewWorkbench.actionGroups || [], 2)
            ].slice(0, 5),
            detailsPayload: state.reviewWorkbench,
            detailsTitle: "查看 DPF 审查视图原始结果"
          }));
        }

        if (state.evidenceWriteback?.evidenceWriteback) {
          const artifact = state.evidenceWriteback.evidenceWriteback;
          decisionCards.push(renderResultCard({
            eyebrow: "证据回写",
            title: "补证据任务已经展开",
            summary: "这一步会把证据缺口翻译成后续可继续执行的补证据任务，不该只停在统计数字。",
            metrics: [
              ["资料集", artifact.knowledgeScope?.sourceSetId || "未知"],
              ...summarizeEvidenceWritebackMetrics()
            ],
            highlights: collectReadableItems(artifact.writebackItems || [], 5),
            detailsPayload: state.evidenceWriteback,
            detailsTitle: "查看证据回写原始结果"
          }));
        }

        if (state.agentOrchestrationResult?.governanceClosedLoop) {
          const orchestration = state.agentOrchestrationResult;
          const governanceSummary = getOrchestrationGovernanceSummary(orchestration);
          decisionCards.unshift(renderResultCard({
            eyebrow: "治理闭环",
            title: governanceSummary.unresolvedGapCandidateCount > 0 || governanceSummary.humanDecisionCandidateCount > 0
              ? "补证和裁决已经推进，但还没有完全收敛"
              : "治理闭环已经形成可继续审查的结果",
            summary: governanceSummary.candidateResolutionCount > 0
              ? "这张卡只看 candidate 级治理结果，直接告诉你哪些条目已补到、哪些仍缺证、哪些必须人工裁决。"
              : "当前还没有形成 candidate 级治理结果。",
            metrics: [
              ["治理候选", String(governanceSummary.candidateResolutionCount || 0)],
              ["高权威补证", String(governanceSummary.verifiedWithPublicEvidenceCandidateCount || 0)],
              ["部分补证", String(governanceSummary.partiallyVerifiedCandidateCount || 0)],
              ["仍缺证据", String(governanceSummary.unresolvedGapCandidateCount || 0)],
              ["待人工裁决", String(governanceSummary.humanDecisionCandidateCount || 0)],
              ["可回到 PDE", String(governanceSummary.refreshedReadyForPdeReviewCount || 0)]
            ],
            highlights: collectGovernanceCandidateHighlights(orchestration, 5),
            extraSections: [renderGovernanceClosurePreview(orchestration)],
            detailsPayload: orchestration.governanceClosedLoop,
            detailsTitle: "查看治理闭环原始结果"
          }));
        }

        if (state.agentTaskResult) {
          harnessCards.push(renderResultCard({
            eyebrow: "Agent Harness 初版",
            title: "Agent Harness 已给出第一版方案",
            summary: extractAgentPreviewSummary(state.agentTaskResult) || "Agent Harness 已经输出首轮方案，后面可以继续接多角色编排或人工审查。",
            metrics: [
              ["任务类型", state.agentTaskResult.requestSummary?.label || state.agentTaskResult.requestSummary?.taskType || "未知"],
              ["任务档位", state.agentTaskResult.requestSummary?.profile || "未知"],
              ["模型", state.agentTaskResult.agentResponse?.model || "未知"]
            ],
            detailsPayload: state.agentTaskResult,
            detailsTitle: "查看 Agent Harness 原始结果"
          }));
        }

        if (state.agentOrchestrationResult) {
          const orchestration = state.agentOrchestrationResult;
          const orchestrationStages = orchestration.stageResults?.orchestration || [];
          const finalRecommendation = orchestration.orchestrationSummary?.finalRecommendation || null;
          const executionSummary = orchestration.orchestrationSummary?.executionSummary || null;
          const stageOrder = orchestration.orchestrationSummary?.stageOrder || Object.keys(orchestrationRoleDefinitions);
          const finalStageModel = orchestrationStages[orchestrationStages.length - 1]?.agentResponse?.model || "未知";
          const evidenceWritebackItemCount = orchestration.orchestrationSummary?.evidenceWritebackItemCount
            ?? state.evidenceWriteback?.writebackSummary?.itemCount
            ?? state.evidenceWriteback?.evidenceWriteback?.writebackSummary?.itemCount
            ?? 0;
          const roleHighlights = stageOrder.map((stageId) => {
            const roleLabel = getOrchestrationRole(stageId).label;
            const stageResult = orchestrationStages.find((item) => item.stageId === stageId);
            const summary = pickFirstReadableValue(stageResult, [
              ["stageSummary", "summary"],
              ["summary"],
              ["reason"],
              ["recommendation"],
              ["status"]
            ]) || (stageResult?.error ? "执行失败" : "已完成");
            return roleLabel + "：" + summary;
          }).slice(0, 5);
          harnessCards.unshift(renderResultCard({
            eyebrow: "多角色编排",
            title: "多角色编排已经给出结论",
            summary: getOrchestrationReason(finalRecommendation, orchestrationStages),
            metrics: [
              ["最终结论", getOrchestrationVerdict(finalRecommendation)],
              ["建议下一步", getOrchestrationNextStep(finalRecommendation, orchestrationStages)],
              ["完成角色", String(orchestration.orchestrationSummary?.completedStageCount || orchestrationStages.length || 0) + " / " + String(stageOrder.length)],
              ["证据回写待复核", String(evidenceWritebackItemCount) + " 项"],
              ["治理候选", String(getOrchestrationGovernanceSummary(orchestration).candidateResolutionCount || 0)],
              ["总耗时", formatDurationMs(executionSummary?.totalDurationMs)],
              ["最终复审模型", finalStageModel]
            ],
            highlights: roleHighlights,
            detailsPayload: orchestration,
            detailsTitle: "查看多角色编排原始结果"
          }));
        }

        const sections = [
          renderResultCluster({
            title: "当前结果总览",
            summary: "先看这轮建包到了哪一步，再决定要继续补资料、补证据，还是进入审查。",
            note: "总览",
            cards: overviewCards
          }),
          renderResultCluster({
            title: "DKB 资料与知识",
            summary: "这里确认资料是否被正确拆解、归属是否明确，以及知识底座是否足够支撑后续判断。",
            note: "DKB",
            cards: dkbCards
          }),
          renderResultCluster({
            title: "PDE 与 DPF 判断",
            summary: "这里看冲突、证据缺口、候选编译和审查入口，是前置链最核心的判断区。",
            note: "PDE / DPF",
            cards: decisionCards
          }),
          renderResultCluster({
            title: "DPA 装配结果",
            summary: "这里看蓝图、关系和交付面是否已经形成可供业务接入的结构结果。",
            note: "DPA",
            cards: assemblyCards
          }),
          renderResultCluster({
            title: "Agent Harness 与多角色协作",
            summary: "这里集中展示 LLM 初版结果和多角色编排结论，避免和前置链阶段结果混在一起。",
            note: "Harness",
            cards: harnessCards
          })
        ].filter(Boolean);

        resultStack.hidden = false;
        resultStack.innerHTML = sections.join("");
        updateResultsHeader();
        renderHistoryContainer();
        renderCandidatesPanel();
        renderComparePanel();
        if (state.activeView !== "resultsView") {
          setActiveView("resultsView");
        }
      }

      function setStatus(message, isError) {
        statusBox.textContent = message;
        const shouldHidePassiveStatus = !isError && (
          message === "待开始"
          || message.startsWith("已接入 ")
          || message.startsWith("已切到")
        );
        if (shouldHidePassiveStatus) {
          statusBox.className = "status-box is-idle";
          return;
        }
        statusBox.className = isError ? "status-box error" : "status-box";
      }

      function setAgentHarnessStatus(message, tone) {
        hermesStatusBox.textContent = message;
        hermesStatusBox.className = tone === "error"
          ? "status-box error"
          : tone === "warn"
            ? "status-box warn"
            : "status-box";
      }

      function syncBusyState() {
        const busy = Boolean(state.busyStage || state.agentBusyTask);
        document.querySelectorAll("[data-stage]").forEach((button) => {
          button.disabled = busy;
        });
        document.querySelectorAll("[data-hermes-task]").forEach((button) => {
          button.disabled = busy;
        });
        if (runMaturityBaselineButton) {
          runMaturityBaselineButton.disabled = busy;
        }
        if (runReviewStageButton) {
          runReviewStageButton.disabled = busy;
        }
        if (openPackRuleWorkbenchButton) {
          openPackRuleWorkbenchButton.disabled = busy;
        }
        composerSubmitButton.disabled = busy || (state.workMode === "resume" && !outputDirInput.value.trim());
      }

      function updateComposerSubmitButton() {
        const label = state.workMode === "orchestrate"
          ? "开始编排"
          : state.workMode === "resume"
            ? "继续编排"
            : "开始建包";
        composerSubmitLabel.textContent = label;
        composerSubmitButton.setAttribute("aria-label", label);
      }

      function setBusy(stageId) {
        state.busyStage = stageId;
        syncBusyState();
      }

      function setAgentBusyTask(taskType) {
        state.agentBusyTask = taskType;
        syncBusyState();
      }

      async function runCandidateStage() {
        const payload = buildBasePayload();
        const result = await requestJson(CANDIDATE_ENDPOINT, payload);
        state.sourceCandidatePool = result;
        state.lastCompletedStage = "candidate";
        return result;
      }

      async function runMaturityBaselineStage() {
        const payload = buildBasePayload();
        const result = await requestJson(MATURITY_ENDPOINT, payload);
        state.dkbMaturityBaseline = result;
        state.lastCompletedStage = "maturity";
        return result;
      }

      async function runGradingStage() {
        const payload = buildBasePayload();
        if (state.sourceCandidatePool?.candidatePool) {
          payload.candidatePool = state.sourceCandidatePool.candidatePool;
        }
        const result = await requestJson(GRADING_ENDPOINT, payload);
        state.semanticGrading = result;
        state.lastCompletedStage = "grading";
        return result;
      }

      async function runPatchStage() {
        const payload = buildBasePayload();
        if (state.semanticGrading?.semanticGrading) {
          payload.semanticGrading = state.semanticGrading.semanticGrading;
        } else if (state.sourceCandidatePool?.candidatePool) {
          payload.candidatePool = state.sourceCandidatePool.candidatePool;
        }
        const result = await requestJson(PATCH_ENDPOINT, payload);
        state.packPatch = result;
        state.lastCompletedStage = "patch";
        return result;
      }

      async function runReviewStage() {
        const payload = buildBasePayload();
        if (state.packPatch?.patchCandidate) {
          payload.patchCandidate = state.packPatch.patchCandidate;
        } else if (state.semanticGrading?.semanticGrading) {
          payload.semanticGrading = state.semanticGrading.semanticGrading;
        } else if (state.sourceCandidatePool?.candidatePool) {
          payload.candidatePool = state.sourceCandidatePool.candidatePool;
        }
        const result = await requestJson(REVIEW_ENDPOINT, payload);
        state.reviewWorkbench = result;
        state.lastCompletedStage = "review";
        return result;
      }

      function goToResultsView() {
        setActiveView("resultsView");
        updateResultsHeader();
        renderResultStack();
      }

      function goToRunView() {
        setActiveView("runView");
        renderRunView();
      }

      function buildAgentTaskPayload(taskType) {
        const sourceConfig = parseSourceRootByMode({ required: false });
        const payload = {
          taskType,
          attachedDocuments: state.attachedDocuments.map((item) => ({
            name: item.name,
            sizeLabel: item.sizeLabel,
            type: item.type,
            size: item.size,
            lastModified: item.lastModified,
            contentBase64: item.contentBase64
          })),
          businessGoal: businessGoalInput.value.trim(),
          businessConstraints: businessConstraintsInput.value.trim(),
          extraInstructions: hermesExtraInstructionsInput.value.trim(),
          sourceMode: sourceModeSelect.value,
          sourceRoot: sourceConfig.sourceRoot,
          registryRoot: registryRootInput.value.trim() || null,
          outputDir: outputDirInput.value.trim() || null,
          topK: readOptionalNumber(topKInput.value) || 6,
          sourceCandidatePool: state.sourceCandidatePool,
          semanticGrading: state.semanticGrading,
          packPatch: state.packPatch,
          blueprintCandidate: state.dpfVnextBlueprint,
          assetGraphCandidate: state.dpfVnextAssetGraph,
          assetBundleCandidate: state.dpfVnextAssetBundle,
          reviewWorkbench: state.reviewWorkbench
        };
        const llmBinding = buildLlmBindingPayload();
        if (llmBinding) {
          payload.llmBinding = llmBinding;
        }
        return payload;
      }

      function buildAgentOrchestrationPayload() {
        const payload = buildBasePayload();
        const nextPayload = {
          ...payload,
          businessGoal: businessGoalInput.value.trim(),
          businessConstraints: businessConstraintsInput.value.trim(),
          extraInstructions: hermesExtraInstructionsInput.value.trim(),
          sourceMode: sourceModeSelect.value
        };
        const llmBinding = buildLlmBindingPayload();
        if (llmBinding) {
          nextPayload.llmBinding = llmBinding;
        }
        return nextPayload;
      }

      function buildAgentOrchestrationResumePayload() {
        const outputDir = outputDirInput.value.trim();
        if (!outputDir) {
          throw new Error("请先填写输出目录，才能继续未完成编排。");
        }
        return {
          outputDir
        };
      }

      function renderAgentHarnessState() {
        const harnessState = state.agentHarnessState;
        if (!harnessState?.health) {
          if (state.agentError) {
            setAgentHarnessStatus("Hermes 状态不可用：" + state.agentError, "error");
          } else {
            setAgentHarnessStatus("正在检查 Hermes 状态。", "");
          }
          return;
        }

        if (state.agentBusyTask) {
          setAgentHarnessStatus("Hermes 正在执行：" + state.agentBusyTask + "。", "");
          return;
        }

        const health = harnessState.health;
        if (health.hermesImportReady && health.modelKeyConfigured) {
          setAgentHarnessStatus("Hermes 已就绪，可直接执行自动建包和多角色编排。", "");
          return;
        }

        if (health.hermesImportReady) {
          setAgentHarnessStatus("Hermes 已连通，但当前还不能直接执行，请先检查配置。", "warn");
          return;
        }

        setAgentHarnessStatus("Hermes 尚未就绪，请先检查服务状态。", "warn");
      }

      async function runAgentTask(taskType) {
        state.agentError = "";
        state.agentOrchestrationResult = null;
        stopAgentProgressPolling();
        state.agentOrchestrationOutputDir = "";
        state.evidenceWriteback = null;
        setAgentBusyTask(taskType);
        renderAgentHarnessState();

        try {
          const result = await requestJson(HERMES_RUN_ENDPOINT, buildAgentTaskPayload(taskType));
          state.agentTaskResult = result;
          setStatus("初版方案已生成。", false);
        } catch (error) {
          state.agentError = error.message;
          setStatus("Hermes 任务失败：" + error.message, true);
        } finally {
          setAgentBusyTask(null);
          renderAgentHarnessState();
          renderResultStack();
          goToResultsView();
        }
      }

      async function runAgentOrchestration() {
        state.agentError = "";
        state.agentTaskResult = null;
        state.agentOrchestrationResult = null;
        state.agentOrchestrationProgress = null;
        state.agentOrchestrationProgressArtifactPath = "";
        const outputDir = ensureAgentOrchestrationOutputDir();
        setAgentBusyTask("多角色编排");
        renderAgentHarnessState();
        setStatus("多角色编排已启动，正在持续刷新运行进度。", false);
        startAgentProgressPolling(outputDir);
        goToRunView();

        try {
          const startResult = await requestJson(HERMES_ORCHESTRATION_ENDPOINT, {
            ...buildAgentOrchestrationPayload(),
            outputDir,
            async: true
          });
          state.agentOrchestrationProgressArtifactPath = normalizeText(startResult.progressArtifactPath);
          setStatus("多角色编排已进入后台执行，正在持续刷新运行过程。", false);
          const terminalProgress = await waitForAgentOrchestrationTerminal(outputDir);
          if (terminalProgress?.status === "failed") {
            throw new Error(terminalProgress.errorMessage || "orchestration_failed");
          }
          const result = await requestJson(HERMES_ORCHESTRATION_RESUME_ENDPOINT, {
            outputDir
          });
          applyAgentOrchestrationResult(result);
          setStatus("多角色编排已完成。", false);
        } catch (error) {
          state.agentError = error.message;
          setStatus("多角色编排失败：" + error.message, true);
        } finally {
          await fetchAgentOrchestrationProgressOnce({
            outputDir
          });
          stopAgentProgressPolling({
            keepProgress: true
          });
          setAgentBusyTask(null);
          renderAgentHarnessState();
          renderStageCards();
          renderResultStack();
          renderRunView();
        }
      }

      async function resumeAgentOrchestration() {
        state.agentError = "";
        state.agentTaskResult = null;
        state.agentOrchestrationResult = null;
        state.agentOrchestrationProgress = null;
        state.agentOrchestrationProgressArtifactPath = "";
        const resumePayload = buildAgentOrchestrationResumePayload();
        state.agentOrchestrationOutputDir = resumePayload.outputDir;
        setAgentBusyTask("继续编排");
        renderAgentHarnessState();
        setStatus("正在继续未完成编排，并持续刷新运行进度。", false);
        startAgentProgressPolling(resumePayload.outputDir);
        goToRunView();

        try {
          const startResult = await requestJson(HERMES_ORCHESTRATION_RESUME_ENDPOINT, {
            ...resumePayload,
            async: true
          });
          state.agentOrchestrationProgressArtifactPath = normalizeText(startResult.progressArtifactPath);
          const terminalProgress = await waitForAgentOrchestrationTerminal(resumePayload.outputDir);
          if (terminalProgress?.status === "failed") {
            throw new Error(terminalProgress.errorMessage || "orchestration_failed");
          }
          const result = await requestJson(HERMES_ORCHESTRATION_RESUME_ENDPOINT, resumePayload);
          applyAgentOrchestrationResult(result);
          setStatus("未完成编排已继续。先看最新进度，再决定下一步。", false);
        } catch (error) {
          state.agentError = error.message;
          setStatus("继续编排失败：" + error.message, true);
        } finally {
          await fetchAgentOrchestrationProgressOnce({
            outputDir: resumePayload.outputDir
          });
          stopAgentProgressPolling({
            keepProgress: true
          });
          setAgentBusyTask(null);
          renderAgentHarnessState();
          renderStageCards();
          renderResultStack();
          renderRunView();
        }
      }

      async function runPackBootstrapPipeline() {
        state.error = "";
        state.agentOrchestrationResult = null;
        stopAgentProgressPolling();
        state.agentOrchestrationOutputDir = "";
        state.evidenceWriteback = null;
        setBusy("pipeline");
        setStatus("正在建包。", false);
        renderStageCards();
        renderResultStack();
        goToRunView();

        try {
          const payload = {
            ...buildBasePayload(),
            businessGoal: businessGoalInput.value.trim(),
            businessConstraints: businessConstraintsInput.value.trim(),
            extraInstructions: hermesExtraInstructionsInput.value.trim(),
            sourceMode: sourceModeSelect.value,
            runHermes: true
          };
          const llmBinding = buildLlmBindingPayload();
          if (llmBinding) {
            payload.llmBinding = llmBinding;
          }
          const result = await requestJson(PIPELINE_ENDPOINT, payload);
          state.pipelineResult = result;
          state.businessKnowledgeBase = result.stageResults?.knowledgeBase || null;
          state.sourceCandidatePool = result.stageResults?.candidate || null;
          state.semanticGrading = result.stageResults?.semantic || null;
          state.packPatch = result.stageResults?.patch || null;
          state.reviewWorkbench = result.stageResults?.review || null;
          state.dpfVnextBlueprint = result.stageResults?.blueprint || null;
          state.dpfVnextAssetGraph = result.stageResults?.assetGraph || null;
          state.dpfVnextAssetBundle = result.stageResults?.assetBundle || null;
          state.agentTaskResult = result.stageResults?.agentHarness || null;
          state.lastCompletedStage = "pipeline";
          setStatus("自动建包已完成。", false);
        } catch (error) {
          state.error = error.message;
          setStatus("自动建包失败：" + error.message, true);
        } finally {
          setBusy(null);
          renderStageCards();
          renderResultStack();
          renderRunView();
          loadAgentHarnessState();
        }
      }

      async function handlePrimarySubmit() {
        if (state.workMode === "orchestrate") {
          await runAgentOrchestration();
          return;
        }
        if (state.workMode === "resume") {
          await resumeAgentOrchestration();
          return;
        }
        await runPackBootstrapPipeline();
      }

      async function handleMaturityBaselineSubmit() {
        state.error = "";
        setBusy("maturity");
        setStatus("正在生成 DKB 成熟基线。", false);

        try {
          await runMaturityBaselineStage();
          setStatus("DKB 成熟基线已生成。", false);
        } catch (error) {
          state.error = error.message;
          setStatus("成熟基线生成失败：" + error.message, true);
        } finally {
          setBusy(null);
          renderStageCards();
          renderResultStack();
          goToResultsView();
        }
      }

      async function runStage(stageId) {
        state.error = "";
        setBusy(stageId);
        setStatus("正在执行 " + stageId + " ...", false);
        renderStageCards();

        try {
          if (stageId === "candidate") {
            await runCandidateStage();
            setStatus("候选池已生成，可以继续跑语义分级。", false);
          } else if (stageId === "grading") {
            if (!state.sourceCandidatePool) {
              await runCandidateStage();
            }
            await runGradingStage();
            setStatus("PDE 语义分级已完成，可以继续生成 DPF 候选编译。", false);
          } else if (stageId === "patch") {
            if (!state.semanticGrading) {
              if (!state.sourceCandidatePool) {
                await runCandidateStage();
              }
              await runGradingStage();
            }
            await runPatchStage();
            setStatus("DPF 候选编译已生成，可以继续生成 DPF 审查视图。", false);
          } else if (stageId === "review") {
            if (!state.packPatch) {
              if (!state.semanticGrading) {
                if (!state.sourceCandidatePool) {
                  await runCandidateStage();
                }
                await runGradingStage();
              }
              await runPatchStage();
            }
            await runReviewStage();
            setStatus("DPF 审查视图已生成。你现在可以去治理台或结果页继续看细节。", false);
          } else if (stageId === "all") {
            await runCandidateStage();
            await runGradingStage();
            await runPatchStage();
            await runReviewStage();
            setStatus("全流程已执行完成。", false);
          }
        } catch (error) {
          state.error = error.message;
          setStatus("执行中断：" + error.message, true);
        } finally {
          setBusy(null);
          renderStageCards();
          renderResultStack();
          goToResultsView();
        }
      }

      async function loadOverview() {
        try {
          state.overview = await requestJson(OVERVIEW_ENDPOINT, null, "GET");
          renderOverview();
        } catch (error) {
          setStatus("总览加载失败：" + error.message, true);
        }
      }

      async function loadAgentHarnessState() {
        try {
          state.agentHarnessState = await requestJson(HERMES_STATE_ENDPOINT, null, "GET");
          state.agentError = "";
        } catch (error) {
          state.agentHarnessState = null;
          state.agentError = error.message;
        } finally {
          renderAgentHarnessState();
        }
      }

      document.querySelectorAll("[data-stage]").forEach((button) => {
        button.addEventListener("click", async () => {
          await runStage(button.dataset.stage);
        });
      });

      document.querySelectorAll("[data-hermes-task]").forEach((button) => {
        button.addEventListener("click", async () => {
          await runAgentTask(button.dataset.hermesTask);
        });
      });

      composerSubmitButton.addEventListener("click", async () => {
        await handlePrimarySubmit();
      });

      if (runMaturityBaselineButton) {
        runMaturityBaselineButton.addEventListener("click", async () => {
          await handleMaturityBaselineSubmit();
        });
      }

      outputDirInput.addEventListener("input", () => {
        syncBusyState();
      });

      if (sourceRootInput) {
        sourceRootInput.addEventListener("input", () => {
          updateSourceEntryVisibility();
          syncBusyState();
          scheduleSourceScopeSuggestion();
        });
      }

      [
        sourceScopeTenantInput,
        sourceScopeProjectInput,
        sourceScopeDomainInput,
        sourceScopeCollectionInput,
        sourceScopeSourceSetInput
      ].filter(Boolean).forEach((input) => {
        input.addEventListener("input", () => {
          updateComposerSelectionSummary();
          syncBusyState();
        });
      });

      if (openPackRuleWorkbenchButton) {
        openPackRuleWorkbenchButton.addEventListener("click", () => {
          window.location.href = "/pack-rule-workbench";
        });
      }

      if (addDocBtn && docFileInput) {
        addDocBtn.addEventListener("click", () => {
          docFileInput.click();
        });
      }

      if (sourceScopeSuggestButton) {
        sourceScopeSuggestButton.addEventListener("click", async () => {
          try {
            await requestSourceScopeSuggestion({
              silent: false,
              autoApply: true
            });
          } catch (error) {
            setStatus("资料归属建议失败：" + error.message, true);
          }
        });
      }

      if (docFileInput) {
        docFileInput.addEventListener("change", async () => {
          await appendFiles(docFileInput.files);
          docFileInput.value = "";
        });
      }

      if (docDropzone) {
        ["dragenter", "dragover"].forEach((eventName) => {
          docDropzone.addEventListener(eventName, (event) => {
            event.preventDefault();
            docDropzone.classList.add("is-dragover");
          });
        });

        ["dragleave", "drop"].forEach((eventName) => {
          docDropzone.addEventListener(eventName, (event) => {
            event.preventDefault();
            docDropzone.classList.remove("is-dragover");
          });
        });

        docDropzone.addEventListener("drop", async (event) => {
          await appendFiles(event.dataTransfer?.files || []);
        });
      }

      optionPanelButtons.forEach((button) => {
        button.addEventListener("click", () => {
          const panelId = button.dataset.optionPanelToggle || null;
          setOptionPanel(state.activeOptionPanel === panelId ? null : panelId);
        });
      });

      goalChoiceButtons.forEach((button) => {
        button.addEventListener("click", () => {
          syncGoalSelection(button.classList.contains("active") ? null : button);
        });
      });

      constraintChoiceButtons.forEach((button) => {
        button.addEventListener("click", () => {
          button.classList.toggle("active");
          syncConstraintSelection();
        });
      });

      sourceChoiceButtons.forEach((button) => {
        button.addEventListener("click", () => {
          syncSourceSelection(button);
        });
      });

      llmModeButtons.forEach((button) => {
        button.addEventListener("click", () => {
          syncLlmModeSelection(button);
        });
      });

      llmThinkingButtons.forEach((button) => {
        button.addEventListener("click", () => {
          syncLlmThinkingSelection(button);
        });
      });

      [llmProviderKindInput, llmModelInput, llmProviderBaseUrlInput, llmProviderApiKeyEnvNameInput]
        .filter(Boolean)
        .forEach((input) => {
          input.addEventListener("input", () => {
            updateComposerSelectionSummary();
          });
        });

      if (sourceEntryToggle) {
        sourceEntryToggle.addEventListener("click", () => {
          state.forceSourceEntryVisible = !state.forceSourceEntryVisible;
          updateSourceEntryVisibility();
          if (!sourceRootField.hidden) {
            sourceRootInput.focus();
          }
        });
      }

      if (llmAdvancedToggle) {
        llmAdvancedToggle.addEventListener("click", () => {
          state.forceLlmAdvancedVisible = !state.forceLlmAdvancedVisible;
          updateLlmAdvancedVisibility();
          if (state.forceLlmAdvancedVisible && llmProviderBaseUrlInput) {
            llmProviderBaseUrlInput.focus();
          }
        });
      }

      document.addEventListener("click", (event) => {
        if (!state.activeOptionPanel || !composerOptionShell) {
          return;
        }
        if (composerOptionShell.contains(event.target)) {
          return;
        }
        setOptionPanel(null);
      });

      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && state.activeOptionPanel) {
          setOptionPanel(null);
        }
      });

      document.querySelectorAll("[data-work-mode]").forEach((button) => {
        button.addEventListener("click", () => {
          document.querySelectorAll("[data-work-mode]").forEach((item) => {
            item.classList.toggle("active", item === button);
            item.setAttribute("aria-pressed", item === button ? "true" : "false");
          });

          state.workMode = button.dataset.workMode || "build";
          updateComposerSubmitButton();
          updateAdvancedFieldVisibility();
          syncBusyState();
          if (state.workMode === "orchestrate") {
            setOptionPanel(null);
            setStatus("将按多角色编排方式运行。", false);
          } else if (state.workMode === "resume") {
            setOptionPanel("advanced");
            setStatus("将继续上次未完成的编排。", false);
          } else {
            setOptionPanel(null);
            setStatus("待开始", false);
          }
        });
      });

      document.querySelectorAll("[data-quick-action]").forEach((button) => {
        button.addEventListener("click", async () => {
          await handleQuickAction(button.dataset.quickAction || "build");
        });
      });

      if (document.getElementById("brandHomeBtn")) {
        document.getElementById("brandHomeBtn").addEventListener("click", () => {
          setOptionPanel(null);
          setActiveView("homeView");
          toggleScenesDrawer(false);
        });
      }

      if (document.getElementById("newSearchBtn")) {
        document.getElementById("newSearchBtn").addEventListener("click", () => {
          sourceRootInput.value = "";
          state.attachedDocuments = [];
          state.workMode = "build";
          document.querySelectorAll("[data-work-mode]").forEach((item) => {
            const isActive = item.dataset.workMode === "build";
            item.classList.toggle("active", isActive);
            item.setAttribute("aria-pressed", isActive ? "true" : "false");
          });
          updateComposerSubmitButton();
          resetComposerSelections();
          syncBusyState();
          renderAttachedDocuments();
          updateSourceEntryVisibility();
          setActiveView("homeView");
          toggleScenesDrawer(false);
          setStatus("待开始", false);
        });
      }

      if (navHome) {
        navHome.addEventListener("click", () => {
          setOptionPanel(null);
          setActiveView("homeView");
          toggleScenesDrawer(false);
        });
      }

      if (navCandidates) {
        navCandidates.addEventListener("click", () => {
          renderCandidatesPanel();
          setActiveView("candidatesPanel");
          toggleScenesDrawer(false);
        });
      }

      if (navCompare) {
        navCompare.addEventListener("click", () => {
          renderComparePanel();
          setActiveView("comparePanel");
          toggleScenesDrawer(false);
        });
      }

      if (navSettings) {
        navSettings.addEventListener("click", () => {
          setActiveView("settingsPanel");
          toggleScenesDrawer(false);
        });
      }

      if (navQuickScenes) {
        navQuickScenes.addEventListener("click", () => {
          toggleScenesDrawer();
        });
      }

      if (backToHomeBtn) {
        backToHomeBtn.addEventListener("click", () => {
          setActiveView("homeView");
        });
      }

      if (backFromRunBtn) {
        backFromRunBtn.addEventListener("click", () => {
          setActiveView("homeView");
        });
      }

      if (runComposeBackBtn) {
        runComposeBackBtn.addEventListener("click", () => {
          setActiveView("homeView");
        });
      }

      if (openResultsFromRunBtn) {
        openResultsFromRunBtn.addEventListener("click", () => {
          goToResultsView();
        });
      }

      if (backFromSettings) {
        backFromSettings.addEventListener("click", () => {
          setActiveView("homeView");
        });
      }

      if (backFromCandidates) {
        backFromCandidates.addEventListener("click", () => {
          goToResultsView();
        });
      }

      if (refreshCandidates) {
        refreshCandidates.addEventListener("click", () => {
          renderCandidatesPanel();
        });
      }

      if (backFromCompare) {
        backFromCompare.addEventListener("click", () => {
          goToResultsView();
        });
      }

      if (clearCompare) {
        clearCompare.addEventListener("click", () => {
          state.compareSelection = [];
          updateCompareBadge();
          if (compareContent) {
            compareContent.innerHTML = '<section class="result-card"><h2>对比已清空</h2><p>回到结果页后，系统会根据最新结果重新组织可对比对象。</p></section>';
          }
        });
      }

      if (closeCompare) {
        closeCompare.addEventListener("click", () => {
          goToResultsView();
        });
      }

      if (panelOverlay) {
        panelOverlay.hidden = true;
        panelOverlay.addEventListener("click", () => {
          closeDetailPanel();
        });
      }

      if (composeStackBtn) {
        composeStackBtn.addEventListener("click", () => {
          setActiveView("homeView");
        });
      }

      if (resultsSearchBtn) {
        resultsSearchBtn.addEventListener("click", async () => {
          sourceRootInput.value = resultsSearchInput.value;
          await handlePrimarySubmit();
        });
      }

      if (resultsSearchInput) {
        resultsSearchInput.addEventListener("keydown", async (event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            sourceRootInput.value = resultsSearchInput.value;
            await handlePrimarySubmit();
          }
        });
      }

      updateComposerSubmitButton();
      resetComposerSelections();
      renderQuickScenes();
      renderOverview();
      renderAttachedDocuments();
      renderHistoryContainer();
      renderStageCards();
      renderCandidatesPanel();
      renderComparePanel();
      renderResultStack();
      syncBusyState();
      loadOverview();
      loadAgentHarnessState();
    </script>
  </body>
</html>`;
}

module.exports = {
  renderWorkbenchHomeShell
};
