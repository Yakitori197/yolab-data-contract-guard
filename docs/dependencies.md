# 相依套件 · Dependencies

回到 [文件中心](./README.md)。

本專案刻意維持**極少的執行期相依**，且 **完整 `npm audit` 與 `npm audit --omit=dev` 皆為 0 個漏洞**（2026-12-08 驗證；CI 每次執行都會重新檢查，有任何公告即失敗）。
權威來源為 [`package.json`](../package.json) 與 [`package-lock.json`](../package-lock.json)；本文件補充「為什麼、用在哪、是否進發布產物」。

## 執行期相依 · Production dependencies

以下四個是使用者安裝 CLI 時會實際帶入的相依，也都會被 esbuild 打包進 Action 的
[`dist/index.cjs`](../dist/index.cjs)。

| 套件 | 授權 | 用途 | 進 npm 套件 | 進 Action bundle |
| --- | --- | --- | --- | --- |
| `ajv` | MIT | 以 JSON Schema 2020-12 驗證 contract 本身（`Ajv2020`）。 | 是 | 是 |
| `papaparse` | MIT | CSV **串流**解析（`NODE_STREAM_INPUT`），逐列送入 scanner。 | 是 | 是 |
| `yaml` | ISC | 解析 contract YAML，並提供錯誤的行列位置。 | 是 | 是 |
| `re2js` | MIT | contract `pattern` 的**線性時間**比對引擎（Google RE2 純 JS 移植）；杜絕 ReDoS。**零傳遞相依**。以精確版本釘選（目前 `2.8.8`，已含 GHSA-gg6h-894w-4m9c 的修補）。 | 是 | 是 |

> `re2js` 為純 JavaScript（無 native addon），因此能與 CLI 相同地被打包進 Action bundle——
> 這是選它而非 native `re2` 的關鍵原因。詳見 [安全模型](./security-model.md) 的 ReDoS 段落。

## 開發／建置相依 · Development dependencies

只在建置、測試、打包時使用，**不會**成為 CLI 使用者的執行期相依。

| 套件 | 用途 | 執行期／建置期 | 進 Action bundle |
| --- | --- | --- | --- |
| `@actions/core` | Action 的 inputs／outputs／annotation／Step Summary。 | 執行期（僅 Action） | **是**（打包） |
| `minimatch`（BlueOak-1.0.0） | Action 依 `paths` 比對資料檔（自行走訪目錄並跟隨 symlink）。 | 執行期（僅 Action） | **是**（打包） |
| `esbuild` | 打包 Action 成單一 `dist/index.cjs`。 | 建置期 | 否 |
| `typescript` | `tsc` 型別檢查與編譯 `src/`→`lib/`。 | 建置期 | 否 |
| `typescript-eslint`、`eslint`、`@eslint/js`、`globals` | Lint 與邊界規則。 | 建置期 | 否 |
| `vitest`、`@vitest/coverage-v8` | 測試與覆蓋率。 | 建置期 | 否 |
| `@types/node`、`@types/papaparse` | 型別宣告。 | 建置期 | 否 |

> `@actions/*` 在 `package.json` 中列為 **devDependencies**，因為對 npm CLI 使用者而言它們不是執行期相依；
> 但它們會被 esbuild **打包進 Action bundle**，所以對 Action 而言是執行期程式碼。這是「一份原始碼、兩條發布路徑」
> 的刻意設計（見 [技術架構](./architecture.md)）。

## `overrides` 的原因

[`package.json`](../package.json) 的 `overrides` 將少數**傳遞**相依釘在已修補的主版本：

| override | 原因 |
| --- | --- |
| `undici: ^7.30.1` | 對齊 `@actions/core` 經 `@actions/http-client` 間接帶入的 `undici`，並要求已修補版本，維持 audit 為 0。 |

> 2026-12-08 起不再需要 `minimatch` override：移除了 `@actions/glob`，改為直接使用 minimatch 11 並自行走訪目錄
>（Node 內建 `fs.glob` 不會進入 symlink 資料夾，會漏檔，因此不採用）。原因是 `@actions/glob@0.7.0`（當時最新版）仍呼叫 `Minimatch#matchOne()`，
> 而修補 GHSA-g3hv-75wg-m249／GHSA-c859-jr93-m5j4 的 minimatch 11 已移除該方法；強制升級會讓
> 「沒有比對到檔案」的情境崩潰（現有測試可重現）。ESLint 工具鏈則已原生使用 minimatch 11。

## Lockfile、稽核、升級與授權政策

- **Lockfile 權威**：`package-lock.json` 釘住所有直接與**傳遞**相依的確切版本；請以它與 `npm ls --all` 作為傳遞相依的權威來源，不要在文件中手抄傳遞相依版本（易過時）。
- **稽核**：CI 與發布前都會跑 `npm audit`（含 dev）與 `npm audit --omit=dev`（僅正式），兩者都必須為 0。
- **相依樹一致性**：`npm ls --all` 必須無錯誤（無 unmet／invalid）。
- **升級**：以最小變更升級，升級後重跑 lint／typecheck／test／coverage／build／`npm ls --all`／兩種 audit；Action 相依變動後要重新 `npm run build:action` 並確認 bundle 可啟動（見 [測試說明](./testing.md) 的 bundle smoke）。
- **授權**：只採用授權明確且相容於本專案 MIT 發布的套件（目前執行期相依為 MIT／ISC）。新增執行期相依前，先確認授權、維護狀態、是否可被 esbuild 打包，以及對 bundle 大小的影響。

## 檢視實際相依樹

```bash
npm ls --all           # 完整相依樹（直接 + 傳遞）
npm audit              # 含 dev 的稽核
npm audit --omit=dev   # 僅正式執行期的稽核
```
