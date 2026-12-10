"""Centralized text embedding providers with API retry handling and local fallback.

Important conceptual distinction:
Embedding models convert text into dense numerical vectors for semantic search.
They do NOT generate natural-language answers (LLM answer generation belongs to Day 3).
"""

from __future__ import annotations

import time
from abc import ABC, abstractmethod
from collections.abc import Callable
from typing import Any

import httpx

from app.config import Settings, get_settings


class EmbeddingError(RuntimeError):
    """Raised when embedding generation fails due to configuration or provider errors."""


class EmbeddingRateLimitError(EmbeddingError):
    """Raised when an external embedding API rejects requests due to rate limits (HTTP 429)."""


class BaseEmbeddingProvider(ABC):
    """Common interface implemented by all embedding backends."""

    provider_name: str
    model_name: str

    @abstractmethod
    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        """Generate dense embedding vectors for a batch of document texts."""

    def embed_query(self, query: str) -> list[float]:
        """Generate a single embedding vector for a search query."""
        cleaned = query.strip()
        if not cleaned:
            raise ValueError("Search query cannot be empty.")
        vectors = self.embed_texts([cleaned])
        if not vectors:
            raise EmbeddingError("Embedding provider returned no vector for query.")
        return vectors[0]


class LocalFastEmbedProvider(BaseEmbeddingProvider):
    """Practical local ONNX embedding provider powered by FastEmbed (no API key required)."""

    provider_name = "local"

    def __init__(self, model_name: str = "BAAI/bge-small-en-v1.5") -> None:
        self.model_name = model_name
        self._model: Any | None = None

    def _get_model(self) -> Any:
        if self._model is None:
            try:
                from fastembed import TextEmbedding

                self._model = TextEmbedding(model_name=self.model_name)
            except Exception as exc:
                raise EmbeddingError(
                    f"Failed to initialize local FastEmbed model '{self.model_name}': {exc}"
                ) from exc
        return self._model

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        try:
            model = self._get_model()
            return [vec.tolist() for vec in model.embed(texts)]
        except EmbeddingError:
            raise
        except Exception as exc:
            raise EmbeddingError(f"Local embedding generation failed: {exc}") from exc


class OpenAIEmbeddingProvider(BaseEmbeddingProvider):
    """OpenAI Embeddings API client with retry/backoff for rate limits and transient errors."""

    provider_name = "openai"
    API_URL = "https://api.openai.com/v1/embeddings"

    def __init__(
        self,
        api_key: str,
        model_name: str = "text-embedding-3-small",
        *,
        batch_size: int = 64,
        max_retries: int = 3,
        backoff_seconds: float = 1.0,
        timeout_seconds: float = 30.0,
        transport: httpx.BaseTransport | None = None,
        sleep_fn: Callable[[float], None] = time.sleep,
    ) -> None:
        if not api_key or not api_key.strip():
            raise EmbeddingError("OPENAI_API_KEY must be set in .env to use the OpenAI provider.")
        self._api_key = api_key.strip()
        self.model_name = model_name
        self.batch_size = batch_size
        self.max_retries = max_retries
        self.backoff_seconds = backoff_seconds
        self.timeout_seconds = timeout_seconds
        self._transport = transport
        self._sleep = sleep_fn

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []

        all_vectors: list[list[float]] = []
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }

        with httpx.Client(timeout=self.timeout_seconds, transport=self._transport) as client:
            for start in range(0, len(texts), self.batch_size):
                batch = texts[start : start + self.batch_size]
                payload = {"model": self.model_name, "input": batch}
                data = _post_with_retry(
                    client,
                    url=self.API_URL,
                    headers=headers,
                    json_payload=payload,
                    provider_label="OpenAI",
                    max_retries=self.max_retries,
                    backoff_seconds=self.backoff_seconds,
                    sleep_fn=self._sleep,
                )
                items = sorted(data.get("data", []), key=lambda item: item.get("index", 0))
                if len(items) != len(batch):
                    raise EmbeddingError(
                        f"OpenAI returned {len(items)} embeddings for {len(batch)} input texts."
                    )
                all_vectors.extend([list(map(float, item["embedding"])) for item in items])

        return all_vectors


class GeminiEmbeddingProvider(BaseEmbeddingProvider):
    """Google Gemini Embeddings API client with retry/backoff and header-based auth."""

    provider_name = "gemini"
    BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"

    def __init__(
        self,
        api_key: str,
        model_name: str = "gemini-embedding-001",
        *,
        batch_size: int = 64,
        max_retries: int = 3,
        backoff_seconds: float = 1.0,
        timeout_seconds: float = 30.0,
        transport: httpx.BaseTransport | None = None,
        sleep_fn: Callable[[float], None] = time.sleep,
    ) -> None:
        if not api_key or not api_key.strip():
            raise EmbeddingError("GEMINI_API_KEY must be set in .env to use the Gemini provider.")
        self._api_key = api_key.strip()
        self.model_name = model_name
        self.batch_size = batch_size
        self.max_retries = max_retries
        self.backoff_seconds = backoff_seconds
        self.timeout_seconds = timeout_seconds
        self._transport = transport
        self._sleep = sleep_fn

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []

        all_vectors: list[list[float]] = []
        # Send API key in header rather than URL query params so logs never expose secrets
        headers = {
            "x-goog-api-key": self._api_key,
            "Content-Type": "application/json",
        }
        url = f"{self.BASE_URL}/{self.model_name}:batchEmbedContents"
        model_resource = f"models/{self.model_name}"

        with httpx.Client(timeout=self.timeout_seconds, transport=self._transport) as client:
            for start in range(0, len(texts), self.batch_size):
                batch = texts[start : start + self.batch_size]
                payload = {
                    "requests": [
                        {
                            "model": model_resource,
                            "content": {"parts": [{"text": text}]},
                        }
                        for text in batch
                    ]
                }
                data = _post_with_retry(
                    client,
                    url=url,
                    headers=headers,
                    json_payload=payload,
                    provider_label="Gemini",
                    max_retries=self.max_retries,
                    backoff_seconds=self.backoff_seconds,
                    sleep_fn=self._sleep,
                )
                embeddings = data.get("embeddings", [])
                if len(embeddings) != len(batch):
                    raise EmbeddingError(
                        f"Gemini returned {len(embeddings)} embeddings for {len(batch)} input texts."
                    )
                all_vectors.extend([list(map(float, item["values"])) for item in embeddings])

        return all_vectors


def _post_with_retry(
    client: httpx.Client,
    *,
    url: str,
    headers: dict[str, str],
    json_payload: dict[str, Any],
    provider_label: str,
    max_retries: int,
    backoff_seconds: float,
    sleep_fn: Callable[[float], None],
) -> dict[str, Any]:
    """Execute an embedding HTTP POST with exponential backoff on rate limits and 5xx errors."""
    last_error: Exception | None = None

    for attempt in range(max_retries + 1):
        try:
            response = client.post(url, headers=headers, json=json_payload)
        except httpx.HTTPError as exc:
            last_error = exc
            if attempt < max_retries:
                sleep_fn(backoff_seconds * (2**attempt))
                continue
            raise EmbeddingError(
                f"{provider_label} embedding request failed due to network error: {type(exc).__name__}"
            ) from exc

        if response.status_code == 200:
            try:
                return response.json()
            except ValueError as exc:
                raise EmbeddingError(f"{provider_label} returned invalid JSON response.") from exc

        if response.status_code == 429:
            if attempt < max_retries:
                retry_after = _parse_retry_after(response.headers.get("Retry-After"))
                delay = retry_after if retry_after is not None else backoff_seconds * (2**attempt)
                sleep_fn(delay)
                continue
            raise EmbeddingRateLimitError(
                f"{provider_label} embedding API rate limit exceeded (HTTP 429) after {max_retries + 1} attempts."
            )

        if 500 <= response.status_code < 600:
            if attempt < max_retries:
                sleep_fn(backoff_seconds * (2**attempt))
                continue
            raise EmbeddingError(
                f"{provider_label} embedding API server error (HTTP {response.status_code})."
            )

        if response.status_code in (401, 403):
            raise EmbeddingError(
                f"{provider_label} embedding authentication failed (HTTP {response.status_code}). "
                "Verify your API key in .env."
            )

        raise EmbeddingError(
            f"{provider_label} embedding API returned unexpected HTTP {response.status_code}."
        )

    raise EmbeddingError(f"{provider_label} embedding request failed.") from last_error


def _parse_retry_after(header_value: str | None) -> float | None:
    if not header_value:
        return None
    try:
        parsed = float(header_value)
        return max(parsed, 0.0)
    except ValueError:
        return None


_cached_provider_key: tuple[str, str] | None = None
_cached_provider: BaseEmbeddingProvider | None = None


def create_embedding_provider(settings: Settings | None = None) -> BaseEmbeddingProvider:
    """Instantiate the configured embedding provider from centralized settings."""
    cfg = settings or get_settings()
    provider = cfg.embedding_provider.lower().strip()

    if provider == "local":
        return LocalFastEmbedProvider(model_name=cfg.embedding_model)
    if provider == "openai":
        model_name = (
            cfg.embedding_model
            if cfg.embedding_model != "BAAI/bge-small-en-v1.5"
            else "text-embedding-3-small"
        )
        return OpenAIEmbeddingProvider(api_key=cfg.openai_api_key or "", model_name=model_name)
    if provider == "gemini":
        model_name = (
            cfg.embedding_model
            if cfg.embedding_model != "BAAI/bge-small-en-v1.5"
            else "gemini-embedding-001"
        )
        return GeminiEmbeddingProvider(api_key=cfg.gemini_api_key or "", model_name=model_name)

    raise EmbeddingError(
        f"Unsupported EMBEDDING_PROVIDER '{cfg.embedding_provider}'. "
        "Supported values: local, gemini, openai."
    )


def get_embedding_provider(settings: Settings | None = None) -> BaseEmbeddingProvider:
    """Return a cached embedding provider matching current configuration."""
    global _cached_provider_key, _cached_provider

    cfg = settings or get_settings()
    cache_key = (cfg.embedding_provider.lower().strip(), cfg.embedding_model)
    if _cached_provider is None or _cached_provider_key != cache_key:
        _cached_provider = create_embedding_provider(cfg)
        _cached_provider_key = cache_key
    return _cached_provider
