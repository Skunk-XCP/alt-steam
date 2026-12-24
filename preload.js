const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('alt',{action:(name,id)=>ipcRenderer.invoke('action',name,id)})
