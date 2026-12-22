import { generatePoToken } from './guard'
import { installRules } from './rules'

window.picksExtension = { generatePoToken }

// The app talks to YouTube as soon as it starts, so the rules have to be in place first
installRules()
  .catch(console.error)
  .then(() => import('../renderer/main.js'))
