# 狀態

本檔記 w-ffmpeg 各功能之**現況**(做到哪裡、對應之規則帳本條目與測試檔、已知缺口與待辦、最近一次驗證之版本);只記現況、不寫過程(過程見 `sgud/exp/experience.md`).

本檔 2026-10-28 新建.

## 調用 ffmpeg `WFfmpeg`

- 現況: 已實作(僅 Windows):`src/WFfmpeg.mjs` 把參數交由 `ffmpeg.exe` 執行(`execProcess`),可回調 stdout/stderr、逾時、解碼與執行模式.UMD `dist/w-ffmpeg.umd.js` 為 `module.exports = 函數`.
- 晚於 1.0.96 起: `args` 與 `opt` 於呼叫當下檢測並取副本,無效之 `args` 於取得執行檔前以固定訊息 reject(R-INPUT-01);陣列引數自動加 `-nostdin`,輸出檔已存在而未給 `-y`、`-n` 者以固定訊息 reject(R-EXISTS-01).
- 晚於 1.0.97 起(fa1926,2026-12-31): 命令列字串之旗標以整個引數判定(引號內之 `-y` 不算);回報不實 `length` 之代理物件、`exec` 模式之元素含換行者,於取得執行檔前 reject;依賴 wsemi `^1.9.132`.主控驗收時補:准許 ffmpeg 詢問者(字串而沒有 `-nostdin`、陣列而有 `-stdin`),輸出檔已存在亦以固定訊息 reject.
- 晚於 1.0.98 起: 子行程之工作目錄於呼叫當下定案(`opt.cwd` 可指定,相對者以呼叫當下為準),末個引數之輸出檔檢查以同一目錄解析(R-CWD-01);陣列引數之長度改以 wsemi `arrLength` 判定;取不到 `ffmpeg.exe` 之 reject 字串改由 wsemi 之 `rejectText` 組成(R-REJECT-01);依賴 wsemi `^1.9.135`.
- 晚於 1.0.99 起: 沒有任何輸出時之輸出檔檢查,把讀不到狀態與不存在分開,讀不到者重試後仍不明即以另一固定訊息 reject(R-EXISTS-01 規則 2a);取不到 `ffmpeg.exe` 而沒有 `rejectText` 者之說明改由 wsemi `getErrorMessage` 取(R-REJECT-01);依賴 wsemi `^1.9.138`.
- 驗證(fa1926 與主控驗收,2026-12-31): 准許詢問之兩種給法於 5 種 loglevel 以真實 ffmpeg 核對;新舊對拍一般輸入 5,378 筆 0 不同;mutcheck 85 項,殺 81、等價 4.
- 規則: `sgud/rule/rulebook.md` R-INPUT-01、R-EXISTS-01、R-CWD-01、R-REJECT-01.
- 測試: `test/WFfmpeg.test.mjs`(真實 ffmpeg,經本機鏡像離線取得,不連外網;非 Windows 時只跑固定訊息之 reject 一案,其餘為 pending)、`test/unit-WFfmpegInput.test.mjs`(以替身取代啟動)、`test/unit-cwd.test.mjs`(子行程中呼叫後立即切換工作目錄,子行程為 `test/tools/lateChdirChild.mjs`)、`test/unit-rejectOfBins.test.mjs`.共用之離線供檔在 `test/tools/localBins.mjs`.
- 已知限制: 見 R-EXISTS-01〈已知限制〉;`mode` 為 `exec` 時特殊字元之處理在 wsemi.自寫而待 wsemi 提供者: `splitCmd`(回饋 #8).

## 外部執行檔 ffmpeg.exe 之取得(R-BIN-EXE-01)

- 現況: 已依制式規格 `外部執行檔之存放下載校驗與離線.md`(dspec)改造為 B 類釘選模式(bin-ffmpeg,2026-10-28;晚於 1.0.28 起):`bin/manifest.json`(commit `5b4a261bac98f2beaf1f18ae63b6e17ee96c8673`;`parts`＝`bin/ffmpeg.zip.001`~`.005`、`assembled`、`extract`＝`ffmpeg.exe`)、`src/ensureBins.mjs`(轉呼叫 wsemi 1.9.27 `fsEnsureBins`)、`toolg/genBinManifest.mjs`;`WFfmpeg` 直接經 `ensureBins` 取得路徑(取不到時仍以字串 reject,`[code] message`);`src/autoDownloadFiles.mjs` 保留對外深層匯入點(回 `{ fpExe }`,`@deprecated`,reject 改為帶 code 之 Error);`WFfmpeg.ensureBins` 供部署前預先取得;README〈外部執行檔〉已寫.已刪 `src/downloadFiles.mjs`、`scripts/install.mjs` 與 `postinstall`;舊路徑 `src/ffmpeg.zip.001`~`.005` 保留於 repo(舊版相容 S2,不入 npm 包).
- 規則: `sgud/rule/rulebook.md` R-BIN-EXE-01.
- 測試: `test/unit-binManifest.test.mjs`(M1/M2/M4、T1、T2、清單提交位元組、S2、D1/E2、wsemi 版本、gDistRollup external/globals、主檔匯出形態)、`test/api-ensureBins.test.mjs`(T3~T7、環境變數、O4、預設快取與 cwd 無關、不轉傳 floatingManifestUrl、`autoDownloadFiles` 與 `WFfmpeg` 之全域 fetch 攔截;本機 HTTP 127.0.0.1:8971)、`test/WFfmpeg.test.mjs`.T8 不適用(非主幹模式).
- 驗證(bin-ffmpeg,2026-10-28 最終碼): 見主控任務 20261028054319 `agent-out/bin-ffmpeg-修正報告.md`(修前紅、修後全套、變異、UMD 重建實跑、`npm pack --dry-run`、`scan-bins`).未經第三方外審(本輪未列外審).
- npm 包檢查(2026-11-02,pk-ffmpeg):`test/unit-binManifest.test.mjs` 之打包兩案已依 dspec〈自有套件之npm發布範圍〉原則 2〈套件測試之 npm 包檢查〉①②改口徑(不入包只列執行檔/壓縮檔、`bin/` 除清單、`src/ffmpeg*`、`CLAUDE*.md`、`tmp/`、`test/_tmp/`、`.env`;`sgud/`、`test/tools/` 等隨包並以斷言守住;本套件原無大小上限,未新增);`.npmignore` 已改為首段抄 `.gitignore`＋第 1 條排除項加註.包內 68 檔、`sgud/` 3 檔、執行期 `src`+`dist`+`bin` 264,540 位元組.規則: R-BIN-EXE-01 規則 2、2a.
- 離線缺檔訊息(2026-11-18,wsemi 1.9.64 V20 連動,eb1):`E_OFFLINE_MISSING` 之訊息只列檔名與準備方法,sha256、大小、`cachePath`、`mirrorPath`、分割檔位置改由 `err.missing[]` 讀取;`api-ensureBins` 之 T6 等案改驗結構欄位(全套 37 案綠),`WFfmpeg` 之字串 reject 改為檔名＋固定說明(不改字串型態),README〈外部執行檔〉已補 `err.missing[]` 範例.
- 待辦: 舊版淘汰後移除 `src/ffmpeg.zip.001`~`.005`(另案);下游 w-dwload-dlp 之測試 `test/unit-ensureDlpExe.test.mjs` 以假檔放在 `node_modules/w-ffmpeg/src/ffmpeg.exe`,升版後依舊路徑查找者須改用 `WFfmpeg.ensureBins()`(由主控連動時通報).
- 多個行程同時首次使用: 由 wsemi `fsEnsureBins` 之跨行程鎖涵蓋,只有一個行程解壓,其餘等候後取自快取(2026-12-29 以 3 個行程共用一個空快取實測),本套件不另作互斥.
- 選項(2026-12-15 起,wsemi 1.9.114): `src/ensureBins.mjs` 只把使用端之 `opt` 以 `callerOpt` 交給 wsemi `fsEnsureBins`,由 wsemi 一處檢測(非一般物件或不可讀即以 `E_ARG` 拒收,只取自有屬性、每鍵讀一次,不收 `pkgRoot`、`floatingManifestUrl`),本套件不自行解構.測試 `test/unit-ensureBinsOpt.test.mjs`(4 案).
- 已知限制: 見 R-BIN-EXE-01〈已知限制〉.

## 最近一輪

### fw2151(2027-01-02,晚於 1.0.99)

- 輸出檔狀態之「讀不到」與「不存在」分開、取不到執行檔之說明改用 `getErrorMessage` 二項;全套 82 通過、0 失敗;新增之 2 案對改前之 `src` 皆紅.輸出檔狀態之新舊對拍 12,000 種組合,不同 478,皆為曾讀不到者;`args` 與 `opt` 之有效、無效與讀取即拋錯之值 7,194 筆全同;機械變異 68 項,補案後全殺.
- 未驗: 真的被占用或無權限之輸出檔(以替身丟錯誤碼代之).

### ip2096(2027-01-01)

- 子行程工作目錄於呼叫當下定案、`arrLength`、`rejectText` 三項;全套 80 通過、0 失敗;工作目錄案對改前之 `src` 紅(`unit-cwd` 8、`unit-WFfmpegInput` 2);有效呼叫之新舊對拍 15 筆相同;機械變異 43 項殺 41、等價 2.
