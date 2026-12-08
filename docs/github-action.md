# GitHub Action

回到 [文件中心](./README.md)。相關：[Findings 與報告](./findings-and-reports.md)、[疑難排解](./troubleshooting.md)。

在 workflow 中比對資料檔與 contract，並以 annotation + Step Summary 呈現結果。
Action 全程在 runner 內執行：**不上傳資料、不呼叫外部 API、不需要 GitHub Token**。

## 用法 · Usage

```yaml
permissions:
  contents: read
jobs:
  guard:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      # 尚未建立 v1 tag；正式使用請把 main 換成完整 commit SHA 以固定版本
      - uses: Yakitori197/yolab-data-contract-guard@main
        with:
          paths: "data/**/*.csv"
          contract: ".yolab/contracts.yml"
          fail-on: "breaking"
          report-format: "markdown"
```

完整範例見 [examples/github-workflow](../examples/github-workflow)。

## Inputs

| Input | 必填 | 預設 | 說明 |
| --- | --- | --- | --- |
| `paths` | 是 | — | 要檢查的資料檔 glob；可多行，規則見下方〈`paths` 寫法〉。 |
| `contract` | 是 | — | contract YAML 路徑。 |
| `fail-on` | 否 | `breaking` | `breaking`\|`warning`\|`never`。 |
| `max-rows` | 否 | （無上限覆寫） | 每檔掃描列數上限。 |
| `max-file-size` | 否 | （預設 50MB） | 檔案大小上限（例如 `10mb`）。 |
| `report-format` | 否 | `markdown` | 寫出的報告格式：`markdown`\|`json`\|`text`（無效值會直接失敗）。 |
| `allow-empty` | 否 | `false` | 為 `true` 時，未比對到任何檔案視為通過；預設 `false` 會失敗。 |

## `paths` 寫法

以 minimatch 11 比對，並自行走訪目錄（會跟隨 symlink）：

```yaml
paths: |
  # 每行一個 glob；空行與 # 開頭的行會略過
  data/**/*.csv
  data/**/*.ndjson
  # ! 開頭表示排除
  !data/archive/**
```

- 相對路徑以 workspace（`actions/checkout` 取出的位置）為基準。
- 註解必須獨立成一行；`#` 若出現在 pattern 後面，會被當成 pattern 的一部分（檔名可能含 `#`）。
- 只回傳一般檔案；會跟隨指向檔案或資料夾的 symlink（同一個資料夾只走一次，不會因循環連結卡住），失效連結會略過。結果去重並排序，同一份資料每次順序相同。
- 工作目錄名稱中的 `[`、`(` 等字元會照字面比對。
- `*`、`**` **不會**比對 `.` 開頭的檔名或資料夾；需要時請明寫，例如 `.data/*.csv`。
- Windows runner 上 `\` 視為路徑分隔；其他平台上 `\` 是跳脫字元，請一律使用 `/`。
- 沒有比對到任何檔案時預設會失敗（見下方 `allow-empty`）。

## Outputs

| Output | 說明 |
| --- | --- |
| `status` | `pass` 或 `fail`。 |
| `breaking-count` | breaking finding 數量。 |
| `warning-count` | warning finding 數量。 |
| `report-path` | 寫出的報告檔路徑（位於 runner，例如 `RUNNER_TEMP`）。 |

## 行為 · Behavior

- 依 `paths` glob 出資料檔，逐一比對到 contract 的 dataset（單一 dataset 時全部套用；多 dataset 時以名稱或 `path` basename 比對）。
- 為每個 finding 產生 GitHub `error`／`warning`／`notice` annotation（檔名、欄名、訊息皆經逸出）。
- 寫入 GitHub Step Summary（Markdown 表格）。
- **不建立 PR comment、不要求 `contents: write`、不使用 GitHub Token。**
- 有 breaking change（或違反 `fail-on`）時以 `core.setFailed` 讓步驟失敗。

## 權限 · Permissions

預設只需要：

```yaml
permissions:
  contents: read
```

## Runtime

Action 使用 GitHub 目前支援的 Node runtime（`node24`），
可執行的 bundle 位於版本控制中的 `dist/index.cjs`（由 esbuild 打包；`.cjs` 副檔名確保以 CommonJS 執行）。
