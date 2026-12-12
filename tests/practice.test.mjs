import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {decode,measure} from '../public/analysis.js'
import {readClass,encodeClass} from '../public/settings.js'
import {bestWindow,summary} from '../public/report.js'
import {taegeuk} from '../public/taegeuk.js'
import {dan} from '../public/dan.js'
import {videos} from '../public/videos.js'

test('17 forms and official viewing links',()=>{
  const all=taegeuk.concat(dan)
  assert.equal(all.length,17)
  assert.equal(all.flatMap(f=>f.moves).length,403)
  for(const form of all)assert.match(videos[form.id],/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/)
})
test('all marked poses can be scored and preserve limb angles across aspect ratios',()=>{
  let count=0
  for(const f of taegeuk){
    const clip=JSON.parse(readFileSync('public/assets/poses/'+f.id+'.json'))
    assert.equal(clip.marks.length,f.moves.length)
    let last=-1
    for(const mark of clip.marks){
      if(mark===null)continue
      assert(mark>last);last=mark
      const ref=decode(clip,mark)
      const sample={aspect:ref.aspect*2,p:ref.p.map(([x,y,v])=>[x/2,y,v])}
      assert.equal(measure(ref,sample)?.score,100,f.id+' frame '+mark)
      assert.equal(measure(ref,{...sample,p:[]}),null)
      count++
    }
  }
  assert.equal(count,161)
})
test('missing readings and partial results never produce a pass',()=>{
  const ok={score:92,parts:[92,92,92]}
  assert.equal(bestWindow([ok,null,ok,ok]),null)
  assert.equal(bestWindow([null,ok,ok,ok]).score,92)
  assert.equal(summary([ok,null],2,80).passed,false)
  assert.equal(summary([ok,ok],2,92).passed,true)
  assert.equal(summary([ok,ok],2,93).passed,false)
})
test('class settings and URL contain only known options',()=>{
  const c={ids:['t1','d2'],pass:88,flow:true}
  assert.deepEqual(readClass(c.ids,encodeClass(c)),c)
  for(const value of ['t4.15.0','t1.-1.1','t1.101.0','t1.75.2','t1.72.1.extra','t1.80.1%20'])assert.equal(readClass(c.ids,value),null)
})
