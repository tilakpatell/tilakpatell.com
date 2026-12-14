import {handheld} from '../../lib/handheld'
import {enter} from './gate'

enter({
  handheld,
  away:to=>location.replace(to),
  start:()=>import('./viewer.js'),
  fail(text,error){
    console.error(error)
    document.getElementById('status').textContent=text
  }
})
