// [clikhub] Inline chip showing lakehouse RAG-index status next to each
// uploaded file. Polls /webapi/lakehouse/jobs/:id with exponential backoff,
// stops on terminal state, and writes the final state back into the file
// store so the chip survives re-mounts within the same session.
import { Text } from '@lobehub/ui';
import { CheckCircle2Icon, CircleAlertIcon, LoaderIcon } from 'lucide-react';
import { memo, useEffect } from 'react';

import { useFileStore } from '@/store/file';
import {
  type LakehouseIndexEntry,
  type LakehouseIndexStatus,
} from '@/store/file/slices/lakehouseIndex';
import { lakehouseIndexSelectors } from '@/store/file/slices/lakehouseIndex/selectors';

interface LakehouseIndexStatusProps {
  fileId?: string;
}

const ICON_BY_STATUS: Record<LakehouseIndexStatus, typeof LoaderIcon> = {
  done: CheckCircle2Icon,
  error: CircleAlertIcon,
  pending: LoaderIcon,
  running: LoaderIcon,
};

const COLOR_BY_STATUS: Record<LakehouseIndexStatus, string | undefined> = {
  done: undefined,
  error: '#d4380d',
  pending: undefined,
  running: undefined,
};

const labelFor = (entry: LakehouseIndexEntry): string => {
  switch (entry.status) {
    case 'done': {
      return entry.chunkCount && entry.chunkCount > 0
        ? `Indexed · ${entry.chunkCount} chunks`
        : 'Indexed';
    }
    case 'error': {
      return `Index failed${entry.error ? `: ${entry.error.slice(0, 60)}` : ''}`;
    }
    case 'running': {
      return 'Indexing…';
    }
    default: {
      return 'Queued for indexing';
    }
  }
};

const POLL_BASE_MS = 2000;
const POLL_MAX_MS = 60_000;
const POLL_BACKOFF = 1.4;

const LakehouseIndexStatus = memo<LakehouseIndexStatusProps>(({ fileId }) => {
  const entry = useFileStore(fileId ? lakehouseIndexSelectors.entry(fileId) : () => undefined);
  const setEntry = useFileStore((s) => s.setLakehouseIndexEntry);

  useEffect(() => {
    if (!fileId || !entry?.jobId) return;
    if (entry.status === 'done' || entry.status === 'error') return;

    let cancelled = false;
    let delay = POLL_BASE_MS;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      if (cancelled) return;
      try {
        const response = await fetch(`/webapi/lakehouse/jobs/${entry.jobId}`);
        if (!response.ok) {
          // 501 means lakehouse is unconfigured on this server — bail out.
          if (response.status === 501) return;
          throw new Error(`status ${response.status}`);
        }
        const data: {
          chunk_count?: number | null;
          document_id?: string | null;
          error?: string | null;
          status: LakehouseIndexStatus;
        } = await response.json();

        if (cancelled) return;
        setEntry(fileId, {
          chunkCount: data.chunk_count ?? undefined,
          documentId: data.document_id ?? undefined,
          error: data.error ?? undefined,
          jobId: entry.jobId,
          status: data.status,
        });

        if (data.status === 'done' || data.status === 'error') return;
      } catch (error) {
        // eslint-disable-next-line no-console
        console.warn('[clikhub] lakehouse status poll failed:', error);
      }

      delay = Math.min(delay * POLL_BACKOFF, POLL_MAX_MS);
      timer = setTimeout(poll, delay);
    };

    timer = setTimeout(poll, delay);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [fileId, entry?.jobId, entry?.status, setEntry]);

  if (!entry) return null;
  const Icon = ICON_BY_STATUS[entry.status];
  const color = COLOR_BY_STATUS[entry.status];
  const isSpinning = entry.status === 'pending' || entry.status === 'running';

  return (
    <Text
      style={{
        alignItems: 'center',
        color,
        display: 'inline-flex',
        fontSize: 12,
        gap: 4,
      }}
      type={'secondary'}
    >
      <Icon
        size={12}
        style={
          isSpinning
            ? { animation: 'spin 1.4s linear infinite' }
            : undefined
        }
      />
      {labelFor(entry)}
    </Text>
  );
});

LakehouseIndexStatus.displayName = 'LakehouseIndexStatus';

export default LakehouseIndexStatus;
