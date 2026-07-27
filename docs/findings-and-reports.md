# Findings 與報告 · Findings & reports

回到 [文件中心](./README.md)。

本工具的輸出核心是一組 **finding**，彙整成一份 **report**。所有 finding 只描述
**哪裡（location）、幾筆／多少（metrics）、屬於哪一類（code／severity／category）**，
**永遠不含原始資料值**（理由見 [安全模型](./security-model.md)）。

## Finding 欄位

型別定義見 [`src/shared/types.ts`](../src/shared/types.ts)。

| 欄位 | 說明 |
| --- | --- |
| `code` | 穩定的機器可讀代碼（如 `column.removed`）。可用於分類、篩選、告警規則。 |
| `severity` | `breaking`／`warning`／`info`。 |
| `category` | 粗分類：`schema`／`type`／`nullability`／`constraint`／`order`／`volume`／`parse`／`input`。 |
| `message` | 人類可讀、**不含原始值**的描述（靜態文字＋型別／數字）。 |
| `location` | `{ dataset?, column?, columnIndex? }`；識別字元已淨化，不含絕對路徑。 |
| `metrics` | 只有數字（計數／比例），例如 `violations`、`emptyCount`、`changeRatio`。 |

## Severity 的意義

| Severity | 意義 | 對 exit code 的影響 |
| --- | --- | --- |
| `breaking` | 會破壞既有資料消費者的變更或違規。 | 觸發 exit code 1（除非 `--fail-on never`）。 |
| `warning` | 需要注意、可能有風險，但未必破壞相容性。 | 只有 `--fail-on warning` 時才觸發失敗。 |
| `info` | 純資訊（相容的擴充、選用欄缺漏、解析提醒）。 | 不影響 exit code。 |

## 穩定 finding code 清單

以下代碼視為對外契約，會盡量維持穩定。severity 在特定情況下可能因 contract 設定而不同（如額外欄位）。

### `check`（依 contract 驗證，見 [`checkContract.ts`](../src/core/validation/checkContract.ts)）

| code | severity | category | 觸發條件 |
| --- | --- | --- | --- |
| `contract.requiredMissing` | breaking | schema | 必要欄位在資料中不存在。 |
| `contract.optionalMissing` | info | schema | 選用欄位（`required:false`）不存在。 |
| `contract.typeIncompatible` | breaking | type | 推論型別不滿足契約型別。 |
| `contract.nullableViolation` | breaking | nullability | `nullable:false` 但有空值／缺漏（`metrics.emptyCount`）。 |
| `contract.uniqueViolation` | breaking | constraint | `unique:true` 但出現重複值。 |
| `contract.uniqueUnverified` | breaking | constraint | 資料量超過唯一性追蹤上限而**無法完整驗證**（fail-closed，見下）。 |
| `contract.allowedValuesViolation` | breaking | constraint | 出現不在 `allowedValues` 的值（`metrics.violations`）。 |
| `contract.rangeViolation` | breaking | constraint | 超出 `min`／`max`（`metrics.violations`）。 |
| `contract.patternViolation` | breaking | constraint | 不符合 `pattern`（`metrics.violations`）。 |
| `contract.additionalColumn` | breaking | schema | 出現契約未列出的欄位，且 `allowAdditionalColumns:false`。 |
| `contract.additionalColumnAllowed` | warning | schema | 同上但 `allowAdditionalColumns:true`。 |
| `contract.orderViolation` | breaking | order | `enforceColumnOrder:true` 但欄位順序不符。 |

### `diff`（兩 schema 差異，見 [`diffSchemas.ts`](../src/core/drift/diffSchemas.ts)）

| code | severity | category | 觸發條件 |
| --- | --- | --- | --- |
| `column.removed` | breaking | schema | baseline 有、current 沒有的欄位。 |
| `column.added` | info | schema | current 新增的欄位（additive）。 |
| `type.incompatible` | breaking | type | 型別變化不相容。 |
| `type.mixed` | warning | type | 型別變化需人工確認相容性。 |
| `type.widened` | info | type | 相容的型別擴充（如 integer→number）。 |
| `nullable.introduced` | warning | nullability | 欄位開始出現空值（`metrics.currentNullRatio`）。 |
| `nullable.ratioChanged` | warning | nullability | 空值比例明顯變化（`metrics.baselineNullRatio`／`currentNullRatio`）。 |
| `column.orderChanged` | warning | order | 共同欄位順序改變（未強制）。 |
| `column.orderViolation` | breaking | order | 順序改變且 `enforceColumnOrder:true`。 |
| `volume.rowCountChanged` | warning | volume | 列數變化超過門檻（`metrics.baselineRows`／`currentRows`／`changeRatio`）。 |

### 共用／adapter

| code | severity | category | 來源 |
| --- | --- | --- | --- |
| `parse.warning` | info | parse | 解析時的非致命提醒（check／init）。 |
| `file.error` | breaking | input | Action 處理單一檔案失敗（訊息已淨化）。 |
| `action.noFilesMatched` | breaking | input | Action 的 `paths` glob 無匹配，且 `allow-empty:false`。 |

> **不猜測 rename**：一欄刪除與一欄新增只會分別產生 `column.removed` 與 `column.added`，工具不會臆測兩者是同一欄改名。

## `--fail-on` 判斷

`--fail-on`（CLI）／`fail-on`（Action）決定哪種 severity 會讓程式以 exit code 1 失敗：

| `fail-on` | 失敗條件 |
| --- | --- |
| `breaking`（預設） | 有任何 `breaking` finding。 |
| `warning` | 有任何 `breaking` 或 `warning`。 |
| `never` | 永不因 finding 失敗（仍會輸出報告；設定／輸入錯誤仍為 exit code 2）。 |

Exit code 對映：

| Code | 意義 |
| --- | --- |
| `0` | 通過（未達 `fail-on` 門檻）。 |
| `1` | 達到 `fail-on` 門檻（預設為出現 breaking）。 |
| `2` | 設定／輸入／內部錯誤（`ConfigError`／`InputError`／`LimitError`）。 |

## 輸出格式 · Output formats

以 `--format`（CLI）／`report-format`（Action）選擇：

- **text**（預設 CLI）：人類可讀、每行一筆 `SEVERITY  code  location  message`；色彩可用 `--no-color` 關閉。
  `--quiet` 時成功不輸出。stdout 只放報告、stderr 只放錯誤。
- **markdown**（預設 Action）：GitHub Step Summary 用的表格（Severity／Code／Location／Message），識別字元經逸出。
- **json**：**純合法 JSON**（不混入文字／色彩），結構對應 [`Report`](../src/shared/types.ts)：

```json
{
  "tool": "YoLab Data Contract Guard",
  "version": 1,
  "generatedAt": "<ISO 時間>",
  "command": "check",
  "summary": { "breaking": 0, "warning": 0, "info": 0, "total": 0 },
  "findings": [
    { "code": "…", "severity": "…", "category": "…", "message": "…",
      "location": { "dataset": "…", "column": "…", "columnIndex": 0 },
      "metrics": { "violations": 3 } }
  ],
  "schema": { "…": "（init／diff 附帶的 schema snapshot）" }
}
```

## Action outputs 與 no-match 行為

Action 額外提供 outputs（見 [GitHub Action](./github-action.md)）：`status`（`pass`／`fail`）、`breaking-count`、
`warning-count`、`report-path`（runner 上的報告檔）。

**no-match（`paths` glob 無匹配）行為刻意一致、不假綠燈**：

| `allow-empty` | 結果 |
| --- | --- |
| `false`（預設） | 產生一筆 `action.noFilesMatched`（breaking）；`status=fail`、`breaking-count=1`、report `summary.breaking=1`／`total=1`、findings 含該筆、**step exit code = 1**。 |
| `true` | 視為通過：`status=pass`、`breaking-count=0`、report `summary` 全 0、exit code 0。 |
