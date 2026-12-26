const fs=require('node:fs')
const path=require('node:path')
const {execFile,spawn}=require('node:child_process')
const {promisify}=require('node:util')
const stores=require('./storefronts')

// Protobuf du cache Ubisoft. Seuls les identifiants et le texte de configuration sont lus.
function fields(buffer,visit){
  let i=0
  function number(){
    let result=0
    for(let shift=0;shift<=28&&i<buffer.length;shift+=7){
      const byte=buffer[i++]
      result+=(byte&127)*2**shift
      if(byte<128)return result
    }
    throw Error('Entier invalide')
  }
  while(i<buffer.length){
    const tag=number(),key=tag>>>3,type=tag&7
    if(type===0)visit(key,number())
    else if(type===2){
      const length=number(),end=i+length
      if(end>buffer.length)throw Error('Cache incomplet')
      visit(key,buffer.subarray(i,end))
      i=end
    }else if(type===1||type===5)i+=type===1?8:4
    else throw Error('Champ inconnu')
  }
}
function ubisoft(buffer,installed=new Set()){
  const games=[]
  fields(buffer,(key,record)=>{
    if(key!==1||!Buffer.isBuffer(record))return
    let id,config
    fields(record,(field,value)=>{
      if(field===1)id=value
      if(field===3&&Buffer.isBuffer(value))config=value.toString('utf8')
    })
    if(!Number.isInteger(id)||!config||!/^  start_game:/m.test(config))return
    const values=Object.create(null)
    let locale=''
    for(const line of config.split(/\r?\n/)){
      if(/^  \S/.test(line))locale=line.trim().slice(0,-1)
      const match=/^(  |    )(\w+):[ \t]+(.+)$/.exec(line)
      if(!match||(match[1].length===4&&!['default','fr-FR'].includes(locale)))continue
      const [,,key,val]=match
      values[key]=val.trim().replace(/^(['"])(.*)\1$/,'$2').replace(/''/g,"'")
    }
    const get=key=>values[values[key]]||values[key]
    const name=(get('name')||get('display_name')||'').replace(/[®™]/g,'').replace(/ Steam$/i,'').trim()
    if(!name||/^(l\d+|GAMENAME)$|(?:\b(?:PTS|PPS|alpha|beta|demo|trial)\b)/i.test(name))return
    const steamId=/^\s*steam_app_id:\s*['"]?(\d+)/m.exec(config)?.[1]
    const art=key=>{
      const file=get(key)
      if(/^[a-f0-9]{32}\.(jpg|png)$/i.test(file))return 'https://ubistatic3-a.akamaihd.net/orbit/uplay_launcher_3_0/assets/'+file
    }
    games.push({platform:'ubisoft',id:String(id),name,steamId,installed:installed.has(String(id)),
      cover:art('thumb_image'),hero:art('background_image'),logo:art('logo_image')})
  })
  return games
}

function eaGame(xml,fallback){
  const ids=[...xml.matchAll(/<contentID>\s*([a-z0-9._:-]+)\s*<\/contentID>/gi)].map(m=>m[1])
  if(!ids.length)return
  const name=/<gameTitle[^>]*>([^<]+)<\/gameTitle>/i.exec(xml)?.[1]||fallback
  return {platform:'ea',id:[...new Set(ids)].join(','),name:name.replace(/&amp;/g,'&').trim(),installed:true}
}
const battleCodes=new Map(Object.entries({
  fenris:'Fen',diablo3:'D3',d3:'D3',osi:'OSI',wow:'WoW',pro:'Pro',s2:'S2',hero:'Hero',wtcg:'WTCG',
  sc2:'S2',starcraft:'S1',w3:'W3',overwatch:'Pro',hearthstone:'WTCG'
}))
async function registry(){
  const shell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
  const script=String.raw`
    [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
    $ErrorActionPreference='SilentlyContinue'
    $ubi='HKLM:\SOFTWARE\WOW6432Node\Ubisoft\Launcher'
    $games=foreach($base in 'HKLM:\SOFTWARE\WOW6432Node','HKLM:\SOFTWARE'){
      Get-ChildItem "$base\Microsoft\Windows\CurrentVersion\Uninstall" | ForEach-Object {
        $key=$_
        $uninstall=$key.GetValue('UninstallString')
        $dir=$key.GetValue('InstallLocation')
        if($uninstall -match 'Blizzard Uninstaller\.exe.*--uid="?([a-zA-Z0-9_.-]+)'){
          @{platform='battle';uid=$Matches[1];dir=$dir;name=$key.GetValue('DisplayName')}
        }elseif($dir -and $key.GetValue('Publisher') -match 'Electronic Arts|^EA (Games|Sports)'){
          @{platform='ea';dir=$dir}
        }
      }
      Get-ChildItem "$base\Origin Games" | ForEach-Object { @{platform='ea';dir=$_.GetValue('Install Dir')} }
    }
    $installs=Get-ChildItem "$ubi\Installs" | ForEach-Object { @{id=$_.PSChildName;dir=$_.GetValue('InstallDir')} }
    @{ubi=(Get-ItemProperty $ubi).InstallDir;installs=@($installs);games=@($games)} | ConvertTo-Json -Compress -Depth 4
  `
  const {stdout}=await promisify(execFile)(shell,['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:10000})
  return JSON.parse(stdout.trim())
}

function local(dir){return typeof dir==='string'&&/^[a-z]:[\\/]/i.test(dir)&&fs.existsSync(dir)}
async function discover(){
  if(process.platform!=='win32')return []
  const items=stores.discover()
  const reg=await registry().catch(()=>({games:[],installs:[]}))
  const ea=new Set()
  const base=path.join(process.env.ProgramFiles,'EA Games')
  if(local(base))for(const name of fs.readdirSync(base))ea.add(path.join(base,name))
  for(const entry of reg.games){
    if(!local(entry.dir))continue
    if(entry.platform==='ea')ea.add(entry.dir)
    else if(entry.uid==='battle.net')continue
    else{
      const id=battleCodes.get(entry.uid.toLowerCase())
      if(id&&entry.name&&fs.existsSync(path.join(entry.dir,'.build.info'))){
        const game={platform:'battle',id,name:entry.name,installed:true}
        if(id==='Fen'){
          const base='https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2344520/'
          Object.assign(game,{cover:base+'library_600x900.jpg',hero:base+'library_hero.jpg',logo:base+'logo.png'})
        }
        items.push(game)
      }
    }
  }
  for(const dir of ea){
    try{
      const file=path.join(dir,'__Installer','installerdata.xml')
      if(fs.statSync(file).size>5000000)continue
      const game=eaGame(fs.readFileSync(file,'utf8'),path.basename(dir))
      if(game)items.push(game)
    }catch{}
  }
  if(local(reg.ubi)){
    const installed=new Set(reg.installs.filter(g=>local(g.dir)).map(g=>g.id))
    const file=path.join(reg.ubi,'cache','configuration','configurations')
    try{
      if(fs.statSync(file).size<64*1024*1024)items.push(...ubisoft(fs.readFileSync(file),installed))
    }catch{console.warn('Cache Ubisoft indisponible')}
    for(const entry of reg.installs){
      if(installed.has(entry.id)&&/^\d+$/.test(entry.id)&&!items.some(g=>g.platform==='ubisoft'&&g.id===entry.id))
        items.push({platform:'ubisoft',id:entry.id,name:path.basename(entry.dir),installed:true})
    }
  }
  return items
}

const titleKey=name=>name.replace(/[®™]/g,'').normalize('NFKC').toLowerCase().replace(/[’']/g,'').replace(/[\s_:–-]+/g,' ').trim()
function merge(games,items){
  const byId=new Map(),byName=new Map()
  function index(game){
    byId.set(game.id,game)
    const key=titleKey(game.name)
    byName.set(key,byName.has(key)?null:game)
  }
  for(const game of games){
    game.sources=[{platform:'steam',id:game.id,installed:game.installed}]
    index(game)
  }
  // Traiter les éditions liées à Steam après les éditions autonomes.
  for(const item of [...items].sort((a,b)=>Number(!!a.steamId)-Number(!!b.steamId))){
    const {platform,id,installed,steamId,name}=item
    let game=byId.get(steamId)||byName.get(titleKey(name))
    if(!game){
      game={id:platform+'-'+id,name,installed:false,played:0,minutes:0,size:0,owners:[],sources:[]}
      index(game)
      games.push(game)
    }
    const existing=game.sources.find(s=>s.platform===platform)
    if(!existing)game.sources.push({platform,id,installed,steamId,libraryOnly:!!item.libraryOnly})
    else if(installed&&!existing.installed)Object.assign(existing,{id,installed,steamId,libraryOnly:false})
    game.installed||=installed
    for(const key of ['cover','hero','logo'])game[key]||=item[key]
  }
  return games
}

function target(source){
  const {platform,id,installed}=source
  if(platform==='steam'&&/^\d+$/.test(id))return (installed?'steam://rungameid/':'steam://install/')+id
  if(platform==='ubisoft'&&/^\d+$/.test(id))return 'uplay://launch/'+id+'/0'
  if(platform==='gog'&&/^\d+$/.test(id))return installed?{gog:id}:'goggalaxy://openGameView/'+id
  if(platform==='epic'&&stores.validEpic(id))return 'com.epicgames.launcher://apps/'+encodeURIComponent(id)+'?action=launch'
  if(platform==='ea'&&/^[a-z0-9._:,-]+$/i.test(id))return 'origin2://game/launch?offerIds='+id
  if(platform==='battle'&&[...battleCodes.values()].includes(id))return {code:id}
  throw Error('Jeu inconnu')
}
async function launch(source,shell){
  if(source.libraryOnly)return openClient(source.platform,shell)
  const link=target(source)
  if(typeof link==='string')return shell.openExternal(link)
  const file=link.gog?galaxyPath():path.join(process.env['ProgramFiles(x86)'],'Battle.net','Battle.net Launcher.exe')
  if(!fs.existsSync(file))throw Error('Client indisponible')
  const args=link.gog?['/command=runGame','/gameId='+link.gog]:['--exec=launch '+link.code]
  await new Promise((resolve,reject)=>{
    const child=spawn(file,args,{detached:true,stdio:'ignore'})
    child.once('error',reject)
    child.once('spawn',()=>{child.unref();resolve()})
  })
}
function galaxyPath(){
  const file=path.join(process.env.ProgramFiles||'C:/Program Files','GOG Galaxy/GalaxyClient.exe')
  return fs.existsSync(file)?file:path.join(process.env['ProgramFiles(x86)']||'C:/Program Files (x86)','GOG Galaxy/GalaxyClient.exe')
}
async function openClient(platform,shell){
  const x86=process.env['ProgramFiles(x86)']||'C:/Program Files (x86)'
  const programs=process.env.ProgramFiles||'C:/Program Files'
  const clients=new Map([
    ['gog',[galaxyPath(),'https://www.gog.com/galaxy']],
    ['epic',[path.join(process.env.LOCALAPPDATA,'Epic Games/Launcher/EpicGamesLauncher.exe'),'https://store.epicgames.com/fr/download']],
    ['ubisoft',[path.join(x86,'Ubisoft/Ubisoft Game Launcher/UbisoftConnect.exe'),'https://www.ubisoft.com/fr-fr/ubisoft-connect']],
    ['battle',[path.join(x86,'Battle.net/Battle.net Launcher.exe'),'https://www.blizzard.com/fr-fr/apps/battle.net/desktop']],
    ['ea',[path.join(programs,'Electronic Arts/EA Desktop/EA Desktop/EADesktop.exe'),'https://www.ea.com/fr-fr/ea-app']]
  ])
  if(!clients.has(platform))throw Error('Plateforme inconnue')
  let [file,url]=clients.get(platform)
  if(platform==='epic'&&!fs.existsSync(file))file=path.join(x86,'Epic Games/Launcher/Portal/Binaries/Win64/EpicGamesLauncher.exe')
  if(platform==='ubisoft'&&!fs.existsSync(file)){
    const reg=await registry()
    if(local(reg.ubi))file=path.join(reg.ubi,'UbisoftConnect.exe')
  }
  if(!fs.existsSync(file)){
    await shell.openExternal(url)
    return 'download'
  }
  if(await shell.openPath(file))throw Error('Ouverture impossible')
  return 'opened'
}
module.exports={discover,merge,launch,target,ubisoft,eaGame,openClient}
