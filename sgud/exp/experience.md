# 累積經驗

本檔為執行工作時特有之累積經驗,留給後續之嘗試、執行與判斷,由agent自行編列、擴充與維護.過長時抽出舊者為`experience_<年月日>.md`,並於本檔註明何時抽出.

## 讀不到輸出檔之狀態(fw2151,2027-01-02)

- **`catch` 一律回「沒有」之讀檔函數,用在「有就要擋」之判斷時即等於放行**:取檔案狀態失敗有兩種,不存在才是沒有;被占用、無權限者是不知道.改法是多一個回傳值(此處為 `null`),再逐一決定各使用處遇到它怎麼辦.
- **前後兩次讀取,各有「有、沒有、不知道」三種結果,要列成九格逐一決定**:執行後已不存在者,即使執行前不明也可放行;只寫「任一次不明即拒絕」會多擋這一格.
- **檔案系統之失敗以替身依序丟錯誤碼**:替身只攔指定之一個路徑,並以「子行程啟動了沒」分辨前後兩次讀取,各記次數;斷言含讀了幾次,才驗得到重試有上限、不存在者不重試.檔案本身與其改寫、刪除仍為真.
- **重試之間隔要記下來比對,不真的等**:真的等待時,機械變異把 100 毫秒改為 99 或 101 仍全綠,改成預設退避者則使變異檢查逾時而判不出.改為於「剛讀不到」之同一輪內攔下計時器、記其毫秒數並立即執行,間隔即可逐一斷言,該案也由十餘秒縮為一秒內.
- **對拍之預期結果另依規則算一次**:12,000 種組合除新舊互比外,再與獨立寫出之判定相比;只看新舊差異者,看不出「該變而沒變」.

## 工作目錄於呼叫當下定案、改用 wsemi 公開函數(ip2096,2027-01-01)

- **路徑藏在引數裡就不逐一轉換**:`ffmpeg` 之引數何者為路徑無從辨認(濾鏡字串、`concat:` 清單等),改固定子行程之工作目錄;末個引數之識別須以同一目錄解析,否則 `quiet` 時之「未寫入」判定指向別處.
- **取得執行檔是呼叫後第一個長等待**:任何在它之後才讀 `process.cwd()`(含子行程沿用)之處皆受呼叫端切換影響.測試以子行程呼叫後立即 `process.chdir`,兩夾放長短不同之輸入,由輸出大小辨認讀到何者.
- **`arrLength` 認不出「`get` 與屬性描述子回報同一不實值」之代理物件**,原自寫判定比對索引鍵認得出;改用後此類由拒絕變為依回報值取用.失敗值為 `null`,而 `null >= 0` 為真,只以 `=== null` 判.
- **wsemi 之 `rejectText` 為單行**;非 wsemi 之錯誤得 `operation failed`,比原訊息少,須退回自組之字串.

## 命令列之旗標判定、換行與不實之長度(fa1926,2026-12-31)

- **判定命令列有無某旗標,不可以空白切開**:`-i "my -y clip.mp4"` 切開後有一段恰為 `-y`,而 `"-y"` 帶著引號反而比對不到.須依程式收到引數之規則拆開;拆法寫好後,以 node 於 `exec` 模式印出實際收到之引數逐筆對照,比照文件推想可靠.
- **引號前之反斜線,1、2、3 個各要有案**:只測 1 個與「引號結束之 2 個」時,機械變異把 `% 2` 改成 `% 3`、把反斜線整個丟掉仍全綠;`\\"-y"`(實際為 `\-y`)與 `"a\\\" -y b"` 兩案才分得出.
- **自動加在前面之引數會使訊息之索引位移**:檢測交給下層時,下層看到的是加了 `-nostdin` 之陣列,訊息之索引比使用端所給者多 1.凡會改動輸入再轉交者,檢測須在改動之前自己做完.
- **「多存一份副本」只測一種輸入不夠**:不含 `-nostdin` 之陣列本來就會因加旗標而產生新陣列,拿掉副本仍全綠;須另測不必加旗標之陣列.
- **`-v quiet` 之位置會影響判定**:寫在輸出檔之後仍全域生效(實測),末個引數即不是輸出檔.以「末個引數」推測輸出檔者,限制要寫明.

## 輸入快照與輸出檔已存在(ff1758,2026-12-29)

- **修好「不會結束」後要再查「有沒有真的做」**:輸出檔已存在時加 `-nostdin` 即不再等待,但 ffmpeg 不寫檔而離開碼為 0;只驗「有落定」會把它當成修好.測試須同時核對檔案內容.
- **訊息判讀要以各 loglevel 實跑**:`quiet`、`panic` 時連「已存在」之訊息都沒有,resolve 空字串,與 `-v error` 之成功一樣;`verbose`、`debug` 於該訊息後還有其他列,只看末列會漏;`level+` 旗標使列首多出 `[fatal] `.故另以末個引數之大小與修改時間於執行前後是否不變補判.
- **輸出上限是每個串流各自計算**:`exec`、`execFile` 之 1 MB 上限,實測 stderr 與 stdout 各 700,000 位元組仍 resolve,單一串流 1,100,000 位元組才中止(reject 為 `code[null]`);不是兩者合計.寫文件前以小程式量,不照上游報告之用語抄.
- **以替身測啟動引數**:`execProcess` 於呼叫時才取 `child_process` 之 `spawn`、`exec`、`execFile`,暫時換成記錄用之替身即可驗引數與模式,不必真的轉檔;收尾務必還原.
- **新舊對拍要先去掉每次都不同者**:進度列(`size=`、`frame=` 起首)、訊息內之指標位址、逾時中止時之 PID.比對前先於新版結果植入差異(檔案內容、文字、落定型態、少一檔、多一引數),五種都驗得出來才採信.
- **以「某資料夾不存在」為斷言之案,執行前也要清除該夾**:只在執行後清除者,失敗或中斷一次即留下該夾,之後在正確之程式上也會轉紅(變異檢查時實際發生).
- **刪除目前所在之資料夾得 `EPERM`**:`fs.rmSync` 加 `maxRetries: 20` 會重試 30 秒以上才失敗;先 `process.chdir()` 離開再刪.

## 離線缺檔訊息改結構欄位(eb1,2026-11-18)

- **訊息不帶值後測試改驗結構欄位**:wsemi 1.9.64 起 `E_OFFLINE_MISSING` 訊息只列檔名,原斷言訊息含 sha256/路徑之案改驗 `err.missing[]`(最終檔 `name/sha256/size/cachePath/mirrorPath`、`parts[]` 逐項、`bundle` 為 null),並另以空鏡像資料夾案驗 `mirrorPath`(未設鏡像時為 null,單一 T6 案驗不到鏡像位置);`WFfmpeg` 之字串 reject 不能轉述 wsemi 訊息(其提及「this error 之 missing 欄位」,字串沒有),改為檔名＋固定說明,測試以全文相等守住並實跑字串所指引之 `ensureBins()` 驗放置位置;變異(包裝改回 `[code] message`)使字串案確定性轉紅.

## 外部執行檔改造(bin-ffmpeg,2026-10-28)

- **依賴元件改變啟動方式時,文件所寫之「會一直等待」要重新實測(2026-12-31)**:wsemi 於啟動後關閉子行程之標準輸入後,ffmpeg 不再停在「是否覆寫」,而是視為不覆寫並以離開碼 0 結束,原先的懸置變成沒有訊息的「成功」.凡以「子行程會停住」為前提之說明或判斷,升級依賴後以真的執行檔跑一次.探測之判準取檔案有無被寫入,不取訊息:只看訊息者看不到這一種.
- **分割壓縮檔的三層雜湊**:清單項為 `parts`(各分割)＋`assembled`(組合後 zip)＋`extract`(解出之 `ffmpeg.exe`).本套件之 zip 為「存放」不壓縮(組合後 122,687,642 位元組,解出 122,687,488 位元組),所以 wsemi 取得一次(下載 5 分割→雜湊→組合→雜湊→`tar.exe` 解壓→雜湊→原子移入)在本機鏡像上約 1.2 秒,不必擔心測試耗時;第二次命中快取只重新雜湊 122 MB 約 0.2 秒.
- **`toolg/genBinManifest.mjs` 自行組合與解壓**:範本要求手備 `fpMember`(本機解出之成員),本套件改成工具自己依序組合各分割、以 `<SystemRoot>\System32\tar.exe`(bsdtar)解出成員至 `./tmp/genBinManifest/`、算完即刪,更新 `bin/` 後只要重跑 `node toolg/genBinManifest.mjs --commit <提交>`.**Git Bash 內之 `tar` 是 GNU tar,不支援 zip,必須用 System32 之 tar.exe**(wsemi 執行期亦如此).`git diff <commit> -- bin` 守門仍在,提交與工作樹不符即拒絕寫清單.
- **釘選提交與位元組**:主控先提交 `bin/` 之 5 個分割與 `.gitattributes`(`bin/** binary`),提交 `5b4a261bac98f2beaf1f18ae63b6e17ee96c8673`;本機 `src/ffmpeg.exe`(未追蹤,舊版組合之產物)之 sha256 `019209cd…` 與由 `bin/` 分割解出者相同,可用來交叉驗證.
- **UMD 主檔不可改為具名匯出**:`main` 為 `dist/w-ffmpeg.umd.js`(rollup UMD,`module.exports = 函數`).為了匯出 `ensureBins()` 若加具名 `export { ensureBins }`,`require('w-ffmpeg')` 之既有用法即壞.作法:`src/ensureBins.mjs` 預設匯出,並於函數上掛 `WFfmpeg.ensureBins`(測試以 `import * as ns` 斷言只有 `default`).
- **UMD 內之 `import.meta.url`**:rollup 於 UMD 輸出換為 `pathToFileURL(__filename)`,`dist/` 與 `src/` 同為套件根之下一層故套件根判定正確.驗證法(不動 repo 之 `dist/`):以 `toolg/gDistRollup.mjs` 之內容、僅把 `fdTar` 換成 `./tmp/.../dist`,另組只含 `dist/*.umd.js` 與 `bin/manifest.json` 之假套件,離線無快取時看缺檔錯誤之應放路徑是否為 `<假套件>/bin-cache/…`,再以本地鏡像實跑 `ffmpeg -version`.須把 `url`、`crypto`、`stream`、`stream/promises` 列入 external 與 globals(測試以文字比對守住).
- **WFfmpeg 之 reject 型態**:既有為字串(輸入檢核、`can not find ffmpeg.exe`),故取不到執行檔時以 `` `[${code}] ${message}` `` 字串 reject;`ensureBins()`、`autoDownloadFiles()` 為帶 `code` 之 Error.下游 w-dwload-dlp 以 `${err}` 串入訊息,字串與 Error 皆可.
- **測試之外網與落點**:`WFfmpeg.test.mjs` 原直接用 `src/ffmpeg.exe`(舊版組合之產物,未追蹤,他機沒有),改為 `before` 設 `W_BIN_CACHE`、`W_BIN_MIRROR`(本地資料夾,結構 `<鏡像>/w-ffmpeg/<分割sha256>/ffmpeg.zip.00N`)、`W_BIN_OFFLINE=1`,並攔截全域 `fetch`,`after` 還原.
- **無法注入 `fetch` 之入口**:`WFfmpeg()`、`autoDownloadFiles()` 以攔截全域 `fetch` 並斷言未被呼叫;另放一個對照案(不離線、不注入 fetch,攔截必須記錄到對 `raw.githubusercontent.com/.../bin/ffmpeg.zip.001` 之呼叫),證明攔截本身有效,否則「未被呼叫」可能只是攔截失靈.
- **`npm pack --dry-run` 與平行測試**:mocha `--parallel` 時他檔於 `test/_tmp/` 放之 122 MB 副本會被打包而使 T1 偶發失敗,故 `.npmignore` 有 `/test/_tmp/`;T1 先放誘餌 `test/_tmp/binManifest/probe.exe` 與 `bin-cache/__decoy__/probe.exe`,缺 `/test/_tmp/` 或 `/bin-cache/` 規則時確定性變紅(變異驗證 U03、U04 證實).
- **npm 包檢查不得斷言開發檔不在包內(2026-11-02)**:dspec〈自有套件之npm發布範圍〉原則 1 後 `sgud/`、`docs/`、`test/`、`toolg/` 皆隨包,舊斷言「`sgud/` 不得入包」因此在全庫連動時轉紅;改為只擋外部執行檔/壓縮檔、`bin/` 除清單、`CLAUDE*.md`、`tmp/`、`test/_tmp/`、`.env`,並反向斷言 `sgud/state/state.md`、`test/tools/*` 隨包.`.npmignore` 一有就不再讀 `.gitignore`,故首段須完整抄 `.gitignore`(含 `test/_tmp`、`/bin-cache/`),其後才加第 1 條排除項.變異可在原樹內暫改 `.npmignore`/放假檔後立即還原(單一協調腳本 try/finally,結束比對位元組),打包檢查只跑 `--grep "npm publish scope"` 兩案,免去 122 MB 的 git show.
- **變異驗證用副本樹**:`./tmp/<名>/mut/work/` 以硬連結帶入大檔(變異大檔時先解除連結再寫新檔,不動原檔),`GIT_DIR` 指向 repo 之 `.git` 使副本樹內 `git show <commit>:<path>` 可讀,`NODE_OPTIONS=--import netGuard.mjs` 阻擋非 127.0.0.1 之 `fetch`(殷鑑:變異後之碼可能直連真網路).`mocha --bail` 縮短被抓之變異耗時.
- **npm 12 `npm i` 副作用**:`npm i wsemi@1.9.27` 補 `package.json` 檔尾換行、把鎖檔 root 之 version 同步為 package.json(1.0.28);移除 `postinstall` 後鎖檔 root 之 `hasInstallScript` 須手動移除.
- **等測試鎖**:`quiet-run --lock` 於他套件持鎖時要等很久(本輪持鎖者為 wsemi 之 load trial 迴圈);等鎖期間做不影響該次測試之文件、驗證腳本與 UMD 探測,不改動 `src/`、`test/`.多個 `--lock` 指令排隊會依序執行;把需要同一次持鎖的多階段(修前紅、變異)寫成單一協調腳本(`runStages.mjs`)可減少重複排隊.
