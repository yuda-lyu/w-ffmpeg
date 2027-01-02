# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

## R-BIN-EXE-01 外部執行檔 ffmpeg.exe 之存放、取得、校驗與離線一律依制式規格(B 類,釘選模式,自有分割壓縮檔)

- 依據: 主控之跨套件規格〈外部執行檔之存放下載校驗與離線〉(使用者 2026-10-28 裁示;以下「規格」皆指此檔,條號 S/M/D/O/E/T 為其條號);主控帳本 G10 列本套件為 B 類(舊制:自主幹直連 5 個分割壓縮檔 `src/ffmpeg.zip.001`~`.005`,組合後解出 `ffmpeg.exe`,無校驗);主控任務 20261028054319 之 bin-ffmpeg.**規格為上游真理源,本條只記本套件須長成什麼樣**;與規格不一致時以規格為準並回報主控.
- 單一擁有者: 取得一律經 `src/ensureBins.mjs`(轉呼叫 wsemi `fsEnsureBins`,`pkgRoot` 固定為本套件根,不轉傳 `floatingManifestUrl`);組合分割、解壓、校驗、快取、鏡像、離線全由 wsemi 負責(錯誤碼含 `E_EXTRACT`).`src/WFfmpeg.mjs` 直接呼叫 `ensureBins({ names: 'ffmpeg.exe' })`;`src/autoDownloadFiles.mjs` 為舊深層匯入點(w-dwload-dlp 等),`@deprecated` 薄包裝,回 `{ fpExe }`.**套件端不得自寫下載、組合、解壓、快取、鏡像、校驗**(E2).
- 規則:
  1. 清單 `bin/manifest.json`(`mode: "pinned"`、`commit` 為含 `bin/` 實檔之提交)一律由 `toolg/genBinManifest.mjs --commit <40 碼>` 依實檔產生,不手寫 sha256(M1);項目用 `parts`(5 個分割各記 path、sha256、size)＋`assembled`(組合後 zip)＋`extract`(成員 `ffmpeg.exe` 之 sha256、size);工具自行組合並以 Windows `tar.exe` 解出成員計算.更新流程見規格 U1(替換 `bin/` 內檔 → 提交並推 GitHub → 產生清單 → 測試 → 發布新版).
  2. `bin/ffmpeg.zip.001`~`.005` 入 git、不入 npm 包;npm 包 `bin/` 下只有 `bin/manifest.json`(S1):`.npmignore` 依 dspec〈自有套件之npm發布範圍〉原則 3,首段完整抄錄 `.gitignore`(含 `test/_tmp`、`/bin-cache/`、`src/ffmpeg.exe`、`src/ffmpeg.zip`、`src/temp`),其後只加第 1 條之排除項並加註:`src/ffmpeg.zip.001`~`.005`(舊路徑分割檔)、`/bin/*`、`!/bin/manifest.json`;**不排除 `sgud/`**、`test/tools/`、`docs/`、`test/`、`toolg/`(原則 1、4;2026-11-01 使用者裁示 sgud 隨包);`.gitignore` 含 `/bin-cache/`;`.gitattributes` 為 `bin/** binary`(M1 補充 F12).單檔不逾 100 MB(S4,各分割 ≤ 26214400 位元組).
  2a. npm 包檢查之測試口徑(dspec〈自有套件之npm發布範圍〉原則 2〈套件測試之 npm 包檢查〉,2026-11-02 使用者裁示 A):①「不得入包」只列外部執行檔與壓縮檔(`.exe`、`.dll`、`.node`、`.msi`、`.zip`、`.7z`、`.gz`、`.tgz`、分割檔 `.NNN`)、`bin/` 除 `manifest.json` 外之檔(含 `bin-cache/`)、`src/ffmpeg*` 舊路徑檔、`CLAUDE*.md`、`tmp/`、`test/_tmp/`、`.env`;**不得斷言** `sgud/`、`docs/`、`test/`、`toolg/`、`script.txt`、開發設定檔不在包內,反而斷言 `sgud/state/state.md`、`test/tools/*`、`src/`、`dist/`、`bin/manifest.json` 隨包;②大小上限只計執行期 `src/`、`dist/`、`bin/`(本套件之測試原無大小上限,未新增;2026-11-02 實測 6 檔 264,540 位元組,最大 `dist/w-ffmpeg.umd.js.map` 146,795 位元組).
  3. 舊版相容(S2):舊版於執行時自主幹 `src/ffmpeg.zip.001`~`.005` 下載,故該 5 檔**保留於 repo**(與 `bin/` 位元相同,測試比對),不入 npm 包,至舊版淘汰後另案移除;`src/ffmpeg.exe`(未追蹤,舊版組合之產物)非來源,不入 git、不入包.
  4. 首次使用時下載(D1);**不得**有 `postinstall`/`install`/`preinstall`(已刪 `scripts/install.mjs` 與 `src/downloadFiles.mjs`;不得再引入 `fsDownloadFile`、`fsMergeFiles`、`w-zip`).
  5. 離線與內網依規格 O1~O5:`W_BIN_CACHE`、`W_BIN_MIRROR`、`W_BIN_OFFLINE` 由 wsemi 統一讀取;README〈外部執行檔〉為對使用者之說明(O5).鏡像可放最終檔 `<鏡像>/w-ffmpeg/<解出檔 sha256>/ffmpeg.exe` 或各分割 `<鏡像>/w-ffmpeg/<分割 sha256>/ffmpeg.zip.00N`.
  6. `ensureBins` 為 `src/ensureBins.mjs` 之預設匯出,並掛於 `WFfmpeg.ensureBins`(主檔 UMD 為 `module.exports = 函數`,不可改為具名匯出,否則破壞 `require('w-ffmpeg')` 之既有用法).
  7. reject 型態:`WFfmpeg` 既有為字串,維持字串,取不到 `ffmpeg.exe` 時為 `[code] message`,其中離線缺檔(`E_OFFLINE_MISSING`)為 `[code] <檔名>: <固定說明:離線準備請呼叫 ensureBins() 並讀 err.missing[] 取得放置位置>`,不帶路徑與 sha256(〈輸入參數之檢測機制〉V20;字串無 `missing` 欄位,故不轉述 wsemi 之訊息);`ensureBins()` 與 `autoDownloadFiles()` reject 帶 `code` 與 `missing` 之 Error(sha256、大小、`cachePath`、`mirrorPath`、`parts` 等於結構欄位 `err.missing[]`,訊息只列檔名與準備方法).測試:`test/api-ensureBins.test.mjs` T6、環境變數案、`autoDownloadFiles` 案、`WFfmpeg` 字串案.
  8. UMD 建置(`toolg/gDistRollup.mjs`)須把 `url`、`crypto`、`stream`、`stream/promises` 列為 external 與 globals;套件根以 `import.meta.url` 推得,rollup 於 UMD 輸出會換為 `__filename` 之 file URL,故 `dist/` 與 `src/` 皆須位於套件根之下一層.
  9. 本套件無執行期資料交換檔(ffmpeg 以命令列參數與 stdout/stderr 溝通),故無「交換檔不寫執行檔所在夾」之站點.
- 盤點指令: Grep `src/` 搜 `fsDownloadFile|fsMergeFiles|w-zip|fetch\(|raw/refs/heads|github\.com`(應無命中);主控之執行檔盤點工具 `scan-bins`(`--only w-ffmpeg`,應為 OK);`npm pack --dry-run`(`bin/` 下只見 `bin/manifest.json`,`sgud/` 隨包).
- 站點全集與判準(2026-10-28): `src/` 之下載站點原有 1 處(`src/downloadFiles.mjs` 之 `fsDownloadFile` 直連主幹 5 個分割,已刪)、`scripts/install.mjs`(postinstall,已刪)、`src/autoDownloadFiles.mjs` 之偵測與 `pmDownload`(改為薄包裝);現僅 `src/ensureBins.mjs` 一處取得入口(其餘 `src/WFfmpeg.mjs`、`src/autoDownloadFiles.mjs` 經它).
- 已知限制: ①快取夾(`<套件根>/bin-cache/<sha256>/ffmpeg.exe`)須可寫(首次取得時);`node_modules` 唯讀之部署設 `W_BIN_CACHE`;②信任假設同規格 D6(能寫入快取夾者可信);③舊版(發布前之版本)不經清單、不校驗,至淘汰後移除 `src/ffmpeg.zip.00N`;④`autoDownloadFiles()` 失敗時 reject 由字串改為帶 `code` 之 Error(`WFfmpeg` 維持字串);⑤依舊路徑(`src/ffmpeg.exe`、`node_modules/w-ffmpeg/src/ffmpeg.exe`)查找執行檔之下游須改用 `WFfmpeg.ensureBins()`;⑥`assembled` 不符與 `E_EXTRACT` 無法在不改清單下造出(各分割已逐一校驗),由 wsemi 之測試涵蓋.
- 測試: `test/unit-binManifest.test.mjs`(M1/M2/M4、T1 先放誘餌檔〔不入包清單,2a①〕與隨包清單〔sgud/、test/tools/,原則 1、4〕兩案、T2 含組合後雜湊、清單提交內位元組＝工作樹、S2 舊路徑檔位元相同、D1/E2 無自寫下載與 postinstall)、`test/api-ensureBins.test.mjs`(T3~T7,本機 HTTP 127.0.0.1:8971 扮 GitHub、本地資料夾扮鏡像,不連外網,真實組合與解壓;含環境變數、O4、預設快取位置與 cwd 無關〔子行程 `test/tools/ensureBinsChild.mjs`〕、不轉傳 `floatingManifestUrl`、`autoDownloadFiles` 與 `WFfmpeg` 攔截全域 `fetch`)、`test/WFfmpeg.test.mjs`(既有功能,以本機鏡像離線供檔).T8(主幹模式)不適用.夾具 `test/_tmp/<案名>/`,after 刪除.指令: `npm test`;單檔 `npx mocha --no-parallel test/unit-binManifest.test.mjs test/api-ensureBins.test.mjs test/WFfmpeg.test.mjs --timeout 180000`.
- 變更紀錄: 2026-11-02 npm 包檢查依 dspec〈自有套件之npm發布範圍〉原則 2〈套件測試之 npm 包檢查〉改口徑(pk-ffmpeg):移除「`sgud/` 不得入包」斷言,新增隨包斷言與 `CLAUDE*.md`/`tmp/`/`.env`/`.node`/`.gz`/`.tgz` 不入包斷言;`.npmignore` 改為首段抄 `.gitignore`＋第 1 條排除項加註.2026-10-28 依規格改造(bin-ffmpeg):新增 `bin/manifest.json`、`src/ensureBins.mjs`、`toolg/genBinManifest.mjs`、`test/unit-binManifest.test.mjs`、`test/api-ensureBins.test.mjs`、`test/tools/ensureBinsChild.mjs`,改 `src/WFfmpeg.mjs`、`src/autoDownloadFiles.mjs`,刪 `src/downloadFiles.mjs`、`scripts/install.mjs`、`postinstall`.

## R-INPUT-01 `WFfmpeg` 之 `args` 與 `opt` 於呼叫當下檢測並取副本

- 依據: 主控之跨套件規格〈輸入參數之檢測機制〉(K2、K3、V4、V8、V11、V17、V19、V20);主控任務 ff1758 之裁定(2026-12-29).
- 單一擁有者: `args` 為 `src/WFfmpeg.mjs` 之 `readArgs`;`opt` 為 wsemi `getOptReader`.
- 規則:
  1. `args`(陣列複製,每個元素只讀一次)與 `opt` 各鍵(各讀一次)於任何 `await` 之前讀完,`ensureBins` 之後只用副本;呼叫後改值、刪鍵、加鍵皆不影響該次執行.
  2. `args` 須為非空陣列且每個元素為字串或有限數字(數字轉字串),或為非空字串;皆不得含 NUL.無效者於取得執行檔之前以固定訊息 reject(字串):`invalid args: must …` 或 `invalid args[索引]: must …`,不含輸入值.空字串之元素照原樣交給 ffmpeg.
  3. 字串不拆成多個參數.含空白而 `mode` 不為 `exec` 者 reject,訊息指出作法(改用陣列,或明給 `mode` 為 `exec`);不含空白者為一個引數.
  4. `opt` 只收一般物件之自有屬性;`opt` 或其鍵無效、讀取時拋錯者用預設,不 reject.`opt.debug` 為 `true` 時警告(不含值,同一行程同一鍵一次),`opt.funLog` 可換輸出函數.
  5. `mode` 因決定字串之處置而於本處檢測;`cbStdout`、`cbStderr`、`timeout`、`codeCmd` 本處只轉交,由 `execProcess` 檢測.
  6. `mode` 為 `exec` 時引數由命令直譯器解讀,其處理屬 wsemi `execProcess`,本套件不繞道;README 與 JSDoc 指引改用預設之 `spawn`.`timeout` 只計 ffmpeg 之執行,取得執行檔另有自己之時限.
  7. 陣列之 `length` 以 wsemi `arrLength` 取得(判準同 wsemi `execProcess`:合法之陣列長度且不小於自有屬性描述子所示),取得 `null`(代理物件回報不實、已撤銷之代理物件)者同「非陣列」以規則 2 之固定訊息 reject,不以 `null` 比較大小;不依 `length` 逐一走訪,多報者走到第一個不存在之元素即 reject.`get` 與屬性描述子皆回報同一不實值之代理物件無從辨認,依回報之長度取用;只在列舉鍵時多報索引(`ownKeys`)者不查,依長度取用.
  8. `mode` 為 `exec` 而元素含換行(CR、LF)者,於取得執行檔之前以 `invalid args[索引]: must not contain a line break in exec mode` reject,索引為所給陣列者;`spawn`、`execFile` 照收.字串之 `args` 含換行者原樣交給命令直譯器(2026-12-31).
  9. 警告(`opt.debug` 為 `true`):`timeout`、`codeCmd` 無效者警告,讀取時拋錯或 `codeCmd` 為空字串者視為未給,不警告;`mode` 兩種情形皆警告.`timeout` 之有效範圍為大於 0 且不大於 2147483647.
- 盤點指令與站點全集: Grep `src/` 搜 `getOptReader\(`(1 處,`WFfmpeg.mjs`)、`callerOpt: opt`(1 處,`ensureBins.mjs`,由 wsemi 檢測);收 `opt` 之公開入口即此 2 處,`autoDownloadFiles()` 不收引數.Grep `src/` 搜 `\bget\(`(2 列)皆在 `src/rejectOfBins.mjs`,讀的是錯誤物件而非使用端之輸入,刻意不套.Grep `src/` 搜 `arrLength\(`(1 列,`readArgs`)、`Array\.isArray\(`(2 列:`readArgs`、主函數);使用端 `args` 之 `length` 只由 `arrLength` 讀.
- 測試: `test/unit-WFfmpegInput.test.mjs`(以替身取代 ffmpeg 之啟動;空字串引數一案以 node 印出三種模式實際收到之引數)、`test/WFfmpeg.test.mjs`(字串引數、呼叫後改動 `timeout`)、`test/api-ensureBins.test.mjs`(無效 `args` 之字串 reject).

## R-CWD-01 子行程之工作目錄於呼叫當下定案

- 依據: 主控之跨套件規格〈輸入參數之檢測機制〉V25.取得 `ffmpeg.exe` 可能耗時,期間呼叫端切換工作目錄不得改變 `args` 內相對路徑所指.
- 作法: `args` 內何者為路徑無從辨認,故不逐一轉換,改於任何 `await` 之前決定子行程之工作目錄:`path.resolve(opt.cwd ?? '')`(未給或無效即呼叫當下之工作目錄;相對者以呼叫當下為準),交 `execProcess` 之 `opt.cwd`;末個引數之識別以同一目錄解析.本套件只於 Windows 執行,`path.resolve` 之字面解析與系統相同.
- `opt.cwd` 不存在或非資料夾者由 `execProcess` reject(`spawn[ENOENT]:\ninvalid cwd: must be an existing folder`).
- 其他公開入口之路徑參數: `ensureBins(opt)` 之 `cacheDir`、`mirror` 由 wsemi `fsEnsureBins` 於第一個 `await` 之前轉為絕對路徑(`test/unit-cwd.test.mjs` 釘住);`autoDownloadFiles()` 不收引數.
- 盤點指令: Grep `src/` 搜 `path\.resolve\(`(`WFfmpeg.mjs` 2 列:`cwd`、`fpLast`;`ensureBins.mjs` 1 列之套件根),與 `await` 之位置比對.
- 測試: `test/unit-cwd.test.mjs`(子行程於呼叫後立即切換工作目錄:三種模式、`opt.cwd` 相對與絕對、絕對 `args`、輸出檔已存在之判定、`ensureBins`、`opt.cwd` 不存在)、`test/unit-WFfmpegInput.test.mjs`(`opt.cwd` 之預設、相對、絕對與警告).

## R-REJECT-01 取不到 `ffmpeg.exe` 之 reject 字串

- 要求: `WFfmpeg` 以字串 reject,`[code] 說明`;優先用 wsemi 錯誤之 `rejectText`(單行,離線缺檔不帶路徑與 sha256);沒有者,或其說明只有固定之 `operation failed`(非 wsemi 之錯誤),改用 `[code]` 加 wsemi `getErrorMessage` 所取之文字,使資訊不少於原訊息;取不到任何文字者為 `unknown error`(晚於 1.0.99).
- 單一擁有者: `src/rejectOfBins.mjs`.盤點: Grep `src/` 搜 `rejectOfBins`(定義 1 處、呼叫 1 處).
- 測試: `test/unit-rejectOfBins.test.mjs`.

## R-EXISTS-01 輸出檔已存在時不等待回答,也不當成成功

- 依據: 主控任務 ff1758 之裁定(2026-12-29).子行程沒有人回答 ffmpeg 之詢問:標準輸入未關閉者不會結束,wsemi 1.9.131 起於啟動後即關閉,ffmpeg 視為不覆寫而結束(2026-12-31 實測);加上 `-nostdin` 者則不詢問.後兩者皆不寫檔而離開碼為 0,只看離開碼會當成成功.
- 單一擁有者: `src/WFfmpeg.mjs`(`hasExistsMsg`、`fileStamp` 與主函數).
- 規則:
  1. `args` 為陣列且不含 `-stdin`、`-nostdin` 者,於最前面加上 `-nostdin`;字串不加.
  2. 未給 `-y` 也未給 `-n`,而有下列之一者以固定訊息 reject(`the output file already exists and was not written: …`,不含路徑):①ffmpeg 之輸出有「已存在而未寫入」之訊息(在列首,其後可能還有其他列,帶 level 旗標時有 `[fatal] `):有 `-nostdin` 者為 `… already exists. Exiting.`,沒有者為 `… already exists. Overwrite? [y/N] ` 後接 `Not overwriting - exiting`,`-loglevel` 為 `quiet`、`panic` 時只有問句;問句後接其他文字者為命令列自行導入標準輸入而回答 `y`,已寫入,不算;②沒有任何輸出(有 `-nostdin` 而 `-loglevel` 為 `quiet`、`panic` 時連該訊息也沒有),而末個引數於執行前已是檔案且執行後大小與修改時間皆不變.
  2a. 取末個引數之狀態時,[不存在](`ENOENT`、`ENOTDIR`)與[讀不到](其餘錯誤,如 `EBUSY`、`EACCES`、`EPERM`)分開(2027-01-02 起,晚於 1.0.99):讀不到者至多讀 5 次、間隔合計 1 秒(wsemi `pmRetry`).沒有任何輸出而執行前或執行後仍讀不到者,以另一固定訊息 reject(`the output file can not be checked, so whether it was written is unknown: …`,不含路徑與錯誤碼);執行後不存在者沒有舊檔會被誤認,照常 resolve.ffmpeg 有輸出者依其輸出判定,執行後不讀狀態.
      - 為何視為失敗:此時無從得知是否寫入,resolve 即可能把未寫出之舊檔當成本次輸出;使用端明給 `-y` 或 `-n` 即不須判定.
      - 為何不改用另一證據(執行後之修改時間不早於啟動時刻):執行前讀不到時只剩這一項可用,而網路磁碟之時鐘可與本機不同,部分檔案系統之修改時間只到 2 秒,兩者皆會把舊檔判為新檔,或相反.
  3. 明給 `-n` 者維持 resolve,既有檔不變;明給 `-y` 者輸出檔與改前相同.
  4. 有無 `-y`、`-n`、`-stdin`、`-nostdin` 以整個引數判定(2026-12-31):陣列者比對各元素之原文;字串而 `mode` 為 `exec` 者以 `splitCmd` 拆成引數後比對,其他模式之字串整個為一個引數.引號內之文字為該引數之一部分,整個引數以引號包住者(`"-y"`)為旗標.拆法只供判定,交給 `execProcess` 者為原字串.
- `splitCmd` 之拆法與界線: 雙引號內之空白不分隔;引號前之反斜線每兩個為一個,餘一個者該引號為字元本身;其餘反斜線照原樣;引號不成對者自該引號至結尾為同一引數(與程式實際收到者相同,故其後之 `-y` 不算給了).空白依 `\s`(含全形空白,同改前).不處理:①命令直譯器之解讀(`^`、`%名稱%`、`&` 與其後之指令);②引號內連續兩個引號者,引數之文字與程式收到者可能不同,而引數之界線相同;③陣列之元素自帶引號者,以元素原文判定.驗證:以 node 於 `exec` 模式印出實際收到之引數對照 85 筆,旗標之判定皆相同(2026-12-31).
- 已知限制: ①完全沒有輸出時只看陣列之末個引數:字串之 `args` 不判定;多個輸出而已存在者不是末個時看不出;`-v quiet`、`-v panic` 寫在輸出檔之後者,末個引數不是輸出檔,亦看不出(實測離開碼 0、沒有輸出、未寫檔而 resolve 空字串);末個引數為既有檔而格式不寫檔(`-f null`)者會被判為未寫入;②以環境變數強制上色之訊息不辨識;③多個輸出而後面者已存在時,前面之輸出檔已由 ffmpeg 建立而內容不完整.三者皆以明給 `-y` 或 `-n` 避開,README〈用法〉已載;④選項之值恰為 `-y`、`-n`、`-stdin`、`-nostdin`(如檔名就叫 `-y`)者會被當成旗標:本套件不解析各選項收幾個值,檔名前加 `./` 即可避開;⑤命令列自行導入標準輸入而回答 `y`,且 `-loglevel` 為 `quiet`、`panic` 者,其輸出與未寫入者相同,會被判為未寫入,同樣以 `-y` 避開.
- 盤點指令與站點全集: Grep `src/` 搜 `execProcess\(`,1 處(`WFfmpeg.mjs`);搜 `tokens\.includes\(`,2 列(`WFfmpeg.mjs`),皆以整個引數比對.搜 `statSync\(`,1 列(`fileStamp`);搜 `fileStamp\(`,2 列(定義與 `readStamp`),主函數只經 `readStamp` 取狀態.
- 測試: `test/WFfmpeg.test.mjs`(真實 ffmpeg:三種給法各於 5 秒內落定並核對檔案內容、各 loglevel、准許詢問之兩種給法)、`test/unit-WFfmpegInput.test.mjs`(`-nostdin` 之加法、訊息判讀、無輸出時之判定、讀不到輸出檔狀態之各種情形、命令列之旗標判定).
