// The browser extension: the web build, but talking to YouTube directly like the desktop app does.
const path = require('path')
const webpack = require('webpack')
const HtmlWebpackPlugin = require('html-webpack-plugin')
const config = require('./webpack.web.config')

const source = (file) => path.join(__dirname, '../src', file)
const page = (name, chunk) => new HtmlWebpackPlugin({
  filename: `${name}.html`,
  template: path.join(__dirname, `../static/extension/${name}.ejs`),
  chunks: chunk ? [chunk] : [],
  minify: false
})

config.name = 'extension'
config.entry = {
  app: source('extension/index.js'),
  check: source('extension/check.js'),
  background: source('extension/background.js'),
  guardFrame: source('extension/guardFrame.js'),
  sigFrame: source('renderer/sigFrameScript.js')
}
config.output.path = path.join(__dirname, '../dist/extension')
config.output.clean = true
config.output.copy = [
  ...config.output.copy.filter(({ from }) => from !== 'static/pwabuilder-sw.js').map(item => item.from === 'static'
    ? { ...item, globOptions: { ignore: [...item.globOptions.ignore, 'static/extension/**', '**/extension/**'] } }
    : item),
  { from: 'static/extension/manifest.json', to: '.' },
  { from: 'static/extension/guard.html', to: '.' },
  { from: 'static/extension/sigFrame.html', to: '.' },
  { from: 'static/extension/icons', to: 'icons' }
]
delete config.externals
config.resolve.alias['youtubei.js$'] = 'youtubei.js/web'

config.plugins = config.plugins.filter(plugin => !(plugin instanceof HtmlWebpackPlugin))
for (const plugin of config.plugins) {
  if (plugin instanceof webpack.DefinePlugin && 'process.env.SUPPORTS_LOCAL_API' in plugin.definitions) {
    plugin.definitions['process.env.SUPPORTS_LOCAL_API'] = true
    plugin.definitions['process.env.IS_EXTENSION'] = true
  }
}
config.plugins.push(page('index', 'app'), page('check', 'check'))

module.exports = config
