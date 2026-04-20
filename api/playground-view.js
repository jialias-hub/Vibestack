function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderPlaygroundShell() {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>School Safety 测试窗口</title>
    <style>
      :root {
        --bg: #f4efe6;
        --panel: rgba(255, 251, 245, 0.92);
        --panel-strong: #fffaf3;
        --ink: #18222f;
        --subtle: #5e6975;
        --line: rgba(24, 34, 47, 0.12);
        --accent: #b54d2f;
        --accent-dark: #8f371d;
        --accent-soft: #fde6dc;
        --ok: #215f49;
        --ok-soft: #e0f4ea;
        --warn: #946100;
        --warn-soft: #fff0c7;
        --bad: #a43f2d;
        --bad-soft: #fde2db;
        --info: #2d5b95;
        --info-soft: #dcecff;
        --shadow: 0 18px 42px rgba(24, 34, 47, 0.08);
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        color: var(--ink);
        font-family: "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", sans-serif;
        background:
          radial-gradient(circle at top left, rgba(181, 77, 47, 0.08), transparent 26%),
          linear-gradient(180deg, #faf4eb 0%, #f4efe6 46%, #ece4d6 100%);
      }
      .page {
        width: min(1440px, calc(100vw - 32px));
        margin: 0 auto;
        padding: 24px 0 40px;
      }
      .hero {
        display: grid;
        grid-template-columns: 1.1fr 0.9fr;
        gap: 18px;
        padding: 22px;
        border: 1px solid var(--line);
        border-radius: 28px;
        background: linear-gradient(135deg, rgba(255, 250, 243, 0.96), rgba(250, 239, 228, 0.92));
        box-shadow: var(--shadow);
      }
      .hero h1 {
        margin: 14px 0 8px;
        font-size: clamp(28px, 4vw, 50px);
        line-height: 1.05;
      }
      .hero p {
        margin: 0;
        color: var(--subtle);
        line-height: 1.7;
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
      .hero-note {
        padding: 18px;
        border-radius: 22px;
        border: 1px solid var(--line);
        background: rgba(255, 255, 255, 0.76);
      }
      .hero-note h2 {
        margin: 0 0 10px;
        font-size: 18px;
      }
      .hero-note ul {
        margin: 0;
        padding-left: 18px;
        color: var(--subtle);
        line-height: 1.7;
      }
      .layout {
        display: grid;
        grid-template-columns: 430px minmax(0, 1fr);
        gap: 18px;
        margin-top: 20px;
      }
      .panel {
        background: var(--panel);
        border: 1px solid var(--line);
        border-radius: 24px;
        box-shadow: var(--shadow);
      }
      .panel-head {
        padding: 18px 20px 14px;
        border-bottom: 1px solid var(--line);
      }
      .panel-head h2 {
        margin: 0;
        font-size: 20px;
      }
      .panel-head p {
        margin: 8px 0 0;
        color: var(--subtle);
        line-height: 1.6;
        font-size: 14px;
      }
      .panel-body {
        padding: 18px 20px 20px;
      }
      .preset-row {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-bottom: 16px;
      }
      .preset-btn, .action-btn, .minor-btn {
        appearance: none;
        border: 0;
        cursor: pointer;
        transition: transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
      }
      .preset-btn {
        padding: 8px 12px;
        border-radius: 999px;
        background: #fff7f0;
        color: var(--accent-dark);
        border: 1px solid rgba(181, 77, 47, 0.18);
        font-size: 13px;
        font-weight: 700;
      }
      .preset-btn:hover, .action-btn:hover, .minor-btn:hover {
        transform: translateY(-1px);
      }
      form {
        display: grid;
        gap: 14px;
      }
      .field {
        display: grid;
        gap: 7px;
      }
      .grid-2, .grid-3 {
        display: grid;
        gap: 12px;
      }
      .grid-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      label {
        font-size: 13px;
        font-weight: 700;
        color: var(--ink);
      }
      input, select, textarea {
        width: 100%;
        border: 1px solid rgba(24, 34, 47, 0.16);
        border-radius: 14px;
        background: #fffefb;
        padding: 11px 12px;
        color: var(--ink);
        font: inherit;
      }
      textarea {
        min-height: 112px;
        resize: vertical;
        line-height: 1.6;
      }
      .check-row {
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
        padding: 2px 0;
      }
      .check-row label {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-weight: 600;
      }
      .check-row input {
        width: auto;
        margin: 0;
      }
      .action-row {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
      }
      .action-btn {
        padding: 12px 16px;
        border-radius: 14px;
        background: linear-gradient(135deg, #c95d3c, #8f371d);
        color: white;
        font-weight: 700;
        box-shadow: 0 10px 24px rgba(181, 77, 47, 0.22);
      }
      .minor-btn {
        padding: 12px 16px;
        border-radius: 14px;
        background: rgba(255, 255, 255, 0.82);
        color: var(--ink);
        border: 1px solid var(--line);
        font-weight: 700;
      }
      .status-strip {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 12px;
        margin-bottom: 16px;
      }
      .status-card {
        padding: 14px;
        border-radius: 18px;
        background: var(--panel-strong);
        border: 1px solid var(--line);
      }
      .status-card .k {
        display: block;
        color: var(--subtle);
        font-size: 12px;
        letter-spacing: 0.05em;
        text-transform: uppercase;
      }
      .status-card .v {
        display: block;
        margin-top: 8px;
        font-size: 24px;
        font-weight: 800;
      }
      .status-card .d {
        margin-top: 6px;
        font-size: 13px;
        color: var(--subtle);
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
      .badge.bad { background: var(--bad-soft); color: var(--bad); }
      .badge.info { background: var(--info-soft); color: var(--info); }
      .result-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 14px;
      }
      .result-card {
        padding: 16px;
        border-radius: 20px;
        background: var(--panel-strong);
        border: 1px solid var(--line);
      }
      .result-card.full {
        grid-column: 1 / -1;
      }
      .result-card h3 {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin: 0 0 10px;
        font-size: 17px;
      }
      .draft-box, pre {
        margin: 0;
        padding: 14px;
        border-radius: 16px;
        background: #fffdf9;
        border: 1px solid rgba(24, 34, 47, 0.08);
        white-space: pre-wrap;
        word-break: break-word;
        line-height: 1.8;
        font-size: 14px;
        overflow: auto;
      }
      pre {
        max-height: 420px;
      }
      .kv {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .kv-item {
        padding: 12px;
        border-radius: 14px;
        background: rgba(255, 255, 255, 0.7);
        border: 1px solid var(--line);
      }
      .kv-item strong {
        display: block;
        font-size: 12px;
        color: var(--subtle);
        letter-spacing: 0.04em;
        text-transform: uppercase;
      }
      .kv-item span {
        display: block;
        margin-top: 6px;
        font-size: 15px;
        line-height: 1.6;
      }
      .muted {
        color: var(--subtle);
      }
      .toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 12px;
      }
      .toolbar a {
        color: var(--accent);
        text-decoration: none;
        font-weight: 700;
      }
      .loading {
        display: none;
        margin-bottom: 16px;
        padding: 12px 14px;
        border-radius: 14px;
        background: var(--info-soft);
        color: var(--info);
        font-size: 14px;
        font-weight: 700;
      }
      .error {
        display: none;
        margin-bottom: 16px;
        padding: 12px 14px;
        border-radius: 14px;
        background: var(--bad-soft);
        color: var(--bad);
        font-size: 14px;
        line-height: 1.6;
      }
      @media (max-width: 1160px) {
        .layout, .hero, .status-strip, .result-grid, .grid-2, .grid-3, .kv {
          grid-template-columns: 1fr;
        }
      }
    </style>
  </head>
  <body>
    <div class="page">
      <section class="hero">
        <div>
          <span class="eyebrow">SCHOOL SAFETY PLAYGROUND</span>
          <h1>随手可用的 School 真实链路测试窗口</h1>
          <p>这个页面直接复用当前服务端接口。你可以一键跑“推荐 + 准备”，也可以继续跑完整主链，直接看首稿、修补、最终稿、状态和耗时，不用每次再手敲脚本。</p>
        </div>
        <div class="hero-note">
          <h2>这版先保证能稳定测试</h2>
          <ul>
            <li>支持常用预设，省掉频繁填表。</li>
            <li>可切换只看 prepare，或者继续跑首稿与修补。</li>
            <li>右侧同时展示最终文本、关键状态和完整 JSON。</li>
          </ul>
        </div>
      </section>

      <div class="layout">
        <section class="panel">
          <div class="panel-head">
            <h2>测试输入</h2>
            <p>按前端真实选择项来测：年级、地区、1 / 5 / 30 分钟位形、主题。页面会自动补齐结构化字段，自然语言只留作可选调试项。</p>
          </div>
          <div class="panel-body">
            <div class="preset-row" id="presetRow"></div>
            <form id="playgroundForm">
              <div class="grid-2">
                <div class="field">
                  <label for="gradeText">年级</label>
                  <select id="gradeText" name="gradeText">
                    <option value="小学一年级">小学一年级</option>
                    <option value="小学二年级" selected>小学二年级</option>
                    <option value="小学三年级">小学三年级</option>
                    <option value="小学四年级">小学四年级</option>
                    <option value="小学五年级">小学五年级</option>
                    <option value="小学六年级">小学六年级</option>
                    <option value="初中七年级">初中七年级</option>
                    <option value="初中八年级">初中八年级</option>
                    <option value="初中九年级">初中九年级</option>
                  </select>
                </div>
                <div class="field">
                  <label for="mode">1530 位形</label>
                  <select id="mode" name="mode">
                    <option value="dismissal_1m">dismissal_1m / 1分钟</option>
                    <option value="weekly_5m" selected>weekly_5m / 5分钟</option>
                    <option value="holiday_30m">holiday_30m / 30分钟</option>
                  </select>
                </div>
              </div>

              <div class="grid-3">
                <div class="field">
                  <label for="intent">主题</label>
                  <select id="intent" name="intent">
                    <option value="traffic_safety">交通安全</option>
                    <option value="anti_drowning">防溺水</option>
                    <option value="fire_emergency_safety">消防安全</option>
                    <option value="home_safety">居家安全</option>
                    <option value="extreme_weather_general_safety">防灾减灾</option>
                    <option value="anti_bullying">防欺凌</option>
                  </select>
                </div>
                <div class="field">
                  <label for="channelPreference">交付模式</label>
                  <select id="channelPreference" name="channelPreference">
                    <option value="student_oral" selected>student_oral</option>
                    <option value="parent_group">parent_group</option>
                  </select>
                </div>
                <div class="field">
                  <label for="tagCount">主题数</label>
                  <input id="tagCount" name="tagCount" value="5" />
                </div>
              </div>

              <div class="grid-2">
                <div class="field">
                  <label for="scene">场景描述</label>
                  <input id="scene" name="scene" value="本周安全提醒" />
                </div>
                <div class="field">
                  <label for="contentLength">内容长度</label>
                  <input id="contentLength" name="contentLength" value="500" />
                </div>
              </div>

              <div class="grid-2">
                <div class="field">
                  <label for="naturalRequest">自然语言调试字段（可空）</label>
                  <textarea id="naturalRequest" name="naturalRequest" placeholder="这里默认可以留空；页面会按前端选择自动生成结构化请求。"></textarea>
                </div>
                <div class="field">
                  <label for="appellation">称呼（高级调试）</label>
                  <input id="appellation" name="appellation" value="同学们" />
                </div>
              </div>

              <div class="grid-3">
                <div class="field">
                  <label for="tonePreference">语气</label>
                  <select id="tonePreference" name="tonePreference">
                    <option value="firm" selected>firm</option>
                    <option value="gentle">gentle</option>
                    <option value="warm">warm</option>
                  </select>
                </div>
                <div class="field">
                  <label for="lengthPreference">长度偏好</label>
                  <select id="lengthPreference" name="lengthPreference">
                    <option value="short">short</option>
                    <option value="medium" selected>medium</option>
                    <option value="long">long</option>
                  </select>
                </div>
                <div class="field">
                  <label for="campusLocale">校园环境</label>
                  <select id="campusLocale" name="campusLocale">
                    <option value="urban" selected>urban</option>
                    <option value="suburban">suburban</option>
                    <option value="rural">rural</option>
                  </select>
                </div>
              </div>

              <div class="grid-3">
                <div class="field">
                  <label for="provinceName">省</label>
                  <input id="provinceName" name="provinceName" value="江苏省" />
                </div>
                <div class="field">
                  <label for="cityName">市</label>
                  <input id="cityName" name="cityName" value="苏州市" />
                </div>
                <div class="field">
                  <label for="currentTimeTag">时间标签</label>
                  <select id="currentTimeTag" name="currentTimeTag">
                    <option value="school_day" selected>school_day</option>
                    <option value="weekend">weekend</option>
                    <option value="holiday">holiday</option>
                  </select>
                </div>
              </div>

              <div class="field">
                <label for="requestTime">请求时间</label>
                <input id="requestTime" name="requestTime" type="datetime-local" />
              </div>

              <div class="check-row">
                <label><input type="checkbox" id="runMainChain" checked /> 继续跑完整主链（首稿 / 修补 / 最终稿）</label>
                <label><input type="checkbox" id="enableRepair" checked /> 允许 repair</label>
              </div>

              <div class="action-row">
                <button class="action-btn" type="submit">开始测试</button>
                <button class="minor-btn" type="button" id="fillNowBtn">时间设为现在</button>
                <button class="minor-btn" type="button" id="resetBtn">恢复默认预设</button>
              </div>
            </form>
          </div>
        </section>

        <section class="panel">
          <div class="panel-head">
            <div class="toolbar">
              <h2>测试结果</h2>
              <a href="/dashboard" target="_blank" rel="noreferrer">查看现有看板</a>
            </div>
            <p>右侧先看状态和文本，再决定要不要展开原始 JSON。这样你能更快判断推荐、首稿、修补和最终稿是不是对路。</p>
          </div>
          <div class="panel-body">
            <div class="loading" id="loadingBox">正在请求服务端并等待结果，请稍等…</div>
            <div class="error" id="errorBox"></div>

            <div class="status-strip" id="statusStrip">
              <div class="status-card">
                <span class="k">候选状态</span>
                <span class="v">未开始</span>
                <div class="d">还没有发送请求。</div>
              </div>
              <div class="status-card">
                <span class="k">prepare</span>
                <span class="v">-</span>
                <div class="d">准备状态待定。</div>
              </div>
              <div class="status-card">
                <span class="k">首稿</span>
                <span class="v">-</span>
                <div class="d">还没有跑首稿。</div>
              </div>
              <div class="status-card">
                <span class="k">repair</span>
                <span class="v">-</span>
                <div class="d">还没有跑修补。</div>
              </div>
              <div class="status-card">
                <span class="k">最终交付</span>
                <span class="v">-</span>
                <div class="d">还没有最终判断。</div>
              </div>
            </div>

            <div class="result-grid">
              <article class="result-card">
                <h3>请求摘要 <span class="badge info" id="requestModeBadge">等待提交</span></h3>
                <div class="kv" id="requestSummary"></div>
              </article>

              <article class="result-card">
                <h3>链路摘要 <span class="badge info" id="latencyBadge">耗时待定</span></h3>
                <div class="kv" id="pipelineSummary"></div>
              </article>

              <article class="result-card full">
                <h3>首稿</h3>
                <div class="draft-box" id="firstDraftBox">提交后会显示首稿文本。</div>
              </article>

              <article class="result-card full">
                <h3>repair 稿</h3>
                <div class="draft-box" id="repairDraftBox">如果触发 repair，这里会显示修补后的文本。</div>
              </article>

              <article class="result-card full">
                <h3>最终稿</h3>
                <div class="draft-box" id="finalDraftBox">如果形成最终稿，这里会显示最终交付文本。</div>
              </article>

              <article class="result-card full">
                <h3>原始响应 JSON</h3>
                <pre id="rawJsonBox">提交后会显示完整返回。</pre>
              </article>
            </div>
          </div>
        </section>
      </div>
    </div>

    <script>
      function escapeHtml(value) {
        return String(value)
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;')
          .replaceAll('"', '&quot;')
          .replaceAll("'", '&#39;');
      }

      const presets = [
        {
          label: '放学前交通安全 / 学生口述',
          values: {
            naturalRequest: '',
            gradeText: '小学二年级',
            mode: 'dismissal_1m',
            intent: 'traffic_safety',
            scene: '放学前提醒',
            appellation: '同学们',
            channelPreference: 'student_oral',
            tagCount: '3',
            contentLength: '200',
            lengthPreference: 'short',
            tonePreference: 'firm',
            campusLocale: 'urban',
            provinceName: '江苏省',
            cityName: '苏州市',
            currentTimeTag: 'school_day'
          }
        },
        {
          label: '放学前防溺水 / 家长群',
          values: {
            naturalRequest: '',
            gradeText: '小学二年级',
            mode: 'dismissal_1m',
            intent: 'anti_drowning',
            scene: '放学前提醒',
            appellation: '各位家长',
            channelPreference: 'parent_group',
            tagCount: '3',
            contentLength: '200',
            lengthPreference: 'short',
            tonePreference: 'firm',
            campusLocale: 'urban',
            provinceName: '江苏省',
            cityName: '苏州市',
            currentTimeTag: 'school_day'
          }
        },
        {
          label: '每周消防安全 / 学生口述',
          values: {
            naturalRequest: '',
            gradeText: '小学二年级',
            mode: 'weekly_5m',
            intent: 'fire_emergency_safety',
            scene: '本周安全提醒',
            appellation: '同学们',
            channelPreference: 'student_oral',
            tagCount: '5',
            contentLength: '500',
            lengthPreference: 'medium',
            tonePreference: 'firm',
            campusLocale: 'urban',
            provinceName: '江苏省',
            cityName: '苏州市',
            currentTimeTag: 'school_day'
          }
        },
        {
          label: '假前防溺水 / 家长群',
          values: {
            naturalRequest: '',
            gradeText: '小学四年级',
            mode: 'holiday_30m',
            intent: 'anti_drowning',
            scene: '假前专题提醒',
            appellation: '各位家长',
            channelPreference: 'parent_group',
            tagCount: '7',
            contentLength: '1200',
            lengthPreference: 'long',
            tonePreference: 'firm',
            campusLocale: 'urban',
            provinceName: '江苏省',
            cityName: '苏州市',
            currentTimeTag: 'holiday'
          }
        }
      ];

      const form = document.getElementById('playgroundForm');
      const loadingBox = document.getElementById('loadingBox');
      const errorBox = document.getElementById('errorBox');
      const requestModeBadge = document.getElementById('requestModeBadge');
      const latencyBadge = document.getElementById('latencyBadge');
      const requestSummary = document.getElementById('requestSummary');
      const pipelineSummary = document.getElementById('pipelineSummary');
      const firstDraftBox = document.getElementById('firstDraftBox');
      const repairDraftBox = document.getElementById('repairDraftBox');
      const finalDraftBox = document.getElementById('finalDraftBox');
      const rawJsonBox = document.getElementById('rawJsonBox');
      const statusStrip = document.getElementById('statusStrip');

      function setNow() {
        const now = new Date();
        const pad = (value) => String(value).padStart(2, '0');
        const local = [
          now.getFullYear(),
          '-',
          pad(now.getMonth() + 1),
          '-',
          pad(now.getDate()),
          'T',
          pad(now.getHours()),
          ':',
          pad(now.getMinutes())
        ].join('');
        document.getElementById('requestTime').value = local;
      }

      function applyPreset(values) {
        Object.entries(values).forEach(function(entry) {
          const key = entry[0];
          const value = entry[1];
          const field = document.getElementById(key);
          if (field) {
            field.value = value;
          }
        });
        syncFrontendDefaults();
      }

      function inferSceneByMode(mode) {
        if (mode === 'dismissal_1m') {
          return '放学前提醒';
        }
        if (mode === 'holiday_30m') {
          return '假前专题提醒';
        }
        return '本周安全提醒';
      }

      function inferTagCountByMode(mode) {
        if (mode === 'dismissal_1m') {
          return '3';
        }
        if (mode === 'holiday_30m') {
          return '7';
        }
        return '5';
      }

      function inferContentLengthByMode(mode) {
        if (mode === 'dismissal_1m') {
          return '200';
        }
        if (mode === 'holiday_30m') {
          return '1200';
        }
        return '500';
      }

      function inferAppellationByChannel(channelPreference) {
        return channelPreference === 'parent_group' ? '各位家长' : '同学们';
      }

      function syncFrontendDefaults() {
        const mode = document.getElementById('mode').value;
        const channelPreference = document.getElementById('channelPreference').value;
        const sceneField = document.getElementById('scene');
        const tagCountField = document.getElementById('tagCount');
        const contentLengthField = document.getElementById('contentLength');
        const appellationField = document.getElementById('appellation');
        const lengthPreferenceField = document.getElementById('lengthPreference');

        if (sceneField) {
          sceneField.value = inferSceneByMode(mode);
        }
        if (tagCountField) {
          tagCountField.value = inferTagCountByMode(mode);
        }
        if (contentLengthField) {
          contentLengthField.value = inferContentLengthByMode(mode);
        }
        if (appellationField) {
          appellationField.value = inferAppellationByChannel(channelPreference);
        }
        if (lengthPreferenceField) {
          lengthPreferenceField.value = mode === 'dismissal_1m'
            ? 'short'
            : (mode === 'holiday_30m' ? 'long' : 'medium');
        }
      }

      function initPresets() {
        const container = document.getElementById('presetRow');
        presets.forEach(function(preset, index) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'preset-btn';
          button.textContent = preset.label;
          button.addEventListener('click', function() {
            applyPreset(preset.values);
            requestModeBadge.textContent = '已应用预设';
          });
          container.appendChild(button);
          if (index === 0) {
            applyPreset(preset.values);
          }
        });
      }

      function buildPayload() {
        const naturalRequest = document.getElementById('naturalRequest').value.trim();
        const gradeText = document.getElementById('gradeText').value;
        const mode = document.getElementById('mode').value;
        const intent = document.getElementById('intent').value;
        const scene = document.getElementById('scene').value.trim();
        const appellation = document.getElementById('appellation').value.trim();
        const channelPreference = document.getElementById('channelPreference').value;
        const tagCount = Number(document.getElementById('tagCount').value);
        const contentLength = Number(document.getElementById('contentLength').value);
        const lengthPreference = document.getElementById('lengthPreference').value;
        const tonePreference = document.getElementById('tonePreference').value;
        const provinceName = document.getElementById('provinceName').value.trim();
        const cityName = document.getElementById('cityName').value.trim();
        const requestTimeRaw = document.getElementById('requestTime').value;

        const payload = {
          schemaVersion: 'school_safety_recommendation_input_v0',
          requestId: 'playground_' + Date.now(),
          inputSource: 'school_playground',
          datetime: requestTimeRaw
            ? new Date(requestTimeRaw).toISOString()
            : new Date().toISOString(),
          prv: provinceName,
          city: cityName,
          grade: gradeText,
          scene,
          appellation,
          tagCount: Number.isFinite(tagCount) ? tagCount : null,
          contentLength: Number.isFinite(contentLength) ? contentLength : null,
          contentLenth: Number.isFinite(contentLength) ? contentLength : null,
          mode,
          intent,
          channelPreference,
          tonePreference,
          lengthPreference,
          historyContext: null
        };

        if (naturalRequest) {
          payload.naturalRequest = naturalRequest;
        }

        return payload;
      }

      function formatDraftText(draft) {
        if (!draft) {
          return '';
        }
        if (typeof draft.text === 'string' && draft.text.trim()) {
          return draft.text.trim();
        }
        const parts = [];
        if (typeof draft.title === 'string' && draft.title.trim()) {
          parts.push(draft.title.trim());
        }
        if (typeof draft.body === 'string' && draft.body.trim()) {
          parts.push(draft.body.trim());
        }
        if (Array.isArray(draft.sections) && draft.sections.length > 0) {
          draft.sections.forEach(function(item) {
            if (typeof item === 'string' && item.trim()) {
              parts.push(item.trim());
            } else if (item && typeof item === 'object' && typeof item.content === 'string' && item.content.trim()) {
              parts.push(item.content.trim());
            }
          });
        }
        return parts.join('\\n\\n').trim();
      }

      function safeGetIssueTypes(check) {
        if (!check || !Array.isArray(check.issues)) {
          return [];
        }
        return check.issues.map(function(item) { return item.issueType; }).filter(Boolean);
      }

      function renderStatuses(result) {
        const managed = result.managed_request_candidate || null;
        const prepare = result.prepare_response || null;
        const chain = result.main_chain || null;
        const firstDraft = chain && chain.firstDraft ? chain.firstDraft : null;
        const repair = chain && chain.repair ? chain.repair : null;
        const delivery = chain && chain.deliveryCandidate ? chain.deliveryCandidate : null;
        const diagnostics = chain && chain.deliveryDiagnostics ? chain.deliveryDiagnostics : null;

        const cards = [
          {
            key: '候选状态',
            value: managed ? (managed.candidateStatus || '-') : '-',
            desc: managed ? ('主题：' + ((managed.recommendationSummary && managed.recommendationSummary[0] && managed.recommendationSummary[0].themeId) || '未给出')) : '还没有推荐结果。'
          },
          {
            key: 'prepare',
            value: prepare ? (prepare.status || '-') : '-',
            desc: prepare ? ('processingStage：' + ((prepare.kernelSummary && prepare.kernelSummary.processingStage) || '-')) : '还没有 prepare 结果。'
          },
          {
            key: '首稿',
            value: firstDraft ? (formatDraftText(firstDraft.draft) ? '已生成' : '空') : '-',
            desc: firstDraft && firstDraft.execution && firstDraft.execution.routeMeta
              ? ('节点：' + (firstDraft.execution.routeMeta.nodeId || 'tr.first_draft'))
              : '还没有首稿执行结果。'
          },
          {
            key: 'repair',
            value: repair ? (formatDraftText(repair.draft) ? '已生成' : '未触发') : '-',
            desc: diagnostics ? ('repairStopReason：' + (diagnostics.repairStopReason || '-')) : '还没有 repair 结果。'
          },
          {
            key: '最终交付',
            value: diagnostics ? (diagnostics.finalDeliveryBucket || '-') : '-',
            desc: diagnostics ? ('来源：' + (diagnostics.finalSource || '-')) : '还没有最终交付结论。'
          }
        ];

        statusStrip.innerHTML = cards.map(function(card) {
          return '<div class="status-card">'
            + '<span class="k">' + escapeHtml(card.key) + '</span>'
            + '<span class="v">' + escapeHtml(card.value) + '</span>'
            + '<div class="d">' + escapeHtml(card.desc) + '</div>'
            + '</div>';
        }).join('');

        requestModeBadge.textContent = chain ? '完整主链已执行' : '仅推荐 + prepare';
      }

      function renderSummary(payload, result, elapsedMs) {
        const chain = result.main_chain || null;
        const diagnostics = chain && chain.deliveryDiagnostics ? chain.deliveryDiagnostics : null;
        const requestItems = [
          ['位形 / 主题', payload.mode + ' / ' + payload.intent],
          ['年级', payload.grade],
          ['交付模式', payload.channelPreference],
          ['地区', [payload.prv || '未填省', payload.city || '未填市'].join(' / ')],
          ['场景', payload.scene || '未填写'],
          ['请求时间', payload.datetime]
        ];
        requestSummary.innerHTML = requestItems.map(function(item) {
          return '<div class="kv-item"><strong>' + escapeHtml(item[0]) + '</strong><span>' + escapeHtml(item[1]) + '</span></div>';
        }).join('');

        const pipelineItems = [
          ['接口总耗时', elapsedMs + ' ms'],
          ['首稿耗时', chain && chain.firstDraft && chain.firstDraft.execution && chain.firstDraft.execution.routeMeta
            ? ((chain.firstDraft.execution.routeMeta.providerElapsedMs || chain.firstDraft.execution.routeMeta.elapsedMs || '-') + ' ms')
            : '-'],
          ['repair 耗时', chain && chain.repair && chain.repair.execution && chain.repair.execution.routeMeta
            ? ((chain.repair.execution.routeMeta.providerElapsedMs || chain.repair.execution.routeMeta.elapsedMs || '-') + ' ms')
            : '-'],
          ['最终来源', diagnostics ? (diagnostics.finalSource || '-') : '-'],
          ['最终状态', diagnostics ? (diagnostics.finalStatus || '-') : '-'],
          ['最终问题', diagnostics ? safeGetIssueTypes(chain.repair && chain.repair.draftCheck ? chain.repair.draftCheck : chain && chain.firstDraft ? chain.firstDraft.draftCheck : null).join(', ') || '无' : '-']
        ];
        pipelineSummary.innerHTML = pipelineItems.map(function(item) {
          return '<div class="kv-item"><strong>' + escapeHtml(item[0]) + '</strong><span>' + escapeHtml(item[1]) + '</span></div>';
        }).join('');

        latencyBadge.textContent = '接口总耗时 ' + elapsedMs + ' ms';
      }

      function resolveFinalDraft(result) {
        const chain = result.main_chain || null;
        if (!chain) {
          return null;
        }
        const finalSource = chain.deliveryDiagnostics && chain.deliveryDiagnostics.finalSource;
        if (finalSource === 'repair' || finalSource === 'production_finisher' || finalSource === 'local_patch') {
          return chain.repair && chain.repair.draft ? chain.repair.draft : null;
        }
        return chain.firstDraft && chain.firstDraft.draft ? chain.firstDraft.draft : null;
      }

      function renderDrafts(result) {
        const chain = result.main_chain || null;
        const firstDraftText = chain && chain.firstDraft ? formatDraftText(chain.firstDraft.draft) : '';
        const repairDraftText = chain && chain.repair ? formatDraftText(chain.repair.draft) : '';
        const finalDraftText = formatDraftText(resolveFinalDraft(result));

        firstDraftBox.textContent = firstDraftText || '这次没有可显示的首稿文本。';
        repairDraftBox.textContent = repairDraftText || '这次没有触发 repair，或 repair 没有产出可显示文本。';
        finalDraftBox.textContent = finalDraftText || '这次没有形成可显示的最终稿。';
      }

      function setLoading(isLoading) {
        loadingBox.style.display = isLoading ? 'block' : 'none';
      }

      function setError(message) {
        if (!message) {
          errorBox.style.display = 'none';
          errorBox.textContent = '';
          return;
        }
        errorBox.style.display = 'block';
        errorBox.textContent = message;
      }

      async function runFullChain(prepareResult, payload) {
        const prepare = prepareResult.prepare_response;
        if (!prepare || !prepare.llmHandoffId) {
          return null;
        }
        const chainResponse = await fetch('/api/v0/run-main-chain', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            handoffId: prepare.llmHandoffId,
            requestMeta: {
              requestId: prepare.requestId,
              sessionId: prepare.sessionId,
              traceId: prepare.llmHandoff && prepare.llmHandoff.request_meta ? prepare.llmHandoff.request_meta.traceId : undefined
            },
            enableRepair: document.getElementById('enableRepair').checked
          })
        });
        if (!chainResponse.ok) {
          const failed = await chainResponse.json();
          throw new Error((failed.details && failed.details.join('；')) || failed.error || '主链执行失败');
        }
        return chainResponse.json();
      }

      form.addEventListener('submit', async function(event) {
        event.preventDefault();
        setError('');
        setLoading(true);
        firstDraftBox.textContent = '正在等待返回…';
        repairDraftBox.textContent = '正在等待返回…';
        finalDraftBox.textContent = '正在等待返回…';

        const payload = buildPayload();
        const startedAt = performance.now();

        try {
          const prepareResponse = await fetch('/api/v0/recommend-and-prepare', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
          });
          const prepareResult = await prepareResponse.json();
          if (!prepareResponse.ok) {
            throw new Error((prepareResult.details && prepareResult.details.join('；')) || prepareResult.error || 'recommend-and-prepare 失败');
          }

          let fullResult = {
            ...prepareResult,
            main_chain: null
          };

          if (document.getElementById('runMainChain').checked && prepareResult.prepare_response && prepareResult.prepare_response.llmHandoffId) {
            const chainResult = await runFullChain(prepareResult, payload);
            fullResult.main_chain = chainResult;
          }

          const elapsedMs = Math.round(performance.now() - startedAt);
          renderStatuses(fullResult);
          renderSummary(payload, fullResult, elapsedMs);
          renderDrafts(fullResult);
          rawJsonBox.textContent = JSON.stringify(fullResult, null, 2);
        } catch (error) {
          setError(error.message || String(error));
          firstDraftBox.textContent = '请求失败，请先看上方报错。';
          repairDraftBox.textContent = '请求失败，请先看上方报错。';
          finalDraftBox.textContent = '请求失败，请先看上方报错。';
          rawJsonBox.textContent = '请求失败，未生成可展示 JSON。';
        } finally {
          setLoading(false);
        }
      });

      document.getElementById('fillNowBtn').addEventListener('click', setNow);
      document.getElementById('resetBtn').addEventListener('click', function() {
        applyPreset(presets[0].values);
        setNow();
      });
      document.getElementById('mode').addEventListener('change', syncFrontendDefaults);
      document.getElementById('channelPreference').addEventListener('change', syncFrontendDefaults);

      initPresets();
      syncFrontendDefaults();
      setNow();
    </script>
  </body>
</html>`;
}

module.exports = {
  renderPlaygroundShell
};
