const fs=require('node:fs')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {execFile}=require('node:child_process')
const {promisify}=require('node:util')

const battlePartition='persist:alt-battle'
const names=values=>[...new Set(values.filter(s=>typeof s==='string'&&s.length<=160)
  .map(s=>s.trim()).filter(s=>s&&!/[\x00-\x1f]/.test(s)))].sort((a,b)=>a.localeCompare(b,'fr'))

async function battleGames(request){
  const response=await request('https://account.battle.net/api/games-and-subs',{
    credentials:'include',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)
  })
  if([401,403,302,0].includes(response.status))return null
  if(!response.ok)throw Error('Battle.net indisponible')
  const {gameAccounts}=await response.json()
  if(!Array.isArray(gameAccounts))throw Error('Format Battle.net inconnu')
  const games=names(gameAccounts.map(g=>g.localizedGameName))
  if(gameAccounts.length&&!games.length)throw Error('Titres indisponibles')
  return games
}

function libraryItems(platform,titles){
  return names(titles).map(name=>({
    name,platform,installed:false,libraryOnly:true,
    id:'library-'+createHash('sha256').update(name).digest('hex').slice(0,20)
  }))
}

function battleURL(value){
  try{
    const url=new URL(value)
    return url.protocol==='https:'&&!url.port&&/(^|\.)(battle\.net|blizzard\.com)$/.test(url.hostname)
  }catch{return false}
}

async function connectBattle(parent,session){
  const {BrowserWindow}=require('electron')
  const win=new BrowserWindow({parent,modal:true,width:940,height:740,autoHideMenuBar:true,
    title:'Connexion Battle.net',backgroundColor:'#101624',
    webPreferences:{session,sandbox:true,contextIsolation:true,nodeIntegration:false}})
  const wc=win.webContents
  session.setPermissionRequestHandler((_,__,cb)=>cb(false))
  session.setPermissionCheckHandler(()=>false)
  wc.setWindowOpenHandler(()=>({action:'deny'}))
  const restrict=(event,url)=>{if(!battleURL(url))event.preventDefault()}
  wc.on('will-navigate',restrict)
  wc.on('will-redirect',restrict)
  return new Promise((resolve,reject)=>{
    let checking=false
    async function check(){
      if(checking||wc.isDestroyed()||!wc.getURL().startsWith('https://account.battle.net/'))return
      checking=true
      try{
        const titles=await battleGames((url,opts)=>session.fetch(url,opts))
        if(titles&&!win.isDestroyed()){
          resolve(titles)
          win.destroy()
        }
      }catch{
        if(!win.isDestroyed())win.setTitle('Battle.net indisponible · Ferme la fenêtre pour réessayer')
      }
      finally{checking=false}
    }
    const timer=setInterval(check,5000)
    win.once('closed',()=>{clearInterval(timer);resolve(null)})
    wc.on('did-finish-load',check)
    wc.on('did-navigate-in-page',check)
    wc.loadURL('https://account.battle.net/games').catch(err=>{
      if(err.code!=='ERR_ABORTED'&&!win.isDestroyed()){reject(err);win.destroy()}
    })
  })
}

// Lire uniquement les libellés accessibles de la bibliothèque EA ouverte sur demande.
async function eaTitles(){
  const script=String.raw`
    [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
    Add-Type -AssemblyName UIAutomationClient
    $app=Get-Process -Name EADesktop -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1
    if(!$app){exit 2}
    $root=[Windows.Automation.AutomationElement]::FromHandle($app.MainWindowHandle)
    $controls=$root.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.Condition]::TrueCondition)
    $labels=foreach($element in $controls){
      $item=$element.Current
      if(!$item.IsOffscreen -and !$item.IsPassword -and $item.ControlType.ProgrammaticName -in 'ControlType.Image','ControlType.ListItem','ControlType.Button','ControlType.Hyperlink','ControlType.Text'){
        $item.Name
      }
    }
    if(!($labels -match '^(Library|Biblioth.que|My games|Mes jeux)$')){exit 3}
    ConvertTo-Json -InputObject @($labels) -Compress
  `
  const exe=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
  const {stdout}=await promisify(execFile)(exe,['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:15000})
  return names(JSON.parse(stdout)).filter(s=>s.length>1&&!/^(Library|Bibliothèque|Accueil|Home|EA app|Download|Télécharger|Play|Jouer|Installer|Install)$|@/i.test(s))
}

function accounts(parent,dir){
  const grid={}
  const battle=()=>require('electron').session.fromPartition(battlePartition)
  const file=key=>path.join(dir,key+'-library.json')
  const read=key=>{
    try{return names(JSON.parse(fs.readFileSync(file(key),'utf8')))}catch{return []}
  }
  const save=(key,titles)=>fs.writeFileSync(file(key),JSON.stringify(names(titles)))
  let revision=0
  return {
    async scan(){
      const current=++revision
      let state='off'
      if(fs.existsSync(file('battle'))){
        try{
          const titles=await battleGames((url,opts)=>battle().fetch(url,opts))
          if(current===revision&&titles)save('battle',titles)
          state=titles?'connected':'expired'
        }catch{state='offline'}
      }
      return {state,items:[...libraryItems('battle',read('battle')),...libraryItems('ea',read('ea'))]}
    },
    async command({type,titles}){
      if(type==='battle'){
        const games=await connectBattle(parent,battle())
        if(games){revision++;save('battle',games)}
        return games?.length??null
      }
      if(type==='forgetBattle'){
        revision++
        fs.rmSync(file('battle'),{force:true})
        await battle().clearData()
        return
      }
      if(type==='eaTitles'){
        const accessible=await eaTitles().catch(()=>[])
        if(accessible.length)return accessible
        const {readArea,eaLibrary}=require('./ea-visible')
        return names(eaLibrary(await readArea('library'),grid))
      }
      if(type==='eaList')return read('ea')
      if(type==='saveEA'&&Array.isArray(titles)&&titles.length<=5000)return save('ea',titles)
      throw Error('Commande inconnue')
    }
  }
}
module.exports={accounts,battleGames,battleURL,libraryItems}
