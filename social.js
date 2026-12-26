const buttons=[...document.querySelectorAll('nav button')]
const list=document.querySelector('#list'),message=document.querySelector('p'),launch=document.querySelector('#open')
const readEA=document.querySelector('#readEA')
const saved=document.querySelector('#saved')
document.querySelector('#forget').onclick=()=>window.social.forgetUbisoft().catch(()=>{
  saved.querySelector('span').textContent='Effacement impossible'
})
readEA.onclick=()=>{
  const active=readEA.ariaPressed!=='true'
  readEA.ariaPressed=String(active)
  readEA.textContent=active?'Arrêter la lecture du volet EA':'Lire le volet Amis EA'
  previous=null
  window.social.readEA(active)
  if(active)message.textContent='Lecture locale en cours…'
}
let selection='all',data={},previous
function render(){
  const single=!['steam','all'].includes(selection)
  const savedAt=data.ubisoft?.savedAt
  saved.hidden=selection!=='ubisoft'||!savedAt
  if(!saved.hidden){
    const date=new Date(savedAt).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
    saved.querySelector('span').textContent='Liste du '+date
  }
  const entries=Object.entries(data).filter(([id])=>selection==='all'||id===selection)
  const rows=entries.flatMap(([id,group])=>group.friends.map(friend=>({...friend,id})))
  const key=JSON.stringify([selection,entries])
  if(key===previous)return
  previous=key
  for(const button of buttons)button.setAttribute('aria-pressed',String(button.id===selection))
  const scroll=list.scrollTop
  list.replaceChildren(...rows.map(({id,name,status,state})=>{
    const row=document.createElement('div'),icon=document.createElement('i'),label=document.createElement('div')
    const user=document.createElement('strong'),detail=document.createElement('small')
    row.className='row '+state
    icon.className=id
    icon.title=document.getElementById(id).title
    user.textContent=name
    detail.textContent=id==='ubisoft'&&savedAt?(single?'Statut indisponible':'Ubisoft · liste mémorisée'):status||icon.title
    label.append(user,detail)
    row.append(icon,label)
    return row
  }))
  list.scrollTop=scroll
  launch.hidden=!single
  readEA.hidden=selection!=='ea'
  message.hidden=!single||!!rows.length
  if(single){
    const title=document.getElementById(selection).title
    launch.textContent='Ouvrir '+title
    message.textContent=!data[selection]?'Recherche des contacts…':data[selection].running?
      'Aucun contact lisible. Vérifie ta connexion et affiche la liste d’amis dans '+title+'.':
      'Ouvre '+title+' et affiche ta liste d’amis pour synchroniser les contacts visibles.'
  }
  window.social.layout(single?-1:40+Math.min(3,rows.length)*46)
}
for(const button of buttons)button.onclick=()=>{
  selection=button.id
  list.scrollTop=0
  render()
  window.social.filter(selection)
}
launch.onclick=()=>window.social.open(selection).catch(()=>{
  message.hidden=false
  message.textContent='Impossible d’ouvrir le client.'
})
window.social.subscribe(value=>{data=value;render()})
render()
