"""Grounded prompt engineering templates for single- and multi-intent financial queries.

All numerical metrics are computed deterministically in the Python/Pandas/PostgreSQL
backend and passed here as compact JSON. The LLM explains and synthesizes verified
evidence without fabricating numbers, document policies, or SQL queries.
"""

from __future__ import annotations

import json
from typing import Any

from app.llm.intent_classifier import IntentType

BASE_SYSTEM_RULES = """You are an AI Financial Intelligence Assistant integrated with a verified financial analytics and document retrieval backend.

Mandatory grounding and domain rules:
1. Answer in the SAME language as the user's question (Turkish for Turkish questions, English for English questions).
2. Base your answer STRICTLY on the verified analytical data and/or retrieved document passages provided below. NEVER invent numbers, transaction statistics, policy clauses, or page numbers.
3. Preserve numerical accuracy exactly as provided by the backend. Do not invent or alter computed metrics.
4. Distinguish clearly between:
   - Verified facts (computed analytics, model evaluation outputs, or direct document quotes), and
   - Interpretations, caveats, or assumptions.
5. Domain integrity rules:
   - An anomaly detected by Isolation Forest is NOT automatically confirmed fraud; it is a statistical outlier requiring review.
   - Accuracy alone is misleading on severely imbalanced datasets; highlight Precision, Recall, F1-score, and PR-AUC.
   - Revenue and profit are distinct concepts and are never interchangeable.
   - V1-V28 features are PCA-anonymized components; never fabricate real-world business meanings for them.
6. When referencing document passages, cite the exact document name and page number (if available) or chunk ID.
7. If the provided context does not contain enough information to answer part or all of the question, state that explicitly rather than guessing."""


def build_grounded_prompt(
    question: str,
    intents: list[IntentType],
    *,
    financial_analysis: dict[str, Any] | None = None,
    anomaly_data: dict[str, Any] | None = None,
    retrieved_passages: list[dict[str, Any]] | None = None,
) -> tuple[str, str]:
    """Assemble `(system_prompt, user_prompt)` tailored to the routed intent(s).

    Supports both single-intent and multi-intent questions by combining all
    relevant verified context blocks cleanly within a compact token budget.
    """
    if intents == [IntentType.GENERAL]:
        system_prompt = (
            BASE_SYSTEM_RULES
            + "\n\nMode: GENERAL CONCEPTUAL QUESTION.\n"
            "No dataset metrics or uploaded documents were queried for this question. "
            "Provide a clear, accurate conceptual explanation, and explicitly note if "
            "the user should ask about their dataset or uploaded policies for project-specific figures."
        )
        user_prompt = f"User Question:\n{question.strip()}"
        return system_prompt, user_prompt

    context_sections: list[str] = []

    if financial_analysis is not None:
        compact_analytics = _compact_financial_analysis(financial_analysis)
        context_sections.append(
            "=== VERIFIED FINANCIAL ANALYTICS (Computed by Pandas/PostgreSQL) ===\n"
            + json.dumps(compact_analytics, indent=2, ensure_ascii=False)
        )

    if anomaly_data is not None:
        context_sections.append(
            "=== VERIFIED ANOMALY DETECTION & EVALUATION (Isolation Forest) ===\n"
            + json.dumps(anomaly_data, indent=2, ensure_ascii=False)
        )

    if retrieved_passages:
        context_sections.append(
            "=== RETRIEVED DOCUMENT PASSAGES (Semantic RAG Sources) ===\n"
            + _format_retrieved_passages(retrieved_passages)
        )

    intent_labels = ", ".join(intent.value for intent in intents)
    system_prompt = (
        BASE_SYSTEM_RULES
        + f"\n\nActive Routed Intent(s): {intent_labels}.\n"
        "Synthesize a clear, concise, well-structured response grounded ONLY in the verified sections below."
    )

    context_block = "\n\n".join(context_sections)
    user_prompt = (
        f"User Question:\n{question.strip()}\n\n"
        f"{context_block}\n\n"
        "Instructions: Answer the user's question accurately using ONLY the verified context above. "
        "Cite exact numbers and source document names/pages where applicable."
    )
    return system_prompt, user_prompt


def _compact_financial_analysis(analysis: dict[str, Any]) -> dict[str, Any]:
    """Keep the financial analytics payload token-efficient while preserving all key metrics.

    Drops the full 48-row hourly breakdown array from the prompt unless needed,
    retaining the high-signal time summary (span, busiest hour, peak fraud hours).
    """
    time_dist = analysis.get("time_distribution") or {}
    compact_time = {
        key: value
        for key, value in time_dist.items()
        if key != "hourly_breakdown"
    }

    return {
        "overview": analysis.get("overview"),
        "amount_percentiles": analysis.get("amount_percentiles"),
        "class_amount_comparison": analysis.get("class_amount_comparison"),
        "amount_distribution": analysis.get("amount_distribution"),
        "time_distribution_summary": compact_time,
    }


def _format_retrieved_passages(passages: list[dict[str, Any]]) -> str:
    """Format retrieved chunks with explicit source citations for grounded QA."""
    blocks: list[str] = []
    for idx, item in enumerate(passages, start=1):
        page = item.get("page_number")
        page_label = f"Page {page}" if page is not None else "Page N/A (TXT)"
        blocks.append(
            f"[Source {idx}] Document: {item.get('document_name')} | "
            f"{page_label} | Chunk ID: {item.get('chunk_id')} | "
            f"Similarity: {item.get('similarity_score')}\n"
            f"{item.get('text', '').strip()}"
        )
    return "\n\n".join(blocks)
