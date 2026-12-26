const test=require('node:test')
const assert=require('node:assert/strict')
const {accounts,battleGames,battleURL,libraryItems}=require('./accounts')
const {merge,target}=require('./platforms')
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')

test('Battle.net conserve uniquement les titres, sans doublons régionaux',async()=>{
  const games=await battleGames(async(url,options)=>{
    assert.equal(url,'https://account.battle.net/api/games-and-subs')
    assert.equal(options.credentials,'include')
    return Response.json({gameAccounts:[
      {localizedGameName:'Diablo IV',gameAccountName:'test'},
      {localizedGameName:' Diablo IV '},{localizedGameName:'Warcraft III'}
    ]})
  })
  assert.deepEqual(games,['Diablo IV','Warcraft III'])
  assert.equal(await battleGames(async()=>new Response(null,{status:401})),null)
  await assert.rejects(battleGames(async()=>Response.json({})))
})
test('Connexion Battle.net limitée aux domaines attendus',()=>{
  assert.ok(battleURL('https://account.battle.net/games'))
  assert.ok(battleURL('https://eu.battle.net/login'))
  for(const url of ['http://battle.net','https://battle.net.invalid','file:///index.html','https://notblizzard.com'])
    assert.equal(battleURL(url),false)
})
test('L’installation locale prime sur une fiche du compte',()=>{
  const [game]=merge([],[
    {platform:'battle',name:'Diablo® IV',installed:true,id:'Fen'},
    ...libraryItems('battle',['Diablo IV'])
  ])
  assert.equal(game.sources.length,1)
  assert.deepEqual(target(game.sources[0]),{code:'Fen'})
})
test('Sélection EA persistante sans installation et suppression locale',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'alt-libraries-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const service=accounts(null,dir)
  await service.command({type:'saveEA',titles:['Battlefield 3','Battlefield 3','',null]})
  const result=await accounts(null,dir).scan()
  assert.equal(result.items.length,1)
  assert.equal(result.items[0].installed,false)
  assert.equal(result.items[0].libraryOnly,true)
  await service.command({type:'saveEA',titles:[]})
  assert.deepEqual((await service.scan()).items,[])
})
