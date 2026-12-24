const fs = require('node:fs')
const path = require('node:path')
const {parse} = require('@node-steam/vdf')

function manifests(root,visit) {
  const read = file => parse(fs.readFileSync(file, 'utf8'))
  const roots = new Set([root])
  let skipped = 0
  try {
    const folders = read(path.join(root,'steamapps','libraryfolders.vdf')).libraryfolders
    for (const entry of Object.values(folders)) {
      if (entry.path && path.isAbsolute(entry.path)) roots.add(path.normalize(entry.path))
    }
  } catch { skipped++ }
  for (const folder of roots) {
    const apps = path.join(folder, 'steamapps')
    let files
    try { files = fs.readdirSync(apps) } catch { skipped++; continue }
    for (const file of files) {
      const match = /^appmanifest_(\d+)\.acf$/i.exec(file)
      if (!match) continue
      const id = match[1]
      if (id === '228980') continue
      try {
        const a = read(path.join(apps,file)).AppState
        if (String(a.appid)===id && a.name) visit(a,id,folder)
      } catch { skipped++ }
    }
  }
  return skipped
}

function downloads(root){
  const rows=[]
  const skipped=manifests(root,(a,id)=>{
    const flags=Number(a.StateFlags)
    if(flags===4)return
    const total=Number(a.BytesToDownload)||0, done=Number(a.BytesDownloaded)||0
    const target=Number(a.BytesToStage)||0, staged=Number(a.BytesStaged)||0
    const disk=done>=total && staged<target
    if(done>=total && !disk && !(flags & (2|256|512|1024|1048576)))return
    const status=flags&512?'En pause':disk?'Préparation sur le disque':
      flags&1048576?'Téléchargement':flags&1024?'En attente':flags&2?'Mise à jour disponible':'Transfert incomplet'
    rows.push({id,name:String(a.name),status,total:disk?target:total,done:disk?staged:done})
  })
  return {rows,skipped}
}

function scan(root) {
  const games = new Map()
  const images = new Map()
  let skipped=manifests(root,(a,id,folder)=>{
    if(Number(a.StateFlags)&4)games.set(id,{id,name:String(a.name),installed:true,played:Number(a.LastPlayed)||0,
      size:Number(a.SizeOnDisk)||0,drive:path.parse(folder).root.slice(0,2)})
  })
  skipped+=require('./catalog').expand(root,games)
  const cache=path.join(root,'appcache','librarycache')
  const entries=new Set(fs.existsSync(cache)?fs.readdirSync(cache):[])
  for(const game of games.values()){
    const id=game.id
    const base=path.join(cache,id)
    const files=new Map()
    try{
      if(entries.has(id)){
        for(const entry of fs.readdirSync(base)){
          if(/^[a-f0-9]{40}$/i.test(entry)){
            for(const name of fs.readdirSync(path.join(base,entry)))files.set(name,path.join(base,entry,name))
          }else files.set(entry,path.join(base,entry))
        }
      }
    }catch{skipped++}
    function art(type,...names){
      for(const name of names.flatMap(n=>[n.replace('.','_french.'),n])){
        const file=files.get(name)||(entries.has(id+'_'+name)&&path.join(cache,id+'_'+name))
        if(file){
          images.set(id+'/'+type,file)
          return 'art://local/'+id+'/'+type
        }
      }
    }
    game.cover=art('cover','library_capsule.jpg','library_600x900.jpg','header.jpg')
    game.hero=art('hero','library_hero.jpg','library_header.jpg','header.jpg')
    game.logo=art('logo','logo.png')
  }
  return {games:[...games.values()].sort((a,b)=>b.played-a.played),images,skipped}
}
module.exports = {scan,downloads}

