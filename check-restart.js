// Test local Windows après "node package-win.mjs --test", sans publier de version.
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const assert=require('node:assert/strict')
const {execFileSync,spawn}=require('node:child_process')
const {createHash}=require('node:crypto')
const {setTimeout:wait}=require('node:timers/promises')
const {version}=require('./package.json')
const migration=process.argv.includes('--migration')
const product=migration?'Alt Steam':'Umbra'
const archive=path.resolve('release/test/'+product.replace(' ','-')+'-'+version+'-Windows-x64.zip')
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'Alt Steam relance-'))
const root=path.join(temp,product)
const dir=path.join(root,'resources','app')
const profile=path.join(temp,'profiles','Alt Steam')
const result=path.join(temp,'visible')

async function check(){
  fs.mkdirSync(profile,{recursive:true})
  execFileSync('tar.exe',['-xf',archive,'-C',temp],{windowsHide:true})
  const stage=fs.mkdtempSync(path.join(root,'.alt-update-'))
  const zip=path.join(stage,'update.zip')
  const main=path.join(dir,'index.js')
  const source=fs.readFileSync(main,'utf8')
  const prefix="require('electron').app.setPath('appData',"+JSON.stringify(path.dirname(profile))+")\n"
  const start='  await main.loadFile(\'index.html\')'
  assert.ok(source.includes(start))
  const instrumented=prefix+source.replace(start,start+`
    setTimeout(async()=>{
      const saved=await main.webContents.executeJavaScript('[localStorage.stars,localStorage.neon,localStorage.compactNav,localStorage.hideFriendFilter]')
      fs.writeFileSync(${JSON.stringify(result)},JSON.stringify({
        saved,product:app.getName(),profile:app.getPath('userData'),
        visible:main.isVisible(),minimized:main.isMinimized(),version:app.getVersion(),
        updated:process.argv.includes('--updated')
      }))
      setTimeout(()=>app.quit(),1500)
    },1200)
  `)
  fs.writeFileSync(main,instrumented)
  execFileSync('tar.exe',['-a','-cf',zip,'-C',temp,product+'/'+product+'.exe',product+'/resources'],{windowsHide:true})
  const digest='sha256:'+createHash('sha256').update(fs.readFileSync(zip)).digest('hex')
  // Seule la copie temporaire remplace le téléchargement GitHub par le ZIP local.
  const helper=path.join(dir,'install-update.ps1')
  if(migration){
    for(const file of ['updates.js','install-update.ps1','index.js','package.json','index.html','ui.js','settings.js']){
      fs.writeFileSync(path.join(dir,file),execFileSync('git',['show','v1.0.7:'+file]))
    }
  }
  const observed=path.join(temp,'notice')
  fs.writeFileSync(helper,fs.readFileSync(helper,'utf8')
    .replace('$state.Visible = $true',`
        $logo = $window.FindName('Logo').Source
        $state.Visible = $logo.PixelWidth -eq 256 -and $logo.PixelHeight -eq 256
        $frame = [Windows.Media.Imaging.RenderTargetBitmap]::new(380,128,96,96,[Windows.Media.PixelFormats]::Pbgra32)
        $frame.Render($window.Content)
        $encoder = [Windows.Media.Imaging.PngBitmapEncoder]::new()
        $encoder.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($frame))
        $file = [IO.File]::Create([IO.Path]::Combine($folder,'restart-preview.png'))
        try { $encoder.Save($file) } finally { $file.Dispose() }
    `)
    .replace('try { Show-RestartNotice } catch {}',`try { Show-RestartNotice } catch {}
    if ($notice.Visible) { [IO.File]::WriteAllText([IO.Path]::Combine($root,'..','notice'),'shown') }`)
    .replace('$ui.Dispose()',`[IO.File]::AppendAllText([IO.Path]::Combine($root,'..','notice'),'-closed')
        $ui.Dispose()`))
  fs.appendFileSync(path.join(dir,'updates.js'),'\nmodule.exports.prepare=prepare\n')
  const before=fs.readFileSync(main,'utf8')
  const saved=['["42"]','#09a92e','1','1']
  const seed='[localStorage.stars,localStorage.neon,localStorage.compactNav,localStorage.hideFriendFilter]='+JSON.stringify(saved)
  const legacy=migration?"require('electron').app.setPath('userData',"+JSON.stringify(profile)+");require('electron').app.setPath('sessionData',"+JSON.stringify(profile)+")\n":''
  fs.writeFileSync(main,prefix+legacy+before.replace(start,start+`
    await main.webContents.executeJavaScript(${JSON.stringify(seed)})
    if(process.argv.includes('--update-failed'))return app.exit(1)
    await updates.prepare(${JSON.stringify(stage)},${JSON.stringify({version,digest})})
    return app.quit()
  `))
  const child=spawn(path.join(root,product+'.exe'),[],{cwd:root,windowsHide:true,stdio:'ignore'})
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Arrêt du client trop long')),45000)
    child.once('error',reject)
    child.once('exit',code=>{clearTimeout(timer);code===0?resolve():reject(Error('Code '+code))})
  })
  for(let i=0;i<200&&(!fs.existsSync(result)||fs.existsSync(stage));i++)await wait(250)
  assert.ok(fs.existsSync(result),'Aucune fenêtre de la nouvelle version')
  const status=JSON.parse(fs.readFileSync(result,'utf8'))
  console.log(status)
  assert.deepEqual(status,{saved,product:'Umbra',profile,visible:true,minimized:false,version,updated:true})
  assert.ok(!fs.existsSync(stage),'Nettoyage incomplet')
  assert.equal(fs.readFileSync(observed,'utf8'),'shown-closed')
  fs.copyFileSync(path.join(dir,'restart-preview.png'),path.join(path.dirname(archive),migration?'legacy-restart-preview.png':'restart-preview.png'))
  await wait(2400)
  fs.rmSync(temp,{recursive:true,force:true,maxRetries:5})
}
check().catch(error=>{console.error(error,temp);process.exitCode=1})
