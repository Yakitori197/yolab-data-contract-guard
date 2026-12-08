# YoLab Data Contract Guard

> 偵測 CSV、JSON 與 NDJSON 資料檔的 schema drift 與 breaking change 的 TypeScript CLI + GitHub Action。
> Detect schema drift & breaking changes in CSV / JSON / NDJSON — as a CLI and a GitHub Action.

**全程在本機或 GitHub Actions runner 內執行：不上傳資料、不呼叫外部 API、不需要 GitHub Token，日誌與報告也不會輸出原始資料值。**
Everything runs locally / in the runner: no data upload, no external calls, no token, and reports never contain raw values.

[![CI](https://github.com/Yakitori197/yolab-data-contract-guard/actions/workflows/ci.yml/badge.svg)](https://github.com/Yakitori197/yolab-data-contract-guard/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

由 [YoLab 軟體開發工作室](https://yakitori197.github.io/YoLab/) 製作與維護 · MIT License

> ℹ️ 專案狀態：開發中。**尚未發布到 npm、尚未建立 `v1` tag，也尚未上架 GitHub Marketplace**。
> 以下指令都以「從原始碼使用」為準，可從乾淨 clone 逐行照抄執行。

---

## 快速開始 · Quick start

需求：Node.js ≥ 22.0.0（CLI 執行）；Git。

```bash
git clone https://github.com/Yakitori197/yolab-data-contract-guard.git
cd yolab-data-contract-guard
npm ci
npm run build

# 1) 檢查附帶的合規範例資料（exit code 0）
node lib/cli/index.js check examples/basic/orders.csv --contract examples/basic/orders.contract.yml

# 2) 檢查含 breaking change 的範例（exit code 1：額外欄位、pattern、唯一性、範圍、allowedValues 違反）
node lib/cli/index.js check examples/basic/orders-breaking.csv --contract examples/basic/orders.contract.yml

# 3) 比較兩份資料的 schema 差異（新增欄位為 info、空值比例變化為 warning）
node lib/cli/index.js diff examples/basic/orders.csv examples/basic/orders-breaking.csv

# 4) 由資料推論初始 contract（只含 schema，不含任何原始資料值）
node lib/cli/index.js init examples/basic/orders.csv
```

換成自己的資料時，把路徑改成你的檔案即可，例如
`node lib/cli/index.js init data/orders.csv --out contracts/orders.yml`。

### 在任何目錄使用 `yolab-data-contract` 指令

套件名稱為 `yolab-data-contract-guard`，CLI 指令為 `yolab-data-contract`。在尚未發布到 npm 前，
可在 clone 目錄打包後安裝（CI 每次都以同樣方式驗證安裝後的指令）：

```bash
npm pack                                          # 產生 yolab-data-contract-guard-<version>.tgz
npm install -g ./yolab-data-contract-guard-0.1.0.tgz
yolab-data-contract check data/orders.csv --contract contracts/orders.yml
```

發布到 npm 後，才可改用 `npm i -g yolab-data-contract-guard` 或
`npx --package=yolab-data-contract-guard yolab-data-contract …`。

## GitHub Action

```yaml
permissions:
  contents: read           # 只需要讀取權限，不需要 token
jobs:
  guard:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      # 尚未建立 v1 tag；正式使用請把 main 換成完整 commit SHA 以固定版本
      - uses: Yakitori197/yolab-data-contract-guard@main
        with:
          paths: |
            data/**/*.csv
            !data/archive/**
          contract: ".yolab/contracts.yml"
          fail-on: "breaking"
```

`paths` 可寫多行：每行一個 glob，`!` 開頭為排除，`#` 開頭為註解。Action 直接執行 repo 中已提交的
`dist/index.cjs`；CI 會確認它與原始碼重建結果完全一致，並以未重建的 bundle 實跑成功／失敗情境。

Action 會寫入 Step Summary、產生 error/warning/notice annotation，並輸出 `status`、
`breaking-count`、`warning-count`、`report-path`。詳見 [docs/github-action.md](docs/github-action.md)。

## Before / After：drift 報告範例

假設 baseline 的 `orders.csv` 有 `unit_price`（number）欄，之後資料把它移除、並讓 `quantity` 混入文字：

```text
YoLab Data Contract Guard — diff: 2 breaking, 0 warning, 0 info

BREAKING  column.removed      orders/unit_price  欄位已被移除，會破壞既有的資料消費者。
BREAKING  type.incompatible   orders/quantity    型別由 integer 變為 mixed，可能不相容。
```

同一份報告的 Markdown（GitHub Step Summary）版本：

| Severity | Code | Location | Message |
| --- | --- | --- | --- |
| 🔴 breaking | `column.removed` | orders / unit\_price | 欄位已被移除，會破壞既有的資料消費者。 |
| 🔴 breaking | `type.incompatible` | orders / quantity | 型別由 integer 變為 mixed，可能不相容。 |

## 功能 · Features

- **Schema inference**：CSV、JSON array、NDJSON。推論 string／integer／number／boolean／date／datetime／null／mixed，並記錄欄名、型別、required／nullable、出現比例、唯一值比例（僅統計數字）、欄位順序與取樣列數。判斷保守、確定、可重現，不使用 AI 或亂數。
- **Data contract**：人類可讀的 YAML；並提供 JSON Schema 2020-12 驗證 contract 本身。詳見 [docs/contract-format.md](docs/contract-format.md)。
- **Drift 分類**：breaking／warning／info。移除 required 欄、型別不相容、唯一性破壞、非允許的新欄、pattern／range／allowedValues 違反等為 breaking。**不猜測 rename**：一欄刪除、一欄新增只會分別報告。
- **輸出**：terminal、Markdown、JSON。exit code 0／1／2。
- **資源與安全限制**：CSV 串流、NDJSON 逐行解析、JSON array 嚴格大小上限；單檔大小、列數、欄數、cell 數皆有上限，超限即以友善訊息停止。

## 支援格式與限制 · Formats & limits

| 項目 | 說明 |
| --- | --- |
| 支援格式 | `.csv`、`.json`（物件陣列）、`.ndjson` / `.jsonl` |
| 檔案大小上限 | 預設 50 MB（`--max-file-size` 可調） |
| 列／欄／cell 上限 | 預設 5,000,000 列、4,096 欄、20,000,000 cells（`--max-rows` 可調） |
| JSON array | 需整體載入，因此嚴格套用檔案大小上限（先檢查再讀取） |
| 不支援 | 有巢狀結構的深層攤平、rename 推測、加密檔 |

## 隱私與「為什麼不輸出原始資料」· Privacy

報告只包含 **schema、位置（工作表／欄位／欄索引）、計數與分類**，
**不含**原始 rows、`allowedValues` 的實際違規值、絕對本機路徑或環境變數。

為什麼？因為資料契約檢查常在 CI 日誌、PR annotation、Step Summary 中執行，
這些地方可能被廣泛存取。輸出原始資料值等於把潛在的個資或商業機密散佈到日誌中。
本工具因此**刻意只回報「哪裡、幾筆、屬於哪一類」**，而不回報「值是什麼」。
詳見 [PRIVACY.md](PRIVACY.md) 與 [docs/security-model.md](docs/security-model.md)。

## Exit codes

| Code | 意義 |
| --- | --- |
| `0` | 通過，無 breaking change |
| `1` | 偵測到 breaking change 或違反 `--fail-on` 政策 |
| `2` | 設定、輸入或內部錯誤 |

## 安裝與開發 · Development

需求：

| 用途 | Node.js 版本 | 驗證方式 |
| --- | --- | --- |
| CLI 執行 | ≥ 22.0.0（`engines`） | CI 在 Node 22.0.0 與 24 上安裝打包後的 `.tgz` 並執行指令 |
| 開發／測試／lint | 22.13 以上的 22.x，或 24 以上 | ESLint 10 的需求；CI 使用 Node 22 最新版 |
| GitHub Action | node24（由 runner 提供） | `action.yml` 的 `runs.using` |

```bash
npm ci
npm run lint          # ESLint
npm run typecheck     # tsc --noEmit（strict）
npm test              # Vitest
npm run test:coverage # 覆蓋率（核心模組目標 ≥ 90%）
npm run build         # 編譯 CLI 到 lib/、打包 Action 到 dist/
npm pack --dry-run    # 檢視發布內容
node scripts/smoke-packed-cli.mjs   # 實際打包、安裝到隔離目錄，驗證 bin、exit code 與隱私輸出
```

## 技術架構 · Architecture

核心分析邏輯不依賴 `process`、GitHub Actions context 或 `console`；CLI 與 Action 只是薄薄的 adapter，方便獨立測試。

```
src/
  core/            純分析邏輯（可獨立測試）
    inference/     解析與 schema 推論（CSV/JSON/NDJSON）
    contract/      YAML contract 載入 + JSON Schema 2020-12 驗證
    validation/    依 contract 驗證資料
    drift/         型別相容性與 schema 差異分類
    reporting/     text / markdown / json 輸出
    security/      逸出與淨化（ANSI / Markdown / workflow command）
  cli/             CLI adapter（util.parseArgs）
  action/          GitHub Action adapter（bundled 到 dist/）
  io/              檔案讀取與限制解析（adapter 層）
  shared/          型別、限制、錯誤
```

- **執行期相依**：`ajv`（contract schema 驗證）、`papaparse`（CSV 串流）、`yaml`（contract 解析）、`re2js`（pattern 的線性時間 RE2 引擎，杜絕 ReDoS）。
- Action 以 esbuild 打包成單一 `dist/index.cjs`（node24 runtime，含 `@actions/core`、`re2js`）、`minimatch`；`paths` 比對會跟隨 symlink。
- **完整 `npm audit` 與 `npm audit --omit=dev` 皆為 0 個漏洞**（2026-12-08 驗證；CI 每次執行都會重新檢查）。

完整架構、相依、發布路徑說明見 [docs/architecture.md](docs/architecture.md) 與 [docs/dependencies.md](docs/dependencies.md)。

## Roadmap

- 更多欄位型別偵測（例如 UUID、貨幣）與可設定的偵測規則。
- 對 JSON 巢狀物件的可選攤平。
- 更多輸出格式（SARIF）。
- 針對非常大型檔案的取樣模式。

以上為方向規劃，尚未排定時程。

## 文件 · Docs

完整文件中心（依使用者／貢獻者／維護者／安全審查者分類導覽）：**[docs/README.md](docs/README.md)**。

常用入口：

- [CLI 使用說明](docs/cli.md)｜[Contract 格式](docs/contract-format.md)｜[GitHub Action](docs/github-action.md)
- [Findings 與報告](docs/findings-and-reports.md)｜[限制與效能](docs/limits-and-performance.md)｜[疑難排解](docs/troubleshooting.md)
- [技術架構](docs/architecture.md)｜[相依套件](docs/dependencies.md)｜[開發指南](docs/development.md)｜[測試說明](docs/testing.md)
- [安全模型](docs/security-model.md)｜[發布流程](docs/release-process.md)
- 貢獻：[CONTRIBUTING.md](CONTRIBUTING.md)｜安全回報：[SECURITY.md](SECURITY.md)｜隱私：[PRIVACY.md](PRIVACY.md)

## License

[MIT](LICENSE) © 2026 YoLab 軟體開發工作室
