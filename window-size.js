const {app,screen}=require('electron')
const fs=require('node:fs')
const path=require('node:path')

function windowSize(name,{position=false}={}){
  const file=path.join(app.getPath('userData'),name+'.json')
  let saved={}
  try{saved=JSON.parse(fs.readFileSync(file,'utf8'))||{}}catch{}
  function dimension(value,min,fallback,max){
    return Math.max(min,Math.min(max,Number.isInteger(value)&&value>=min?value:fallback))
  }
  function read(width,height,minWidth,minHeight,display){
    if(position)display=screen.getAllDisplays().find(d=>d.id===saved.displayId)
    display??=screen.getPrimaryDisplay()
    const area=display.workArea
    const bounds={
      width:dimension(saved.width,minWidth,width,area.width),
      height:dimension(saved.height,minHeight,height,area.height)
    }
    if(position&&Number.isSafeInteger(saved.left)&&Number.isSafeInteger(saved.top)){
      bounds.x=area.x+Math.max(0,Math.min(saved.left,area.width-bounds.width))
      bounds.y=area.y+Math.max(0,Math.min(saved.top,area.height-bounds.height))
    }
    return bounds
  }
  function track(win){
    function save(){
      if(win.isDestroyed())return
      const bounds=win.getNormalBounds()
      const next={width:bounds.width,height:bounds.height}
      if(position){
        const {id,workArea}=screen.getDisplayMatching(bounds)
        next.displayId=id
        next.left=bounds.x-workArea.x
        next.top=bounds.y-workArea.y
      }
      if(Object.keys(next).every(key=>next[key]===saved[key]))return
      saved=next
      try{fs.writeFileSync(file,JSON.stringify(saved))}
      catch(error){console.warn('Taille non enregistrée',error.message)}
    }
    win.on('resized',save)
    if(position)win.on('moved',save)
    win.on('close',save)
    return save
  }
  return {read,track}
}
module.exports=windowSize
