const $=s=>document.querySelector(s)
const action=window.alt.action
let games=[], visible=[], current, page='library', sort='played', timer
let friendId=null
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
  if(!profiles.size)$('#profiles').textContent='Aucun jeu partagé connu dans le cache Steam.'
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
  action(kind,current?.id).then(()=>{
    if(kind==='play') toast('Demande envoyée à Steam')
  }).catch(()=>toast('Impossible d’ouvrir Steam'))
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
  $('#play').replaceChildren(lucide.createElement(game.installed?lucide.Play:lucide.Download),game.installed?'Jouer':'Installer')
  $('#play').title=game.installed?'Lancer dans Steam':'Vérifier l’accès et installer dans Steam'
  $('#star').classList.toggle('on',stars.has(game.id))
  $('#star').title=stars.has(game.id)?'Retirer des favoris':'Ajouter aux favoris'
  document.querySelectorAll('[data-id]').forEach(el=>el.classList.toggle('selected',el.dataset.id===game.id))
  if(scroll)$('article').scrollTo({top:0,behavior:'smooth'})
}
function tile(g){
  const btn=document.createElement('button')
  btn.dataset.id=g.id
  btn.className='tile'
  btn.setAttribute('aria-label',[g.name,g.installed?'Installé':'Non installé',duration(g.minutes)].filter(Boolean).join(' · '))
  const img=document.createElement('img')
  img.alt=''
  img.loading='lazy'
  artwork(img,g.cover)
  const name=document.createElement('span')
  name.textContent=g.name
  btn.append(img,name)
  btn.dataset.status=g.installed?'Installé':'Non installé'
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
  const query=$('#search').value.toLowerCase().trim()
  const onlyStars=page==='favorites'
  visible=games.filter(g=>(page!=='installed'||g.installed)&&(!onlyStars||stars.has(g.id))&&
    (!friendId||g.owners.some(owner=>owner.id===friendId))&&g.name.toLowerCase().includes(query))
  $('#friends summary span').textContent=profiles.get(friendId)||'Amis'
  $('#friends summary').classList.toggle('active',!!friendId)
  $('#clearFriend').hidden=!friendId
  for(const option of $('#profiles').children){
    option.classList.toggle('active',option.dataset.friend===friendId)
  }
  visible.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name,'fr'):b[sort]-a[sort])
  for(const btn of document.querySelectorAll('nav button[id]'))btn.classList.toggle('active',btn.id===page)
  $('h2').textContent=query?'Résultats':onlyStars?'Favoris':page==='installed'?'Installés':'Bibliothèque'
  $('b').textContent=visible.length
  $('#grid').replaceChildren(...visible.map(g=>tile(g)))
  $('#empty').textContent=visible.length?'':friendId?'Aucun jeu en commun dans cette sélection.':query?'Aucun résultat':onlyStars?'Utilise l’étoile d’un jeu pour l’ajouter aux favoris.':'Aucune installation détectée. Vérifie le chemin de Steam.'
  select(visible.find(g=>g.id===current?.id)||visible[0],false)
}
async function refresh(){
  const res=await action('scan')
  games=res.games
  buildProfiles()
  render()
  if(res.skipped)toast('Certaines données Steam sont inaccessibles')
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
$('#refresh').onclick=()=>refresh().then(()=>toast('Bibliothèque actualisée'))
document.onkeydown=e=>{
  if($('#appearance').open)return
  if(e.ctrlKey&&e.key==='k'){e.preventDefault();$('#search').select()}
  const open=$('.line details[open]')
  if(e.key==='Escape'&&open){open.open=false;open.querySelector('summary').focus();return}
  if(e.key==='Escape'&&!$('article').hidden){$('#search').value='';render()}
}
lucide.createIcons()
setCoverSize(localStorage.coverSize==='large')
refresh().catch(()=>toast('Lecture de la bibliothèque impossible'))


let transferTimer
function showPage(name){
  clearInterval(transferTimer)
  const web=name==='store'||name==='news'
  if(!web&&(page==='store'||page==='news'))action('shop','close')
  page=name
  $('#webTools').hidden=!web
  $('#refresh').hidden=web
  $('#externalStore').hidden=name!=='store'
  $('article').hidden=web||name==='downloads'
  $('#storePanel').hidden=!web
  if($('article').hidden)$('#search').value=''
  $('#downloadPanel').hidden=name!=='downloads'
  for(const btn of document.querySelectorAll('nav button[id]'))btn.classList.toggle('active',btn.id===page)
}
async function shop(command){
  $('#storeStatus').textContent=page==='news'?'Chargement des nouveautés…':'Chargement du magasin…'
  try{await action('shop',command)}
  catch{$('#storeStatus').textContent='Page indisponible. Réessaie dans un instant.'}
}
$('#store').onclick=()=>{showPage('store');shop('open')}
$('#news').onclick=()=>{showPage('news');shop('news')}
$('#homeStore').onclick=()=>shop('home')
$('#backStore').onclick=()=>shop('back')
$('#reloadStore').onclick=()=>shop('reload').then(()=>{
  if(page==='store'||page==='news')shop(page==='news'?'news':'open')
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

