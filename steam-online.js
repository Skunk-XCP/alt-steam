const partition='persist:alt-library'
const login='https://store.steampowered.com/login/?redir=account%2F&l=french'
const catalog='https://api.steampowered.com/IStoreBrowseService/GetItems/v1/'
const cache=new Map()

async function json(request,url,options){
  const response=await request(url,{...options,signal:AbortSignal.timeout(12000)})
  if(!response.ok)throw Error('Steam indisponible')
  return response.json()
}

function artwork(id,file){
  if(typeof file==='string'&&/^[\w./-]+$/.test(file)&&!file.includes('..'))
    return 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/'+id+'/'+file
}

async function sync(games,request,publicRequest=fetch){
  const {rgOwnedApps}=await json(request,'https://store.steampowered.com/dynamicstore/userdata/',{
    credentials:'include',cache:'no-store',redirect:'error'
  })
  if(!Array.isArray(rgOwnedApps))throw Error('Bibliothèque indisponible')
  const owned=new Set(rgOwnedApps.filter(id=>Number.isSafeInteger(id)&&id>0))
  if(!owned.size)return 'empty'
  const local=new Map(games.map(game=>[Number(game.id),game]))
  const missing=[...owned].filter(id=>!cache.has(id)&&!local.get(id)?.cover)
  let partial=false
  for(let i=0;i<missing.length;i+=50){
    const batch=missing.slice(i,i+50)
    const input={ids:batch.map(appid=>({appid})),context:{language:'french',country_code:'FR'},data_request:{include_assets:true}}
    try{
      const {response}=await json(publicRequest,catalog+'?input_json='+encodeURIComponent(JSON.stringify(input)),{credentials:'omit'})
      for(const item of response.store_items){
        const {appid:id,name,type,assets={}}=item
        if(!batch.includes(id))continue
        // Exclure les DLC, démos, bandes-son et outils.
        if(item.success!==1||!name||typeof name!=='string'){partial=true;continue}
        if(type!==0&&type!==6){cache.set(id,null);continue}
        cache.set(id,{name,cover:artwork(id,assets.library_capsule||assets.header),
          hero:artwork(id,assets.library_hero||assets.header),logo:artwork(id,assets.library_logo||'logo.png')})
      }
      if(batch.some(id=>!cache.has(id)))partial=true
    }catch{partial=true;break}
  }
  for(const id of owned){
    const info=cache.get(id)
    if(!info)continue
    const game=local.get(id)
    if(game){
      for(const key of ['cover','hero','logo'])game[key]||=info[key]
    }else games.push({...info,id:String(id),installed:false,played:0,minutes:0,size:0,owners:[]})
  }
  return partial?'partial':'ok'
}
module.exports={sync,partition,login}
