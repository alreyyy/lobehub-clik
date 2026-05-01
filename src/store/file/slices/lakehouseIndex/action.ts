// [clikhub] Actions for the lakehouse RAG index. The store keeps a per-fileId
// entry; the chip component polls /webapi/lakehouse/jobs/:id and writes the
// terminal state back via setLakehouseIndexEntry.
import { type StoreSetter } from '@/store/types';

import { type FileStore } from '../../store';
import { type LakehouseIndexEntry, type LakehouseIndexStatus } from './initialState';

interface KickoffResponse {
  conversation_id?: string;
  error?: string;
  filename?: string;
  job_id?: string;
  sha256?: string;
  status?: string;
}

type Setter = StoreSetter<FileStore>;

export const createLakehouseIndexSlice = (set: Setter, _get: () => FileStore, _api?: unknown) =>
  new LakehouseIndexActionImpl(set, _get, _api);

export class LakehouseIndexActionImpl {
  readonly #set: Setter;

  constructor(set: Setter, _get: () => FileStore, _api?: unknown) {
    void _api;
    void _get;
    this.#set = set;
  }

  /**
   * Fire-and-forget: post the same File the composer just uploaded to the
   * lakehouse ingest API. On success, store the returned job_id keyed by lobe
   * fileId so the status chip can poll. Failures are logged and otherwise
   * swallowed — they must NEVER bubble up and break the chat-attachment flow.
   */
  triggerLakehouseIndex = async (file: File, fileId: string): Promise<void> => {
    try {
      const formData = new FormData();
      formData.append('file', file, file.name);
      formData.append('conversation_id', fileId);

      const response = await fetch('/webapi/lakehouse/upload', {
        body: formData,
        method: 'POST',
      });

      if (!response.ok) {
        // 501 = lakehouse ingest not configured on this server (vanilla
        // upstream image). Don't render the chip at all.
        if (response.status !== 501) {
          // eslint-disable-next-line no-console
          console.warn(
            '[clikhub] lakehouse index kick-off failed:',
            response.status,
            await response.text(),
          );
        }
        return;
      }

      const data: KickoffResponse = await response.json();
      if (data.job_id) {
        this.setLakehouseIndexEntry(fileId, {
          jobId: data.job_id,
          status: (data.status as LakehouseIndexStatus) ?? 'pending',
        });
      }
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn('[clikhub] lakehouse index kick-off threw:', error);
    }
  };

  setLakehouseIndexEntry = (fileId: string, entry: LakehouseIndexEntry): void => {
    this.#set((state) => ({
      lakehouseIndex: { ...state.lakehouseIndex, [fileId]: entry },
    }));
  };

  clearLakehouseIndexEntry = (fileId: string): void => {
    this.#set((state) => {
      if (!state.lakehouseIndex[fileId]) return {};
      const next = { ...state.lakehouseIndex };
      delete next[fileId];
      return { lakehouseIndex: next };
    });
  };
}

export type LakehouseIndexAction = Pick<
  LakehouseIndexActionImpl,
  keyof LakehouseIndexActionImpl
>;
