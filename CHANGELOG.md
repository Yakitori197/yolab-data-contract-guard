# 變更紀錄 · Changelog

格式參考 [Keep a Changelog](https://keepachangelog.com/)，版本遵循 [Semantic Versioning](https://semver.org/)。

## [Unreleased]

> 尚未發布正式版本（未 tag，未發布 npm，未上架 Marketplace）。以下為目前 `main` 上已完成的內容。

### 2026-12-08 交付驗證與相依安全更新

- **Security**：`re2js` 2.8.6 → 2.8.8（GHSA-gg6h-894w-4m9c：lookbehind 比對的二次方時間 DoS）；`undici` override 提高到 `^7.30.1`；
  開發工具 `vitest`／`@vitest/coverage-v8` 4.1.12、`eslint` 10.16、`typescript-eslint` 8.75。完整與正式 `npm audit` 皆回到 0。
- **Changed**：移除 `@actions/glob` 與 `minimatch` override（`@actions/glob@0.7.0` 與修補後的 minimatch 11 不相容），
  改為直接以 minimatch 11 比對並自行走訪目錄：跟隨 symlink 且防循環（Node `fs.glob` 不進入 symlink 資料夾，會漏檔造成假綠燈），
  工作目錄中的 glob 字元照字面比對。`paths` 支援多行、`!` 排除與獨立成行的 `#` 註解；結果只含一般檔案並排序。
  `*`／`**` 不比對 `.` 開頭的名稱，需明寫。
- **Docs**：README 快速開始改為從乾淨 clone 可逐行執行的流程；Action 範例改用 `@main` 並註明尚無 `v1` tag；
  區分 CLI 執行（Node ≥ 22.0.0）與開發工具（22.13+／24+）需求；補上 CI 與授權 badge。
- **CI**：新增 package-smoke（實際安裝 `.tgz`，Ubuntu／Windows × Node 22.0.0／24）；action-smoke 改為不重建、直接測試已提交的
  bundle，並涵蓋敏感資料、多行 `paths` 與空比對；verify 在 Ubuntu 檢查 `dist/` 與重建結果一致；新增 `workflow_dispatch`。

### Added
- CLI（`yolab-data-contract`）：`init`、`check`、`diff`、`version`、`help`。
- Schema inference：CSV（串流）、JSON array、NDJSON（逐行）。
- Data contract：YAML 格式 + JSON Schema 2020-12 驗證，友善的設定錯誤訊息與位置。
- Drift／validation：breaking／warning／info 分類；required／type／nullable／unique／allowedValues／min／max／pattern／額外欄位／欄位順序。
- 輸出：terminal、Markdown、JSON；exit code 0／1／2；`--fail-on`、`--format`、`--max-rows`、`--max-file-size`、`--quiet`、`--no-color`。
- GitHub JavaScript Action（`action.yml` + 打包的 `dist/index.cjs`，node24 runtime）：annotations、Step Summary、`status`／`breaking-count`／`warning-count`／`report-path` outputs；預設僅需 `contents: read`，不需要 token。
- 完全虛構的示範資料與可執行範例。
- 文件：README、SECURITY、PRIVACY、CONTRIBUTING、CODE_OF_CONDUCT、docs/（contract 格式、CLI、GitHub Action、安全模型）。

### Changed
- **Pattern 比對改用線性時間 RE2 引擎**：新增執行期相依 `re2js`（MIT、零傳遞相依、純 JS），CLI 與打包的 Action 皆使用；移除自製 regex AST 驗證器。
- GitHub Action runtime 提升為 `node24`；可執行 bundle 為 `dist/index.cjs`。
- 對齊相依樹（esbuild `^0.28`、@actions/core `^3`、@actions/glob `^0.7`），`npm ls --all` 通過；CI 加入 `npm ls --all` 與以 `uses: ./` 執行的真正 bundled Action smoke（pass／breaking）。Workflow 升級 checkout@v6、setup-node@v6、codeql-action@v4。

### Security
- 報告與日誌不輸出原始資料值、絕對路徑或環境變數。
- ANSI／Markdown／GitHub workflow command 逸出（修正 table cell pipe 的雙重跳脫）；不使用 `eval`／`Function`；不執行 contract 內容。
- **ReDoS 防護（線性時間引擎）**：contract 的 `pattern` 一律以 `re2js`（Google RE2 的純 JS 移植）編譯成自動機後比對，時間與被測字串長度成線性、與 pattern 形狀無關；因此相鄰重疊量詞（`a+a+`、`a*a*a*a*a*b`、`.*.*.*.*X`、`(a+)(a+)(a+)(a+)b`）與巢狀量詞（`(a+)+`）都無法造成超線性回溯，且不需維護危險形狀黑名單。RE2 不支援的 backreference／lookaround 會被拒絕為設定錯誤。仍保留 pattern／被測字串長度與 contract 檔案大小／schema 數量上限。取代先前的自製 regex AST 驗證（該法對相鄰重疊量詞如 `a+a+` 仍有多項式回溯風險）。
- **Action 不假綠燈**：glob 無匹配（預設）、資料檔無法對應 dataset、多重/歧義比對、無效 `fail-on`／`report-format` 皆會失敗而非靜默通過；新增 `allow-empty` input（預設 false）。
- **CSV 正確性**：重複或衝突欄名直接以 InputError 拒絕（不合併統計）；資料列欄位數多於標題列時拒絕（不靜默丟棄）；完全空 CSV 友善報錯；header-only 產生 null 型別 schema（不產生 `columns: []`）；比率保證落在 0..1。
- **唯一性**：`unique` 無法在追蹤上限內完整驗證時視為 breaking（含全域 distinct-key 記憶體預算，非僅 per-column）。
- 串流解析與嚴格資源上限；超限即以友善錯誤停止。資源上限（列數／檔案大小等）為**硬上限**，超過即 `LimitError`／exit 2，並非取樣。
- **contract 大小上限改以 UTF-8 位元組計**：`parseContract` 以 `Buffer.byteLength` 檢查（先前為字元數），檔案 adapter 讀取前先 `stat`，避免把過大的 contract 載入記憶體；錯誤訊息統一以 bytes 表述、不含路徑或內容。
- 完整 `npm audit` 與 `npm audit --omit=dev` 皆為 0 個漏洞。

[Unreleased]: https://github.com/Yakitori197/yolab-data-contract-guard/commits/main
