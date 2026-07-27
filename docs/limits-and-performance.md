# 限制與效能 · Limits & performance

回到 [文件中心](./README.md)。

所有上限都是**有限但寬鬆**的預設值，用來防止惡意或異常巨大的輸入耗盡記憶體／時間。
權威來源為 [`src/shared/limits.ts`](../src/shared/limits.ts)；超過任一上限即以友善的 `LimitError`（exit code 2）停止。

## 預設資源上限 · Default limits

| 項目 | 預設值 | 常數 | 可否調整 |
| --- | --- | --- | --- |
| 單檔大小 | 50 MB | `DEFAULT_LIMITS.maxFileSizeBytes` | `--max-file-size`／Action `max-file-size` |
| 最大列數 | 5,000,000 | `DEFAULT_LIMITS.maxRows` | `--max-rows`／Action `max-rows`（硬上限，非取樣） |
| 最大欄數 | 4,096 | `DEFAULT_LIMITS.maxColumns` | —（固定） |
| 最大 cell 總數 | 20,000,000 | `DEFAULT_LIMITS.maxCells` | —（隨列／欄上限） |
| pattern 被測字串長度 | 4,096 字元 | `MAX_PATTERN_TEST_LENGTH` | —（固定） |
| pattern 原始長度 | 200 字元 | `MAX_PATTERN_LENGTH` | —（固定） |
| 每欄唯一值追蹤上限 | 200,000 | `MAX_UNIQUE_TRACKED` | —（固定） |
| 全域唯一值追蹤上限 | 1,000,000 | `MAX_UNIQUE_TRACKED_TOTAL` | —（固定） |
| contract 檔案大小 | 1,000,000 bytes | `MAX_CONTRACT_BYTES` | —（以 UTF-8 bytes 計；adapter 先 stat 再讀，parseContract 另以 `Buffer.byteLength` 複檢） |
| 列數 drift 警告門檻 | 0.5 | `DEFAULT_ROW_COUNT_DRIFT_THRESHOLD` | contract `rowCountDriftThreshold` |

> **上限即硬上限，不是取樣**：`--max-rows`／`--max-file-size` 只是**調高或調低**上限值；資料一旦超過當時的上限，會直接以 `LimitError`（exit code 2）停止，**不會**只掃描前 N 列。目前**沒有取樣模式**（列於 [README](../README.md) 的 Roadmap）。

## 串流 vs 整體讀取

- **CSV**：以 `papaparse` **串流**逐列解析，逐列累計統計，不先載入整檔——記憶體用量與檔案大小無關（僅與欄數／唯一值追蹤有關）。
- **NDJSON／JSONL**：**逐行**解析，與 CSV 類似的串流特性。
- **JSON array**：必須**整體載入**才能解析（陣列需完整結構），因此**先檢查檔案大小上限再讀取**，避免載入超大檔。
  若你的資料很大，優先使用 CSV 或 NDJSON。

## 唯一性追蹤與 fail-closed

驗證 `unique:true` 需要記住已見過的值。為避免記憶體耗盡，追蹤有**每欄**（200,000）與**全域**（1,000,000）兩層上限：

- 未達上限：正常比對，重複值 → `contract.uniqueViolation`（breaking）。
- **達到上限**：無法再完整驗證該欄唯一性。此時**不會**靜默放行，而是產生
  `contract.uniqueUnverified`（**breaking**）——「無法證明唯一」視同「未通過」（fail-closed）。
  推論輸出中該欄的 `uniqueRatio` 會標記為近似值（`uniqueRatioApprox=true`）。

處理方式：**縮小或拆分資料**。追蹤上限（`MAX_UNIQUE_TRACKED`／`MAX_UNIQUE_TRACKED_TOTAL`）是**內建常數，沒有 CLI／Action 旗標可調**；進階使用者可修改 [`src/shared/limits.ts`](../src/shared/limits.ts) 後**重新建置**，但一般使用情境請以縮小／拆分資料為主。

## pattern 限制與**實際**安全保證

contract 的 `pattern` 一律交由**線性時間 RE2 引擎**（`re2js`，Google RE2 的純 JS 移植）編譯與比對：

- **保證**：比對時間與**被測字串長度成線性**、與 pattern 形狀無關。因此沒有任何 pattern（包含相鄰重疊量詞
  `a+a+`、`a*a*a*a*a*b` 或巢狀量詞 `(a+)+`）能造成超線性回溯——這是**引擎層級的保證**，不是靠偵測危險形狀。
- **限制**：RE2 只接受正規（有限自動機）子集，**不支援** backreference 與 lookaround；這類 pattern 會在編譯時被
  `ConfigError` 拒絕。pattern 原始長度上限 200 字元（界定編譯成本）；被測字串超過 4,096 字元則直接記為違規而不比對
  （界定每值工作量）。

完整威脅分析見 [安全模型](./security-model.md)。

## 大型資料使用建議

- 盡量用 **CSV／NDJSON**（串流）而非大型 **JSON array**（需整體載入）。
- `--max-rows`／`--max-file-size` 是**硬上限**：超過即 `LimitError`（exit code 2）停止，不會只取前 N 列（取樣模式列於 README Roadmap，目前未實作）。資料合理但超過預設時可調高上限；異常巨大時請在上游先縮小。
- 對非常寬（欄數多）的資料，注意 4,096 欄與 cell 總數上限。
- 在 CI 中對大型資料，優先在產生資料的步驟就近檢查，避免把巨檔搬進 runner。
