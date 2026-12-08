# 技術架構 · Architecture

回到 [文件中心](./README.md)。

本文件說明程式如何組織、資料如何流動，以及每個資料夾的責任。核心設計原則：
**純分析邏輯（`src/core`）不依賴 `process`、GitHub Actions context 或 `console`**；
CLI 與 Action 只是薄薄的 adapter，把「輸入從哪來、結果往哪去」接上去，因此核心可獨立、
確定性地測試。

## 資料流 · Data flow

```
                     ┌────────────── adapters (I/O 邊界) ──────────────┐
  資料檔 (fs)         │  CLI (src/cli)            Action (src/action)   │
  contract (fs) ─────▶│  · util.parseArgs         · @actions/core      │
                     │  · stdout/stderr          · minimatch／summary  │
                     └───────────────────┬─────────────────────────────┘
                                         │ 注入 limits / timestamp / 已讀路徑
                                         ▼
   ┌──────────────────────────── src/core（純邏輯） ────────────────────────────┐
   │  contract 載入 + JSON Schema 2020-12 驗證   (core/contract)                 │
   │            │                                                              │
   │            ▼                                                              │
   │  串流解析 + schema 推論 (+ 依 contract 逐值計數)  (core/inference)          │
   │            │                                                              │
   │            ├─ check → 依 contract 驗證          (core/validation)         │
   │            └─ diff  → 兩 schema 差異分類          (core/drift)              │
   │            │                                                              │
   │            ▼                                                              │
   │  findings（code／severity／category／location／metrics）(core/findings)     │
   │            │                                                              │
   │            ▼                                                              │
   │  report（summary + findings [+ schema]）→ text／markdown／json (core/reporting)│
   └───────────────────────────────────────────────────────────────────────────┘
```

- 原始 cell 值只在解析當下短暫存在於記憶體，**不會**進入 finding、報告或日誌。
- 沒有網路呼叫、沒有上傳、沒有 token。詳見 [安全模型](./security-model.md)。

## 邊界 · Boundaries

| 層 | 可以做 | 不可以做 |
| --- | --- | --- |
| `src/core/**` | 純函式運算、丟出 `GuardError` 子類 | 讀寫檔案、讀 `process`／env、`console`、認識 GitHub |
| `src/io/**` | 讀檔、串流、解析限制輸入 | 認識 CLI 旗標或 GitHub context |
| `src/cli/**` | 解析 argv、寫 stdout／stderr、決定 exit code | 放業務邏輯（只呼叫 core） |
| `src/action/**` | 讀 Action inputs、以 minimatch 找資料檔、annotation、Step Summary、outputs | 放業務邏輯（只呼叫 core） |

ESLint 以 `no-console`／`no-restricted-globals`（`process`）等規則在 `src/core`、`src/shared`
強制上述邊界（見 [開發指南](./development.md)）。

## `src/` 各資料夾與主要模組

| 路徑 | 責任 |
| --- | --- |
| [`src/shared/types.ts`](../src/shared/types.ts) | 全域領域型別（`Contract`、`InferredSchema`、`Finding`、`Report` 等），framework-free。 |
| [`src/shared/limits.ts`](../src/shared/limits.ts) | 所有資源上限與常數（見 [限制與效能](./limits-and-performance.md)）。 |
| [`src/shared/errors.ts`](../src/shared/errors.ts) | `GuardError` 階層：`ConfigError`／`InputError`／`LimitError`（對應 exit code 2）。 |
| [`src/core/contract/`](../src/core/contract) | `loadContract`（先查大小上限再 parse）、`contractSchema`（JSON Schema 2020-12）、`fromSchema`（`init` 產生 contract）。 |
| [`src/core/inference/`](../src/core/inference) | `readers`（CSV 串流／NDJSON 逐行／JSON array）、`scan`（`SchemaScanner`：串流推論＋逐值計數）、`valueType`（型別分類）。 |
| [`src/core/validation/`](../src/core/validation) | `checkContract`：把掃描結果對照 contract，產生 `contract.*` findings。 |
| [`src/core/drift/`](../src/core/drift) | `diffSchemas`（兩 schema 差異分類）、`typeCompat`（型別相容性方向規則）。 |
| [`src/core/reporting/`](../src/core/reporting) | `report`（組 summary）、`renderText`／`renderMarkdown`／`renderJson`。 |
| [`src/core/security/`](../src/core/security) | `escape`（ANSI／Markdown／workflow command 逸出）、`regexSafety`（以線性時間 RE2 引擎編譯 pattern）。 |
| [`src/core/findings.ts`](../src/core/findings.ts) | `createFinding` 工廠（在此淨化 location 識別字元）、`sortFindings`。 |
| [`src/core/analyze.ts`](../src/core/analyze.ts) | 三個指令（check／diff／init）的純編排，注入 timestamp。 |
| [`src/io/`](../src/io) | `source`（開檔＋格式偵測）、`limitsInput`（解析 `--max-*`）。 |
| [`src/cli/`](../src/cli) | `args`（parseArgs）、`run`（命令分派）、`meta`（版本／說明）、`index`（bin 進入點）。 |
| [`src/action/`](../src/action) | `run`（Action 主流程：glob→比對 dataset→分析→annotation／summary／outputs）、`findFiles`（解析多行 `paths`、走訪目錄並跟隨 symlink、以 minimatch 比對）、`index`（bundle 進入點）。 |
| [`src/index.ts`](../src/index.ts) | 套件 library 匯出（`exports` 對應 `lib/index.js`）。 |

## check / diff / init 的流程差異

- **check**：`loadContract` → 對每個 dataset `inferSchema`（串流時同時做逐值計數）→ `checkContract` → report。
- **diff**：baseline 與 current 各自 `inferSchema`（或讀 `.json` schema snapshot）→ `diffSchemas` → report。
- **init**：`inferSchema` → `contractFromSchema` → 輸出 YAML（**不含**由資料推導的 `allowedValues`／`min`／`max`）。

## 其他資料夾的用途

| 資料夾 | 用途 | 是否進版控 | 是否進 npm 套件 |
| --- | --- | --- | --- |
| `lib/` | `tsc` 由 `src/` 編譯出的 CLI／library 產物（`.js` + `.d.ts`）。 | 否（建置產物） | **是**（`files` 白名單） |
| `dist/` | esbuild 打包的 Action bundle `index.cjs`。 | **是**（Action 使用者透過 `uses:` 取得） | 否（不在 `files`） |
| `schemas/` | `contract.schema.json`（對外的 contract JSON Schema）。 | 是 | **是** |
| `fixtures/` | 測試用的壞資料／多 dataset contract（`malformed.csv`、`multi.contract.yml`）。 | 是 | 否 |
| `examples/` | 給使用者看的可執行範例（`basic/`、`github-workflow/`），資料完全虛構。 | 是 | 否 |
| `coverage/` | `test:coverage` 產物。 | 否 | 否 |

## 兩條不同的發布路徑

本專案有**兩個發布產物**，走不同路徑（詳見 [相依套件](./dependencies.md) 與 [發布流程](./release-process.md)）：

1. **npm CLI／library**：`tsc` 編譯 `src/` → `lib/`，透過 `bin`（`yolab-data-contract`）與 `exports` 發布。
   使用者的執行期會**實際安裝** `dependencies`（`ajv`／`papaparse`／`yaml`／`re2js`）。
2. **GitHub Action**：esbuild 把進入點與**所有**執行期相依（含 `@actions/*`、`re2js`）打包成單一
   [`dist/index.cjs`](../dist/index.cjs)（node24、CommonJS）。Action 使用者不做 `npm install`，
   直接執行版控中的 bundle，因此相依必須都是可打包的純 JS（`re2js` 即為此選用純 JS RE2 移植）。
