import fs from 'fs'
import process from 'process'
import get from 'lodash-es/get.js'
import isearr from 'wsemi/src/isearr.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import execProcess from 'wsemi/src/execProcess.mjs'
import ensureBins from './ensureBins.mjs'


//fnExe, ffmpeg執行檔名稱
let fnExe = 'ffmpeg.exe'


//MODES, opt.mode之可用值(同execProcess), 首個為預設
let MODES = ['spawn', 'exec', 'execFile']


//MSG_ARGS, MSG_ARGS_NUL, MSG_ARGS_SPACE, args無效時reject之固定訊息(輸入參數之檢測機制V19、V20: 不含輸入值)
let MSG_ARGS = 'invalid args: must be a non-empty array or a non-empty string'
let MSG_ARGS_NUL = 'invalid args: must not contain a NUL character'
let MSG_ARGS_SPACE = `invalid args: must be an array with one element per argument, or be given with opt.mode 'exec' when it is a string containing whitespace`


//MSG_EXISTS, 輸出檔已存在而ffmpeg未寫入時reject之固定訊息(不含路徑)
let MSG_EXISTS = 'the output file already exists and was not written: give -y to overwrite it, or -n to keep it'


function isWindows() {
    return process.platform === 'win32'
}


//isLengthOk, 已讀得之args.length(n)可否作為走訪之長度: 須為合法之陣列長度(0~2^32-1之整數), 且不小於自有可列舉索引鍵所示(判準同wsemi execProcess)
//真陣列恆成立, 不成立者為代理物件回報不實之length(少報會少傳引數); 只比對既有之鍵, 不依n走訪
function isLengthOk(args, n) {
    let nMax = 4294967295
    if (!Number.isInteger(n) || n < 0 || n > nMax) {
        return false
    }
    return !Object.keys(args).some((k) => Number(k) >= n && Number(k) < nMax && /^(?:0|[1-9]\d*)$/.test(k))
}


//readArgs, 檢測args並取副本, 回傳{ msg, args }: msg為空字串代表有效, 此時args為副本(陣列之各元素皆為字串)或原字串; length與每個元素只讀一次, 檢測之值即使用之值
//字串不經拆解: spawn與execFile不經shell, 整個字串會成為一個引數, 故含空白者須明給mode為exec
//陣列之元素含換行者, 命令直譯器無法於引數內表示, 故mode為exec時不收
function readArgs(args, mode) {
    if (typeof args === 'string' && args !== '') {
        if (args.includes('\0')) {
            return { msg: MSG_ARGS_NUL }
        }
        if (mode !== 'exec' && /\s/.test(args)) {
            return { msg: MSG_ARGS_SPACE }
        }
        return { msg: '', args }
    }
    let list = []
    try {
        if (!Array.isArray(args)) {
            return { msg: MSG_ARGS }
        }
        let n = args.length
        if (!isLengthOk(args, n)) {
            return { msg: MSG_ARGS }
        }
        for (let i = 0; i < n; i++) {
            let v = args[i]
            if (typeof v === 'number' && Number.isFinite(v)) {
                v = String(v)
            }
            if (typeof v !== 'string') {
                return { msg: `invalid args[${i}]: must be a string or a valid number` }
            }
            if (v.includes('\0')) {
                return { msg: `invalid args[${i}]: must not contain a NUL character` }
            }
            if (mode === 'exec' && /[\r\n]/.test(v)) {
                return { msg: `invalid args[${i}]: must not contain a line break in exec mode` }
            }
            list.push(v)
        }
    }
    catch (err) {
        return { msg: MSG_ARGS } //length或元素讀取拋錯(已撤銷之Proxy、存取器)
    }
    if (list.length === 0) {
        return { msg: MSG_ARGS }
    }
    return { msg: '', args: list }
}


//splitCmd, 把自組之命令列拆成各引數, 只供判定有無某旗標: 雙引號內之空白不分隔, 引號不計入引數; 引號前之反斜線每兩個為一個, 餘一個者該引號為字元本身
//引號不成對者, 自該引號至結尾皆屬同一引數(與程式實際收到者相同); 不處理命令直譯器之解讀(^、%名稱%、&等)
function splitCmd(cmd) {
    let args = []
    let arg = null //null代表目前不在任何引數內
    let bQuote = false
    for (let [text, slashes] of cmd.matchAll(/(\\*)"|\\+|\s|[^\\"\s]+/g)) {
        if (slashes !== undefined) { //引號與其前之反斜線
            arg = `${arg ?? ''}${'\\'.repeat(Math.floor(slashes.length / 2))}`
            if (slashes.length % 2 === 1) {
                arg += '"'
            }
            else {
                bQuote = !bQuote
            }
        }
        else if (bQuote || !/\s/.test(text)) {
            arg = `${arg ?? ''}${text}`
        }
        else if (arg !== null) { //引號外之空白, 前一引數結束
            args.push(arg)
            arg = null
        }
    }
    if (arg !== null) {
        args.push(arg)
    }
    return args
}


//hasExistsMsg, ffmpeg之輸出是否含「輸出檔已存在而未寫入」之訊息, 此時離開碼為0; 有兩種, loglevel帶level旗標時另有[fatal]:
//  不詢問者(有-nostdin)自成一列: File '…' already exists. Exiting.
//  詢問者(沒有-nostdin): File '…' already exists. Overwrite? [y/N] 之後接 Not overwriting - exiting; loglevel為quiet、panic時只有問句而沒有其後之文字
//    子程序之stdin於啟動後即關閉, 故一律得不到回答而不寫檔; 命令列自行導入標準輸入而回答y者, 其後為其他文字, 不算
//其後可能還有其他列, 故不限末列
function hasExistsMsg(msg) {
    return /^(?:\[fatal\] )?File '.*' already exists\. (?:Exiting\.$|Overwrite\? \[y\/N\] (?:(?:\[fatal\] )?Not overwriting - exiting$|(?![\s\S])))/m.test(msg)
}


//fileStamp, 檔案之識別(大小、修改時間), 不存在或非檔案時為空字串
function fileStamp(fp) {
    try {
        let s = fs.statSync(fp)
        return s.isFile() ? `${s.size}|${s.mtimeMs}` : ''
    }
    catch (err) {
        return ''
    }
}


//rejectOfBins, 取不到ffmpeg.exe時之字串reject內容: `[錯誤碼] 說明`
//離線缺檔(E_OFFLINE_MISSING)只寫缺哪個檔(名稱)與固定之準備說明, 不帶路徑、網址與sha256(輸入參數之檢測機制V20);
//應放之位置(cachePath、mirrorPath)與sha256、大小等在ensureBins()所拒絕之錯誤物件的err.missing[](結構欄位), 字串無此欄位故以固定說明指引呼叫ensureBins()讀取
function rejectOfBins(err) {
    let code = get(err, 'code', 'E_ENSURE_BINS')
    if (code === 'E_OFFLINE_MISSING') {
        let names = []
        let missing = get(err, 'missing', [])
        if (isearr(missing)) {
            for (let m of missing) {
                let n = get(m, 'name', '')
                if (isestr(n)) {
                    names.push(n)
                }
            }
        }
        if (names.length === 0) {
            names.push(fnExe)
        }
        return `[${code}] ${names.join(', ')}: missing from the cache and the mirror while offline; for offline preparation call ensureBins() and read err.missing[] (cachePath, mirrorPath) to get where to put it`
    }
    return `[${code}] ${get(err, 'message', String(err))}`
}


/**
 * 調用ffmpeg，傳入參數交由套件自帶的ffmpeg.exe執行，只能用於Windows作業系統
 *
 * ffmpeg.exe不含於npm包，首次調用時經ensureBins依bin/manifest.json自GitHub(釘選提交)下載切割zip分片，
 * 以SHA-256與大小校驗後組合、解壓並存於快取(預設為套件根之bin-cache/)，之後自快取取得(亦校驗)，安裝時不下載
 *
 * 離線與內網之用法(環境變數W_BIN_CACHE、W_BIN_MIRROR、W_BIN_OFFLINE)見README〈外部執行檔〉，
 * 部署前可預先調用WFfmpeg.ensureBins()取得
 *
 * ffmpeg: https://ffmpeg.org/
 *
 * 輸出檔已存在時，args未給-y(覆寫)也未給-n(保留)者以固定訊息reject，不會停下來等待回答
 *
 * args與opt皆於呼叫當下檢測並取副本，之後改動原陣列或原物件不影響本次執行；args無效時立即reject，不會取得ffmpeg.exe
 *
 * @param {Array|String} args 輸入ffmpeg參數，為非空陣列(例如['-y','-i','./input.mp4','./output.avi']，一個元素為一個參數，元素須為字串或有限數字)或非空字串；陣列不含-stdin與-nostdin者，自動於最前面加上-nostdin；opt.mode為'exec'時元素不可含換行。字串不會拆成多個參數，只有一個參數(例如'-version')時才適用；含空白之字串須給opt.mode為'exec'，視為自組之命令列而原樣執行，不自動加-nostdin。有無-y、-n、-stdin、-nostdin以整個參數判定，雙引號內之文字為該參數之一部分，不算給了旗標。loglevel為quiet或panic而有-nostdin(陣列者自動加上)時ffmpeg沒有任何輸出，只有陣列能判定輸出檔已存在而未寫入，字串者會resolve空字串，須自行給-y或-n
 * @param {Object} [opt={}] 輸入設定物件，只讀取一般物件之自有屬性，各鍵給了而無效或無法讀取時用預設，預設{}
 * @param {Function} [opt.cbStdout=null] 輸入回調stdout函數，預設null
 * @param {Function} [opt.cbStderr=null] 輸入回調stderr函數，預設null
 * @param {Number} [opt.timeout=null] 輸入逾時毫秒數，只計ffmpeg之執行時間，不含首次取得ffmpeg.exe(下載與解壓，另有自己之時限)，須大於0且不大於2147483647(約24.8天)，超出者視為無效而不限制，預設null表示不限制
 * @param {String} [opt.codeCmd] 輸入讀回程序stdout與stderr回應的解碼字串，空字串視為未給，預設由execProcess決定
 * @param {String} [opt.mode='spawn'] 輸入子程序執行模式字串，可選'spawn'、'exec'、'execFile'。'exec'經由命令直譯器執行，參數含特殊字元者請用預設之'spawn'；'exec'與'execFile'有輸出上限，stdout或stderr任一超過1MB時ffmpeg會被中止而reject，長時間轉檔請用預設之'spawn'，預設'spawn'
 * @param {Boolean} [opt.debug=false] 輸入是否於opt之timeout、codeCmd、mode無效而改用預設時輸出警告，須為true才生效，警告不含傳入之值，同一行程同一鍵只警告一次；timeout、codeCmd無法讀取(讀取時拋錯)者視為未給而不警告，mode無法讀取者亦警告，預設false
 * @param {Function} [opt.funLog=null] 輸入警告輸出函數，格式為(msg, { fn, reason, key })=>{}，僅opt.debug為true時有用，未給則用console.warn，預設null
 * @returns {Promise} 回傳Promise，resolve回傳成功訊息，reject回傳錯誤訊息(一律為字串)：args無效時為`invalid args: must …`或`invalid args[索引]: must …`；輸出檔已存在而未給-y與-n時為`the output file already exists and was not written: …`；取不到ffmpeg.exe時為`[錯誤碼] 說明`，錯誤碼如E_OFFLINE_MISSING、E_HASH_MISMATCH，離線缺檔時說明只含檔名與固定之準備說明，不帶路徑與sha256，應放之位置請呼叫WFfmpeg.ensureBins()讀其錯誤之err.missing[]之cachePath與mirrorPath；ffmpeg執行失敗時為`code[離開碼]:\n訊息`，逾時為`timeout[毫秒ms]:\n訊息`
 * @example
 * import WFfmpeg from './src/WFfmpeg.mjs'
 *
 * async function test() {
 *
 *     //args, 轉檔範例: 將input.mp4轉為output.avi (-y覆寫既有檔, 要保留既有檔改給-n)
 *     let args = ['-y', '-i', './input.mp4', './output.avi']
 *
 *     //cbStderr, ffmpeg的進度與資訊預設輸出至stderr
 *     let cbStderr = (msg) => {
 *         console.log(msg)
 *     }
 *
 *     //WFfmpeg
 *     await WFfmpeg(args, { cbStderr })
 *
 *     console.log('done')
 * }
 * test()
 *     .catch((err) => {
 *         console.log('catch', err)
 *     })
 *
 */
async function WFfmpeg(args, opt = {}) {

    //isWindows
    if (!isWindows()) {
        return Promise.reject('operating system is not windows')
    }

    //rd, opt之各鍵於呼叫當下(任何await之前)讀完, 只收一般物件之自有屬性, 讀取拋錯者視為未給(輸入參數之檢測機制V4、V11)
    let rd = getOptReader('w-ffmpeg WFfmpeg', opt, { keys: ['cbStdout', 'cbStderr', 'timeout', 'codeCmd', 'mode'] })
    let mode = rd.enum('mode', MODES[0], MODES)

    //optExec, 轉交execProcess之設定, 本處未檢測之鍵由其檢測並採用預設(V8)
    let optExec = {
        cbStdout: rd.read('cbStdout'),
        cbStderr: rd.read('cbStderr'),
        timeout: rd.read('timeout'),
        codeCmd: rd.read('codeCmd'),
        mode,
        debug: rd.debug,
        funLog: rd.funLog,
    }

    //check, 先於取得執行檔(V17: 無效輸入不觸發下載或解壓)
    let ra = readArgs(args, mode)
    if (ra.msg !== '') {
        return Promise.reject(ra.msg)
    }

    //tokens, 各引數, 供判定有無旗標; 字串於exec為命令列, 於其他模式整個為一個引數
    let isArr = Array.isArray(ra.args)
    let tokens = isArr ? ra.args : (mode === 'exec' ? splitCmd(ra.args) : [ra.args])

    //argsExec, 陣列且未指定stdin之處理方式者加上-nostdin: 子程序沒有人回答, 不使ffmpeg詢問是否覆寫
    let argsExec = ra.args
    if (isArr && !tokens.includes('-stdin') && !tokens.includes('-nostdin')) {
        argsExec = ['-nostdin', ...ra.args]
    }

    //bUndecided, 未指明輸出檔已存在時要覆寫(-y)或保留(-n)
    let bUndecided = !tokens.includes('-y') && !tokens.includes('-n')

    //fpExe, 經ensureBins取得ffmpeg.exe(快取、鏡像或GitHub, 皆依清單校驗), 取不到時維持既有之字串型態reject, 以`[錯誤碼] 說明`呈現
    let fpExe = ''
    try {
        let bins = await ensureBins({ names: fnExe })
        fpExe = bins[fnExe]
    }
    catch (err) {
        return Promise.reject(rejectOfBins(err))
    }

    //fpLast, stampLast, 末個引數(輸出檔)於執行前之識別
    let fpLast = bUndecided && isArr ? ra.args[ra.args.length - 1] : ''
    let stampLast = fileStamp(fpLast)

    //execProcess
    let msg = await execProcess(fpExe, argsExec, optExec)

    //輸出檔已存在而未給-y與-n: ffmpeg不寫檔而離開碼為0, 不可當成成功
    //  loglevel為quiet、panic時連該訊息也不輸出, 改以「沒有任何輸出, 且末個引數於執行前已是檔案而執行後不變」判定
    if (bUndecided) {
        let bSilent = msg === '' && stampLast !== '' && fileStamp(fpLast) === stampLast
        if (bSilent || hasExistsMsg(msg)) {
            return Promise.reject(MSG_EXISTS)
        }
    }

    return msg
}


//ensureBins, 部署前預先取得ffmpeg.exe, 以靜態屬性掛於主函數(主檔為default匯出, 不加具名匯出)
WFfmpeg.ensureBins = ensureBins


export default WFfmpeg
