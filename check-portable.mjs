// Test local après node package-win.mjs --test. Seules les réponses HTTP sont simulées.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'Alt Steam portable-'))
const {version}=JSON.parse(fs.readFileSync('package.json','utf8'))
const zip=path.resolve('release','test','Alt-Steam-'+version+'-Windows-x64.zip')
const root=path.join(dir,'Alt Steam')
const app=path.join(root,'resources','app')
try{
  execFileSync('tar.exe',['-xf',zip,'-C',dir],{windowsHide:true})
  const updated=path.join(dir,'new','Alt Steam')
  const target=path.join(updated,'resources','app')
  fs.mkdirSync(target,{recursive:true})
  fs.copyFileSync(path.join(root,'Alt Steam.exe'),path.join(updated,'Alt Steam.exe'))
  fs.writeFileSync(path.join(target,'package.json'),JSON.stringify({name:'alt-steam',version:'9.0.0',main:'index.js'}))
  const init=`
    const {app}=require('electron')
    const fs=require('node:fs'),path=require('node:path')
    const dir=path.resolve(__dirname,'../../..')
    app.setPath('userData',dir)
  `
  fs.writeFileSync(path.join(target,'index.js'),init+`
    app.whenReady().then(()=>{
      const win=new (require('electron').BrowserWindow)({width:320,height:180})
      win.setTitle('Umbra • Test de mise à jour')
      setTimeout(()=>{fs.writeFileSync(path.join(dir,'done'),app.getVersion());app.quit()},1500)
    })
  `)
  execFileSync('tar.exe',['-a','-cf',path.join(dir,'next.zip'),'-C',path.dirname(updated),'Alt Steam'],{windowsHide:true})
  fs.writeFileSync(path.join(app,'index.js'),init+`
    app.whenReady().then(async()=>{
      const data=fs.readFileSync(path.join(dir,'next.zip'))
      const digest='sha256:'+require('node:crypto').createHash('sha256').update(data).digest('hex')
      global.fetch=async url=>url.endsWith('.zip')?new Response(data):Response.json({
        tag_name:'v9.0.0',assets:[{name:'Alt-Steam-9.0.0-Windows-x64.zip',state:'uploaded',size:data.length,digest}]
      })
      await require('./updates').install(app.getVersion(),'9.0.0')
      app.quit()
    }).catch(err=>{fs.writeFileSync(path.join(dir,'error'),err.stack);app.exit(1)})
  `)
  execFileSync(path.join(root,'Alt Steam.exe'),[],{cwd:root,windowsHide:true,timeout:60000})
  const done=path.join(dir,'done')
  for(let i=0;i<150&&!fs.existsSync(done);i++)await wait(100)
  assert.equal(fs.readFileSync(done,'utf8'),'9.0.0')
  assert.equal(fs.readdirSync(root).some(name=>name.startsWith('.alt-update-')),false)
  console.log('Portable Windows mis à jour et redémarré')
}finally{
  if(fs.existsSync(path.join(dir,'error')))console.error(fs.readFileSync(path.join(dir,'error'),'utf8'))
  fs.rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:200})
}
