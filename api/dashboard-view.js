function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderDashboardShell() {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>School Safety / TAD OS 进度看板</title>
    <style>
      :root {
        --bg: #f5efe4;
        --paper: #fffaf2;
        --ink: #18222f;
        --subtle: #5f6b78;
        --line: rgba(24, 34, 47, 0.12);
        --accent: #b54d2f;
        --accent-soft: #fde3d8;
        --ok: #1d6f4f;
        --ok-soft: #ddf5ea;
        --warn: #956100;
        --warn-soft: #fff0c2;
        --info: #295a9b;
        --info-soft: #dcecff;
        --shadow: 0 18px 42px rgba(24, 34, 47, 0.08);
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        font-family: "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", sans-serif;
        background:
          radial-gradient(circle at top left, rgba(181, 77, 47, 0.08), transparent 28%),
          linear-gradient(180deg, #f9f3e9 0%, #f5efe4 48%, #efe7d8 100%);
        color: var(--ink);
      }
      .page {
        width: min(1320px, calc(100vw - 40px));
        margin: 0 auto;
        padding: 28px 0 48px;
      }
      .hero {
        background: linear-gradient(135deg, rgba(255, 250, 242, 0.96), rgba(252, 239, 228, 0.92));
        border: 1px solid var(--line);
        border-radius: 28px;
        padding: 28px;
        box-shadow: var(--shadow);
      }
      .eyebrow {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 6px 12px;
        border-radius: 999px;
        background: var(--accent-soft);
        color: var(--accent);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.08em;
      }
      h1 {
        margin: 16px 0 8px;
        font-size: clamp(32px, 4vw, 52px);
        line-height: 1.05;
      }
      .hero-grid {
        display: grid;
        grid-template-columns: 1.4fr 1fr;
        gap: 20px;
        margin-top: 20px;
      }
      .hero-panel, .panel {
        background: rgba(255, 255, 255, 0.72);
        border: 1px solid var(--line);
        border-radius: 22px;
        padding: 18px;
      }
      .hero-panel h2, .panel h2 {
        margin: 0 0 10px;
        font-size: 18px;
      }
      .focus {
        color: var(--subtle);
        font-size: 15px;
        line-height: 1.6;
      }
      .section {
        margin-top: 22px;
      }
      .section-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 12px;
      }
      .section-head h2 {
        margin: 0;
        font-size: 22px;
      }
      .meta {
        font-size: 13px;
        color: var(--subtle);
      }
      .metrics, .tracks, .cards, .regions, .links, .coverage-grid, .queue-grid, .risk-grid, .pipeline-grid {
        display: grid;
        gap: 14px;
      }
      .tracks {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .coverage-grid {
        grid-template-columns: 1.1fr 1fr;
      }
      .queue-grid, .risk-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
      .pipeline-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .metrics {
        grid-template-columns: repeat(6, minmax(0, 1fr));
      }
      .cards {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
      .regions {
        grid-template-columns: repeat(5, minmax(0, 1fr));
      }
      .metric, .track, .card, .region, .task, .link-card, .coverage-card, .queue-card, .risk-card, .pipeline-card {
        background: var(--paper);
        border: 1px solid var(--line);
        border-radius: 20px;
        padding: 16px;
        box-shadow: var(--shadow);
      }
      .metric .label {
        color: var(--subtle);
        font-size: 12px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
      }
      .metric .value {
        margin-top: 6px;
        font-size: 28px;
        font-weight: 800;
      }
      .metric .desc {
        margin-top: 6px;
        color: var(--subtle);
        font-size: 13px;
        line-height: 1.5;
      }
      .badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 10px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 700;
      }
      .badge.ok { background: var(--ok-soft); color: var(--ok); }
      .badge.warn { background: var(--warn-soft); color: var(--warn); }
      .badge.info { background: var(--info-soft); color: var(--info); }
      .card h3, .region h3, .task h3, .link-card h3, .track h3, .coverage-card h3, .queue-card h3, .risk-card h3, .pipeline-card h3 {
        margin: 10px 0 8px;
        font-size: 18px;
      }
      .card p, .region p, .task p, .link-card p, .track p, .coverage-card p, .queue-card p, .risk-card p, .pipeline-card p {
        margin: 0;
        color: var(--subtle);
        line-height: 1.6;
        font-size: 14px;
      }
      .pipeline-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .pipeline-percent {
        font-size: 22px;
        font-weight: 800;
      }
      .pipeline-meta {
        margin-top: 10px;
        font-size: 13px;
        color: var(--subtle);
      }
      .pipeline-counts {
        margin-top: 12px;
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
      }
      .pipeline-count {
        border: 1px dashed var(--line);
        border-radius: 12px;
        background: rgba(255,255,255,0.72);
        padding: 8px;
      }
      .pipeline-count strong {
        display: block;
        font-size: 18px;
        line-height: 1.1;
      }
      .pipeline-count span {
        display: block;
        margin-top: 3px;
        color: var(--subtle);
        font-size: 12px;
      }
      .track-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .track-percent {
        font-size: 28px;
        font-weight: 800;
        color: var(--ink);
      }
      .track-bar {
        margin-top: 12px;
        width: 100%;
        height: 12px;
        border-radius: 999px;
        background: rgba(24, 34, 47, 0.08);
        overflow: hidden;
      }
      .track-bar-fill {
        height: 100%;
        border-radius: 999px;
        background: linear-gradient(90deg, #d46c4e 0%, #b54d2f 48%, #7e2f1a 100%);
      }
      .track-meta {
        margin-top: 12px;
        padding-top: 12px;
        border-top: 1px dashed var(--line);
      }
      .track-meta strong {
        display: block;
        margin-bottom: 4px;
        font-size: 13px;
        color: var(--ink);
      }
      .coverage-stats {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 12px;
        margin-top: 12px;
      }
      .coverage-stat {
        padding: 12px;
        border-radius: 16px;
        background: rgba(255,255,255,0.72);
        border: 1px solid var(--line);
      }
      .coverage-stat strong {
        display: block;
        font-size: 24px;
      }
      .coverage-stat span {
        display: block;
        margin-top: 4px;
        color: var(--subtle);
        font-size: 13px;
      }
      .layer-list {
        margin: 0;
        padding: 0;
        list-style: none;
        display: grid;
        gap: 12px;
      }
      .layer-row {
        padding: 12px;
        border-radius: 16px;
        border: 1px solid var(--line);
        background: rgba(255,255,255,0.72);
      }
      .layer-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 8px;
      }
      .layer-name {
        font-weight: 700;
      }
      .layer-ratio {
        color: var(--subtle);
        font-size: 13px;
      }
      .mini-bar {
        width: 100%;
        height: 10px;
        border-radius: 999px;
        background: rgba(24, 34, 47, 0.08);
        overflow: hidden;
      }
      .mini-bar-fill {
        height: 100%;
        border-radius: 999px;
        background: linear-gradient(90deg, #2a8f65 0%, #1d6f4f 100%);
      }
      .queue-card .queue-meta, .risk-card .risk-meta {
        margin-top: 10px;
        padding-top: 10px;
        border-top: 1px dashed var(--line);
        font-size: 13px;
        color: var(--subtle);
      }
      .queue-card ul, .risk-card ul {
        margin: 10px 0 0;
        padding-left: 18px;
        color: var(--subtle);
      }
      .queue-card li, .risk-card li {
        margin-bottom: 6px;
      }
      .evidence-list, .guardrail-list, .owner-list, .task-list, .link-list {
        margin: 12px 0 0;
        padding: 0;
        list-style: none;
      }
      .evidence-list li, .guardrail-list li, .owner-list li, .link-list li {
        padding: 8px 0;
        border-top: 1px dashed var(--line);
        font-size: 14px;
        color: var(--subtle);
      }
      .evidence-list li:first-child,
      .guardrail-list li:first-child,
      .owner-list li:first-child,
      .link-list li:first-child {
        border-top: none;
        padding-top: 0;
      }
      .task-list {
        display: grid;
        gap: 12px;
      }
      .task-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 8px;
      }
      .task-id {
        font-weight: 800;
        color: var(--accent);
      }
      .task-owner {
        color: var(--subtle);
        font-size: 13px;
      }
      .layout-two {
        display: grid;
        grid-template-columns: 1.25fr 1fr;
        gap: 16px;
      }
      a {
        color: var(--accent);
        text-decoration: none;
      }
      a:hover {
        text-decoration: underline;
      }
      @media (max-width: 1080px) {
        .hero-grid, .layout-two { grid-template-columns: 1fr; }
        .metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .tracks { grid-template-columns: 1fr; }
        .coverage-grid, .queue-grid, .risk-grid, .pipeline-grid { grid-template-columns: 1fr; }
        .cards { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .regions { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @media (max-width: 720px) {
        .page { width: min(100vw - 24px, 1320px); padding-top: 18px; }
        .hero { padding: 18px; border-radius: 22px; }
        .metrics, .tracks, .cards, .regions, .coverage-grid, .queue-grid, .risk-grid, .pipeline-grid { grid-template-columns: 1fr; }
        .coverage-stats { grid-template-columns: 1fr; }
        .pipeline-counts { grid-template-columns: 1fr 1fr; }
      }
    </style>
  </head>
  <body>
    <div id="app" class="page"></div>
    <script>
      const statusTone = {
        "正式通过": "ok",
        "已冻结": "info",
        "已组装": "info",
        "已接线": "info",
        "已落盘": "ok",
        "运行时估算": "warn",
        "待生成": "warn",
        "fully automatic 四段式已接线": "ok",
        "全国化已进入自动生产线视图": "ok",
        "正式样板": "ok",
        "蓝图已冻结": "info",
        "框架就位": "info",
        "进行中": "warn",
        "接线前收口": "warn",
        "持续收口": "warn",
        "原型已成型": "info"
      };

      function badge(status) {
        const tone = statusTone[status] || "info";
        return '<span class="badge ' + tone + '">' + status + '</span>';
      }

      function renderMetric(metric) {
        return '<div class="metric"><div class="label">' + metric.label + '</div><div class="value">' + metric.value + '</div><div class="desc">' + metric.description + '</div></div>';
      }

      function renderTrack(track) {
        const percent = Math.max(0, Math.min(100, Number(track.percent) || 0));
        return '<article class="track">' +
          '<div class="track-top">' +
            '<div>' + badge(track.status) + '</div>' +
            '<div class="track-percent">' + percent + '%</div>' +
          '</div>' +
          '<h3>' + track.title + '</h3>' +
          '<p>' + track.summary + '</p>' +
          '<div class="track-bar"><div class="track-bar-fill" style="width:' + percent + '%"></div></div>' +
          '<div class="track-meta"><strong>下一里程碑</strong><p>' + track.nextMilestone + '</p></div>' +
        '</article>';
      }

      function renderCoverage(data) {
        return '' +
          '<div class="coverage-grid">' +
            '<article class="coverage-card">' +
              '<h3>区域包验证覆盖</h3>' +
              '<p>先看 verified / planned 的真实结构覆盖，再判断全国化速度是不是健康。</p>' +
              '<div class="coverage-stats">' +
                '<div class="coverage-stat"><strong>' + data.totalPacks + '</strong><span>总包数</span></div>' +
                '<div class="coverage-stat"><strong>' + data.verifiedPacks + '</strong><span>已 verified</span></div>' +
                '<div class="coverage-stat"><strong>' + data.plannedPacks + '</strong><span>仍 planned</span></div>' +
              '</div>' +
            '</article>' +
            '<article class="coverage-card">' +
              '<h3>按层级覆盖</h3>' +
              '<ul class="layer-list">' + data.layers.map(function(layer) {
                return '<li class="layer-row">' +
                  '<div class="layer-head"><span class="layer-name">' + layer.title + '</span><span class="layer-ratio">' + layer.verified + ' / ' + layer.total + '</span></div>' +
                  '<div class="mini-bar"><div class="mini-bar-fill" style="width:' + layer.percent + '%"></div></div>' +
                '</li>';
              }).join('') + '</ul>' +
            '</article>' +
          '</div>';
      }

      function renderPipeline(data) {
        const stages = data.stages || [];
        return '' +
          '<article class="coverage-card">' +
            '<h3>' + data.title + '</h3>' +
            '<p>' + data.summary + '</p>' +
            '<div class="coverage-stats">' +
              '<div class="coverage-stat"><strong>' + data.progressPercent + '%</strong><span>阶段成熟度</span></div>' +
              '<div class="coverage-stat"><strong>' + data.fileBackedStageCount + '</strong><span>已落盘段</span></div>' +
              '<div class="coverage-stat"><strong>' + data.runtimeComputedStageCount + '</strong><span>运行时估算段</span></div>' +
            '</div>' +
          '</article>' +
          '<div class="pipeline-grid">' + stages.map(function(stage) {
            return '<article class="pipeline-card">' +
              '<div class="pipeline-head">' +
                badge(stage.status) +
                '<div class="pipeline-percent">' + (stage.readinessPercent || 0) + '%</div>' +
              '</div>' +
              '<h3>' + stage.title + '</h3>' +
              '<p>' + stage.summary + '</p>' +
              '<div class="pipeline-counts">' +
                '<div class="pipeline-count"><strong>' + (stage.counts.total || 0) + '</strong><span>总量</span></div>' +
                '<div class="pipeline-count"><strong>' + (stage.counts.ready || 0) + '</strong><span>ready</span></div>' +
                '<div class="pipeline-count"><strong>' + (stage.counts.review || 0) + '</strong><span>review</span></div>' +
              '</div>' +
              '<div class="pipeline-meta">分层：省 ' + (stage.counts.province || 0) + ' · 市 ' + (stage.counts.city || 0) + ' · 区 ' + (stage.counts.district || 0) + '</div>' +
              '<div class="pipeline-meta">来源：' + stage.sourceMode + (stage.outputPath ? ' · ' + stage.outputPath : '') + '</div>' +
            '</article>';
          }).join('') + '</div>';
      }

      function renderQueueItem(item) {
        const blockers = item.blockers && item.blockers.length
          ? '<ul>' + item.blockers.map(function(blocker) { return '<li>' + blocker + '</li>'; }).join('') + '</ul>'
          : '<p>当前无阻断。</p>';
        return '<article class="queue-card">' +
          badge(item.priorityTier) +
          '<h3>' + item.displayName + '</h3>' +
          '<p>' + item.layer + ' · demandScore ' + item.demandScore + '</p>' +
          '<div class="queue-meta">下一任务：' + (item.nextTask || '无') + ' · 证据状态：' + item.evidenceStatus + '</div>' +
          blockers +
        '</article>';
      }

      function renderRiskItem(item) {
        return '<article class="risk-card">' +
          badge(item.level) +
          '<h3>' + item.title + '</h3>' +
          '<p>' + item.summary + '</p>' +
          '<div class="risk-meta">当前责任面：' + item.owner + '</div>' +
        '</article>';
      }

      function renderEvidenceItem(item) {
        return '<li><strong>' + item.id + '</strong> · ' + item.owner + ' · ' + item.title + '</li>';
      }

      function renderCard(card) {
        return '<article class="card">' +
          badge(card.status) +
          '<h3>' + card.title + '</h3>' +
          '<p>' + card.summary + '</p>' +
          '<ul class="evidence-list">' + card.evidence.map(renderEvidenceItem).join('') + '</ul>' +
        '</article>';
      }

      function renderRegion(card) {
        return '<article class="region">' +
          badge(card.status) +
          '<h3>' + card.title + '</h3>' +
          '<p>' + card.summary + '</p>' +
          '<ul class="evidence-list">' + card.evidence.map(renderEvidenceItem).join('') + '</ul>' +
        '</article>';
      }

      function renderOwnerItem(item) {
        return '<li><strong>' + item.owner + '</strong> · 已登记任务 ' + item.count + ' 个</li>';
      }

      function renderTask(task) {
        const firstArtifact = task.artifacts[0];
        const link = firstArtifact
          ? '<a href="/dashboard/document?path=' + encodeURIComponent(firstArtifact.relativePath) + '">打开产物</a>'
          : '';
        return '<article class="task">' +
          '<div class="task-head">' +
            '<div><div class="task-id">' + task.id + '</div><div class="task-owner">' + task.owner + ' · ' + task.status + '</div></div>' +
            link +
          '</div>' +
          '<h3>' + task.title + '</h3>' +
          '<p>' + task.summary + '</p>' +
        '</article>';
      }

      function renderLink(item) {
        return '<li><a href="/dashboard/document?path=' + encodeURIComponent(item.relativePath) + '">' + item.label + '</a></li>';
      }

      function renderBoard(data) {
        const app = document.getElementById('app');
        app.innerHTML = '' +
          '<section class="hero">' +
            '<div class="eyebrow">SCHOOL SAFETY / TAD OS</div>' +
            '<h1>进度看板</h1>' +
            '<div class="meta">生成时间：' + data.generatedAt + '</div>' +
            '<div class="hero-grid">' +
              '<div class="hero-panel">' +
                '<h2>当前焦点</h2>' +
                '<div class="focus">' + data.project.currentFocus + '</div>' +
              '</div>' +
              '<div class="hero-panel">' +
                '<h2>团队分布</h2>' +
                '<ul class="owner-list">' + data.ownerBreakdown.map(renderOwnerItem).join('') + '</ul>' +
              '</div>' +
            '</div>' +
          '</section>' +
          '<section class="section">' +
            '<div class="section-head"><h2>战略进度</h2><div class="meta">当前为阶段估算，用于管理判断，不代表正式验收比例</div></div>' +
            '<div class="tracks">' + data.strategicTracks.map(renderTrack).join('') + '</div>' +
          '</section>' +
          '<section class="section">' +
            '<div class="section-head"><h2>自动生产线四段式</h2><div class="meta">candidate queue / asset draft / fact draft / acceptance assist</div></div>' +
            renderPipeline(data.automationPipeline) +
          '</section>' +
          '<section class="section">' +
            '<div class="section-head"><h2>验证覆盖</h2><div class="meta">先看 verified/planned 再判断是不是能继续批量扩</div></div>' +
            renderCoverage(data.coverageSnapshot) +
          '</section>' +
          '<section class="section">' +
            '<div class="section-head"><h2>升级队列</h2><div class="meta">下一批真正要推成 verified 的对象</div></div>' +
            '<div class="queue-grid">' + data.upgradeQueue.map(renderQueueItem).join('') + '</div>' +
          '</section>' +
          '<section class="section">' +
            '<div class="section-head"><h2>阶段风险</h2><div class="meta">这些是当前最该盯住的结构性风险</div></div>' +
            '<div class="risk-grid">' + data.riskCards.map(renderRiskItem).join('') + '</div>' +
          '</section>' +
          '<section class="section">' +
            '<div class="section-head"><h2>全局指标</h2><div class="meta">当前阶段：' + data.project.currentStage + '</div></div>' +
            '<div class="metrics">' + data.summaryMetrics.map(renderMetric).join('') + '</div>' +
          '</section>' +
          '<section class="section">' +
            '<div class="section-head"><h2>模块状态</h2><div class="meta">先看 Pack，再看 Runtime，再看复制验证</div></div>' +
            '<div class="cards">' + data.moduleCards.map(renderCard).join('') + '</div>' +
          '</section>' +
          '<section class="section">' +
            '<div class="section-head"><h2>区域分层</h2><div class="meta">全国底座 → 浙江 → 杭州 → 区县子包</div></div>' +
            '<div class="regions">' + data.regionCards.map(renderRegion).join('') + '</div>' +
          '</section>' +
          '<section class="section layout-two">' +
            '<div class="panel">' +
              '<div class="section-head"><h2>最近任务</h2><div class="meta">最近 10 个已冻结任务</div></div>' +
              '<div class="task-list">' + data.recentTasks.map(renderTask).join('') + '</div>' +
            '</div>' +
            '<div class="panel">' +
              '<div class="section-head"><h2>项目硬规则</h2><div class="meta">Pack / TR 边界持续锁死</div></div>' +
              '<ul class="guardrail-list">' + data.guardrails.map(function(item) { return '<li>' + item + '</li>'; }).join('') + '</ul>' +
            '</div>' +
          '</section>' +
          '<section class="section">' +
            '<div class="section-head"><h2>快速文档入口</h2><div class="meta">点击直接查看项目文档原文</div></div>' +
            '<div class="links"><div class="link-card"><h3>关键产物</h3><ul class="link-list">' + data.quickLinks.map(renderLink).join('') + '</ul></div></div>' +
          '</section>';
      }

      fetch('/api/v0/dashboard')
        .then(function(response) { return response.json(); })
        .then(renderBoard)
        .catch(function(error) {
          document.getElementById('app').innerHTML =
            '<section class="hero"><h1>看板加载失败</h1><div class="focus">' + error.message + '</div></section>';
        });
    </script>
  </body>
</html>`;
}

function renderDocumentPage(documentPayload) {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(documentPayload.relativePath)}</title>
    <style>
      body {
        margin: 0;
        background: #f5efe4;
        color: #18222f;
        font-family: "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", sans-serif;
      }
      .doc-shell {
        width: min(1100px, calc(100vw - 32px));
        margin: 20px auto 40px;
        background: #fffaf2;
        border: 1px solid rgba(24, 34, 47, 0.12);
        border-radius: 22px;
        overflow: hidden;
        box-shadow: 0 18px 42px rgba(24, 34, 47, 0.08);
      }
      .doc-head {
        padding: 18px 20px;
        border-bottom: 1px solid rgba(24, 34, 47, 0.12);
        background: linear-gradient(135deg, #fff8f1, #f5ecdf);
      }
      .doc-head a {
        color: #b54d2f;
        text-decoration: none;
      }
      .doc-head h1 {
        margin: 8px 0 4px;
        font-size: 24px;
      }
      .doc-head p {
        margin: 0;
        color: #5f6b78;
      }
      pre {
        margin: 0;
        padding: 22px;
        white-space: pre-wrap;
        word-break: break-word;
        line-height: 1.6;
        overflow: auto;
        background: #fffdf9;
      }
    </style>
  </head>
  <body>
    <div class="doc-shell">
      <div class="doc-head">
        <a href="/dashboard">返回看板</a>
        <h1>${escapeHtml(documentPayload.relativePath)}</h1>
        <p>${escapeHtml(documentPayload.absolutePath)}</p>
      </div>
      <pre>${escapeHtml(documentPayload.content)}</pre>
    </div>
  </body>
</html>`;
}

module.exports = {
  renderDashboardShell,
  renderDocumentPage
};
