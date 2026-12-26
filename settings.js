{
  const fallback='#9740ff'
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
  function draw(updateText=true){
    pad.style.setProperty('--tone','hsl('+h+' 100% 50%)')
    pad.firstElementChild.style.left=s*100+'%'
    pad.firstElementChild.style.top=(1-v)*100+'%'
    hue.value=h
    $('#sample').style.backgroundColor=color
    if(updateText)hex.value=color.toUpperCase()
    hex.removeAttribute('aria-invalid')
    $('#saveColor').disabled=false
    preview(color)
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
      $('#saveColor').disabled=true
    }
  }
  hex.onkeydown=e=>{if(e.key==='Enter')$('#saveColor').click()}
  const toggles=[]
  for(const key of ['ubisoft','battle','ea']){
    const row=document.createElement('label')
    const input=document.createElement('input')
    input.type='checkbox'
    input.value=key
    row.append(mark(key),platformNames[key],input)
    toggles.push(input)
    $('#integrations').append(row)
  }
  $('#settings').onclick=()=>{
    for(const input of toggles)input.checked=localStorage['hide-'+input.value]!=='1'
    action('shop','pause')
    load(saved)
    dialog.showModal()
  }
  $('#resetColor').onclick=()=>load(fallback)
  function closePicker(){
    preview(saved)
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
  $('#cancelColor').onclick=$('#discard').onclick=closePicker
  dialog.oncancel=e=>{e.preventDefault();closePicker()}
  $('#saveColor').onclick=()=>{
    for(const input of toggles)localStorage['hide-'+input.value]=input.checked?'0':'1'
    applyPlatforms()
    localStorage.neon=saved=color
    action('theme',saved)
    closePicker()
  }
  preview(saved)
  action('theme',saved)
}
