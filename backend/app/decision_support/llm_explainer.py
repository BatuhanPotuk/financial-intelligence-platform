"""LLM-backed explanation enrichment for the Decision Support Engine.

Reuses Day 3's provider-independent `BaseLLMProvider` (Gemini / OpenAI / Ollama).
Strictly follows grounding guarantees:
- Sends only verified compact risk assessments and recommendations (never raw transactions).
- Never modifies numerical risk scores, supporting metrics, priorities, or limitations.
- Falls back cleanly to deterministic explanations on provider errors or invalid JSON.
"""

from __future__ import annotations

import json
import re
from typing import Any

from app.decision_support.risk_engine import STATUS_INSUFFICIENT
from app.llm import BaseLLMProvider, LLMError

DECISION_SYSTEM_PROMPT = """You are a Financial Decision-Support Explanation Engine.
Your task is to write concise, executive-ready decision explanations strictly grounded in verified Python/SQL metrics and rule-based recommendations.

Strict rules:
1. NEVER invent, alter, or recalculate any number. Cite only numbers present in the input payload.
2. NEVER claim that statistical anomalies are confirmed fraud (always respect Anomaly != Fraud).
3. NEVER claim that any recommendation guarantees fraud prevention or financial savings.
4. NEVER treat transaction volume/amount as revenue or profit.
5. NEVER promote offline ML models as production-validated.
6. Respond in the requested language (`tr` = Turkish, `en` = English).
7. Keep every field crisp (1-2 sentences) and return STRICT valid JSON ONLY (no markdown fences) matching:
{
  "executive_brief": "<2-3 sentence grounded decision brief>",
  "recommendation_explanations": [
    {
      "recommendation_id": "<exact id from input>",
      "what_was_detected": "<1 sentence>",
      "why_it_matters": "<1-2 sentences>",
      "recommended_action": "<1-2 sentences>"
    }
  ]
}"""


class DecisionLLMFormatError(ValueError):
    """Raised when the LLM returns malformed or schema-invalid JSON."""


def parse_decision_llm_json(raw_text: str, valid_ids: set[str]) -> dict[str, Any]:
    """Parse and validate structured JSON returned by the decision explanation LLM."""
    if not raw_text or not raw_text.strip():
        raise DecisionLLMFormatError("LLM returned an empty response.")

    cleaned = raw_text.strip()
    match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
    if not match:
        raise DecisionLLMFormatError("LLM response does not contain a JSON object.")

    try:
        payload = json.loads(match.group(0))
    except json.JSONDecodeError as exc:
        raise DecisionLLMFormatError(f"LLM returned invalid JSON: {exc.msg}") from exc

    if not isinstance(payload, dict):
        raise DecisionLLMFormatError("LLM JSON payload must be an object.")

    brief = payload.get("executive_brief")
    rec_items = payload.get("recommendation_explanations")

    if not isinstance(brief, str) or not brief.strip():
        raise DecisionLLMFormatError("LLM JSON is missing a non-empty 'executive_brief'.")
    if not isinstance(rec_items, list):
        raise DecisionLLMFormatError("LLM JSON is missing 'recommendation_explanations' list.")

    by_id: dict[str, dict[str, str]] = {}
    for entry in rec_items:
        if not isinstance(entry, dict):
            raise DecisionLLMFormatError("Each item in 'recommendation_explanations' must be an object.")
        raw_id = entry.get("recommendation_id")
        if not isinstance(raw_id, str):
            raise DecisionLLMFormatError(f"Invalid recommendation_id '{raw_id}'.")
        rec_id = raw_id.strip()
        if rec_id not in valid_ids:
            continue
        what = entry.get("what_was_detected")
        why = entry.get("why_it_matters")
        action = entry.get("recommended_action")
        if not all(isinstance(v, str) and v.strip() for v in (what, why, action)):
            raise DecisionLLMFormatError(
                f"Recommendation '{rec_id}' is missing non-empty explanation fields."
            )
        by_id[rec_id] = {
            "what_was_detected": what.strip(),
            "why_it_matters": why.strip(),
            "recommended_action": action.strip(),
        }

    if rec_items and not by_id:
        raise DecisionLLMFormatError(
            "LLM JSON 'recommendation_explanations' matched none of the valid recommendation IDs."
        )

    return {
        "executive_brief": brief.strip(),
        "explanations_by_id": by_id,
    }


def build_deterministic_brief(
    *,
    risk_score: dict[str, Any],
    recommendations: list[dict[str, Any]],
    language: str = "en",
) -> str:
    """Create a grounded executive decision brief without requiring an LLM."""
    if risk_score.get("status") == STATUS_INSUFFICIENT:
        if language == "tr":
            return (
                "Yetersiz doğrulanmış kanıt nedeniyle veri seti düzeyinde güvenilir bir risk skoru "
                "üretilemedi. Eksik finansal analiz veya anomali verileri tamamlandıktan sonra yeniden değerlendirin."
            )
        return (
            "Insufficient verified evidence to compute a reliable dataset-level risk score. "
            "Complete the missing financial analytics or anomaly evaluation inputs before acting."
        )

    level = risk_score.get("risk_level", "unknown")
    idx = risk_score.get("risk_index")
    assessed = risk_score.get("assessed_categories", 0)
    total = risk_score.get("total_categories", 0)
    high_recs = sum(1 for r in recommendations if r.get("priority") == "high")

    if language == "tr":
        return (
            f"Değerlendirilen {assessed}/{total} risk kategorisine göre veri seti düzeyinde risk "
            f"seviyesi '{level}' (endeks: {idx}/100) olarak belirlendi. Doğrulanmış metriklere dayalı "
            f"{len(recommendations)} aksiyon önerisi üretildi ({high_recs} yüksek öncelikli). "
            "Anomali skorları doğrulanmış fraud değildir ve hiçbir öneri kesin kayıp önleme garantisi vermez."
        )
    return (
        f"Across {assessed}/{total} assessed risk categories, the dataset-level risk status is "
        f"'{level}' (index: {idx}/100). Generated {len(recommendations)} evidence-based "
        f"recommendations ({high_recs} high priority). Statistical anomalies are not confirmed fraud, "
        "and recommendations do not guarantee fraud prevention or financial savings."
    )


def enrich_decision_explanations(
    *,
    risk_score: dict[str, Any],
    assessments: list[dict[str, Any]],
    recommendations: list[dict[str, Any]],
    llm_provider: BaseLLMProvider,
    language: str = "en",
) -> dict[str, Any]:
    """Polish executive brief and per-recommendation explanations via the configured LLM provider."""
    default_brief = build_deterministic_brief(
        risk_score=risk_score, recommendations=recommendations, language=language
    )

    if risk_score.get("status") == STATUS_INSUFFICIENT or not recommendations:
        return {
            "executive_brief": default_brief,
            "recommendations": recommendations,
            "explanation_status": "insufficient_evidence"
            if risk_score.get("status") == STATUS_INSUFFICIENT
            else "deterministic_only",
            "provider": None,
            "model": None,
            "token_usage": None,
            "warnings": [],
        }

    compact_payload = {
        "language": language,
        "overall_risk": {
            "status": risk_score.get("status"),
            "risk_level": risk_score.get("risk_level"),
            "risk_index": risk_score.get("risk_index"),
            "observed_metrics": risk_score.get("observed_metrics"),
            "model_based_estimates": risk_score.get("model_based_estimates"),
        },
        "assessments": [
            {
                "category": a["category"],
                "risk_level": a["risk_level"],
                "status": a["status"],
                "finding": a["finding"],
            }
            for a in assessments
        ],
        "recommendations": [
            {
                "recommendation_id": r["recommendation_id"],
                "title": r["title"],
                "priority": r["priority"],
                "related_risk_category": r["related_risk_category"],
                "description": r["description"],
                "suggested_action": r["suggested_action"],
                "limitations": r["limitations"],
            }
            for r in recommendations
        ],
    }

    user_prompt = (
        f"Target language: {language}\n\n"
        "Verified Decision Support Payload (DO NOT modify or invent any number):\n"
        + json.dumps(compact_payload, ensure_ascii=False, separators=(",", ":"))
    )

    try:
        llm_response = llm_provider.generate(
            DECISION_SYSTEM_PROMPT,
            user_prompt,
            temperature=0.1,
            max_tokens=4096,
            response_mime_type="application/json",
        )
    except LLMError as exc:
        return {
            "executive_brief": default_brief,
            "recommendations": recommendations,
            "explanation_status": "fallback_llm_error",
            "provider": llm_provider.provider_name,
            "model": llm_provider.model_name,
            "token_usage": None,
            "warnings": [
                f"LLM explanation unavailable ({exc}); returned verified deterministic explanations."
            ],
        }

    valid_ids = {r["recommendation_id"] for r in recommendations}
    try:
        parsed = parse_decision_llm_json(llm_response.text, valid_ids=valid_ids)
    except DecisionLLMFormatError as exc:
        return {
            "executive_brief": default_brief,
            "recommendations": recommendations,
            "explanation_status": "fallback_invalid_json",
            "provider": llm_response.provider,
            "model": llm_response.model,
            "token_usage": llm_response.usage,
            "warnings": [
                f"LLM returned invalid structured JSON ({exc}); returned verified deterministic explanations."
            ],
        }

    explanations_by_id = parsed["explanations_by_id"]
    enriched_recs: list[dict[str, Any]] = []
    for rec in recommendations:
        updated = dict(rec)
        rec_id = rec["recommendation_id"]
        if rec_id in explanations_by_id:
            exp = dict(rec["explanation"])
            exp["what_was_detected"] = explanations_by_id[rec_id]["what_was_detected"]
            exp["why_it_matters"] = explanations_by_id[rec_id]["why_it_matters"]
            exp["recommended_action"] = explanations_by_id[rec_id]["recommended_action"]
            exp["source"] = f"llm:{llm_response.provider}"
            updated["explanation"] = exp
        enriched_recs.append(updated)

    return {
        "executive_brief": parsed["executive_brief"],
        "recommendations": enriched_recs,
        "explanation_status": "llm_enriched",
        "provider": llm_response.provider,
        "model": llm_response.model,
        "token_usage": llm_response.usage,
        "warnings": [],
    }
