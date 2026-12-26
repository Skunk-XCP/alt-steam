const fs=require('node:fs')
const path=require('node:path')
const {execFile}=require('node:child_process')
const {promisify}=require('node:util')
async function readArea(area){
  const shell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
  const script=fs.readFileSync(path.join(__dirname,'ea-visible.ps1'),'utf8')
  const {stdout}=await promisify(execFile)(shell,['-NoProfile','-NonInteractive','-Command',script],{
    env:{...process.env,ALT_EA_AREA:area},windowsHide:true,timeout:12000
  })
  return JSON.parse(stdout)
}
function eaRoster({lines}){
  const title=lines.find(l=>/^(amis|friends)\s*\d+\s*\/\s*\d+/i.test(l.text))
  if(!title)return []
  const [online,total]=title.text.match(/\d+/g).map(Number)
  const end=lines.find(l=>l.y>title.y&&/import.*(amis|friends)|discussions|conversations|chats/i.test(l.text))
  const rows=lines.filter(l=>l.y>title.y+title.h*2&&l.y<(end?.y??Infinity)&&l.x>=title.x+title.h&&
    l.x<title.x+title.h*7&&l.text.length<=48&&!/^(rechercher|search|ajouter|add friend)/i.test(l.text)).sort((a,b)=>a.y-b.y)
  const result=[]
  for(const row of rows){
    const prev=result.at(-1)
    if(prev&&row.y-prev.y<title.h*2.5){
      if(online&&/^(en ligne|online|absent|away|in game|en jeu|joue à|playing)/i.test(row.text))prev.status=row.text
      continue
    }
    if(result.length>=total)break
    result.push({name:row.text.trim(),y:row.y,status:online?'':'Hors ligne'})
  }
  return result.map(({name,status})=>({name,status,state:online?'unknown':'offline'}))
}
function eaLibrary({lines,height,width},grid={}){
  const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()
  const headings=lines.filter(l=>/^(?:ma bibliotheque|bibliotheque|mes jeux|jeux possedes|my games|game library|library|owned games|jeux installes|installed games)\b/i.test(normalize(l.text)))
  const games=headings.find(l=>/^(mes jeux|my games|owned games)/i.test(l.text))
  if(lines.some(l=>/promotions de fin|les plus populaires|prix normal|prix reduit|most popular/i.test(normalize(l.text))))return []
  if(!headings.length&&(!grid.columns||grid.width!==width))return []
  const top=games?.y??(headings.length?Math.min(...headings.map(l=>l.y)):65)
  const stop=Math.min(height,...lines.filter(l=>l.y>top&&/^(?:les plus populaires|recommended|recommandations|parcourir|free games|jeux gratuits|suggestions|offres)/i.test(l.text)).map(l=>l.y))
  const labels=lines.filter(l=>l.y>top+18&&l.y<stop&&l.h>=9&&l.h<28&&l.text.length>=2&&l.text.length<=100)
    .filter(l=>!headings.includes(l)&&!/[€$@]|^(?:\+|trier|afficher|filtre|telecharger|installer|jouer|gerer|ajouter|derniere|sort |filter|download|play$|manage|search|recherch|[\d\s]+$)/i.test(normalize(l.text)))
    .filter(l=>!lines.some(price=>price.y>l.y&&price.y-l.y<45&&Math.abs(price.x-l.x)<50&&/[€$]/.test(price.text)))
    .sort((a,b)=>a.y-b.y||a.x-b.x)
  // Les légendes de cartes sont alignées, même quand les jaquettes contiennent du texte.
  const aligned=l=>labels.filter(other=>Math.abs(other.y-l.y)<=5&&Math.abs(other.x-l.x)>80)
  const start=labels.find(l=>aligned(l).length>=2)
  if(games&&start){
    grid.columns=[start,...aligned(start)].map(l=>l.x)
    grid.width=width
  }
  const joined=new Set(),titles=[]
  for(const label of labels){
    if(joined.has(label))continue
    if(grid.columns&&!grid.columns.some(x=>Math.abs(x-label.x)<=10))continue
    if((start||!headings.length)&&!aligned(label).length)continue
    const next=labels.find(l=>l.y>label.y+9&&l.y<=label.y+25&&Math.abs(l.x-label.x)<8)
    if(next)joined.add(next)
    titles.push((label.text+(next?' '+next.text:'')).replace(/\(TM\)|[™®]|—(?= )/gi,'').trim())
  }
  return titles
}
module.exports={readArea,eaRoster,eaLibrary}
