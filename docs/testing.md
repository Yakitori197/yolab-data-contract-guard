# 測試說明 · Testing

回到 [文件中心](./README.md)。

測試框架為 **Vitest**；核心模組覆蓋率有門檻。指令見 [開發指南](./development.md)。

## `tests/` 分類

| 路徑 | 涵蓋 |
| --- | --- |
| [`tests/inference/`](../tests/inference) | `readers`（CSV 串流／NDJSON／JSON、重複欄名、ragged row）、`scan`（推論＋逐值計數、unique 上限）、`valueType`（型別分類）。 |
| [`tests/contract/`](../tests/contract) | `loadContract`（大小上限、YAML 錯誤位置）、`schema`（JSON Schema 與 `contract.schema.json` 同步）、`fromSchema`（`init` 產生 contract）。 |
| [`tests/validation/`](../tests/validation) | `checkContract`：各種 `contract.*` finding 的 severity／計數。 |
| [`tests/drift/`](../tests/drift) | `diffSchemas`（欄位增刪、型別變化、順序、列數）、`typeCompat`。 |
| [`tests/reporting/`](../tests/reporting) | `report`（summary roll-up）、`render`（text／markdown／json）、`markdownTable`、`findings`（排序／淨化）。 |
| [`tests/security/`](../tests/security) | `escape`（ANSI／Markdown／workflow command 逸出）、`regexSafety`（ReDoS 負向測試，見下）。 |
| [`tests/cli/`](../tests/cli) · [`tests/integration/`](../tests/integration) | `args` 解析；`cli` 端到端（exit code、`--format json` 純 JSON）。 |
| [`tests/action/`](../tests/action) | `run`（source integration：outputs／report 一致性、no-match、dataset 比對）、`bundle`（打包後的 `dist/index.cjs` smoke）。 |
| [`tests/extra.test.ts`](../tests/extra.test.ts) | 跨模組的邊界與雜項案例。 |

## fixtures 與 examples 的差別

- **[`fixtures/`](../fixtures)**：**只給測試用**的輸入（例如 `malformed.csv`、`multi.contract.yml`），
  可能刻意是壞資料，用來觸發錯誤路徑。不進 npm 套件。
- **[`examples/`](../examples)**：**給使用者看**的可執行範例（`basic/`、`github-workflow/`），
  資料**完全虛構**、可對照 README 的示範。部分測試（如 bundle smoke）也會引用它們作為「正常輸入」。

## 幾類重要測試

- **Exit code 測試**（`tests/integration/cli.test.ts`）：驗證 `0`／`1`／`2` 對映（見 [Findings 與報告](./findings-and-reports.md)）。
- **Bundle smoke**（`tests/action/bundle.test.ts`）：`beforeAll` 先 `node scripts/build-action.mjs` 打包，
  再以子行程 `node dist/index.cjs` 跑 pass／breaking／no-match，斷言 exit code 與 report／outputs 一致。
  這能抓到「只在打包後才出現」的問題（例如 ESM/CJS、相依未被打包）。
- **負向安全測試**（`tests/security/`）：逸出與 ReDoS 屬於「證明壞輸入被安全處理」的測試。

## ReDoS regression 測試原則

`tests/security/regexSafety.test.ts` 驗證 pattern 比對**不會**因 pattern 形狀而超線性：

- 涵蓋相鄰重疊量詞（`a+a+`、`a*a*a*a*a*b`、`.*.*.*.*X`、`(a+)(a+)(a+)(a+)b`）與巢狀量詞（`(a+)+` 等）。
- 這些 pattern 由**線性時間 RE2 引擎**（`re2js`）處理，因此測試以**最壞情況輸入**跑完整批仍在很短時間內結束，
  用計時上限證明「沒有災難性回溯」——但**不在主測試執行緒真正跑長時間惡意比對**（線性引擎本就快，不需要）。
- backreference／lookaround 屬 RE2 不接受的非正規特性，斷言在**編譯時**即被 `ConfigError` 拒絕。
- 一般安全 pattern（grouping、字元類別、有界量詞）必須通過。

設計理由詳見 [安全模型](./security-model.md)。

## 覆蓋率目標 · Coverage

- 覆蓋率只計入**核心邏輯**（`coverage.include` 聚焦 `src/core/**`）；adapter 的端到端行為由 integration／bundle 測試涵蓋。
- 門檻：statements／functions／lines ≥ **90%**、branches ≥ **85%**。低於門檻 `test:coverage` 會失敗。

## CI matrix 與 CodeQL

- [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) 有三組 job：
  - **verify**（Ubuntu／Windows，Node 22）：`npm ls --all`、lint、typecheck、test + coverage、build、pack dry run、CLI smoke、兩種 audit。
    Ubuntu 另外檢查**已提交的 `dist/` 與乾淨重建結果完全一致**，避免原始碼與 Action bundle 脫節。
  - **package-smoke**（Ubuntu／Windows × Node 22.0.0／24）：執行
    [`scripts/smoke-packed-cli.mjs`](../scripts/smoke-packed-cli.mjs)——實際 `npm pack`、把 `.tgz` 安裝到隔離專案、
    透過安裝後的 `yolab-data-contract` 指令驗證 exit code 0／1／2、JSON 輸出，以及合成敏感標記與絕對路徑不出現在任何輸出。
    22.0.0 是 `engines` 宣告的最低版本。
  - **action-smoke**（Ubuntu／Windows）：**不重建**，直接以 `uses: ./` 執行已提交的 `dist/index.cjs`，涵蓋通過、breaking、
    合成敏感資料（報告不得含原始值）、多行 `paths` 含排除、無比對失敗與 `allow-empty`，並斷言 outputs。預期失敗的步驟以
    `continue-on-error` 搭配 `outcome == failure` 斷言，確保 Action 真的會失敗而非假綠燈。
- [`.github/workflows/codeql.yml`](../.github/workflows/codeql.yml)：CodeQL 靜態分析。

## 文件連結檢查

[`tests/docs/links.test.ts`](../tests/docs/links.test.ts) 會掃描根目錄與 `docs/` 的 Markdown，
驗證所有**相對連結**指向存在的檔案，並確認關鍵文件都在。改動文件結構時，這個測試會抓出斷掉的連結。
