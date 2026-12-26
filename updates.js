const fs=require('node:fs')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {spawn}=require('node:child_process')
const {pipeline}=require('node:stream/promises')
const repo='Skunk-XCP/alt-steam'
const releases='https://github.com/'+repo+'/releases/latest'

function archiveName(version,exe=path.basename(process.execPath)){
  return (exe==='Umbra.exe'?'Umbra':'Alt-Steam')+'-'+version+'-Windows-x64.zip'
}
function latestVersion(release,current,exe){
  const tag=release.tag_name
  if(!/^v\d+\.\d+\.\d+$/.test(tag)||release.draft||release.prerelease)throw Error('Version non stable')
  const version=tag.slice(1)
  const asset=archiveName(version,exe)
  if(!release.assets?.some(a=>a.name===asset&&a.state==='uploaded'))throw Error('Archive indisponible')
  const parts=current.split('.').map(Number)
  const diff=version.split('.').map((n,i)=>Number(n)-parts[i]).find(n=>n!==0)
  return diff>0?version:null
}

async function lookup(current){
  const res=await fetch('https://api.github.com/repos/'+repo+'/releases/latest',{
    signal:AbortSignal.timeout(10000),headers:{Accept:'application/vnd.github+json'}
  })
  if(!res.ok)throw Error('GitHub indisponible')
  const release=await res.json()
  const version=latestVersion(release,current)
  if(!version)return null
  const name=archiveName(version)
  const asset=release.assets.find(a=>a.name===name&&a.state==='uploaded')
  return {version,size:asset.size,digest:asset.digest,url:'https://github.com/'+repo+'/releases/download/v'+version+'/'+name}
}
async function check(current){return (await lookup(current))?.version||null}

async function download(asset,file,request=fetch){
  if(!/^sha256:[a-f0-9]{64}$/.test(asset.digest)||!Number.isSafeInteger(asset.size)||
     asset.size<=0||asset.size>512*1024*1024)throw Error('Archive non vérifiable')
  const res=await request(asset.url,{signal:AbortSignal.timeout(300000)})
  if(!res.ok||!res.body)throw Error('Téléchargement impossible')
  const hash=createHash('sha256')
  let bytes=0
  await pipeline(res.body,async function*(chunks){
    for await(const chunk of chunks){
      bytes+=chunk.length
      if(bytes>asset.size)throw Error('Archive trop volumineuse')
      hash.update(chunk)
      yield chunk
    }
  },fs.createWriteStream(file,{flags:'wx'}))
  if(bytes!==asset.size||'sha256:'+hash.digest('hex')!==asset.digest)throw Error('Archive corrompue')
}

// Le processus Windows valide et extrait le ZIP avant d'autoriser la fermeture.
function prepare(dir,asset){
  const powershell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
  const launch=`
    $ErrorActionPreference='Stop'
    $script=[IO.File]::ReadAllText($env:ALT_HELPER)
    $arguments='-NoProfile -NonInteractive -Command '+[char]34+$script+[char]34
    $worker=Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -ArgumentList $arguments -WindowStyle Hidden -PassThru
    while (!$worker.HasExited) {
      if ([IO.File]::Exists((Join-Path $env:ALT_STAGE 'ready'))) {exit 0}
      Start-Sleep -Milliseconds 100
    }
    exit 1
  `
  return new Promise((resolve,reject)=>{
    const child=spawn(powershell,['-NoProfile','-NonInteractive','-Command',launch],{
      cwd:path.dirname(dir),windowsHide:true,stdio:'ignore',
      env:{...process.env,ALT_HELPER:path.join(__dirname,'install-update.ps1'),
        ALT_STAGE:dir,ALT_PARENT:String(process.pid),ALT_VERSION:asset.version,ALT_DIGEST:asset.digest.slice(7),
        ALT_EXE:path.basename(process.execPath)}
    })
    child.once('error',reject)
    child.once('exit',code=>code===0&&fs.existsSync(path.join(dir,'ready'))?resolve():reject(Error('Préparation impossible')))
  })
}
async function install(current,expected){
  if(process.platform!=='win32'||process.arch!=='x64'||!['Alt Steam.exe','Umbra.exe'].includes(path.basename(process.execPath))||
     path.resolve(path.dirname(process.execPath),'resources','app')!==__dirname)throw Error('Version portable requise')
  const asset=await lookup(current)
  if(!asset||asset.version!==expected)throw Error('Version modifiée')
  const dir=fs.mkdtempSync(path.join(path.dirname(process.execPath),'.alt-update-'))
  try{
    await download(asset,path.join(dir,'update.zip'))
    await prepare(dir,asset)
  }catch(error){
    fs.rmSync(dir,{recursive:true,force:true})
    throw error
  }
}
module.exports={check,latestVersion,releases,install,download}
