const test=require('node:test')
const assert=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite')
const {gog,epic}=require('./storefronts')
const {merge,target}=require('./platforms')

test('GOG ne retient que les licences possédées et regroupe les éditions Amazon',()=>{
  const db=new DatabaseSync(':memory:')
  try{
    db.exec(`
      CREATE TABLE LibraryReleases(id INTEGER, releaseKey TEXT);
      CREATE TABLE LicensedReleases(libraryId INTEGER,isOwned INTEGER);
      CREATE TABLE InstalledBaseProducts(productId INTEGER,installationPath TEXT);
      CREATE TABLE GamePieceTypes(id INTEGER,type TEXT);
      CREATE TABLE GamePieces(releaseKey TEXT,gamePieceTypeId INTEGER,value TEXT);
      INSERT INTO LibraryReleases VALUES (1,'gog_11'),(2,'gog_12'),(3,'gog_13'),(4,'steam_14');
      INSERT INTO LicensedReleases VALUES (1,1),(2,1),(3,0),(4,1);
      INSERT INTO GamePieceTypes VALUES (1,'title'),(2,'originalImages');
      INSERT INTO InstalledBaseProducts VALUES (12,'C:/Games/Test');
      INSERT INTO GamePieces VALUES ('gog_11',1,'{"title":"Test - Amazon Luna"}'),
        ('gog_12',1,'{"title":"Test"}'),('gog_13',1,'{"title":"Expired"}'),
        ('steam_14',1,'{"title":"Other"}'),('gog_12',2,'{"verticalCover":"https://images.gog.com/sample.webp"}');
    `)
    const items=gog(db)
    assert.equal(items.length,2)
    const games=merge([],items)
    assert.equal(games.length,1)
    assert.equal(games[0].cover,'https://images.gog.com/sample.webp')
    assert.deepEqual(target(games[0].sources[0]),{gog:'12'})
    assert.equal(target(items.find(i=>!i.installed)),'goggalaxy://openGameView/11')
  }finally{db.close()}
})

test('Epic associe le catalogue aux jeux acquis et aux installations classiques',()=>{
  const entry=itemId=>({appId:{namespaceId:'test',itemId,appName:'game'},title:'Test',owned:true,recordType:'APPLICATION'})
  const library={items:[entry('base'),entry('dlc'),entry('extra'),{...entry('missing'),owned:false}]}
  const catalog={items:{
    base:{item:{keyImages:[{type:'DieselGameBoxTall',url:'https://untrusted.invalid/image'}]}},
    dlc:{item:{mainGameItem:{id:'base'}}},
    extra:{item:{categories:[{path:'digitalextras'}]}}
  }}
  const manifest={DisplayName:'Test',CatalogNamespace:'test',CatalogItemId:'base',AppName:'game',LaunchExecutable:'launcher.exe'}
  const items=epic(library,catalog,[manifest])
  assert.equal(items.length,1)
  assert.equal(items[0].installed,true)
  assert.equal(items[0].cover,undefined)
  assert.equal(target(items[0]),'com.epicgames.launcher://apps/test%3Abase%3Agame?action=launch')
  assert.equal(epic(null,null,[manifest]).length,1)
  assert.throws(()=>target({platform:'epic',id:'a:b:game?x'}))
})
