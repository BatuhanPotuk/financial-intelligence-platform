"""Unit tests for Day 3 Component 2: LLM client providers (mocked) and grounded prompts."""

from __future__ import annotations

import sys
from pathlib import Path

import httpx
import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import Settings  # noqa: E402
from app.llm import (  # noqa: E402
    GeminiLLMProvider,
    IntentType,
    LLMAuthError,
    LLMConfigurationError,
    LLMRateLimitError,
    LLMTimeoutError,
    OllamaLLMProvider,
    OpenAILLMProvider,
    build_grounded_prompt,
    create_llm_provider,
)


def test_gemini_llm_provider_mock_success_and_header_auth() -> None:
    secret_key = "AIza-TEST-SECRET-KEY-123"

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["x-goog-api-key"] == secret_key
        assert secret_key not in str(request.url)
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {"content": {"parts": [{"text": "Average transaction amount is 88.35."}]}}
                ],
                "usageMetadata": {
                    "promptTokenCount": 120,
                    "candidatesTokenCount": 14,
                    "totalTokenCount": 134,
                },
            },
        )

    provider = GeminiLLMProvider(
        api_key=secret_key,
        model_name="gemini-2.5-flash",
        transport=httpx.MockTransport(handler),
        sleep_fn=lambda _: None,
    )
    resp = provider.generate("System rules", "What is the average transaction amount?")

    assert resp.provider == "gemini"
    assert resp.model == "gemini-2.5-flash"
    assert "88.35" in resp.text
    assert resp.usage == {"prompt_tokens": 120, "completion_tokens": 14, "total_tokens": 134}


def test_gemini_llm_provider_retries_429_and_hides_secret_on_exhaustion() -> None:
    secret_key = "AIza-DO-NOT-LEAK-THIS-KEY"
    attempts = {"count": 0}

    def handler(_request: httpx.Request) -> httpx.Response:
        attempts["count"] += 1
        return httpx.Response(429, headers={"Retry-After": "0"})

    provider = GeminiLLMProvider(
        api_key=secret_key,
        max_retries=1,
        transport=httpx.MockTransport(handler),
        sleep_fn=lambda _: None,
    )

    with pytest.raises(LLMRateLimitError) as exc_info:
        provider.generate("sys", "user")

    assert attempts["count"] == 2
    assert secret_key not in str(exc_info.value)


def test_gemini_llm_provider_handles_timeout_and_auth_errors() -> None:
    def timeout_handler(_request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out")

    timeout_provider = GeminiLLMProvider(
        api_key="test-key",
        timeout_seconds=5.0,
        transport=httpx.MockTransport(timeout_handler),
    )
    with pytest.raises(LLMTimeoutError, match="timed out"):
        timeout_provider.generate("sys", "user")

    auth_provider = GeminiLLMProvider(
        api_key="bad-key",
        transport=httpx.MockTransport(lambda _r: httpx.Response(403)),
    )
    with pytest.raises(LLMAuthError, match="authentication failed"):
        auth_provider.generate("sys", "user")


def test_openai_and_ollama_providers_mock_success() -> None:
    openai = OpenAILLMProvider(
        api_key="sk-test-123",
        transport=httpx.MockTransport(
            lambda _r: httpx.Response(
                200,
                json={
                    "choices": [{"message": {"content": "Grounded OpenAI response."}}],
                    "usage": {"prompt_tokens": 50, "completion_tokens": 10, "total_tokens": 60},
                },
            )
        ),
    )
    res_oai = openai.generate("sys", "user")
    assert res_oai.provider == "openai"
    assert res_oai.text == "Grounded OpenAI response."

    ollama = OllamaLLMProvider(
        model_name="llama3.2",
        transport=httpx.MockTransport(
            lambda _r: httpx.Response(
                200,
                json={
                    "message": {"content": "Grounded Ollama response."},
                    "prompt_eval_count": 40,
                    "eval_count": 8,
                },
            )
        ),
    )
    res_ol = ollama.generate("sys", "user")
    assert res_ol.provider == "ollama"
    assert res_ol.text == "Grounded Ollama response."
    assert res_ol.usage == {"prompt_tokens": 40, "completion_tokens": 8, "total_tokens": 48}


def test_missing_api_key_raises_configuration_error() -> None:
    settings = Settings(llm_provider="gemini", gemini_api_key=None)
    with pytest.raises(LLMConfigurationError, match="GEMINI_API_KEY"):
        create_llm_provider(settings)

    settings_openai = Settings(llm_provider="openai", openai_api_key="")
    with pytest.raises(LLMConfigurationError, match="OPENAI_API_KEY"):
        create_llm_provider(settings_openai)


def test_build_grounded_prompt_multi_intent_preserves_sources_and_domain_rules() -> None:
    system_prompt, user_prompt = build_grounded_prompt(
        "According to the policy, how should we handle detected anomalies?",
        [IntentType.ANOMALY_ANALYSIS, IntentType.DOCUMENT_SEARCH],
        anomaly_data={"anomaly_count": 570, "pr_auc": 0.1475},
        retrieved_passages=[
            {
                "document_name": "risk_policy.pdf",
                "page_number": 3,
                "chunk_id": "doc1:p3:c2",
                "similarity_score": 0.89,
                "text": "All flagged anomalies must be prioritized by anomaly score.",
            }
        ],
    )

    assert "NOT automatically confirmed fraud" in system_prompt
    assert "Precision, Recall, F1-score, and PR-AUC" in system_prompt
    assert "anomaly_analysis, document_search" in system_prompt
    assert '"anomaly_count": 570' in user_prompt
    assert "risk_policy.pdf" in user_prompt
    assert "Page 3" in user_prompt
    assert "doc1:p3:c2" in user_prompt


def test_build_grounded_prompt_compacts_48_hour_breakdown() -> None:
    _, user_prompt = build_grounded_prompt(
        "What is the average transaction amount?",
        [IntentType.FINANCIAL_ANALYTICS],
        financial_analysis={
            "overview": {"mean_amount": 88.35, "total_transactions": 284807},
            "time_distribution": {
                "span_hours": 48.0,
                "hourly_breakdown": [{"hour_index": i} for i in range(48)],
            },
        },
    )

    assert "88.35" in user_prompt
    assert "hourly_breakdown" not in user_prompt
