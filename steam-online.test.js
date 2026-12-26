const test=require('node:test')
const assert=require('node:assert/strict')
const {sync}=require('./steam-online')

test('import par lots, dédoublonnage, exclusion des DLC et conservation des données locales',async()=>{
  const games=[{id:'100',installed:true,minutes:120,owners:[]}]
  const ids=Array.from({length:51},(_,i)=>100+i)
  let calls=0
  const state=await sync(games,async(url,opts)=>{
    assert.equal(new URL(url).hostname,'store.steampowered.com')
    assert.equal(opts.credentials,'include')
    return Response.json({rgOwnedApps:[...ids,100,'invalid',-1]})
  },async(url,opts)=>{
    assert.equal(opts.credentials,'omit')
    const {ids}=JSON.parse(new URL(url).searchParams.get('input_json'))
    calls++
    return Response.json({response:{store_items:ids.map(({appid})=>({
      appid,success:1,type:appid===102?4:0,name:'Game '+appid,assets:{library_capsule:'cover.jpg'}
    }))}})
  })
  assert.equal(state,'ok')
  assert.equal(calls,2)
  assert.equal(games.length,50)
  assert.equal(games[0].minutes,120)
  assert.equal(games[0].installed,true)
  assert.equal(games[1].installed,false)
  assert.match(games[1].cover,/101\/cover.jpg$/)
  assert.ok(!games.some(g=>g.id==='102'))
})
test('une session vide ou une panne ne supprime pas les installations',async()=>{
  const games=[{id:'1'}]
  assert.equal(await sync(games,async()=>Response.json({rgOwnedApps:[]})),'empty')
  assert.equal(await sync(games,async()=>Response.json({rgOwnedApps:[999]}),async()=>new Response('',{status:503})),'partial')
  assert.deepEqual(games,[{id:'1'}])
})
