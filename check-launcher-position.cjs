// node check-launcher-position.cjs — deux processus Electron, un profil temporaire.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
if(!process.versions.electron){
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'alt-position-'))
  try{
    for(const step of ['save','restore']){
      require('node:child_process').execFileSync(require('electron'),[__filename,step,dir],{
        stdio:'inherit',timeout:45000
      })
    }
    assert.ok(fs.existsSync(path.join(dir,'verified')))
  }finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:200})}
}else{
  const {app,screen}=require('electron')
  const [step,dir]=process.argv.slice(2)
  const expected=path.join(dir,'expected.json')
  app.setPath('userData',dir)
  app.once('browser-window-created',(_,win)=>{
    win.webContents.once('did-finish-load',async()=>{
      try{
        const primary=screen.getPrimaryDisplay()
        const target=screen.getAllDisplays().find(d=>d.id!==primary.id)||primary
        const wait=()=>new Promise(resolve=>setTimeout(resolve,450))
        if(step==='save'){
          win.setSize(940,660)
          win.setPosition(target.workArea.x+64,target.workArea.y+36)
          await wait()
          const bounds=win.getBounds()
          assert.equal(screen.getDisplayMatching(bounds).id,target.id)
          fs.writeFileSync(expected,JSON.stringify(bounds))
          console.log('Avant arrêt',process.pid,bounds)
          win.close()
          await wait()
          assert.equal(win.isVisible(),false)
        }else{
          await wait()
          assert.ok(win.isVisible())
          assert.deepEqual(win.getBounds(),JSON.parse(fs.readFileSync(expected,'utf8')))
          assert.equal(screen.getDisplayMatching(win.getBounds()).id,target.id)
          console.log('Après redémarrage',process.pid,win.getBounds(),'secondaire',target.id!==primary.id)
          fs.writeFileSync(path.join(dir,'verified'),'ok')
        }
        app.quit()
      }catch(error){console.error(error);app.exit(1)}
    })
  })
  require('./index')
}
