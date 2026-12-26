const $=s=>document.querySelector(s)
const action=window.alt.action
let games=[], visible=[], current, page='library', sort='played', timer
let friendId=null,hasSteam=false,syncState='off'
const platformNames={steam:'Steam',ubisoft:'Ubisoft Connect',battle:'Battle.net',ea:'EA app',gog:'GOG GALAXY',epic:'Epic Games'}
let platform='',source,allGames=[]
function mark(key){
  const icon=document.createElement('i')
  icon.className='platformIcon '+key
  icon.setAttribute('aria-hidden','true')
  return icon
}
function applyPlatforms(){
  games=[]
  for(const game of allGames){
    const sources=game.sources.filter(s=>s.platform==='steam'||localStorage['hide-'+s.platform]!=='1')
    if(sources.length)games.push({...game,sources,installed:sources.some(s=>s.installed)})
  }
  if(platform&&!games.some(g=>g.sources.some(s=>s.platform===platform)))platform=''
  const options=[]
  for(const [key,name] of Object.entries({'':'Toutes',...platformNames})){
    const count=key?games.filter(g=>g.sources.some(s=>s.platform===key)).length:games.length
    if(key&&!count)continue
    const btn=document.createElement('button')
    btn.dataset.platform=key
    if(key)btn.append(mark(key))
    const total=document.createElement('small')
    total.textContent=count
    btn.append(name,total)
    btn.onclick=()=>{
      platform=key
      $('#platform').open=false
      render()
      $('article').scrollTop=0
    }
    options.push(btn)
  }
  $('#platformList').replaceChildren(...options)
  $('#platform').hidden=options.length<=2&&!platform
  buildProfiles()
  render()
}
function chooseSource(game){
  const preferred=platform||localStorage['launch-'+game.id]
  const choices=game.sources.filter(s=>page!=='installed'||s.installed)
  source=choices.find(s=>s.platform===preferred)||choices.find(s=>s.installed)||choices[0]
  $('#sources').hidden=choices.length===1&&source.platform==='steam'
  $('#sources').replaceChildren(...choices.map(s=>{
    const btn=document.createElement('button')
    btn.append(mark(s.platform))
    btn.title=platformNames[s.platform]+(s.steamId?' · lié à Steam':'')+(s.installed?' · installé':' · non installé')
    btn.setAttribute('aria-label',btn.title)
    btn.setAttribute('aria-pressed',String(s===source))
    btn.onclick=()=>{
      localStorage['launch-'+game.id]=s.platform
      if(platform&&platform!==s.platform){platform='';render()}
      else chooseSource(game)
    }
    return btn
  }))
  const needsSteam=source.platform==='steam'&&!hasSteam
  $('#details').hidden=source.platform!=='steam'||needsSteam
  if(source.libraryOnly||(!source.installed&&['gog','epic'].includes(source.platform))){
    $('#play').title='Ouvrir dans '+platformNames[source.platform]
    $('#play').replaceChildren(lucide.createElement(lucide.ExternalLink),'Ouvrir '+platformNames[source.platform])
    return
  }
  $('#play').replaceChildren(lucide.createElement(source.installed?lucide.Play:lucide.Download),needsSteam?'Installer Steam':source.installed?'Jouer':'Installer')
  $('#play').title=needsSteam?'Télécharger le client officiel Steam':(source.installed?'Lancer dans ':'Vérifier l’accès et installer dans ')+platformNames[source.platform]
}
const profiles=new Map()
function filterFriend(id){
  friendId=id
  $('#friends').open=false
  render()
  $('article').scrollTop=0
}
function buildProfiles(){
  profiles.clear()
  for(const game of games){
    for(const friend of game.owners)profiles.set(friend.id,friend.name)
  }
  if(!profiles.has(friendId))friendId=null
  const sorted=[...profiles].sort((a,b)=>a[1].localeCompare(b[1],'fr'))
  $('#profiles').replaceChildren(...sorted.map(([id,name])=>{
    const option=document.createElement('button')
    option.textContent=name
    option.dataset.friend=id
    option.onclick=()=>{
      filterFriend(friendId===id?null:id)
      $('#friends summary').focus()
    }
    return option
  }))
}
$('#clearFriend').onclick=()=>filterFriend(null)
function duration(minutes){
  if(!minutes)return ''
  const h=Math.floor(minutes/60),m=minutes%60
  return h?h+' h'+(m?' '+String(m).padStart(2,'0'):''):m+' min'
}
const stars=new Set(JSON.parse(localStorage.stars||'[]'))
function toast(message){
  clearTimeout(timer)
  $('output').textContent=message
  $('output').hidden=false
  timer=setTimeout(()=>$('output').hidden=true,3500)
}
function launch(kind){
  const play=kind==='play'
  if(play&&source.platform==='steam'&&!hasSteam)return action('getSteam')
  const name=play?platformNames[source.platform]:'Steam'
  action(kind,play?{game:current.id,platform:source.platform}:current?.id).then(()=>{
    if(play)toast('Demande envoyée à '+name)
  }).catch(()=>toast('Impossible d’ouvrir '+name))
}
function artwork(img,url){
  img.hidden=!url
  img.onerror=()=>img.hidden=true
  if(url) img.src=url
  else img.removeAttribute('src')
}
function select(game,scroll=true){
  current=game
  $('#hero').hidden=!game
  if(!game)return
  artwork($('#back'),game.hero||game.cover)
  artwork($('#logo'),game.logo)
  $('#logo').alt=game.name
  $('h1').textContent=game.name
  $('h1').hidden=!!game.logo
  $('#logo').onerror=()=>{ $('#logo').hidden=true; $('h1').hidden=false }
  const last=game.played?'Dernière partie le '+new Date(game.played*1000).toLocaleDateString('fr-FR'):''
  $('#meta').textContent=[game.minutes?duration(game.minutes)+' de jeu':'',last].filter(Boolean).join('   •   ')
  const owners=$('#owners')
  owners.hidden=!game.owners.length
  owners.replaceChildren(...game.owners.map(({id,name})=>{
    const chip=document.createElement('button')
    chip.textContent=name
    chip.setAttribute('aria-pressed',String(friendId===id))
    chip.setAttribute('aria-label','Jeux en commun avec '+name)
    chip.onclick=()=>filterFriend(friendId===id?null:id)
    return chip
  }))
  chooseSource(game)
  $('#star').classList.toggle('on',stars.has(game.id))
  $('#star').title=stars.has(game.id)?'Retirer des favoris':'Ajouter aux favoris'
  document.querySelectorAll('[data-id]').forEach(el=>el.classList.toggle('selected',el.dataset.id===game.id))
  if(scroll)$('article').scrollTo({top:0,behavior:'smooth'})
}
function tile(g){
  const btn=document.createElement('button')
  btn.dataset.id=g.id
  btn.className='tile'
  const installed=platform?g.sources.find(s=>s.platform===platform).installed:g.installed
  btn.setAttribute('aria-label',[g.name,...g.sources.map(s=>platformNames[s.platform]),installed?'Installé':'Non installé',duration(g.minutes)].filter(Boolean).join(' · '))
  const img=document.createElement('img')
  img.alt=''
  img.loading='lazy'
  artwork(img,g.cover)
  const name=document.createElement('span')
  name.textContent=g.name
  btn.append(img,name)
  btn.dataset.status=installed?'Installé':'Non installé'
  if(g.sources.length>1||g.sources[0].platform!=='steam'){
    const badge=document.createElement('div')
    badge.className='platformBadge'
    badge.append(...g.sources.map(s=>mark(s.platform)))
    btn.append(badge)
  }
  if(g.minutes>0)btn.dataset.duration=duration(g.minutes)
  if(stars.has(g.id)){
    const star=document.createElement('strong')
    star.textContent='★'
    btn.append(star)
  }
  btn.onclick=()=>select(g)
  return btn
}
function render(){
  const normalize=s=>s.toLowerCase().replace(/[®™]/g,'').replace(/[_: -]+/g,' ').trim()
  const query=normalize($('#search').value)
  const onlyStars=page==='favorites'
  visible=games.filter(g=>g.sources.some(s=>(!platform||s.platform===platform)&&(page!=='installed'||s.installed))&&(!onlyStars||stars.has(g.id))&&
    (!friendId||g.owners.some(owner=>owner.id===friendId))&&normalize(g.name).includes(query))
  $('#platform summary span').textContent=platformNames[platform]||'Plateformes'
  $('#platform summary').classList.toggle('active',!!platform)
  for(const option of $('#platformList').children)option.classList.toggle('active',option.dataset.platform===platform)
  $('#friends').hidden=!profiles.size||localStorage.hideFriendFilter==='1'
  if($('#friends').hidden)$('#friends').open=false
  $('#friends summary span').textContent=profiles.get(friendId)||'Amis'
  $('#friends summary').classList.toggle('active',!!friendId)
  $('#clearFriend').hidden=!friendId
  // Les bulles de la bannière restent utilisables même sans le menu Amis.
  $('#clearFriend span').hidden=!$('#friends').hidden
  $('#clearFriend span').textContent=profiles.get(friendId)||''
  for(const option of $('#profiles').children){
    option.classList.toggle('active',option.dataset.friend===friendId)
  }
  visible.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name,'fr'):b[sort]-a[sort])
  for(const btn of document.querySelectorAll('nav button[id]'))btn.classList.toggle('active',btn.id===page)
  $('h2').textContent=query?'Résultats':onlyStars?'Favoris':page==='installed'?'Installés':'Bibliothèque'
  $('b').textContent=visible.length
  $('#grid').replaceChildren(...visible.map(g=>tile(g)))
  const welcome=page==='library'&&!query&&!platform&&!friendId&&!games.some(g=>g.sources.some(s=>s.platform==='steam'))
  $('#welcome').classList.toggle('inlineLogin',!!games.length)
  $('#welcome').hidden=!welcome
  $('#empty').textContent=welcome||visible.length?'':friendId?'Aucun jeu en commun dans cette sélection.':query?'Aucun résultat':onlyStars?'Utilise l’étoile d’un jeu pour l’ajouter aux favoris.':platform?'Aucun jeu installé sur '+platformNames[platform]+'.':'Aucun jeu installé sur ce PC.'
  select(visible.find(g=>g.id===current?.id)||visible[0],false)
}
let generation=0
async function refresh(){
  const ticket=++generation
  $('#refresh').disabled=true
  $('#scanStatus').hidden=!!allGames.length
  $('#connect').disabled=true
  let res
  try{res=await action('scan')}
  finally{
    if(ticket===generation){
      $('#refresh').disabled=false
      $('#scanStatus').hidden=true
      $('#connect').disabled=false
    }
  }
  if(ticket!==generation)return
  hasSteam=res.local
  syncState=res.sync
  $('#integrations').dataset.battle=res.battle
  const warning={empty:'Aucun jeu renvoyé par Steam. Vérifie ton compte ou reconnecte-toi.',partial:'Import incomplet. Actualise la bibliothèque pour réessayer.',error:'Steam est inaccessible. Vérifie ta connexion puis actualise.'}[syncState]
  $('#accountHint').textContent=warning||'Connecte-toi sur la page officielle de Steam pour afficher tes jeux sur ce PC.'
  $('#disconnect').hidden=syncState==='off'
  $('#accountLogin').hidden=syncState==='ok'
  if(warning)toast(warning)
  allGames=res.games
  applyPlatforms()
  if(res.skipped)toast('Certaines données de bibliothèque sont inaccessibles')
}
for(const btn of document.querySelectorAll('[data-link]'))btn.onclick=()=>launch(btn.dataset.link)
for(const name of ['play','details'])$('#'+name).onclick=()=>launch(name)
for(const name of ['library','favorites','installed'])$('#'+name).onclick=()=>{
  showPage(name);$('#search').value='';render();$('article').scrollTop=0
}
$('#star').onclick=()=>{
  const id=current.id
  if(stars.has(id))stars.delete(id)
  else stars.add(id)
  localStorage.stars=JSON.stringify([...stars])
  render()
}
function setCoverSize(large){
  $('#grid').classList.toggle('large',large)
  const button=$('#layout')
  button.title=large?'Vignettes moyennes':'Grandes vignettes'
  button.setAttribute('aria-label',button.title)
  button.replaceChildren(lucide.createElement(large?lucide.Grid3x3:lucide.Grid2x2))
}
$('#layout').onclick=()=>{
  const large=!$('#grid').classList.contains('large')
  setCoverSize(large)
  localStorage.coverSize=large?'large':'medium'
}
$('#search').oninput=()=>{
  if($('article').hidden)showPage('library')
  render();$('article').scrollTop=0
}
const menu=$('#order')
for(const dropdown of document.querySelectorAll('.line details')){
  dropdown.ontoggle=()=>dropdown.classList.toggle('up',innerHeight-dropdown.getBoundingClientRect().bottom<235)
  document.addEventListener('click',e=>{if(!dropdown.contains(e.target))dropdown.open=false})
  dropdown.onfocusout=e=>{if(e.relatedTarget&&!dropdown.contains(e.relatedTarget))dropdown.open=false}
}
for(const btn of menu.querySelectorAll('button'))btn.onclick=()=>{
  sort=btn.dataset.sort
  menu.querySelector('.active').classList.remove('active')
  btn.classList.add('active')
  $('#order span').textContent=btn.textContent
  menu.open=false
  $('#order summary').focus()
  render()
}
$('#refresh').onclick=()=>refresh().then(()=>{if(['ok','off'].includes(syncState))toast('Bibliothèque actualisée')})
$('#folder').onclick=async()=>{
  if(await action('folder'))await refresh()
  else toast('Sélectionne le dossier Steam contenant steamapps.')
}
window.alt.onConnected(async()=>{
  $('#library').click()
  $('#welcome').hidden=true
  toast('Récupération des jeux Steam…')
  await refresh()
  if(syncState==='ok')toast('Bibliothèque Steam synchronisée')
})
const community=$('#community'),brand=$('.brand'),panel=$('#communityPanel')
function setCompactNav(enabled){
  if(enabled!==panel.classList.contains('compact')){
    panel.classList.toggle('compact',enabled)
    if(enabled){
      panel.prepend($('#store'),$('#library'),$('#news'))
      for(const btn of panel.querySelectorAll('button[title]')){
        const label=document.createElement('span')
        label.textContent=btn.id==='news'?'Nouveautés':btn.title
        btn.append(label)
      }
    }else{
      for(const label of panel.querySelectorAll('button span'))label.remove()
      $('#installed').before($('#library'))
      $('#downloads').before($('#news'),$('#store'))
    }
  }
  markNavigation()
}
function markNavigation(){
  brand.classList.toggle('active',panel.contains(document.getElementById(page)))
  for(const item of panel.children)item.setAttribute('aria-current',item.id===page?'page':'false')
  for(const btn of document.querySelectorAll('nav button[id]')) {
    btn.removeAttribute('aria-current')
    btn.classList.toggle('active',btn.id===page)
  }
}
let menuTimer,pinned=false
function communityOpen(open){
  clearTimeout(menuTimer)
  panel.hidden=!open
  brand.setAttribute('aria-expanded',String(open))
  if(!open)pinned=false
}
community.onpointerenter=e=>{
  clearTimeout(menuTimer)
  if(e.pointerType==='mouse'&&panel.hidden)menuTimer=setTimeout(()=>communityOpen(true),120)
}
community.onpointerleave=()=>{
  clearTimeout(menuTimer)
  if(!pinned)menuTimer=setTimeout(()=>communityOpen(false),200)
}
brand.onclick=()=>{
  pinned=!pinned
  communityOpen(pinned)
}
community.onkeydown=e=>{
  if(!['ArrowDown','ArrowUp'].includes(e.key))return
  e.preventDefault()
  pinned=true
  communityOpen(true)
  const next=e.key==='ArrowDown'?e.target.nextElementSibling:e.target.previousElementSibling
  const first=e.key==='ArrowDown'?panel.firstElementChild:panel.lastElementChild
  ;(e.target===brand?first:next||first).focus()
}
community.onfocusout=e=>{if(!community.contains(e.relatedTarget))communityOpen(false)}
document.addEventListener('pointerdown',e=>{if(!community.contains(e.target))communityOpen(false)})
window.addEventListener('blur',()=>communityOpen(false))
document.onkeydown=e=>{
  if($('#appearance').open)return
  if(e.key==='Escape'&&!panel.hidden){communityOpen(false);brand.focus();return}
  if(e.ctrlKey&&e.key==='k'){e.preventDefault();$('#search').select()}
  const open=$('.line details[open]')
  if(e.key==='Escape'&&open){open.open=false;open.querySelector('summary').focus();return}
  if(e.key==='Escape'&&!$('article').hidden){$('#search').value='';render()}
}
lucide.createIcons()
setCoverSize(localStorage.coverSize==='large')
refresh().catch(()=>toast('Lecture de la bibliothèque impossible'))


let transferTimer
const webPages=new Map([['connect','connect'],['store','open'],['news','news'],['activity','activity'],['profile','profile']])
function showPage(name){
  communityOpen(false)
  clearInterval(transferTimer)
  const web=webPages.has(name)
  if(!web&&webPages.has(page))action('shop','close')
  page=name
  markNavigation()
  $('#webTools').hidden=!web
  $('#refresh').hidden=web
  $('#externalStore').hidden=name!=='store'
  $('article').hidden=web||name==='downloads'
  $('#storePanel').hidden=!web
  if($('article').hidden)$('#search').value=''
  $('#downloadPanel').hidden=name!=='downloads'
}
async function shop(command){
  const loading={connect:'de la connexion Steam',activity:'de l’activité',profile:'du profil',news:'des nouveautés',store:'du magasin'}
  $('#storeStatus').textContent='Chargement '+loading[page]+'…'
  try{await action('shop',command)}
  catch{$('#storeStatus').textContent='Page indisponible. Réessaie dans un instant.'}
}
for(const [name,command] of webPages){
  $('#'+name).onclick=()=>{showPage(name);shop(command)}
}
$('#homeStore').onclick=()=>shop('home')
$('#backStore').onclick=()=>shop('back')
$('#reloadStore').onclick=()=>shop('reload').then(()=>{
  if(webPages.has(page))shop(webPages.get(page))
})

function bytes(n){
  const unit=Math.min(3,Math.max(0,Math.floor(Math.log10(n||1)/3)))
  return (n/1000**unit).toLocaleString('fr-FR',{maximumFractionDigits:2})+' '+['o','Ko','Mo','Go'][unit]
}
async function updateTransfers(){
  const status=$('#transferStatus')
  try{
    const {rows,skipped}=await action('transfers')
    if(page!=='downloads')return
    $('#transfers').replaceChildren(...rows.map(row=>{
      const card=document.createElement('div')
      const title=document.createElement('h3')
      title.textContent=row.name
      const info=document.createElement('span')
      info.textContent=row.status
      card.append(title,info)
      if(row.total>0&&row.done<row.total){
        const bar=document.createElement('progress')
        bar.max=row.total
        bar.value=row.done
        bar.setAttribute('aria-label',row.name)
        info.textContent+=' · '+bytes(row.done)+' / '+bytes(row.total)+' · '+Math.floor(100*row.done/row.total)+' %'
        card.append(bar)
      }
      return card
    }))
    status.textContent=skipped?'Certaines bibliothèques sont inaccessibles.':rows.length?
      'Progression selon les données locales de Steam.':'Aucun téléchargement détecté.'
  }catch{status.textContent='Impossible de lire la progression dans Steam.'}
}
$('#downloads').onclick=()=>{
  showPage('downloads')
  updateTransfers()
  transferTimer=setInterval(updateTransfers,3000)
}

