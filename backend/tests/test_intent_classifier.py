"""Unit tests for Day 3 Component 1: hybrid & multi-intent classification."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.llm import (  # noqa: E402
    HybridIntentClassifier,
    IntentType,
    RuleBasedIntentClassifier,
    parse_llm_intent_json,
)


@pytest.mark.parametrize(
    ("question", "expected_intent"),
    [
        ("What is the average transaction amount?", IntentType.FINANCIAL_ANALYTICS),
        ("What is the fraud rate in the dataset?", IntentType.FINANCIAL_ANALYTICS),
        ("Ortalama işlem tutarı ve toplam işlem sayısı nedir?", IntentType.FINANCIAL_ANALYTICS),
        ("How many anomalies did the model detect?", IntentType.ANOMALY_ANALYSIS),
        ("What is the model's PR-AUC and recall performance?", IntentType.ANOMALY_ANALYSIS),
        ("Model kaç tane anomali tespit etti?", IntentType.ANOMALY_ANALYSIS),
        ("What does the financial policy say about suspicious transactions?", IntentType.DOCUMENT_SEARCH),
        ("According to the uploaded document, what are the internal control policies?", IntentType.DOCUMENT_SEARCH),
        ("Finansal politika şüpheli işlemler hakkında ne diyor?", IntentType.DOCUMENT_SEARCH),
        ("What is Isolation Forest?", IntentType.GENERAL),
        ("Isolation Forest nedir?", IntentType.GENERAL),
        ("Explain the difference between precision and recall.", IntentType.GENERAL),
    ],
)
def test_rule_based_single_intent_classification(
    question: str,
    expected_intent: IntentType,
) -> None:
    classifier = RuleBasedIntentClassifier()
    result = classifier.classify(question)

    assert result.primary_intent == expected_intent
    assert result.intents == [expected_intent]
    assert result.is_multi_intent is False
    assert result.method == "rule_based"
    assert result.confidence >= 0.6


def test_multi_intent_policy_plus_anomalies() -> None:
    classifier = RuleBasedIntentClassifier()
    result = classifier.classify(
        "According to the financial policy, how should we review the detected anomalies?"
    )

    assert result.is_multi_intent is True
    assert set(result.intents) == {IntentType.DOCUMENT_SEARCH, IntentType.ANOMALY_ANALYSIS}
    assert result.method == "rule_based"


def test_multi_intent_analytics_plus_anomalies_turkish() -> None:
    classifier = RuleBasedIntentClassifier()
    result = classifier.classify(
        "Fraud oranı nedir ve model kaç tane anomali tespit etti?"
    )

    assert result.is_multi_intent is True
    assert set(result.intents) == {IntentType.FINANCIAL_ANALYTICS, IntentType.ANOMALY_ANALYSIS}


def test_hybrid_classifier_skips_llm_when_rules_are_confident() -> None:
    llm_calls = {"count": 0}

    def fake_llm(_sys: str, _usr: str) -> str:
        llm_calls["count"] += 1
        return '{"intents": ["general"], "confidence": 0.9}'

    classifier = HybridIntentClassifier(llm_fallback_fn=fake_llm)
    result = classifier.classify("What is the average transaction amount?")

    assert result.primary_intent == IntentType.FINANCIAL_ANALYTICS
    assert result.method == "rule_based"
    assert llm_calls["count"] == 0


def test_hybrid_classifier_uses_llm_fallback_for_ambiguous_multi_intent_question() -> None:
    llm_calls = {"count": 0}

    def fake_llm(_sys: str, _usr: str) -> str:
        llm_calls["count"] += 1
        return '```json\n{"intents": ["anomaly_analysis", "document_search"], "confidence": 0.88}\n```'

    classifier = HybridIntentClassifier(llm_fallback_fn=fake_llm)
    result = classifier.classify("Should our risk officers escalate the weird behavior we observed?")

    assert llm_calls["count"] == 1
    assert result.method == "hybrid_llm_fallback"
    assert result.primary_intent == IntentType.ANOMALY_ANALYSIS
    assert result.intents == [IntentType.ANOMALY_ANALYSIS, IntentType.DOCUMENT_SEARCH]
    assert result.is_multi_intent is True
    assert result.confidence == pytest.approx(0.88)


def test_hybrid_classifier_degrades_gracefully_when_llm_fails() -> None:
    def failing_llm(_sys: str, _usr: str) -> str:
        raise RuntimeError("Simulated LLM outage")

    classifier = HybridIntentClassifier(llm_fallback_fn=failing_llm)
    result = classifier.classify("Can you look into the strange activity from yesterday?")

    assert result.primary_intent == IntentType.GENERAL
    assert result.method == "rule_based_fallback"


def test_empty_question_raises_value_error() -> None:
    classifier = HybridIntentClassifier()
    with pytest.raises(ValueError, match="empty"):
        classifier.classify("   ")


def test_parse_llm_intent_json_drops_general_when_domain_intent_present() -> None:
    parsed = parse_llm_intent_json('{"intents": ["document_search", "general"], "confidence": 0.8}')
    assert parsed == ([IntentType.DOCUMENT_SEARCH], 0.8)
