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
  let preview, replacement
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
    host.remote=panel.wc
    if(host===win){primary=panel;social?.attach(panel)}
    if(panel.ready)panel.wc.send('alt-floating',host!==win)
    size(panel)
  }
  function discard(panel){
    if(preview?.panel===panel)stopPreview()
    panels.delete(panel)
    panel.host?.contentView.removeChildView(panel.view)
    if(!panel.wc.isDestroyed())panel.wc.close()
  }
  function dock(host){
    if(win.isDestroyed()||host.isDestroyed())return
    host.saveSize()
    const panel=[...panels].find(p=>p.host===host)
    if(!panel)return
    if(panel.empty){
      discard(panel)
      host.destroy()
      return
    }
    // Garder les deux vues vivantes si une autre discussion a été ouverte entre-temps.
    const previous=primary
    if(previous.empty)discard(previous)
    attach(panel,win)
    if(!previous.empty)attach(previous,host)
    else host.destroy()
    if(win.isMinimized())win.restore()
    setCompact(false)
    if(!test){win.show();panel.wc.focus()}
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
    if(preview||replacement||panel.empty||!panel.host)return
    const ghost=new BrowserWindow({
      ...dragBounds(panel,screen.getCursorScreenPoint()),show:false,frame:false,
      skipTaskbar:true,focusable:false,alwaysOnTop:true,opacity:0.62,
      backgroundColor:'#0b0a19',webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}
    })
    ghost.setIgnoreMouseEvents(true)
    require('./theme-views').attach(ghost.webContents)
    const timer=setInterval(()=>{
      if(ghost.isDestroyed()||panel.host.isDestroyed())return stopPreview()
      const {x,y}=dragBounds(panel,screen.getCursorScreenPoint())
      ghost.setPosition(x,y)
    },16)
    preview={panel,ghost,timer}
    ghost.loadFile('chat.html',{hash:'preview'}).then(()=>{
      if(!test&&!ghost.isDestroyed())ghost.showInactive()
    }).catch(()=>{if(preview?.ghost===ghost)stopPreview()})
  }
  function cancelReplacement(){
    if(!replacement)return
    clearTimeout(replacement.timeout)
    discard(replacement.list)
    replacement=null
    stopPreview()
  }
  function drop(panel,point){
    const host=panel.host
    if(panel.empty||!panel.ready||!host||replacement)return
    if(host!==win&&contains(win,point))return dock(host)
    if(contains(host,point))return
    if(host!==win)return host.setBounds(dragBounds(panel,point))
    // Garder la vue originale à l'écran jusqu'à ce que les contacts soient prêts.
    const list=createPanel(true)
    list.view.setBounds({x:0,y:0,width:listWidth,height:win.getContentSize()[1]-48})
    if(preview){
      clearInterval(preview.timer)
      preview.ghost.setBounds(dragBounds(panel,point))
      preview.ghost.webContents.executeJavaScript("document.querySelector('#preview').textContent='Détachement…'").catch(()=>{})
    }
    const fail=()=>{
      if(replacement?.list!==list)return
      cancelReplacement()
      if(!test&&!win.isDestroyed())dialog.showMessageBox(win,{message:'Liste d’amis indisponible. La conversation reste ouverte ici.'})
    }
    replacement={panel,list,point,timeout:setTimeout(fail,15000)}
    list.wc.loadURL(test?panel.wc.getURL():home).catch(fail)
  }
  function detach(){
    const {panel,list,point,timeout}=replacement
    if(panel!==primary||panel.empty||!panel.ready)return cancelReplacement()
    clearTimeout(timeout)
    replacement=null
    stopPreview()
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
    floating.on('resize',()=>{
      const current=[...panels].find(p=>p.host===floating)
      if(current)size(current)
    })
    floating.on('close',()=>{
      const current=[...panels].find(p=>p.host===floating)
      if(current)discard(current)
    })
    attach(panel,floating)
    attach(list,win)
    setCompact(true)
    floating.loadFile('chat.html',{hash:'dock'}).then(()=>{
      if(!test&&!floating.isDestroyed()){floating.show();panel.wc.focus()}
    }).catch(()=>dock(floating))
  }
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
    if(social)wc.ipc.on('social-position',(e,pos)=>{
      if(validEvent(e))social.position(panel,pos)
    })
    wc.ipc.on('alt-compact',(event,value)=>{
      if(!validEvent(event)||typeof value!=='boolean')return
      panel.empty=value
      if(panel===replacement?.list){
        if(value)detach()
        return
      }
      if(value&&replacement?.panel===panel)cancelReplacement()
      if(panel===primary)setCompact(value)
      else if(value)dock(panel.host)
    })
    wc.ipc.on('alt-drag-start',event=>{
      if(validEvent(event))startPreview(panel)
    })
    wc.ipc.on('alt-drag-end',event=>{
      if(validEvent(event)&&preview?.panel===panel&&!replacement)stopPreview()
    })
    wc.on('did-start-navigation',(_,url,inPlace,main)=>{
      if(!main||inPlace)return
      panel.ready=false
      social?.position(panel,null)
      if(replacement?.panel===panel)cancelReplacement()
      if(preview?.panel===panel)stopPreview()
    })
    wc.ipc.on('alt-tab-drop',(event,x,y)=>{
      if(!validEvent(event)||!Number.isInteger(x)||!Number.isInteger(y))return
      drop(panel,test?{x,y}:screen.getCursorScreenPoint())
    })
    wc.on('dom-ready',()=>{
      if(!panels.has(panel))return
      panel.ready=layoutPage(new URL(wc.getURL()))
      if(panel.ready){
        wc.insertCSS(theme,{cssOrigin:'user'}).catch(console.error)
        wc.send('alt-side',right)
        wc.send('alt-floating',!!panel.host&&panel!==primary)
      }else if(panel===replacement?.list)cancelReplacement()
      else if(panel===primary)setCompact(false)
      else {panel.empty=true;dock(panel.host)}
    })
    return panel
  }
  attach(createPanel(),win)
  function closeDetached(){
    cancelReplacement()
    stopPreview()
    for(const panel of panels)if(panel!==primary){
      panel.host.saveSize()
      discard(panel)
      panel.host.destroy()
    }
  }
  win.on('closed',()=>{
    closeDetached()
    if(!primary.wc.isDestroyed())primary.wc.close()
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
    {label:'Déconnecter ce compte d’Alt Steam…',click:async()=>{
      const {response}=await dialog.showMessageBox(win,{message:'Effacer la session web du chat sur ce PC ?',
        detail:'Le client Steam restera connecté.',buttons:['Annuler','Déconnecter'],cancelId:0})
      const wc=primary.wc
      if(response!==1||wc.isDestroyed())return
      closeDetached()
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

