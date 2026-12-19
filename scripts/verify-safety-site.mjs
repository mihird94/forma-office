// Run after build:site while the 1.1.0 distribution hold is in effect.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'

const hash = '16ddc15c6382128d7e2e70f314a5249865dbab19232c3424935fa9afed8320be'
const base = new URL('https://mihird94.github.io/forma-office/')
for (const page of ['index.html','privacy.html']) {
  const html = readFileSync('macos/build/pages/'+page,'utf8')
  const {document} = new JSDOM(html, {url:new URL(page,base).href}).window
  assert.match(document.querySelector('.notice').textContent,/don’t install|do not install/i)
  assert(document.querySelector('a[href="https://www.virustotal.com/gui/file/'+hash+'"]'))
  assert(document.querySelector('a[href$="/security/advisories/new"]'))
  assert(!document.querySelector('a[download], a[href*="releases/download"], a[href$=".dmg"]'))
  for (const el of document.querySelectorAll('[src],link[href]')) {
    assert((el.src || el.href).startsWith(base.href),'External resource on '+page)
  }
  for (const a of document.querySelectorAll('a[href^="#"]')) {
    assert(document.getElementById(a.hash.slice(1)),a.href)
  }
}
console.log('Safety notices, public report, private reporting and download hold verified.')
const home = new JSDOM(readFileSync(outPath('index.html'),'utf8')).window.document
function outPath(name) { return 'macos/build/pages/' + name }
for (const section of ['.intro','#source']) assert(home.querySelector(section+' a[href="#safety-note"]'))
const footnote = home.getElementById('safety-note')
assert.match(footnote.textContent,/alert remains unresolved/)
assert(footnote.querySelector('a[href="privacy.html#status"]'))
for (const file of ['README.md','docs/source-2026-12-19.md']) {
  const text = readFileSync(file,'utf8')
  assert.match(text,/### Safety note[\s\S]*alert remains unresolved[\s\S]*privacy.html#status/)
}
const source = 'https://github.com/mihird94/forma-office/releases/tag/source-2026-12-19'
assert(home.querySelector('a[href="'+source+'"]'))
assert.match(home.querySelector('.intro').textContent,/source only/i)
for (const attr of ['property="og:image"', 'name="twitter:image"']) {
  assert.equal(home.querySelector('meta['+attr+']').content, new URL('forma-source.png',base).href)
}
const card = readFileSync(outPath('forma-source.png'))
assert.equal(card.readUInt32BE(16),1200)
assert.equal(card.readUInt32BE(20),630)
