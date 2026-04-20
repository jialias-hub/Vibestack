"use strict";

function flattenDynamicCheckedFacts(dynamicCheckedFacts) {
  if (!dynamicCheckedFacts || typeof dynamicCheckedFacts !== "object") {
    return [];
  }

  return [
    ...(dynamicCheckedFacts.timeFacts || []),
    ...(dynamicCheckedFacts.warningFacts || []),
    ...(dynamicCheckedFacts.localRiskAlerts || []),
    ...(dynamicCheckedFacts.holidayFacts || [])
  ];
}

function compactObject(value) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => {
      if (item === null || item === undefined) {
        return false;
      }
      if (Array.isArray(item)) {
        return item.length > 0;
      }
      if (typeof item === "string") {
        return item.trim().length > 0;
      }
      return true;
    })
  );
}

function joinReadableList(value) {
  if (Array.isArray(value)) {
    return value.filter(Boolean).join("、");
  }

  return typeof value === "string" ? value : "";
}

function renderWeatherNowText(item) {
  const value = item?.value || {};
  const segments = [];
  const phenomena = joinReadableList(value.phenomena);
  const metrics = joinReadableList(value.publishedMetrics);

  if (value.regionScope && phenomena) {
    segments.push(`${value.regionScope}天气态势：${phenomena}`);
  } else if (phenomena) {
    segments.push(`当前天气态势：${phenomena}`);
  }

  if (value.trend) {
    segments.push(`趋势：${value.trend}`);
  }
  if (metrics) {
    segments.push(`公开指标：${metrics}`);
  }
  if (value.affectedPeriod) {
    segments.push(`影响时段：${value.affectedPeriod}`);
  }

  return segments.join("；");
}

function renderTemporaryNoticeText(item) {
  const value = item?.value || {};
  const segments = [];

  if (value.noticeTitle) {
    segments.push(`已发布正式通知：${value.noticeTitle}`);
  }
  if (value.issuer) {
    segments.push(`发布主体：${value.issuer}`);
  }
  if (value.applicableScope) {
    segments.push(`适用范围：${value.applicableScope}`);
  }
  if (value.audienceScope) {
    segments.push(`对象范围：${value.audienceScope}`);
  }
  if (value.effectiveWindow) {
    segments.push(`时间窗口：${value.effectiveWindow}`);
  }
  if (value.noticeTheme) {
    segments.push(`通知主题：${value.noticeTheme}`);
  }

  return segments.join("；");
}

function renderAdHocIncidentText(item) {
  const value = item?.value || {};
  const segments = [];

  if (value.incidentCategory) {
    segments.push(`官方通报：${value.incidentCategory}`);
  }
  if (value.affectedArea) {
    segments.push(`受影响区域：${value.affectedArea}`);
  }
  if (value.publicSafetyAdvice) {
    segments.push(`安全提示：${value.publicSafetyAdvice}`);
  }
  if (value.officialUpdateTag) {
    segments.push(`更新状态：${value.officialUpdateTag}`);
  }
  if (value.avoidanceWindow) {
    segments.push(`避让时段：${value.avoidanceWindow}`);
  }

  return segments.join("；");
}

function renderDynamicFactText(item) {
  if (!item || typeof item !== "object") {
    return "";
  }

  if (typeof item.value?.shortText === "string" && item.value.shortText.trim()) {
    return item.value.shortText.trim();
  }

  if (item.factType === "weather_now") {
    return renderWeatherNowText(item);
  }
  if (item.factType === "temporary_notice") {
    return renderTemporaryNoticeText(item);
  }
  if (item.factType === "ad_hoc_incident") {
    return renderAdHocIncidentText(item);
  }

  return "";
}

function collectDynamicFactTexts(dynamicCheckedFacts) {
  return flattenDynamicCheckedFacts(dynamicCheckedFacts)
    .map((item) => renderDynamicFactText(item))
    .filter(Boolean);
}

function buildDynamicFactRefs(dynamicCheckedFacts) {
  return {
    timeFactIds: (dynamicCheckedFacts?.timeFacts || []).map((item) => item.factId),
    warningFactIds: (dynamicCheckedFacts?.warningFacts || []).map((item) => item.factId),
    localRiskAlertIds: (dynamicCheckedFacts?.localRiskAlerts || []).map((item) => item.factId),
    holidayFactIds: (dynamicCheckedFacts?.holidayFacts || []).map((item) => item.factId)
  };
}

module.exports = {
  buildDynamicFactRefs,
  collectDynamicFactTexts,
  compactObject,
  flattenDynamicCheckedFacts,
  renderDynamicFactText
};
