//子行程: 於甲夾呼叫WFfmpeg後立即切換工作目錄至乙夾(工作目錄為行程層級之狀態, 不在測試行程內切換); ffmpeg.exe依繼承之W_BIN_*取得
//用法: node lateChdirChild.mjs <甲夾> <乙夾> <args之JSON> <opt之JSON>; 結果以JSON印於標準輸出
//args之JSON為"ensureBins"者改呼叫WFfmpeg.ensureBins(opt)
import WFfmpeg from '../../src/WFfmpeg.mjs'


let [fdA, fdB, jArgs, jOpt] = process.argv.slice(2)


process.chdir(fdA)
let args = JSON.parse(jArgs)
let opt = JSON.parse(jOpt)
let pm = args === 'ensureBins' ? WFfmpeg.ensureBins(opt).then((v) => v['ffmpeg.exe']) : WFfmpeg(args, opt).then(() => true)
process.chdir(fdB) //呼叫後立即切換, 其間沒有任何等待
let r = await pm.then((v) => ({ ok: v }), (err) => ({ err: String(err) }))
process.stdout.write(JSON.stringify(r))
