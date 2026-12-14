"""LLM-backed explanation enrichment for AI Insights using the existing BaseLLMProvider.

Design guarantees:
- Reuses Day 3's provider-independent `BaseLLMProvider` (Gemini / OpenAI / Ollama).
- Sends ONLY verified compact analytical summaries and deterministic insights — NEVER
  raw transaction rows.
- Locks all `evidence`, `category`, `severity`, and numerical payloads to Python-computed
  truth so the LLM cannot fabricate or alter financial metrics.
- Gracefully falls back to verified deterministic insights if the LLM API fails or
  returns invalid JSON.
"""

from __future__ import annotations

import json
import re
from typing import Any

from app.llm import BaseLLMProvider, LLMError

INSIGHTS_SYSTEM_PROMPT = """You are an AI Financial Intelligence Insights Explainer.
Your role is to turn pre-verified Python/Pandas financial analytics and anomaly metrics into clear, executive-ready natural-language explanations.

Strict grounding rules:
1. NEVER invent, recalculate, or alter any numerical value. Reference ONLY exact numbers present in each insight's `evidence` object.
2. NEVER confuse statistical anomalies with confirmed fraud. Always preserve that an anomaly flagged by Isolation Forest is an unusual pattern requiring review, NOT confirmed fraud.
3. NEVER claim long-term or seasonal trends when the dataset spans only ~48 hours of relative time.
4. NEVER treat transaction volume as revenue or profit.
5. Respond in the requested language (`tr` = Turkish, `en` = English).
6. Keep every field crisp and concise (1-2 sentences each) and output STRICT valid JSON ONLY (no markdown fences, no extra prose outside the JSON object) matching this exact schema:
{
  "executive_summary": "<2-3 sentence grounded executive summary>",
  "enriched_insights": [
    {
      "index": 0,
      "summary": "<concise 1 sentence summary grounded in evidence>",
      "interpretation": "<concise 1-2 sentence financial meaning grounded in evidence>",
      "recommendation": "<concise 1 sentence actionable recommendation>"
    }
  ]
}"""


class InsightsLLMFormatError(ValueError):
    """Raised when the LLM returns malformed or schema-invalid JSON."""


def parse_llm_insights_json(raw_text: str, expected_count: int) -> dict[str, Any]:
    """Validate and parse structured JSON returned by the LLM explainer."""
    if not raw_text or not raw_text.strip():
        raise InsightsLLMFormatError("LLM returned an empty response.")

    cleaned = raw_text.strip()
    match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
    if not match:
        raise InsightsLLMFormatError("LLM response does not contain a valid JSON object.")

    try:
        payload = json.loads(match.group(0))
    except json.JSONDecodeError as exc:
        raise InsightsLLMFormatError(f"LLM returned invalid JSON: {exc.msg}") from exc

    if not isinstance(payload, dict):
        raise InsightsLLMFormatError("LLM JSON payload must be an object.")

    executive_summary = payload.get("executive_summary")
    enriched = payload.get("enriched_insights")

    if not isinstance(executive_summary, str) or not executive_summary.strip():
        raise InsightsLLMFormatError("LLM JSON is missing a non-empty 'executive_summary'.")
    if not isinstance(enriched, list):
        raise InsightsLLMFormatError("LLM JSON is missing 'enriched_insights' list.")

    validated_by_index: dict[int, dict[str, str]] = {}
    for item in enriched:
        if not isinstance(item, dict):
            raise InsightsLLMFormatError("Each item in 'enriched_insights' must be an object.")
        idx = item.get("index")
        if not isinstance(idx, int) or idx < 0 or idx >= expected_count:
            raise InsightsLLMFormatError(f"Invalid insight index '{idx}' in LLM JSON.")
        summary = item.get("summary")
        interpretation = item.get("interpretation")
        recommendation = item.get("recommendation")
        if not all(isinstance(v, str) and v.strip() for v in (summary, interpretation, recommendation)):
            raise InsightsLLMFormatError(
                f"Insight index {idx} is missing non-empty summary/interpretation/recommendation."
            )
        validated_by_index[idx] = {
            "summary": summary.strip(),
            "interpretation": interpretation.strip(),
            "recommendation": recommendation.strip(),
        }

    return {
        "executive_summary": executive_summary.strip(),
        "enriched_by_index": validated_by_index,
    }


def build_default_executive_summary(
    insights: list[dict[str, Any]],
    *,
    language: str = "tr",
) -> str:
    """Build a deterministic grounded executive summary when LLM is disabled or unavailable."""
    if not insights:
        return (
            "Yeterli doğrulanmış veri olmadığı için finansal içgörü üretilemedi."
            if language == "tr"
            else "No financial insights could be generated due to insufficient verified data."
        )

    high_count = sum(1 for item in insights if item.get("severity") == "High")
    lead_summaries = " ".join(item["summary"] for item in insights[:2])
    if language == "tr":
        return (
            f"Toplam {len(insights)} doğrulanmış finansal içgörü üretildi "
            f"({high_count} yüksek öncelikli). {lead_summaries}"
        )
    return (
        f"Generated {len(insights)} verified financial insights "
        f"({high_count} high severity). {lead_summaries}"
    )


def enrich_insights_with_llm(
    base_insights: list[dict[str, Any]],
    *,
    llm_provider: BaseLLMProvider,
    language: str = "tr",
) -> dict[str, Any]:
    """Use the configured LLM provider to polish verified insights into executive explanations.

    Preserves deterministic `title`, `category`, `severity`, `evidence`, and `limitations`
    untouched so numerical accuracy and domain caveats can never be altered by the LLM.
    """
    if not base_insights:
        return {
            "executive_summary": build_default_executive_summary([], language=language),
            "insights": [],
            "ai_explanation_status": "deterministic_only",
            "provider": None,
            "model": None,
            "token_usage": None,
            "warnings": [],
        }

    compact_input = [
        {
            "index": idx,
            "title": item["title"],
            "category": item["category"],
            "severity": item["severity"],
            "evidence": item["evidence"],
            "baseline_summary": item["summary"],
            "baseline_interpretation": item["interpretation"],
            "limitations": item["limitations"],
        }
        for idx, item in enumerate(base_insights)
    ]

    user_prompt = (
        f"Target language: {language}\n\n"
        "Verified Backend Insights & Numerical Evidence (DO NOT alter any number):\n"
        + json.dumps(compact_input, indent=2, ensure_ascii=False)
    )

    try:
        llm_response = llm_provider.generate(
            INSIGHTS_SYSTEM_PROMPT,
            user_prompt,
            temperature=0.1,
            max_tokens=3500,
            response_mime_type="application/json",
        )
    except LLMError as exc:
        return {
            "executive_summary": build_default_executive_summary(base_insights, language=language),
            "insights": base_insights,
            "ai_explanation_status": "fallback_llm_error",
            "provider": llm_provider.provider_name,
            "model": llm_provider.model_name,
            "token_usage": None,
            "warnings": [
                f"LLM explanation unavailable ({exc}); returned verified deterministic insights."
            ],
        }

    try:
        parsed = parse_llm_insights_json(llm_response.text, expected_count=len(base_insights))
    except InsightsLLMFormatError as exc:
        return {
            "executive_summary": build_default_executive_summary(base_insights, language=language),
            "insights": base_insights,
            "ai_explanation_status": "fallback_invalid_json",
            "provider": llm_response.provider,
            "model": llm_response.model,
            "token_usage": llm_response.usage,
            "warnings": [
                f"LLM returned invalid structured JSON ({exc}); returned verified deterministic insights."
            ],
        }

    enriched_by_index = parsed["enriched_by_index"]
    merged_insights: list[dict[str, Any]] = []
    for idx, base in enumerate(base_insights):
        updated = dict(base)
        if idx in enriched_by_index:
            updated["summary"] = enriched_by_index[idx]["summary"]
            updated["interpretation"] = enriched_by_index[idx]["interpretation"]
            updated["recommendation"] = enriched_by_index[idx]["recommendation"]
        merged_insights.append(updated)

    return {
        "executive_summary": parsed["executive_summary"],
        "insights": merged_insights,
        "ai_explanation_status": "llm_enriched",
        "provider": llm_response.provider,
        "model": llm_response.model,
        "token_usage": llm_response.usage,
        "warnings": [],
    }
