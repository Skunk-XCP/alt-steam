import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {execFileSync} from 'node:child_process'
import {NtExecutable,NtExecutableResource,Resource,Data} from 'resedit'

if(process.platform!=='win32'||process.arch!=='x64')throw Error('Compilation sous Windows x64 uniquement')
const {version,name,productName,main}=JSON.parse(fs.readFileSync('package.json','utf8'))
const electron='node_modules/electron/dist'
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'alt-steam-build-'))
const dir=path.join(temp,productName)
const app=path.join(dir,'resources','app')
function archive(folder){
  const output=path.resolve('release',process.argv.includes('--test')?'test':'',folder.replace(' ','-')+'-'+version+'-Windows-x64.zip')
  fs.mkdirSync(path.dirname(output),{recursive:true})
  execFileSync('tar.exe',['-a','-cf',output,'-C',temp,folder],{windowsHide:true})
  console.log(output,Math.round(fs.statSync(output).size/1e6),'Mo')
}
function copy(src,dest){
  fs.mkdirSync(path.dirname(dest),{recursive:true})
  fs.copyFileSync(src,dest)
}
try{
  // Only runtime files are shipped. Never recurse over the project or Steam profile.
  for(const file of fs.readdirSync(electron)){
    if(/^(LICENSE|LICENSES.chromium.html|version)$|\.(dll|pak|bin|json|dat)$/.test(file))
      copy(path.join(electron,file),path.join(dir,file))
  }
  for(const locale of fs.readdirSync(path.join(electron,'locales')).filter(f=>f.endsWith('.pak')))
    copy(path.join(electron,'locales',locale),path.join(dir,'locales',locale))
  const files=[
    'social.html','social.js','social-view.js','friends.js','ea-visible.ps1','ea-visible.js',
    'window-controls.js','window-controls.css',
    'platforms.js','accounts.js','storefronts.js',...['steam','ubisoft','battledotnet','ea','gogdotcom','epicgames'].map(name=>'node_modules/simple-icons/icons/'+name+'.svg'),
    'index.js','preload.js','catalog.js','library.js','chat.js','store.js','steam-online.js','theme-views.js','updates.js','install-update.ps1','restart.xaml',
    'index.html','ui.js','style.css','settings.css','settings.js','palette.js','glow.css',
    'chat.html','chat.css','chat-layout.js','window-size.js','neon-32.png','neon-256.png','alt-steam-neon.ico','check-chat.js','check-theme.js',
    'node_modules/lucide/dist/umd/lucide.min.js','node_modules/lucide/LICENSE',
    'node_modules/@node-steam/vdf/package.json','node_modules/@node-steam/vdf/lib/index.js',
    'node_modules/@node-steam/vdf/license'
  ]
  for(const file of files)copy(file,path.join(app,file))
  fs.writeFileSync(path.join(app,'package.json'),JSON.stringify({name,version,productName,main}))
  copy('LISEZ-MOI.txt',path.join(dir,'LISEZ-MOI.txt'))

  const exe=NtExecutable.from(fs.readFileSync(path.join(electron,'electron.exe')),{ignoreCert:true})
  const res=NtExecutableResource.from(exe)
  const icons=Data.IconFile.from(fs.readFileSync('alt-steam-neon.ico')).icons.map(i=>i.data)
  const group=Resource.IconGroupEntry.fromEntries(res.entries)[0]
  Resource.IconGroupEntry.replaceIconsForResource(res.entries,group.id,group.lang,icons)
  const info=Resource.VersionInfo.fromEntries(res.entries)[0]
  info.setFileVersion(version+'.0',1033)
  info.setProductVersion(version+'.0',1033)
  info.setStringValues({lang:1033,codepage:1200},{
    FileDescription:productName,ProductName:productName,InternalName:name,
    OriginalFilename:productName+'.exe',CompanyName:'',LegalCopyright:''
  })
  info.outputToResourceEntries(res.entries)
  res.outputResource(exe)
  fs.writeFileSync(path.join(dir,productName+'.exe'),Buffer.from(exe.generate()))
  archive(productName)
  // Existing updaters validate both names before replacing any installed file.
  fs.renameSync(path.join(dir,productName+'.exe'),path.join(dir,'Alt Steam.exe'))
  fs.renameSync(dir,path.join(temp,'Alt Steam'))
  archive('Alt Steam')
}finally{
  if(path.dirname(temp)===path.resolve(os.tmpdir()) && path.basename(temp).startsWith('alt-steam-build-'))
    fs.rmSync(temp,{recursive:true,force:true})
}
