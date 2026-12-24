const fs=require('node:fs')
const path=require('node:path')
const {parse}=require('@node-steam/vdf')

function profile(root){
  const dir=path.join(root,'userdata')
  if(!fs.existsSync(dir))return {}
  const users=fs.readdirSync(dir).filter(id=>/^\d+$/.test(id))
  let user=users[0]
  if(users.length>1){
    const accounts=parse(fs.readFileSync(path.join(root,'config/loginusers.vdf'),'utf8')).users
    const recent=Object.keys(accounts).find(k=>accounts[k].MostRecent==1)
    if(!recent)return {}
    user=String(BigInt(recent)-76561197960265728n)
  }
  if(!user)return {}
  const local=parse(fs.readFileSync(path.join(dir,user,'config/localconfig.vdf'),'utf8')).UserLocalConfigStore
  const owners=new Map()
  for(const [key,value] of Object.entries(local.WebStorage||{})){
    const id=/^FriendsOwnedGames_storage_(\d+)$/.exec(key)?.[1]
    const friend=local.friends?.[id]?.name
    if(!id||!friend||id===user)continue
    try{
      const data=JSON.parse(value.replace(/\\"/g,'"')).data
      if(data.bAccessDenied)continue
      for(const app of data.setApps){
        const key=String(app)
        if(!owners.has(key))owners.set(key,[])
        owners.get(key).push({id,name:String(friend)})
      }
    }catch{ /* Une entrée obsolète ne doit pas masquer les autres. */ }
  }
  return {apps:local.Software?.Valve?.Steam?.apps,owners}
}

// Les paquets en cache sont des indices de disponibilité, pas une preuve de licence.
function packages(file){
  const bytes=fs.readFileSync(file)
  const ids=new Set()
  let cursor=0
  while((cursor=bytes.indexOf('\0appids\0',cursor))>=0){
    cursor+=8
    while(bytes[cursor]===2){
      const end=bytes.indexOf(0,cursor+1)
      if(end<0||end+5>bytes.length)break
      ids.add(String(bytes.readUInt32LE(end+1)))
      cursor=end+5
    }
  }
  return ids
}

// Format v42, https://github.com/xPaw/SteamAppInfo
function readShard(b,ids,games){
  const u=p=>b.readUInt32LE(p)
  if(u(0)!==0x0756442a)throw Error('Version appinfo inconnue')
  const table=44+u(20),base=table+u(28)
  if(base+u(32)>b.length)throw Error('Cache incomplet')
  const keys=b.toString('utf8',table,base).split('\0')
  const nameTag=Buffer.alloc(5)
  nameTag[0]=1
  if(!keys.includes('name'))return
  nameTag.writeUInt32LE(keys.indexOf('name'),1)
  for(let p=44;p+57<=table;p+=16+u(p+12)){
    const id=String(u(p))
    if(!ids.has(id)||games.has(id)||![1,2,8].includes(u(p+53)))continue
    const start=base+u(p+4)
    const record=b.subarray(start+20,start+u(p+8))
    const offset=record.indexOf(nameTag)
    if(offset<0)continue
    const end=record.indexOf(0,offset+5)
    if(end<=offset+5)continue
    const name=record.toString('utf8',offset+5,end)
    if(!/[\x00-\x1f]/.test(name))games.set(id,{id,name,installed:false,size:0,played:0})
  }
}
function expand(root,games){
  let skipped=0, user={}
  try{user=profile(root)}catch{skipped++}
  const cache=path.join(root,'appcache')
  const dir=path.join(cache,'appinfo')
  if(fs.existsSync(dir)){
    try{
      const ids=packages(path.join(cache,'packageinfo.vdf'))
      for(const file of fs.readdirSync(dir)){
        if(!/^appinfo_[0-9a-f]{2}\.vdf$/i.test(file))continue
        try{readShard(fs.readFileSync(path.join(dir,file)),ids,games)}catch{skipped++}
      }
    }catch{skipped++}
  }
  for(const game of games.values()){
    const entry=user.apps?.[game.id]
    game.minutes=Number(entry?.Playtime)||0
    game.played=Number(entry?.LastPlayed)||game.played
    game.owners=user.owners?.get(game.id)||[]
  }
  return skipped
}
module.exports={expand,profile,readShard}
