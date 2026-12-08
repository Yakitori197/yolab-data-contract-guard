# 開發指南 · Development

回到 [文件中心](./README.md)。

## 前置需求 · Prerequisites

- **Node.js**：
  - 開發、測試與 lint：**22.13 以上的 22.x，或 24 以上**（ESLint 10 的需求；CI 使用 Node 22 最新版）。
  - CLI 執行：**≥ 22.0.0**（[`package.json`](../package.json) 的 `engines`；CI 以 Node 22.0.0 與 24 驗證打包後的 CLI）。
  - Action：node24（由 GitHub runner 提供）。
- **npm**（隨 Node 附帶；本專案以 `package-lock.json` 鎖定相依）。
- 不需要任何全域工具；所有指令都走本地 devDependencies。

## 安裝 · Install

```bash
npm ci        # 依 lockfile 精確安裝（建議；可重現）
# 或
npm install   # 會依 package.json 解析
```

## 常用指令 · Commands

| 指令 | 作用 |
| --- | --- |
| `npm run lint` | ESLint（flat config，含 `src/core`／`shared` 的 `no-console`／禁用 `process` 邊界規則）。 |
| `npm run typecheck` | `tsc --noEmit`（strict、NodeNext ESM、`noUncheckedIndexedAccess`）。 |
| `npm test` | Vitest 全部測試（`vitest run`）。 |
| `npm run test:watch` | Vitest watch 模式。 |
| `npm run test:coverage` | 覆蓋率（核心模組門檻見 [測試說明](./testing.md)）。 |
| `npm run build` | 依序執行 `build:lib` 與 `build:action`。 |
| `npm run build:lib` | `tsc -p tsconfig.build.json`：由 `src/` 產生 `lib/`（`.js` + `.d.ts`）。 |
| `npm run build:action` | `node scripts/build-action.mjs`：esbuild 打包 Action → `dist/index.cjs`。 |
| `npm pack --dry-run` | 檢視會發布到 npm 的檔案（`files` 白名單：`lib`、`schemas`、`README.md`、`LICENSE`）。 |
| `node scripts/smoke-packed-cli.mjs` | 需先 `npm run build`。實際 `npm pack`、安裝到暫存專案，透過安裝後的指令驗證 exit code 與隱私輸出；`--keep` 保留暫存目錄以便檢查。 |

發布相關步驟另見 [發布流程](./release-process.md)。

## `lib/` 與 `dist/` 如何產生

- **`lib/`**：`tsc -p tsconfig.build.json` 把 `src/` 編譯成 ESM。這是 **npm CLI／library** 的產物，
  由 `bin`（`yolab-data-contract` → `lib/cli/index.js`）與 `exports`（`lib/index.js`）指向。屬建置產物，
  不進版控，但**會**進 npm 套件。
- **`dist/index.cjs`**：esbuild 把 Action 進入點與所有執行期相依打包成單一 CommonJS 檔（target node24）。
  這是 **GitHub Action** 的產物，**進版控**（Action 使用者透過 `uses:` 直接取得），但不進 npm 套件。
  `.cjs` 副檔名確保即使 `package.json` 為 `"type":"module"` 也以 CommonJS 執行。

兩條路徑的差異詳見 [技術架構](./architecture.md) 與 [相依套件](./dependencies.md)。

## Windows / Linux 注意事項

- 開發可在 Windows 或 Linux 進行；CI 於 Ubuntu／Windows 皆會跑（見 [測試說明](./testing.md) 的 CI matrix）。
- 測試以 `os.tmpdir()` 建立暫存目錄、以 `path.join` 組路徑，避免硬編路徑分隔符。
- 換行：程式與測試不依賴特定換行；報告輸出以 `\n` 為主。
- Action bundle 的行為在各平台一致（純 JS，無 native addon）。

## ⚠️ 關於 `npm run clean` 的安全提醒

`clean` script 會**刪除 `lib/` 與 `dist/`**。其中 **`dist/index.cjs` 是進版控的 Action bundle**，
刪除後必須重新 `npm run build:action` 並重新 commit，否則 Action 會壞掉。**日常開發請避免執行 `clean`**；
需要乾淨重建時，執行後務必重跑 `npm run build` 把 `dist/index.cjs` 產回來，再確認 `git status`。

## 專案慣例 · Conventions

- TypeScript strict、ESM（import 需帶 `.js` 副檔名）、`verbatimModuleSyntax`。
- `src/core`／`src/shared` 內不得使用 `console` 或 `process`（由 ESLint 強制）——I/O 只在 adapter 層。
- 錯誤一律丟 `GuardError` 子類（`ConfigError`／`InputError`／`LimitError`），對外顯示友善訊息、對映 exit code 2。
- 改動程式時，**同一次一併更新對應文件**，避免文件落後實作。
