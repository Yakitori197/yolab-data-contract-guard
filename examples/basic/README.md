# Basic example · 基本範例

All data here is **fully synthetic** — no real people, emails, phone numbers,
company data, tokens or paths.

| File | Purpose |
| --- | --- |
| `orders.csv` | Baseline data that conforms to the contract. |
| `orders.ndjson` / `orders.json` | The same shape in NDJSON and JSON-array form. |
| `orders-breaking.csv` | Data that violates the contract (for the failing demo). |
| `orders.contract.yml` | The data contract for the `orders` dataset. |

## Try it

```bash
# Infer a starter contract from data (no raw values are written):
npx yolab-data-contract init orders.csv

# Check conforming data — exits 0:
npx yolab-data-contract check orders.csv --contract orders.contract.yml

# Check violating data — exits 1 and lists breaking changes:
npx yolab-data-contract check orders-breaking.csv --contract orders.contract.yml

# Compare two data files:
npx yolab-data-contract diff orders.csv orders-breaking.csv --input-format csv
```

`orders-breaking.csv` triggers: a uniqueness violation, a `min` range violation,
a `pattern` violation, an `allowedValues` violation and a disallowed extra column.
