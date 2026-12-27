const {ipcRenderer}=require('electron')
if(window.top===window && (
  (location.origin==='https://steamcommunity.com' && /^\/chat(\/|$)/.test(location.pathname)) ||
  (location.protocol==='data:' && process.argv.includes('--alt-layout-test'))
)){
  let last, timer, right=false
  ipcRenderer.on('alt-side',(_,side)=>{
    right=side
    document.documentElement.classList.toggle('alt-right',right)
  })
  let tabLabel=''
  function reportLabel(){
    const items=[...document.querySelectorAll(tabs)]
    const tab=items.find(el=>el.matches('.active,.selected,[aria-selected=true]')||el.querySelector('.chatTabSelector.active,.chatTabSelector.selected'))||items[0]
    // textContent sur l'onglet entier concatène le pseudo et le jeu en cours.
    const name=tab?.querySelector('.playerName,.persona_name,.personaName,.chatRoomName')||
      tab?.querySelector('.chatTabName')||tab
    let label=''
    if(name){
      const walker=document.createTreeWalker(name,NodeFilter.SHOW_TEXT)
      while(walker.nextNode()){
        const node=walker.currentNode
        if(node.parentElement.closest('.richPresenceLabel,.richPresence,.gameName,.status,.playerStatus,button,svg,[aria-hidden=true]'))continue
        label=node.textContent.trim().split('\n')[0].slice(0,64)
        if(label)break
      }
    }
    if(label!==tabLabel){
      tabLabel=label
      ipcRenderer.send('alt-tab-label',label)
    }
  }
  ipcRenderer.on('alt-floating',(_,value)=>{
    document.documentElement.classList.toggle('alt-floating',value)
    reportLabel()
  })
  // Seul le libellé de l’onglet est repris dans le bandeau local.
  const testing=location.protocol==='data:'
  const externalFriends=process.argv.includes('--alt-social')
  let socialSpace=0,lastPosition=''
  function reportPosition(){
    const list=document.querySelector('.friendsListContainer:not(.collapsed)')
    const user=list?.querySelector('.currentUserContainer')
    const box=list?.getBoundingClientRect(),header=user?.getBoundingClientRect()
    const pos=header?.height&&box.width>0?[box.x,header.bottom,box.width,box.bottom].map(Math.round):null
    const key=JSON.stringify(pos)
    if(key!==lastPosition){
      lastPosition=key
      ipcRenderer.send('social-position',pos)
    }
  }
  if(externalFriends)ipcRenderer.on('social-space',(_,height)=>{
    if(height===socialSpace)return
    socialSpace=height
    document.documentElement.style.setProperty('--alt-social-space',height+'px')
  })
  // Steam restaure ses onglets dans chaque nouvelle vue. Seule la nouvelle
  // liste doit les fermer, jusqu'à la première action volontaire sur un contact.
  let listOnly=process.argv.includes('--alt-friends-only')
  const restored=new WeakSet()
  function activateList(e){
    if(!listOnly||(!testing&&!e.isTrusted)||!e.target.closest('.friendsListContainer'))return
    if(e.type==='keydown'&&e.key!=='Enter')return
    listOnly=false
    setTimeout(inspect,0)
  }
  document.addEventListener('pointerdown',activateList,true)
  document.addEventListener('keydown',activateList,true)
  const tabs=':is(.chatTabList,.ChatTabs,.chatTabSetContainer) [draggable=true],.chatTab'
  let drag
  function cancel(){
    if(drag?.active)ipcRenderer.send('alt-drag-end')
    drag=null
    document.documentElement.classList.remove('alt-dragging')
  }
  document.addEventListener('pointerdown',e=>{
    if((!e.isTrusted&&!testing)||e.button!==0)return
    const tab=e.target.closest(tabs)
    if(!tab||!tab.closest('.multiChatDialog'))return
    const control=e.target.closest('button,a,input,[role=button]')
    if(control&&control!==tab&&tab.contains(control))return
    drag={tab,id:e.pointerId,x:e.screenX,y:e.screenY}
  },true)
  document.addEventListener('dragstart',e=>{
    if(drag&&drag.tab.contains(e.target)){
      e.preventDefault()
      e.stopPropagation()
    }
  },true)
  document.addEventListener('pointermove',e=>{
    if(testing&&drag?.active)ipcRenderer.send('alt-test-point',e.screenX,e.screenY)
    if(!drag||drag.id!==e.pointerId||drag.active||(!e.isTrusted&&!testing))return
    if(Math.hypot(e.screenX-drag.x,e.screenY-drag.y)<6)return
    drag.active=true
    if(!testing)document.documentElement.setPointerCapture(e.pointerId)
    document.documentElement.classList.add('alt-dragging')
    ipcRenderer.send('alt-drag-start')
  },true)
  document.addEventListener('pointerup',e=>{
    if(!drag||drag.id!==e.pointerId||(!e.isTrusted&&!testing))return
    if(drag.active)ipcRenderer.send('alt-tab-drop',Math.round(e.screenX),Math.round(e.screenY))
    cancel()
  },true)
  document.addEventListener('pointercancel',cancel,true)
  window.addEventListener('blur',cancel)
  document.addEventListener('keydown',e=>{if(e.key==='Escape')cancel()},true)
  function inspect(){
    const row=document.querySelector('.chat_main_flex')
    if(!row)return
    const dialogs=row.querySelector('.chatDialogs')
    const friends=row.querySelector('.friendsListContainer')
    if(!dialogs && !row.closest('.responsive_friends'))return
    if(listOnly&&!friends)return
    if(listOnly&&dialogs&&!dialogs.querySelector('.emptyChatDialogs')){
      for(const tab of row.querySelectorAll('.chatTabList [draggable=true]')){
        if(restored.has(tab))continue
        restored.add(tab)
        // Geste de fermeture standard des onglets Steam (clic molette).
        for(const type of ['mousedown','mouseup'])
          tab.dispatchEvent(new MouseEvent(type,{button:1,bubbles:true,cancelable:true}))
      }
    }
    const empty=listOnly||(!dialogs&&!!friends)||!!dialogs?.querySelector('.emptyChatDialogs')
    if(!empty)reportLabel()
    if(empty===last)return
    last=empty
    document.documentElement.classList.toggle('alt-compact',empty)
    ipcRenderer.send('alt-compact',empty)
  }
  window.addEventListener('DOMContentLoaded',()=>{
    inspect()
    if(externalFriends){
      reportPosition()
      window.addEventListener('resize',reportPosition)
      setInterval(reportPosition,250)
    }
    // Éviter les sauts de largeur lors du remplacement d’un onglet.
    new MutationObserver(()=>{
      if(timer)return
      timer=setTimeout(()=>{timer=null;inspect()},100)
    }).observe(document.body,{childList:true,subtree:true,characterData:true})
  })

  // Le séparateur Steam mesure depuis la gauche. En mode inversé, mesurer depuis la droite.
  document.addEventListener('pointerdown',event=>{
    if(!right||last||event.button!==0||!event.target.closest('.singleWindowDivider'))return
    const row=event.target.closest('.chat_main_flex')
    const list=row?.querySelector('.friendsListContainer:not(.collapsed)')
    if(!list)return
    event.preventDefault()
    event.stopPropagation()
    const divider=event.target
    divider.setPointerCapture(event.pointerId)
    const move=e=>{
      const width=row.getBoundingClientRect().right-e.clientX
      row.style.setProperty('--alt-list-width',Math.max(235,Math.min(390,width))+'px')
    }
    divider.addEventListener('pointermove',move)
    divider.addEventListener('lostpointercapture',()=>divider.removeEventListener('pointermove',move),{once:true})
  },true)
}
