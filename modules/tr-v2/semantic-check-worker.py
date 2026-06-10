#!/usr/bin/env python3
import json
import re
import sys
import time
import traceback

from sentence_transformers import SentenceTransformer, util


def normalize_text(value):
    if not isinstance(value, str):
        return ""
    return re.sub(r"\s+", " ", value).strip()


def compact_segments(body_text):
    text = normalize_text(body_text)
    if not text:
      return []

    raw_paragraphs = [item.strip() for item in re.split(r"\n{2,}", text) if item.strip()]
    raw_lines = [item.strip() for item in text.splitlines() if item.strip()]
    raw_sentences = []
    for chunk in re.split(r"[。！？!?；;\n]+", text):
        sentence = chunk.strip()
        if sentence:
            raw_sentences.append(sentence)

    seen = set()
    segments = []

    def push(kind, segment_text):
        normalized = normalize_text(segment_text)
        if not normalized:
            return
        dedupe_key = f"{kind}:{normalized}"
        if dedupe_key in seen:
            return
        seen.add(dedupe_key)
        segments.append({
            "segmentType": kind,
            "text": normalized
        })

    push("body", text)
    for item in raw_paragraphs:
        push("paragraph", item)
    for item in raw_lines:
        push("line", item)
    for item in raw_sentences:
        push("sentence", item)

    return segments


def unique_texts(items):
    result = []
    seen = set()
    for item in items or []:
        normalized = normalize_text(item)
        if not normalized or normalized in seen:
            continue
        seen.add(normalized)
        result.append(normalized)
    return result


def read_thresholds(request_thresholds, point):
    mode = normalize_text(point.get("validationMode"))
    defaults = request_thresholds or {}
    if mode == "semantic_strict":
        return {
            "coveredThreshold": float(defaults.get("strictCoveredThreshold", defaults.get("coveredThreshold", 0.82))),
            "uncertainThreshold": float(defaults.get("strictUncertainThreshold", defaults.get("uncertainThreshold", 0.72)))
        }
    if mode == "semantic_flexible":
        return {
            "coveredThreshold": float(defaults.get("flexibleCoveredThreshold", defaults.get("coveredThreshold", 0.76))),
            "uncertainThreshold": float(defaults.get("flexibleUncertainThreshold", defaults.get("uncertainThreshold", 0.66)))
        }
    return {
        "coveredThreshold": float(defaults.get("coveredThreshold", 0.79)),
        "uncertainThreshold": float(defaults.get("uncertainThreshold", 0.69))
    }


def evaluate_point(model, point, segments, segment_embeddings, request_thresholds):
    candidates = unique_texts([
        *(point.get("requiredEvidenceSlots") or []),
        point.get("coreMeaning"),
        point.get("expressionHint")
    ])
    thresholds = read_thresholds(request_thresholds, point)

    if not candidates or not segments:
        return {
            "pointId": normalize_text(point.get("pointId")) or None,
            "coverage": "missing",
            "confidence": 0.0,
            "matchedCandidate": None,
            "matchedText": None,
            "matchedSegmentType": None,
            "validationMode": normalize_text(point.get("validationMode")) or None,
            "thresholds": thresholds
        }

    candidate_embeddings = model.encode(
        candidates,
        normalize_embeddings=True,
        convert_to_tensor=True
    )
    similarity_matrix = util.cos_sim(candidate_embeddings, segment_embeddings)
    best_score = -1.0
    best_candidate_index = 0
    best_segment_index = 0

    for candidate_index in range(similarity_matrix.shape[0]):
        for segment_index in range(similarity_matrix.shape[1]):
            score = float(similarity_matrix[candidate_index][segment_index])
            if score > best_score:
                best_score = score
                best_candidate_index = candidate_index
                best_segment_index = segment_index

    coverage = "missing"
    if best_score >= thresholds["coveredThreshold"]:
        coverage = "covered"
    elif best_score >= thresholds["uncertainThreshold"]:
        coverage = "uncertain"

    matched_segment = segments[best_segment_index]
    return {
        "pointId": normalize_text(point.get("pointId")) or None,
        "coverage": coverage,
        "confidence": round(best_score, 6),
        "matchedCandidate": candidates[best_candidate_index],
        "matchedText": matched_segment["text"],
        "matchedSegmentType": matched_segment["segmentType"],
        "validationMode": normalize_text(point.get("validationMode")) or None,
        "thresholds": thresholds
    }


def main():
    if len(sys.argv) < 2:
        raise RuntimeError("missing_model_dir")

    model_dir = sys.argv[1]
    model = SentenceTransformer(model_dir, local_files_only=True)

    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        started_at = time.time()
        try:
            request = json.loads(line)
            request_id = request.get("requestId")
            body_text = normalize_text(request.get("bodyText"))
            required_points = request.get("requiredPoints") or []
            thresholds = request.get("thresholds") or {}
            segments = compact_segments(body_text)
            segment_texts = [item["text"] for item in segments]
            segment_embeddings = model.encode(
                segment_texts,
                normalize_embeddings=True,
                convert_to_tensor=True
            ) if segment_texts else None

            point_checks = []
            for point in required_points:
                point_checks.append(
                    evaluate_point(model, point or {}, segments, segment_embeddings, thresholds)
                )

            response = {
                "requestId": request_id,
                "ok": True,
                "elapsedMs": int((time.time() - started_at) * 1000),
                "segmentCount": len(segments),
                "pointChecks": point_checks
            }
        except Exception as error:
            response = {
                "requestId": request.get("requestId") if isinstance(locals().get("request"), dict) else None,
                "ok": False,
                "failureClass": "semantic_worker_failed",
                "errorMessage": str(error),
                "traceback": traceback.format_exc()
            }

        sys.stdout.write(json.dumps(response, ensure_ascii=False) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
