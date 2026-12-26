const fs = require('node:fs')
const {Resvg} = require('@resvg/resvg-js')

// Render each size directly from the approved Umbra artwork.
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

const src=fs.readFileSync('umbra-source.png').toString('base64')
writeIcon('alt-steam-neon.ico',width=>{
  const svg='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+width+'" height="'+width+'"><image width="100%" height="100%" xlink:href="data:image/png;base64,'+src+'"/></svg>'
  const png=new Resvg(svg).render().asPng()
  if(width===256||width===32)fs.writeFileSync('neon-'+width+'.png',png)
  return png
})
