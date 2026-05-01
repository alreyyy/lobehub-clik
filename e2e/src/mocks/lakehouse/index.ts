// [clikhub] Mock the /webapi/lakehouse/* proxy that the LakehouseIndexStatus
// chip talks to. Keeps E2E tests deterministic — no real lakehouse stack
// needed, no MinIO, no Trino, no Qdrant.
//
// Pairs with the chip's polling cadence (2s base × 1.4 backoff, capped 60s):
// the mock advances state on each subsequent /ingest/jobs/:id call so we
// don't have to fiddle with timers.
import type { Page, Route } from 'playwright';

type JobStatus = 'pending' | 'running' | 'done' | 'error';

interface JobState {
  chunkCount?: number;
  documentId?: string;
  error?: string;
  jobId: string;
  pollCount: number;
  status: JobStatus;
}

interface LakehouseMockConfig {
  /** Override status returned by the next /jobs/:id poll. */
  forceStatus?: { atPollCount: number; status: JobStatus; error?: string };
  /** When non-null, /ingest/upload returns this status instead of 202. */
  uploadStatus: number | null;
  /** Final chunk count reported on terminal "done". */
  finalChunkCount: number;
  /** How many polls before transitioning to "done" (or `forceStatus`). */
  pollsBeforeTerminal: number;
}

class LakehouseMockManager {
  private config: LakehouseMockConfig = {
    finalChunkCount: 3,
    forceStatus: undefined,
    pollsBeforeTerminal: 1, // first poll already terminal — fast tests
    uploadStatus: null,
  };

  private state: Map<string, JobState> = new Map();
  private uploadCalls = 0;
  private pollCalls = 0;

  reset(): void {
    this.config = {
      finalChunkCount: 3,
      forceStatus: undefined,
      pollsBeforeTerminal: 1,
      uploadStatus: null,
    };
    this.state.clear();
    this.uploadCalls = 0;
    this.pollCalls = 0;
  }

  setUploadStatus(status: number | null): void {
    this.config.uploadStatus = status;
  }

  setFinalChunkCount(n: number): void {
    this.config.finalChunkCount = n;
  }

  forceErrorAt(pollCount: number, message: string = 'mocked failure'): void {
    this.config.forceStatus = { atPollCount: pollCount, status: 'error', error: message };
  }

  uploadCallCount(): number {
    return this.uploadCalls;
  }

  pollCallCount(): number {
    return this.pollCalls;
  }

  async setup(page: Page): Promise<void> {
    await page.route('**/webapi/lakehouse/upload', (route) => this.handleUpload(route));
    await page.route(/.*\/webapi\/lakehouse\/jobs\/[A-Za-z0-9_-]+$/, (route) =>
      this.handleJob(route),
    );
  }

  private async handleUpload(route: Route): Promise<void> {
    this.uploadCalls += 1;
    if (this.config.uploadStatus !== null && this.config.uploadStatus !== 202) {
      await route.fulfill({
        body: JSON.stringify({ error: `mocked status ${this.config.uploadStatus}` }),
        contentType: 'application/json',
        status: this.config.uploadStatus,
      });
      return;
    }
    const jobId = `mockjob-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    this.state.set(jobId, {
      jobId,
      pollCount: 0,
      status: 'pending',
    });
    await route.fulfill({
      body: JSON.stringify({
        conversation_id: 'mock-conv',
        filename: 'smoke.csv',
        job_id: jobId,
        sha256: 'd'.repeat(64),
        status: 'pending',
      }),
      contentType: 'application/json',
      status: 202,
    });
  }

  private async handleJob(route: Route): Promise<void> {
    this.pollCalls += 1;
    const url = route.request().url();
    const match = url.match(/\/webapi\/lakehouse\/jobs\/([A-Za-z0-9_-]+)$/);
    const jobId = match?.[1] ?? '';
    const state = this.state.get(jobId);
    if (!state) {
      await route.fulfill({
        body: JSON.stringify({ error: 'not found' }),
        contentType: 'application/json',
        status: 404,
      });
      return;
    }
    state.pollCount += 1;

    if (
      this.config.forceStatus &&
      state.pollCount >= this.config.forceStatus.atPollCount
    ) {
      state.status = this.config.forceStatus.status;
      state.error = this.config.forceStatus.error;
    } else if (state.pollCount >= this.config.pollsBeforeTerminal) {
      state.status = 'done';
      state.chunkCount = this.config.finalChunkCount;
      state.documentId = 'mock-document-id';
    } else {
      state.status = 'running';
    }

    await route.fulfill({
      body: JSON.stringify({
        chunk_count: state.chunkCount ?? null,
        conversation_id: 'mock-conv',
        created_at: new Date().toISOString(),
        document_id: state.documentId ?? null,
        error: state.error ?? null,
        filename: 'smoke.csv',
        id: jobId,
        mime: 'text/csv',
        sha256: 'd'.repeat(64),
        status: state.status,
        updated_at: new Date().toISOString(),
      }),
      contentType: 'application/json',
      status: 200,
    });
  }
}

export const lakehouseMock = new LakehouseMockManager();
