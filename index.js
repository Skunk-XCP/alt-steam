const {app, BrowserWindow, ipcMain, protocol, shell, net, dialog, Tray, Menu} = require('electron')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const fs = require('node:fs')
const {scan,downloads} = require('./library')
const platforms=require('./platforms')
const smoke = process.argv.includes('--smoke')
const {createChat} = require('./chat')
const appId='AltSteam.Launcher'
const icon=path.join(__dirname,'alt-steam-neon.ico')
if(process.platform==='win32')app.setAppUserModelId(appId)
// Keep the original Chromium profile and partition paths even after the brand change.
const profilePath=smoke?fs.mkdtempSync(path.join(app.getPath('temp'),'alt-test-')):
  path.join(app.getPath('appData'),'Alt Steam')
fs.mkdirSync(profilePath,{recursive:true})
app.setPath('userData',profilePath)
app.setPath('sessionData',profilePath)
protocol.registerSchemesAsPrivileged([{scheme:'art',privileges:{standard:true,secure:true}}])
let main, chat, data, tray, quitting=false
// Les anciens installateurs transmettent la version, sans argument --updated.
const restarting=process.argv.includes('--updated')||process.argv.includes('--update-failed')||
  (app.isPackaged&&process.env.ALT_VERSION===app.getVersion()&&!!process.env.ALT_STAGE)
function showWindow(win){
  if(!win||win.isDestroyed())return
  if(win.isMinimized())win.restore()
  win.show()
  win.focus()
}
if(!smoke&&!process.argv.includes('--shortcut')){
  if(!app.requestSingleInstanceLock())app.exit(0)
  app.on('second-instance',()=>showWindow(main))
}
app.on('before-quit',()=>{quitting=true})
app.on('will-quit',()=>tray?.destroy())
function findSteam(){
  const paths=[process.env.STEAM_PATH]
  if(process.platform==='win32'){
    try{
      const reg=path.join(process.env.SystemRoot,'System32','reg.exe')
      const output=require('node:child_process').execFileSync(reg,
        ['query',String.raw`HKCU\Software\Valve\Steam`,'/v','SteamPath'],
        {windowsHide:true,encoding:'utf8',stdio:['ignore','pipe','ignore']})
      paths.push(output.match(/SteamPath\s+REG_SZ\s+(.+)/i)?.[1]?.trim())
    }catch{ /* Steam peut être installé sans clé utilisateur. */ }
  }
  paths.push(path.join(process.env['ProgramFiles(x86)']||'C:/Program Files (x86)','Steam'))
  const config=path.join(app.getPath('userData'),'steam-folder.txt')
  if(fs.existsSync(config))paths.splice(1,0,fs.readFileSync(config,'utf8').trim())
  return paths.find(folder=>folder&&path.isAbsolute(folder)&&fs.existsSync(path.join(folder,'steamapps')))
}
function openChat(){
  if (chat && !chat.isDestroyed())return showWindow(chat)
  chat = createChat(smoke)
  return chat.ready
}
app.whenReady().then(async()=>{
  if(process.platform==='win32' && process.argv.includes('--shortcut')){
    const file=path.join(__dirname,'Umbra.lnk')
    const shortcutIcon=icon
    const ok=shell.writeShortcutLink(file,'create',{
      target:process.execPath,cwd:__dirname,args:'"'+__dirname+'"',
      description:'Umbra',icon:shortcutIcon,iconIndex:0,appUserModelId:appId
    })
    if(!ok||shell.readShortcutLink(file).icon!==shortcutIcon) return app.exit(1)
    const pinned=path.join(app.getPath('appData'),'Microsoft/Windows/Start Menu/Programs/Umbra.lnk')
    if(fs.existsSync(pinned)){
      const before=shell.readShortcutLink(pinned)
      if(before.appUserModelId!==appId||before.target!==process.execPath)return app.exit(1)
      if(!shell.writeShortcutLink(pinned,'update',{icon:shortcutIcon,iconIndex:0}))return app.exit(1)
      const after=shell.readShortcutLink(pinned)
      if(after.icon!==shortcutIcon||after.args!==before.args||after.appUserModelId!==appId)return app.exit(1)
      console.log('Icône du menu Démarrer vérifiée')
    }
    if(!smoke)return app.quit()
  }
  const checkAccounts=smoke&&process.argv.includes('--check-accounts')
  const fresh=smoke&&(process.argv.includes('--check-connection')||checkAccounts)
  const online=require('./steam-online')
  const accountFile=path.join(app.getPath('userData'),'sync-steam')
  const account=()=>require('electron').session.fromPartition(online.partition)
  let root=fresh?undefined:findSteam()
  protocol.handle('art',req=>{
    const file = data?.images.get(new URL(req.url).pathname.slice(1))
    return file ? net.fetch(pathToFileURL(file).href) : new Response('',{status:404})
  })
  const mainSize=require('./window-size')('launcher-size',{position:true})
  main = new BrowserWindow({icon,...mainSize.read(1360,890,940,660),minWidth:940,minHeight:660,show:!smoke,
    titleBarStyle:'hidden',
    backgroundColor:'#0b0a19',webPreferences:{backgroundThrottling:!smoke,preload:path.join(__dirname,'preload.js'),sandbox:true,contextIsolation:true}})
  require('./window-controls')(main)
  main.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  main.webContents.on('will-navigate',e=>e.preventDefault())
  const store=require('./store')(main,()=>{
    fs.writeFileSync(accountFile,'1')
    main.webContents.send('steam-connected')
  })
  let installing=false,scanGeneration=0
  const accounts=require('./accounts').accounts(main,app.getPath('userData'))
  const updates=require('./updates')
  const portable=app.isPackaged&&process.platform==='win32'&&process.arch==='x64'&&!smoke
  ipcMain.handle('action',async(e,action,id)=>{
    if(e.senderFrame!==main.webContents.mainFrame) throw Error('Accès refusé')
    if(action==='account')return accounts.command(id)
    if(action==='openClient')return platforms.openClient(id,shell)
    if(action==='disconnect'){
      scanGeneration++
      fs.rmSync(accountFile,{force:true})
      await account().clearData()
      return
    }
    if(action==='getSteam')return shell.openExternal('https://store.steampowered.com/about/')
    if(action==='folder'){
      if(!smoke){
        const {filePaths}=await dialog.showOpenDialog(main,{
          title:'Sélectionne le dossier de Steam qui contient steamapps',properties:['openDirectory']})
        const folder=filePaths[0]
        if(folder&&fs.existsSync(path.join(folder,'steamapps'))){
          root=folder
          fs.writeFileSync(path.join(app.getPath('userData'),'steam-folder.txt'),root)
          return true
        }
      }
      return false
    }
    if(action==='scan'){
      const generation=++scanGeneration
      const libraries=accounts.scan()
      if(!fresh)root=findSteam()
      const external=fresh?Promise.resolve([]):platforms.discover().catch(error=>{console.warn('Import des plateformes indisponible',error.code);return null})
      const result=root?scan(root):{games:[],images:new Map(),skipped:0}
      let sync='off'
      if(fs.existsSync(accountFile)){
        sync=await online.sync(result.games,(url,options)=>account().fetch(url,options)).catch(()=>'error')
      }
      const items=await external
      if(!items)result.skipped++
      const extra=await libraries
      platforms.merge(result.games,[...(items||[]),...extra.items])
      if(generation===scanGeneration)data=result
      return {games:result.games,skipped:result.skipped,local:!!root,sync,battle:extra.state}
    }
    if(action==='chat') return openChat()
    if(action==='version')return app.getVersion()
    if(action==='updateMode')return {portable,failed:process.argv.includes('--update-failed')}
    if(action==='checkUpdate')return updates.check(app.getVersion())
    if(action==='installUpdate'){
      if(!portable||installing)throw Error('Mise à jour indisponible')
      installing=true
      try{
        await updates.install(app.getVersion(),id)
        app.quit()
      }catch{
        installing=false
        throw Error('Mise à jour impossible')
      }
      return
    }
    if(action==='releases')return shell.openExternal(require('./updates').releases)
    if(action==='theme')return require('./theme-views').setColor(id)
    if(action==='transfers')return root?downloads(root):{rows:[],skipped:1}
    if(action==='shop')return store(id)
    const links={friends:'steam://open/friends',downloads:'steam://open/downloads',store:'steam://store/'}
    if(Object.hasOwn(links,action)) return shell.openExternal(links[action])
    const game=data.games.find(g=>g.id===(action==='play'?id?.game:id))
    if(!game) throw Error('Application inconnue')
    if(action==='play'){
      const source=game.sources.find(s=>s.platform===id.platform)
      if(!source)throw Error('Plateforme inconnue')
      return platforms.launch(source,shell)
    }
    if(action==='details'&&game.sources.some(s=>s.platform==='steam'))return shell.openExternal('steam://nav/games/details/'+game.id)
  })
  mainSize.track(main)
  if(!smoke||process.argv.includes('--check-tray')){
    tray=new Tray(icon)
    tray.setToolTip('Umbra')
    tray.on('click',()=>showWindow(main))
    tray.setContextMenu(Menu.buildFromTemplate([
      {label:'Ouvrir Umbra',click:()=>showWindow(main)},
      {label:'Amis et chat',click:openChat},
      {type:'separator'},
      {label:'Quitter Umbra',click:()=>app.quit()}
    ]))
  }
  main.on('close',event=>{
    if(quitting)return
    event.preventDefault()
    main.hide()
  })
  await main.loadFile('index.html')
  if(restarting&&!smoke)showWindow(main)
  if(smoke){
    await new Promise(resolve=>setTimeout(resolve,1300))
    if(checkAccounts){
      try{
        const run=code=>main.webContents.executeJavaScript(code)
        const assert=require('node:assert/strict')
        await run("$('#otherAccounts button').click()")
        assert.ok(await run("$('#accountPanel').offsetWidth>0 && $('#clientLogin').textContent.includes('Ubisoft')"))
        await run("$('#settingsBack').click(); $('[data-service=ea]').click()")
        await new Promise(resolve=>setTimeout(resolve,200))
        await run("$('#eaManual input').value='Battlefield 3'; $('#eaManual button').click(); $('#saveEA').click()")
        for(let i=0;i<50&&await run("$('#saveEA').disabled");i++)await new Promise(r=>setTimeout(r,100))
        assert.equal(await run("$('#play').textContent"),'Ouvrir EA app')
        await run("$('#settingsBack').click(); $('[data-service=battle]').click(); $('#clientLogin').click()")
        for(let i=0;i<150;i++){
          const win=main.getChildWindows()[0]
          if(win&&!win.webContents.isLoading()&&/login|oauth|authenticator/i.test(win.webContents.getURL())){
            assert.ok(require('./accounts').battleURL(win.webContents.getURL()))
            win.destroy()
            console.log('Accès Ubisoft, import EA sans installation et connexion Battle.net vérifiés')
            return app.exit(0)
          }
          await new Promise(resolve=>setTimeout(resolve,150))
        }
        const url=new URL(main.getChildWindows()[0].webContents.getURL())
        throw Error('Connexion à vérifier '+url.origin+url.pathname)
      }catch(error){console.error(error);return app.exit(1)}
    }
    if(fresh){
      try{
        const assert=require('node:assert/strict')
        const wc=main.webContents
        assert.ok(await wc.executeJavaScript("document.querySelector('#connect').offsetWidth>0"))
        await wc.executeJavaScript("document.querySelector('#connect').click()")
        for(let i=0;i<100;i++){
          const view=main.contentView.children[0]?.webContents
          if(view&&!view.isLoading()&&view.getURL().startsWith('https://store.steampowered.com/login/')){
            assert.equal(view.session,account())
            assert.ok(await view.executeJavaScript("document.querySelector('input[type=password]')!==null"))
            await wc.executeJavaScript("document.querySelector('#library').click()")
            assert.equal(await online.sync([],(url,options)=>account().fetch(url,options)),'empty')
            const games=[]
            assert.equal(await online.sync(games,async()=>Response.json({rgOwnedApps:[440,570]})),'ok')
            assert.equal(games.length,2)
            await wc.executeJavaScript("window.alt.action('disconnect')")
            console.log('Connexion Steam : écran vide, page officielle et retour vérifiés')
            return app.exit(0)
          }
          await new Promise(resolve=>setTimeout(resolve,200))
        }
        throw Error('Connexion inaccessible')
      }catch(error){console.error(error);return app.exit(1)}
    }
    if(process.argv.includes('--check-controls')){
      try{
        const assert=require('node:assert/strict')
        const wc=main.webContents
        const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
        const click=key=>wc.executeJavaScript(`document.querySelector('[data-window="${key}"]').click()`)
        const [x,y]=await wc.executeJavaScript(`(()=>{
          const r=document.querySelector('[data-window="close"]').getBoundingClientRect()
          return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]
        })()`)
        const crop={x:main.getContentSize()[0]-258,y:0,width:258,height:78}
        const shot=await wc.capturePage(crop)
        fs.writeFileSync(path.join(__dirname,'controls-preview.png'),shot.toPNG())
        const transitions=await wc.insertCSS('*{transition:none!important}')
        wc.sendInputEvent({type:'mouseMove',x:x-152,y:72})
        await wait(100)
        wc.sendInputEvent({type:'mouseMove',x,y})
        await wait(600)
        await wc.capturePage(crop)
        await wait(300)
        const hover=await wc.capturePage(crop)
        fs.writeFileSync(path.join(__dirname,'controls-hover-preview.png'),hover.toPNG())
        await wc.removeInsertedCSS(transitions)
        main.showInactive()
        await click('maximize')
        await wait(500)
        assert.ok(main.isMaximized())
        assert.equal(await wc.executeJavaScript("document.querySelector('#windowControls .restore')?.title"),'Restaurer')
        const move=async(x,y,ms=350)=>{
          wc.sendInputEvent({type:'mouseMove',x:Math.round(x),y:Math.round(y)})
          await wait(ms)
        }
        const logo=await wc.executeJavaScript("document.querySelector('.brand img').getBoundingClientRect().toJSON()")
        for(const lateral of [false,true]){
          await wc.executeJavaScript("document.querySelector('#webTools').hidden="+!lateral)
          await move(logo.x+12,logo.y+12)
          const menu=await wc.executeJavaScript("document.querySelector('#communityPanel').getBoundingClientRect().toJSON()")
          assert.ok(menu.width>0)
          await move(lateral?menu.left-3:logo.x+12,lateral?logo.y+12:menu.top-3)
          assert.ok(await wc.executeJavaScript("!document.querySelector('#communityPanel').hidden"))
          await move(menu.x+40,menu.y+18)
          assert.ok(await wc.executeJavaScript("document.querySelector('#activity').matches(':hover')"))
          await move(menu.right+12,menu.bottom+12,50)
          await move(menu.x+40,menu.bottom-18)
          assert.ok(await wc.executeJavaScript("document.querySelector('#profile').matches(':hover')"))
          await move(logo.x+400,logo.y)
          assert.ok(await wc.executeJavaScript("document.querySelector('#communityPanel').hidden"))
        }
        await wc.executeJavaScript("document.querySelector('#webTools').hidden=true")
        console.log('Menu maximisé : passage lent et retour sur Profil OK')
        await click('maximize')
        await wait(500)
        assert.ok(!main.isMaximized())
        await click('minimize')
        await wait(500)
        assert.ok(main.isMinimized())
        main.restore()
        await wait(400)
        await click('close')
        await wait(300)
        assert.ok(!main.isVisible()&&!main.isDestroyed())
        console.log('Commandes de fenêtre OK')
      }catch(error){console.error(error);return app.exit(1)}
    }
    for(let i=0;i<100&&!await main.webContents.executeJavaScript("!!document.querySelector('.tile')");i++)
      await new Promise(resolve=>setTimeout(resolve,100))
    if(process.argv.includes('--check-platforms')){
      const wc=main.webContents
      try{
        const stats=await wc.executeJavaScript(`(()=>{
          const stats=Object.fromEntries([...$('#platformList').children].map(b=>[b.dataset.platform,b.querySelector('small').textContent]))
          for(const key of ['gog','epic']){
            if(!stats[key])continue
            $('#platformList [data-platform='+key+']').click()
            if(visible.length!==Number(stats[key])||source.platform!==key)throw Error('Filtre '+key)
            $('#settings').click()
            $('#integrations button[data-service='+key+']').click()
            if(!$('#clientLogin').textContent.includes(platformNames[key]))throw Error('Paramètres '+key)
            $('#closeSettings').click()
          }
          $('#platformList button').click()
          const shared=games.find(g=>g.sources[0].platform==='steam'&&g.sources[1]?.platform==='ubisoft')
          if(!shared)throw Error('Aucun jeu partagé Steam et Ubisoft')
          $('#platformList [data-platform=ubisoft]').click()
          select(shared,false)
          if(source.platform!=='ubisoft'||visible.some(g=>!g.sources.some(s=>s.platform==='ubisoft')))throw Error('Filtre')
          $('#sources button').click()
          if(source.platform!=='steam')throw Error('Sélection Steam')
          $('#sources button:nth-child(2)').click()
          render()
          if(source.platform!=='ubisoft')throw Error('Préférence de lancement')
          const toggle=()=>{
            $('#settings').click()
            $('#integrations input[value=ubisoft]').click()
            $('#closeSettings').click()
          }
          toggle()
          if(current.id!==shared.id||source.platform!=='steam'||$('#platformList [data-platform=ubisoft]'))throw Error('Masquage Ubisoft')
          toggle()
          if(source.platform!=='ubisoft'||games.length!==Number(stats['']))throw Error('Retour Ubisoft')
          return stats
        })()`)
        console.log('Plateformes',stats)
        await wc.executeJavaScript("document.querySelector('.tile img[src]')?.decode()")
      }catch(error){console.error(error);return app.exit(1)}
    }
    if(!await main.webContents.executeJavaScript("document.querySelector('.brand img').naturalWidth>0"))return app.exit(1)
    if(process.argv.includes('--check-glow')){
      const wc=main.webContents
      const css=await wc.insertCSS('*{transition:none!important}',{cssOrigin:'user'})
      const selectors=['#store','#chat','#refresh','#layout','header label','#friends summary','#order summary','.tile']
      if(await wc.executeJavaScript("!!document.querySelector('#owners button')"))selectors.push('#owners button')
      for(const selector of selectors){
        const [x,y]=await wc.executeJavaScript(`(()=>{
          const r=document.querySelector('${selector}').getBoundingClientRect()
          return [Math.round(r.left+r.width/2),Math.round(r.top+20)]
        })()`)
        wc.sendInputEvent({type:'mouseMove',x,y})
        const target=selector==='.tile'?'.tile img':selector
        let shadow=''
        for(let attempt=0;attempt<20&&!shadow.includes('21px');attempt++){
          await new Promise(resolve=>setTimeout(resolve,100))
          shadow=await wc.executeJavaScript(`getComputedStyle(document.querySelector('${target}')).boxShadow`)
        }
        console.log(selector,shadow.includes('21px'))
        if(!shadow.includes('21px'))return app.exit(1)
      }
      await wc.removeInsertedCSS(css)
    }
    if(process.argv.includes('--check-store')){
      try{
        const assert=require('node:assert/strict')
        const wc=main.webContents
        const [x,y]=await wc.executeJavaScript("(()=>{const r=document.querySelector('.brand img').getBoundingClientRect();return [Math.round(r.x+12),Math.round(r.y+12)]})()")
        const expectPanel=async hidden=>{
          for(let i=0;i<30;i++){
            if(await wc.executeJavaScript("document.querySelector('#communityPanel').hidden")===hidden)return
            await new Promise(resolve=>setTimeout(resolve,100))
          }
          assert.fail('Menu Activité, état attendu hidden='+hidden)
        }
        wc.sendInputEvent({type:'mouseMove',x:x+260,y})
        await new Promise(resolve=>setTimeout(resolve,100))
        wc.sendInputEvent({type:'mouseMove',x,y})
        await expectPanel(false)
        if(process.argv.includes('--preview-activity')){
          await wc.capturePage()
          await new Promise(resolve=>setTimeout(resolve,300))
          const shot=await wc.capturePage({x:0,y:0,width:530,height:164})
          fs.writeFileSync(path.join(__dirname,'activity-preview.png'),shot.toPNG())
        }
        wc.sendInputEvent({type:'mouseMove',x:x+260,y})
        await expectPanel(true)
        await main.webContents.executeJavaScript("document.querySelector('#downloads').click()")
        await new Promise(resolve=>setTimeout(resolve,300))
        assert.ok(await main.webContents.executeJavaScript("document.querySelector('#transferStatus').textContent.length"))
        await main.webContents.executeJavaScript("document.querySelector('#store').click()")
        const deadline=Date.now()+25000
        while((!main.contentView.children[0]?.getVisible()||main.contentView.children[0].webContents.isLoadingMainFrame())&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,200))
        const remote=main.contentView.children[0]
        assert.equal(new URL(remote.webContents.getURL()).origin,'https://store.steampowered.com')
        assert.ok(remote.getVisible())
        console.log('Magasin',remote.getBounds())
        assert.equal(remote.getBounds().width,main.getContentSize()[0])
        await main.webContents.executeJavaScript("document.querySelector('#news').click()")
        while((!main.contentView.children[0]?.getVisible()||main.contentView.children[0].webContents.isLoadingMainFrame())&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,200))
        const hub=main.contentView.children[0].webContents
        assert.match(hub.getURL(),/^https:\/\/store\.steampowered\.com\/news\b/)
        assert.ok(main.contentView.children[0].getVisible())
        await wc.executeJavaScript("document.querySelector('.brand').click()")
        assert.ok(await wc.executeJavaScript("!document.querySelector('#communityPanel').hidden && document.querySelector('#profile').getBoundingClientRect().bottom<=78"))
        assert.deepEqual(await wc.executeJavaScript("Array.from(document.querySelectorAll('#communityPanel button'),b=>b.textContent)"),['Activité','Profil'])
        await wc.executeJavaScript("document.querySelector('#profile').click()")
        const profileDeadline=Date.now()+20000
        while((!main.contentView.children[0]?.getVisible()||main.contentView.children[0].webContents.isLoadingMainFrame())&&Date.now()<profileDeadline)await new Promise(resolve=>setTimeout(resolve,200))
        const profile=main.contentView.children[0].webContents
        assert.equal(profile.session,require('electron').session.fromPartition('persist:steamchat'))
        const profileURL=new URL(profile.getURL())
        console.log('Profil',profileURL.origin,profileURL.pathname)
        assert.equal(profileURL.origin,'https://steamcommunity.com')
        assert.match(profileURL.pathname,/^\/(login|my|profiles|id)\//)
        await wc.executeJavaScript("document.querySelector('.brand').click()")
        await wc.executeJavaScript("document.querySelector('#activity').click()")
        const end=Date.now()+20000
        while((!main.contentView.children[0]?.getVisible()||main.contentView.children[0].webContents.isLoadingMainFrame())&&Date.now()<end)await new Promise(resolve=>setTimeout(resolve,200))
        const feed=main.contentView.children[0].webContents
        assert.equal(feed.session,require('electron').session.fromPartition('persist:steamchat'))
        const url=new URL(feed.getURL())
        console.log('Activité',url.origin,url.pathname)
        assert.equal(url.origin,'https://steamcommunity.com')
        assert.match(url.pathname,/^\/(login|my\/home)/)
        assert.ok(main.contentView.children[0].getVisible())
        const fixture=`<!doctype html><style>.commentthread_entry_quotebox{padding:7px 7px 9px;border:1px solid}
          textarea{width:100%;font:12px/14px sans-serif}</style>
          <div class="blotter_status_entry"><div class="commentthread_entry_quotebox">
          <textarea class="commentthread_textarea" style="height:600px!important" placeholder="Statut"></textarea>
          </div><button>Publier</button></div>
          <textarea class="commentthread_textarea" style="height:80px;box-sizing:border-box"></textarea>`
        await feed.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(fixture))
        const {styleActivity}=require('./store')
        assert.equal(styleActivity(feed,url),undefined)
        await styleActivity(feed,new URL('https://steamcommunity.com/id/exemple/home/'))
        const sizes=await feed.executeJavaScript(`(()=>{
          const [field,comment]=document.querySelectorAll('textarea')
          const height=()=>field.parentElement.offsetHeight
          const empty=height()
          field.value='Test\\n'.repeat(30)
          const long=height(),scroll=field.scrollHeight>field.clientHeight
          field.value=''
          return {empty,long,scroll,cleared:height(),comment:comment.offsetHeight}
        })()`)
        console.log('Champ de statut',sizes)
        assert.deepEqual(sizes,{empty:46,long:130,scroll:true,cleared:46,comment:80})
        await main.webContents.executeJavaScript("document.querySelector('#library').click()")
        await new Promise(resolve=>setTimeout(resolve,1500))
        assert.equal(main.contentView.children.length,0)
        assert.ok(await main.webContents.executeJavaScript("document.querySelector('#storePanel').hidden && document.querySelector('article').offsetWidth>0 && !document.querySelector('.tile[title]')"))
      }catch(err){console.error(err);return app.exit(1)}
    }
    if(process.argv.includes('--check-theme')){
      try{await require('./check-theme')(main)}
      catch(error){console.error(error);return app.exit(1)}
    }
    if(process.argv.includes('--preview')){
      const shot=await main.webContents.capturePage()
      fs.writeFileSync(path.join(__dirname,'preview.png'),shot.resize({width:980}).toPNG())
    }
    if(process.argv.includes('--check-nav')){
      const wc=main.webContents
      for(const width of [940,1100,1181,1360]){
        wc.enableDeviceEmulation({screenPosition:'desktop',screenSize:{width,height:700},
          viewPosition:{x:0,y:0},viewSize:{width,height:700},deviceScaleFactor:1,scale:1})
        await new Promise(resolve=>setTimeout(resolve,200))
        const ok=await wc.executeJavaScript(`(()=>{
          const tools=document.querySelector('#webTools'),refresh=document.querySelector('#refresh')
          const update=document.querySelector('#clientUpdate')
          update.hidden=false;tools.hidden=false;refresh.hidden=true
          const fits=tools.getBoundingClientRect().right<=innerWidth-140 &&
            document.querySelector('#settings').offsetWidth>=36 &&
            document.querySelectorAll('nav button svg').length===8 &&
            document.querySelector('#search').offsetWidth>=120
          if(!fits)return JSON.stringify([innerWidth,tools.getBoundingClientRect().right,document.querySelectorAll('nav button svg').length,document.querySelector('#search').offsetWidth])
          update.hidden=true;tools.hidden=true;refresh.hidden=false
          const layout=document.querySelector('#layout'), tile=document.querySelector('.tile')
          const medium=tile.offsetWidth
          layout.click()
          const large=tile.offsetWidth
          const enlarged=large>medium && localStorage.coverSize==='large'
          layout.click()
          return fits && enlarged && tile.offsetWidth===medium && localStorage.coverSize==='medium'
        })()`)
        console.log(width,ok)
        if(ok!==true)return app.exit(1)
      }
      wc.disableDeviceEmulation()
    }
    if(process.argv.includes('--check-friends')){
      const ok=await main.webContents.executeJavaScript(`(()=>{
        const shared=games.find(game=>game.owners.length>0)
        if(!shared)return false
        select(shared,false)
        const id=shared.owners[0].id
        const expected=games.filter(game=>game.owners.some(owner=>owner.id===id))
        if($('#owners').childElementCount!==shared.owners.length)return false
        $('#owners button').click()
        if(friendId!==id||visible.length!==expected.length||$('#clearFriend').hidden)return false
        $('#owners button').click()
        if(visible.length!==games.length)return false
        $('#friends summary').click()
        Array.from($('#profiles').children).find(btn=>btn.dataset.friend===id).click()
        if(friendId!==id||visible.length!==expected.length||$('#clearFriend').hidden)return false
        $('#installed').click()
        if(visible.length!==expected.filter(game=>game.installed).length)return false
        $('#clearFriend').click()
        $('#library').click()
        if(friendId||visible.length!==games.length||$('#friends').hidden)return false
        select(shared,false)
        $('#owners button').click()
        $('#settings').click()
        $('#friendFilter').click()
        if(!$('#friends').hidden||!$('#owners').hidden||friendId||!$('#clearFriend').hidden||visible.length!==games.length)return false
        $('#closeSettings').click()
        select(shared,false)
        if(!$('#owners').hidden)return false
        $('#settings').click()
        if($('#friendFilter').checked)return false
        $('#friendFilter').click()
        $('#closeSettings').click()
        if($('#friends').hidden||$('#owners').hidden||$('#owners').childElementCount!==shared.owners.length)return false
        profiles.clear()
        render()
        if(!$('#friends').hidden)return false
        buildProfiles()
        render()
        if($('#friends').hidden)return false
        for(const platform of Object.keys(platformNames)){
          if(!platform)continue
          chooseSource({sources:[{platform,libraryOnly:true}]})
          const button=$('#play')
          if(button.scrollWidth>button.clientWidth||button.scrollHeight>button.clientHeight||button.offsetHeight!==44)return false
        }
        select(shared,false)
        return true
      })()`)
      console.log('Filtre ami',ok)
      if(!ok)return app.exit(1)
      // Le dernier changement de filtre recrée les jaquettes chargées à la demande.
      await main.webContents.executeJavaScript("document.querySelector('.tile img[src]')?.decode()")
    }
    const result=await main.webContents.executeJavaScript(`(async()=>{
      const count=document.querySelectorAll('.tile').length
      const covers=[...document.querySelectorAll('.tile img')].filter(i=>i.naturalWidth).length
      document.querySelector('#installed').click()
      const installed=document.querySelectorAll('.tile').length
      document.querySelector('#library').click()
      document.querySelector('#order summary').click()
      document.querySelector('[data-sort=minutes]').click()
      const sorted=!document.querySelector('#order').open && document.querySelector('#order span').textContent==='Temps de jeu'
      const remote=document.querySelector('.tile[data-status="Non installé"]')
      remote?.click()
      const install=!remote||document.querySelector('#play').textContent==='Installer'
      document.querySelector('#star').click()
      document.querySelector('#favorites').click()
      const favorites=document.querySelectorAll('.tile').length
      document.querySelector('#library').click()
      document.querySelector('#search').value='zzzzzzzzzz'
      document.querySelector('#search').dispatchEvent(new Event('input'))
      return {count,covers,installed,sorted,install,favorites,filtered:document.querySelectorAll('.tile').length}
    })()`)
    if(process.argv.includes('--check-chat')){
      try {
        await openChat()
        const url=new URL(chat.remote.getURL())
        console.log(url.origin,url.pathname)
        if(!url.pathname.startsWith('/login')) return app.exit(1)
        const assert=require('node:assert/strict')
        main.setSize(1000,680)
        main.close()
        await new Promise(resolve=>setTimeout(resolve,150))
        assert.ok(!main.isDestroyed()&&!main.isVisible()&&!chat.isDestroyed())
        const restored=require('./window-size')('launcher-size',{position:true}).read(1360,890,940,660)
        assert.deepEqual(restored,main.getNormalBounds())
        console.log('Client masqué, chat indépendant et dimensions du client restaurées')
        await require('./check-chat')(chat,main)
      } catch(error){console.error(error);return app.exit(1)}
    }
    console.log(JSON.stringify(result))
    if(smoke&&tray&&result.count&&result.covers&&result.sorted&&result.install&&result.favorites===1&&!result.filtered){
      console.log('Icône Windows créée, arrêt complet')
      return app.quit()
    }
    app.exit(result.count && result.covers && result.sorted && result.install && result.favorites===1 && !result.filtered ? 0 : 1)
  }
})

