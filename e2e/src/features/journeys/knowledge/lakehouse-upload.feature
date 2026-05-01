# [clikhub] Lakehouse RAG-index entrypoint upload — composer drop → MinIO →
# parse/chunk/embed/index → status chip transitions Indexing… → Indexed N chunks.
#
# Tagged @wip until cucumber + the fork build are wired into CI; the feature is
# meant to run locally once `bun e2e/scripts/setup.ts --build --start` is
# pointed at the clikhub-patched fork image.
@journey @knowledge @lakehouse @clikhub @P2 @wip
Feature: Lakehouse RAG indexing entrypoint
  作为用户，我希望从聊天输入框上传的文件能被自动切片、向量化并写入 lakehouse，
  这样我在同一会话中就能立刻基于刚上传的内容进行问答。

  Background:
    Given lakehouse 上传 API 已被 mock
    And 用户已登录系统
    And 用户在新会话中

  @LAKEHOUSE-UPLOAD-001 @P1
  Scenario: 拖入 CSV 后看到 Indexed N chunks
    When 用户在聊天输入框拖入 fixture 文件 "smoke.csv"
    Then 文件预览块应该出现 "Indexing…" 状态芯片
    And 在 30 秒内状态芯片应该变为 "Indexed 3 chunks"
    And lakehouse mock 应该收到 1 次 /ingest/upload 调用
    And lakehouse mock 应该至少被轮询 1 次 /ingest/jobs/

  @LAKEHOUSE-UPLOAD-002 @P2
  Scenario: lakehouse 服务关闭时仅显示常规上传，无索引芯片
    Given lakehouse 上传 API 返回 501 Not Implemented
    When 用户在聊天输入框拖入 fixture 文件 "smoke.csv"
    Then 文件预览块应该完成上传但不应出现 "Indexing…" 状态芯片
    # 普通聊天附件流程必须不被影响
    And 文件应被加入聊天附件列表

  @LAKEHOUSE-UPLOAD-003 @P2
  Scenario: 索引失败时显示错误并保留文件
    Given lakehouse 上传 API 在第二次轮询时返回状态 "error"
    When 用户在聊天输入框拖入 fixture 文件 "smoke.csv"
    Then 状态芯片应该变为以 "Index failed" 开头的错误文本
    And 文件应仍在聊天附件列表中
