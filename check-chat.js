const assert = require('node:assert/strict')
module.exports = async function checkChat(win,main){
  const wc = win.remote
  const run=code=>wc.executeJavaScript(code)
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  async function checkHeader(host,name){
    const controls=host.webContents
    const ok=await controls.executeJavaScript(`(()=>{
      const buttons=[...document.querySelectorAll('header a, #windowControls button')].filter(el=>el.offsetWidth)
      return document.querySelectorAll('#windowControls button').length===3&&buttons.every((el,i)=>{
        const rect=el.getBoundingClientRect()
        return rect.right<=innerWidth&&rect.bottom<=48&&(!i||buttons[i-1].getBoundingClientRect().right<=rect.left)
      })
    })()`)
    assert.ok(ok,name)
    if(process.argv.includes('--check-controls')){
      await controls.capturePage()
      await wait(300)
      const shot=await controls.capturePage({x:0,y:0,width:host.getContentSize()[0],height:48})
      require('node:fs').writeFileSync(require('node:path').join(__dirname,name+'-preview.png'),shot.toPNG())
    }
  }
  async function until(condition){
    for(let i=0;i<60;i++){
      if(await condition())return
      await wait(100)
    }
    throw Error('Disposition inattendue '+JSON.stringify([win.getBounds(),await run('document.documentElement.className')]))
  }
  assert.equal(await win.webContents.executeJavaScript("document.querySelector('header').offsetHeight"),48)
  assert.equal(await run("document.documentElement.classList.contains('alt-compact')"),false)
  const fixture = `<style>body{margin:0}.chat_main_flex{display:flex;height:100%}.friendsListContainer{width:308px}.multiChatDialog{flex:1}.singleWindowDivider{width:6px}</style>
    <div class="chat_main singlewindow">
      <div id="store"><a href="https://store.steampowered.com/">Magasin</a><a href="https://help.steampowered.com/">Support</a></div>
      <div class="chat_main_flex">
        <div class="friendsListContainer"><div class="currentUserContainer" style="height:48px">Profil</div><div class="friendsListSectionTitle">Contacts</div>
          <div class="friendlistListContainer"><div class="friend">Exemple</div></div></div>
        <div class="singleWindowDivider"></div>
        <div class="multiChatDialog"><div class="chatTabList"><div draggable="true">Exemple</div></div>
          <div class="chatDialogs"><div class="emptyChatDialogs"></div></div></div>
      </div>
    </div>`
  const full=win.getBounds()
  await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(fixture))
  await until(()=>win.getBounds().width===360)
  assert.equal(await run("document.querySelector('#store').offsetHeight"),0)
  assert.equal(await run("document.querySelector('.multiChatDialog').offsetWidth"),0)
  assert.ok(await run("document.querySelector('.friendsListContainer').offsetWidth===innerWidth"))
  console.log('Liste seule',win.getBounds().width)
  await checkHeader(win,'friends-controls')
  if(!process.argv.includes('--check-social')){
    assert.equal(win.social,undefined)
    assert.equal(await run("getComputedStyle(document.querySelector('.currentUserContainer')).marginBottom"),'0px')
    console.log('Chat Steam seul, sans barre de plateformes ni espace réservé')
  }else{
    const social=code=>win.social.webContents.executeJavaScript(code)
    await until(()=>run("parseInt(document.documentElement.style.getPropertyValue('--alt-social-space'))===40"))
    assert.deepEqual(await social("Array.from(document.querySelectorAll('nav button'),b=>b.id)"),['all','steam','ubisoft','ea','battle','gog','epic'])
    assert.ok(await social("Array.from(document.querySelectorAll('nav button')).every(b=>b.getBoundingClientRect().right<=innerWidth)"))
    if(process.argv.includes('--preview')){
      win.showInactive()
      await wait(900)
      const strip=await win.social.webContents.capturePage()
      const dir=require('node:path').join(__dirname,'release','test')
      require('node:fs').mkdirSync(dir,{recursive:true})
      require('node:fs').writeFileSync(require('node:path').join(dir,'social.png'),strip.toPNG())
    }
    await social("document.querySelector('#ea').click()")
    await until(()=>win.social.getBounds().height>100)
    win.social.webContents.send('social-data',{ea:{running:true,friends:[{name:'Exemple EA',state:'online',status:'En ligne'}]}})
    await until(()=>social("document.querySelector('strong')?.textContent==='Exemple EA'"))
    assert.ok(await social("!document.querySelector('#readEA').hidden"))
    assert.ok(await run("!document.body.textContent.includes('Exemple EA')"))
    await social("document.querySelector('#steam').click()")
    await until(()=>win.social.getBounds().height===40)
    await social("document.querySelector('#all').click()")
    if(process.argv.includes('--check-ubisoft')){
      const {ubisoft}=await require('./friends').readFriends()
      assert.ok(ubisoft.friends.length>0)
      for(const filter of ['ubisoft','all']){
        await social("document.getElementById('"+filter+"').click()")
        win.social.webContents.send('social-data',{ubisoft})
        await until(()=>social("document.querySelectorAll('.row .ubisoft').length==="+ubisoft.friends.length))
        console.log(filter,ubisoft.friends.length,'contacts Ubisoft')
      }
    }
    console.log('Filtres Amis et isolation de la liste externe OK')
    await social("document.querySelector('#ubisoft').click()")
    win.publishTestContacts({ubisoft:{running:true,friends:[{name:'Exemple Ubisoft',status:'En ligne',state:'online'}]}})
    win.publishTestContacts({ubisoft:{running:false,friends:[]}})
    await until(()=>social("!document.querySelector('#saved').hidden && document.querySelector('strong')?.textContent==='Exemple Ubisoft' && !document.querySelector('.online')"))
    await social("document.querySelector('#all').click()")
    await until(()=>social("document.querySelector('small')?.textContent.includes('mémorisée')"))
    await social("document.querySelector('#ubisoft').click();document.querySelector('#forget').click()")
    await until(()=>social("!document.querySelector('.row') && document.querySelector('#saved').hidden"))
    await social("document.querySelector('#all').click()")
    console.log('Ubisoft fermé : liste mémorisée, statuts retirés et effacement vérifiés')
  }
  const open=()=>run("document.querySelector('.chatDialogs').innerHTML='<div class=chatWindow>Conversation</div>'")
  const close=()=>run("document.querySelector('.chatDialogs').innerHTML='<div class=emptyChatDialogs></div>'")
  await open()
  await until(()=>win.getBounds().width===full.width)
  const reversed=()=>run("document.querySelector('.friendsListContainer').offsetLeft>document.querySelector('.multiChatDialog').offsetLeft")
  assert.equal(await reversed(),false)
  await win.webContents.executeJavaScript("document.querySelector('#swap').click()")
  await until(reversed)
  console.log('Conversation et amis à droite',win.getBounds().width)
  await close()
  await until(()=>win.getBounds().width===360)
  const compact=win.getBounds()
  await open()
  await until(()=>win.getBounds().width===full.width)
  assert.equal(await reversed(),true)
  const expanded=win.getBounds()
  assert.equal(expanded.x+expanded.width,compact.x+compact.width)
  console.log('Largeur restaurée et bord droit conservé')
  win.setSize(840,600)
  await close()
  await until(()=>win.getBounds().width===360)
  win.setSize(380,600)
  await open()
  await until(()=>win.getBounds().width===840)
  const {BrowserWindow}=require('electron')
  const detached=()=>BrowserWindow.getAllWindows().find(w=>w!==win&&w.remote===wc)
  const drag=(x,y)=>run(`{
    const tab=document.querySelector('[draggable]')
    for(const type of ['pointerdown','pointermove','pointerup']){
      tab.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,screenX:type==='pointerdown'?0:${x},screenY:${y}}))
    }
  }`)
  await run("document.querySelector('.chatWindow').innerHTML='<textarea>brouillon</textarea>'")
  const dropOutside=async()=>{
    const b=win.getBounds()
    await drag(b.x-40,b.y+120)
    await until(()=>detached()&&win.getBounds().width===380&&run("document.querySelector('.friendsListContainer').offsetWidth===0"))
    await until(()=>win.remote.executeJavaScript("document.documentElement.classList.contains('alt-compact')"))
  }
  await run(`{
    const tab=document.querySelector('[draggable]')
    tab.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1}))
    tab.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerId:1,screenX:100}))
  }`)
  const ghost=()=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('#preview'))
  await until(()=>ghost()&&ghost().webContents.executeJavaScript("!!document.querySelector('#preview:target')?.offsetWidth"))
  assert.ok(ghost().getOpacity()<1)
  await run("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))")
  await until(()=>!ghost())
  console.log('Aperçu translucide et annulation')
  await dropOutside()
  await win.remote.executeJavaScript(`{
    const tab=document.querySelector('[draggable]')
    tab.addEventListener('mouseup',e=>{
      if(e.button===1)document.querySelector('.chatDialogs').innerHTML='<div class=emptyChatDialogs></div>'
    })
    document.querySelector('.chatDialogs').innerHTML='<div class=chatWindow>Onglet restauré</div>'
  }`)
  await until(()=>win.remote.executeJavaScript("!!document.querySelector('.emptyChatDialogs')"))
  assert.equal(win.getBounds().width,380)
  console.log('Onglet restauré exclu de la nouvelle liste')
  detached().setSize(510,550)
  await checkHeader(detached(),'chat-controls')
  const list=win.getBounds()
  await drag(list.x+50,list.y+35)
  await until(()=>!detached()&&win.getBounds().width===840&&reversed())
  assert.equal(await run("document.querySelector('textarea').value"),'brouillon')
  await dropOutside()
  assert.deepEqual(detached().getSize(),[510,550])
  await detached().webContents.executeJavaScript("document.querySelector('#dock').click()")
  await until(()=>!detached()&&win.getBounds().width===840)
  assert.equal(await run("document.querySelector('textarea').value"),'brouillon')
  console.log('Détachement, retour par glissement et bouton, brouillon conservé')
  await dropOutside()
  const second=win.remote
  await second.executeJavaScript("document.querySelector('.friend').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))")
  await second.executeJavaScript("document.querySelector('.chatDialogs').innerHTML='<div class=chatWindow>Autre discussion</div>'")
  await until(()=>win.getBounds().width===840)
  const floating=detached()
  await floating.webContents.executeJavaScript("document.querySelector('#dock').click()")
  await until(()=>win.remote===wc&&floating.remote===second)
  assert.equal(await run("document.querySelector('textarea').value"),'brouillon')
  await second.executeJavaScript("document.querySelector('.chatDialogs').innerHTML='<div class=emptyChatDialogs></div>'")
  await until(()=>floating.isDestroyed())
  console.log('Deux discussions ouvertes dans deux fenêtres, puis interverties')
  await dropOutside()
  const finalList=win.remote
  await detached().webContents.executeJavaScript("document.querySelector('[data-window=close]').click()")
  await until(()=>wc.isDestroyed()&&!detached())
  assert.equal(win.remote,finalList)
  console.log('Croix de la fenêtre détachée sans raccrochage')
  await until(()=>win.getBounds().width===380)
  const {screen}=require('electron')
  const display=screen.getAllDisplays().find(d=>d.id!==screen.getPrimaryDisplay().id)||screen.getPrimaryDisplay()
  const {x,y}=display.workArea
  main.showInactive()
  win.showInactive()
  win.setBounds({x:x+40,y:y+45,width:324,height:520})
  await wait(300)
  const expected=win.getBounds()
  assert.equal(screen.getDisplayMatching(expected).id,display.id)
  const closed=new Promise(resolve=>win.once('closed',resolve))
  await win.webContents.executeJavaScript("document.querySelector('[data-window=close]').click()")
  await closed
  const {app}=require('electron')
  const file=require('node:path').join(app.getPath('userData'),'chat-layout.json')
  assert.deepEqual(JSON.parse(require('node:fs').readFileSync(file,'utf8')),
    {right:true,fullWidth:840,listWidth:324,compact:true,height:520,
     displayId:display.id,left:expected.x-x,top:expected.y-y})
  assert.ok(main.isVisible())
  for(const both of [false,true]){
    if(both){
      main.close()
      await until(()=>!main.isVisible())
      main.showInactive()
    }
    const reopened=require('./chat').createChat(true)
    reopened.showInactive()
    await reopened.ready
    await reopened.remote.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(fixture))
    await until(()=>reopened.getBounds().width===324)
    await wait(400)
    assert.ok(reopened.isVisible()&&main.isVisible())
    assert.deepEqual(reopened.getBounds(),expected)
    console.log(both?'Deux fenêtres rouvertes':'Chat seul rouvert',expected,'écrans',screen.getAllDisplays().length)
    const done=new Promise(resolve=>reopened.once('closed',resolve))
    reopened.close()
    await done
  }
  main.hide()
  console.log('Liste restaurée à 324 × 520 et conversation à 510 × 550')
}
