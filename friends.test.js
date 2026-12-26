const test=require('node:test')
const assert=require('node:assert/strict')
const {contacts,avatarRows}=require('./friends')
test('Ubisoft conserve la dernière liste sans statut, la remplace puis l’efface',t=>{
  const fs=require('node:fs'),path=require('node:path')
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'alt-friends-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const storage={isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(s),decryptString:b=>b.toString()}
  const load=()=>require('./friends').ubisoftHistory(dir,storage)
  const first=load()
  const live={running:true,friends:[{name:'Exemple',state:'online',status:'En ligne'}]}
  assert.equal(first.resolve(live,10000),live)
  const closed={running:false,friends:[]}
  const snapshot=first.resolve(closed)
  assert.deepEqual(snapshot,{running:false,savedAt:10000,friends:[{name:'Exemple',state:'unknown',status:''}]})
  const second=load()
  assert.deepEqual(second.resolve(closed),snapshot)
  assert.deepEqual(second.resolve({running:true,friends:[]}).friends,snapshot.friends)
  second.resolve({running:true,friends:[{name:'Autre'}]})
  assert.deepEqual(load().resolve(closed).friends.map(f=>f.name),['Autre'])
  second.clear()
  assert.equal(load().resolve(closed),closed)
})
test('Ubisoft compact : colonne des avatars, sans les images du magasin ni les doublons',()=>{
  const avatar=(name,top,left=900)=>({name,top,left,size:40})
  const rows=avatarRows([avatar('Beta',270),avatar('Alpha',214),avatar('Beta',270),
    avatar('Illustration',380,620),avatar('Image de jeu',340)])
  assert.deepEqual(contacts(rows).map(c=>[c.name,c.state]),[['Alpha','unknown'],['Beta','unknown']])
  assert.deepEqual(avatarRows([avatar('Illustration',300)]),[])
})
const {eaRoster,eaLibrary}=require('./ea-visible')
test('Filtrer les libellés de contacts et conserver les présences',()=>{
  assert.deepEqual(contacts([['Ajouter un ami'],['Test','En ligne'],['Test'],['Friends (3)'],['Example, Playing Diablo IV']]),[
    {name:'Test',status:'En ligne',state:'online'},
    {name:'Example',status:'Playing Diablo IV',state:'playing'}
  ])
})
test('Le volet amis EA se termine avant les conversations',()=>{
  const lines=[{x:176,y:153,h:12,text:'Amis 0/2'},{x:207,y:214,text:'Alpha'},{x:207,y:270,text:'Beta'},
    {x:186,y:320,text:'IMPORTER DES AMIS'},{x:207,y:450,text:'Autre'}]
  assert.deepEqual(eaRoster({lines}).map(c=>c.name),['Alpha','Beta'])
  assert.equal(eaRoster({lines:lines.slice(1)}).length,0)
})
test('La lecture EA écarte la boutique et les recommandations',()=>{
  const lines=['Bibliothèque','Battlefield™ 3','Jeux gratuits','Offre'].map((text,i)=>({text,x:80,h:16,y:100*i}))
  assert.deepEqual(eaLibrary({lines,height:900}),['Battlefield 3'])
  assert.deepEqual(eaLibrary({lines:lines.slice(1),height:900}),[])
})
test('Les légendes alignées sont reconnues après défilement et réunies sur deux lignes',()=>{
  const grid={}
  const lines=[[60,125,'Bibliothèque'],[59,385,'Mes jeux (27)'],[879,437,'Texte sur la jaquette'],
    [58,695,'Jeu A'],[332,695,'Jeu B'],[879,696,'Jeu C'],[879,715,'Édition spéciale']]
    .map(([x,y,text])=>({x,y,text,h:12}))
  assert.deepEqual(eaLibrary({lines,height:1080,width:1411},grid),['Jeu A','Jeu B','Jeu C Édition spéciale'])
  assert.deepEqual(eaLibrary({lines:lines.slice(3,5),height:1080,width:1411},grid),['Jeu A','Jeu B'])
})
