{
  const fallback='#9740ff'
  const presets=new Map([[fallback,'Violet'],['#ff142d','Rouge'],['#0009be','Bleu'],['#fefe1c','Jaune'],['#09a92e','Vert']])
  const compact=$('#compactNav')
  const friendFilter=$('#friendFilter')
  friendFilter.onchange=()=>{
    localStorage.hideFriendFilter=friendFilter.checked?'0':'1'
    if(!friendFilter.checked)friendId=null
    render()
  }
  setCompactNav(localStorage.compactNav==='1')
  let previewTimer
  function updateCompactHelp(){
    $('#compactHelp').textContent=compact.checked
      ?'Magasin, Bibliothèque et Nouveautés sont sous le logo Alt Steam.'
      :'Magasin, Bibliothèque et Nouveautés sont dans la barre du haut.'
  }
  function endMenuPreview(){
    clearTimeout(previewTimer)
    communityOpen(false)
  }
  compact.onchange=()=>{
    localStorage.compactNav=compact.checked?'1':'0'
    setCompactNav(compact.checked)
    updateCompactHelp()
    endMenuPreview()
    if(compact.checked){
      communityOpen(true)
      previewTimer=setTimeout(endMenuPreview,2500)
    }else if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      for(const id of ['store','library','news']){
        $('#'+id).animate([{color:'var(--accent)',boxShadow:'var(--alt-glow)'},{}],900)
      }
    }
  }
  const dialog=$('#appearance'),pad=$('#spectrum'),hue=$('#hue'),hex=$('#hex')
  action('version').then(v=>$('#version').textContent='Alt Steam '+v)
  const check=$('#checkUpdate'),status=$('#updateStatus')
  const button=$('#clientUpdate')
  let available,portable=false,busy=false
  function label(text){
    button.title=text
    button.setAttribute('aria-label',text)
  }
  async function verify(manual){
    if(busy)return
    busy=true
    check.disabled=true
    if(manual)status.textContent='Vérification sur GitHub…'
    try{
      available=await action('checkUpdate')
      check.onclick=onCheck
      button.hidden=!available||!portable
      if(available){
        label('Installer Alt Steam '+available+' et redémarrer le client')
        status.textContent='Alt Steam '+available+' disponible.'+(portable?' Le client redémarrera après installation.':'')
        check.textContent=portable?'Mettre à jour':'Voir sur GitHub ↗'
      }else{
        check.textContent='Vérifier les mises à jour'
        status.textContent=manual?'Tu utilises la dernière version.':''
      }
    }catch{
      if(manual)status.textContent='GitHub indisponible. Réessaie plus tard.'
    }finally{check.disabled=false;busy=false}
  }
  async function install(){
    if(busy||!available||!portable)return
    busy=button.disabled=check.disabled=true
    button.replaceChildren(lucide.createElement(lucide.LoaderCircle))
    label('Mise à jour en cours…')
    status.textContent='Téléchargement et vérification de la mise à jour…'
    toast(status.textContent)
    try{await action('installUpdate',available)}
    catch{
      busy=button.disabled=check.disabled=false
      button.replaceChildren(lucide.createElement(lucide.CircleArrowUp))
      label('Réessayer la mise à jour vers Alt Steam '+available)
      status.textContent='Échec de la mise à jour. Vérifie ta connexion et les droits du dossier Alt Steam.'
      toast(status.textContent)
      check.textContent='Voir sur GitHub ↗'
      check.onclick=()=>action('releases')
    }
  }
  button.onclick=install
  const onCheck=()=>available?(portable?install():action('releases')):verify(true)
  check.onclick=onCheck
  action('updateMode').then(mode=>{
    portable=mode.portable
    if(mode.failed)toast('Installation interrompue. La version précédente a été restaurée.')
    if(!portable)return
    verify(false)
    setInterval(()=>verify(false),4*60*60*1000)
  })
  const valid=value=>/^#[0-9a-f]{6}$/i.test(value)
  let saved=valid(localStorage.neon)?localStorage.neon:fallback
  let color=saved,h=0,s=0,v=0
  const clamp=x=>Math.min(1,Math.max(0,x))
  const properties=Object.keys(neonPalette('#00ffff'))
  function preview(value){
    const vars=neonPalette(value)
    for(const key of properties)document.documentElement.style.setProperty(key,vars[key]||'')
  }
  let themeTimer
  function draw(updateText=true){
    $('#themeName').textContent=presets.get(color)||'Personnalisé'
    dialog.style.setProperty('--swatch',color)
    for(const btn of $('#presets').children)btn.setAttribute('aria-pressed',String(color===btn.dataset.color))
    $('#customTheme').classList.toggle('selected',!presets.has(color))
    pad.style.setProperty('--tone','hsl('+h+' 100% 50%)')
    pad.firstElementChild.style.left=s*100+'%'
    pad.firstElementChild.style.top=(1-v)*100+'%'
    hue.value=h
    $('#sample').style.backgroundColor=color
    if(updateText)hex.value=color.toUpperCase()
    hex.removeAttribute('aria-invalid')
    preview(color)
    if(saved!==color){
      localStorage.neon=saved=color
      clearTimeout(themeTimer)
      themeTimer=setTimeout(()=>action('theme',saved),80)
    }
  }
  function load(value,updateText=true){
    color=value.toLowerCase()
    const [r,g,b]=color.slice(1).match(/../g).map(x=>parseInt(x,16)/255)
    v=Math.max(r,g,b)
    const d=v-Math.min(r,g,b)
    s=v?d/v:0
    if(d)h=((v===r?(g-b)/d:v===g?2+(b-r)/d:4+(r-g)/d)*60+360)%360
    draw(updateText)
  }
  function adjust(){
    color='#'+[5,3,1].map(n=>{
      const k=(n+h/60)%6
      const value=v*(1-s*clamp(Math.min(k,4-k)))
      return Math.round(value*255).toString(16).padStart(2,'0')
    }).join('')
    draw()
  }
  function point(e){
    const rect=pad.getBoundingClientRect()
    s=clamp((e.clientX-rect.left)/rect.width)
    v=1-clamp((e.clientY-rect.top)/rect.height)
    adjust()
  }
  pad.onpointerdown=e=>{
    if(e.button!==0)return
    pad.setPointerCapture(e.pointerId)
    point(e)
  }
  pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))point(e)}
  pad.onkeydown=e=>{
    const step=e.shiftKey ? 0.1 : 0.01
    if(e.key==='ArrowLeft')s=clamp(s-step)
    else if(e.key==='ArrowRight')s=clamp(s+step)
    else if(e.key==='ArrowUp')v=clamp(v+step)
    else if(e.key==='ArrowDown')v=clamp(v-step)
    else return
    e.preventDefault()
    adjust()
  }
  hue.oninput=()=>{h=hue.valueAsNumber;adjust()}
  hex.onfocus=()=>hex.select()
  hex.oninput=()=>{
    const value=hex.value.startsWith('#')?hex.value:'#'+hex.value
    if(valid(value))load(value,false)
    else{
      hex.setAttribute('aria-invalid','true')
    }
  }
  hex.onkeydown=e=>{if(e.key==='Enter'&&!hex.hasAttribute('aria-invalid'))hex.blur()}
  for(const [value,name] of presets){
    const btn=document.createElement('button')
    btn.dataset.color=value
    btn.style.setProperty('--swatch',value)
    btn.append(name,lucide.createElement(lucide.Check))
    btn.onclick=()=>load(value)
    $('#presets').append(btn)
  }
  function settingsPage(page){
    stopReading()
    endMenuPreview()
    dialog.dataset.page=page
    $('#appearanceTitle').textContent=platformNames[page]||{main:'Paramètres',themes:'Thème',custom:'Personnalisé'}[page]
    $('#settingsBack').hidden=page==='main'
    $('#generalSettings').hidden=page!=='main'
    $('#themes').hidden=page!=='themes'
    $('#customPalette').hidden=page!=='custom'
    $('#accountPanel').hidden=!Object.hasOwn(platformNames,page)
    dialog.scrollTop=0
    if(dialog.open){
      const target=page==='main'?$('#openThemes'):page==='themes'?$('#presets [aria-pressed=true]')||$('#customTheme'):page==='custom'?pad:$('#clientLogin')
      target.focus({preventScroll:true})
    }
  }
  $('#openThemes').onclick=()=>settingsPage('themes')
  $('#customTheme').onclick=()=>settingsPage('custom')
  $('#settingsBack').onclick=()=>{
    if(hex.hasAttribute('aria-invalid'))load(color)
    settingsPage(dialog.dataset.page==='custom'?'themes':'main')
  }
  const toggles=[]
  const command=(type,titles)=>action('account',{type,titles})
  const message=$('#accountMessage')
  const login=$('#clientLogin'),sync=$('#syncLibrary'),forget=$('#forgetBattle')
  const choices=$('#eaChoices'),manual=$('#eaManual input')
  const scrollButton=$('#eaScroll')
  let reading=null
  function stopReading(){
    if(!reading)return
    clearTimeout(reading.timer)
    reading=null
    scrollButton.textContent='Lire pendant le défilement · 1 min'
    login.disabled=sync.disabled=$('#saveEA').disabled=false
    message.textContent='Lecture terminée. Coche les jeux à conserver.'
  }
  scrollButton.onclick=()=>{
    if(reading)return stopReading()
    const session=reading={end:Date.now()+60000}
    login.disabled=sync.disabled=$('#saveEA').disabled=true
    scrollButton.textContent='Arrêter la lecture'
    message.textContent='Fais défiler lentement la bibliothèque EA, une rangée à la fois.'
    async function scanRows(){
      try{
        const titles=await command('eaTitles')
        if(session!==reading)return
        for(const name of titles)addChoice(name,false)
        message.textContent=choices.childElementCount+' propositions · continue à faire défiler EA app.'
      }catch{if(session===reading)message.textContent='Laisse EA app ouverte sur la bibliothèque.'}
      if(session!==reading)return
      if(Date.now()>=session.end)stopReading()
      else session.timer=setTimeout(scanRows,850)
    }
    scanRows()
  }
  function addChoice(title,selected){
    if(!title)return
    const existing=[...choices.querySelectorAll('input')].find(input=>input.value===title)
    if(existing){if(selected)existing.checked=true;return}
    const label=document.createElement('label'),input=document.createElement('input')
    input.type='checkbox'
    input.value=title
    input.checked=selected
    label.append(input,title)
    choices.append(label)
  }
  $('#eaManual button').onclick=()=>{
    addChoice(manual.value.trim(),true)
    manual.value=''
    choices.scrollTop=choices.scrollHeight
  }
  manual.onkeydown=e=>{if(e.key==='Enter')$('#eaManual button').click()}
  function summary(key){
    const count=allGames.filter(g=>g.sources.some(s=>s.platform===key)).length
    const state=$('#integrations').dataset.battle||'off'
    const detail={off:'Compte non lié',connected:'Compte synchronisé',offline:'Hors ligne · derniers titres conservés',expired:'Session expirée · reconnecte-toi'}
    const hidden=localStorage['hide-'+key]==='1'?' · masqués':''
    $('#accountSummary').textContent=(key==='battle'?detail[state]+' · ':'')+count+' jeu'+(count===1?'':'x')+hidden
    forget.hidden=key!=='battle'||state==='off'
    login.textContent=key==='battle'?(state==='connected'?'Ouvrir Battle.net':'Se connecter à Battle.net'):'Ouvrir '+platformNames[key]
    sync.textContent=key==='ea'?'Lire les titres visibles dans EA app':'Actualiser la bibliothèque'
  }
  async function manage(key){
    message.textContent=''
    summary(key)
    $('#accountInstructions').textContent={
      gog:'Connecte-toi dans GOG GALAXY et laisse ta bibliothèque se synchroniser. Au retour, Alt Steam relira les licences locales GOG.',
      epic:'Ouvre ta bibliothèque dans Epic Games. Alt Steam lit le dernier cache de jeux synchronisé par le nouveau lanceur et les installations classiques.',
      ubisoft:'Connecte-toi dans Ubisoft Connect et ouvre ta bibliothèque. Au retour, Alt Steam relira le cache local, y compris les titres non installés disponibles.',
      battle:'Connexion sur le site Battle.net. Les jeux listés sur ton compte seront actualisés au démarrage. Certains titres peuvent manquer.',
      ea:'Affiche la bibliothèque EA sans réduire la fenêtre. La lecture utilise les libellés accessibles ou la reconnaissance locale du texte au centre de la fenêtre. Coche les jeux à conserver.'
    }[key]
    $('#eaImport').hidden=key!=='ea'
    settingsPage(key)
    if(key==='ea'){
      manual.value=''
      choices.replaceChildren()
      for(const name of await command('eaList'))addChoice(name,true)
    }
  }
  let pendingClient=null
  async function perform(task){
    const key=dialog.dataset.page
    const controls=[...$('#accountPanel').querySelectorAll('button'),$('#settingsBack')]
    controls.forEach(b=>b.disabled=true)
    message.textContent='Opération en cours…'
    try{
      const result=await task(key)
      if(dialog.dataset.page===key){
        summary(key)
        message.textContent=result
      }
    }catch{
      message.textContent=key==='ea'?'Lecture impossible. Vérifie que la bibliothèque EA app est visible, ou ajoute un titre manuellement.':'Opération impossible. Vérifie ta connexion et réessaie.'
    }finally{controls.forEach(b=>b.disabled=false)}
  }
  login.onclick=()=>perform(async key=>{
    if(key==='battle'&&$('#integrations').dataset.battle!=='connected'){
      const count=await command('battle')
      if(count===null)return 'Fenêtre fermée avant la synchronisation.'
      await refresh()
      return count?'Import terminé.':'Aucun titre communiqué par Battle.net.'
    }
    const opened=await action('openClient',key)
    if(opened==='download')return 'Client introuvable. La page officielle de téléchargement est ouverte.'
    pendingClient=['ubisoft','gog','epic'].includes(key)?key:null
    return 'Client ouvert.'
  })
  async function rescan(){
    pendingClient=null
    await refresh()
    return 'Analyse terminée.'
  }
  window.addEventListener('focus',()=>{
    if(!pendingClient)return
    if(dialog.open&&dialog.dataset.page===pendingClient)perform(rescan)
    else rescan().catch(()=>toast('Actualisation impossible'))
  })
  sync.onclick=()=>perform(async key=>{
    if(key!=='ea')return rescan()
    const labels=await command('eaTitles')
    for(const title of labels)addChoice(title,false)
    return labels.length?'Vérifie les libellés proposés avant de les enregistrer.':'Aucun titre détecté. Affiche la bibliothèque dans EA app et réessaie.'
  })
  forget.onclick=()=>perform(async()=>{
    await command('forgetBattle')
    await refresh()
    return 'Session Battle.net effacée de ce PC.'
  })
  $('#saveEA').onclick=()=>perform(async()=>{
    await command('saveEA',[...choices.querySelectorAll('input:checked')].map(i=>i.value))
    await refresh()
    return 'Sélection enregistrée sur ce PC.'
  })
  for(const key of ['ubisoft','battle','ea','gog','epic']){
    const shortcut=document.createElement('button')
    shortcut.append(mark(key),platformNames[key])
    shortcut.onclick=()=>{$('#settings').click();manage(key)}
    $('#otherAccounts').append(shortcut)
    const row=document.createElement('label')
    const input=document.createElement('input')
    input.type='checkbox'
    input.value=key
    input.onchange=()=>{
      localStorage['hide-'+key]=input.checked?'0':'1'
      applyPlatforms()
    }
    row.append(mark(key),platformNames[key],input)
    toggles.push(input)
    const group=document.createElement('div'),button=document.createElement('button')
    group.className='service'
    button.textContent='Gérer'
    button.dataset.service=key
    button.setAttribute('aria-label','Gérer '+platformNames[key])
    button.onclick=()=>manage(key)
    group.append(row,button)
    $('#integrations').append(group)
  }
  $('#settings').onclick=()=>{
    compact.checked=localStorage.compactNav==='1'
    friendFilter.checked=localStorage.hideFriendFilter!=='1'
    updateCompactHelp()
    settingsPage('main')
    for(const input of toggles)input.checked=localStorage['hide-'+input.value]!=='1'
    action('shop','pause')
    load(saved)
    dialog.showModal()
  }
  $('#resetColor').onclick=()=>load(fallback)
  function closePicker(){
    stopReading()
    endMenuPreview()
    dialog.close()
    action('shop','resume')
  }
  $('#accountLogin').onclick=()=>{closePicker();$('#connect').click()}
  $('#chooseFolder').onclick=()=>{closePicker();$('#folder').click()}
  $('#disconnect').onclick=async()=>{
    closePicker()
    $('#library').click()
    await action('disconnect')
    await refresh()
    toast('Bibliothèque Steam déconnectée')
  }
  $('#closeSettings').onclick=closePicker
  dialog.oncancel=e=>{e.preventDefault();closePicker()}
  preview(saved)
  action('theme',saved)
}
