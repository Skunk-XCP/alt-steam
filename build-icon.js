const fs = require('node:fs')
const {Resvg} = require('@resvg/resvg-js')
const {siSteam} = require('simple-icons')

// Steam glyph from Simple Icons. Render each Windows size from the vector.
const sizes = [16,20,24,32,40,48,64,96,128,256]
function writeIcon(file,render){
  const header = Buffer.alloc(6+16*sizes.length)
  header.writeUInt16LE(1,2)
  header.writeUInt16LE(sizes.length,4)
  let offset = header.length
  const images = sizes.map((width,i)=>{
    const png = render(width)
    const pos = 6+16*i
    header[pos]=header[pos+1]=width%256
    header.writeUInt16LE(1,pos+4)
    header.writeUInt16LE(32,pos+6)
    header.writeUInt32LE(png.length,pos+8)
    header.writeUInt32LE(offset,pos+12)
    offset+=png.length
    return png
  })
  fs.writeFileSync(file,Buffer.concat([header,...images]))
}
function neonIcon(width){
  const neon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="256" height="256">
  <defs>
    <linearGradient id="night" x2="0" y2="1">
      <stop stop-color="#0b0921"/><stop offset=".35" stop-color="#1b1146"/>
      <stop offset=".61" stop-color="#451496"/><stop offset=".83" stop-color="#7823fc"/>
      <stop offset="1" stop-color="#ca66ff"/>
    </linearGradient>
    <radialGradient id="bloom" cx=".59" cy="1.04" r=".61">
      <stop stop-color="#ffd4ff"/><stop offset=".24" stop-color="#e658ff"/>
      <stop offset=".63" stop-color="#9626ff" stop-opacity=".6"/>
      <stop offset="1" stop-color="#631cff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="rim" x2=".2" y2="1">
      <stop stop-color="#6749ce"/><stop offset=".48" stop-color="#924aff"/>
      <stop offset="1" stop-color="#f9baff"/>
    </linearGradient>
    <clipPath id="disc"><circle cx="12" cy="12" r="11.97"/></clipPath>
    <clipPath id="ink"><path d="${siSteam.path}"/></clipPath>
    <filter id="light"><feGaussianBlur stdDeviation=".65"/></filter>
  </defs>
  <g clip-path="url(#disc)">
    <circle cx="12" cy="12" r="12" fill="white"/>
    <path d="${siSteam.path}" fill="url(#night)"/>
    <path d="${siSteam.path}" fill="url(#bloom)"/>
    <circle cx="12" cy="12" r="11.93" stroke="url(#rim)" stroke-width=".34" fill="none"/>
    <g clip-path="url(#ink)"><path d="${siSteam.path}" fill="none" stroke="#bc75ff" stroke-width=".82" opacity=".72" filter="url(#light)"/></g>
    <path d="${siSteam.path}" fill="none" stroke="white" stroke-width="${width<=32?'.16':'.07'}"/>
  </g></svg>`
  return new Resvg(neon,{fitTo:{mode:'width',value:width}}).render().asPng()
}
writeIcon('alt-steam-neon.ico',width=>{
  const png=neonIcon(width)
  if(width===256||width===32)fs.writeFileSync('neon-'+width+'.png',png)
  return png
})

