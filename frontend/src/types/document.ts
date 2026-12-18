export type DocumentFileType = 'pdf' | 'txt' | (string & {});

export type DocumentProcessingStatus =
  | 'uploaded'
  | 'processing'
  | 'indexed'
  | 'failed'
  | (string & {});

export interface DocumentMetadata {
  id: string;
  original_filename: string;
  file_type: DocumentFileType;
  file_size_bytes: number;
  uploaded_at: string;
  indexed_at: string | null;
  processing_status: DocumentProcessingStatus;
  page_count: number | null;
  chunk_count: number;
  embedding_model: string | null;
  error_message: string | null;
}

export interface DocumentUploadResponse {
  message: string;
  document: DocumentMetadata;
}

export interface DocumentIndexRequest {
  force_reindex?: boolean; // backend default false
  chunk_size?: number | null; // [100, 4000]
  chunk_overlap?: number | null; // [0, 2000]
}

export interface DocumentIndexResponse {
  message: string;
  already_indexed: boolean;
  chunks_indexed: number;
  warnings: string[];
  document: DocumentMetadata;
}

export interface DocumentSearchRequest {
  query: string; // minLength 2, maxLength 1000
  top_k?: number; // [1, 20], backend default 5
  document_id?: string | null;
  min_score?: number | null; // [-1.0, 1.0]
}

export interface RetrievedPassage {
  chunk_id: string;
  document_id: string;
  document_name: string;
  page_number: number | null;
  chunk_index: number;
  similarity_score: number;
  text: string;
}

export interface DocumentSearchResponse {
  query: string;
  document_id_filter: string | null;
  total_results: number;
  embedding_model: string;
  retrieval_note: string;
  results: RetrievedPassage[];
}
