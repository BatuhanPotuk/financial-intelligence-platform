import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isApiError, listDocuments, queryAssistant } from '@/services/api';
import type {
  AssistantQueryResponse,
  DocumentMetadata,
  IntentType,
} from '@/types';

export interface AssistantChatError {
  title: string;
  message: string;
  status: number | null;
  retryable: boolean;
  failedQuestion: string;
  failedDatasetId: number;
  failedDocumentId: string | null;
}

export interface AssistantChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  datasetId: number;
  documentId: string | null;
  response?: AssistantQueryResponse;
  error?: AssistantChatError;
}

function formatAssistantError(
  err: unknown,
  question: string,
  datasetId: number,
  documentId: string | null,
): AssistantChatError {
  if (isApiError(err)) {
    if (err.kind === 'network') {
      return {
        title: 'Backend API Unreachable',
        message:
          'Could not reach FastAPI at /api/v1/assistant/query. Verify that the backend server and PostgreSQL are running.',
        status: null,
        retryable: true,
        failedQuestion: question,
        failedDatasetId: datasetId,
        failedDocumentId: documentId,
      };
    }

    if (err.kind === 'timeout' || err.status === 504) {
      return {
        title: 'Assistant Response Timed Out',
        message:
          err.message ||
          'The LLM or retrieval step took too long to respond. You can retry the same question.',
        status: err.status,
        retryable: true,
        failedQuestion: question,
        failedDatasetId: datasetId,
        failedDocumentId: documentId,
      };
    }

    if (err.status === 429) {
      return {
        title: 'LLM / Embedding Rate Limit Reached (429)',
        message:
          err.message ||
          'Provider quota or rate limit was hit. Wait a moment and retry.',
        status: 429,
        retryable: true,
        failedQuestion: question,
        failedDatasetId: datasetId,
        failedDocumentId: documentId,
      };
    }

    if (err.status === 503) {
      return {
        title: 'LLM Provider Unavailable or Unconfigured (503)',
        message:
          err.message ||
          'Check that GEMINI_API_KEY (or configured LLM provider) is set in backend .env and reachable.',
        status: 503,
        retryable: true,
        failedQuestion: question,
        failedDatasetId: datasetId,
        failedDocumentId: documentId,
      };
    }

    if (err.status === 502) {
      return {
        title: 'Upstream AI / Vector Store Error (502)',
        message:
          err.message ||
          'The LLM provider or Qdrant vector store returned an error.',
        status: 502,
        retryable: true,
        failedQuestion: question,
        failedDatasetId: datasetId,
        failedDocumentId: documentId,
      };
    }

    if (err.status === 404) {
      return {
        title: 'Dataset or Resource Not Found (404)',
        message:
          err.message ||
          `Requested dataset (#${datasetId}) or anomaly run was not found in PostgreSQL.`,
        status: 404,
        retryable: false,
        failedQuestion: question,
        failedDatasetId: datasetId,
        failedDocumentId: documentId,
      };
    }

    return {
      title: err.status ? `Request Error (HTTP ${err.status})` : 'Assistant Error',
      message: err.message || 'An error occurred while generating the answer.',
      status: err.status,
      retryable: err.isRetryable || err.status === null || err.status >= 500,
      failedQuestion: question,
      failedDatasetId: datasetId,
      failedDocumentId: documentId,
    };
  }

  return {
    title: 'Unexpected Error',
    message:
      err instanceof Error
        ? err.message
        : 'An unexpected error occurred while querying the assistant.',
    status: null,
    retryable: true,
    failedQuestion: question,
    failedDatasetId: datasetId,
    failedDocumentId: documentId,
  };
}

export interface UseAssistantChatOptions {
  datasetId: number | null;
  enabled?: boolean;
}

export interface UseAssistantChatResult {
  messages: AssistantChatMessage[];
  isSending: boolean;
  validationNote: string | null;
  selectedMessageId: string | null;
  selectedAssistantMessage: AssistantChatMessage | null;
  activeIntents: IntentType[];
  documents: DocumentMetadata[];
  indexedDocuments: DocumentMetadata[];
  documentsLoading: boolean;
  selectedDocumentId: string;
  setSelectedDocumentId: (docId: string) => void;
  setSelectedMessageId: (msgId: string | null) => void;
  clearValidationNote: () => void;
  sendMessage: (questionText: string) => Promise<boolean>;
  retryMessage: (errorMessageId: string) => Promise<void>;
  clearThread: () => void;
  refreshDocuments: () => Promise<void>;
}

export function useAssistantChat({
  datasetId,
  enabled = true,
}: UseAssistantChatOptions): UseAssistantChatResult {
  const [messages, setMessages] = useState<AssistantChatMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [validationNote, setValidationNote] = useState<string | null>(null);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);

  const [documents, setDocuments] = useState<DocumentMetadata[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [selectedDocumentId, setSelectedDocumentId] = useState<string>('');

  const inFlightRef = useRef(false);
  const queryAbortRef = useRef<AbortController | null>(null);
  const docsAbortRef = useRef<AbortController | null>(null);

  const refreshDocuments = useCallback(async () => {
    if (!enabled) {
      return;
    }
    docsAbortRef.current?.abort();
    const controller = new AbortController();
    docsAbortRef.current = controller;
    setDocumentsLoading(true);

    try {
      const list = await listDocuments(controller.signal);
      if (!controller.signal.aborted) {
        setDocuments(list);
      }
    } catch {
      // Non-blocking: assistant still works for analytics/general queries if /documents is offline
      if (!controller.signal.aborted) {
        setDocuments([]);
      }
    } finally {
      if (!controller.signal.aborted) {
        setDocumentsLoading(false);
      }
    }
  }, [enabled]);

  useEffect(() => {
    void refreshDocuments();
    return () => {
      docsAbortRef.current?.abort();
      queryAbortRef.current?.abort();
      inFlightRef.current = false;
    };
  }, [refreshDocuments]);

  const executeQuery = useCallback(
    async (
      question: string,
      targetDatasetId: number,
      targetDocumentId: string | null,
      replaceErrorMessageId?: string,
    ): Promise<boolean> => {
      if (inFlightRef.current) {
        return false;
      }

      inFlightRef.current = true;
      setIsSending(true);
      setValidationNote(null);

      queryAbortRef.current?.abort();
      const controller = new AbortController();
      queryAbortRef.current = controller;

      if (replaceErrorMessageId) {
        setMessages((prev) => prev.filter((m) => m.id !== replaceErrorMessageId));
      } else {
        const userMsg: AssistantChatMessage = {
          id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          role: 'user',
          content: question,
          createdAt: new Date().toISOString(),
          datasetId: targetDatasetId,
          documentId: targetDocumentId,
        };
        setMessages((prev) => [...prev, userMsg]);
      }

      try {
        const response = await queryAssistant(
          {
            question,
            dataset_id: targetDatasetId,
            document_id: targetDocumentId,
            top_k: 4,
          },
          controller.signal,
        );

        if (controller.signal.aborted) {
          return false;
        }

        const assistantMsgId = `assistant-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

        if (response.error && !response.answer) {
          const errorMsg: AssistantChatMessage = {
            id: assistantMsgId,
            role: 'assistant',
            content: '',
            createdAt: new Date().toISOString(),
            datasetId: targetDatasetId,
            documentId: targetDocumentId,
            response,
            error: {
              title: 'Assistant Reported an Error',
              message: response.error,
              status: null,
              retryable: true,
              failedQuestion: question,
              failedDatasetId: targetDatasetId,
              failedDocumentId: targetDocumentId,
            },
          };
          setMessages((prev) => [...prev, errorMsg]);
          return false;
        }

        const assistantMsg: AssistantChatMessage = {
          id: assistantMsgId,
          role: 'assistant',
          content: response.answer,
          createdAt: new Date().toISOString(),
          datasetId: targetDatasetId,
          documentId: targetDocumentId,
          response,
        };

        setMessages((prev) => [...prev, assistantMsg]);
        setSelectedMessageId(assistantMsgId);
        return true;
      } catch (err: unknown) {
        if (controller.signal.aborted) {
          return false;
        }

        const formattedError = formatAssistantError(
          err,
          question,
          targetDatasetId,
          targetDocumentId,
        );
        const errorMsgId = `error-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const errorMsg: AssistantChatMessage = {
          id: errorMsgId,
          role: 'assistant',
          content: '',
          createdAt: new Date().toISOString(),
          datasetId: targetDatasetId,
          documentId: targetDocumentId,
          error: formattedError,
        };
        setMessages((prev) => [...prev, errorMsg]);
        return false;
      } finally {
        inFlightRef.current = false;
        if (!controller.signal.aborted) {
          setIsSending(false);
        }
      }
    },
    [],
  );

  const sendMessage = useCallback(
    async (questionText: string): Promise<boolean> => {
      const trimmed = questionText.trim();
      if (trimmed.length < 2) {
        setValidationNote('Please enter at least 2 characters for your financial question.');
        return false;
      }
      if (trimmed.length > 1000) {
        setValidationNote('Question exceeds the 1,000-character backend limit.');
        return false;
      }

      const resolvedDatasetId = datasetId ?? 1;
      const resolvedDocumentId = selectedDocumentId.trim() || null;
      return executeQuery(trimmed, resolvedDatasetId, resolvedDocumentId);
    },
    [datasetId, selectedDocumentId, executeQuery],
  );

  const retryMessage = useCallback(
    async (errorMessageId: string): Promise<void> => {
      const target = messages.find((m) => m.id === errorMessageId);
      if (!target?.error) {
        return;
      }
      const { failedQuestion, failedDatasetId, failedDocumentId } = target.error;
      await executeQuery(
        failedQuestion,
        failedDatasetId,
        failedDocumentId,
        errorMessageId,
      );
    },
    [messages, executeQuery],
  );

  const clearThread = useCallback(() => {
    queryAbortRef.current?.abort();
    inFlightRef.current = false;
    setIsSending(false);
    setValidationNote(null);
    setMessages([]);
    setSelectedMessageId(null);
  }, []);

  const clearValidationNote = useCallback(() => {
    setValidationNote(null);
  }, []);

  const indexedDocuments = useMemo(
    () => documents.filter((doc) => doc.processing_status === 'indexed'),
    [documents],
  );

  const selectedAssistantMessage = useMemo(() => {
    const successfulReplies = messages.filter(
      (m) => m.role === 'assistant' && Boolean(m.response),
    );
    if (successfulReplies.length === 0) {
      return null;
    }
    if (selectedMessageId) {
      const found = successfulReplies.find((m) => m.id === selectedMessageId);
      if (found) return found;
    }
    return successfulReplies[successfulReplies.length - 1];
  }, [messages, selectedMessageId]);

  const activeIntents = useMemo<IntentType[]>(() => {
    const resp = selectedAssistantMessage?.response;
    if (!resp) return [];
    if (resp.intents && resp.intents.length > 0) {
      return resp.intents;
    }
    return [resp.intent];
  }, [selectedAssistantMessage]);

  return {
    messages,
    isSending,
    validationNote,
    selectedMessageId: selectedAssistantMessage?.id ?? null,
    selectedAssistantMessage,
    activeIntents,
    documents,
    indexedDocuments,
    documentsLoading,
    selectedDocumentId,
    setSelectedDocumentId,
    setSelectedMessageId,
    clearValidationNote,
    sendMessage,
    retryMessage,
    clearThread,
    refreshDocuments,
  };
}
