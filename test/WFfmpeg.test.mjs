import fs from 'fs'
import path from 'path'
import assert from 'assert/strict'
import cp from 'child_process'
import WFfmpeg from '../src/WFfmpeg.mjs'
import localBins from './tools/localBins.mjs'


function isWindows() {
    return process.platform === 'win32'
}


//MSG_EXISTS, 輸出檔已存在而未給-y與-n時之固定訊息(規則帳本R-EXISTS-01)
let MSG_EXISTS = 'the output file already exists and was not written: give -y to overwrite it, or -n to keep it'


//本案於任何作業系統皆執行(以替身改作業系統之判定)
describe('WFfmpeg on a system other than Windows', function() {

    //暫存夾於執行前後皆清除: 本案失敗時會留下快取夾, 不清則下次執行亦失敗
    let fdt = path.resolve('./test/_tmp/WFfmpeg-other')
    let clear = () => fs.rmSync(fdt, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    before(clear)
    after(clear)

    it('should reject with a fixed message without obtaining nor starting ffmpeg.exe', async function() {
        let fdCache = path.join(fdt, 'cache')
        let ori = Object.getOwnPropertyDescriptor(process, 'platform')
        let envBak = process.env.W_BIN_CACHE
        let spawnBak = cp.spawn
        let fetchBak = globalThis.fetch
        let calls = []
        process.env.W_BIN_CACHE = fdCache
        cp.spawn = () => {
            calls.push('spawn')
            throw new Error('should not start')
        }
        globalThis.fetch = () => {
            calls.push('fetch')
            throw new Error('should not fetch')
        }
        let err = null
        try {
            Object.defineProperty(process, 'platform', { ...ori, value: 'linux' })
            err = await WFfmpeg(['-version']).then(() => 'resolved', (e) => e)
        }
        finally {
            Object.defineProperty(process, 'platform', ori)
            globalThis.fetch = fetchBak
            cp.spawn = spawnBak
            if (envBak === undefined) {
                delete process.env.W_BIN_CACHE
            }
            else {
                process.env.W_BIN_CACHE = envBak
            }
        }
        assert.equal(err, 'operating system is not windows')
        assert.deepEqual(calls, [])
        assert.equal(fs.existsSync(fdCache), false)
    })

})


//ffmpeg.exe只能於Windows執行, 其他作業系統時下列各案為pending
describe('WFfmpeg (pending on other systems: ffmpeg.exe only runs on Windows)', function() {
    this.timeout(180000)

    let bins = localBins('WFfmpeg')
    let { fdt } = bins
    let fpIn = './test/aigen.mp4'

    //spawnBak, spawned, 記錄子行程啟動之程式路徑(execProcess以cp.spawn啟動), 用以確認所執行者為ensureBins所回傳之快取檔而非src/之舊路徑檔
    let spawnBak = null
    let spawned = []

    before(function() {
        if (!isWindows()) {
            this.skip()
        }
        bins.setup()
        spawnBak = cp.spawn
        cp.spawn = (prog, ...rest) => {
            spawned.push(String(prog))
            return spawnBak(prog, ...rest)
        }
    })

    after(function() {
        if (spawnBak !== null) {
            cp.spawn = spawnBak
        }
        bins.teardown()
    })

    async function test() {

        //fpOut, 提取出的音訊檔
        let fpOut = './test/aigen.mp3'

        //args, 自aigen.mp4提取音訊輸出為aigen.mp3 (-y覆蓋既有檔, -vn去除視訊軌)
        let args = ['-y', '-i', fpIn, '-vn', fpOut]

        //WFfmpeg, 執行成功時resolve(不拋錯); ffmpeg非0結束碼時execProcess會reject致此處拋出使測試失敗
        await WFfmpeg(args)

        //bExist, 輸出檔是否存在
        let bExist = fs.existsSync(fpOut)

        //len, 輸出檔大小
        let len = bExist ? fs.statSync(fpOut).size : 0

        //head, 讀檔頭前3碼判斷是否為mp3 (libmp3lame預設輸出ID3v2標頭, 起始為'ID3')
        let head = bExist ? fs.readFileSync(fpOut).slice(0, 3).toString('latin1') : ''

        //unlinkSync, 清除測試產出
        if (bExist) {
            fs.unlinkSync(fpOut)
        }

        return { bExist, len, head }
    }

    it('extract audio from mp4 to mp3', async function() {
        let { bExist, len, head } = await test()

        //驗1: 提取出的mp3檔確實存在
        assert.equal(bExist, true)

        //驗2: 提取出的mp3檔非空
        assert.equal(len > 0, true)

        //驗3: 提取出的檔確實是mp3 (ID3標頭), 而非垃圾內容
        assert.equal(head, 'ID3')

        //驗4: 未連網, 且所用之ffmpeg.exe為快取夾內經清單校驗之檔
        assert.deepEqual(bins.netCalls, [])
        let fpCache = bins.fpCacheOf()
        assert.equal(fs.existsSync(fpCache), true)
        let norm = (p) => path.resolve(p).toLowerCase()
        assert.equal(spawned.some((v) => norm(v) === norm(fpCache)), true, `spawned: ${spawned.join(' | ')}`) //啟動的是快取檔
        assert.equal(spawned.some((v) => norm(v) === norm('./src/ffmpeg.exe')), false) //不是src/之舊路徑檔
    })

    //runOnExisting, 對已存在之輸出檔執行, 回傳落定結果與檔案內容是否仍為原內容; timeout只作防懸置, 落定須早於5秒
    let nOut = 0
    //  cmd為true者改以命令列字串執行(mode為exec), 不自動加-nostdin
    let runOnExisting = async (head, { name = 'out.mp3', exist = true, cmd = false } = {}) => {
        nOut += 1
        let fpOut = path.join(fdt, `${nOut}-${name}`)
        if (exist) {
            fs.writeFileSync(fpOut, 'OLD')
        }
        let t = Date.now()
        let args = [...head, '-i', fpIn, '-vn', fpOut]
        let r = await WFfmpeg(cmd ? args.map((v) => `"${v}"`).join(' ') : args, { timeout: 20000, mode: cmd ? 'exec' : 'spawn' })
            .then((v) => ({ state: 'resolve', msg: v }), (v) => ({ state: 'reject', msg: v }))
        let ms = Date.now() - t
        assert.equal(ms < 5000, true, `${ms} ms`)
        let c = fs.existsSync(fpOut) ? fs.readFileSync(fpOut) : Buffer.alloc(0)
        return { ...r, written: c.subarray(0, 3).toString('latin1') === 'ID3', kept: c.toString('latin1') === 'OLD' }
    }

    it('should settle within 5 seconds when the output file exists: reject without -y and -n, overwrite with -y, keep with -n (R-EXISTS-01)', async function() {

        //未給-y與-n: 以固定訊息reject(不含路徑), 既有檔不變
        let r = await runOnExisting([], { name: `out 'a' 檔.mp3` })
        assert.deepEqual(r, { state: 'reject', msg: MSG_EXISTS, written: false, kept: true })

        //給-y: 覆寫
        r = await runOnExisting(['-y'])
        assert.deepEqual([r.state, r.written, r.kept], ['resolve', true, false])

        //給-n: 保留, 維持resolve
        r = await runOnExisting(['-n'])
        assert.deepEqual([r.state, r.written, r.kept], ['resolve', false, true])
        assert.equal(r.msg.includes('already exists. Exiting.'), true)

    })

    it('should tell that nothing was written at any loglevel, including quiet and panic that suppress the message (R-EXISTS-01)', async function() {
        for (let level of ['quiet', 'panic', 'fatal', 'error', 'level+error', 'verbose']) {
            let r = await runOnExisting(['-v', level])
            assert.deepEqual(r, { state: 'reject', msg: MSG_EXISTS, written: false, kept: true }, level)
        }

        //quiet而有寫檔者照常resolve(對照): 輸出檔原不存在, 或已給-y; 給-n者保留而resolve
        let r = await runOnExisting(['-v', 'quiet'], { exist: false })
        assert.deepEqual(r, { state: 'resolve', msg: '', written: true, kept: false })
        r = await runOnExisting(['-v', 'quiet', '-y'])
        assert.deepEqual(r, { state: 'resolve', msg: '', written: true, kept: false })
        r = await runOnExisting(['-v', 'quiet', '-n'])
        assert.deepEqual(r, { state: 'resolve', msg: '', written: false, kept: true })
    })

    it('should tell that nothing was written when ffmpeg is allowed to ask: a command line without -nostdin, and an array with -stdin (R-EXISTS-01)', async function() {
        for (let level of ['quiet', 'panic', 'fatal', 'level+error', 'verbose']) {
            for (let [head, opt] of [[['-v', level], { cmd: true }], [['-stdin', '-v', level], {}]]) {
                let r = await runOnExisting(head, opt)
                assert.deepEqual(r, { state: 'reject', msg: MSG_EXISTS, written: false, kept: true }, `${level} ${head[0]}`)
            }
        }

        //對照: 輸出檔原不存在者, 與給-y、-n者
        for (let [head, opt, expected] of [
            [[], { exist: false }, ['resolve', true, false]],
            [['-y'], {}, ['resolve', true, false]],
            [['-n'], {}, ['resolve', false, true]],
        ]) {
            let r = await runOnExisting(head, { cmd: true, ...opt })
            assert.deepEqual([r.state, r.written, r.kept], expected, head.join(' '))
        }
    })

    it('should take a string as one argument, and as a command line only with mode exec (R-INPUT-01)', async function() {
        let msg = await WFfmpeg('-version')
        assert.equal(msg.startsWith('ffmpeg version '), true, msg.slice(0, 80))
        msg = await WFfmpeg('-hide_banner -version', { mode: 'exec' })
        assert.equal(msg.startsWith('ffmpeg version '), true, msg.slice(0, 80))
    })

    it('should use the timeout given at the time of the call (R-INPUT-01)', async function() {

        //以實時速率產生30秒之靜音, 只有逾時才會提早結束
        let args = ['-v', 'error', '-re', '-f', 'lavfi', '-i', 'anullsrc', '-t', '30', '-f', 'null', '-']

        //呼叫後刪除或改大timeout, 仍依呼叫當下之值逾時
        for (let change of [
            (o) => {
                delete o.timeout
            },
            (o) => {
                o.timeout = 60000
            },
        ]) {
            let opt = { timeout: 300 }
            let p = WFfmpeg(args, opt)
            change(opt)
            let err = await p.then(() => 'resolved', (e) => e)
            assert.equal(err.startsWith('timeout[300ms]:'), true, err)
        }

        //呼叫後才加上之timeout不採用
        let opt = {}
        let p = WFfmpeg(['-re', '-f', 'lavfi', '-i', 'anullsrc', '-t', '1', '-f', 'null', '-'], opt)
        opt.timeout = 1
        await p

    })

})
