from __future__ import annotations

import json
import logging
import os
import re
from functools import lru_cache
from typing import Any

from fastapi import FastAPI
from pydantic import BaseModel, Field


logger = logging.getLogger("vibestack_nlp_plugin")
logging.basicConfig(level=os.getenv("VIBESTACK_NLP_LOG_LEVEL", "INFO"))

app = FastAPI(title="VibeStack NLP Plugin", version="0.1.0")


DOMAIN_LABELS = {
    "knowledge_base": {"label": "知识库、帮助中心、内部文档库", "threshold": 0.48},
    "rag": {"label": "RAG、检索增强、语义搜索", "threshold": 0.46},
    "ai-customer-service": {"label": "客服、支持机器人、客户问答", "threshold": 0.46},
    "saas": {"label": "SaaS、多租户、企业软件", "threshold": 0.44},
    "data_dashboard": {"label": "数据仪表盘、报表、图表可视化、BI", "threshold": 0.46},
    "admin": {"label": "后台管理、控制台、管理系统", "threshold": 0.46},
    "auth": {"label": "认证、权限、单点登录", "threshold": 0.46},
    "data_collection": {"label": "数据抓取、采集、爬虫", "threshold": 0.5},
    "deployment": {"label": "部署、私有化、容器化", "threshold": 0.44},
}

CAPABILITY_LABELS = {
    "knowledge-base": {"label": "知识库管理", "threshold": 0.46},
    "document-qa": {"label": "文档问答、文档检索", "threshold": 0.46},
    "rag": {"label": "RAG、向量检索、语义检索", "threshold": 0.45},
    "chatbot": {"label": "聊天机器人、客服机器人", "threshold": 0.46},
    "search": {"label": "搜索、全文检索", "threshold": 0.45},
    "api": {"label": "开放 API、接口接入", "threshold": 0.44},
    "sdk": {"label": "SDK 接入", "threshold": 0.46},
    "widget": {"label": "嵌入式聊天窗口、网页挂件", "threshold": 0.46},
    "auth": {"label": "认证、权限控制、RBAC", "threshold": 0.45},
    "multi-tenant": {"label": "多租户", "threshold": 0.46},
    "billing": {"label": "计费、账单、订阅支付", "threshold": 0.46},
    "crawler": {"label": "爬虫、采集、抓取", "threshold": 0.5},
    "dashboard": {"label": "数据仪表盘、看板、BI、分析面板", "threshold": 0.46},
    "visualization": {"label": "图表、报表、可视化、分析图形", "threshold": 0.46},
}

DEPLOYMENT_LABELS = {
    "self-hosted": {"label": "私有化部署、本地部署、self-hosted", "threshold": 0.46},
    "docker": {"label": "Docker 容器部署", "threshold": 0.44},
    "kubernetes": {"label": "Kubernetes、K8s 部署", "threshold": 0.46},
    "serverless": {"label": "Serverless 部署", "threshold": 0.48},
}

COMPLIANCE_LABELS = {
    "commercial-friendly": {"label": "商用友好、可商用", "threshold": 0.46},
    "privacy": {"label": "隐私、数据安全、私有化", "threshold": 0.46},
    "permission-control": {"label": "权限控制、审计、RBAC、SSO", "threshold": 0.46},
}

PAIN_POINT_LABELS = {
    "cost": {"label": "低成本、预算有限", "threshold": 0.44},
    "speed": {"label": "快速上线、快速接入、快速落地", "threshold": 0.44},
    "learning": {"label": "简单易用、低学习成本", "threshold": 0.44},
    "compliance": {"label": "商用合规、权限、安全", "threshold": 0.46},
    "scale": {"label": "高并发、可扩展、长期演进", "threshold": 0.46},
}

STAGE_LABELS = {
    "prototype": {"label": "MVP、原型验证、快速试错", "threshold": 0.45},
    "growth": {"label": "商用上线、生产环境、长期扩展", "threshold": 0.45},
}

DOMAIN_ANCHORS = {
    "knowledge_base": ["知识库", "帮助中心", "文档中心", "内部知识库", "文档库"],
    "rag": ["rag", "检索增强", "向量检索", "语义搜索", "embedding"],
    "ai-customer-service": ["客服", "客户支持", "支持机器人", "聊天机器人", "工单", "helpdesk", "ticket"],
    "saas": ["saas", "多租户", "租户"],
    "data_dashboard": ["数据仪表盘", "仪表盘", "数据看板", "运营看板", "图表", "报表", "可视化", "dashboard", "analytics", "bi"],
    "admin": ["后台", "控制台", "管理系统", "管理后台"],
    "auth": ["权限", "认证", "rbac", "oauth", "sso", "单点登录"],
    "data_collection": ["抓取", "采集", "爬虫", "crawler", "scraper"],
    "deployment": ["部署", "私有化", "本地部署", "docker", "kubernetes", "k8s", "self-hosted"],
}

CAPABILITY_ANCHORS = {
    "knowledge-base": ["知识库", "帮助中心", "文档库", "知识管理"],
    "document-qa": ["文档问答", "问答知识库", "文档检索", "faq", "文件问答"],
    "rag": ["rag", "检索增强", "向量检索", "语义搜索", "embedding"],
    "chatbot": ["客服", "聊天机器人", "客服机器人", "客户支持", "工单", "helpdesk", "ticket"],
    "search": ["搜索", "检索", "全文检索"],
    "api": ["api", "接口", "开放接口"],
    "sdk": ["sdk"],
    "widget": ["嵌入", "挂件", "聊天窗口", "widget"],
    "auth": ["权限", "认证", "rbac", "oauth", "sso", "单点登录"],
    "multi-tenant": ["多租户", "租户"],
    "billing": ["计费", "账单", "订阅", "支付"],
    "crawler": ["抓取", "采集", "爬虫", "crawler", "scraper"],
    "dashboard": ["数据仪表盘", "仪表盘", "数据看板", "dashboard", "analytics", "bi", "看板"],
    "visualization": ["图表", "报表", "可视化", "chart", "visualization", "analytics"],
}

DEPLOYMENT_ANCHORS = {
    "self-hosted": ["私有化", "本地部署", "自部署", "self-hosted", "self hosted", "离线部署"],
    "docker": ["docker", "容器"],
    "kubernetes": ["kubernetes", "k8s"],
    "serverless": ["serverless", "无服务器"],
}

COMPLIANCE_ANCHORS = {
    "commercial-friendly": ["商用", "可商用", "商用友好"],
    "privacy": ["私有化", "隐私", "数据安全", "本地部署"],
    "permission-control": ["权限", "rbac", "oauth", "sso", "单点登录", "审计", "认证"],
}

PAIN_POINT_ANCHORS = {
    "cost": ["低成本", "预算有限", "省钱", "降本"],
    "speed": ["快速上线", "快速落地", "尽快上线", "马上可用", "快速验证"],
    "learning": ["不懂代码", "简单", "易用", "低学习成本", "易上手"],
    "compliance": ["商用", "合规", "权限", "审计", "数据安全"],
    "scale": ["企业级", "高并发", "规模化", "长期扩展", "长期维护", "生产环境"],
}

STAGE_ANCHORS = {
    "prototype": ["mvp", "原型", "验证", "试水", "快速上线", "快速验证"],
    "growth": ["商用", "生产", "企业级", "规模化", "长期扩展", "长期维护"],
}

LANGUAGE_PATTERNS = {
    "Python": ["python", "py", "fastapi", "django"],
    "TypeScript": ["typescript", "ts", "nestjs", "next.js", "nextjs"],
    "JavaScript": ["javascript", "js", "node", "nodejs", "express", "react"],
    "Go": ["golang", " go ", "go语言"],
    "Java": ["java", "spring"],
    "Rust": ["rust"],
}

QUALITY_PATTERNS = {
    "activelyMaintained": ["活跃维护", "长期维护", "持续更新"],
    "simple": ["简单", "易用", "低学习成本", "快速接入"],
    "lightweight": ["轻量", "轻量级"],
    "production": ["生产级", "生产可用", "稳定"],
    "enterprise": ["企业级", "企业场景"],
    "documented": ["文档好", "文档完善", "文档齐全"],
}

SCENARIO_SEARCH_TERMS = {
    "knowledge_base": ["knowledge-base", "document-qa"],
    "rag": ["rag", "retrieval-augmented"],
    "ai-customer-service": ["customer-support", "chatbot"],
    "saas": ["saas", "multi-tenant"],
    "data_dashboard": ["dashboard", "analytics", "data-visualization"],
    "admin": ["admin", "dashboard"],
    "auth": ["auth", "oauth"],
    "data_collection": ["web-scraping", "crawler"],
    "deployment": ["self-hosted", "docker"],
}

CAPABILITY_SEARCH_TERMS = {
    "knowledge-base": ["knowledge-base", "knowledge-management"],
    "document-qa": ["document-qa", "document-search"],
    "rag": ["rag", "retrieval-augmented"],
    "chatbot": ["chatbot", "customer-support"],
    "search": ["search", "full-text-search"],
    "api": ["api"],
    "sdk": ["sdk"],
    "widget": ["widget", "embed"],
    "auth": ["auth", "rbac"],
    "multi-tenant": ["multi-tenant"],
    "billing": ["billing"],
    "crawler": ["crawler", "scraper"],
    "dashboard": ["dashboard", "analytics-dashboard"],
    "visualization": ["data-visualization", "chart"],
}


class NlpRequest(BaseModel):
    taskType: str = Field(default="generic")
    systemPrompt: str | None = None
    userPrompt: str | None = None
    input: dict[str, Any] | None = None
    outputSchema: dict[str, Any] | list[Any] | str | None = None
    responseFormat: str | None = "json"
    model: str | None = None
    meta: dict[str, Any] | None = None


@app.get("/health")
def health() -> dict[str, Any]:
    classifier = get_zero_shot_classifier()
    return {
        "ok": True,
        "service": "vibestack-nlp-plugin",
        "transformersReady": classifier is not None,
        "zeroShotModel": os.getenv("VIBESTACK_NLP_ZERO_SHOT_MODEL", "MoritzLaurer/mDeBERTa-v3-base-mnli-xnli"),
    }


@app.post("/v1/nlp")
def handle_nlp(request: NlpRequest) -> dict[str, Any]:
    task_type = (request.taskType or "generic").strip()

    if task_type == "query_parsing":
        return parse_query_task(request)
    if task_type == "semantic_fill":
        return semantic_fill_task(request)
    if task_type == "query_refinement":
        return refine_query_task(request)
    if task_type == "repository_rerank":
        return rerank_repositories_task(request)
    if task_type == "prompt_generation":
        return generate_prompt_task(request)
    if task_type == "recommendation_narrative":
        return recommendation_narrative_task(request)

    return {
        "result": {
            "message": "暂不支持的任务类型",
            "taskType": task_type,
        }
    }


def parse_query_task(request: NlpRequest) -> dict[str, Any]:
    payload = merged_payload(request)
    raw_query = str(payload.get("rawQuery") or payload.get("query") or "").strip()
    rule_parsed = payload.get("ruleParsed") or {}
    parsed = build_query_parse(raw_query, rule_parsed)
    return {"result": parsed}


def refine_query_task(request: NlpRequest) -> dict[str, Any]:
    payload = merged_payload(request)
    raw_query = str(payload.get("rawQuery") or payload.get("query") or "").strip()
    parsed_query = payload.get("parsedQuery") or build_query_parse(raw_query, {})
    semantic_fill = build_semantic_fill(raw_query, parsed_query, payload.get("clarificationAnswers") or {})

    details: list[str] = []
    capabilities = ensure_list(parsed_query.get("requiredCapabilities"))
    deployments = ensure_list(parsed_query.get("deploymentPreferences"))
    compliance = ensure_list(parsed_query.get("complianceNeeds"))
    languages = ensure_list(parsed_query.get("languages"))
    overall_intent = semantic_fill.get("overallIntent") or {}

    if capabilities:
        details.append("能力：" + " / ".join(capabilities[:4]))
    if deployments:
        details.append("部署：" + " / ".join(deployments[:3]))
    if compliance:
        details.append("约束：" + " / ".join(compliance[:3]))
    if languages:
        details.append("技术栈：" + " / ".join(languages[:2]))
    if overall_intent.get("solutionShape"):
        details.append("形态：" + display_value(overall_intent.get("solutionShape")))
    if overall_intent.get("integrationMode"):
        details.append("接入：" + display_value(overall_intent.get("integrationMode")))

    refined = raw_query
    if details:
        refined = f"{raw_query}；重点关注 {'，'.join(details)}"

    return {
        "result": {
            "refinedQuery": refined.strip(),
            "summary": semantic_fill.get("summary") or "已使用 Transformer 分类器提炼核心能力与约束。",
            "suggestions": build_refine_suggestions(parsed_query, semantic_fill),
        }
    }


def semantic_fill_task(request: NlpRequest) -> dict[str, Any]:
    payload = merged_payload(request)
    raw_query = str(payload.get("rawQuery") or payload.get("query") or "").strip()
    parsed_query = payload.get("parsedQuery") or build_query_parse(raw_query, {})
    clarification_answers = payload.get("clarificationAnswers") or {}
    return {
        "result": build_semantic_fill(raw_query, parsed_query, clarification_answers)
    }


def rerank_repositories_task(request: NlpRequest) -> dict[str, Any]:
    payload = merged_payload(request)
    parsed_query = payload.get("parsedQuery") or {}
    repos = ensure_list(payload.get("repos"))
    signals = build_repo_signals(parsed_query)
    adjustments = []

    for repo in repos[:8]:
        text = " ".join(
            filter(
                None,
                [
                    str(repo.get("full_name") or ""),
                    str(repo.get("description") or ""),
                    str(repo.get("language") or ""),
                    " ".join(ensure_list(repo.get("tags"))),
                ],
            )
        ).lower()
        hits = [signal for signal in signals if signal in text]
        if not hits:
            continue
        boost = min(0.8, 0.2 + 0.12 * len(hits))
        adjustments.append(
            {
                "full_name": repo.get("full_name"),
                "boost": round(boost, 2),
                "reason": f"命中关键语义信号：{', '.join(hits[:4])}",
            }
        )

    return {"result": {"adjustments": adjustments}}


def generate_prompt_task(request: NlpRequest) -> dict[str, Any]:
    payload = merged_payload(request)
    startup_idea = str(payload.get("startupIdea") or "").strip()
    variant_name = str(payload.get("variantName") or "standard").strip()
    stack_summary = payload.get("stackSummary") or {}
    constraints = payload.get("constraints") or {}
    scenario = detect_primary_scenario(startup_idea, constraints)
    scenario_prompt = build_prompt_focus(scenario)

    prompt = (
        f"请基于以下创业需求生成可直接落地的实现方案：{startup_idea}\n"
        f"方案类型：{variant_name}\n"
        f"推荐技术栈：{json.dumps(stack_summary, ensure_ascii=False)}\n"
        f"约束条件：{json.dumps(constraints, ensure_ascii=False)}\n"
        f"{scenario_prompt}"
    )
    return {
        "result": {
            "prompt": prompt,
            "summary": "已基于结构化约束生成可执行 Prompt。",
        }
    }


def recommendation_narrative_task(request: NlpRequest) -> dict[str, Any]:
    payload = merged_payload(request)
    repo = payload.get("repo") or {}
    summary = payload.get("summary") or {}
    raw_query = str(payload.get("rawQuery") or "").strip()
    scenario = detect_primary_scenario(raw_query, summary)

    full_name = repo.get("fullName") or "该项目"
    language = repo.get("language") or "当前技术栈"
    license_name = repo.get("license") or "未知协议"

    return {
        "result": {
            "whyItFits": f"{full_name} 更贴近你的核心场景诉求，当前更适合作为 {display_value(scenario) or '该需求方向'} 的落地底座。",
            "teamFit": f"如果团队对 {language} 更熟悉，接入和二次开发成本会更可控。",
            "deliveryCost": f"建议优先确认部署方式与协议限制，目前项目协议为 {license_name}。",
            "watchouts": f"上线前重点核查接入边界、权限策略与核心功能效果。摘要参考：{json.dumps(summary, ensure_ascii=False)[:120]}",
        }
    }


def build_query_parse(raw_query: str, rule_parsed: dict[str, Any]) -> dict[str, Any]:
    text = str(raw_query or "").strip()
    base = build_rule_base(text, rule_parsed)

    domains = merge_ranked(
        base["domains"],
        classify_labels(text, DOMAIN_LABELS, anchor_map=DOMAIN_ANCHORS, fallback_margin=0.22),
    )
    capabilities = merge_ranked(
        base["capabilities"],
        classify_labels(text, CAPABILITY_LABELS, anchor_map=CAPABILITY_ANCHORS, fallback_margin=0.2),
    )
    deployments = merge_ranked(
        base["deployments"],
        classify_labels(text, DEPLOYMENT_LABELS, anchor_map=DEPLOYMENT_ANCHORS, fallback_margin=0.26),
    )
    compliance = merge_ranked(
        base["compliance"],
        classify_labels(text, COMPLIANCE_LABELS, anchor_map=COMPLIANCE_ANCHORS, fallback_margin=0.24),
    )
    pain_points = merge_ranked(
        base["painPoints"],
        classify_labels(text, PAIN_POINT_LABELS, anchor_map=PAIN_POINT_ANCHORS, fallback_margin=0.24),
    )

    # If user explicitly excludes RAG ("不要RAG/连RAG都不是/不做向量检索"...),
    # remove "rag" from both domain and capability to prevent downstream search/composition.
    if detect_negative_rag(text):
        domains = [d for d in domains if d != "rag"]
        capabilities = [c for c in capabilities if c != "rag"]

    domains = prioritize_domain_labels(domains, text, capabilities)

    stage_candidates = merge_ranked(
        [base["stage"]] if base["stage"] != "unknown" else [],
        classify_labels(text, STAGE_LABELS, single_label=True, anchor_map=STAGE_ANCHORS, fallback_margin=0.26),
    )
    stage = stage_candidates[0] if stage_candidates else "unknown"

    scenarios = [
        {
            "label": label,
            "searchTerms": SCENARIO_SEARCH_TERMS.get(label, [label]),
        }
        for label in domains
    ]

    languages = base["languages"]
    search_queries = build_search_queries(domains, capabilities, deployments, compliance, languages, text)
    notes = "使用 Transformer zero-shot 分类器补充自然语言理解。"

    return {
        "searchQueries": search_queries[:6],
        "inferredStage": stage,
        "inferredLanguages": languages,
        "inferredQualities": base["qualities"],
        "inferredDomains": domains,
        "inferredComponents": domains[:4],
        "inferredPainPoints": pain_points,
        "inferredDeployment": deployments,
        "inferredCompliance": compliance,
        "inferredCapabilities": capabilities,
        "confidence": estimate_confidence(domains, capabilities, deployments, languages, stage),
        "notes": notes,
        "scenarios": scenarios,
    }


def detect_negative_rag(text: str) -> bool:
    lower = f" {str(text or '').lower()} "

    rag_tokens = r"(rag|r\s*\.?\s*a\s*\.?\s*g\s*\.?)"
    vector_tokens = r"(向量检索|语义检索|检索增强|embedding|embeddings|retrieval-augmented|vector\s*database)"

    patterns = [
        # "连RAG都不是 / 连 rag 都不是"
        re.compile(rf"连\s*({rag_tokens})\s*都\s*不\s*是", re.IGNORECASE),
        # "不是RAG / 非RAG"
        re.compile(rf"(不是|非)\s*({rag_tokens})\b", re.IGNORECASE),
        # "不要RAG / 不需要RAG"
        re.compile(rf"(不要|不需要|不用|排除|不想要|拒绝)\s*({rag_tokens})\b", re.IGNORECASE),
        # "不要向量检索/不做语义检索/不需要embedding"
        re.compile(rf"(不要|不需要|不用|排除|不想要|拒绝).{{0,18}}({vector_tokens})", re.IGNORECASE),
    ]

    return any(p.search(lower) for p in patterns)


def build_rule_base(text: str, rule_parsed: dict[str, Any]) -> dict[str, Any]:
    lower = f" {text.lower()} "
    languages = detect_languages(lower)
    qualities = detect_qualities(text)

    domains: list[str] = []
    capabilities: list[str] = []
    deployments: list[str] = []
    compliance: list[str] = []
    pain_points: list[str] = []
    stage = "unknown"

    if any(word in text for word in ["知识库", "帮助中心", "内部知识库", "文档中心"]):
        domains.append("knowledge_base")
        capabilities.append("knowledge-base")
    if any(word in text for word in ["文档问答", "问答知识库", "文档检索", "FAQ"]):
        domains.append("knowledge_base")
        capabilities.extend(["document-qa", "search"])
    if any(word in lower for word in ["rag", "embedding", "向量检索", "语义搜索", "检索增强"]):
        domains.append("rag")
        capabilities.append("rag")
    if any(word in text for word in ["客服", "智能客服", "客户支持", "聊天机器人", "工单"]) or any(word in lower for word in ["helpdesk", "ticket"]):
        domains.append("ai-customer-service")
        capabilities.append("chatbot")
    if any(word in text for word in ["多租户", "saas", "SaaS"]):
        domains.append("saas")
        capabilities.append("multi-tenant")
    if any(word in text for word in ["数据仪表盘", "仪表盘", "数据看板", "运营看板", "图表", "报表", "可视化"]) or any(word in lower for word in ["dashboard", "analytics", "chart", "visualization", " bi "]):
        domains.append("data_dashboard")
        capabilities.extend(["dashboard", "visualization"])
    if any(word in text for word in ["后台", "控制台", "管理系统"]):
        domains.append("admin")
    if any(word in lower for word in ["rbac", "oauth", "sso"]) or any(word in text for word in ["权限", "认证", "单点登录"]):
        domains.append("auth")
        capabilities.append("auth")
        compliance.append("permission-control")
    if any(word in text for word in ["数据抓取", "数据采集", "网页采集", "爬虫"]):
        domains.append("data_collection")
        capabilities.append("crawler")
    if any(word in lower for word in ["api"]) or "接口" in text:
        capabilities.append("api")
    if any(word in lower for word in ["sdk"]):
        capabilities.append("sdk")
    if any(word in text for word in ["嵌入", "挂件", "聊天窗口"]) or "widget" in lower:
        capabilities.append("widget")

    if any(word in lower for word in ["self-hosted", "self hosted"]) or any(word in text for word in ["私有化", "本地部署", "自部署"]):
        deployments.append("self-hosted")
        domains.append("deployment")
        compliance.append("privacy")
    if "docker" in lower or "容器" in text:
        deployments.append("docker")
        domains.append("deployment")
    if "kubernetes" in lower or "k8s" in lower:
        deployments.append("kubernetes")
        domains.append("deployment")

    if any(word in text for word in ["商用", "可商用", "商用友好"]):
        compliance.append("commercial-friendly")
    if any(word in text for word in ["数据安全", "隐私", "审计"]):
        compliance.append("privacy")

    if any(word in text for word in ["快速上线", "快速接入", "快速落地", "马上可用"]):
        pain_points.append("speed")
        stage = "prototype"
    if any(word in text for word in ["低成本", "预算有限", "降本", "省钱"]):
        pain_points.append("cost")
    if any(word in text for word in ["简单", "易用", "低学习成本", "不懂代码"]):
        pain_points.append("learning")
    if any(word in text for word in ["商用", "合规", "权限", "审计"]):
        pain_points.append("compliance")
    if any(word in text for word in ["生产", "企业级", "长期扩展", "长期维护", "规模化"]):
        stage = "growth"
        pain_points.append("scale")

    if isinstance(rule_parsed, dict):
        capabilities = merge_ranked(capabilities, ensure_list(rule_parsed.get("requiredCapabilities")))
        deployments = merge_ranked(deployments, ensure_list(rule_parsed.get("deploymentPreferences")))
        compliance = merge_ranked(compliance, ensure_list(rule_parsed.get("complianceNeeds")))
        domains = merge_ranked(domains, ensure_list(rule_parsed.get("inferredDomains")))

    # Also apply negation at rule base stage, since the main merger may prioritize base results.
    if detect_negative_rag(text):
        domains = [d for d in domains if d != "rag"]
        capabilities = [c for c in capabilities if c != "rag"]

    return {
        "domains": domains,
        "capabilities": capabilities,
        "deployments": deployments,
        "compliance": compliance,
        "painPoints": pain_points,
        "languages": languages,
        "qualities": qualities,
        "stage": stage,
    }


def detect_languages(lower: str) -> list[str]:
    languages = []
    for language, patterns in LANGUAGE_PATTERNS.items():
        if any(pattern in lower for pattern in patterns):
            languages.append(language)
    return languages


def detect_qualities(text: str) -> list[str]:
    qualities = []
    for name, patterns in QUALITY_PATTERNS.items():
        if any(pattern in text for pattern in patterns):
            qualities.append(name)
    return qualities


def classify_labels(
    text: str,
    label_map: dict[str, dict[str, Any]],
    single_label: bool = False,
    anchor_map: dict[str, list[str]] | None = None,
    fallback_margin: float = 0.2,
    absolute_no_anchor_score: float = 0.82,
) -> list[str]:
    classifier = get_zero_shot_classifier()
    if not text.strip():
        return []
    if classifier is None:
        return []

    labels = [meta["label"] for meta in label_map.values()]
    try:
        result = classifier(
            text,
            labels,
            multi_label=not single_label,
            hypothesis_template=os.getenv(
                "VIBESTACK_NLP_HYPOTHESIS_TEMPLATE",
                "这个需求主要涉及{}。",
            ),
        )
    except Exception as exc:
        logger.warning("Transformer 分类失败，已回退到规则解析：%s", exc)
        return []

    scores = dict(zip(result.get("labels", []), result.get("scores", [])))
    selected = []
    for key, meta in label_map.items():
        score = float(scores.get(meta["label"], 0))
        threshold = float(meta.get("threshold", 0.45))
        anchors = (anchor_map or {}).get(key, [])
        has_anchor = contains_anchor(text, anchors)
        if score >= threshold and (
            has_anchor or score >= max(threshold + fallback_margin, absolute_no_anchor_score)
        ):
            selected.append((key, score))

    if single_label and not selected:
        best_label = result.get("labels", [None])[0]
        if best_label:
            for key, meta in label_map.items():
                best_score = float(scores.get(best_label, 0))
                if meta["label"] != best_label:
                    continue
                anchors = (anchor_map or {}).get(key, [])
                if best_score >= 0.4 and (
                    contains_anchor(text, anchors)
                    or best_score >= max(float(meta.get("threshold", 0.45)) + fallback_margin, absolute_no_anchor_score)
                ):
                    selected.append((key, float(scores.get(best_label, 0))))
                    break

    return [key for key, _ in sorted(selected, key=lambda item: item[1], reverse=True)]


def contains_anchor(text: str, anchors: list[str]) -> bool:
    if not anchors:
        return False
    lower = text.lower()
    return any(anchor.lower() in lower for anchor in anchors if anchor)


def build_search_queries(
    domains: list[str],
    capabilities: list[str],
    deployments: list[str],
    compliance: list[str],
    languages: list[str],
    text: str,
) -> list[str]:
    queries: list[str] = []
    core_terms: list[str] = []
    is_dashboard = "data_dashboard" in domains or "dashboard" in capabilities or "visualization" in capabilities
    is_knowledge = "knowledge_base" in domains or "knowledge-base" in capabilities or "document-qa" in capabilities
    is_rag = "rag" in domains or "rag" in capabilities
    is_customer_support = "ai-customer-service" in domains or "chatbot" in capabilities

    for domain in domains:
        core_terms.extend(SCENARIO_SEARCH_TERMS.get(domain, [domain]))
    for capability in capabilities:
        core_terms.extend(CAPABILITY_SEARCH_TERMS.get(capability, [capability]))

    core_terms = dedupe(core_terms)
    if core_terms:
        query = " ".join(core_terms[:4]) + " archived:false"
        if languages:
            query += f" language:{languages[0].lower()}"
        queries.append(query)

    if is_knowledge:
        queries.extend(
            [
                "open source knowledge base",
                "open source document qa",
                "self hosted knowledge base" if "self-hosted" in deployments else "knowledge base open source",
            ]
        )
    if is_dashboard:
        queries.extend(
            [
                "open source analytics dashboard",
                "open source data dashboard",
                "open source business intelligence dashboard",
            ]
        )
    if is_rag:
        queries.append("open source rag knowledge base")
    if is_customer_support:
        queries.append("customer support knowledge base open source")
    if "auth" in capabilities or "permission-control" in compliance:
        if is_dashboard:
            queries.append("dashboard rbac auth open source")
        elif is_knowledge or is_rag:
            queries.append("knowledge base rbac")
        else:
            queries.append("open source auth rbac")
    if "api" in capabilities or "sdk" in capabilities:
        if is_dashboard:
            queries.append("embedded analytics sdk")
        elif is_knowledge or is_rag:
            queries.append("knowledge base api sdk")
        else:
            queries.append("open source api sdk")
    if "widget" in capabilities:
        if is_dashboard:
            queries.append("embeddable dashboard widget")
        elif is_knowledge or is_rag:
            queries.append("chat widget knowledge base")
        else:
            queries.append("embeddable widget sdk")
    if "dashboard" in capabilities or is_dashboard:
        queries.append("embedded analytics dashboard")
    if "visualization" in capabilities:
        queries.append("open source chart dashboard")

    plain_text = re.sub(r"[，。；、]", " ", text).strip()
    if plain_text:
        queries.append(plain_text)

    return dedupe([item.strip() for item in queries if item and item.strip()])


def build_refine_suggestions(parsed_query: dict[str, Any], semantic_fill: dict[str, Any] | None = None) -> list[str]:
    suggestions: list[str] = []
    domains = ensure_list(parsed_query.get("userTags", {}).get("domain"))
    capabilities = ensure_list(parsed_query.get("requiredCapabilities"))
    deployments = ensure_list(parsed_query.get("deploymentPreferences"))
    languages = ensure_list(parsed_query.get("languages"))
    is_dashboard = "data_dashboard" in domains or "dashboard" in capabilities or "visualization" in capabilities
    is_knowledge = "knowledge_base" in domains or "knowledge-base" in capabilities or "document-qa" in capabilities
    is_rag = "rag" in domains or "rag" in capabilities
    has_integration_shape = any(item in capabilities for item in ["api", "sdk", "widget"])

    if not has_integration_shape:
        if is_dashboard:
            suggestions.append("可补充仪表盘形态，例如嵌入现有产品、内部运营看板或对外客户报表。")
        elif is_knowledge or is_rag:
            suggestions.append("可补充知识库接入方式，例如 API、SDK、网页组件或独立帮助中心。")
        else:
            suggestions.append("可补充交付形态，例如嵌入现有产品、独立后台或 API 服务。")
    if not deployments:
        suggestions.append("可补充部署方式，例如私有化部署、Docker 或云托管。")
    if not languages:
        suggestions.append("可补充团队熟悉的技术栈，例如 TypeScript、Python。")
    if is_dashboard and "dashboard" in capabilities and "visualization" not in capabilities:
        suggestions.append("可补充核心重点，例如报表分析、实时监控或可嵌入图表组件。")
    if (is_knowledge or is_rag) and "search" not in capabilities and "document-qa" not in capabilities:
        suggestions.append("可补充核心能力，例如文档管理、全文检索或 AI 问答。")

    return suggestions[:3]


SEMANTIC_SLOT_LABELS = {
    "primaryScenario": "核心场景",
    "integrationMode": "接入方式",
    "userSkillLevel": "实现能力",
    "solutionShape": "方案形态",
    "deliveryStage": "交付阶段",
    "deploymentPreference": "部署方式",
    "governancePriority": "治理要求",
    "dashboardMode": "仪表盘形态",
    "dashboardFocus": "核心能力",
    "productMode": "知识库形态",
    "coreCapability": "核心能力",
    "builderPreference": "实现方式",
}

SEMANTIC_VALUE_LABELS = {
    "knowledge_base": "知识库 / 帮助中心",
    "rag": "RAG / 语义检索",
    "ai-customer-service": "智能客服 / 支持系统",
    "saas": "SaaS / 多租户产品",
    "data_dashboard": "数据仪表盘 / 分析看板",
    "admin": "管理后台 / 控制台",
    "auth": "认证 / 权限体系",
    "data_collection": "数据采集 / 爬虫",
    "deployment": "部署 / 私有化",
    "existing_product": "接入现有产品",
    "standalone_system": "独立系统",
    "non_technical": "非技术用户 / 不懂代码",
    "technical": "具备开发能力",
    "embedded_analytics": "嵌入式分析能力",
    "analytics_dashboard": "独立分析看板",
    "embedded_knowledge_capability": "嵌入式知识能力",
    "knowledge_base_platform": "独立知识库平台",
    "support_workspace": "客服工作台",
    "prototype": "先做 MVP",
    "growth": "直接走生产级",
    "hosted": "云托管优先",
    "docker": "Docker 即可",
    "self-hosted": "私有化部署",
    "commercial_safe": "商用合规优先",
    "privacy_first": "隐私与权限优先",
    "ready_made_or_low_code": "现成产品 / 低代码优先",
    "internal_ops_dashboard": "内部运营看板",
    "customer_facing_dashboard": "对外客户报表",
    "analytics_reporting": "报表分析",
    "realtime_monitoring": "实时监控",
    "embedded_components": "可嵌入组件",
    "internal_copilot": "内部知识助手",
    "external_help_center": "对外帮助中心",
    "embedded_rag": "嵌入现有产品",
    "doc_management": "文档管理",
    "search_and_qa": "搜索加问答",
    "api_embedding": "API / SDK 接入",
    "ready_made": "现成产品优先",
    "low_code": "低代码接入",
    "dev_friendly": "开发灵活优先",
}

ANSWER_SLOT_MAP = {
    "dashboard_mode": {"field": "dashboardMode"},
    "dashboard_focus": {"field": "dashboardFocus"},
    "knowledge_base_mode": {"field": "productMode"},
    "knowledge_core_capability": {"field": "coreCapability"},
    "delivery_stage": {"field": "deliveryStage"},
    "deployment_preference": {"field": "deploymentPreference"},
    "builder_preference": {"field": "builderPreference"},
    "governance_priority": {"field": "governancePriority"},
}


def build_semantic_fill(raw_query: str, parsed_query: dict[str, Any], clarification_answers: dict[str, Any] | None = None) -> dict[str, Any]:
    text = str(raw_query or "").strip()
    lower = text.lower()
    clarification_answers = clarification_answers or {}
    domains = ensure_list(parsed_query.get("userTags", {}).get("domain"))
    required_capabilities = ensure_list(parsed_query.get("requiredCapabilities"))
    deployments = ensure_list(parsed_query.get("deploymentPreferences"))
    compliance = ensure_list(parsed_query.get("complianceNeeds"))
    pain_points = ensure_list(parsed_query.get("painPoints"))
    stage = str(parsed_query.get("stage") or "unknown")
    scenario = detect_primary_semantic_scenario(text, domains)

    explicit_slots: list[dict[str, Any]] = []
    inferred_slots: list[dict[str, Any]] = []

    explicit_integration_mode = (
        "existing_product"
        if any(word in text for word in ["接入", "接一个", "接个", "接到", "集成", "嵌入"])
        else "standalone_system"
        if any(word in text for word in ["独立", "单独", "后台", "平台"])
        else ""
    )
    inferred_integration_mode = (
        "existing_product"
        if not explicit_integration_mode
        and (
            any(word in text for word in ["商家登录后", "用户登录后", "客户登录后", "登录后看到", "给客户看报表", "给商家看报表", "商家后台", "客户后台"])
            or (
                any(word in text for word in ["商家", "客户", "租户"])
                and any(word in text for word in ["报表", "仪表盘", "看板"])
            )
            or (
                any(word in lower for word in ["dashboard", "analytics"])
                and any(word in text for word in ["商家", "客户", "租户"])
            )
        )
        else ""
    )
    integration_mode = explicit_integration_mode or inferred_integration_mode
    user_skill_level = (
        "non_technical"
        if any(word in text for word in ["不懂代码", "不会写代码", "no code", "低代码"])
        else "technical"
        if ensure_list(parsed_query.get("languages"))
        else ""
    )

    if scenario:
        scenario_is_explicit = (
            (scenario == "data_dashboard" and any(word in text.lower() for word in ["仪表盘", "看板", "报表", "图表", "dashboard", "analytics"]))
            or (scenario == "knowledge_base" and any(word in text for word in ["知识库", "帮助中心", "文档"]))
            or (scenario == "rag" and any(word in text.lower() for word in ["rag", "语义检索", "向量检索", "embedding"]))
            or (scenario == "ai-customer-service" and (any(word in text for word in ["客服", "支持机器人", "聊天机器人", "工单"]) or any(word in text.lower() for word in ["helpdesk", "ticket"])))
        )
        slot = create_semantic_slot(
            field="primaryScenario",
            value=scenario,
            source="explicit" if scenario_is_explicit else "inferred",
            confidence=0.96 if scenario_is_explicit else float(parsed_query.get("confidence") or 0.72),
            rationale="" if scenario_is_explicit else "基于 Transformer 分类与能力标签推断核心场景。",
        )
        (explicit_slots if scenario_is_explicit else inferred_slots).append(slot)

    if explicit_integration_mode:
        explicit_slots.append(create_semantic_slot("integrationMode", explicit_integration_mode, "explicit", 0.95))
    elif inferred_integration_mode:
        inferred_slots.append(
            create_semantic_slot(
                "integrationMode",
                inferred_integration_mode,
                "inferred",
                0.78,
                "用户描述的是现有 SaaS / 产品中的登录后报表体验，更像嵌入现有产品的能力。",
            )
        )
    if user_skill_level:
        explicit_slots.append(create_semantic_slot("userSkillLevel", user_skill_level, "explicit", 0.96))

    if scenario == "data_dashboard":
        inferred_slots.append(
            create_semantic_slot(
                "solutionShape",
                "embedded_analytics" if integration_mode == "existing_product" else "analytics_dashboard",
                "inferred",
                0.84 if integration_mode == "existing_product" else 0.72,
                "当前表达更像仪表盘能力接入，而不是单独建设新的业务系统。" if integration_mode == "existing_product" else "当前更像独立的分析看板或 BI 面板。",
            )
        )
    elif scenario in ["knowledge_base", "rag"]:
        inferred_slots.append(
            create_semantic_slot(
                "solutionShape",
                "embedded_knowledge_capability" if integration_mode == "existing_product" else "knowledge_base_platform",
                "inferred",
                0.82 if integration_mode == "existing_product" else 0.72,
                "当前更像把知识或问答能力接入到现有产品里。" if integration_mode == "existing_product" else "当前更像搭建独立知识库平台。",
            )
        )
    elif scenario == "ai-customer-service":
        inferred_slots.append(
            create_semantic_slot(
                "solutionShape",
                "support_workspace",
                "inferred",
                0.7,
                "更像客服工作台、知识能力与机器人能力的组合系统。",
            )
        )

    if stage != "unknown":
        stage_explicit = any(word in text.lower() for word in ["mvp", "原型", "试水", "快速上线", "生产", "企业级", "长期扩展"])
        slot = create_semantic_slot(
            "deliveryStage",
            stage,
            "explicit" if stage_explicit else "inferred",
            0.92 if stage_explicit else 0.68,
            "" if stage_explicit else "结合需求表达与阶段规则做的保守推断。",
        )
        (explicit_slots if stage_explicit else inferred_slots).append(slot)

    if deployments:
        deployment_explicit = any(word in text.lower() for word in ["私有化", "docker", "容器", "云托管", "自部署", "本地部署"])
        slot = create_semantic_slot(
            "deploymentPreference",
            deployments[0],
            "explicit" if deployment_explicit else "inferred",
            0.93 if deployment_explicit else 0.66,
            "" if deployment_explicit else "根据运维诉求与部署关键词保守推断。",
        )
        (explicit_slots if deployment_explicit else inferred_slots).append(slot)

    if user_skill_level == "non_technical" or "learning" in pain_points:
        inferred_slots.append(
            create_semantic_slot(
                "builderPreference",
                "ready_made_or_low_code",
                "inferred",
                0.84,
                "用户强调不懂代码或低学习成本，更适合现成产品与低代码方案。",
            )
        )

    if "privacy" in compliance:
        inferred_slots.append(create_semantic_slot("governancePriority", "privacy_first", "inferred", 0.76, "当前需求更关注私有化、权限与数据可控。"))
    elif "commercial-friendly" in compliance:
        inferred_slots.append(create_semantic_slot("governancePriority", "commercial_safe", "inferred", 0.7, "当前需求更关注商用协议与合规风险。"))

    for question_id, info in ANSWER_SLOT_MAP.items():
        answer_value = clarification_answers.get(question_id)
        if not answer_value:
            continue
        explicit_slots.append(
            create_semantic_slot(
                info["field"],
                str(answer_value),
                "explicit",
                0.99,
                "用户已通过澄清步骤明确给出该槽位答案。",
            )
        )

    missing_question_ids: list[str] = []
    if scenario == "data_dashboard":
        if not clarification_answers.get("dashboard_mode"):
            missing_question_ids.append("dashboard_mode")
        if not clarification_answers.get("dashboard_focus"):
            missing_question_ids.append("dashboard_focus")
    if scenario in ["knowledge_base", "rag"]:
        if not clarification_answers.get("knowledge_base_mode"):
            missing_question_ids.append("knowledge_base_mode")
        if not any(re.search(r"(knowledge-base|document|rag|search|retrieval)", str(item or "")) for item in required_capabilities) and not clarification_answers.get("knowledge_core_capability"):
            missing_question_ids.append("knowledge_core_capability")
    if stage == "unknown" and not clarification_answers.get("delivery_stage"):
        missing_question_ids.append("delivery_stage")
    if not deployments and not clarification_answers.get("deployment_preference"):
        missing_question_ids.append("deployment_preference")
    if (user_skill_level == "non_technical" or "learning" in pain_points) and not clarification_answers.get("builder_preference"):
        missing_question_ids.append("builder_preference")
    if not compliance and not any(word in text for word in ["商用", "隐私", "权限", "审计", "协议"]) and not clarification_answers.get("governance_priority"):
        missing_question_ids.append("governance_priority")

    overall_intent = {
        "primaryScenario": scenario,
        "integrationMode": next((item.get("value") for item in explicit_slots + inferred_slots if item.get("field") == "integrationMode"), integration_mode),
        "userSkillLevel": user_skill_level,
        "solutionShape": next((item.get("value") for item in inferred_slots if item.get("field") == "solutionShape"), ""),
    }

    explicit_slots = dedupe(explicit_slots)
    inferred_slots = dedupe(inferred_slots)
    missing_question_ids = dedupe(missing_question_ids)

    return {
        "summary": build_semantic_summary(explicit_slots, inferred_slots, overall_intent),
        "explicitSlots": explicit_slots,
        "inferredSlots": inferred_slots,
        "missingQuestionIds": missing_question_ids,
        "overallIntent": overall_intent,
        "confidence": estimate_confidence(domains, ensure_list(parsed_query.get("requiredCapabilities")), deployments, ensure_list(parsed_query.get("languages")), stage),
    }


def create_semantic_slot(field: str, value: str, source: str = "inferred", confidence: float = 0.7, rationale: str = "") -> dict[str, Any]:
    return {
        "field": field,
        "label": SEMANTIC_SLOT_LABELS.get(field, field),
        "value": value,
        "displayValue": display_value(value),
        "source": source,
        "confidence": round(min(1, max(0, float(confidence))), 2),
        "rationale": rationale,
    }


def display_value(value: Any) -> str:
    return SEMANTIC_VALUE_LABELS.get(str(value or ""), str(value or ""))


def build_semantic_summary(explicit_slots: list[dict[str, Any]], inferred_slots: list[dict[str, Any]], overall_intent: dict[str, Any]) -> str:
    parts: list[str] = []
    if overall_intent.get("primaryScenario"):
        parts.append(f"核心场景更像{display_value(overall_intent.get('primaryScenario'))}")
    if overall_intent.get("integrationMode"):
        parts.append(f"当前更偏{display_value(overall_intent.get('integrationMode'))}")
    if overall_intent.get("solutionShape"):
        parts.append(f"方案形态推断为{display_value(overall_intent.get('solutionShape'))}")
    if not explicit_slots and not inferred_slots:
        return "已完成规则级语义填充，但当前信息仍然偏少。"
    return f"已完成语义填充：{'，'.join(parts)}。"


def detect_primary_scenario(raw_text: str, data: Any) -> str:
    text = str(raw_text or "")
    if isinstance(data, dict):
        semantic_fill = data.get("semanticFill") or {}
        overall = semantic_fill.get("overallIntent") or {}
        if overall.get("primaryScenario"):
            return str(overall.get("primaryScenario"))
        user_tags = data.get("userTags") or {}
        domains = ensure_list(user_tags.get("domain"))
        if domains:
            return str(domains[0])
        constraints = data.get("constraints") or {}
        if isinstance(constraints, dict):
            semantic_fill = constraints.get("semanticFill") or {}
            overall = semantic_fill.get("overallIntent") or {}
            if overall.get("primaryScenario"):
                return str(overall.get("primaryScenario"))
    lower = text.lower()
    if any(word in text for word in ["数据仪表盘", "仪表盘", "报表", "看板", "图表"]) or any(word in lower for word in ["dashboard", "analytics"]):
        return "data_dashboard"
    if any(word in text for word in ["知识库", "帮助中心", "文档问答"]):
        return "knowledge_base"
    if any(word in text for word in ["客服", "客户支持", "聊天机器人"]):
        return "ai-customer-service"
    return ""


def detect_primary_semantic_scenario(text: str, domains: list[str]) -> str:
    prioritized = prioritize_domain_labels(domains, text, [])
    return str(prioritized[0] if prioritized else "").strip()


def prioritize_domain_labels(domains: list[str], text: str, capabilities: list[str] | None = None) -> list[str]:
    unique_domains = dedupe([str(item or "").strip() for item in domains if str(item or "").strip()])
    if len(unique_domains) <= 1:
        return unique_domains

    capability_list = [str(item or "").strip().lower() for item in ensure_list(capabilities)]
    lower = str(text or "").lower()
    has_dashboard = any(word in text for word in ["数据仪表盘", "仪表盘", "数据看板", "运营看板", "报表", "图表", "可视化"]) or any(word in lower for word in ["dashboard", "analytics", " bi "])
    has_saas = any(word in text for word in ["多租户", "商家", "租户", "saas", "SaaS"]) or "multi-tenant" in capability_list
    has_help_center = any(word in text for word in ["知识库", "帮助中心", "FAQ", "文档", "搜文档", "文档搜索", "全文检索", "自助"]) or "help center" in lower
    has_ticket = any(word in text for word in ["工单"]) or any(word in lower for word in ["ticket", "helpdesk"])
    has_support_workspace = any(word in text for word in ["客服", "智能客服", "在线客服", "人工客服", "坐席", "会话", "聊天机器人", "公众号", "微信"])
    help_center_fallback_ticket = has_help_center and has_ticket and not has_support_workspace

    def score(label: str) -> int:
        if label == "data_dashboard":
            return (
                (5 if has_dashboard else 0)
                + (4 if has_saas and has_dashboard else 0)
                + (2 if "dashboard" in capability_list else 0)
                + (1 if "visualization" in capability_list else 0)
            )
        if label == "saas":
            return (
                (4 if has_saas else 0)
                + (1 if has_saas and has_dashboard else 0)
                + (2 if "multi-tenant" in capability_list else 0)
            )
        if label == "knowledge_base":
            return (
                (5 if has_help_center else 0)
                + (4 if help_center_fallback_ticket else 0)
                + (2 if "knowledge-base" in capability_list else 0)
                + (1 if "document-qa" in capability_list else 0)
                + (1 if "search" in capability_list else 0)
            )
        if label == "ai-customer-service":
            return (
                (6 if has_support_workspace else 0)
                + (1 if has_ticket else 0)
                + (2 if "chatbot" in capability_list and has_support_workspace else 0)
                - (4 if help_center_fallback_ticket else 0)
            )
        return 0

    scored = [
        {
            "label": label,
            "score": score(label),
            "index": index,
        }
        for index, label in enumerate(unique_domains)
    ]
    scored.sort(key=lambda item: (-item["score"], item["index"]))
    return [item["label"] for item in scored]


def build_prompt_focus(scenario: str) -> str:
    if scenario == "data_dashboard":
        return "请优先输出数据接入、指标设计、查询接口、图表组件、权限控制、嵌入集成与部署配置。"
    if scenario in ["knowledge_base", "rag"]:
        return "请优先输出知识接入流程、数据导入、权限控制、检索问答、嵌入方式与部署配置。"
    if scenario == "ai-customer-service":
        return "请优先输出会话入口、知识接入、工单协同、权限体系、消息链路与部署配置。"
    return "请优先输出核心模块拆分、接入边界、权限与部署配置。"


def build_repo_signals(parsed_query: dict[str, Any]) -> list[str]:
    domains = ensure_list(parsed_query.get("userTags", {}).get("domain"))
    capabilities = ensure_list(parsed_query.get("requiredCapabilities"))
    deployments = ensure_list(parsed_query.get("deploymentPreferences"))

    signals = []
    for domain in domains:
        signals.extend(SCENARIO_SEARCH_TERMS.get(domain, [domain]))
    for capability in capabilities:
        signals.extend(CAPABILITY_SEARCH_TERMS.get(capability, [capability]))
    if "self-hosted" in deployments:
        signals.append("self-hosted")

    return [signal.lower() for signal in dedupe(signals)]


def estimate_confidence(domains: list[str], capabilities: list[str], deployments: list[str], languages: list[str], stage: str) -> float:
    confidence = 0.4
    if domains:
        confidence += 0.18
    if capabilities:
        confidence += 0.18
    if deployments:
        confidence += 0.08
    if languages:
        confidence += 0.06
    if stage != "unknown":
        confidence += 0.05
    return round(min(0.95, confidence), 2)


def merged_payload(request: NlpRequest) -> dict[str, Any]:
    payload = {}
    if isinstance(request.input, dict):
        payload.update(request.input)
    if request.userPrompt:
        payload.update(parse_json_like(request.userPrompt))
    return payload


def parse_json_like(value: str) -> dict[str, Any]:
    raw = str(value or "").strip()
    if not raw:
        return {}
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError:
        return {}


def ensure_list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def merge_ranked(primary: list[Any], secondary: list[Any]) -> list[Any]:
    return dedupe([*primary, *secondary])


def dedupe(items: list[Any]) -> list[Any]:
    result = []
    seen = set()
    for item in items:
        key = json.dumps(item, ensure_ascii=False, sort_keys=True) if isinstance(item, dict) else str(item)
        if not item or key in seen:
            continue
        seen.add(key)
        result.append(item)
    return result


@lru_cache(maxsize=1)
def get_zero_shot_classifier():
    try:
        from transformers import pipeline
    except Exception as exc:
        logger.warning("未安装 transformers，插件将退回规则解析：%s", exc)
        return None

    model_name = os.getenv("VIBESTACK_NLP_ZERO_SHOT_MODEL", "MoritzLaurer/mDeBERTa-v3-base-mnli-xnli")
    device = os.getenv("VIBESTACK_NLP_DEVICE", "-1")
    device_id = int(device) if re.fullmatch(r"-?\d+", device or "") else -1

    try:
        logger.info("加载 zero-shot 模型：%s", model_name)
        return pipeline("zero-shot-classification", model=model_name, device=device_id)
    except Exception as exc:
        logger.warning("加载 Transformer 模型失败，将退回规则解析：%s", exc)
        return None
