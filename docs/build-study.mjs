// node docs/build-study.mjs /path/to/Study.html
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

if (process.argv.length !== 3) throw Error('Usage: node docs/build-study.mjs destination.html')
const dir = path.dirname(fileURLToPath(import.meta.url))
const read = name => fs.readFileSync(path.join(dir, name), 'utf8')
const full = ['scan_60.json','frame_minutes_60.csv'].every(f => fs.existsSync(path.join(dir, f)))
const suffix = full ? '_60' : ''
const {source, validation:v, results:r} = JSON.parse(read('scan'+suffix+'.json'))
const csv = read('frame_minutes'+suffix+'.csv').trim().split(/\r?\n/)
const header = csv.shift().split(',')
const rows = csv.map((line, i) => {
  const cells = line.split(',')
  const row = Object.fromEntries(header.map((name, j) => [name, cells[j].includes(':') ? cells[j] : Number(cells[j])]))
  assert.equal(row.minute_index, i)
  assert.equal(row.last_frame_0based - row.first_frame_0based + 1, row.decoded_frames)
  assert.ok(row.peak_abs_luma_delta >= row.p95_abs_luma_delta && row.p95_abs_luma_delta >= row.median_abs_luma_delta)
  return row
})
assert.equal(source.fps, full ? 60 : 30)
assert.equal(rows.length, 540)
assert.equal(rows.reduce((n, row) => n + row.decoded_frames, 0), v.decoded_frames)
assert.equal(rows.reduce((n, row) => n + row.pairs_ending_in_minute, 0), v.pairs)
assert.equal(v.video_packets, v.decoded_frames)
assert.ok(v.sorted_packet_pts_equal_decoded_pts || v.packet_pts_equal_decoded_pts)
assert.equal(source.url, 'https://youtu.be/a-erI3bZ_P0')
const num = n => n.toLocaleString('en-US')
const seconds = stamp => Math.floor(stamp.split(':').reduce((n, unit) => n*60 + Number(unit), 0))
const sourceLink = (stamp, caption = stamp) =>
  '<a target="_blank" rel="noopener noreferrer" href="'+source.url+'?t='+seconds(stamp)+'">'+caption+'<span aria-hidden="true"> ↗</span></a>'
const sprite = (name,w) => '<img alt="" width="'+w+'" src="data:image/png;base64,'+
  fs.readFileSync(path.join(dir,'../assets',name+'.png')).toString('base64')+'">'
const times = pair => pair.frame_times_rounded_to_ms || pair.frame_times
const pairs = r.visually_verified_pairs || []
const beds = pairs.find(p => seconds(times(p)[1]) === 19543)
const max = rows.reduce((a,b) => a.peak_abs_luma_delta >= b.peak_abs_luma_delta ? a : b)
const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const peakLabel = pairs.find(p => times(p)[1] === max.peak_pair_end_pts)?.observed
const verified = pairs.map(pair => {
  const [before,after] = times(pair)
  return `<li><div>${sourceLink(after)}<br><small>Frames ${pair.frames_zero_based.map(num).join(' → ')}</small></div>
    <div>${escape(pair.observed)}<br><small>${before} → ${after} · Mean change ${pair.mean_absolute_luma_delta.toFixed(4)}</small></div></li>`
}).join('')
const example = beds ?
  `Frames ${beds.frames_zero_based.map(num).join(' and ')} show this switch at ${times(beds)[0]} and ${times(beds)[1]}. The average brightness change is ${beds.mean_absolute_luma_delta.toFixed(2)} out of 255. Only ${num(beds.pixels_with_abs_delta_above_8)} of 14,400 measured pixels change by more than eight levels.` :
  'The selection stays in place and its new role appears immediately in the panel.'
const notes = [
  ['00:01:55','Count before committing','The player shortens a mining line from 13 cells to 12, then seven. The marks stay visible after confirmation.',
   'Drag out a stone wall. The preview counts valid orders and totals the stone. Release to reserve the materials. Cancel the order to get them back.'],
  ['00:39:10','Keep the clearing in sight','A pool of light picks out the wall at night. A resident’s needs are visible beside the map.',
   'Select Mara’s portrait to check food, rest, health and mood. Follow keeps her in view as she crosses camp.'],
  ['02:11:40','Give people time off','The player checks work priorities, then looks at a schedule divided into hours.',
   'Set Ivy’s work preference to Grow and choose her sleep hours separately. A job can also take priority for the whole camp.'],
  ['06:16:10','Show both sides of a trade','A trade window puts quantities, prices and both inventories in one place.',
   'After First Light, Slate Reach offers 16 stone for 22 wood and 8 food. The first shipment also teaches settlers how to travel twice as fast on paved paths.'],
  ['07:06:29','Return to a familiar place','Visitors sleep in the same guest room while the player checks relationships.',
   'Two settlers who sit by the same fire can become friends. Their portraits open a record of those friendships.'],
  ['08:34:40','Leave space for dusk','For nearly two minutes the camera holds a wide view as residents walk across the clearing.',
   'Press H to hide the controls. Leave time at normal speed and watch the light fade as people head home.']
]
const moments = [
  ['05:09:25','A plan','A green line previews 21 wall cells. Within 15 seconds, white outlines enclose a room.'],
  ['05:18:38','Work under way','Only part of the room has been built. The remaining outlines make it easy to check what is left.'],
  ['05:25:38','A furnished room','Eight beds and a game table now occupy the space. Two beds already have the purple guest marking.'],
  ['05:25:43','A new assignment','Six selected beds change from green to purple in a single step. The panel identifies them as guest beds.']
]
const indexButton = (stamp, text) => '<button class="jump" data-minute="'+Math.floor(seconds(stamp)/60)+'">'+text+'</button>'
const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'">
<title>Brackenwake · A room in sixteen minutes</title>
<style>
:root{--ink:#203e34;--muted:#52685e;--rust:#964222;--paper:#f9f6ed;--rule:#c5ccba;--wash:#e9eddf;--mono:ui-monospace,Menlo,Consolas,monospace;--sans:-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}
*{box-sizing:border-box}
body{margin:0 auto;max-width:1040px;padding:0 clamp(18px,5vw,56px) 42px;background:var(--paper);color:var(--ink);font:17px/1.55 Georgia,serif}
img{image-rendering:pixelated;vertical-align:bottom}
a,button{color:var(--rust);text-underline-offset:4px;text-decoration-thickness:1px}
a:hover,button:hover{color:#64280f}
:focus-visible{outline:3px solid #156e88;outline-offset:4px}
button,select{font:600 14px var(--sans);background:transparent;border:1px solid #9da996;border-radius:5px;padding:8px 11px;cursor:pointer;min-height:38px;color:var(--ink)}
button:hover,select:hover{background:#dce4d3}
button:disabled{cursor:default;opacity:.4}
header,.bar,footer,.title,.hero,.legend{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
header{padding:20px 0 14px;border-bottom:1px solid var(--ink)}
.label,dt,header,.num{font:600 11px/1.4 var(--sans);text-transform:uppercase;letter-spacing:.15em}
header{font-size:12px}header img{margin-right:9px;vertical-align:middle}
header a,.label,.num{color:var(--rust)}
.hero{flex-wrap:nowrap;padding:32px 0 24px}
.hero>div:first-child{max-width:650px}.grove{white-space:nowrap;border-bottom:2px solid #aab69c;line-height:0}
.grove img+img{margin-left:-23px}
h1,h2,h3,p,dl,dd{margin:0}
h1,h2,h3{line-height:1.1;font-weight:normal;letter-spacing:-.035em;text-wrap:balance}
h1{font-size:clamp(37px,5.2vw,57px)}h2{font-size:clamp(28px,4vw,36px)}h3{font-size:22px}
p{margin-top:9px}
.small,footer,summary,.readout,.legend,.links,.axis{font:14px/1.55 var(--sans);color:var(--muted)}
.source{padding-bottom:23px}
section{scroll-margin-top:14px;margin-bottom:38px}
#chart{background:var(--wash);padding:22px 26px;border-top:3px solid var(--ink);border-bottom:1px solid var(--rule)}
#chart h2{font-size:28px}.title{gap:8px}
#chart label{font:14px var(--sans)}
select{margin-left:5px;background:#f9f9f2}
.plot{position:relative;height:126px;margin:19px 3px 0;cursor:crosshair;touch-action:pan-y}
svg{display:block;width:100%;height:100%;overflow:visible}
#cursor{position:absolute;inset:0 auto -4px 0;width:2px;background:#a34321;pointer-events:none;transform:translateX(-50%)}
#cursor:before{content:'';position:absolute;top:-4px;left:-4px;width:10px;height:10px;background:#a34321;border-radius:100%}
input[type=range]{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:crosshair}
.plot:focus-within{outline:2px solid #156e88;outline-offset:4px}
.axis,.legend{display:flex;justify-content:space-between;font-size:12px;font-variant-numeric:tabular-nums;gap:4px}
.axis{margin:7px 3px 12px;font-family:var(--mono);position:relative;height:18px}
.axis span{position:absolute;transform:translateX(-50%)}
.axis span:first-child{transform:none}.axis span:last-child{transform:translateX(-100%)}
.legend{padding-bottom:9px}
.bar{border-top:1px solid #bdc8b4;padding:16px 0 14px}
.controls{display:flex;align-items:center;gap:11px}
.controls button{font-size:19px;padding:5px 11px}
#time{font:600 20px var(--mono);color:var(--ink)}
dl{display:grid;grid-template-columns:repeat(4,1fr);gap:15px}
dt{font-size:10px;letter-spacing:.1em;color:var(--muted)}
dd{font:19px/1.65 var(--mono)}
#details{margin-top:8px}
.story{display:grid;grid-template-columns:repeat(4,1fr);gap:24px;margin:23px 0}
article{border-top:1px solid var(--rule);padding-top:12px}
article a,.notes a,.links a{font:14px var(--mono);white-space:nowrap}
article p,.notes p{font-size:16px}
h3{margin-top:9px}
.aside{border-left:3px solid #bd8542;padding:3px 0 3px 20px;max-width:855px}
.aside p:first-child{margin:0}
.jump{border:none;text-decoration:underline;color:var(--rust);min-height:28px;padding:2px 0}
.links{margin-top:13px;display:flex;align-items:center;flex-wrap:wrap;gap:6px 18px}
.notes{display:grid;grid-template-columns:1fr 1.05fr;gap:5px 36px;padding:17px 0 20px;border-top:1px solid var(--rule)}
.notes .meta{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:baseline;gap:5px 16px}
.notes h3,.notes p{margin:0}.notes b,.aside b{font:600 14px var(--sans)}
.notes p:last-child{color:#265f4e}
.intro{margin-bottom:21px}.num{display:block;margin-bottom:7px}
details{border-block:1px solid var(--rule);padding:14px 0}
summary{font-weight:600;color:var(--ink);cursor:pointer}
details p{max-width:790px}
details+details{border-top:0}
ul{list-style:none;padding:0;margin:14px 0 0}
li{display:grid;grid-template-columns:minmax(205px,28%) 1fr;gap:3px 12px;border-top:1px solid var(--rule);padding:11px 0}
li a{font:15px var(--mono)}li small{color:var(--muted);font:13px var(--sans)}
@media(max-width:620px){li{grid-template-columns:1fr}}
footer{margin-top:25px}
@media(max-width:820px){.grove{display:none}.story{grid-template-columns:1fr 1fr}dl{grid-template-columns:1fr 1fr;gap:10px}}
@media(max-width:620px){body{font-size:16px}.hero{padding:24px 0 16px}#chart{margin-inline:-8px;padding:18px 14px}.notes{grid-template-columns:1fr;gap:8px}.axis{font-size:10px}.axis span:nth-child(even):not(:last-child){visibility:hidden}.story{grid-template-columns:1fr;gap:16px}.bar{gap:8px}.links{gap:4px 12px}header{font-size:10px}.controls{width:100%;justify-content:space-between}dd{font-size:16px}}
@media print{.jump,.controls button,select,#chart label,header a{display:none}article,.notes,.aside,#chart{break-inside:avoid}body{max-width:100%;padding:0}a{color:inherit}}
</style></head>
<body>
<header><span>${sprite('book',27)} Brackenwake · Field notes</span><a href="#decisions">Design decisions ↓</a></header>
<main>
<div class="hero">
 <div><h1>A room in sixteen minutes</h1>
 <p>Building a guest room takes sixteen minutes. Changing who can sleep there takes one frame. That difference shaped how orders work in Brackenwake.</p></div>
 <div class="grove" aria-hidden="true">${sprite('pine',83)}${sprite('cabin',114)}${sprite('fir',71)}</div>
</div>
<div class="small source">A study of ${sourceLink('00:00:00','Mrsirrr’s RimWorld · ASMR · No Commentary · Part 1')} · 22 February 2023<br>Time links open YouTube. The chart and notes work offline.</div>
<section id="chart" aria-labelledby="chartTitle">
 <div class="title"><h2 id="chartTitle">Nine hours of frame changes</h2>
 <label>Plot <select id="metric"><option value="p95_abs_luma_delta">95th percentile</option><option value="median_abs_luma_delta">Median</option><option value="peak_abs_luma_delta">Peak</option></select></label></div>
 <p class="small">${num(v.decoded_frames)} frames · ${source.fps} fps · ${num(v.pairs)} adjacent pairs · 540 minutes</p>
 <p class="small">Taller bars mean larger changes in brightness. Drag across the chart or use the arrow keys to move one minute at a time.</p>
 <div class="plot">
  <svg viewBox="0 0 1080 126" preserveAspectRatio="none" aria-hidden="true">
    <path d="${Array.from({length:10},(_,i)=>'M'+i*120+' 0v126').join('')}M0 126h1080M0 63h1080" fill="none" stroke="#b8c4ad" stroke-width="1"/>
    <path id="bars" stroke="#387462" stroke-width="1.7"/>
  </svg>
  <div id="cursor"></div>
  <input type="range" min="0" max="539" value="325" id="minute" aria-label="Minute of the recording" aria-describedby="scale">
 </div>
 <div class="axis" aria-hidden="true">${Array.from({length:10},(_,i)=>'<span style="left:'+100*i/9+'%">0'+i+'h</span>').join('')}</div>
 <div id="scale" class="legend"></div>
 <div class="bar">
  <div class="controls"><button id="back" aria-label="Previous minute">←</button><span id="time"></span><button id="next" aria-label="Next minute">→</button></div>
  <a id="watch" class="small" target="_blank" rel="noopener noreferrer"></a>
 </div>
 <div class="readout" aria-live="polite" aria-atomic="true">
  <dl><div><dt>Median</dt><dd id="median"></dd></div><div><dt>95th percentile</dt><dd id="p95"></dd></div><div><dt>Peak change</dt><dd id="peak"></dd></div><div><dt>Adjacent pairs</dt><dd id="count"></dd></div></dl>
  <div id="details"></div>
 </div>
 <div class="links">Jump to ${indexButton('00:01:55','Mining')} ${indexButton('05:09:25','Walls')} ${indexButton('05:25:43','Guest beds')} ${indexButton(max.peak_pair_end_pts,'Largest change')} ${indexButton('08:34:40','Dusk')}</div>
</section>
<section>
 <span class="num">01 &nbsp; / &nbsp; The guest room</span><h2>What changes in one frame?</h2>
 <div class="story">${moments.map(([time,title,body])=>'<article>'+sourceLink(time)+'<h3>'+title+'</h3><p>'+body+'</p></article>').join('')}</div>
 <div class="aside"><p>${example}</p>
 <p>Across the recording, the largest change is ${max.peak_abs_luma_delta.toFixed(2)} at ${sourceLink(max.peak_pair_end_pts)}. ${peakLabel ? escape(peakLabel)+' ' : ''}A small change can carry a much more important decision.</p>
 <p><b>In Brackenwake</b> &nbsp; Star a cabin order and the priority changes at once. The cabin still takes a settler’s time to build. Choose the order again to find the site and check progress.</p></div>
</section>
<section id="decisions">
 <div class="intro"><span class="num">02 &nbsp; / &nbsp; Design decisions</span><h2>From the recording to the riverbank</h2></div>
 ${notes.map(([stamp,title,observation,decision])=>'<div class="notes"><div class="meta">'+sourceLink(stamp)+'<h3>'+title+'</h3></div><p>'+observation+'</p><p><b>In Brackenwake</b> &nbsp;'+decision+'</p></div>').join('')}
</section>
${verified ? `<details><summary>Visually checked frame pairs (${pairs.length})</summary>
 <p class="small">Each link opens the second containing the change. Times below are rounded to milliseconds.</p>
 <ul>${verified}</ul>
</details>` : ''}
<details open>
 <summary>How the frames were measured</summary>
 <p class="small">The scan decoded every displayed frame of YouTube format ${source.format_id} at ${source.source_dimensions.join(' × ')} pixels and ${source.fps} fps. The frame count and presentation times matched the video packets. Frame numbers start at zero. The last frame appears at ${rows.at(-1).last_pts}.</p>
 <p class="small">Each frame was reduced to 160 × 90 grayscale pixels using bilinear interpolation. For every consecutive pair, the scan averaged the absolute change in brightness over all 14,400 pixels. The scale runs from zero to 255. Each pair belongs to the minute of its second frame. The final minute is partial.</p>
 <p class="small">The median is the middle pair score. The 95th percentile marks the point below which about 95% of scores fall. The peak is the largest single score. Across the full recording, the median is ${r.mean_absolute_luma_delta_percentiles['50'].toFixed(4)} and the 95th percentile is ${r.mean_absolute_luma_delta_percentiles['95'].toFixed(4)}.</p>
 <p class="small">Menus, lighting, camera movement and compression can all affect the score. Grayscale reduction can hide small details and changes of colour. The automated pass measured image differences only. The observations above come from visual review of selected moments. The scan did not analyse audio or label every action.</p>
</details>
</main><footer><span>${sprite('fern',23)} &nbsp; Brackenwake · Frame study</span><a href="#chart">Back to chart ↑</a></footer>
<script>
const rows = ${JSON.stringify(rows).replaceAll('<','\\u003c')}
const get = id => document.getElementById(id)
const input = get('minute')
const num = n => n.toLocaleString('en-US')
function selectMinute(i) {
  input.value = i
  const row = rows[+input.value]
  const stamp = row.first_pts.substring(0,8)
  get('cursor').style.left = (row.minute_index+.5)/rows.length*100+'%'
  get('time').textContent = stamp
  get('back').disabled = row.minute_index === 0
  get('next').disabled = row.minute_index === rows.length - 1
  input.setAttribute('aria-valuetext', stamp)
  const peak = row.peak_pair_end_pts
  const second = Math.floor(peak.split(':').reduce((n,unit) => n*60 + Number(unit), 0))
  get('watch').href = '${source.url}?t='+second
  get('watch').textContent = 'Peak at '+peak+' ↗'
  for (const field of ['median','p95','peak']) get(field).textContent = row[field+'_abs_luma_delta'].toFixed(4)
  get('count').textContent = num(row.pairs_ending_in_minute)
  get('details').textContent = 'Frames '+num(row.first_frame_0based)+'–'+num(row.last_frame_0based)+' · '+row.first_pts+' to '+row.last_pts+' · '+num(row.identical_luma_pairs)+' pairs with identical reduced images'
}
function draw() {
  const values = rows.map(r => r[get('metric').value])
  const max = Math.max(...values)
  get('bars').setAttribute('d',values.map((v,i)=>'M'+(2*i+1)+' 126v-'+(126*v/max).toFixed(3)).join(''))
  get('scale').textContent = 'Vertical scale from 0 to '+max.toFixed(4)+' · Mean absolute brightness change per pair'
}
input.oninput = () => selectMinute(+input.value)
function seek(e) {
  const rect = input.getBoundingClientRect()
  selectMinute(Math.floor((e.clientX-rect.left)/rect.width*rows.length))
}
input.onpointerdown = e => {
  e.preventDefault()
  input.focus({preventScroll:true})
  input.setPointerCapture(e.pointerId)
  seek(e)
}
input.onpointermove = e => { if(input.hasPointerCapture(e.pointerId))seek(e) }
get('back').onclick = () => selectMinute(+input.value-1)
get('next').onclick = () => selectMinute(+input.value+1)
get('metric').onchange = draw
document.querySelectorAll('.jump').forEach(button => button.onclick = () => {
  selectMinute(+button.dataset.minute)
  input.focus({preventScroll:true})
})
draw()
selectMinute(+input.value)
</script></body></html>`
const dest = path.resolve(process.argv[2])
fs.mkdirSync(path.dirname(dest),{recursive:true})
fs.writeFileSync(dest, html)
console.log('Built',dest,'using',source.fps,'fps and',v.decoded_frames,'frames')
