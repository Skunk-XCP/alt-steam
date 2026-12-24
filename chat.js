const { BrowserWindow, WebContentsView, dialog, shell, Menu } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const theme = ['glow.css','chat.css'].map(file=>fs.readFileSync(path.join(__dirname,file),'utf8')).join('\n')
const home = 'https://steamcommunity.com/chat/'
const allowed = new Set(['https://steamcommunity.com','https://login.steampowered.com','https://store.steampowered.com'])

function createChat(test) {
  const win = new BrowserWindow({
    icon:path.join(__dirname,'alt-steam-neon.ico'),
    show:false, width:960, height:730, minWidth:730, minHeight:520,
    backgroundColor:'#0b0a19', titleBarStyle:'hidden',
    titleBarOverlay:{color:'#0b0a19',symbolColor:'#c9cbd1',height:48},
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}
  })
  win.setMenu(null)
  const view = new WebContentsView({webPreferences:{
    partition:'persist:steamchat',sandbox:true,contextIsolation:true,nodeIntegration:false
  }})
  const wc = win.remote = view.webContents
  const isChat=url=>url.origin==='https://steamcommunity.com' && /^\/chat(\/|$)/.test(url.pathname)
  require('./theme-views').attach(win.webContents)
  require('./theme-views').attach(wc,isChat)
  view.setBackgroundColor('#0b0a19')
  win.contentView.addChildView(view)
  function resize(){
    const [width,height] = win.getContentSize()
    view.setBounds({x:0,y:48,width,height:height-48})
  }
  resize()
  win.on('resize',resize)
  win.on('closed',()=>{if(!wc.isDestroyed())wc.close()})
  wc.session.setPermissionRequestHandler((_,__,cb)=>cb(false))
  wc.session.setPermissionCheckHandler(()=>false)
  wc.setWindowOpenHandler(()=>({action:'deny'}))
  function limit(event,url){
    if(!allowed.has(new URL(url).origin)) event.preventDefault()
  }
  wc.on('will-navigate',limit)
  wc.on('will-redirect',limit)
  wc.on('dom-ready',()=>{
    const url = new URL(wc.getURL())
    if(isChat(url)){
      wc.insertCSS(theme,{cssOrigin:'user'}).catch(console.error)
    }
  })
  async function load(){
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
      if(response!==1||wc.isDestroyed())return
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
  })
  win.ready = win.loadFile('chat.html').then(()=>{
    if(win.isDestroyed())return
    if(!test)win.show()
    return load()
  })
  return win
}
module.exports={createChat,theme}

