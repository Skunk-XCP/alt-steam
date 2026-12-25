// Seuls les bandeaux locaux reçoivent ces commandes, jamais les vues Steam.
module.exports=function attachControls(win){
  const wc=win.webContents
  function sync(){
    if(!wc.isDestroyed())wc.send('window-maximized',win.isMaximized())
  }
  wc.on('dom-ready',sync)
  win.on('maximize',sync)
  win.on('unmaximize',sync)
  win.on('restore',sync)
  wc.ipc.on('window-control',(event,command)=>{
    if(event.senderFrame!==wc.mainFrame||!wc.getURL().startsWith('file:'))return
    switch(command){
      case 'minimize':win.minimize();break
      case 'maximize':win.isMaximized()?win.unmaximize():win.maximize();break
      case 'close':win.close();break
    }
  })
}
