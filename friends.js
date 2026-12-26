const {execFile}=require('node:child_process')
const {promisify}=require('node:util')
const path=require('node:path')

// Limiter les lectures aux lignes accessibles des listes d'amis. Ne jamais
// parcourir les messages, les formulaires de connexion ou les zones de saisie.
const script=String.raw`
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName UIAutomationTypes,UIAutomationClient -ErrorAction Stop
$clients=@{ea=@('EADesktop');ubisoft=@('upc','UbisoftConnect','UbisoftConnectWebCore');battle=@('Battle.net')}
$clients.gog=@('GalaxyClient','GalaxyClient Helper')
$clients.epic=@('EpicGamesLauncher','EpicWebHelper')
$result=@{}
$tree=[Windows.Automation.TreeScope]::Descendants
$any=[Windows.Automation.Condition]::TrueCondition
$walker=[Windows.Automation.TreeWalker]::ControlViewWalker
foreach($key in $clients.Keys){
  $apps=Get-Process -Name $clients[$key] -ErrorAction SilentlyContinue
  $rows=@(foreach($app in $apps){
    if(!$app.MainWindowHandle){continue}
    try {
      $root=[Windows.Automation.AutomationElement]::FromHandle($app.MainWindowHandle)
      if($key -eq 'ubisoft'){
        # Le volet compact Chromium expose les pseudos comme noms des avatars.
        $bounds=$root.Current.BoundingRectangle
        $images=[Windows.Automation.PropertyCondition]::new(
          [Windows.Automation.AutomationElement]::ControlTypeProperty,[Windows.Automation.ControlType]::Image)
        $candidates=$root.FindAll($tree,$images)
        if(!$candidates.Count){
          # Chromium ne charge parfois son arbre qu'après une requête MSAA.
          $hostElement=$root.FindAll($tree,$any) | Where-Object {$_.Current.ClassName -eq 'Chrome_RenderWidgetHostHWND'} | Select-Object -First 1
          if($hostElement){
            Add-Type -ReferencedAssemblies Accessibility -TypeDefinition @'
using System;
using System.Collections.Generic;
using Accessibility;
using System.Runtime.InteropServices;
public static class AltAccessibility {
  [DllImport("oleacc.dll")]
  static extern int AccessibleObjectFromWindow(IntPtr hwnd, uint id, ref Guid iid, [MarshalAs(UnmanagedType.Interface)] out object value);
  public static object Client(IntPtr hwnd) {
    var iid = new Guid("618736e0-3c3d-11cf-810c-00aa00389b71");
    object client;
    AccessibleObjectFromWindow(hwnd, 0xfffffffc, ref iid, out client);
    return client;
  }
  [DllImport("oleacc.dll")]
  static extern int AccessibleChildren(IAccessible parent,int start,int count,
    [Out,MarshalAs(UnmanagedType.LPArray,SizeParamIndex=2)] object[] items,out int actual);
  public class Avatar { public string name; public int left,top,size; }
  public static Avatar[] List(object client,int left,int top) {
    var found = new List<Avatar>();
    var nodes = new Stack<IAccessible>();
    if(client is IAccessible) nodes.Push((IAccessible)client);
    for(int n=0;nodes.Count>0 && n<1500;n++){
      var el=nodes.Pop();
      try{
        int x,y,w,h;
        el.accLocation(out x,out y,out w,out h,0);
        if(w>0 && x+w<left)continue;
        int role=(int)el.get_accRole(0);
        if(role==40 && w>=16 && w<=96 && x>=left && y>=top && Math.Abs(w-h)<=4){
          var label=el.get_accName(0);
          if(!String.IsNullOrEmpty(label))found.Add(new Avatar{name=label,left=x,top=y,size=w});
        }
        int count=Math.Min(el.accChildCount,300),actual;
        if(count<=0)continue;
        var children=new object[count];
        if(AccessibleChildren(el,0,count,children,out actual)<0)continue;
        for(int i=0;i<actual;i++)if(children[i] is IAccessible)nodes.Push((IAccessible)children[i]);
      }catch(COMException){}
    }
    return found.ToArray();
  }
}
'@
            $accessible=[AltAccessibility]::Client([IntPtr]$hostElement.Current.NativeWindowHandle)
            [void]$accessible.accChildCount
            Start-Sleep -Milliseconds 500
            $candidates=$root.FindAll($tree,$images)
            if(!$candidates.Count){
              $result.ubisoftAvatars=@([AltAccessibility]::List($accessible,($bounds.Left+$bounds.Width*0.65),($bounds.Top+95)))
              continue
            }
          }
        }
        $avatars=@(foreach($image in $candidates){
          $info=$image.Current
          $rect=$info.BoundingRectangle
          if($rect.IsEmpty -or $rect.Width -lt 16 -or $rect.Width -gt 96 -or
            [Math]::Abs($rect.Width-$rect.Height) -gt 4 -or $rect.Left -lt $bounds.Left+$bounds.Width*0.65 -or
            $rect.Top -lt $bounds.Top+95 -or $info.Name -notmatch '^[a-zA-Z0-9._-]{3,30}$'){continue}
          @{name=$info.Name;left=[int]$rect.Left;top=[int]$rect.Top;size=[int]$rect.Width}
        })
        $result.ubisoftAvatars=$avatars
        if($avatars.Count -ge 2){continue}
      }
      foreach($el in $root.FindAll($tree,$any)){
        $c=$el.Current
        if($c.IsOffscreen -or $c.IsPassword){continue}
        $kind=$c.ControlType.ProgrammaticName
        $tag=$c.ClassName+' '+$c.AutomationId
        if($tag -match 'chat|message|request|invite|suggest|search|addfriend'){continue}
        if($tag -notmatch '(friend|contact|roster)[_ -]?(row|card|tile|entry|item|delegate|listitem)'){
          if($kind -notin 'ControlType.ListItem','ControlType.TreeItem','ControlType.DataItem','ControlType.Button'){continue}
          $parent=$el
          $found=$false
          for($i=0;$i -lt 5;$i++){
            $parent=$walker.GetParent($parent)
            if(!$parent -or $parent.Equals($root)){break}
            $p=$parent.Current
            if(($p.ClassName+' '+$p.AutomationId) -match 'chat|message|request|invite|suggest|search'){break}
            if(($p.ClassName+' '+$p.AutomationId) -match '(friend|contact|roster)s?[_ -]?(list|group|section)' -or $p.Name -match '^(amis|friends|contacts|en ligne|online|offline|hors ligne)(\s*\(\d+\))?$'){
              $found=$true;break
            }
          }
          if(!$found){continue}
        }
        $parts=@($c.Name)
        foreach($child in $el.FindAll($tree,$any)){
          if($child.Current.ControlType.ProgrammaticName -eq 'ControlType.Text' -and !$child.Current.IsPassword){
            $parts+=$child.Current.Name
          }
        }
        ,@($parts | Where-Object {$_ -and $_.Length -le 160} | Select-Object -Unique -First 4)
      }
    }catch{continue}
  })
  $result[$key]=@{running=[bool]$apps;rows=$rows}
}
ConvertTo-Json -InputObject $result -Depth 6 -Compress
`

function contacts(rows){
  const found=new Map()
  for(const row of rows){
    if(!Array.isArray(row))continue
    const parts=[...new Set(row.flatMap(s=>typeof s==='string'?s.split(/[\r\n]+|,\s+|\s+[·–]\s+/):[])
      .map(s=>s.trim()).filter(Boolean))]
    const name=parts.shift()
    if(!name||name.length>60||/@|^(?:add friend|ajouter un ami|amis|friends|contacts|en ligne|online|offline|hors ligne|inviter|invite|discussion|chat|menu)(?:\s*\(\d+\))?$/i.test(name))continue
    const status=parts.slice(0,2).join(' · ').slice(0,100)
    const state=/hors ligne|offline/i.test(status)?'offline':/en jeu|playing|joue à|in game/i.test(status)?'playing':/en ligne|online/i.test(status)?'online':'unknown'
    if(!found.has(name)||status)found.set(name,{name,status,state})
  }
  return [...found.values()]
}
function avatarRows(avatars){
  const columns=new Map()
  for(const item of avatars){
    if(!/^[a-z0-9._-]{3,30}$/i.test(item.name))continue
    const key=item.left+':'+item.size
    if(!columns.has(key))columns.set(key,[])
    columns.get(key).push(item)
  }
  const group=[...columns.values()].filter(items=>new Set(items.map(i=>i.top)).size>=2)
    .sort((a,b)=>b.length-a.length||b[0].left-a[0].left)[0]||[]
  return group.sort((a,b)=>a.top-b.top).map(i=>[i.name])
}
async function readFriends(useOCR=false){
  const exe=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
  const {stdout}=await promisify(execFile)(exe,['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:12000})
  const {ubisoftAvatars=[],...clients}=JSON.parse(stdout)
  clients.ubisoft.rows.push(...avatarRows(ubisoftAvatars))
  const data=Object.fromEntries(Object.entries(clients).map(([id,{running,rows}])=>[id,{running,friends:contacts(rows)}]))
  if(useOCR&&data.ea.running&&!data.ea.friends.length){
    const {readArea,eaRoster}=require('./ea-visible')
    try{data.ea.friends=eaRoster(await readArea('friends'))}catch{ /* Volet fermé ou réduit. */ }
  }
  return data
}
// Un relevé vide peut simplement signifier que le client est fermé.
// Conserver seulement les pseudos et la date du dernier relevé non vide.
function ubisoftHistory(folder,storage){
  const fs=require('node:fs')
  const file=path.join(folder,'ubisoft-friends.bin')
  let saved=null
  const valid=name=>typeof name==='string'&&name.length>0&&name.length<=60
  try{
    if(storage.isEncryptionAvailable()&&fs.existsSync(file)){
      const state=JSON.parse(storage.decryptString(fs.readFileSync(file)))
      if(Array.isArray(state.names)&&state.names.length&&state.names.every(valid)&&Number.isSafeInteger(state.time))saved=state
    }
  }catch{ /* Une ancienne copie illisible ne bloque pas la liste en direct. */ }
  function resolve(group,now=Date.now()){
    const names=[...new Set((group?.friends||[]).map(friend=>friend.name).filter(valid))]
    if(names.length){
      const write=!saved||JSON.stringify(saved.names)!==JSON.stringify(names)||now-saved.time>=300000
      if(write){
        saved={names,time:now}
        try{
          if(storage.isEncryptionAvailable()){
            fs.writeFileSync(file+'.tmp',storage.encryptString(JSON.stringify(saved)))
            fs.renameSync(file+'.tmp',file)
          }
        }catch{console.warn('Historique Ubisoft conservé en mémoire seulement')}
      }
      return group
    }
    if(!saved)return group
    return {running:!!group?.running,savedAt:saved.time,
      friends:saved.names.map(name=>({name,status:'',state:'unknown'}))}
  }
  function clear(){
    fs.rmSync(file,{force:true})
    fs.rmSync(file+'.tmp',{force:true})
    saved=null
  }
  return {resolve,clear}
}
module.exports={contacts,readFriends,avatarRows,ubisoftHistory}
