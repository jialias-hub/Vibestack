const { URL } = require("node:url");

const NETWORK_VERIFICATION_SCHEMA_VERSION = "school_safety_time_fact_network_verification_v0";

const FACT_TYPE_HOST_WHITELIST = {
  holiday_window: ["gov.cn", "hangzhou.gov.cn", "yuhang.gov.cn"],
  special_campaign_window: ["moe.gov.cn", "jyt.zj.gov.cn", "edu.hangzhou.gov.cn", "hangzhou.gov.cn", "yuhang.gov.cn", "gov.cn"],
  warning_status: ["12379.cn", "cma.gov.cn", "zj.cma.gov.cn", "hangzhou.gov.cn", "yuhang.gov.cn"],
  weather_now: ["cma.gov.cn", "zj.cma.gov.cn", "hangzhou.gov.cn", "yuhang.gov.cn"],
  temporary_notice: ["yuhang.gov.cn", "hangzhou.gov.cn", "edu.hangzhou.gov.cn", "safety.hangzhou.gov.cn"],
  ad_hoc_incident: ["yuhang.gov.cn", "hangzhou.gov.cn", "safety.hangzhou.gov.cn", "mem.gov.cn"]
};

const SUPPORTED_FACT_TYPES = new Set([
  "holiday_window",
  "special_campaign_window",
  "warning_status",
  "weather_now",
  "temporary_notice",
  "ad_hoc_incident"
]);

function normalizeText(rawText) {
  return String(rawText || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function unique(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

function includesAny(text, tokens) {
  return tokens.some((token) => token && text.includes(token));
}

function buildChineseDateVariants(isoDate) {
  if (!isoDate) {
    return [];
  }

  const datePart = isoDate.slice(0, 10);
  const matched = datePart.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!matched) {
    return [datePart];
  }

  const year = matched[1];
  const month = String(Number(matched[2]));
  const day = String(Number(matched[3]));

  return unique([
    datePart,
    `${year}年${month}月${day}日`,
    `${year}.${matched[2]}.${matched[3]}`,
    `${year}/${matched[2]}/${matched[3]}`
  ]);
}

function buildResult(fields = {}) {
  return {
    schemaVersion: NETWORK_VERIFICATION_SCHEMA_VERSION,
    performed: false,
    checkedAt: null,
    sourceUrl: null,
    sourceMode: null,
    sourceState: null,
    matched: false,
    reasonCode: "verification_skipped",
    observedEffectiveFrom: null,
    observedEffectiveTo: null,
    observedStatus: "pending_review",
    candidates: [],
    value: null,
    failureCategory: null,
    providerAttempt: null,
    providerAttempts: [],
    fallbackAttempt: null,
    ...fields
  };
}

function matchesWhitelistedHost(hostname, allowedHosts) {
  return allowedHosts.some((allowedHost) => hostname === allowedHost || hostname.endsWith(`.${allowedHost}`));
}

function buildCandidateSources(timeFact, sourceRegistryMap) {
  const sourceIds = unique([timeFact.sourceId, ...(timeFact.sourceRefs || [])]);

  return sourceIds
    .map((sourceId) => sourceRegistryMap.get(sourceId))
    .filter(Boolean)
    .flatMap((source) => {
      const urls = unique([source.url, ...(source.officialChannels || [])]);
      return urls.map((url) => ({
        source,
        url
      }));
    });
}

function filterWhitelistedCandidates(timeFact, candidates) {
  const allowedHosts = FACT_TYPE_HOST_WHITELIST[timeFact.factType] || [];

  return candidates.filter((candidate) => {
    try {
      const hostname = new URL(candidate.url).hostname;
      return matchesWhitelistedHost(hostname, allowedHosts);
    } catch (_error) {
      return false;
    }
  });
}

function compareObservedWindow(left, right) {
  return left.observedStatus === right.observedStatus
    && (left.observedEffectiveFrom || null) === (right.observedEffectiveFrom || null)
    && (left.observedEffectiveTo || null) === (right.observedEffectiveTo || null);
}

function collectHolidayTokens(timeFact) {
  return unique([
    timeFact.value?.holidayName,
    timeFact.value?.label
  ]);
}

function collectCampaignTokens(timeFact) {
  return unique([
    timeFact.value?.campaignName,
    timeFact.value?.label
  ]);
}

function collectWarningTokens(timeFact) {
  const warningTag = timeFact.value?.warningTag || (timeFact.warningTags || [])[0] || "";
  const normalizedTag = warningTag.replace(/_candidate$/g, "");

  return unique([
    timeFact.value?.label,
    warningTag,
    normalizedTag,
    normalizedTag.replace(/_/g, ""),
    normalizedTag.replace(/_/g, " ")
  ]);
}

function collectWeatherTokens(timeFact) {
  const values = [
    timeFact.value?.label,
    timeFact.value?.condition,
    timeFact.value?.wind,
    ...(timeFact.candidateKeywords || [])
  ];

  if (Number.isFinite(timeFact.value?.temperatureHigh)) {
    values.push(`${timeFact.value.temperatureHigh}度`);
    values.push(`${timeFact.value.temperatureHigh} 度`);
  }

  if (Number.isFinite(timeFact.value?.humidityAverage)) {
    values.push(`${timeFact.value.humidityAverage}%`);
    values.push(`相对湿度${timeFact.value.humidityAverage}%`);
    values.push(`平均相对湿度${timeFact.value.humidityAverage}%`);
  }

  return unique(values);
}

function collectTemporaryNoticeTokens(timeFact, source) {
  return unique([
    source?.title,
    source?.documentNumber,
    timeFact.value?.label,
    timeFact.value?.issuer,
    timeFact.value?.action,
    ...(timeFact.candidateKeywords || [])
  ]);
}

function collectIncidentTokens(timeFact) {
  const incidentType = String(timeFact.value?.incidentType || "").replace(/_candidate$/g, "");

  return unique([
    timeFact.value?.label,
    timeFact.value?.incidentType,
    incidentType,
    incidentType.replace(/_/g, " "),
    incidentType.replace(/_/g, ""),
    ...(timeFact.candidateKeywords || [])
  ]);
}

function analyzeHolidayWindow(text, timeFact, requestTime) {
  const titleMatched = includesAny(text, collectHolidayTokens(timeFact));
  const dateTokens = unique([
    ...(timeFact.value?.holidayDates || []).flatMap(buildChineseDateVariants),
    ...buildChineseDateVariants(timeFact.effectiveFrom),
    ...buildChineseDateVariants(timeFact.effectiveTo)
  ]);
  const dateMatched = dateTokens.length === 0 || dateTokens.some((token) => text.includes(token));

  if (!titleMatched) {
    return buildResult({
      matched: false,
      reasonCode: "official_page_no_match",
      observedStatus: "missing"
    });
  }

  if (!dateMatched) {
    return buildResult({
      matched: true,
      reasonCode: "official_page_missing_window_detail",
      observedStatus: "pending_review"
    });
  }

  const currentMs = new Date(requestTime).getTime();
  const effectiveToMs = timeFact.effectiveTo ? new Date(timeFact.effectiveTo).getTime() : Number.POSITIVE_INFINITY;

  return buildResult({
    matched: true,
    reasonCode: "matched_official_holiday_notice",
    observedEffectiveFrom: timeFact.effectiveFrom || null,
    observedEffectiveTo: timeFact.effectiveTo || null,
    observedStatus: currentMs <= effectiveToMs ? "active" : "expired"
  });
}

function analyzeSpecialCampaignWindow(text, timeFact, requestTime) {
  const campaignMatched = includesAny(text, collectCampaignTokens(timeFact));
  if (!campaignMatched) {
    return buildResult({
      matched: false,
      reasonCode: "official_page_no_match",
      observedStatus: "missing"
    });
  }

  const dateTokens = unique([
    ...buildChineseDateVariants(timeFact.effectiveFrom),
    ...buildChineseDateVariants(timeFact.effectiveTo)
  ]);
  const dateMatched = dateTokens.length === 0 || dateTokens.some((token) => text.includes(token));
  if (!dateMatched) {
    return buildResult({
      matched: true,
      reasonCode: "official_page_missing_window_detail",
      observedStatus: "pending_review"
    });
  }

  const currentMs = new Date(requestTime).getTime();
  const effectiveToMs = timeFact.effectiveTo ? new Date(timeFact.effectiveTo).getTime() : Number.POSITIVE_INFINITY;

  return buildResult({
    matched: true,
    reasonCode: "matched_official_campaign_notice",
    observedEffectiveFrom: timeFact.effectiveFrom || null,
    observedEffectiveTo: timeFact.effectiveTo || null,
    observedStatus: currentMs <= effectiveToMs ? "active" : "expired"
  });
}

function analyzeWarningStatus(text, timeFact) {
  const warningMatched = includesAny(text, collectWarningTokens(timeFact)) || text.includes("预警");
  if (!warningMatched) {
    return buildResult({
      matched: false,
      reasonCode: "official_page_no_match",
      observedStatus: "missing"
    });
  }

  if (includesAny(text, ["解除", "取消", "终止"])) {
    return buildResult({
      matched: true,
      reasonCode: "matched_official_warning_release",
      observedStatus: "expired"
    });
  }

  if (includesAny(text, ["发布", "继续", "维持", "生效", "升级", "预警信号"])) {
    return buildResult({
      matched: true,
      reasonCode: "matched_official_warning_status",
      observedEffectiveFrom: timeFact.effectiveFrom || null,
      observedEffectiveTo: timeFact.effectiveTo || null,
      observedStatus: "active"
    });
  }

  return buildResult({
    matched: true,
    reasonCode: "official_warning_pending_review",
    observedStatus: "pending_review"
  });
}

function analyzeWeatherNow(text, timeFact, requestTime) {
  const weatherTokens = collectWeatherTokens(timeFact);
  const conditionMatched = includesAny(text, unique([timeFact.value?.condition, ...(timeFact.candidateKeywords || [])]));
  const metricMatched = includesAny(text, weatherTokens.filter(Boolean));

  if (!conditionMatched && !metricMatched) {
    return buildResult({
      matched: false,
      reasonCode: "official_page_no_match",
      observedStatus: "missing"
    });
  }

  if (!conditionMatched || !metricMatched) {
    return buildResult({
      matched: false,
      reasonCode: "official_weather_now_partial_match",
      observedStatus: "pending_review"
    });
  }

  const currentMs = new Date(requestTime).getTime();
  const effectiveToMs = timeFact.effectiveTo ? new Date(timeFact.effectiveTo).getTime() : Number.POSITIVE_INFINITY;

  return buildResult({
    matched: true,
    reasonCode: "matched_official_weather_now",
    observedEffectiveFrom: timeFact.effectiveFrom || null,
    observedEffectiveTo: timeFact.effectiveTo || null,
    observedStatus: currentMs <= effectiveToMs ? "active" : "expired"
  });
}

function analyzeTemporaryNotice(text, timeFact, source, requestTime) {
  const sourceTitle = String(source?.title || "");
  const sourceMatched = includesAny(text, unique([source?.title, source?.documentNumber, timeFact.value?.issuer]));
  const actionMatched = includesAny(text, unique([timeFact.value?.action, ...(timeFact.candidateKeywords || [])]));
  const noticeTokenMatched = includesAny(text, collectTemporaryNoticeTokens(timeFact, source));
  const explicitNoticeCue = includesAny(text, ["通知", "通告", "公告", "决定"]) || /〔\d{4}〕/.test(text);

  if (sourceTitle.includes("指导意见") && !explicitNoticeCue) {
    return buildResult({
      matched: false,
      reasonCode: "guidance_only_not_executable_notice",
      observedStatus: "pending_review"
    });
  }

  if (!noticeTokenMatched) {
    return buildResult({
      matched: false,
      reasonCode: "official_page_no_match",
      observedStatus: "missing"
    });
  }

  if (!(sourceMatched && actionMatched && explicitNoticeCue)) {
    return buildResult({
      matched: false,
      reasonCode: "temporary_notice_insufficient_binding_detail",
      observedStatus: "pending_review"
    });
  }

  const currentMs = new Date(requestTime).getTime();
  const effectiveToMs = timeFact.effectiveTo ? new Date(timeFact.effectiveTo).getTime() : Number.POSITIVE_INFINITY;

  return buildResult({
    matched: true,
    reasonCode: "matched_official_temporary_notice",
    observedEffectiveFrom: timeFact.effectiveFrom || null,
    observedEffectiveTo: timeFact.effectiveTo || null,
    observedStatus: currentMs <= effectiveToMs ? "active" : "expired"
  });
}

function analyzeAdHocIncident(text, timeFact, requestTime) {
  const incidentMatched = includesAny(text, collectIncidentTokens(timeFact));
  const officialBulletinMatched = includesAny(text, ["情况通报", "官方通报", "应急", "公安", "卫健", "处置"]);
  const unresolvedSensitiveCue = includesAny(text, [
    "原因正在调查",
    "原因尚在调查",
    "伤亡情况待核实",
    "伤亡情况正在核实",
    "责任正在调查",
    "责任尚待查明"
  ]);

  if (!incidentMatched || !officialBulletinMatched) {
    return buildResult({
      matched: false,
      reasonCode: "official_page_no_match",
      observedStatus: "missing"
    });
  }

  if (unresolvedSensitiveCue) {
    return buildResult({
      matched: false,
      reasonCode: "incident_sensitive_detail_unconfirmed",
      observedStatus: "pending_review"
    });
  }

  const currentMs = new Date(requestTime).getTime();
  const effectiveToMs = timeFact.effectiveTo ? new Date(timeFact.effectiveTo).getTime() : Number.POSITIVE_INFINITY;

  return buildResult({
    matched: true,
    reasonCode: "matched_official_ad_hoc_incident",
    observedEffectiveFrom: timeFact.effectiveFrom || null,
    observedEffectiveTo: timeFact.effectiveTo || null,
    observedStatus: currentMs <= effectiveToMs ? "active" : "expired"
  });
}

function analyzeOfficialContent(payload, context) {
  if (payload && typeof payload === "object" && !Array.isArray(payload) && Object.prototype.hasOwnProperty.call(payload, "matched")) {
    return buildResult(payload);
  }

  const text = normalizeText(payload?.body || payload?.text || payload || "");
  if (!text) {
    return buildResult({
      matched: false,
      reasonCode: "empty_response_body",
      observedStatus: "pending_review"
    });
  }

  if (context.timeFact.factType === "holiday_window") {
    return analyzeHolidayWindow(text, context.timeFact, context.requestTime);
  }
  if (context.timeFact.factType === "special_campaign_window") {
    return analyzeSpecialCampaignWindow(text, context.timeFact, context.requestTime);
  }
  if (context.timeFact.factType === "warning_status") {
    return analyzeWarningStatus(text, context.timeFact);
  }
  if (context.timeFact.factType === "weather_now") {
    return analyzeWeatherNow(text, context.timeFact, context.requestTime);
  }
  if (context.timeFact.factType === "temporary_notice") {
    return analyzeTemporaryNotice(text, context.timeFact, context.source, context.requestTime);
  }
  if (context.timeFact.factType === "ad_hoc_incident") {
    return analyzeAdHocIncident(text, context.timeFact, context.requestTime);
  }

  return buildResult({
    reasonCode: "unsupported_fact_type",
    observedStatus: "pending_review"
  });
}

async function tryStructuredWeatherProvider(weatherFactProvider, timeFact, requestTime, region, regionLabel) {
  if (!weatherFactProvider) {
    return buildResult({
      sourceMode: "unavailable",
      sourceState: "unavailable",
      reasonCode: "weather_provider_missing",
      failureCategory: "config_missing",
      providerAttempt: {
        sourceMode: "unavailable",
        sourceState: "unavailable",
        reasonCode: "weather_provider_missing",
        failureCategory: "config_missing",
        performed: false
      }
    });
  }

  const providerRunner = timeFact.factType === "weather_now"
    ? weatherFactProvider.resolveWeatherNow
    : (timeFact.factType === "warning_status" ? weatherFactProvider.resolveWarningStatus : null);

  if (typeof providerRunner !== "function") {
    return null;
  }

  const providerResult = await providerRunner({
    timeFact,
    requestTime,
    region: region || null,
    regionLabel: regionLabel || null
  });

  if (!providerResult) {
    return buildResult({
      sourceMode: "unavailable",
      sourceState: "unavailable",
      reasonCode: "provider_result_missing",
      failureCategory: "provider_request_failed",
      providerAttempt: {
        sourceMode: "unavailable",
        sourceState: "unavailable",
        reasonCode: "provider_result_missing",
        failureCategory: "provider_request_failed",
        performed: false
      }
    });
  }

  return buildResult({
    ...providerResult,
    providerAttempt: providerResult.providerAttempt || {
      sourceMode: providerResult.sourceMode || "unavailable",
      sourceState: providerResult.sourceState || "unavailable",
      reasonCode: providerResult.reasonCode || "provider_result_missing",
      failureCategory: providerResult.failureCategory || null,
      performed: providerResult.performed === true,
      checkedAt: providerResult.checkedAt || null,
      sourceUrl: providerResult.sourceUrl || null,
      providerAudit: providerResult.providerAudit || null
    },
    providerAttempts: Array.isArray(providerResult.providerAttempts)
      ? providerResult.providerAttempts
      : []
  });
}

function createDefaultTransport(fetchImpl) {
  return async function fetchTransport({ url }) {
    if (typeof fetchImpl !== "function") {
      throw new Error("fetch_unavailable");
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetchImpl(url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": "school-safety-api/0.1"
        }
      });

      return {
        ok: response.ok,
        status: response.status,
        body: await response.text()
      };
    } finally {
      clearTimeout(timer);
    }
  };
}

function createTimeFactNetworkVerifier(options = {}) {
  const now = typeof options.now === "function" ? options.now : () => new Date().toISOString();
  const transport = options.transport || createDefaultTransport(options.fetchImpl || globalThis.fetch);
  const weatherFactProvider = options.weatherFactProvider || null;

  return {
    async verifyTimeFact({ timeFact, sourceRegistryMap, requestTime, region = null, regionLabel = null }) {
      if (!SUPPORTED_FACT_TYPES.has(timeFact.factType)) {
        return buildResult({
          reasonCode: "unsupported_fact_type",
          observedStatus: "pending_review"
        });
      }

      let providerResult = null;
      if (timeFact.factType === "weather_now" || timeFact.factType === "warning_status") {
        try {
          providerResult = await tryStructuredWeatherProvider(weatherFactProvider, timeFact, requestTime, region, regionLabel);
          if (providerResult?.performed && providerResult?.matched && providerResult?.sourceState === "verified") {
            return buildResult({
              ...providerResult,
              checkedAt: providerResult.checkedAt || now(),
              sourceMode: providerResult.sourceMode || "api_primary",
              sourceState: providerResult.sourceState || "verified",
              value: providerResult.value || null,
              candidates: providerResult.candidates || [],
              providerAttempt: providerResult.providerAttempt || null,
              providerAttempts: Array.isArray(providerResult.providerAttempts)
                ? providerResult.providerAttempts
                : [],
              fallbackAttempt: {
                attempted: false,
                used: false,
                reasonCode: "fallback_not_needed"
              }
            });
          }
        } catch (_error) {
          // 结构化主源失败后继续走网页抓取兜底，不在这里打断主链。
        }
      }

      const allCandidates = buildCandidateSources(timeFact, sourceRegistryMap);
      const whitelistedCandidates = filterWhitelistedCandidates(timeFact, allCandidates);

      if (whitelistedCandidates.length === 0) {
        return buildResult({
          performed: false,
          checkedAt: now(),
          reasonCode: "source_not_whitelisted",
          observedStatus: "pending_review",
          candidates: allCandidates.map((candidate) => ({
            sourceId: candidate.source.sourceId,
            sourceUrl: candidate.url
          })),
          failureCategory: providerResult?.failureCategory || null,
          providerAttempt: providerResult?.providerAttempt || null,
          providerAttempts: Array.isArray(providerResult?.providerAttempts)
            ? providerResult.providerAttempts
            : [],
          fallbackAttempt: {
            attempted: false,
            used: false,
            reasonCode: "fallback_not_available"
          }
        });
      }

      const candidateResults = [];

      for (const candidate of whitelistedCandidates) {
        try {
          const transportResult = await transport({
            url: candidate.url,
            source: candidate.source,
            factType: timeFact.factType,
            timeFact,
            requestTime
          });

          const analyzed = analyzeOfficialContent(transportResult, {
            timeFact,
            requestTime,
            source: candidate.source
          });

          candidateResults.push({
            ...analyzed,
            performed: true,
            checkedAt: now(),
            sourceUrl: candidate.url,
            sourceId: candidate.source.sourceId
          });
        } catch (_error) {
          candidateResults.push(buildResult({
            performed: false,
            checkedAt: now(),
            sourceUrl: candidate.url,
            reasonCode: "network_fetch_failed",
            observedStatus: "pending_review"
          }));
        }
      }

      const matchedCandidates = candidateResults.filter((item) => item.matched);

      if (matchedCandidates.length === 0) {
        const successfulCandidate = candidateResults.find((item) => item.performed);
        const providerFallbackReason = providerResult?.providerAttempt?.reasonCode;
        const fallbackReasonCode = successfulCandidate?.reasonCode
          && successfulCandidate.reasonCode !== "official_page_no_match"
          ? successfulCandidate.reasonCode
          : (providerFallbackReason && providerFallbackReason !== "weather_provider_missing"
            ? providerFallbackReason
            : (successfulCandidate?.reasonCode || "verification_skipped"));
        return buildResult({
          ...successfulCandidate,
          sourceMode: successfulCandidate?.matched ? "page_fallback" : "unavailable",
          sourceState: successfulCandidate?.matched ? "fallback" : "unavailable",
          reasonCode: fallbackReasonCode,
          candidates: candidateResults,
          failureCategory: providerResult?.failureCategory || null,
          providerAttempt: providerResult?.providerAttempt || null,
          providerAttempts: Array.isArray(providerResult?.providerAttempts)
            ? providerResult.providerAttempts
            : [],
          fallbackAttempt: {
            attempted: true,
            used: false,
            reasonCode: successfulCandidate?.reasonCode || "fallback_no_match",
            candidates: candidateResults.map((candidate) => ({
              sourceId: candidate.sourceId || null,
              sourceUrl: candidate.sourceUrl || null,
              reasonCode: candidate.reasonCode || null,
              matched: candidate.matched === true,
              performed: candidate.performed === true
            }))
          }
        });
      }

      const baseCandidate = matchedCandidates[0];
      const hasConflict = matchedCandidates.some((candidate) => !compareObservedWindow(candidate, baseCandidate));

      if (hasConflict) {
        return buildResult({
          performed: true,
          checkedAt: now(),
          sourceUrl: baseCandidate.sourceUrl,
          sourceMode: "page_fallback",
          sourceState: "unavailable",
          matched: false,
          reasonCode: "source_conflicted",
          observedStatus: "conflicted",
          candidates: candidateResults,
          failureCategory: providerResult?.failureCategory || null,
          providerAttempt: providerResult?.providerAttempt || null,
          providerAttempts: Array.isArray(providerResult?.providerAttempts)
            ? providerResult.providerAttempts
            : [],
          fallbackAttempt: {
            attempted: true,
            used: false,
            reasonCode: "source_conflicted",
            candidates: candidateResults.map((candidate) => ({
              sourceId: candidate.sourceId || null,
              sourceUrl: candidate.sourceUrl || null,
              reasonCode: candidate.reasonCode || null,
              matched: candidate.matched === true,
              performed: candidate.performed === true
            }))
          }
        });
      }

      return buildResult({
        ...baseCandidate,
        sourceMode: "page_fallback",
        sourceState: "fallback",
        candidates: candidateResults,
        failureCategory: "fallback_used",
        providerAttempt: providerResult?.providerAttempt || null,
        providerAttempts: Array.isArray(providerResult?.providerAttempts)
          ? providerResult.providerAttempts
          : [],
        fallbackAttempt: {
          attempted: true,
          used: true,
          reasonCode: baseCandidate.reasonCode || "fallback_used",
          candidates: candidateResults.map((candidate) => ({
            sourceId: candidate.sourceId || null,
            sourceUrl: candidate.sourceUrl || null,
            reasonCode: candidate.reasonCode || null,
            matched: candidate.matched === true,
            performed: candidate.performed === true
          }))
        }
      });
    }
  };
}

module.exports = {
  NETWORK_VERIFICATION_SCHEMA_VERSION,
  createTimeFactNetworkVerifier
};
