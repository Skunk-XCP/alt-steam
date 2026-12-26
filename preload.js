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
  button('close',launcher?'Masquer Alt Steam':'Fermer','<path d="M4 4l12 12M16 4 4 16"/>')
  ipcRenderer.on('window-maximized',(_,active)=>{
    maximize.classList.toggle('restore',active)
    maximize.title=active?'Restaurer':'Agrandir'
    maximize.setAttribute('aria-label',maximize.title)
  })
  document.querySelector('header').append(controls)
})
