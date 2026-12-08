# CLI 使用說明 · CLI reference

回到 [文件中心](./README.md)。相關：[Contract 格式](./contract-format.md)、[Findings 與報告](./findings-and-reports.md)、[限制與效能](./limits-and-performance.md)。

指令：`yolab-data-contract <command> [options]`
（套件名為 `yolab-data-contract-guard`。尚未發布到 npm 前，請在 clone 目錄 `npm run build` 後以 `node lib/cli/index.js …` 執行，或 `npm pack` 後安裝產生的 `.tgz`；見 [README 快速開始](../README.md#快速開始--quick-start)。）

## 指令 · Commands

### `init <data>`

由資料推論出一份初始 contract（YAML），輸出到 stdout。**不含任何原始 row 值**，也不會加入由資料推導的 `allowedValues`／`min`／`max`。

```bash
yolab-data-contract init data/orders.csv > contracts/orders.yml
yolab-data-contract init data/orders.csv --out contracts/orders.yml   # 寫入檔案（不覆寫既有檔）
```

### `check <data> --contract <file>`

依 contract 驗證目前資料。有 breaking change（或違反 `--fail-on`）時以 exit code 1 失敗。

```bash
yolab-data-contract check data/orders.csv --contract contracts/orders.yml --format json
```

### `diff <baseline> <current>`

比較兩份資料檔（或 schema snapshot）的 schema，分類差異。

```bash
yolab-data-contract diff baseline/orders.csv current/orders.csv --input-format csv
```

> `.json` 檔若內容是本工具輸出的 schema snapshot（帶 `columns` 的物件），會被視為 snapshot；否則視為資料。

### `version` / `help`

印出版本或說明。

## 選項 · Options

| 選項 | 說明 |
| --- | --- |
| `--contract <path>` | contract YAML（`check` 必填）。 |
| `--dataset <name>` | 指定 contract 中的 dataset（多 dataset 時需要）。 |
| `--format <text\|markdown\|json>` | **輸出**格式（預設 `text`）。 |
| `--input-format <csv\|json\|ndjson>` | 覆寫**資料**格式偵測。 |
| `--fail-on <breaking\|warning\|never>` | exit code 政策（預設 `breaking`）。 |
| `--max-rows <n>` | 掃描列數上限。 |
| `--max-file-size <n\|10mb>` | 檔案大小上限。 |
| `--out <path>` | `init` 寫入檔案（不覆寫既有檔）。 |
| `--quiet` | 成功時不輸出。 |
| `--no-color` | 關閉 ANSI 色彩。 |
| `-h, --help` / `-v, --version` | 說明／版本。 |

## Exit codes

| Code | 意義 |
| --- | --- |
| `0` | 通過 |
| `1` | 偵測到 breaking change 或違反政策 |
| `2` | 設定／輸入／內部錯誤 |

## 輸出約定 · Output conventions

- **stdout** 只輸出正常結果（報告）；**stderr** 只輸出錯誤。
- `--format json` 時，stdout 為**純合法 JSON**，不混入一般文字或 ANSI 色彩。
- 報告不含原始資料值與絕對路徑。
