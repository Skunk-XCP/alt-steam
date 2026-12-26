// Test local Windows après "node package-win.mjs --test", sans publier de version.
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const assert=require('node:assert/strict')
const {execFileSync,spawn}=require('node:child_process')
const {createHash}=require('node:crypto')
const {setTimeout:wait}=require('node:timers/promises')
const {version}=require('./package.json')
const archive=path.resolve('release/test/Alt-Steam-'+version+'-Windows-x64.zip')
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'Alt Steam relance-'))
const root=path.join(temp,'Alt Steam')
const dir=path.join(root,'resources','app')
const profile=path.join(temp,'profile')
const result=path.join(temp,'visible')

async function check(){
  fs.mkdirSync(profile)
  execFileSync('tar.exe',['-xf',archive,'-C',temp],{windowsHide:true})
  const stage=fs.mkdtempSync(path.join(root,'.alt-update-'))
  const zip=path.join(stage,'update.zip')
  const main=path.join(dir,'index.js')
  const source=fs.readFileSync(main,'utf8')
  const prefix="require('electron').app.setPath('userData',"+JSON.stringify(profile)+")\n"
  const start='  await main.loadFile(\'index.html\')'
  assert.ok(source.includes(start))
  const instrumented=prefix+source.replace(start,start+`
    setTimeout(()=>{
      fs.writeFileSync(${JSON.stringify(result)},JSON.stringify({
        visible:main.isVisible(),minimized:main.isMinimized(),version:app.getVersion(),
        updated:process.argv.includes('--updated')
      }))
      setTimeout(()=>app.quit(),1500)
    },1200)
  `)
  fs.writeFileSync(main,instrumented)
  execFileSync('tar.exe',['-a','-cf',zip,'-C',temp,'Alt Steam/Alt Steam.exe','Alt Steam/resources'],{windowsHide:true})
  const digest='sha256:'+createHash('sha256').update(fs.readFileSync(zip)).digest('hex')
  // Seule la copie temporaire remplace le téléchargement GitHub par le ZIP local.
  fs.appendFileSync(path.join(dir,'updates.js'),'\nmodule.exports.prepare=prepare\n')
  fs.writeFileSync(main,prefix+source.replace(start,start+`
    if(process.argv.includes('--update-failed'))return app.exit(1)
    await updates.prepare(${JSON.stringify(stage)},${JSON.stringify({version,digest})})
    return app.quit()
  `))
  const child=spawn(path.join(root,'Alt Steam.exe'),[],{cwd:root,windowsHide:true,stdio:'ignore'})
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Arrêt du client trop long')),45000)
    child.once('error',reject)
    child.once('exit',code=>{clearTimeout(timer);code===0?resolve():reject(Error('Code '+code))})
  })
  for(let i=0;i<200&&(!fs.existsSync(result)||fs.existsSync(stage));i++)await wait(250)
  assert.ok(fs.existsSync(result),'Aucune fenêtre de la nouvelle version')
  const status=JSON.parse(fs.readFileSync(result,'utf8'))
  console.log(status)
  assert.deepEqual(status,{visible:true,minimized:false,version,updated:true})
  assert.ok(!fs.existsSync(stage),'Nettoyage incomplet')
  await wait(2400)
  fs.rmSync(temp,{recursive:true,force:true,maxRetries:5})
}
check().catch(error=>{console.error(error,temp);process.exitCode=1})
