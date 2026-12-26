{
  const fallback='#9740ff'
  const presets=new Map([[fallback,'Violet'],['#ff142d','Rouge'],['#0009be','Bleu'],['#fefe1c','Jaune'],['#09a92e','Vert']])
  const compact=$('#compactNav')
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
    endMenuPreview()
    dialog.dataset.page=page
    $('#appearanceTitle').textContent={main:'Paramètres',themes:'Thème',custom:'Personnalisé'}[page]
    $('#settingsBack').hidden=page==='main'
    $('#generalSettings').hidden=page!=='main'
    $('#themes').hidden=page!=='themes'
    $('#customPalette').hidden=page!=='custom'
    dialog.scrollTop=0
    if(dialog.open){
      const target=page==='main'?$('#openThemes'):page==='themes'?$('#presets [aria-pressed=true]')||$('#customTheme'):pad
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
  for(const key of ['ubisoft','battle','ea']){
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
    $('#integrations').append(row)
  }
  $('#settings').onclick=()=>{
    compact.checked=localStorage.compactNav==='1'
    updateCompactHelp()
    settingsPage('main')
    for(const input of toggles)input.checked=localStorage['hide-'+input.value]!=='1'
    action('shop','pause')
    load(saved)
    dialog.showModal()
  }
  $('#resetColor').onclick=()=>load(fallback)
  function closePicker(){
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
