const test=require('node:test')
const assert=require('node:assert/strict')
const {merge,target,eaGame,ubisoft,launch}=require('./platforms')
const steam=()=>({id:'460920',name:'Steep',installed:false,minutes:120,owners:[],cover:'local'})
const native={platform:'ubisoft',id:'3279',name:'STEEP',installed:true}
const linked={...native,id:'3280',installed:false,steamId:'460920'}
test('Steep conserve sa fiche Steam, sa jaquette et ses deux choix de lancement',async()=>{
  for(const items of [[native,linked],[linked,native]]){
    const games=merge([steam()],items)
    assert.equal(games.length,1)
    const [game]=games
    assert.equal(game.installed,true)
    assert.equal(game.cover,'local')
    assert.equal(game.minutes,120)
    assert.equal(game.sources.length,2)
    const urls=[]
    for(const source of game.sources)await launch(source,{openExternal:url=>urls.push(url)})
    assert.deepEqual(urls,['steam://install/460920','uplay://launch/3279/0'])
  }
})
test('Cache Ubisoft, noms localisés, extensions et données incomplètes',()=>{
  function record(id,text){
    const body=Buffer.from(text)
    assert.ok(body.length<120)
    return Buffer.concat([Buffer.from([10,body.length+6,8,id,16,id,26,body.length]),body])
  }
  const main=record(42,'root:\r\n  name: l1\r\n  start_game:\r\nlocalizations:\r\n  default:\r\n    l1: Watch_Dogs® 2\r\n')
  const dlc=record(43,'root:\r\n  name: Extra\r\n')
  const games=ubisoft(Buffer.concat([main,dlc]),new Set(['42']))
  assert.equal(games.length,1)
  assert.equal(games[0].installed,true)
  assert.equal(merge([{...steam(),name:'Watch Dogs 2'}],games).length,1)
  assert.throws(()=>ubisoft(main.subarray(0,20)))
})
test('EA app et Battle.net utilisent uniquement des identifiants de jeu',()=>{
  const game=eaGame('<gameTitle>Test &amp; Jeu</gameTitle><contentID>123</contentID><contentID>456</contentID>')
  assert.equal(game.name,'Test & Jeu')
  assert.equal(target(game),'origin2://game/launch?offerIds=123,456')
  assert.equal(eaGame('<contentID>bad&arg=1</contentID>'),undefined)
  assert.deepEqual(target({platform:'battle',id:'Fen'}),{code:'Fen'})
  for(const platform of ['battle','ea','ubisoft','steam'])
    assert.throws(()=>target({platform,id:'42/../../file'}))
})
test('Pas de fusion entre une suite, une édition différente ou des titres Steam ambigus',()=>{
  const list=[steam(),{...steam(),id:'2'}]
  assert.equal(merge(list,[native,{...native,name:'Steep 2',id:'55'},{...native,name:'Steep Deluxe',id:'88'}]).length,5)
})
