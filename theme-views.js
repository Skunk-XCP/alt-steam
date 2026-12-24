const palette=require('./palette')
let color='#9740ff'
const views=new Map()

// Each view owns its style handle. Do not retain obsolete themes across navigations.
async function update(wc,state){
  const revision=++state.revision
  const props=Object.entries(palette(color)).map(([k,v])=>k+':'+v+'!important').join(';')
  const key=props?await wc.insertCSS(':root{'+props+'}',{cssOrigin:'user'}):null
  if(wc.isDestroyed())return
  if(revision!==state.revision){
    if(key)await wc.removeInsertedCSS(key)
    return
  }
  const previous=state.key
  state.key=key
  if(previous)await wc.removeInsertedCSS(previous)
}
function attach(wc,allowed=()=>true){
  const state={revision:0,key:null}
  wc.on('did-start-navigation',(_,url,inPlace,main)=>{
    if(!main||inPlace)return
    state.revision++
    state.key=null
    views.delete(wc)
  })
  wc.on('dom-ready',()=>{
    if(!allowed(new URL(wc.getURL())))return
    views.set(wc,state)
    update(wc,state).catch(console.error)
  })
  wc.once('destroyed',()=>views.delete(wc))
}
function setColor(hex){
  if(typeof hex!=='string'||!/^#[\da-f]{6}$/i.test(hex))throw Error('Couleur invalide')
  color=hex
  for(const [wc,state] of views)update(wc,state).catch(console.error)
}
module.exports={attach,setColor}
