// [clikhub] State for the lakehouse RAG-index status chip surfaced next to
// each upload. Keyed by lobe's fileId so the chip in UploadDetail can render
// without prop-drilling. Contents are ephemeral — not persisted to the lobe
// database; on page refresh the user loses the visual chip but the lakehouse
// pipeline keeps running on its own.
export type LakehouseIndexStatus = 'pending' | 'running' | 'done' | 'error';

export interface LakehouseIndexEntry {
  chunkCount?: number;
  documentId?: string;
  error?: string;
  jobId: string;
  status: LakehouseIndexStatus;
}

export interface LakehouseIndexState {
  lakehouseIndex: Record<string, LakehouseIndexEntry>;
}

export const initialLakehouseIndexState: LakehouseIndexState = {
  lakehouseIndex: {},
};
