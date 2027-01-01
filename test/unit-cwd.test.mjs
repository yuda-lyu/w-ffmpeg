//工作目錄於呼叫當下定案(帳本R-CWD-01): args內之相對路徑依呼叫當下之工作目錄, 其後切換工作目錄不影響; 以真的ffmpeg.exe驗
import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import cp from 'child_process'
import crypto from 'crypto'
import { fileURLToPath } from 'url'
import WFfmpeg from '../src/WFfmpeg.mjs'
import localBins from './tools/localBins.mjs'


let MSG_EXISTS = 'the output file already exists and was not written: give -y to overwrite it, or -n to keep it'


describe('unit-cwd (pending on other systems: WFfmpeg only runs on Windows)', function() {
    this.timeout(180000)

    let bins = localBins('unit-cwd')
    let child = path.join(path.dirname(fileURLToPath(import.meta.url)), 'tools', 'lateChdirChild.mjs')
    let fdc = path.join(bins.fdt, 'case')

    //wav, 由ffmpeg.exe產生之正弦波, 秒數不同者大小不同, 由輸出大小可知讀到何者
    let wav = (fp, dur) => WFfmpeg(['-y', '-f', 'lavfi', '-i', `sine=frequency=440:duration=${dur}`, fp])
    let SIZE_A = 0
    let SIZE_B = 0

    before(async function() {
        if (process.platform !== 'win32') {
            this.skip()
        }
        bins.setup()
        fs.mkdirSync(fdc, { recursive: true })
        await wav(path.join(fdc, 'a.wav'), 0.1)
        await wav(path.join(fdc, 'b.wav'), 0.5)
        SIZE_A = fs.statSync(path.join(fdc, 'a.wav')).size
        SIZE_B = fs.statSync(path.join(fdc, 'b.wav')).size
        assert.ok(SIZE_A * 3 < SIZE_B)
    })

    after(function() {
        bins.teardown()
    })

    //snapshot, 夾內各項目之相對路徑、大小、修改時間與內容雜湊
    let snapshot = (fd) => fs.readdirSync(fd, { recursive: true }).sort().map((name) => {
        let s = fs.statSync(path.join(fd, name))
        if (!s.isFile()) {
            return `${name}/`
        }
        return `${name} ${s.size} ${s.mtimeMs} ${crypto.createHash('sha256').update(fs.readFileSync(path.join(fd, name))).digest('hex')}`
    })

    //prepare, 甲夾放短音訊之in.wav, 乙夾放長音訊之in.wav與同名之out.wav; 兩夾皆有sub/
    let prepare = (name) => {
        let A = path.join(fdc, name, 'A')
        let B = path.join(fdc, name, 'B')
        for (let [fd, src] of [[A, 'a.wav'], [B, 'b.wav']]) {
            fs.mkdirSync(path.join(fd, 'sub'), { recursive: true })
            fs.copyFileSync(path.join(fdc, src), path.join(fd, 'in.wav'))
            fs.copyFileSync(path.join(fdc, src), path.join(fd, 'sub', 'in.wav'))
        }
        fs.writeFileSync(path.join(B, 'out.wav'), 'VICTIM')
        fs.writeFileSync(path.join(B, 'sub', 'out.wav'), 'VICTIM')
        return { A, B }
    }

    //run, 於子行程呼叫後立即切換工作目錄
    let run = (A, B, args, opt) => {
        let r = cp.spawnSync(process.execPath, [child, A, B, JSON.stringify(args), JSON.stringify(opt)], { encoding: 'utf8', timeout: 120000, windowsHide: true })
        assert.equal(r.status, 0, r.stderr)
        return JSON.parse(r.stdout)
    }

    ;[
        ['陣列', () => ['-y', '-i', 'in.wav', 'out.wav'], {}, 'out.wav'],
        ['陣列, mode為execFile', () => ['-y', '-i', 'in.wav', 'out.wav'], { mode: 'execFile' }, 'out.wav'],
        ['命令列, mode為exec', () => '-y -i in.wav out.wav', { mode: 'exec' }, 'out.wav'],
        ['opt.cwd為相對路徑', () => ['-y', '-i', 'in.wav', 'out.wav'], { cwd: 'sub' }, 'sub/out.wav'],
        ['opt.cwd為絕對路徑', (A) => ['-y', '-i', 'in.wav', 'out.wav'], 'sub-abs', 'sub/out.wav'],
        ['args為絕對路徑', (A) => ['-y', '-i', path.join(A, 'in.wav'), path.join(A, 'out.wav')], {}, 'out.wav'],
    ].forEach(([name, mkArgs, opt, out], i) => {
        it(`${name}: 呼叫後立即切換工作目錄, 仍於呼叫當下定案之夾讀寫, 另一夾之項目不變`, function() {
            let { A, B } = prepare(`c${i}`)
            let before_ = snapshot(B)

            let r = run(A, B, mkArgs(A), opt === 'sub-abs' ? { cwd: path.join(A, 'sub') } : opt)

            assert.deepEqual(r, { ok: true })
            assert.deepEqual(snapshot(B), before_)
            assert.equal(fs.statSync(path.join(A, out)).size, SIZE_A)
        })
    })

    //末個引數之識別以子行程之工作目錄解析: loglevel為quiet時沒有任何訊息, 只能由輸出檔未變判定
    for (let [name, opt, out] of [['呼叫當下之工作目錄', {}, 'out.wav'], ['opt.cwd', { cwd: 'sub' }, 'sub/out.wav']]) {
        it(`輸出檔已存在於${name}而未給-y與-n(loglevel為quiet): 以固定訊息拒絕, 兩夾不變`, function() {
            let { A, B } = prepare(`exists-${name === 'opt.cwd' ? 'opt' : 'call'}`)
            fs.writeFileSync(path.join(A, out), 'KEEP')
            fs.rmSync(path.join(B, 'out.wav'))
            fs.rmSync(path.join(B, 'sub', 'out.wav'))
            let beforeA = snapshot(A)
            let beforeB = snapshot(B)

            let r = run(A, B, ['-i', 'in.wav', '-loglevel', 'quiet', 'out.wav'], opt)

            assert.deepEqual(r, { err: MSG_EXISTS })
            assert.deepEqual(snapshot(A), beforeA)
            assert.deepEqual(snapshot(B), beforeB)
        })
    }

    //ensureBins之路徑參數由wsemi之fsEnsureBins於呼叫當下轉為絕對路徑, 此案釘住之
    it('ensureBins之相對cacheDir與mirror: 呼叫後立即切換工作目錄, 仍讀寫呼叫當下之夾', function() {
        let { A, B } = prepare('ensure')
        fs.cpSync(path.join(bins.fdt, 'mirror'), path.join(A, 'm'), { recursive: true })
        let before_ = snapshot(B)

        let r = run(A, B, 'ensureBins', { cacheDir: 'c', mirror: 'm' })

        let sha = path.basename(path.dirname(bins.fpCacheOf()))
        assert.deepEqual(r, { ok: path.join(A, 'c', sha, 'ffmpeg.exe') }) //給opt.cacheDir者版面為<cacheDir>/<sha256>/<name>, 無套件名一層
        assert.deepEqual(snapshot(B), before_)
    })

    it('opt.cwd不存在: reject固定訊息, 不寫任何項目', async function() {
        let { A } = prepare('no-cwd')
        let before_ = snapshot(A)
        let r = await WFfmpeg(['-y', '-i', path.join(A, 'in.wav'), path.join(A, 'out.wav')], { cwd: path.join(A, 'none') }).then(() => 'resolve', (err) => err)
        assert.equal(r, 'spawn[ENOENT]:\ninvalid cwd: must be an existing folder')
        assert.deepEqual(snapshot(A), before_)
    })

})
