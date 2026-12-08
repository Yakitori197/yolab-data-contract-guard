# 疑難排解 · Troubleshooting

回到 [文件中心](./README.md)。

先記住 exit code 的意義（詳見 [Findings 與報告](./findings-and-reports.md)）：

| Code | 意義 | 通常代表 |
| --- | --- | --- |
| `0` | 通過 | 未達 `fail-on` 門檻。 |
| `1` | 偵測到問題 | 有 breaking（或違反 `--fail-on`）。**這是預期的「檢查失敗」，不是程式壞掉。** |
| `2` | 錯誤 | 設定／輸入／內部錯誤（`ConfigError`／`InputError`／`LimitError`）。 |

## Contract 錯誤（exit 2）

- **YAML 語法或 schema 不符**：訊息會標出邏輯位置。對照 [Contract 格式](./contract-format.md) 檢查欄位型別與必填。
  contract 本身以 JSON Schema 2020-12（[`schemas/contract.schema.json`](../schemas/contract.schema.json)）驗證。
- **contract 檔過大**：以 **UTF-8 位元組**計超過 `MAX_CONTRACT_BYTES`（1,000,000 bytes）即被拒——檔案 adapter 會先 `stat` 再讀取（不把巨大 contract 載入記憶體），`parseContract` 另以 `Buffer.byteLength` 複檢。正常 contract 遠小於此。
- **pattern 被拒**：若 pattern 使用 **backreference 或 lookaround**，線性引擎不支援，會以 `ConfigError` 拒絕——
  請改寫為正規子集（例如以字元類別取代）。pattern 超過 200 字元也會被拒。見 [限制與效能](./limits-and-performance.md)。

## 空 glob（Action：no files matched）

- 若 `paths` 沒比對到任何檔案，**預設（`allow-empty:false`）會失敗**並產生 `action.noFilesMatched`（breaking、exit 1）。
- 這通常代表 `paths` glob 寫錯、或 `actions/checkout` 尚未取出檔案。先確認 glob 與 checkout 步驟。
- 註解要獨立成一行；寫在 pattern 後面的 `# ...` 會被當成 pattern 的一部分。
- `*`、`**` 不會比對 `.` 開頭的檔名或資料夾；若資料放在 `.data/` 之類的位置，請在 pattern 中明寫。寫法細節見 [GitHub Action](./github-action.md) 的〈`paths` 寫法〉。
- 若「沒有檔案」對你是可接受的，設 `allow-empty: true` 讓它通過。見 [GitHub Action](./github-action.md)。

## Dataset 對應（多 dataset）

- 單一 dataset 的 contract：所有比對到的檔案都套用該 dataset。
- 多 dataset：以 dataset 的 `path` 或名稱／basename 比對檔案。若**對應不到**或**歧義**（多個 dataset 同 basename 且無精確 `path`），
  該檔會產生 breaking finding 而非被略過。請在 contract 為各 dataset 填明確的 `path`。
- CLI 端可用 `--dataset <name>` 明確指定。

## CSV header／ragged row

- **重複或衝突的欄名**：直接以 `InputError`（exit 2）拒絕，**不會**把兩欄合併統計——請先修正 header。
- **某列欄位數多於標題列**：以 `InputError` 拒絕（不靜默丟棄多出的欄）。
- **某列欄位數少於標題列**：以空值補齊（視為缺漏）。
- **完全空的 CSV**：友善報錯。
- **只有標題、沒有資料列**：正常，產生型別為 `null` 的欄位 schema（不是空欄位清單）。

## `contract.uniqueUnverified`（唯一性無法驗證）

- 代表資料量超過唯一性追蹤上限，無法完整驗證 `unique:true`，因此 fail-closed 視為未通過（breaking）。
- 處理：**縮小或拆分資料**。追蹤上限是內建常數、**沒有 CLI／Action 旗標**可調；進階者可修改 [`src/shared/limits.ts`](../src/shared/limits.ts) 後重新建置。詳見 [限制與效能](./limits-and-performance.md)。

## 資源上限（exit 2）

- 檔案大小、列數、欄數、cell 數超限都會以 `LimitError` 停止。用 `--max-rows`／`--max-file-size` 調整，
  或改用串流友善的 CSV／NDJSON。大型 JSON array 需整體載入，最易觸發大小上限。

## Action bundle／Node runtime 問題

- **Action 行為與預期不符**：確認 [`dist/index.cjs`](../dist/index.cjs) 為最新。若改過 `src/action` 或 Action 相依，
  需重跑 `npm run build:action` 並重新 commit `dist/index.cjs`（見 [開發指南](./development.md) 的 clean 警告）。
- **本機重現 Action**：`node dist/index.cjs`，並以 `INPUT_*` 環境變數提供 inputs（測試作法見
  [`tests/action/bundle.test.ts`](../tests/action/bundle.test.ts)）。
- **Node 版本**：CLI 需 Node ≥ 22；Action 於 GitHub 的 `node24` runtime 執行。過舊的 Node 可能不支援使用到的語法。

## 找不到答案？

- 一般用法：[CLI 使用說明](./cli.md)、[GitHub Action](./github-action.md)。
- 想了解某個 finding：[Findings 與報告](./findings-and-reports.md) 的代碼清單。
- 安全性：[安全模型](./security-model.md)、[SECURITY.md](../SECURITY.md)。
- 仍無法解決：開 issue（見 [CONTRIBUTING.md](../CONTRIBUTING.md)）。
