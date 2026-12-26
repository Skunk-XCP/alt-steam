const fs=require('node:fs')
const path=require('node:path')

function readJSON(file){
  try{
    if(fs.statSync(file).size<=80*1024*1024)return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
  }catch{ /* Un cache peut être absent ou en cours d’écriture. */ }
}
function image(url,hosts){
  try{
    const u=new URL(url)
    if(u.protocol==='https:'&&hosts.includes(u.hostname)&&!u.port&&!u.username&&!u.password)return u.href
  }catch{}
}
function gog(db){
  // Ne retenir que les licences GOG, jamais les autres comptes liés à Galaxy.
  const rows=db.prepare(`
    SELECT l.releaseKey, i.installationPath, t.type, p.value
    FROM LibraryReleases l JOIN LicensedReleases r ON r.libraryId=l.id
    JOIN GamePieces p ON p.releaseKey=l.releaseKey
    JOIN GamePieceTypes t ON t.id=p.gamePieceTypeId
    LEFT JOIN InstalledBaseProducts i ON l.releaseKey='gog_' || i.productId
    WHERE l.releaseKey GLOB 'gog_[0-9]*' AND r.isOwned=1
      AND t.type IN ('originalTitle','title','originalImages','storeImages')
    ORDER BY l.id
  `).all()
  const games=new Map()
  for(const row of rows){
    const id=row.releaseKey.slice(4)
    if(!/^\d+$/.test(id))continue
    let value
    try{value=JSON.parse(row.value)}catch{continue}
    if(!value)continue
    const game=games.get(id)||{platform:'gog',id,installed:!!row.installationPath}
    if(typeof value.title==='string'&&(row.type==='title'||!game.name)){
      game.name=value.title.replace(/\s+- Amazon (Prime|Luna)$/i,'').trim()
    }
    const art=url=>image(url,['images.gog.com','images.gog-statics.com'])
    game.cover||=art(value.verticalCover)
    game.hero||=art(value.background)
    games.set(id,game)
  }
  return [...games.values()].filter(g=>g.name).sort((a,b)=>Number(!!b.cover)-Number(!!a.cover))
}
function epic(library,catalog,manifests=[]){
  const games=new Map()
  for(const entry of library?.items||[]){
    const {appId,recordType,owned}=entry
    if(!owned||recordType!=='APPLICATION'||!appId?.itemId)continue
    const item=catalog?.items?.[appId.itemId]?.item
    const categories=item?.categories?.map(c=>c.path)||[]
    if(item?.mainGameItem||categories.some(c=>['software','digitalextras','addons','dlc'].includes(c)))continue
    const name=item?.title||entry.title
    if(typeof name!=='string'||!name.trim())continue
    const art=type=>image(item?.keyImages?.find(i=>i.type===type)?.url,['cdn1.epicgames.com','cdn2.epicgames.com'])
    const id=[appId.namespaceId,appId.itemId,appId.appName].join(':')
    if(!validEpic(id))continue
    games.set(appId.itemId,{platform:'epic',id,name,installed:false,
      cover:art('DieselGameBoxTall')||art('OfferImageTall'),hero:art('DieselGameBox')||art('OfferImageWide')})
  }
  for(const m of manifests){
    if(!m?.DisplayName||m.bIsIncompleteInstall||!m.LaunchExecutable||m.MainGameAppName&&m.MainGameAppName!==m.AppName)continue
    const id=[m.CatalogNamespace,m.CatalogItemId,m.AppName].join(':')
    if(!validEpic(id))continue
    const game=games.get(m.CatalogItemId)||{platform:'epic',name:m.DisplayName}
    games.set(m.CatalogItemId,{...game,id,installed:true})
  }
  return [...games.values()]
}
const validEpic=id=>/^[\w.-]+:[\w.-]+:[\w.-]+$/.test(id)
function discover(){
  const data=process.env.ProgramData||'C:/ProgramData'
  const result=[]
  const file=path.join(data,'GOG.com/Galaxy/storage/galaxy-2.0.db')
  if(fs.existsSync(file)){
    let db
    try{
      db=new (require('node:sqlite').DatabaseSync)(file,{readOnly:true,allowExtension:false})
      result.push(...gog(db))
    }catch(error){console.warn('Catalogue GOG indisponible',error.code)}
    finally{db?.close()}
  }
  try{
    const base=path.join(process.env.LOCALAPPDATA,'com.epicgames.eglv2/cache/prod')
    const account=path.join(base,'account')
    const files=fs.existsSync(account)?fs.readdirSync(account,{withFileTypes:true})
      .filter(d=>d.isDirectory()).map(d=>path.join(account,d.name,'library-cache.json'))
      .filter(f=>fs.existsSync(f)).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs):[]
    const folder=path.join(data,'Epic/EpicGamesLauncher/Data/Manifests')
    const manifests=fs.existsSync(folder)?fs.readdirSync(folder).filter(f=>f.endsWith('.item')).map(f=>readJSON(path.join(folder,f))):[]
    result.push(...epic(files.length?readJSON(files[0]):null,readJSON(path.join(base,'catalog-cache.json')),manifests))
  }catch(error){console.warn('Catalogue Epic indisponible',error.code)}
  return result
}
module.exports={discover,epic,gog,validEpic}
