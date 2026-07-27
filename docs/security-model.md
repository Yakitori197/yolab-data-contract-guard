# 安全模型 · Security model

回到 [文件中心](./README.md)。相關：[限制與效能](./limits-and-performance.md)、[相依套件](./dependencies.md)、[SECURITY.md](../SECURITY.md)。

本文件說明威脅面與對應防護。核心目標：**在 CI 日誌／PR annotation 等可能被廣泛存取的地方，
絕不外洩原始資料值、絕對路徑或環境變數**，同時避免各種輸出注入。

## 資料流 · Data flow

```
資料檔 ──(本機/runner fs)──▶ 解析(串流) ──▶ 推論 + 依 contract 驗證(僅計數) ──▶ 報告(schema/位置/計數/分類)
```

- 沒有網路呼叫、沒有上傳、沒有 token。
- 原始值只在解析當下短暫存在於記憶體，**不會**進入 finding、報告或日誌。

## 威脅與對策 · Threats & mitigations

| 威脅 | 對策 |
| --- | --- |
| 原始資料外洩到日誌／報告 | finding 只帶 `code`／`severity`／位置／計數；訊息為靜態文字＋型別／數字；`allowedValues`／`pattern`／`range` 違規只回報**筆數**。 |
| 絕對路徑外洩 | 對外只用資料集名稱與 basename；錯誤訊息不含完整路徑。 |
| ANSI escape injection（終端機） | 所有使用者衍生字串經 `stripAnsi` + 控制字元淨化；終端機色彩僅由工具自身受控地加入，可用 `--no-color` 關閉。 |
| Markdown／表格注入 | 識別字元經 `escapeMarkdown`／`escapeMarkdownTableCell`（含跳脫 `|`）。 |
| GitHub workflow command injection | annotation 透過官方 `@actions/core` 輸出（會逸出命令）；另提供 `escapeWorkflowData`／`escapeWorkflowProperty` 逸出 `%`、CR、LF、`:`、`,`。 |
| CSV formula injection | 工具**不輸出 CSV**；任何輸出都不直接回顯未處理的 cell 值。 |
| 記憶體耗盡（超大／惡意檔） | CSV 串流、NDJSON 逐行、JSON array 先檢查大小上限；列／欄／cell 上限，超限即停止。CSV 逐列累計，不先載入整檔。 |
| ReDoS（惡意 contract pattern） | **以線性時間引擎比對，而非偵測危險 pattern**：contract 的 `pattern` 一律交由 [`re2js`](https://www.npmjs.com/package/re2js)（Google RE2 的純 JavaScript 移植）編譯成有限自動機後比對，時間與被測字串長度成**線性**、與 pattern 形狀無關。因此包含**相鄰重疊量詞**（`a+a+`、`a*a*a*a*a*b`、`.*.*.*.*X`、`(a+)(a+)(a+)(a+)b`）與巢狀量詞（`(a+)+`）在內，沒有任何 pattern 能造成超線性比對，也無須維護「危險形狀黑名單」。RE2 只接受**正規（有限自動機）子集**，故 backreference 與 lookaround 這類非正規特性無法編譯，會被拒絕為 `ConfigError`。另保留 pattern 長度上限（200 字元，界定編譯成本）與被測字串長度上限（4,096 字元，超過即記為違規而不比對）；contract 檔案大小與 schema 的 datasets／columns／allowedValues 數量亦有上限。 |
| 任意程式碼執行 | 不使用 `eval`／`Function` constructor；不執行 contract 內的任何 expression／shell command。 |

## 相依與供應鏈 · Dependencies & supply chain

- 正式執行期相依最少：`ajv`、`papaparse`、`yaml`、`re2js`（皆為維護中、授權明確；`re2js` 為 MIT、零傳遞相依的純 JS 套件，因此能與 CLI 相同地被打包進 Action）。完整清單見 [dependencies.md](./dependencies.md)。
- Action bundle 以 esbuild 打包官方 `@actions/*` toolkit 與上述執行期相依（含 `re2js`）。
- **完整 `npm audit` 與 `npm audit --omit=dev` 皆為 0**；以 lockfile 釘住版本，並以 `overrides` 將少數傳遞相依固定在已修補版本。

## 不在範圍 · Out of scope

- 加密或有密碼保護的資料檔。
- 對抗擁有本機檔案系統寫入權者的攻擊（工具信任其讀取的本機檔案）。
