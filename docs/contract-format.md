# Contract 格式 · Data contract format

回到 [文件中心](./README.md)。相關：[CLI 使用說明](./cli.md)、[Findings 與報告](./findings-and-reports.md)。

Contract 是一份人類可讀的 YAML 檔，描述一或多個資料集（dataset）的預期 schema。
工具會用內建的 **JSON Schema 2020-12**（[`schemas/contract.schema.json`](../schemas/contract.schema.json)）驗證 contract 本身；
設定錯誤會顯示邏輯位置與友善訊息。

## 範例

```yaml
version: 1
datasets:
  - name: orders
    path: data/orders.csv        # 選用；供參考與 Action 比對
    format: csv                  # csv | json | ndjson
    allowAdditionalColumns: false
    enforceColumnOrder: false
    rowCountDriftThreshold: 0.5  # 選用；diff 時列數變化超過此比例 → warning
    columns:
      - name: order_id
        type: string
        required: true
        nullable: false
        unique: true
        pattern: "ORD-[0-9]{6}"  # 會被錨定為 ^(?:…)$
      - name: quantity
        type: integer
        required: true
        min: 1
        max: 100000
      - name: status
        type: string
        allowedValues: [pending, paid, shipped, cancelled]
```

## 欄位參考 · Fields

### dataset

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `name` | string（必填） | 資料集名稱。 |
| `format` | `csv`\|`json`\|`ndjson`（必填） | 資料格式。 |
| `path` | string | 資料檔路徑（供參考；Action 以此比對檔案）。 |
| `delimiter` | string | 保留欄位（未來的自訂分隔符）。 |
| `encoding` | string | 保留欄位。 |
| `columns` | array（必填，至少一個） | 欄位定義。 |
| `allowAdditionalColumns` | boolean | 預設 `false`。為 `false` 時，出現契約未列出的欄位視為 breaking。 |
| `enforceColumnOrder` | boolean | 預設 `false`。為 `true` 時，欄位順序不符視為 breaking。 |
| `rowCountDriftThreshold` | number(0–1) | `diff` 時列數變化比例的警告門檻。 |

### column

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `name` | string（必填） | 欄位名稱。 |
| `type` | enum | `string`／`integer`／`number`／`boolean`／`date`／`datetime`／`null`／`object`／`array`／`mixed`。 |
| `required` | boolean | 預設 `true`。缺少必要欄位視為 breaking。 |
| `nullable` | boolean | 為 `false` 且資料存在空值／缺漏時視為 breaking。 |
| `unique` | boolean | 為 `true` 且出現重複值時視為 breaking。 |
| `allowedValues` | array | 允許的值清單。違規只回報**筆數**，不回報實際值。 |
| `min` / `max` | number | 數值範圍。違規只回報筆數。 |
| `pattern` | string | 正規表達式（錨定全字串比對）。違規只回報筆數。 |
| `description` | string | 說明文字。 |

## 型別相容性 · Type compatibility

`check` 時，資料的推論型別必須「滿足」契約宣告的型別（保守規則）：

- 完全相同 → 通過。
- `integer` 滿足 `number`；`date` 滿足 `datetime`（widening）。
- `string` 可接受任何純量（非 object／array）。
- `mixed` 可接受任何型別。
- 其他（例如資料為 `number` 但契約要求 `integer`）→ breaking。

`diff` 時的方向相反（比較 baseline → current），詳見 [安全模型](security-model.md) 與原始碼中的 `compareTypes`。
