const {contextBridge,ipcRenderer}=require('electron')
const launcher=location.pathname.endsWith('/index.html')
if(location.protocol==='file:'&&location.pathname.endsWith('/social.html')){
  contextBridge.exposeInMainWorld('social',{
    layout:height=>ipcRenderer.send('social-layout',height),
    filter:key=>ipcRenderer.send('social-filter',key),
    readEA:enabled=>ipcRenderer.send('social-ea',enabled),
    forgetUbisoft:()=>ipcRenderer.invoke('social-forget-ubisoft'),
    open:key=>ipcRenderer.invoke('social-open',key),
    subscribe:fn=>ipcRenderer.on('social-data',(_,data)=>fn(data))
  })
}
if(launcher)contextBridge.exposeInMainWorld('alt',{onConnected:fn=>ipcRenderer.on('steam-connected',()=>fn()),action:(name,id)=>ipcRenderer.invoke('action',name,id)})

window.addEventListener('DOMContentLoaded',()=>{
  if(!document.querySelector('header'))return
  const controls=document.createElement('div')
  controls.id='windowControls'
  controls.setAttribute('role','group')
  controls.setAttribute('aria-label','Commandes de la fenêtre')
  function button(command,label,shape){
    const btn=document.createElement('button')
    btn.dataset.window=command
    btn.title=label
    btn.setAttribute('aria-label',label)
    btn.innerHTML='<svg aria-hidden="true" viewBox="0 0 20 20">'+shape+'</svg>'
    btn.onclick=()=>ipcRenderer.send('window-control',command)
    controls.append(btn)
    return btn
  }
  button('minimize','Réduire','<path d="M3 10h14"/>')
  const maximize=button('maximize','Agrandir',
    '<rect x="3" y="3" width="14" height="14" rx="3.5"/>'+
    '<g><rect x="2" y="6" width="12" height="12" rx="3"/><path d="M6 3.5Q6.8 2 9 2h6q3 0 3 3v6q0 2.2-1.5 3"/></g>')
  button('close',launcher?'Masquer Umbra':'Fermer','<path d="M4 4l12 12M16 4 4 16"/>')
  ipcRenderer.on('window-maximized',(_,active)=>{
    maximize.classList.toggle('restore',active)
    maximize.title=active?'Restaurer':'Agrandir'
    maximize.setAttribute('aria-label',maximize.title)
  })
  document.querySelector('header').append(controls)
  const tabs=document.querySelector('#conversationTabs')
  if(!tabs||location.hash==='#preview')return
  ipcRenderer.on('list-status',(_,text)=>{document.querySelector('#listStatus').textContent=text})
  const send=(id,action)=>ipcRenderer.send('conversation-tab',id,action)
  let drag
  function cancel(){
    if(drag?.active)send(drag.id,'cancel')
    drag=null
  }
  ipcRenderer.on('conversation-tabs',(_,items)=>{
    tabs.replaceChildren(...items.map(({id,label,active})=>{
      const btn=document.createElement('button')
      btn.textContent=btn.title=label
      btn.setAttribute('aria-pressed',String(active))
      btn.onclick=()=>send(id,'select')
      btn.onpointerdown=e=>{
        if(e.button===0)drag={id,x:e.screenX,y:e.screenY,pointer:e.pointerId}
      }
      return btn
    }))
    tabs.querySelector('[aria-pressed=true]')?.scrollIntoView({inline:'nearest'})
  })
  tabs.onwheel=e=>{tabs.scrollLeft+=e.deltaY}
  window.addEventListener('pointermove',e=>{
    if(!drag||drag.active||drag.pointer!==e.pointerId||!(e.buttons&1))return
    if(Math.hypot(e.screenX-drag.x,e.screenY-drag.y)<6)return
    tabs.setPointerCapture(e.pointerId)
    drag.active=true
    send(drag.id,'drag')
  })
  window.addEventListener('pointerup',()=>{
    if(drag?.active)send(drag.id,'drop')
    cancel()
  })
  window.addEventListener('pointercancel',cancel)
  window.addEventListener('blur',cancel)
  window.addEventListener('keydown',e=>{if(e.key==='Escape')cancel()})
})
