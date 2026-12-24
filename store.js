const {WebContentsView}=require('electron')
const glow=require('node:fs').readFileSync(require('node:path').join(__dirname,'glow.css'),'utf8')
const storeTheme=glow+`
  :is(button:enabled,[role="button"],input[type="submit"],a[class*="btnv6_"],
      .tab_item,.store_capsule,.game_capsule,.small_cap,.search_result_row):is(:hover,:focus-visible),
  :is(input[type="search"],#store_nav_search_term):focus {
    box-shadow:var(--alt-glow)!important;
  }`
const shop='https://store.steampowered.com/?l=french'
const news='https://store.steampowered.com/news/?l=french'
const allowed=new Set(['https://store.steampowered.com','https://login.steampowered.com','https://checkout.steampowered.com','https://steamcommunity.com','https://help.steampowered.com'])

module.exports=function attachStore(win){
  let view,home,paused=false,ready=false
  function resize(){
    if(!view)return
    const [width,height]=win.getContentSize()
    view.setBounds({x:0,y:78,width,height:height-78})
  }
  function close(){
    if(!view)return
    const wc=view.webContents
    if(!win.isDestroyed())win.contentView.removeChildView(view)
    view=null
    if(!wc.isDestroyed())wc.close()
  }
  win.on('resize',resize)
  win.on('closed',close)
  win.webContents.on('did-start-loading',close)
  return async command=>{
    if(command==='pause'||command==='resume'){
      paused=command==='pause'
      view?.setVisible(ready&&!paused)
      return
    }
    if(command==='close')return close()
    if(command==='news'||command==='open'){
      const target=command==='news'?news:shop
      if(home!==target)close()
      home=target
    }
    if(!view){
      if(command!=='open'&&command!=='news')return
      view=new WebContentsView({webPreferences:{partition:'alt-store',sandbox:true,contextIsolation:true,nodeIntegration:false}})
      view.setBackgroundColor('#0c1020')
      ready=false
      view.setVisible(false)
      win.contentView.addChildView(view)
      resize()
      const wc=view.webContents
      const isStore=url=>url.origin==='https://store.steampowered.com' &&
        /^\/(?:$|(?:news|app|bundle|sub|search|category|genre|specials|wishlist|explore|sale)(?:\/|$))/.test(url.pathname)
      require('./theme-views').attach(wc,isStore)
      wc.on('dom-ready',()=>{
        const url=new URL(wc.getURL())
        if(isStore(url)){
          wc.insertCSS(storeTheme,{cssOrigin:'user'}).catch(console.error)
        }
      })
      const block=(e,url)=>{if(!allowed.has(new URL(url).origin))e.preventDefault()}
      wc.on('will-navigate',block)
      wc.on('will-redirect',block)
      wc.setWindowOpenHandler(()=>({action:'deny'}))
      wc.session.setPermissionRequestHandler((_,__,cb)=>cb(false))
      wc.session.setPermissionCheckHandler(()=>false)
      wc.once('dom-ready',()=>{if(view?.webContents===wc){ready=true;view.setVisible(!paused)}})
      try{await wc.loadURL(home)}
      catch(err){
        if(view?.webContents===wc&&err.code!=='ERR_ABORTED'){close();throw err}
      }
      return
    }
    const wc=view.webContents
    if(command==='back'&&wc.navigationHistory.canGoBack())wc.navigationHistory.goBack()
    if(command==='home')await wc.loadURL(home)
    if(command==='reload')wc.reload()
  }
}
