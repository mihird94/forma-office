import {cpSync, readFileSync, writeFileSync} from 'node:fs'
const out = 'macos/build/pages'
const {version} = JSON.parse(readFileSync('package.json'))
cpSync('site',out,{recursive:true})
cpSync('docs/assets',out+'/assets',{recursive:true})
writeFileSync(out+'/.nojekyll','')
const template = readFileSync('site/index.html','utf8')
writeFileSync(out+'/index.html',template.replaceAll('@VERSION@',version))
