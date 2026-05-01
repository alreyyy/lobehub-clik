// [clikhub] Step definitions for the lakehouse upload journey.
// Mocks the /webapi/lakehouse/* proxy via the LakehouseMockManager. The
// composer and upload action are unmocked — we exercise the real fork code.
import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';
import { resolve } from 'node:path';

import { lakehouseMock } from '../../mocks/lakehouse';
import { CustomWorld } from '../../support/world';

const FIXTURES_DIR = resolve(__dirname, '../../fixtures');

Given('lakehouse 上传 API 已被 mock', async function (this: CustomWorld) {
  lakehouseMock.reset();
  await lakehouseMock.setup(this.page);
});

Given('lakehouse 上传 API 返回 501 Not Implemented', async function (this: CustomWorld) {
  lakehouseMock.setUploadStatus(501);
});

Given(
  'lakehouse 上传 API 在第二次轮询时返回状态 "error"',
  async function (this: CustomWorld) {
    lakehouseMock.forceErrorAt(2, 'mocked terminal error');
  },
);

When(
  '用户在聊天输入框拖入 fixture 文件 {string}',
  async function (this: CustomWorld, filename: string) {
    const fixturePath = resolve(FIXTURES_DIR, filename);

    // The chat composer registers a hidden file input. Pick the first one.
    // Fall back to a drop-zone selector if the input isn't directly reachable.
    const fileInput = this.page.locator('input[type="file"]').first();
    await fileInput.setInputFiles(fixturePath);
  },
);

Then(
  '文件预览块应该出现 "Indexing…" 状态芯片',
  async function (this: CustomWorld) {
    // The chip text starts as "Queued for indexing" or "Indexing…" depending
    // on whether the first poll has fired yet — match either prefix.
    const chip = this.page.getByText(/Queued for indexing|Indexing…/);
    await expect(chip).toBeVisible({ timeout: 10_000 });
  },
);

Then(
  '在 {int} 秒内状态芯片应该变为 {string}',
  async function (this: CustomWorld, seconds: number, expected: string) {
    const chip = this.page.getByText(expected);
    await expect(chip).toBeVisible({ timeout: seconds * 1000 });
  },
);

Then(
  '状态芯片应该变为以 "Index failed" 开头的错误文本',
  async function (this: CustomWorld) {
    const chip = this.page.getByText(/^Index failed/);
    await expect(chip).toBeVisible({ timeout: 30_000 });
  },
);

Then(
  '文件预览块应该完成上传但不应出现 "Indexing…" 状态芯片',
  async function (this: CustomWorld) {
    // After the standard upload completes, the file is in the preview tray.
    // Give the chip 3s to NOT appear — chip should never render when the
    // proxy returned 501 because the slice never received a job_id.
    const chip = this.page.getByText(/Queued for indexing|Indexing…/);
    await expect(chip).toBeHidden({ timeout: 3000 });
  },
);

Then(
  '文件应被加入聊天附件列表',
  async function (this: CustomWorld) {
    // Filename surfaces in the upload tray.
    const file = this.page.getByText('smoke.csv').first();
    await expect(file).toBeVisible({ timeout: 10_000 });
  },
);

Then(
  '文件应仍在聊天附件列表中',
  async function (this: CustomWorld) {
    const file = this.page.getByText('smoke.csv').first();
    await expect(file).toBeVisible({ timeout: 5000 });
  },
);

Then(
  'lakehouse mock 应该收到 {int} 次 /ingest/upload 调用',
  function (this: CustomWorld, expected: number) {
    if (lakehouseMock.uploadCallCount() !== expected) {
      throw new Error(
        `expected ${expected} upload calls, got ${lakehouseMock.uploadCallCount()}`,
      );
    }
  },
);

Then(
  'lakehouse mock 应该至少被轮询 {int} 次 /ingest/jobs/',
  function (this: CustomWorld, atLeast: number) {
    if (lakehouseMock.pollCallCount() < atLeast) {
      throw new Error(
        `expected ≥${atLeast} job polls, got ${lakehouseMock.pollCallCount()}`,
      );
    }
  },
);
