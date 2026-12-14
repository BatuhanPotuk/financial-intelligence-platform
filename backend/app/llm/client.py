"""Centralized LLM client supporting Google Gemini, OpenAI, and local Ollama via httpx.

Security & reliability guarantees:
- API keys are loaded strictly from .env (never hardcoded).
- Gemini receives its key via the `x-goog-api-key` HTTP header (never in URL query params).
- Error messages are sanitized so secrets are never exposed in logs or API responses.
- Timeouts, HTTP 429 rate limits, and 5xx transient failures are handled cleanly.
"""

from __future__ import annotations

import time
from abc import ABC, abstractmethod
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

import httpx

from app.config import Settings, get_settings


class LLMError(RuntimeError):
    """Base exception for LLM provider failures."""


class LLMConfigurationError(LLMError):
    """Raised when LLM provider settings or API keys are missing or invalid."""


class LLMAuthError(LLMError):
    """Raised when the LLM provider rejects authentication (HTTP 401/403)."""


class LLMRateLimitError(LLMError):
    """Raised when the LLM provider enforces rate limits (HTTP 429)."""


class LLMTimeoutError(LLMError):
    """Raised when an LLM provider request exceeds the configured timeout."""


class LLMProviderUnavailableError(LLMError):
    """Raised when the LLM provider cannot be reached or returns 5xx errors."""


@dataclass(frozen=True)
class LLMResponse:
    """Normalized text generation response returned by any LLM provider."""

    text: str
    provider: str
    model: str
    usage: dict[str, int] | None = None


class BaseLLMProvider(ABC):
    """Common interface implemented by all chat/text generation providers."""

    provider_name: str
    model_name: str

    @abstractmethod
    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float | None = None,
        max_tokens: int | None = None,
        response_mime_type: str | None = None,
    ) -> LLMResponse:
        """Generate a grounded natural-language response from system and user prompts."""


class GeminiLLMProvider(BaseLLMProvider):
    """Google Gemini Developer API client using httpx and header-based authentication."""

    provider_name = "gemini"
    BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"

    def __init__(
        self,
        api_key: str,
        model_name: str = "gemini-3.5-flash-lite",
        *,
        base_url: str | None = None,
        default_temperature: float = 0.1,
        default_max_tokens: int = 1024,
        timeout_seconds: float = 30.0,
        max_retries: int = 2,
        backoff_seconds: float = 1.0,
        transport: httpx.BaseTransport | None = None,
        sleep_fn: Callable[[float], None] = time.sleep,
    ) -> None:
        if not api_key or not api_key.strip():
            raise LLMConfigurationError(
                "GEMINI_API_KEY is not configured in .env. Set GEMINI_API_KEY or switch LLM_PROVIDER."
            )
        self._api_key = api_key.strip()
        self.model_name = model_name
        self.base_url = (base_url or self.BASE_URL).rstrip("/")
        self.default_temperature = default_temperature
        self.default_max_tokens = default_max_tokens
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self.backoff_seconds = backoff_seconds
        self._transport = transport
        self._sleep = sleep_fn

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float | None = None,
        max_tokens: int | None = None,
        response_mime_type: str | None = None,
    ) -> LLMResponse:
        url = f"{self.base_url}/{self.model_name}:generateContent"
        headers = {
            "x-goog-api-key": self._api_key,
            "Content-Type": "application/json",
        }
        generation_config: dict[str, Any] = {
            "temperature": self.default_temperature if temperature is None else temperature,
            "maxOutputTokens": self.default_max_tokens if max_tokens is None else max_tokens,
        }
        if response_mime_type:
            generation_config["responseMimeType"] = response_mime_type
        payload: dict[str, Any] = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": generation_config,
        }

        data = _post_json_with_retry(
            url=url,
            headers=headers,
            payload=payload,
            provider_label="Gemini",
            timeout_seconds=self.timeout_seconds,
            max_retries=self.max_retries,
            backoff_seconds=self.backoff_seconds,
            transport=self._transport,
            sleep_fn=self._sleep,
        )

        candidates = data.get("candidates") or []
        if not candidates:
            raise LLMError("Gemini returned no response candidates.")

        parts = (candidates[0].get("content") or {}).get("parts") or []
        text = "".join(str(part.get("text", "")) for part in parts).strip()
        if not text:
            raise LLMError("Gemini returned an empty text response.")

        raw_usage = data.get("usageMetadata") or {}
        usage = (
            {
                "prompt_tokens": int(raw_usage.get("promptTokenCount", 0)),
                "completion_tokens": int(raw_usage.get("candidatesTokenCount", 0)),
                "total_tokens": int(raw_usage.get("totalTokenCount", 0)),
            }
            if raw_usage
            else None
        )

        return LLMResponse(
            text=text,
            provider=self.provider_name,
            model=self.model_name,
            usage=usage,
        )


class OpenAILLMProvider(BaseLLMProvider):
    """OpenAI Chat Completions API client using httpx."""

    provider_name = "openai"
    API_URL = "https://api.openai.com/v1/chat/completions"

    def __init__(
        self,
        api_key: str,
        model_name: str = "gpt-4o-mini",
        *,
        default_temperature: float = 0.1,
        default_max_tokens: int = 1024,
        timeout_seconds: float = 30.0,
        max_retries: int = 2,
        backoff_seconds: float = 1.0,
        transport: httpx.BaseTransport | None = None,
        sleep_fn: Callable[[float], None] = time.sleep,
    ) -> None:
        if not api_key or not api_key.strip():
            raise LLMConfigurationError(
                "OPENAI_API_KEY is not configured in .env. Set OPENAI_API_KEY or switch LLM_PROVIDER."
            )
        self._api_key = api_key.strip()
        self.model_name = model_name
        self.default_temperature = default_temperature
        self.default_max_tokens = default_max_tokens
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self.backoff_seconds = backoff_seconds
        self._transport = transport
        self._sleep = sleep_fn

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float | None = None,
        max_tokens: int | None = None,
        response_mime_type: str | None = None,
    ) -> LLMResponse:
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }
        payload: dict[str, Any] = {
            "model": self.model_name,
            "temperature": self.default_temperature if temperature is None else temperature,
            "max_tokens": self.default_max_tokens if max_tokens is None else max_tokens,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        if response_mime_type == "application/json":
            payload["response_format"] = {"type": "json_object"}

        data = _post_json_with_retry(
            url=self.API_URL,
            headers=headers,
            payload=payload,
            provider_label="OpenAI",
            timeout_seconds=self.timeout_seconds,
            max_retries=self.max_retries,
            backoff_seconds=self.backoff_seconds,
            transport=self._transport,
            sleep_fn=self._sleep,
        )

        choices = data.get("choices") or []
        if not choices:
            raise LLMError("OpenAI returned no response choices.")

        text = str((choices[0].get("message") or {}).get("content", "")).strip()
        if not text:
            raise LLMError("OpenAI returned an empty text response.")

        raw_usage = data.get("usage") or {}
        usage = (
            {
                "prompt_tokens": int(raw_usage.get("prompt_tokens", 0)),
                "completion_tokens": int(raw_usage.get("completion_tokens", 0)),
                "total_tokens": int(raw_usage.get("total_tokens", 0)),
            }
            if raw_usage
            else None
        )

        return LLMResponse(
            text=text,
            provider=self.provider_name,
            model=self.model_name,
            usage=usage,
        )


class OllamaLLMProvider(BaseLLMProvider):
    """Local Ollama chat API client (zero external API keys required)."""

    provider_name = "ollama"

    def __init__(
        self,
        model_name: str = "llama3.2",
        *,
        base_url: str = "http://localhost:11434",
        default_temperature: float = 0.1,
        default_max_tokens: int = 1024,
        timeout_seconds: float = 60.0,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.model_name = model_name
        self.base_url = base_url.rstrip("/")
        self.default_temperature = default_temperature
        self.default_max_tokens = default_max_tokens
        self.timeout_seconds = timeout_seconds
        self._transport = transport

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float | None = None,
        max_tokens: int | None = None,
        response_mime_type: str | None = None,
    ) -> LLMResponse:
        url = f"{self.base_url}/api/chat"
        payload: dict[str, Any] = {
            "model": self.model_name,
            "stream": False,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "options": {
                "temperature": self.default_temperature if temperature is None else temperature,
                "num_predict": self.default_max_tokens if max_tokens is None else max_tokens,
            },
        }
        if response_mime_type == "application/json":
            payload["format"] = "json"

        data = _post_json_with_retry(
            url=url,
            headers={"Content-Type": "application/json"},
            payload=payload,
            provider_label="Ollama",
            timeout_seconds=self.timeout_seconds,
            max_retries=0,
            backoff_seconds=0.0,
            transport=self._transport,
            sleep_fn=lambda _: None,
        )

        text = str((data.get("message") or {}).get("content", "")).strip()
        if not text:
            raise LLMError("Ollama returned an empty text response.")

        usage = None
        if "prompt_eval_count" in data or "eval_count" in data:
            prompt_tokens = int(data.get("prompt_eval_count", 0))
            completion_tokens = int(data.get("eval_count", 0))
            usage = {
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                "total_tokens": prompt_tokens + completion_tokens,
            }

        return LLMResponse(
            text=text,
            provider=self.provider_name,
            model=self.model_name,
            usage=usage,
        )


def _post_json_with_retry(
    *,
    url: str,
    headers: dict[str, str],
    payload: dict[str, Any],
    provider_label: str,
    timeout_seconds: float,
    max_retries: int,
    backoff_seconds: float,
    transport: httpx.BaseTransport | None,
    sleep_fn: Callable[[float], None],
) -> dict[str, Any]:
    """Send an LLM POST request with timeout, exponential backoff, and sanitized error handling."""
    with httpx.Client(timeout=timeout_seconds, transport=transport) as client:
        for attempt in range(max_retries + 1):
            try:
                response = client.post(url, headers=headers, json=payload)
            except httpx.TimeoutException as exc:
                raise LLMTimeoutError(
                    f"{provider_label} LLM request timed out after {timeout_seconds}s."
                ) from exc
            except httpx.HTTPError as exc:
                if attempt < max_retries:
                    sleep_fn(backoff_seconds * (2**attempt))
                    continue
                raise LLMProviderUnavailableError(
                    f"{provider_label} LLM provider is unreachable ({type(exc).__name__})."
                ) from exc

            if response.status_code == 200:
                try:
                    return response.json()
                except ValueError as exc:
                    raise LLMError(f"{provider_label} returned invalid JSON payload.") from exc

            if response.status_code in (401, 403):
                raise LLMAuthError(
                    f"{provider_label} authentication failed (HTTP {response.status_code}). "
                    "Verify your API key in .env."
                )

            if response.status_code == 429:
                if attempt < max_retries:
                    retry_after = _parse_retry_after(response.headers.get("Retry-After"))
                    delay = retry_after if retry_after is not None else backoff_seconds * (2**attempt)
                    sleep_fn(delay)
                    continue
                raise LLMRateLimitError(
                    f"{provider_label} rate limit exceeded (HTTP 429) after {max_retries + 1} attempts."
                )

            if 500 <= response.status_code < 600:
                if attempt < max_retries:
                    sleep_fn(backoff_seconds * (2**attempt))
                    continue
                raise LLMProviderUnavailableError(
                    f"{provider_label} server error (HTTP {response.status_code})."
                )

            api_detail = _extract_safe_error_detail(response)
            detail_suffix = f" Details: {api_detail}" if api_detail else ""
            raise LLMError(
                f"{provider_label} API returned unexpected HTTP {response.status_code}.{detail_suffix}"
            )

    raise LLMProviderUnavailableError(f"{provider_label} request failed after retries.")


def _extract_safe_error_detail(response: httpx.Response) -> str | None:
    """Extract only the public API error message field (never headers or API keys)."""
    try:
        body = response.json()
    except ValueError:
        return None
    if isinstance(body, dict):
        err = body.get("error")
        if isinstance(err, dict) and err.get("message"):
            return str(err["message"])[:300]
        if isinstance(err, str):
            return err[:300]
    return None


def _parse_retry_after(header_value: str | None) -> float | None:
    if not header_value:
        return None
    try:
        return max(0.0, float(header_value))
    except ValueError:
        return None


def create_llm_provider(settings: Settings | None = None) -> BaseLLMProvider:
    """Create the configured LLM provider instance from centralized Settings."""
    cfg = settings or get_settings()
    provider = cfg.llm_provider.lower().strip()

    if provider == "gemini":
        return GeminiLLMProvider(
            api_key=cfg.gemini_api_key or "",
            model_name=cfg.llm_model,
            base_url=cfg.gemini_base_url,
            default_temperature=cfg.llm_temperature,
            default_max_tokens=cfg.llm_max_tokens,
            timeout_seconds=cfg.llm_timeout_seconds,
        )
    if provider == "openai":
        model_name = cfg.llm_model if cfg.llm_model != "gemini-3.5-flash-lite" else "gpt-4o-mini"
        return OpenAILLMProvider(
            api_key=cfg.openai_api_key or "",
            model_name=model_name,
            default_temperature=cfg.llm_temperature,
            default_max_tokens=cfg.llm_max_tokens,
            timeout_seconds=cfg.llm_timeout_seconds,
        )
    if provider == "ollama":
        model_name = cfg.llm_model if cfg.llm_model != "gemini-3.5-flash-lite" else "llama3.2"
        return OllamaLLMProvider(
            model_name=model_name,
            base_url=cfg.ollama_base_url,
            default_temperature=cfg.llm_temperature,
            default_max_tokens=cfg.llm_max_tokens,
            timeout_seconds=cfg.llm_timeout_seconds,
        )

    raise LLMConfigurationError(
        f"Unsupported LLM_PROVIDER '{cfg.llm_provider}'. Supported values: gemini, openai, ollama."
    )
