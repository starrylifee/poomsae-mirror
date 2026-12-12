import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {plan,position} from '../public/timeline.js'
import {project,anchorGuide} from '../public/skeleton.js'
import {highlights} from '../public/report.js'

function close(actual,expected,tolerance=1e-6){
  assert.ok(Number.isFinite(actual) && Math.abs(actual-expected)<=tolerance,
    `expected ${actual} to be within ${tolerance} of ${expected}`)
}

test('all eight built-in timelines play continuously and score only the 161 marked poses',()=>{
  let scored=0
  for(let n=1;n<=8;n++){
    const url=new URL(`../public/assets/poses/t${n}.json`,import.meta.url)
    const clip=JSON.parse(readFileSync(url,'utf8'))
    const count=clip.marks.length
    const normal=plan(clip,count)
    const slow=plan(clip,count,[],true)
    assert.equal(normal.length,count)
    assert.equal(slow.length,count)
    for(const [i,mark] of clip.marks.entries()){
      const label=`t${n} step ${i+1}`
      const step=normal[i]
      assert.ok(Number.isFinite(step.end) && step.end>step.start,label)
      assert.equal(step.start,i===0
        ? Math.max(0,step.end-Math.round(1.2*clip.fps))
        : normal[i-1].end,label)
      if(mark!=null)assert.equal(step.end,mark,label)
      if(step.canScore)scored++
      for(const [entry,hold] of [[step,700],[slow[i],1050]]){
        assert.equal(entry.start,step.start,label)
        assert.equal(entry.end,step.end,label)
        assert.equal(entry.canScore,mark!=null,label)
        assert.ok(entry.motion>0 && entry.sampleFrom>=0 && entry.sampleFrom<=entry.motion,label)
        assert.equal(entry.duration-entry.motion,hold,label)
      }
      close(slow[i].duration,step.duration*1.5,1)
    }
  }
  assert.equal(scored,161)
})

test('missing marks split the frame interval without rounding or enabling scoring',()=>{
  const steps=plan({fps:24,frames:Array(100),marks:[40,null,null,60]},4)
  const frames=[11,40,40+20/3,40+40/3,60]
  assert.deepEqual(steps.map(s=>s.canScore),[true,false,false,true])
  steps.forEach((step,i)=>{
    close(step.start,frames[i])
    close(step.end,frames[i+1])
  })
  assert.equal(plan({fps:24,frames:Array(100),marks:[8]},1)[0].start,0)
})

test('position interpolates through motion and clamps before playback and throughout the hold',()=>{
  const [step]=plan({fps:10,frames:Array(100),marks:[20]},1)
  for(const [elapsed,frame] of [[-1,8],[0,8],[step.motion/4,11],[step.motion/2,14],
    [step.motion,20],[step.motion+350,20],[step.duration+1,20]]){
    close(position(step,elapsed),frame)
  }
})

test('teacher timestamps continue only for increasing times in the same file',()=>{
  const custom=[
    {file:'a',time:1.25},
    {file:'a',time:5.5},
    {file:'b',time:9},
    {file:'b',time:6},
    {file:'b',time:6}
  ]
  const steps=plan(null,custom.length,custom)
  assert.deepEqual(steps.map(s=>[s.start,s.end]),[
    [0,1.25],[1.25,5.5],[7,9],[4,6],[4,6]
  ])
})

test('steps without a clip or teacher timestamp have no playback range or score',()=>{
  const steps=plan(null,2)
  assert.equal(steps.length,2)
  for(const step of steps){
    assert.equal(step.start,null)
    assert.equal(step.end,null)
    assert.equal(step.canScore,false)
  }
})

test('teacher overrides leave surrounding built-in frame ranges intact',()=>{
  const clip={fps:10,frames:Array(100),marks:[15,35,55,75]}
  const custom=[null,{file:'demo',time:4},{file:'demo',time:7.5},null]
  const steps=plan(clip,4,custom)
  assert.deepEqual(steps.map(s=>[s.start,s.end]),[[3,15],[2,4],[4,7.5],[55,75]])
  assert.equal(steps[0].canScore,true)
  assert.equal(steps[3].canScore,true)
})

function livePose(){
  const p=[]
  p[11]=[.375,.25,1]
  p[12]=[.625,.25,1]
  p[15]=[.25,.5,.5]
  p[16]=[.75,.5,.49]
  p[23]=[.4375,.75,1]
  p[24]=[.5625,.75,1]
  return {aspect:2,p}
}

function guidePose(){
  const p=[]
  p[11]=[.1875,.25,1]
  p[12]=[.5625,.25,1]
  p[16]=[.75,.125,1]
  p[23]=[.28125,.75,1]
  p[24]=[.46875,.75,1]
  return {aspect:4/3,p}
}

function checkPoint(point,x,y){
  assert.ok(Array.isArray(point))
  assert.equal(point.length,2)
  close(point[0],x)
  close(point[1],y)
}

test('project centers contained video in both directions and includes visibility of exactly 0.5',()=>{
  const pose=livePose()
  const original=structuredClone(pose)
  const letterbox=project(pose,400,400).points
  checkPoint(letterbox[11],150,150)
  checkPoint(letterbox[24],225,250)
  checkPoint(letterbox[15],100,200)
  assert.equal(letterbox[16],null)

  const pillarbox=project(pose,600,200).points
  checkPoint(pillarbox[11],250,50)
  checkPoint(pillarbox[24],325,150)
  checkPoint(pillarbox[15],200,100)
  assert.deepEqual(pose,original)
})

test('anchorGuide aligns the hips and scales the entire guide by the torso height',()=>{
  const live=livePose()
  const guide=guidePose()
  const original=structuredClone([live,guide])
  const points=project(live,400,400).points
  const before=structuredClone(points)
  const anchored=anchorGuide(points,guide)
  assert.ok(Array.isArray(anchored))
  assert.ok(anchored[0]==null)
  // The 4:3 guide's torso spans half its height. The live torso is 100 pixels tall.
  checkPoint(anchored[23],175,250)
  checkPoint(anchored[24],225,250)
  checkPoint(anchored[11],150,150)
  checkPoint(anchored[12],250,150)
  checkPoint(anchored[16],300,125)
  assert.deepEqual(points,before)
  assert.deepEqual([live,guide],original)
})

test('anchorGuide needs visible hips in common',()=>{
  const live=livePose()
  const guide=guidePose()
  live.p[23][2]=.49
  guide.p[24][2]=.49
  const points=project(live,400,400).points
  assert.equal(anchorGuide(points,guide),null)
  assert.equal(anchorGuide([],guide),null)
  assert.equal(anchorGuide(points,{aspect:1,p:[]}),null)
})

test('highlights leaves both indices null without readings',()=>{
  assert.deepEqual(highlights([]),{best:null,retry:null})
  assert.deepEqual(highlights([null,null]),{best:null,retry:null})
})

test('highlights selects a lone reading only as best',()=>{
  assert.deepEqual(highlights([null,{score:71},null]),{best:1,retry:null})
})

test('highlights selects the first two distinct readings when all scores tie',()=>{
  const scores=[{score:80},null,{score:80},{score:80}]
  assert.deepEqual(highlights(scores),{best:0,retry:2})
})

test('highlights ranks non-null readings by score and preserves original indices',()=>{
  const scores=[null,{score:71},{score:0},null,{score:95},{score:82}]
  assert.deepEqual(highlights(scores),{best:4,retry:2})
})

test('highlights keeps the first index for tied highest and lowest scores',()=>{
  const scores=[{score:92},null,{score:64},{score:92},{score:64}]
  assert.deepEqual(highlights(scores),{best:0,retry:2})
})
