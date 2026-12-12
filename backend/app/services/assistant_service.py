"""Orchestration service connecting hybrid intent routing, Day 1 analytics/anomalies, Day 2 RAG, and Day 3 LLM.

Key architectural guarantees:
- All numerical metrics come from Day 1 Pandas/PostgreSQL/Isolation Forest services;
  the LLM NEVER calculates metrics from raw transaction rows and NEVER generates SQL.
- Document questions reuse Day 2's SemanticRetrievalService (Qdrant + embeddings);
  if no relevant passages are retrieved, the assistant states that explicitly without
  calling the LLM to invent content.
- Multi-intent questions (e.g., policy + detected anomalies) gather verified context from
  all relevant backend services and synthesize a single grounded answer with citations.
"""

from __future__ import annotations

import re
from collections.abc import Callable
from typing import Any

from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.llm import (
    BaseLLMProvider,
    HybridIntentClassifier,
    IntentType,
    RuleBasedIntentClassifier,
    build_grounded_prompt,
    create_llm_provider,
)
from app.rag import (
    BaseEmbeddingProvider,
    QdrantVectorStore,
    get_embedding_provider,
    get_vector_store,
)
from app.services.analytics_service import get_or_compute_financial_analysis
from app.services.anomaly_service import (
    ANOMALY_DISCLAIMER,
    get_anomaly_results,
    get_model_evaluation,
)
from app.services.retrieval_service import SemanticRetrievalService

TURKISH_HINT_PATTERN = re.compile(
    r"[çğıöşüÇĞİÖŞÜ]|\b(nedir|kaç|ortalama|toplam|politika|belge|işlem|anomali|oranı|diyor)\b",
    flags=re.IGNORECASE,
)


def _is_turkish_question(question: str) -> bool:
    return bool(TURKISH_HINT_PATTERN.search(question))


class FinancialAssistantService:
    """Stateless Day 3 financial assistant coordinating routing, data gathering, and grounded LLM synthesis."""

    def __init__(
        self,
        *,
        settings: Settings | None = None,
        llm_provider_factory: Callable[[], BaseLLMProvider] | None = None,
        embedding_provider_factory: Callable[[], BaseEmbeddingProvider] | None = None,
        vector_store_factory: Callable[[], QdrantVectorStore] | None = None,
        top_anomalies_limit: int = 5,
    ) -> None:
        self._settings = settings or get_settings()
        self._llm_provider_factory = llm_provider_factory or (
            lambda: create_llm_provider(self._settings)
        )
        self._embedding_provider_factory = embedding_provider_factory or (
            lambda: get_embedding_provider(self._settings)
        )
        self._vector_store_factory = vector_store_factory or (
            lambda: get_vector_store(self._settings)
        )
        self._top_anomalies_limit = top_anomalies_limit
        self._llm_provider_cache: BaseLLMProvider | None = None

    def _get_llm_provider(self) -> BaseLLMProvider:
        if self._llm_provider_cache is None:
            self._llm_provider_cache = self._llm_provider_factory()
        return self._llm_provider_cache

    def _build_classifier(self) -> HybridIntentClassifier:
        llm_fallback_fn: Callable[[str, str], str] | None = None

        if self._settings.llm_enable_intent_fallback:
            def _fallback(system_prompt: str, user_prompt: str) -> str:
                provider = self._get_llm_provider()
                response = provider.generate(
                    system_prompt,
                    user_prompt,
                    temperature=0.0,
                    max_tokens=150,
                )
                return response.text

            llm_fallback_fn = _fallback

        return HybridIntentClassifier(
            rule_classifier=RuleBasedIntentClassifier(),
            llm_fallback_fn=llm_fallback_fn,
        )

    def answer_question(
        self,
        db: Session,
        *,
        question: str,
        dataset_id: int = 1,
        document_id: str | None = None,
        top_k: int = 4,
        min_score: float | None = None,
    ) -> dict[str, Any]:
        """Classify a natural-language question, fetch verified evidence, and generate a grounded answer."""
        cleaned_question = question.strip()
        if not cleaned_question:
            raise ValueError("Question cannot be empty.")

        classifier = self._build_classifier()
        classification = classifier.classify(cleaned_question)
        intents = classification.intents

        warnings: list[str] = []
        analytical_data: dict[str, Any] = {}
        financial_analysis_payload: dict[str, Any] | None = None
        anomaly_payload: dict[str, Any] | None = None
        retrieved_sources: list[dict[str, Any]] = []

        # 1. Financial Analytics Routing (Day 1 Pandas/PostgreSQL service — never LLM math)
        if IntentType.FINANCIAL_ANALYTICS in intents:
            fa_result = get_or_compute_financial_analysis(db, dataset_id)
            financial_analysis_payload = fa_result["analysis"]
            analytical_data["financial_analytics"] = {
                "dataset_id": fa_result["dataset"].id,
                "dataset_name": fa_result["dataset"].name,
                "cached": fa_result["cached"],
                "overview": financial_analysis_payload.get("overview"),
                "amount_percentiles": financial_analysis_payload.get("amount_percentiles"),
                "class_amount_comparison": financial_analysis_payload.get("class_amount_comparison"),
                "amount_distribution": financial_analysis_payload.get("amount_distribution"),
                "time_distribution_summary": {
                    k: v
                    for k, v in (financial_analysis_payload.get("time_distribution") or {}).items()
                    if k != "hourly_breakdown"
                },
            }

        # 2. Anomaly Detection & Evaluation Routing (Day 1 Isolation Forest service)
        if IntentType.ANOMALY_ANALYSIS in intents:
            anomaly_results = get_anomaly_results(
                db,
                dataset_id,
                limit=self._top_anomalies_limit,
            )
            evaluation_results = get_model_evaluation(
                db,
                dataset_id,
                run_id=anomaly_results["run"].id,
            )
            run = anomaly_results["run"]
            anomaly_payload = {
                "dataset_id": dataset_id,
                "run_id": run.id,
                "algorithm": run.algorithm,
                "parameters": run.parameters_json,
                "total_records": run.total_records,
                "anomaly_count": run.anomaly_count,
                "anomaly_ratio_pct": run.anomaly_ratio_pct,
                "disclaimer": ANOMALY_DISCLAIMER,
                "evaluation": evaluation_results["evaluation"],
                "top_anomalies": [
                    {
                        "row_index": item.row_index,
                        "anomaly_score": item.anomaly_score,
                        "decision_score": item.decision_score,
                        "transaction_amount": item.transaction_amount,
                        "transaction_time": item.transaction_time,
                        "actual_class": item.actual_class,
                    }
                    for item in anomaly_results["anomalies"]
                ],
            }
            analytical_data["anomaly_analysis"] = anomaly_payload

        # 3. Document Retrieval Routing (Day 2 Qdrant Semantic Retrieval service)
        if IntentType.DOCUMENT_SEARCH in intents:
            retrieval_service = SemanticRetrievalService(
                embedding_provider=self._embedding_provider_factory(),
                vector_store=self._vector_store_factory(),
            )
            retrieval_out = retrieval_service.search(
                db,
                query=cleaned_question,
                top_k=top_k,
                document_id=document_id,
                min_score=min_score,
            )
            retrieved_sources = retrieval_out["results"]

            if not retrieved_sources:
                warnings.append(
                    "No matching document chunks were retrieved from the vector database."
                )

        # Anti-hallucination short-circuit: if a pure document query finds zero chunks,
        # never ask the LLM to guess or invent policy contents.
        if intents == [IntentType.DOCUMENT_SEARCH] and not retrieved_sources:
            insufficient_answer = (
                "İndekslenmiş finansal belgelerde bu soruyu yanıtlamak için yeterli ilgili bilgi "
                "bulunamadı. Lütfen ilgili PDF/TXT belgesinin yüklenip indekslendiğinden emin olun."
                if _is_turkish_question(cleaned_question)
                else "No sufficiently relevant information was found in the indexed financial "
                "documents to answer this question. Please ensure the relevant PDF/TXT document "
                "has been uploaded and indexed."
            )
            return {
                "question": cleaned_question,
                "intent": classification.primary_intent.value,
                "intents": [intent.value for intent in intents],
                "is_multi_intent": classification.is_multi_intent,
                "intent_confidence": round(classification.confidence, 4),
                "intent_method": classification.method,
                "answer": insufficient_answer,
                "sources": [],
                "analytical_data": None,
                "provider": None,
                "model": None,
                "token_usage": None,
                "status": "insufficient_context",
                "warnings": warnings,
                "error": None,
            }

        # 4. Build grounded prompt and invoke configured LLM provider
        system_prompt, user_prompt = build_grounded_prompt(
            cleaned_question,
            intents,
            financial_analysis=financial_analysis_payload,
            anomaly_data=anomaly_payload,
            retrieved_passages=retrieved_sources or None,
        )

        llm_provider = self._get_llm_provider()
        llm_response = llm_provider.generate(system_prompt, user_prompt)

        return {
            "question": cleaned_question,
            "intent": classification.primary_intent.value,
            "intents": [intent.value for intent in intents],
            "is_multi_intent": classification.is_multi_intent,
            "intent_confidence": round(classification.confidence, 4),
            "intent_method": classification.method,
            "answer": llm_response.text,
            "sources": retrieved_sources,
            "analytical_data": analytical_data if analytical_data else None,
            "provider": llm_response.provider,
            "model": llm_response.model,
            "token_usage": llm_response.usage,
            "status": "completed",
            "warnings": warnings,
            "error": None,
        }


def query_financial_assistant(
    db: Session,
    *,
    question: str,
    dataset_id: int = 1,
    document_id: str | None = None,
    top_k: int = 4,
    min_score: float | None = None,
    settings: Settings | None = None,
) -> dict[str, Any]:
    """Functional convenience wrapper around FinancialAssistantService."""
    service = FinancialAssistantService(settings=settings)
    return service.answer_question(
        db,
        question=question,
        dataset_id=dataset_id,
        document_id=document_id,
        top_k=top_k,
        min_score=min_score,
    )
