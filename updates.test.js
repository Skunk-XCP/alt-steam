const {test}=require('node:test')
const assert=require('node:assert/strict')
const {latestVersion}=require('./updates')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {execFileSync}=require('node:child_process')
const {download}=require('./updates')
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'Alt Steam test-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  return dir
}
test('Le ZIP doit correspondre à la taille et au SHA-256 publiés',async t=>{
  const dir=fixture(t)
  const data=Buffer.from('test')
  const asset={size:data.length,digest:'sha256:'+createHash('sha256').update(data).digest('hex')}
  const request=async()=>new Response(data)
  await download(asset,path.join(dir,'ok'),request)
  await assert.rejects(download(asset,path.join(dir,'bad'),async()=>new Response('xxxx')),/corrompue/)
  await assert.rejects(download({...asset,size:1},path.join(dir,'big'),request),/volumineuse/)
  await assert.rejects(download({...asset,digest:null},path.join(dir,'none'),request),/vérifiable/)
})
for(const scenario of ['normal','locked','retry','failure'])test('Redémarrage du client portable — '+scenario,
  {skip:process.platform!=='win32'},t=>{
    const locked=scenario==='locked'
    const rollback=locked||scenario==='failure'
    const root=fixture(t)
    const stage=fs.mkdtempSync(path.join(root,'.alt-update-'))
    const src=path.join(root,'fixture','Alt Steam')
    fs.mkdirSync(path.join(src,'resources','app'),{recursive:true})
    fs.writeFileSync(path.join(src,'resources','app','package.json'),'{"name":"alt-steam","version":"2.0.0"}')
    for(const file of ['Alt Steam.exe','z.dll']){
      fs.writeFileSync(path.join(src,file),'new')
      fs.writeFileSync(path.join(root,file),'old')
    }
    fs.writeFileSync(path.join(root,'personal.txt'),'keep')
    execFileSync('tar.exe',['-a','-cf',path.join(stage,'update.zip'),'-C',path.dirname(src),'Alt Steam'])
    const script=fs.readFileSync(path.join(__dirname,'install-update.ps1'),'utf8')
    const wrapper=`
      $env:ALT_DIGEST='${createHash('sha256').update(fs.readFileSync(path.join(stage,'update.zip'))).digest('hex')}'
      function Get-Process($Id) {
        $fake=[pscustomobject]@{Path=$exe}
        $fake | Add-Member ScriptMethod WaitForExit {return $true}
        return $fake
      }
      $script:attempts=0
      function Start-Sleep($Milliseconds) {}
      function Start-Process($FilePath,$WorkingDirectory,$ArgumentList,$WindowStyle,[switch]$PassThru) {
        if($FilePath -ne $exe -or $WorkingDirectory -ne $root -or $WindowStyle -ne 'Normal' -or !$PassThru){throw 'Invalid restart'}
        $script:attempts++
        Write-Host "RESTART $ArgumentList"
        $exit=$ArgumentList -eq '--updated' -and ('${scenario}' -eq 'failure' -or ('${scenario}' -eq 'retry' -and $script:attempts -eq 1))
        $fake=[pscustomobject]@{HasExited=$exit;MainWindowHandle=[IntPtr]1}
        $fake | Add-Member ScriptMethod Refresh {}
        return $fake
      }
      ${locked?"$lock=[IO.File]::OpenRead((Join-Path (Get-Location) 'z.dll'))":''}
    `
    const output=execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',wrapper+script],
      {windowsHide:true,cwd:root,env:{...process.env,ALT_STAGE:stage,ALT_VERSION:'2.0.0'},encoding:'utf8'})
    assert.equal(output.match(/RESTART --updated/g)?.length||0,locked?0:scenario==='normal'?1:2)
    assert.equal(output.includes('--update-failed'),rollback)
    assert.equal(fs.readFileSync(path.join(root,'Alt Steam.exe'),'utf8'),rollback?'old':'new')
    assert.equal(fs.readFileSync(path.join(root,'personal.txt'),'utf8'),'keep')
    assert.equal(fs.existsSync(stage),false)
  })
test('Chaque installation choisit son archive compatible',()=>{
  for(const name of ['Umbra','Alt Steam']){
    const release={tag_name:'v2.0.0',assets:[{name:name.replace(' ','-')+'-2.0.0-Windows-x64.zip',state:'uploaded'}]}
    assert.equal(latestVersion(release,'1.0.7',name+'.exe'),'2.0.0')
    assert.throws(()=>latestVersion(release,'1.0.7',name==='Umbra'?'Alt Steam.exe':'Umbra.exe'),/indisponible/)
  }
})
test('Seules les versions stables plus récentes avec ZIP Windows sont proposées',()=>{
  const release={tag_name:'v1.10.0',assets:[{name:'Alt-Steam-1.10.0-Windows-x64.zip',state:'uploaded'}]}
  assert.equal(latestVersion(release,'1.9.9'),'1.10.0')
  assert.equal(latestVersion(release,'1.10.0'),null)
  assert.equal(latestVersion(release,'2.0.0'),null)
  assert.throws(()=>latestVersion({...release,assets:[]},'1.0.0'))
  assert.throws(()=>latestVersion({...release,prerelease:true},'1.0.0'))
})
