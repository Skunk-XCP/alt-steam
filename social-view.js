const {WebContentsView,shell,app,safeStorage}=require('electron')
const path=require('node:path')
const {readFriends,ubisoftHistory}=require('./friends')
const {openClient}=require('./platforms')

// Les contacts externes restent dans cette vue locale, hors du DOM Steam.
module.exports=function socialView(win,test){
  const view=new WebContentsView({webPreferences:{
    preload:path.join(__dirname,'preload.js'),sandbox:true,contextIsolation:true,nodeIntegration:false
  }})
  const wc=view.webContents
  wc.setWindowOpenHandler(()=>({action:'deny'}))
  wc.on('will-navigate',e=>e.preventDefault())
  require('./theme-views').attach(wc)
  view.setVisible(false)
  view.setBackgroundColor('#141329')
  const services=['ubisoft','ea','battle','gog','epic']
  const history=ubisoftHistory(app.getPath('userData'),safeStorage)
  let lastData={}
  function publish(data){
    const group=history.resolve(data.ubisoft)
    if(group)data.ubisoft=group
    lastData=data
    wc.send('social-data',data)
  }
  let useOCR=false,revision=0
  let current,height=40,space=0,filter='all',ready=false,busy=false,closed=false
  function layout(){
    if(closed)return
    const pos=current?.position
    if(!ready||!pos||current.wc.isDestroyed()){
      view.setVisible(false)
      return
    }
    const [x,y,width,bottom]=pos
    const [w,h]=win.getContentSize()
    const available=Math.min(bottom,h-48)-y
    if(x<0||y<0||width<170||x+width>w+1||available<40){view.setVisible(false);return}
    const size=height===-1?available:Math.min(height,Math.max(40,available-178))
    const margin=height===-1?40:size
    if(space!==margin){
      current.wc.send('social-space',margin)
      space=margin
    }
    view.setBounds({x,y:y+48,width:Math.min(width,w-x),height:size})
    view.setVisible(true)
  }
  async function refresh(){
    if(busy||closed||!ready||!current?.position||filter==='steam'||(!test&&(!win.isVisible()||win.isMinimized())))return
    const request=revision
    busy=true
    try{
      const data=test?{}:await readFriends(useOCR)
      if(!closed&&request===revision)publish(data)
    }catch{if(!closed&&request===revision)publish(Object.fromEntries(services.map(id=>[id,{running:true,friends:[]}])))}
    finally{busy=false;if(request!==revision)refresh()}
  }
  wc.ipc.on('social-ea',(_,enabled)=>{
    if(typeof enabled!=='boolean'||filter!=='ea')return
    useOCR=enabled
    revision++
    refresh()
  })
  wc.ipc.on('social-layout',(_,value)=>{
    if(![-1,40,86,132,178].includes(value))return
    height=value
    layout()
  })
  wc.ipc.on('social-filter',(_,key)=>{
    if(!['steam','all',...services].includes(key))return
    filter=key
    refresh()
  })
  wc.ipc.handle('social-open',(_,key)=>{
    if(!test&&services.includes(key))return openClient(key,shell)
  })
  wc.ipc.handle('social-forget-ubisoft',()=>{
    if(!lastData.ubisoft?.savedAt)return
    history.clear()
    revision++
    publish({...lastData,ubisoft:{running:lastData.ubisoft.running,friends:[]}})
  })
  const timer=setInterval(refresh,20000)
  win.on('focus',refresh)
  win.once('closed',()=>{
    closed=true
    clearInterval(timer)
    if(!wc.isDestroyed())wc.close()
  })
  wc.loadFile('social.html').then(()=>{if(!closed){ready=true;layout();publish({});refresh()}}).catch(console.error)
  if(test){win.social=view;win.publishTestContacts=publish}
  return {
    attach(panel){
      current=panel
      space=0
      win.contentView.addChildView(view)
      layout()
    },
    position(panel,pos){
      if(pos!==null&&(!Array.isArray(pos)||pos.length!==4||!pos.every(Number.isSafeInteger)))return
      const first=!panel.position
      panel.position=pos
      if(panel!==current)return
      if(first)space=0
      layout()
      if(first&&pos)refresh()
    }
  }
}
