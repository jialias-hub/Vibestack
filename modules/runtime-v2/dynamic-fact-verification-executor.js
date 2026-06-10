"use strict";

const { URL } = require("node:url");

const NETWORK_VERIFICATION_SCHEMA_VERSION = "runtime_dynamic_fact_network_verification_v1";
const GENERIC_NETWORK_VERIFICATION_CONTRACT_SCHEMA_VERSION = "runtime_generic_network_verification_contract_v1";

const RESERVED_HOST_SUFFIXES = [".invalid", ".example", ".test", ".local"];
const RESERVED_HOSTS = new Set(["localhost"]);

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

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
  return Array.from(new Set((values || []).filter(Boolean)));
}

function safeParseUrl(url) {
  try {
    return new URL(url);
  } catch (_error) {
    return null;
  }
}

function toNormalizedHostPattern(hostPattern) {
  return String(hostPattern || "").trim().toLowerCase();
}

function matchesHostPattern(hostname, hostPattern) {
  const normalizedPattern = toNormalizedHostPattern(hostPattern);
  if (!normalizedPattern) {
    return false;
  }

  return hostname === normalizedPattern || hostname.endsWith(`.${normalizedPattern}`);
}

function isReservedHost(hostname) {
  if (!hostname) {
    return true;
  }

  if (RESERVED_HOSTS.has(hostname)) {
    return true;
  }

  return RESERVED_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix));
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
    pageSourceAttempt: null,
    ...fields
  };
}

function toPositiveInteger(value) {
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric > 0 ? numeric : null;
}

function normalizeAcceptedStatusCodes(value) {
  const codes = Array.isArray(value)
    ? value.map((item) => Number(item)).filter((item) => Number.isInteger(item) && item >= 100 && item <= 599)
    : [];
  return unique(codes);
}

function readGenericVerificationContract(dynamicFact = null) {
  const contract = dynamicFact?.networkVerification || dynamicFact?.verificationPolicy || null;
  if (!isPlainObject(contract)) {
    return {
      supported: false,
      reasonCode: "generic_network_verification_contract_missing"
    };
  }

  if (contract.schemaVersion !== GENERIC_NETWORK_VERIFICATION_CONTRACT_SCHEMA_VERSION) {
    return {
      supported: false,
      reasonCode: "generic_network_verification_contract_unsupported"
    };
  }

  const mode = String(contract.mode || "").trim();
  if (mode !== "transport_probe") {
    return {
      supported: false,
      reasonCode: "generic_network_verification_mode_unsupported"
    };
  }

  const acceptedStatusCodes = normalizeAcceptedStatusCodes(contract.acceptedStatusCodes);
  if (acceptedStatusCodes.length === 0) {
    return {
      supported: false,
      reasonCode: "network_verification_policy_missing_accepted_status_codes"
    };
  }

  const timeoutMs = toPositiveInteger(contract.timeoutMs) || 5000;
  const requestHeaders = isPlainObject(contract.requestHeaders)
    ? contract.requestHeaders
    : {};

  const requireResponseBody = contract.requireResponseBody === true;
  const minNormalizedBodyLength = toPositiveInteger(contract.minNormalizedBodyLength);
  if (requireResponseBody && !minNormalizedBodyLength) {
    return {
      supported: false,
      reasonCode: "network_verification_policy_missing_min_body_length"
    };
  }

  return {
    supported: true,
    schemaVersion: contract.schemaVersion,
    mode,
    sourceMetadataRequired: contract.sourceMetadataRequired !== false,
    acceptedStatusCodes,
    timeoutMs,
    requestHeaders,
    requireResponseBody,
    minNormalizedBodyLength
  };
}

function collectAuthorityHostsFromSource(source) {
  const metadata = source?.networkVerification || source?.verificationPolicy || {};
  const explicitHosts = unique([
    ...(metadata.allowedHosts || []),
    ...(metadata.trustedHosts || []),
    ...(source?.trustedHosts || []),
    ...(source?.officialHostPatterns || [])
  ]).map(toNormalizedHostPattern);
  const officialUrls = unique([source?.url, ...(source?.officialChannels || [])]);
  const officialHosts = officialUrls
    .map((url) => safeParseUrl(url)?.hostname?.toLowerCase() || null)
    .filter(Boolean);

  return unique([...explicitHosts, ...officialHosts]);
}

function buildSourceAdmission(source, candidateUrl, verificationContract) {
  const parsedUrl = safeParseUrl(candidateUrl);
  if (!parsedUrl) {
    return {
      admitted: false,
      reasonCode: "candidate_url_invalid",
      hostname: null
    };
  }

  const hostname = parsedUrl.hostname.toLowerCase();
  if (isReservedHost(hostname)) {
    return {
      admitted: false,
      reasonCode: "candidate_host_reserved",
      hostname
    };
  }

  const authorityHosts = collectAuthorityHostsFromSource(source);
  if (verificationContract?.sourceMetadataRequired !== false && authorityHosts.length === 0) {
    return {
      admitted: false,
      reasonCode: "source_metadata_host_policy_missing",
      hostname
    };
  }

  if (authorityHosts.length === 0) {
    return {
      admitted: true,
      reasonCode: "source_metadata_host_policy_not_required",
      hostname
    };
  }

  const metadataMatched = authorityHosts.some((hostPattern) => matchesHostPattern(hostname, hostPattern));
  if (metadataMatched) {
    return {
      admitted: true,
      reasonCode: "source_metadata_host_verified",
      hostname
    };
  }

  return {
    admitted: false,
    reasonCode: "candidate_host_not_allowed_by_metadata",
    hostname
  };
}

function buildCandidateSources(dynamicFact, sourceRegistryMap, verificationContract) {
  const sourceIds = unique([dynamicFact?.sourceId, ...(dynamicFact?.sourceRefs || [])]);

  return sourceIds
    .map((sourceId) => sourceRegistryMap.get(sourceId))
    .filter(Boolean)
    .flatMap((source) => {
      const urls = unique([source.url, ...(source.officialChannels || [])]);
      return urls.map((url) => ({
        source,
        url,
        sourceAdmission: buildSourceAdmission(source, url, verificationContract)
      }));
    });
}

function filterAdmittedCandidates(candidates) {
  return candidates.filter((candidate) => candidate.sourceAdmission?.admitted === true);
}

function buildTransportAssessment(transportResult, verificationContract) {
  const normalizedBody = normalizeText(transportResult?.body || "");
  const statusAccepted = verificationContract.acceptedStatusCodes.includes(Number(transportResult?.status));
  const bodyAccepted = verificationContract.requireResponseBody !== true
    || normalizedBody.length >= verificationContract.minNormalizedBodyLength;

  if (!statusAccepted) {
    return {
      matched: false,
      reasonCode: "response_status_not_accepted",
      failureCategory: "transport_contract_not_satisfied",
      normalizedBodyLength: normalizedBody.length
    };
  }

  if (!bodyAccepted) {
    return {
      matched: false,
      reasonCode: "response_body_contract_not_satisfied",
      failureCategory: "transport_contract_not_satisfied",
      normalizedBodyLength: normalizedBody.length
    };
  }

  return {
    matched: true,
    reasonCode: "generic_transport_probe_satisfied",
    failureCategory: null,
    normalizedBodyLength: normalizedBody.length
  };
}

function createDynamicFactVerificationExecutor(options = {}) {
  const now = typeof options.now === "function" ? options.now : () => new Date().toISOString();
  const fetchImpl = typeof options.fetchImpl === "function" ? options.fetchImpl : null;
  const transport = typeof options.transport === "function"
    ? options.transport
    : (fetchImpl
      ? async ({ url, policy = {} }) => {
        const response = await fetchImpl(url, {
          headers: policy.requestHeaders || {}
        });
        return {
          status: response?.status || null,
          body: typeof response?.text === "function"
            ? await response.text()
            : ""
        };
      }
      : null);

  return {
    async verifyDynamicFact({ dynamicFact, sourceRegistryMap, requestTime }) {
      if (!transport) {
        return buildResult({
          checkedAt: now(),
          sourceMode: "unsupported",
          sourceState: "unsupported",
          reasonCode: "network_verification_transport_missing",
          observedStatus: "pending_review",
          pageSourceAttempt: {
            attempted: false,
            selected: false,
            reasonCode: "network_verification_transport_missing"
          }
        });
      }

      const verificationContract = readGenericVerificationContract(dynamicFact);
      if (!verificationContract.supported) {
        return buildResult({
          checkedAt: now(),
          sourceMode: "unsupported",
          sourceState: "unsupported",
          reasonCode: verificationContract.reasonCode,
          observedStatus: "pending_review",
          pageSourceAttempt: {
            attempted: false,
            selected: false,
            reasonCode: verificationContract.reasonCode
          }
        });
      }

      const allCandidates = buildCandidateSources(dynamicFact, sourceRegistryMap || new Map(), verificationContract);
      const admittedCandidates = filterAdmittedCandidates(allCandidates);

      if (admittedCandidates.length === 0) {
        return buildResult({
          checkedAt: now(),
          sourceMode: "generic_transport_probe",
          sourceState: "unavailable",
          reasonCode: "source_not_admitted_for_network_verification",
          observedStatus: "pending_review",
          candidates: allCandidates.map((candidate) => ({
            sourceId: candidate.source?.sourceId || null,
            sourceUrl: candidate.url,
            admissionReasonCode: candidate.sourceAdmission?.reasonCode || null
          })),
          pageSourceAttempt: {
            attempted: false,
            selected: false,
            reasonCode: "page_source_not_available"
          }
        });
      }

      const candidateResults = [];

      for (const candidate of admittedCandidates) {
        try {
          const transportResult = await transport({
            url: candidate.url,
            source: candidate.source,
            dynamicFact,
            requestTime,
            policy: {
              timeoutMs: verificationContract.timeoutMs,
              requestHeaders: verificationContract.requestHeaders,
              acceptedStatusCodes: verificationContract.acceptedStatusCodes
            }
          });
          const assessment = buildTransportAssessment(transportResult, verificationContract);

          candidateResults.push(buildResult({
            performed: true,
            checkedAt: now(),
            sourceUrl: candidate.url,
            sourceMode: "generic_transport_probe",
            sourceState: assessment.matched ? "reachable" : "unavailable",
            matched: assessment.matched,
            reasonCode: assessment.reasonCode,
            observedStatus: "pending_review",
            failureCategory: assessment.failureCategory,
            value: {
              transportStatus: Number(transportResult?.status) || null,
              normalizedBodyLength: assessment.normalizedBodyLength,
              verificationContractMode: verificationContract.mode
            }
          }));
        } catch (_error) {
          candidateResults.push(buildResult({
            performed: false,
            checkedAt: now(),
            sourceUrl: candidate.url,
            sourceMode: "generic_transport_probe",
            sourceState: "unavailable",
            matched: false,
            reasonCode: "network_fetch_failed",
            observedStatus: "pending_review",
            failureCategory: "network_fetch_failed"
          }));
        }
      }

      const matchedCandidate = candidateResults.find((item) => item.matched === true) || null;
      if (!matchedCandidate) {
        return buildResult({
          ...(candidateResults[0] || {}),
          checkedAt: now(),
          candidates: candidateResults,
          pageSourceAttempt: {
            attempted: true,
            selected: false,
            reasonCode: candidateResults[0]?.reasonCode || "page_source_probe_failed",
            candidates: candidateResults.map((candidate) => ({
              sourceUrl: candidate.sourceUrl || null,
              reasonCode: candidate.reasonCode || null,
              matched: candidate.matched === true,
              performed: candidate.performed === true
            }))
          }
        });
      }

      return buildResult({
        ...matchedCandidate,
        checkedAt: now(),
        candidates: candidateResults,
        pageSourceAttempt: {
          attempted: true,
          selected: true,
          reasonCode: matchedCandidate.reasonCode,
          candidates: candidateResults.map((candidate) => ({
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
  GENERIC_NETWORK_VERIFICATION_CONTRACT_SCHEMA_VERSION,
  createDynamicFactVerificationExecutor
};
