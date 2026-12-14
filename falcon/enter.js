import { handheld } from '../src/lib/handheld'

if (handheld()) {
  location.replace('/#/universe')
} else {
  import('./viewer.js').catch(error => {
    console.error(error)
    document.getElementById('status').textContent = 'Could not start the viewer. Reload to try again.'
  })
}
