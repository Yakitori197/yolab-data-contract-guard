# 安全政策 · Security Policy

## 回報漏洞 · Reporting a vulnerability

請透過 GitHub 的 **Security → Report a vulnerability** 進行**私密回報**（private vulnerability reporting）。

> ⚠️ **請勿開立公開 Issue 或 Pull Request 回報安全性問題**，以免在修補前公開細節。
> Please do **not** open a public issue or pull request for security problems.

- 回報中**請勿**附上任何真實或敏感資料；示範請使用完全虛構的合成資料。
- 請描述重現步驟、影響範圍與（若有）建議修正方向。

## 安全設計 · Security by design

- **本機執行**：只讀取本機／runner 上的檔案，不上傳資料、不呼叫外部 API、不需要 GitHub Token。Action 僅需 `contents: read`。
- **不輸出原始資料**：報告只含 schema、位置、計數與分類；不含原始 rows、`allowedValues` 的實際違規值、絕對本機路徑或環境變數。
- **輸出注入防護**：所有使用者衍生字串（欄名、資料集名、訊息片段）在進入終端機、Markdown 或 GitHub workflow command 前都會經過對應的逸出／淨化，避免 ANSI escape injection、Markdown／表格注入與 workflow command injection。GitHub annotation 的檔名、欄名、訊息皆會 escape。
- **不執行 contract 內容**：contract 只被當作宣告式設定讀取；不 `eval`、不使用 `Function` constructor、不執行任何 shell command 或 expression。
- **ReDoS 防護（線性時間引擎）**：contract 的 `pattern` 一律以 `re2js`（Google RE2 的純 JS 移植）編譯成自動機後比對，時間與被測字串長度成線性、與 pattern 形狀無關，因此相鄰重疊量詞（`a+a+`、`a*a*a*a*a*b`）與巢狀量詞（`(a+)+`）都不會造成超線性回溯；RE2 不接受的 backreference／lookaround 會被拒絕為設定錯誤。另保留 pattern 與被測字串的長度上限，並限制 contract 檔案大小與 schema 的 datasets／columns／allowedValues 數量。詳見 [docs/security-model.md](docs/security-model.md)。
- **資源限制**：CSV 串流解析、NDJSON 逐行解析、JSON array 先檢查大小上限再載入；單檔大小、列數、欄數與 cell 數皆有上限，超限即以友善錯誤停止，避免記憶體耗盡。
- **穩健錯誤處理**：一般使用者只會看到友善訊息（含邏輯位置），不會看到原始例外堆疊。

## 相依套件與稽核 · Dependencies & auditing

- **完整 `npm audit` 與 `npm audit --omit=dev` 皆為 0 個漏洞。**
- 正式執行期（CLI）相依：`ajv`（MIT）、`papaparse`（MIT）、`yaml`（ISC）、`re2js`（MIT，線性時間 regex 引擎，零傳遞相依）。
- 開發／打包用相依（`@actions/core`、esbuild、eslint、vitest 等）僅用於建置與 Action bundle，不會成為 CLI 使用者的執行期相依。以 npm `overrides` 將傳遞相依 `undici` 釘在已修補版本以維持稽核為 0；Action 的檔案比對直接使用已修補的 minimatch 11。

## 支援範圍 · Supported versions

本專案採持續交付，安全修正一律針對 `main` 分支的最新狀態。
