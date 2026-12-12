import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {decode,measure,framing} from '../public/analysis.js'
import {readClass,encodeClass} from '../public/settings.js'
import {pickReading,summary,feedback} from '../public/report.js'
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
  assert.equal(summary([ok,null],2,80).passed,false)
  assert.equal(summary([ok,ok],2,92).passed,true)
  assert.equal(summary([ok,ok],2,93).passed,false)
})
test('class settings and URL contain only known options',()=>{
  const c={ids:['t1','d2'],pass:88,flow:true,allowUpper:true}
  assert.deepEqual(readClass(c.ids,'t1-d2.88.1'),c)
  assert.equal(readClass(c.ids,encodeClass({...c,allowUpper:false})).allowUpper,false)
  assert.deepEqual(readClass(c.ids,encodeClass(c)),c)
  for(const value of ['t1.75.1.2','t1.75.1.1.0','t4.15.0','t1.-1.1','t1.101.0','t1.75.2','t1.72.1.extra','t1.80.1%20'])assert.equal(readClass(c.ids,value),null)
})

test('a desk-height crop scores every T1 move even with awkward arm angles and no hips',()=>{
  const clip=JSON.parse(readFileSync('public/assets/poses/t1.json'))
  for(const mark of clip.marks){
    const ref=decode(clip,mark)
    const me=structuredClone(ref)
    for(const i of clip.indices){
      if(i>=23)me.p[i][1]=1.2
      else if(i>=13)me.p[i][1]=.2
    }
    assert.equal(framing(me),'upper')
    const result=measure(me,ref)
    assert.ok(result.upper)
    assert.equal(result.parts[1],null)
    assert.ok(result.score>=0&&result.score<100)
    assert.doesNotMatch(feedback(result),/무릎|다리/)
    assert.equal(measure(me,ref,false),null)
  }
})
test('missing legs, missing wrists, low visibility and absent people are distinct',()=>{
  const clip=JSON.parse(readFileSync('public/assets/poses/t1.json'))
  const ref=decode(clip,clip.marks[0])
  const me=structuredClone(ref)
  assert.equal(framing(me),'full')
  assert.equal(measure(me,ref,false).upper,false)
  for(const i of [15,16,27,28])me.p[i][2]=.1
  assert.equal(framing(me),'upper')
  assert.equal(measure(me,ref).score,100)
  for(const i of [13,14,23,24])me.p[i][2]=.1
  assert.equal(measure(me,ref).parts[0],null)
  assert.equal(measure(me,ref).score,100)
  assert.equal(framing(null),'none')
  assert.equal(measure(null,ref),null)
  assert.equal(measure(me,null),null)
})
test('a lone early frame survives gaps, and confidence and time outrank a lucky score',()=>{
  const early={score:100,confidence:.9}
  const aligned={score:30,confidence:.9}
  const faint={score:99,confidence:.1}
  assert.equal(pickReading(null,early,-1,1500),null)
  const first=pickReading(null,early,50,1500)
  assert.equal(pickReading(first,null,1300,1500),first)
  const picked=pickReading(first,aligned,1400,1500)
  assert.equal(picked.score,30)
  assert.equal(pickReading(picked,faint,1900,1500),picked)
})

test('the practice gate needs an upper-body signal, not an isolated forearm',()=>{
  const p=[]
  const pose={aspect:16/9,p}
  p[13]=[.36,.45,.98]
  p[15]=[.3,.6,.97]
  assert.equal(framing(pose),'none')
  p[11]=[.35,.2,.29]
  assert.equal(framing(pose),'none')
  p[11][2]=.96
  assert.equal(framing(pose),'upper')
})
