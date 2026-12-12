"""FastAPI routes for the Day 3 LLM-powered natural-language financial assistant."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.routes.documents import (
    get_rag_embedding_provider,
    get_rag_settings,
    get_rag_vector_store,
)
from app.config import Settings
from app.database import get_db
from app.llm import (
    BaseLLMProvider,
    LLMAuthError,
    LLMConfigurationError,
    LLMError,
    LLMProviderUnavailableError,
    LLMRateLimitError,
    LLMTimeoutError,
    create_llm_provider,
)
from app.models.schemas import (
    AssistantQueryRequest,
    AssistantQueryResponse,
    AssistantSourceSchema,
)
from app.rag import EmbeddingError, EmbeddingRateLimitError, VectorStoreError
from app.services.assistant_service import FinancialAssistantService
from app.services.dataset_service import ResourceNotFoundError
from app.services.document_service import DocumentValidationError

router = APIRouter(prefix="/assistant", tags=["AI Assistant"])


def get_assistant_service(
    settings: Settings = Depends(get_rag_settings),
) -> FinancialAssistantService:
    """Build a FinancialAssistantService with lazy provider factories.

    Using lazy factories allows pure document queries with zero indexed chunks
    to return `insufficient_context` cleanly without prematurely failing on LLM init.
    """
    return FinancialAssistantService(
        settings=settings,
        llm_provider_factory=lambda: _resolve_llm_provider(settings),
        embedding_provider_factory=lambda: get_rag_embedding_provider(settings),
        vector_store_factory=lambda: get_rag_vector_store(settings),
    )


def _resolve_llm_provider(settings: Settings) -> BaseLLMProvider:
    return create_llm_provider(settings)


@router.post(
    "/query",
    response_model=AssistantQueryResponse,
    summary="Ask a natural-language financial question",
    description=(
        "Classifies the question using hybrid rule-first + optional LLM-fallback routing "
        "(supporting single- and multi-intent queries), fetches verified financial analytics, "
        "Isolation Forest anomaly metrics, and/or RAG document passages, and returns a "
        "grounded natural-language answer with full source citations."
    ),
)
def query_assistant(
    payload: AssistantQueryRequest,
    db: Session = Depends(get_db),
    assistant_service: FinancialAssistantService = Depends(get_assistant_service),
) -> AssistantQueryResponse:
    try:
        result = assistant_service.answer_question(
            db,
            question=payload.question,
            dataset_id=payload.dataset_id,
            document_id=payload.document_id,
            top_k=payload.top_k,
            min_score=payload.min_score,
        )
    except ResourceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except (DocumentValidationError, ValueError) as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except LLMConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except (LLMRateLimitError, EmbeddingRateLimitError) as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
        ) from exc
    except LLMTimeoutError as exc:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail=str(exc),
        ) from exc
    except LLMProviderUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except (LLMAuthError, LLMError, EmbeddingError, VectorStoreError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    return AssistantQueryResponse(
        question=result["question"],
        intent=result["intent"],
        intents=result["intents"],
        is_multi_intent=result["is_multi_intent"],
        intent_confidence=result["intent_confidence"],
        intent_method=result["intent_method"],
        answer=result["answer"],
        sources=[AssistantSourceSchema(**src) for src in result["sources"]],
        analytical_data=result["analytical_data"],
        provider=result["provider"],
        model=result["model"],
        token_usage=result["token_usage"],
        status=result["status"],
        warnings=result["warnings"],
        error=result["error"],
    )
