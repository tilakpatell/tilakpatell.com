// The variants elevation: off unless asked for (the text is then the pinned
// one, held by elevate-baseline.mjs); on, the world's kind and the level's
// quality may be given as constants, so a program compiles only the branches
// one kind of world at one level draws. With neither constant defined the
// program is the one for every world: the same uniforms, the same body.
import test from 'node:test'
import assert from 'node:assert/strict'
import {elevated,setElevations} from '../elevate.js'

const names=text=>[...text.matchAll(/uniform\s+(?:highp\s+)?\w+\s+([^;]+);/g)].flatMap(m=>m[1].split(',').map(n=>n.trim().replace(/\[.*$/,'')))
// the text a compiler sees for the two constants: each `#ifdef NAME a #else b #endif` taken one way
const resolved=(text,defined)=>text.replace(/#ifdef (ASTRA_KIND|ASTRA_QUALITY)\n([^#]*(?:#define[^\n]*\n)?)#else\n([^#]*)#endif\n/g,(_,name,yes,no)=>defined.includes(name)?yes:no)

test('The variants elevation is off unless asked for, and then lets kind and quality be constants',async()=>{
  assert.equal(elevated('variants'),false)
  const off=(await import('../shader.js')).mainFrag
  assert.ok(!off.includes('ASTRA_KIND')&&!off.includes('ASTRA_QUALITY'))
  try{
    setElevations(['variants'])
    const on=(await import('../shader.js?variants-on')).mainFrag
    assert.ok(on.includes('#ifdef ASTRA_KIND')&&on.includes('#ifdef ASTRA_QUALITY'))
    // neither constant: every uniform of the pinned program, and its body to the letter
    const plain=resolved(on,[])
    assert.ok(!plain.includes('ASTRA_KIND')&&!plain.includes('ASTRA_QUALITY'))
    assert.deepEqual(names(plain).sort(),names(off).sort())
    assert.equal(plain.slice(plain.indexOf('vec3 film(')),off.slice(off.indexOf('vec3 film(')))
    // both constants: the two leave the uniforms and nothing else does
    const fixed=resolved(on,['ASTRA_KIND','ASTRA_QUALITY'])
    assert.deepEqual(names(off).filter(n=>!names(fixed).includes(n)).sort(),['uKind','uQuality'])
    // a constant is bracketed: a negative kind after a minus must not read as a decrement
    assert.ok(fixed.includes('#define uKind (ASTRA_KIND)')&&fixed.includes('#define uQuality (ASTRA_QUALITY)'))
  }finally{setElevations([])}
})
