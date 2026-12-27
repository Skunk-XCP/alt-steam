const { app, BrowserWindow, WebContentsView, dialog, shell, Menu, screen } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const theme = ['glow.css','chat.css'].map(file=>fs.readFileSync(path.join(__dirname,file),'utf8')).join('\n')
const home = 'https://steamcommunity.com/chat/'
const allowed = new Set(['https://steamcommunity.com','https://login.steampowered.com','https://store.steampowered.com'])

function createChat(test) {
  const floatingSize=require('./window-size')('conversation-size')
  const preferences=path.join(app.getPath('userData'),'chat-layout.json')
  let saved={}
  try{saved=JSON.parse(fs.readFileSync(preferences,'utf8'))||{}}catch{}
  let right=saved.right===true, compact=saved.compact===true, pending=compact
  const valid=(n,min,fallback)=>Number.isInteger(n)&&n>=min&&n<=10000?n:fallback
  let fullWidth=valid(saved.fullWidth,730,960),listWidth=valid(saved.listWidth,320,360)
  const display=screen.getAllDisplays().find(d=>d.id===saved.displayId)||screen.getPrimaryDisplay()
  const area=display.workArea
  const width=Math.min(area.width,compact?listWidth:fullWidth)
  const height=Math.min(area.height,valid(saved.height,520,730))
  const clamp=(n,max)=>Math.max(0,Math.min(n,max))
  const initialPosition=Number.isSafeInteger(saved.left)&&Number.isSafeInteger(saved.top)?{
    x:area.x+clamp(saved.left,area.width-width),
    y:area.y+clamp(saved.top,area.height-height)
  }:{}
  function remember(){
    const bounds=win.getNormalBounds()
    const {width,height,x,y}=bounds
    const {id:displayId,workArea}=screen.getDisplayMatching(bounds)
    const left=x-workArea.x,top=y-workArea.y
    if(compact)listWidth=width
    else fullWidth=width
    try{fs.writeFileSync(preferences,JSON.stringify({right,fullWidth,listWidth,compact,height,displayId,left,top}))}
    catch(error){console.warn('Disposition du chat non enregistrée',error.message)}
  }
  const win = new BrowserWindow({
    icon:path.join(__dirname,'alt-steam-neon.ico'),
    show:false,...initialPosition,width,height,minWidth:compact?320:730, minHeight:520,
    backgroundColor:'#0b0a19', titleBarStyle:'hidden',
    webPreferences:{preload:path.join(__dirname,'preload.js'),sandbox:true,contextIsolation:true,nodeIntegration:false}
  })
  require('./window-controls')(win)
  win.setMenu(null)
  const panels=new Set()
  // Filtres externes conservés pour les tests, désactivés dans le client.
  const externalFriends=test&&process.argv.includes('--check-social')
  const social=externalFriends?require('./social-view')(win,test):null
  let primary
  let preview
  const isChat=url=>url.origin==='https://steamcommunity.com' && /^\/chat(\/|$)/.test(url.pathname)
  require('./theme-views').attach(win.webContents)
  function size(panel){
    const [width,height]=panel.host.getContentSize()
    panel.view.setBounds({x:0,y:48,width,height:Math.max(0,height-48)})
  }
  function resize(){if(primary?.host===win)size(primary)}
  win.on('resize',resize)
  let expansion
  function setCompact(value){
    pending=value
    if(win.isDestroyed()||win.isMinimized()||win.isFullScreen())return
    if(win.isMaximized()){
      if(value)win.unmaximize()
      return
    }
    if(compact===value)return
    const bounds=win.getBounds()
    const area=screen.getDisplayMatching(bounds).workArea
    if(compact)listWidth=bounds.width
    else fullWidth=bounds.width
    compact=value
    const min=compact?320:730
    const width=Math.max(min,Math.min(area.width,compact?listWidth:fullWidth))
    // Une ouverture près du bord peut décaler la fenêtre pour faire tenir le chat.
    // Annuler ce décalage si l’utilisateur n’a pas déplacé la fenêtre entre-temps.
    const restore=compact&&expansion&&expansion.right===right&&
      expansion.x===bounds.x&&expansion.y===bounds.y&&expansion.width===bounds.width
    const anchor=restore?expansion.listX:right?bounds.x+bounds.width-width:bounds.x
    const x=Math.max(area.x,Math.min(anchor,area.x+area.width-width))
    win.setMinimumSize(min,520)
    win.setBounds({...bounds,x,width})
    expansion=compact?null:{...win.getBounds(),listX:bounds.x,right}
    resize()
  }
  for(const event of ['unmaximize','restore','leave-full-screen']){
    win.on(event,()=>setImmediate(()=>setCompact(pending)))
  }
  win.on('resized',remember)
  win.on('moved',remember)
  win.on('close',remember)
  const layoutPage=url=>isChat(url)||(test&&url.protocol==='data:')
  function sendSide(){
    win.webContents.executeJavaScript("document.querySelector('#swap').setAttribute('aria-pressed',"+right+")")
    for(const panel of panels)if(panel.ready)panel.wc.send('alt-side',right)
  }
  function attach(panel,host){
    if(panel.host)panel.host.contentView.removeChildView(panel.view)
    panel.host=host
    host.contentView.addChildView(panel.view)
    panel.view.setVisible(true)
    host.remote=panel.wc
    if(host===win){primary=panel;social?.attach(panel)}
    if(panel.ready)panel.wc.send('alt-floating',host!==win)
    size(panel)
  }
  const members=host=>[...panels].filter(p=>p.host===host)
  const active=host=>members(host).find(p=>p.wc===host.remote)
  function tabs(host){
    if(!host||host.isDestroyed())return
    const group=members(host)
    host.webContents.send('conversation-tabs',group.length<2?[]:group.map((p,i)=>({
      id:p.wc.id,label:p.label||'Discussion '+(i+1),active:p.wc===host.remote
    })))
  }
  function activate(panel,focus=true){
    const host=panel.host
    if(host===win&&primary!==panel){
      primary=panel
      social?.attach(panel)
    }
    host.remote=panel.wc
    for(const p of members(host))p.view.setVisible(p===panel)
    size(panel)
    tabs(host)
    if(focus&&!test){host.show();panel.wc.focus()}
  }
  function remaining(host){
    const next=active(host)||members(host)[0]
    if(next)activate(next)
    else if(host!==win)host.destroy()
  }
  function discard(panel){
    if(preview?.panel===panel)stopPreview()
    panels.delete(panel)
    panel.host?.contentView.removeChildView(panel.view)
    if(!panel.wc.isDestroyed())panel.wc.close()
  }
  function dock(host,whole=true){
    if(win.isDestroyed()||host.isDestroyed())return
    host.saveSize()
    const panel=active(host)
    if(!panel)return
    if(panel.empty){
      discard(panel)
      remaining(host)
      return
    }
    if(primary.empty){
      win.webContents.send('list-status','')
      discard(primary)
    }
    for(const item of whole?members(host):[panel])attach(item,win)
    remaining(host)
    if(win.isMinimized())win.restore()
    setCompact(false)
    activate(panel)
  }
  function position(point,width,height){
    const area=screen.getDisplayNearestPoint(point).workArea
    const x=Math.max(area.x,Math.min(point.x-80,area.x+area.width-width))
    const y=Math.max(area.y,Math.min(point.y-68,area.y+area.height-height))
    return {x,y,width,height}
  }
  function contains(host,point){
    const b=host.getBounds()
    return !host.isMinimized()&&point.x>=b.x&&point.x<b.x+b.width&&point.y>=b.y&&point.y<b.y+b.height
  }
  // Le survol et le dépôt doivent désigner exactement la même fenêtre.
  function mergeTarget(panel,point){
    if(panel.host===win||active(panel.host)!==panel)return null
    return BrowserWindow.getAllWindows().find(w=>w!==panel.host&&w!==win&&
      !w.isDestroyed()&&(test||w.isVisible())&&active(w)?.ready&&contains(w,point))||null
  }
  function stopPreview(){
    if(!preview)return
    clearInterval(preview.timer)
    if(!preview.ghost.isDestroyed())preview.ghost.destroy()
    preview=null
  }
  function dragBounds(panel,point){
    const {width,height}=panel.host.getBounds()
    if(panel!==primary)return position(point,width,height)
    const size=floatingSize.read(Math.max(440,width-listWidth),height,400,420,screen.getDisplayNearestPoint(point))
    return position(point,size.width,size.height)
  }
  function startPreview(panel){
    if(preview||panel.empty||!panel.host)return
    const ghost=new BrowserWindow({
      ...dragBounds(panel,screen.getCursorScreenPoint()),show:false,frame:false,
      skipTaskbar:true,focusable:false,alwaysOnTop:true,opacity:0.62,
      transparent:true,backgroundColor:'#00000000',webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}
    })
    ghost.setIgnoreMouseEvents(true)
    require('./theme-views').attach(ghost.webContents)
    let target=null
    function follow(){
      if(ghost.isDestroyed()||panel.host.isDestroyed())return stopPreview()
      const point=preview.testPoint||screen.getCursorScreenPoint()
      const next=mergeTarget(panel,point)
      if(next!==target){
        target=next
        ghost.setOpacity(target?1:0.62)
        ghost.webContents.executeJavaScript("document.body.classList.toggle('merge',"+!!target+")").catch(()=>{})
        if(!target)ghost.setBounds(dragBounds(panel,point))
      }
      if(target){
        const bounds=target.getBounds(),current=ghost.getBounds()
        if(Object.keys(bounds).some(k=>bounds[k]!==current[k]))ghost.setBounds(bounds)
      }else{
        const {x,y}=dragBounds(panel,point)
        ghost.setPosition(x,y)
      }
    }
    preview={panel,ghost}
    ghost.loadFile('chat.html',{hash:'preview'}).then(()=>{
      if(preview?.ghost!==ghost||ghost.isDestroyed())return
      follow()
      preview.timer=setInterval(follow,16)
      if(!test)ghost.showInactive()
    }).catch(()=>{if(preview?.ghost===ghost)stopPreview()})
  }
  function drop(panel,point){
    const host=panel.host
    if(panel.empty||!panel.ready||!host)return
    if(host!==win){
      if(active(host)!==panel)return
      const target=mergeTarget(panel,point)
      if(target){
        stopPreview()
        attach(panel,target)
        remaining(host)
        activate(panel)
        return
      }
      if(contains(win,point))return dock(host,false)
      if(contains(host,point))return
      if(members(host).length===1)return host.setBounds(dragBounds(panel,point))
      stopPreview()
      floatPanel(panel,point)
      remaining(host)
      return
    }
    if(contains(host,point))return
    if(members(win).length>1){
      stopPreview()
      floatPanel(panel,point)
      remaining(win)
      return
    }
    // La discussion est déjà chargée. Ne jamais bloquer son déplacement sur Steam.
    stopPreview()
    floatPanel(panel,point)
    const list=createPanel(true)
    attach(list,win)
    setCompact(true)
    list.view.setVisible(false)
    win.webContents.send('list-status','Chargement des amis…')
    list.wc.loadURL(test?panel.wc.getURL():home).catch(error=>{
      if(primary!==list||win.isDestroyed()||list.wc.isDestroyed()||error.code==='ERR_ABORTED')return
      list.view.setVisible(false)
      win.webContents.send('list-status','Liste indisponible. Utilise « Recharger le chat » dans le menu ⋯.')
    })
  }
  function floatPanel(panel,point){
    const floating=new BrowserWindow({
      ...dragBounds(panel,point),
      minWidth:400,minHeight:420,show:false,icon:path.join(__dirname,'alt-steam-neon.ico'),
      titleBarStyle:'hidden',backgroundColor:'#0b0a19',
      webPreferences:{preload:path.join(__dirname,'preload.js'),sandbox:true,contextIsolation:true,nodeIntegration:false}
    })
    require('./window-controls')(floating)
    floating.setMenu(null)
    floating.saveSize=floatingSize.track(floating)
    require('./theme-views').attach(floating.webContents)
    floating.webContents.setWindowOpenHandler(()=>({action:'deny'}))
    floating.webContents.on('will-navigate',(e,url)=>{
      e.preventDefault()
      if(url==='https://alt.invalid/dock')dock(floating)
    })
    bindTabs(floating)
    floating.on('resize',()=>{
      const current=active(floating)
      if(current)size(current)
    })
    floating.on('close',()=>{
      for(const current of members(floating))discard(current)
    })
    attach(panel,floating)
    floating.loadFile('chat.html',{hash:'dock'}).then(()=>{
      if(!floating.isDestroyed()&&active(floating))activate(active(floating))
    }).catch(()=>dock(floating))
  }
  function bindTabs(host){
    host.webContents.ipc.on('conversation-tab',(event,id,action)=>{
      if(event.senderFrame!==host.webContents.mainFrame)return
      const selected=members(host).find(p=>p.wc.id===id)
      if(!selected)return
      if(action==='select')activate(selected)
      if(action==='drag'){activate(selected,false);startPreview(selected)}
      if(action==='drop'&&preview?.panel===selected)drop(selected,screen.getCursorScreenPoint())
      if(action==='cancel'&&preview?.panel===selected)stopPreview()
    })
  }
  bindTabs(win)
  function createPanel(listOnly=false){
    const additionalArguments=test?['--alt-layout-test']:[]
    if(social)additionalArguments.push('--alt-social')
    if(listOnly)additionalArguments.push('--alt-friends-only')
    const view=new WebContentsView({webPreferences:{
      preload:path.join(__dirname,'chat-layout.js'),additionalArguments,
      partition:'persist:steamchat',sandbox:true,contextIsolation:true,nodeIntegration:false
    }})
    const wc=view.webContents
    const panel={view,wc,empty:true,ready:false}
    panels.add(panel)
    require('./theme-views').attach(wc,isChat)
    view.setBackgroundColor('#0b0a19')
    wc.session.setPermissionRequestHandler((_,__,cb)=>cb(false))
    wc.session.setPermissionCheckHandler(()=>false)
    wc.setWindowOpenHandler(()=>({action:'deny'}))
    function limit(event,url){
      if(!allowed.has(new URL(url).origin))event.preventDefault()
    }
    wc.on('will-navigate',limit)
    wc.on('will-redirect',limit)
    const validEvent=e=>panels.has(panel)&&e.senderFrame===wc.mainFrame&&layoutPage(new URL(wc.getURL()))
    wc.ipc.on('alt-tab-label',(event,label)=>{
      if(!validEvent(event)||typeof label!=='string')return
      panel.label=label.slice(0,64)
      tabs(panel.host)
    })
    function closeEmpty(){
      const host=panel.host
      if(!host)return
      if(host===win){
        if(members(win).length===1)return setCompact(true)
        discard(panel)
        remaining(win)
        return
      }
      if(active(host)===panel)dock(host)
      else {discard(panel);tabs(host)}
    }
    if(social)wc.ipc.on('social-position',(e,pos)=>{
      if(validEvent(e))social.position(panel,pos)
    })
    wc.ipc.on('alt-compact',(event,value)=>{
      if(!validEvent(event)||typeof value!=='boolean')return
      panel.empty=value
      if(value)closeEmpty()
      else if(panel===primary)setCompact(false)
    })
    wc.ipc.on('alt-drag-start',event=>{
      if(validEvent(event))startPreview(panel)
    })
    if(test)wc.ipc.on('alt-test-point',(event,x,y)=>{
      if(validEvent(event)&&preview?.panel===panel)preview.testPoint={x,y}
    })
    wc.ipc.on('alt-drag-end',event=>{
      if(validEvent(event)&&preview?.panel===panel)stopPreview()
    })
    wc.on('did-start-navigation',(_,url,inPlace,main)=>{
      if(!main||inPlace)return
      panel.ready=false
      social?.position(panel,null)
      if(preview?.panel===panel)stopPreview()
    })
    wc.ipc.on('alt-tab-drop',(event,x,y)=>{
      if(!validEvent(event)||!Number.isInteger(x)||!Number.isInteger(y))return
      drop(panel,test?{x,y}:screen.getCursorScreenPoint())
    })
    wc.on('dom-ready',()=>{
      if(!panels.has(panel))return
      if(panel===primary&&!win.isDestroyed()){
        win.webContents.send('list-status','')
        panel.view.setVisible(true)
      }
      panel.ready=layoutPage(new URL(wc.getURL()))
      if(panel.ready){
        wc.insertCSS(theme,{cssOrigin:'user'}).catch(console.error)
        wc.send('alt-side',right)
        wc.send('alt-floating',!!panel.host&&panel.host!==win)
      }else if(panel===primary)setCompact(false)
      else {panel.empty=true;closeEmpty()}
    })
    return panel
  }
  attach(createPanel(),win)
  function closeDetached(){
    stopPreview()
    for(const host of new Set([...panels].map(p=>p.host))){
      if(!host||host===win||host.isDestroyed())continue
      host.saveSize()
      for(const panel of members(host))discard(panel)
      host.destroy()
    }
  }
  win.on('closed',()=>{
    closeDetached()
    for(const p of panels)if(!p.wc.isDestroyed())p.wc.close()
    panels.clear()
  })
  async function load(){
    const wc=primary.wc
    try {await wc.loadURL(home)}
    catch(err){
      if(test) throw err
      if(wc.isDestroyed()||err.code==='ERR_ABORTED')return
      const {response}=await dialog.showMessageBox(win,{message:'Chat web indisponible',
        buttons:['Ouvrir les amis dans Steam','Fermer'],cancelId:1})
      if(response===0) await shell.openExternal('steam://open/friends')
      if(!win.isDestroyed())win.close()
    }
  }
  const menu = Menu.buildFromTemplate([
    {label:'Recharger le chat',click:load},
    {label:'Ouvrir la liste dans Steam',click:()=>shell.openExternal('steam://open/friends')},
    {type:'separator'},
    {label:'Déconnecter ce compte d’Umbra…',click:async()=>{
      const {response}=await dialog.showMessageBox(win,{message:'Effacer la session web du chat sur ce PC ?',
        detail:'Le client Steam restera connecté.',buttons:['Annuler','Déconnecter'],cancelId:0})
      const wc=primary.wc
      if(response!==1||wc.isDestroyed())return
      closeDetached()
      for(const p of members(win))if(p!==primary)discard(p)
      tabs(win)
      await wc.loadURL('about:blank')
      await wc.session.clearStorageData()
      await load()
    }}
  ])
  // Seul le bandeau local peut ouvrir le menu. Le site Steam reste isolé.
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',(e,url)=>{
    e.preventDefault()
    if(url==='https://alt.invalid/options')menu.popup({window:win})
    if(url==='https://alt.invalid/swap'){
      right=!right
      remember()
      sendSide()
    }
  })
  win.ready = win.loadFile('chat.html').then(()=>{
    if(win.isDestroyed())return
    sendSide()
    if(!test)win.show()
    return load()
  })
  return win
}
module.exports={createChat,theme}

