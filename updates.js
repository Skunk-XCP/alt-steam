const repo='Skunk-XCP/alt-steam'
const releases='https://github.com/'+repo+'/releases/latest'

function latestVersion(release,current){
  const tag=release.tag_name
  if(!/^v\d+\.\d+\.\d+$/.test(tag)||release.draft||release.prerelease)throw Error('Version non stable')
  const version=tag.slice(1)
  const asset='Alt-Steam-'+version+'-Windows-x64.zip'
  if(!release.assets?.some(a=>a.name===asset&&a.state==='uploaded'))throw Error('Archive indisponible')
  const parts=current.split('.').map(Number)
  const diff=version.split('.').map((n,i)=>Number(n)-parts[i]).find(n=>n!==0)
  return diff>0?version:null
}

async function check(current){
  const res=await fetch('https://api.github.com/repos/'+repo+'/releases/latest',{
    signal:AbortSignal.timeout(10000),headers:{Accept:'application/vnd.github+json'}
  })
  if(!res.ok)throw Error('GitHub indisponible')
  return latestVersion(await res.json(),current)
}
module.exports={check,latestVersion,releases}
