/* Shared by the library preview and the isolated Steam views. */
function neonPalette(hex){
  if(!/^#[\da-f]{6}$/i.test(hex))throw Error('Couleur invalide')
  if(hex.toLowerCase()==='#9740ff')return {}
  const [r,g,b]=hex.slice(1).match(/../g).map(n=>parseInt(n,16)/255)
  const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,l=(max+min)/2
  const h=d===0?0:((max===r?(g-b)/d:max===g?2+(b-r)/d:4+(r-g)/d)*60+360)%360
  const sat=d===0?0:d/(1-Math.abs(2*l-1))
  const tone=(light,shift=0,strength=1)=>'hsl('+(h+shift)+' '+(sat*strength*100)+'% '+light+'%)'
  const bright=Math.max(54,Math.min(76,l*100))
  const action=Math.min(32+12*l,39-12*sat*(g-min)/(d||1))
  return {
    '--neon':tone(bright),'--neon-start':tone(bright-6,-12),'--neon-end':tone(bright+4,13),
    '--neon-text':tone(90),'--neon-soft':tone(79),'--neon-rim':tone(40,0,.54),
    '--neon-base':tone(14,0,.34),'--neon-panel':tone(20,0,.4),
    '--neon-action':tone(action,0,.88),'--neon-action-edge':tone(action-6,-10,.85),
    '--neon-icon':'hue-rotate('+(h-268)+'deg) saturate('+sat+')'
  }
}
if(typeof module!=='undefined')module.exports=neonPalette
