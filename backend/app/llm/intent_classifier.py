"""Hybrid rule-first + optional LLM-fallback intent classifier with multi-intent support.

Supported intent categories:
- financial_analytics: Transaction statistics, averages, medians, totals, fraud rates, distributions.
- anomaly_analysis: Isolation Forest detections, anomaly scores, model metrics (PR-AUC, Recall, F1).
- document_search: Uploaded PDF/TXT financial policies, controls, compliance rules, regulations.
- general: Conceptual financial/ML questions that do not query the dataset or documents.

Design principle:
Deterministic Python rules execute first (<1 ms, zero token cost, works even if LLM API is down).
When a question is ambiguous (low rule confidence), an optional LLM fallback refines the intent(s).
Questions spanning multiple domains (e.g., policy + anomalies) return all qualifying intents.
"""

from __future__ import annotations

import json
import re
from abc import ABC, abstractmethod
from collections.abc import Callable
from dataclasses import dataclass, field
from enum import Enum
from typing import Any


class IntentType(str, Enum):
    """Canonical routing categories for the financial assistant."""

    FINANCIAL_ANALYTICS = "financial_analytics"
    ANOMALY_ANALYSIS = "anomaly_analysis"
    DOCUMENT_SEARCH = "document_search"
    GENERAL = "general"


DOMAIN_INTENTS: tuple[IntentType, ...] = (
    IntentType.FINANCIAL_ANALYTICS,
    IntentType.ANOMALY_ANALYSIS,
    IntentType.DOCUMENT_SEARCH,
)


@dataclass(frozen=True)
class IntentClassificationResult:
    """Structured classification output used by the assistant router."""

    primary_intent: IntentType
    intents: list[IntentType]
    confidence: float
    method: str
    matched_signals: dict[str, list[str]] = field(default_factory=dict)

    @property
    def is_multi_intent(self) -> bool:
        """True when the question requires combining multiple backend data sources."""
        return len(self.intents) > 1

    def to_dict(self) -> dict[str, Any]:
        return {
            "primary_intent": self.primary_intent.value,
            "intents": [intent.value for intent in self.intents],
            "is_multi_intent": self.is_multi_intent,
            "confidence": round(self.confidence, 4),
            "method": self.method,
            "matched_signals": self.matched_signals,
        }


# Weighted phrase/regex rules for bilingual (English + Turkish) financial questions.
# Higher weights mark strong domain-specific intent signals.
INTENT_PATTERNS: dict[IntentType, list[tuple[str, float, str]]] = {
    IntentType.FINANCIAL_ANALYTICS: [
        (r"\baverage\s+(transaction\s+)?amount\b", 3.0, "average transaction amount"),
        (r"\bmean\s+(transaction\s+)?amount\b", 3.0, "mean amount"),
        (r"\bmedian\s+(transaction\s+)?amount\b", 3.0, "median amount"),
        (r"\b(max|maximum|highest|largest|total)\s+(transaction\s+)?amount\b", 3.0, "amount aggregation"),
        (r"\b(total|how many)\s+(normal\s+|fraud\s+)?transactions\b", 3.0, "transaction count"),
        (r"\bfraud\s+(rate|ratio|percentage|count)\b", 3.0, "fraud rate/count"),
        (r"\b(amount|time|hourly)\s+distribution\b", 2.8, "distribution"),
        (r"\bfinancial\s+(analysis|analytics|statistics|stats|metrics|summary)\b", 2.8, "financial analytics"),
        (r"\b(transaction\s+volume|spending\s+pattern|percentile|p95|p99)\b", 2.2, "transaction stats"),
        # Turkish analytics signals
        (r"\bortalama\s+(işlem\s+|islem\s+)?tutar", 3.0, "ortalama tutar"),
        (r"\bmedyan\s+(işlem\s+|islem\s+)?tutar", 3.0, "medyan tutar"),
        (r"\b(toplam|en\s+yüksek|en\s+yuksek|maksimum)\s+(işlem\s+|islem\s+)?(tutar|sayı|sayi)", 3.0, "toplam/max tutar"),
        (r"\bfraud\s+(oran|yüzde|yuzde|sayı|sayi)", 3.0, "fraud oranı"),
        (r"\b(tutar|zaman|saatlik)\s+dağılım", 2.8, "dağılım"),
        (r"\bfinansal\s+(analiz|istatistik|özet|ozet)", 2.8, "finansal analiz"),
        (r"\bkaç\s+(tane\s+)?(işlem|islem|fraud)\b", 2.5, "işlem sayısı"),
    ],
    IntentType.ANOMALY_ANALYSIS: [
        (r"\bhow\s+many\s+anomal(y|ies)\b", 3.2, "anomaly count"),
        (r"\bdetect(ed|ion)?\s+anomal(y|ies)\b", 3.0, "detected anomalies"),
        (r"\banomal(y|ies)\s+(score|scores|result|results|count|rate|detected|flagged)\b", 3.0, "anomaly results"),
        (r"\b(top|highest|most)\s+(risky|anomalous|scoring)\s+(transactions|anomalies)\b", 3.0, "top anomalies"),
        (r"\bisolation\s+forest\s+(result|results|score|detect|detected|performance|model|output|run)\b", 3.0, "isolation forest results"),
        (r"\bmodel\s+(performance|evaluation|metrics|precision|recall|f1|pr[\s-]?auc|roc[\s-]?auc)\b", 3.0, "model evaluation"),
        (r"\b(confusion\s+matrix|precision@|pr[\s-]?auc|roc[\s-]?auc|f1[\s-]?score)\b", 2.5, "evaluation metric"),
        (r"\b(our|the)\s+anomal(y|ies)\b", 2.2, "our anomalies"),
        (r"\bflagged\s+(as\s+)?anomal(y|ies|ous)\b", 2.6, "flagged anomalies"),
        # Turkish anomaly signals
        (r"\bkaç\s+(tane\s+)?anomali\b", 3.2, "anomali sayısı"),
        (r"\btespit\s+edilen\s+anomali", 3.0, "tespit edilen anomali"),
        (r"\banomali\s+(skor|sonuç|sonuc|tespit|oran|liste|analiz)", 3.0, "anomali sonuçları"),
        (r"\bmodel\s+(performans|değerlendirme|degerlendirme|metrik|başarı|basari)", 3.0, "model değerlendirme"),
        (r"\ben\s+yüksek\s+anomali", 2.8, "en yüksek anomali"),
    ],
    IntentType.DOCUMENT_SEARCH: [
        (r"\b(financial|risk|control|internal|fraud|company|enterprise)\s+polic(y|ies)\b", 3.0, "financial policy"),
        (r"\b(uploaded\s+)?(document|documents|pdf|txt|file|manual|guideline|report)\b", 2.6, "document reference"),
        (r"\b(what\s+does|according\s+to|in)\s+the\s+(document|policy|manual|report|guideline|pdf)\b", 3.2, "document citation query"),
        (r"\b(regulation|regulations|compliance|governance|control\s+polic|segregation\s+of\s+duties|dual\s+authorization|escalation)\b", 2.6, "policy/compliance"),
        (r"\bhow\s+does\s+(this|the)\s+(document|policy)\s+define\b", 3.2, "document definition"),
        # Turkish document signals
        (r"\b(finansal\s+|risk\s+|kontrol\s+|iç\s+kontrol\s+)?politika(da|sı|si|lar|ya|\b)", 3.0, "politika"),
        (r"\b(belge|doküman|dokuman|pdf|dosya|yönetmelik|yonetmelik|prosedür|prosedur)", 2.8, "belge/doküman"),
        (r"\b(ne\s+diyor|ne\s+yazıyor|ne\s+yaziyor|nasıl\s+tanımlıyor|nasil\s+tanimliyor)\b", 2.0, "belge içeriği"),
        (r"\b(uyum|mevzuat|iç\s+kontrol|ic\s+kontrol|çift\s+onay|cift\s+onay|eskalasyon)\b", 2.4, "kontrol/uyum"),
    ],
}

# Patterns indicating a pure conceptual/educational question (e.g., "What is Isolation Forest?")
CONCEPTUAL_QUESTION_PATTERNS: tuple[str, ...] = (
    r"^\s*what\s+is\s+",
    r"^\s*what\s+are\s+",
    r"^\s*explain\s+",
    r"^\s*define\s+",
    r"^\s*how\s+does\s+[a-z0-9\s-]+\s+work\??\s*$",
    r"^\s*difference\s+between\s+",
    r"\bnedir\??\s*$",
    r"\bne\s+demek(tir)?\??\s*$",
    r"\bnasıl\s+çalışır\??\s*$",
    r"\bnasil\s+calisir\??\s*$",
    r"\barasındaki\s+fark\b",
)

# Operational cues showing the user is asking about OUR dataset, model results, or documents
OPERATIONAL_CUES: tuple[str, ...] = (
    r"\b(our|this|the)\s+(dataset|data|model|document|policy|pdf|report|system|transactions|results)\b",
    r"\b(how\s+many|detect|detected|average|mean|median|total|highest|max|rate|ratio|distribution)\b",
    r"\b(uploaded|say\s+about|according\s+to|in\s+the\s+document|in\s+the\s+policy)\b",
    r"\b(kaç|kac|tespit|ortalama|medyan|toplam|en\s+yüksek|oran|dağılım|belge|politika|doküman|sonuç|veri\s+seti)\b",
)


class BaseIntentClassifier(ABC):
    """Extensible interface for intent classification implementations."""

    @abstractmethod
    def classify(self, question: str) -> IntentClassificationResult:
        """Classify a natural-language question into one or more intents."""


class RuleBasedIntentClassifier(BaseIntentClassifier):
    """Fast, deterministic Python rule-and-weight classifier supporting multi-intent queries."""

    def __init__(
        self,
        *,
        activation_threshold: float = 2.0,
        secondary_strong_threshold: float = 2.5,
        secondary_ratio: float = 0.55,
    ) -> None:
        self.activation_threshold = activation_threshold
        self.secondary_strong_threshold = secondary_strong_threshold
        self.secondary_ratio = secondary_ratio

    def classify(self, question: str) -> IntentClassificationResult:
        cleaned = question.strip()
        if not cleaned:
            raise ValueError("Question cannot be empty.")

        lowered = cleaned.lower()

        # Detect pure conceptual questions (e.g., "What is Isolation Forest?" or "PR-AUC nedir?")
        is_conceptual = any(re.search(pat, lowered) for pat in CONCEPTUAL_QUESTION_PATTERNS)
        has_operational_cue = any(re.search(pat, lowered) for pat in OPERATIONAL_CUES)

        scores: dict[IntentType, float] = {intent: 0.0 for intent in DOMAIN_INTENTS}
        matched_signals: dict[str, list[str]] = {}

        for intent, rules in INTENT_PATTERNS.items():
            for pattern, weight, label in rules:
                if re.search(pattern, lowered):
                    scores[intent] += weight
                    matched_signals.setdefault(intent.value, []).append(label)

        # If it is a pure conceptual question with no dataset/document/result cues, route to general
        if is_conceptual and not has_operational_cue:
            return IntentClassificationResult(
                primary_intent=IntentType.GENERAL,
                intents=[IntentType.GENERAL],
                confidence=0.85,
                method="rule_based",
                matched_signals={"general": ["conceptual_question"]},
            )

        # Rank domain intents that crossed the activation threshold
        ranked = sorted(
            [(intent, score) for intent, score in scores.items() if score >= self.activation_threshold],
            key=lambda item: item[1],
            reverse=True,
        )

        if not ranked:
            # No strong rule hit -> low confidence so HybridIntentClassifier can invoke LLM fallback
            return IntentClassificationResult(
                primary_intent=IntentType.GENERAL,
                intents=[IntentType.GENERAL],
                confidence=0.35,
                method="rule_based",
                matched_signals=matched_signals,
            )

        top_intent, top_score = ranked[0]
        selected_intents: list[IntentType] = [top_intent]

        # Support multi-intent questions when a second domain intent is also strongly signaled
        for intent, score in ranked[1:]:
            if score >= self.secondary_strong_threshold or (
                score >= self.activation_threshold and score >= top_score * self.secondary_ratio
            ):
                selected_intents.append(intent)

        # Map rule weight sum into a bounded [0.60, 0.98] confidence score
        confidence = min(0.98, 0.55 + (top_score / 7.5))

        return IntentClassificationResult(
            primary_intent=top_intent,
            intents=selected_intents,
            confidence=confidence,
            method="rule_based",
            matched_signals={
                intent.value: matched_signals.get(intent.value, [])
                for intent in selected_intents
            },
        )


def build_llm_intent_fallback_prompt(question: str) -> tuple[str, str]:
    """Build a compact JSON-only prompt used when rule confidence is low."""
    system_prompt = (
        "You are an intent router for a financial intelligence platform. "
        "Classify the user question into one or more of these exact categories:\n"
        "- financial_analytics: transaction counts, averages, medians, totals, fraud rates, distributions.\n"
        "- anomaly_analysis: Isolation Forest detections, anomaly scores, model performance (PR-AUC, Precision, Recall, F1).\n"
        "- document_search: uploaded financial policies, internal controls, compliance documents, PDF/TXT contents.\n"
        "- general: conceptual finance/ML explanations that do not require querying the dataset or documents.\n\n"
        "Respond ONLY with valid JSON matching this schema:\n"
        '{"intents": ["<intent1>", ...], "confidence": 0.0-1.0}\n'
        "Include multiple intents ONLY when the question genuinely asks for both (e.g., policy + anomalies). "
        "Never include 'general' alongside a domain intent."
    )
    user_prompt = f"User question: {question}"
    return system_prompt, user_prompt


def parse_llm_intent_json(raw_text: str) -> tuple[list[IntentType], float] | None:
    """Safely parse and validate JSON intent output returned by an LLM fallback."""
    if not raw_text:
        return None

    # Extract JSON object even if the model wraps it in markdown code fences
    cleaned = raw_text.strip()
    fence_match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
    if not fence_match:
        return None

    try:
        payload = json.loads(fence_match.group(0))
    except json.JSONDecodeError:
        return None

    raw_intents = payload.get("intents")
    if isinstance(raw_intents, str):
        raw_intents = [raw_intents]
    if not isinstance(raw_intents, list) or not raw_intents:
        return None

    valid_intents: list[IntentType] = []
    for item in raw_intents:
        try:
            parsed_intent = IntentType(str(item).strip().lower())
        except ValueError:
            continue
        if parsed_intent not in valid_intents:
            valid_intents.append(parsed_intent)

    if not valid_intents:
        return None

    # Drop 'general' if at least one concrete domain intent was identified
    if len(valid_intents) > 1 and IntentType.GENERAL in valid_intents:
        valid_intents = [intent for intent in valid_intents if intent != IntentType.GENERAL]

    raw_conf = payload.get("confidence", 0.75)
    try:
        confidence = max(0.0, min(1.0, float(raw_conf)))
    except (TypeError, ValueError):
        confidence = 0.75

    return valid_intents, confidence


class HybridIntentClassifier(BaseIntentClassifier):
    """Rule-first intent classifier with optional LLM fallback for ambiguous questions.

    Flow:
    1. Run fast deterministic Python rules (`RuleBasedIntentClassifier`).
    2. If confidence >= `fallback_threshold` OR no LLM fallback callable is supplied,
       return the rule-based classification immediately.
    3. Otherwise invoke `llm_fallback_fn(system_prompt, user_prompt)` to resolve ambiguity.
    4. If the LLM fallback fails or returns invalid output, degrade safely to the rule result.
    """

    def __init__(
        self,
        *,
        rule_classifier: RuleBasedIntentClassifier | None = None,
        llm_fallback_fn: Callable[[str, str], str] | None = None,
        fallback_threshold: float = 0.55,
    ) -> None:
        self._rule_classifier = rule_classifier or RuleBasedIntentClassifier()
        self._llm_fallback_fn = llm_fallback_fn
        self.fallback_threshold = fallback_threshold

    def classify(self, question: str) -> IntentClassificationResult:
        rule_result = self._rule_classifier.classify(question)

        if rule_result.confidence >= self.fallback_threshold or self._llm_fallback_fn is None:
            return rule_result

        system_prompt, user_prompt = build_llm_intent_fallback_prompt(question)
        try:
            raw_response = self._llm_fallback_fn(system_prompt, user_prompt)
            parsed = parse_llm_intent_json(raw_response)
        except Exception:
            parsed = None

        if parsed is None:
            return IntentClassificationResult(
                primary_intent=rule_result.primary_intent,
                intents=rule_result.intents,
                confidence=rule_result.confidence,
                method="rule_based_fallback",
                matched_signals=rule_result.matched_signals,
            )

        intents, confidence = parsed
        return IntentClassificationResult(
            primary_intent=intents[0],
            intents=intents,
            confidence=confidence,
            method="hybrid_llm_fallback",
            matched_signals={"llm_fallback": [intent.value for intent in intents]},
        )
