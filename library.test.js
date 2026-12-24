const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {scan}=require('./library')

test('Lecture de deux disques, cache français et installations partielles', t=>{
  const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'alt-library-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const other=path.join(root,'second')
  function write(file,text){
    fs.mkdirSync(path.dirname(file),{recursive:true})
    fs.writeFileSync(file,text)
  }
  write(path.join(root,'steamapps/libraryfolders.vdf'),'"libraryfolders"\n{\n"1"\n{\n"path" "'+other.replaceAll('\\','\\\\')+'"\n}\n}')
  for(const [dir,id,flags] of [[root,1,4],[other,2,6],[other,3,2],[root,228980,4]]){
    write(path.join(dir,'steamapps','appmanifest_'+id+'.acf'),
      `"AppState"
{
"appid" "${id}"
"name" "Test"
"StateFlags" "${flags}"
"LastPlayed" "${id}"
}`)
  }
  const cover=path.join(root,'appcache/librarycache/2','a'.repeat(40),'library_capsule_french.jpg')
  write(cover,'')
  const result=scan(root)
  assert.deepEqual(result.games.map(g=>g.id),['2','1'])
  assert.equal(result.images.get('2/cover'),cover)
  assert.equal(result.skipped,0)
})
test('Temps de jeu et propriétaires selon les données accessibles',t=>{
  const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'alt-profile-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const dir=path.join(root,'userdata','42','config')
  fs.mkdirSync(dir,{recursive:true})
  const list=denied=>JSON.stringify({data:{setApps:[123],bAccessDenied:denied}}).replaceAll(String.fromCharCode(34),String.fromCharCode(92,34))
  fs.writeFileSync(path.join(dir,'localconfig.vdf'),`"UserLocalConfigStore"
{
  "Software"
  {
    "Valve"
    {
      "Steam"
      {
        "apps"
        {
          "123"
          {
            "Playtime" "98"
          }
        }
      }
    }
  }
  "friends"
  {
    "101"
    {
      "name" "Alice"
    }
    "102"
    {
      "name" "Bob"
    }
  }
  "WebStorage"
  {
    "FriendsOwnedGames_storage_101" "${list(false)}"
    "FriendsOwnedGames_storage_102" "${list(true)}"
  }
}`)
  const games=new Map([['123',{id:'123'}]])
  assert.equal(require('./catalog').expand(root,games),0)
  assert.equal(games.get('123').minutes,98)
  assert.deepEqual(games.get('123').owners,[{id:'101',name:'Alice'}])
})


test('Transferts en cours, en pause, sur disque et terminés',t=>{
  const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'alt-downloads-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const dir=path.join(root,'steamapps')
  fs.mkdirSync(dir)
  for(const [id,flags,done,staged] of [[1,1048576,25,0],[2,512,50,0],[3,4,100,100],[4,2097152,100,45]]){
    fs.writeFileSync(path.join(dir,'appmanifest_'+id+'.acf'),`"AppState"
{
"appid" "${id}"
"name" "Test"
"StateFlags" "${flags}"
"BytesToDownload" "100"
"BytesDownloaded" "${done}"
"BytesToStage" "100"
"BytesStaged" "${staged}"
}`)
  }
  const {rows}=require('./library').downloads(root)
  assert.deepEqual(rows.sort((a,b)=>a.id-b.id).map(r=>[r.status,r.done]),
    [['Téléchargement',25],['En pause',50],['Préparation sur le disque',45]])
})
