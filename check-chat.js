const assert = require('node:assert/strict')
const {theme} = require('./chat')
module.exports = async function checkChat(win){
  const wc = win.remote
  assert.equal(await win.webContents.executeJavaScript("document.querySelector('header').offsetHeight"),48)
  assert.equal(await wc.executeJavaScript("getComputedStyle(document.body).backgroundColor === 'rgb(16, 17, 20)'"),false)
  const fixture = `<style>.chat_main_flex{display:flex;height:100%}.friendsListContainer{width:308px}.chatDialogs{position:relative;flex:1}</style>
    <div class="chat_main singlewindow">
      <div id="store"><a href="https://store.steampowered.com/">Magasin</a><a href="https://help.steampowered.com/">Support</a></div>
      <div class="chat_main_flex">
        <div class="friendsListContainer"><div class="friendsListSectionTitle">Contacts</div>
          <div class="friendlistListContainer"><div class="friend">Exemple</div></div></div>
        <div class="chatDialogs"><div class="emptyChatDialogs">Ancien texte</div></div>
      </div>
    </div>`
  await wc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(fixture))
  await wc.insertCSS(theme,{cssOrigin:'user'})
  for(const width of [960,730]){
    wc.enableDeviceEmulation({screenPosition:'desktop',screenSize:{width,height:602},
      viewPosition:{x:0,y:0},viewSize:{width,height:602},deviceScaleFactor:1,scale:1})
    await new Promise(resolve=>setTimeout(resolve,300))
    const result = await wc.executeJavaScript(`(()=>{
      const empty=document.querySelector('.emptyChatDialogs')
      return {header:document.querySelector('#store').offsetHeight,
        friends:document.querySelector('.friendsListContainer').offsetWidth,
        pane:empty.offsetWidth,title:getComputedStyle(empty,'::before').content,
        overflow:empty.scrollWidth>empty.clientWidth}
    })()`)
    console.log(result)
    assert.equal(result.header,0)
    assert.equal(result.friends+result.pane,width)
    assert.ok(result.friends>=235 && result.pane>=400 && !result.overflow)
    assert.match(result.title,/Tes conversations/)
  }
}
