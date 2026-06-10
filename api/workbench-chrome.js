"use strict";

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const WORKBENCH_CHROME_STYLE = `
  .tad-workbench-nav {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 16px;
    align-items: center;
    margin-bottom: 18px;
    padding: 14px 16px;
    border: 1px solid var(--workbench-nav-line);
    border-radius: 18px;
    background: var(--workbench-nav-bg);
    backdrop-filter: blur(14px);
  }

  .tad-workbench-nav-brand {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .tad-workbench-nav-mark {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 52px;
    height: 44px;
    padding: 0 12px;
    border-radius: 14px;
    background: var(--workbench-nav-mark-bg);
    color: var(--workbench-nav-mark-ink);
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 0.12em;
  }

  .tad-workbench-nav-copy {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .tad-workbench-nav-copy strong {
    font-size: 14px;
    line-height: 1.15;
  }

  .tad-workbench-nav-copy span {
    color: var(--workbench-nav-muted);
    font-size: 12px;
    line-height: 1.4;
  }

  .tad-workbench-nav-links {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    min-width: 0;
  }

  .tad-workbench-nav-link {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 40px;
    padding: 0 14px;
    border: 1px solid var(--workbench-nav-pill-line);
    border-radius: 999px;
    background: var(--workbench-nav-pill-bg);
    color: inherit;
    text-decoration: none;
    font-size: 13px;
    font-weight: 700;
    transition: transform 160ms ease, border-color 160ms ease, background 160ms ease;
  }

  .tad-workbench-nav-link:hover {
    transform: translateY(-1px);
  }

  .tad-workbench-nav-link.active {
    border-color: var(--workbench-nav-pill-active-line);
    background: var(--workbench-nav-pill-active-bg);
    color: var(--workbench-nav-pill-active-ink);
  }

  .tad-workbench-nav-context {
    display: grid;
    justify-items: end;
    gap: 4px;
    text-align: right;
    min-width: 180px;
  }

  .tad-workbench-nav-context strong {
    font-size: 13px;
  }

  .tad-workbench-nav-context span {
    color: var(--workbench-nav-muted);
    font-size: 12px;
    line-height: 1.45;
  }

  @media (max-width: 1120px) {
    .tad-workbench-nav {
      grid-template-columns: 1fr;
      justify-items: start;
    }

    .tad-workbench-nav-links {
      justify-content: flex-start;
    }

    .tad-workbench-nav-context {
      justify-items: start;
      text-align: left;
      min-width: 0;
    }
  }
`;

function renderWorkbenchTopNav({
  activePath = "/workbench",
  links = null,
  contextLabel = "企业工作台",
  contextNote = "建包 / 审查 / 运行"
} = {}) {
  const navLinks = Array.isArray(links) && links.length > 0 ? links : [
    { href: "/workbench", label: "企业工作台" },
    { href: "/pack-rule-workbench", label: "规则预览" },
    { href: "/governance-workbench", label: "治理审查" },
    { href: "/school-safety-v2-workbench", label: "运行验证" },
    { href: "/playground", label: "合同测试" }
  ];

  return `<header class="tad-workbench-nav" aria-label="TAD OS 工作台导航">
    <div class="tad-workbench-nav-brand">
      <span class="tad-workbench-nav-mark">TAD OS</span>
    <div class="tad-workbench-nav-copy">
        <strong>TAD OS 工作台</strong>
        <span>建包 / 审查 / 运行</span>
      </div>
    </div>
    <nav class="tad-workbench-nav-links">
      ${navLinks.map((item) => {
        const active = item.href === activePath ? " active" : "";
        return `<a class="tad-workbench-nav-link${active}" href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>`;
      }).join("")}
    </nav>
    <div class="tad-workbench-nav-context">
      <strong>${escapeHtml(contextLabel)}</strong>
      <span>${escapeHtml(contextNote)}</span>
    </div>
  </header>`;
}

module.exports = {
  WORKBENCH_CHROME_STYLE,
  renderWorkbenchTopNav
};
