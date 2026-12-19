const apps = [
  ['Sheets','Model a budget with formulas, pivot tables and charts.','XLSX · CSV',true],
  ['Docs','Draft a report with equations, comments and linked diagrams.','DOCX · Markdown',true],
  ['Slides','Build a presentation, rehearse in presenter mode and export a PDF.','PPTX · ODP'],
  ['PDF','Compare versions, fill forms and mark sensitive text for redaction.','PDF'],
  ['Lab','Run Python and SQL cells alongside notes and interactive plots.','IPYNB · Python',true],
  ['Canvas','Sketch a system with connected shapes or import a Mermaid diagram.','FCANVAS · Excalidraw',true],
  ['Photo','Edit in layers and develop RAW photos with reversible adjustments.','FPHOTO · RAW'],
  ['Search','Press Control–Space to find a file or jump to the matching page in a PDF.','Local index · OCR']
]
const el = id => document.getElementById(id)
const buttons = []
function show(i) {
  const [name,copy,formats,shot] = apps[i]
  const slug = name.toLowerCase()
  buttons.forEach((button,index) => button.setAttribute('aria-pressed',index === i))
  el('name').textContent = 'Forma '+name
  el('copy').textContent = copy
  el('guide').href = 'https://github.com/mihird94/forma-office/blob/main/docs/guides/forma-'+slug+(slug==='search'?'-and-mcp':'')+'.md'
  el('visual').innerHTML = shot ?
    '<a href="assets/screenshots/forma-'+slug+'.png"><img alt="Enlarge Forma '+name+' screenshot" src="assets/screenshots/forma-'+slug+'.png"></a>' :
    '<div><img alt="" width="132" src="assets/icons/'+slug+'.png"><br>'+formats+'</div>'
}
apps.forEach(([name],i)=>{
  const icon = '<img alt="" src="assets/icons/'+name.toLowerCase()+'.png">'
  const button = document.createElement('button')
  button.innerHTML = icon+'<span>'+name+'</span>'
  button.onclick = ()=>show(i)
  el('apps').append(button)
  buttons.push(button)
  const link = document.createElement('a')
  link.href = '#suite'
  link.title = 'Explore Forma '+name
  link.setAttribute('aria-label',link.title)
  link.innerHTML = icon
  link.onclick = ()=>show(i)
  document.querySelector('.dock').append(link)
})
show(0)
const sample = [
  [3,'Coastal field notes.pdf','Page 14 · Pacific coast survey'],
  [0,'West coast budget.xlsx','Sheets · Travel expenses'],
  [1,'Coast trail guide.docx','Docs · Research draft'],
  [4,'Tidal patterns.ipynb','Lab · Python notebook'],
  [2,'Field report.pptx','Slides · Research presentation'],
  [6,'Pacific sunset.fphoto','Photo · Travel photos'],
  [5,'Trail map.fcanvas','Canvas · Hiking routes']
]
const input = document.querySelector('input')
function search(){
  const q = input.value.trim().toLowerCase()
  const list = el('matches')
  list.replaceChildren()
  for (const [id,name,detail] of sample.filter(([,n,d])=>(n+' '+d).toLowerCase().includes(q)).slice(0,3)){
    const row = document.createElement('a')
    row.href = '#suite'
    row.onclick = ()=>show(id)
    row.innerHTML = buttons[id].firstElementChild.outerHTML+'<div>'+name+'<small>'+detail+'</small></div><span>↗</span>'
    list.append(row)
  }
  if (!list.childElementCount) list.textContent = 'Try “coast”, “travel” or “research”.'
}
input.oninput = search
search()
