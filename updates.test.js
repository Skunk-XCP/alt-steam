const {test}=require('node:test')
const assert=require('node:assert/strict')
const {latestVersion}=require('./updates')
test('Seules les versions stables plus récentes avec ZIP Windows sont proposées',()=>{
  const release={tag_name:'v1.10.0',assets:[{name:'Alt-Steam-1.10.0-Windows-x64.zip',state:'uploaded'}]}
  assert.equal(latestVersion(release,'1.9.9'),'1.10.0')
  assert.equal(latestVersion(release,'1.10.0'),null)
  assert.equal(latestVersion(release,'2.0.0'),null)
  assert.throws(()=>latestVersion({...release,assets:[]},'1.0.0'))
  assert.throws(()=>latestVersion({...release,prerelease:true},'1.0.0'))
})
