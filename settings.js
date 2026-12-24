{
  const fallback='#9740ff'
  const dialog=$('#appearance'),pad=$('#spectrum'),hue=$('#hue'),hex=$('#hex')
  action('version').then(v=>$('#version').textContent='Alt Steam '+v)
  const check=$('#checkUpdate'),status=$('#updateStatus')
  check.onclick=async()=>{
    check.disabled=true
    status.textContent='Vérification sur GitHub…'
    try{
      const version=await action('checkUpdate')
      status.textContent=version?'Version '+version+' disponible. Extrais le nouveau ZIP après avoir fermé Alt Steam.':'Tu utilises la dernière version.'
      if(!version)return
    }catch{
      status.textContent='Vérification impossible. Consulte les versions sur GitHub.'
    }finally{check.disabled=false}
    check.textContent='Voir sur GitHub ↗'
    check.onclick=()=>action('releases')
  }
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
  $('#settings').onclick=()=>{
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
  $('#cancelColor').onclick=$('#discard').onclick=closePicker
  dialog.oncancel=e=>{e.preventDefault();closePicker()}
  $('#saveColor').onclick=()=>{
    localStorage.neon=saved=color
    action('theme',saved)
    closePicker()
  }
  preview(saved)
  action('theme',saved)
}
