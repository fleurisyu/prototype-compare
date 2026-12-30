// Usage: node capture.cjs demo.json. Run only with a trusted local test build and synthetic data.
'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawn}=require('node:child_process')
const {pathToFileURL}=require('node:url')
const ensure=(p,msg)=>{if(!p)throw Error(msg)}
const id=s=>typeof s==='string'&&/^[\w.:-]{1,80}$/.test(s)
function chromePath(){
 const candidates=[process.env.UI_CHROME, ...[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean).flatMap(d=>[path.join(d,'Google/Chrome/Application/chrome.exe'),path.join(d,'Microsoft/Edge/Application/msedge.exe')]),'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium']
 return candidates.find(p=>p&&fs.existsSync(p))
}
// Only return measurements of explicitly marked, visible components. Never copy source markup.
// Run in the measured page. Don't infer clipping from saved rectangles.
// Run in the measured page. Don't infer clipping from saved rectangles.
function layoutInspect(doc,targets,scope){
 const win=doc.defaultView,W=win.innerWidth,H=win.innerHeight,styles=new WeakMap()
 const css=el=>{if(!styles.has(el))styles.set(el,win.getComputedStyle(el));return styles.get(el)}
 const clip=v=>v==='hidden'||v==='clip'
 const pan=v=>v==='auto'||v==='scroll'
 const textOf=el=>[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())
 const visible=el=>{for(let e=el;e&&e!==doc;e=e.parentElement)if(css(e).visibility!=='visible'||Number(css(e).opacity)<.05||e.hidden||e.getAttribute('aria-hidden')==='true')return false;return true}
 const active=el=>el.matches('button,a[href],input,select,textarea,[role=button],[role=link],a[role],summary,[tabindex="0"],a')
 const out={format:'ui-layout-check/1',scope,checked:0,limited:false,items:[]}
 const itemKeys=new Set(),spillNodes=new Set()
 for(const [pos,pair] of targets.entries()){
  const [key,el]=pair
  if(!el||!el.isConnected||!visible(el))continue
  const r=el.getBoundingClientRect()
  if(r.right<=0||r.bottom<=0||r.left>=W||r.top>=H||r.width<2||r.height<2)continue
  const st=css(el),interactive=active(el),direct=textOf(el)
  const marked=el.hasAttribute('data-ui-id')||scope==='registered'
  if(!marked&&!direct&&!interactive&&!el.matches('img,svg,header,article,main,section,aside,li')&&!el.children.length)continue
  if(out.checked>=320||out.items.length>=100){out.limited=true;break}
  out.checked++
  const name=(el.dataset.uiName||el.getAttribute('aria-label')||((direct||interactive)&&el.innerText?.trim())||el.id||el.classList[0]||key||el.localName).replace(/\s+/g,' ').slice(0,48)
  const box=[Math.max(0,r.left),Math.max(0,r.top),Math.min(r.right,W)-Math.max(0,r.left),Math.min(r.bottom,H)-Math.max(0,r.top)].map(v=>Math.round(v*100)/100)
  if(box[2]<=0||box[3]<=0)continue
  const add=(kind,detail,soft=false)=>{
   const id=kind+'-'+pos
   if(itemKeys.has(id)||out.items.length>=100)return
   itemKeys.add(id)
   const item={kind,key:String(key||'node-'+pos).slice(0,80),name,box,detail,soft}
   if(scope==='static')item.node=pair[2]
   out.items.push(item)
  }
  let canScrollX=false,clipped=false,occluded=false,parentSpill=false
  for(let parent=el.parentElement;parent&&parent!==doc.documentElement;parent=parent.parentElement){
   const p=css(parent),b=parent.getBoundingClientRect()
   if(spillNodes.has(parent))parentSpill=true
   if(pan(p.overflowX))canScrollX=true
   if(clip(p.overflowX)&&(r.left<b.left-2||r.right>b.right+2)||clip(p.overflowY)&&(r.top<b.top-2||r.bottom>b.bottom+2)){
    if(r.right<=b.left||r.left>=b.right||r.bottom<=b.top||r.top>=b.bottom)occluded=true
    clipped=true
    break
   }
   if(st.position==='fixed')break
  }
  if(occluded)continue
  const dx=el.scrollWidth-el.clientWidth,dy=el.scrollHeight-el.clientHeight
  let cutX=clip(st.overflowX)&&dx>2,cutY=clip(st.overflowY)&&dy>2
  let hasText=direct
  if((cutX||cutY||clipped)&&!hasText)hasText=!!el.innerText?.trim()&&!el.querySelector('section,div,button,article,li,img')
  const ellipsis=st.textOverflow==='ellipsis'||/^\d+$/.test(st.webkitLineClamp||'')
  if(hasText&&(cutX||cutY)){
   const delta=[cutX?'横向多 '+dx+' px':'',cutY?'纵向多 '+dy+' px':''].filter(Boolean).join('，')
   add('cut',delta+(ellipsis?'，已设省略或限行，请确认是否符合设计':'，部分文字可能没有显示'),ellipsis)
  }else if(clipped&&(marked||interactive||direct||el.localName==='img')){
   add('spill','部分内容超出父容器，可能被裁掉',!interactive&&!direct)
  }else if((cutX||cutY)&&el.children.length&&el!==doc.body&&el!==doc.documentElement){
   add('spill','内部内容超过容器 '+Math.max(cutX?dx:0,cutY?dy:0)+' px，容器会裁切',true)
  }
  if(!canScrollX&&!clipped&&!parentSpill&&(r.left < -2||r.right>W+2)){
   const left=r.left < -2
   spillNodes.add(el)
   add('spill','超出窗口'+(left?'左':'右')+'边缘 '+Math.round(left?-r.left:r.right-W)+' px')
  }else if(!canScrollX&&direct&&!clip(st.overflowX)&&!pan(st.overflowX)&&dx>2){
   add('spill','文字比内容区宽 '+dx+' px，可能伸入相邻区域')
  }
  const actionable=el.matches('button,a[href],[role=button],[role=link],summary,input[type=button],input[type=submit]')
  if(actionable&&!el.matches(':disabled,[aria-disabled=true]')&&st.pointerEvents!=='none'&&Math.min(r.width,r.height)<36){
   add('touch','区域 '+Math.round(r.width*10)/10+' × '+Math.round(r.height*10)/10+' px，短边小于 36 px，请试点确认',true)
  }
  if(!(interactive||direct||marked)||r.width*r.height>W*H*.6||clipped||st.pointerEvents==='none'||!doc.elementsFromPoint)continue
  let count=0,blocked=0,mid=false
  for(const u of [.18,.5,.82])for(const v of [.24,.5,.76]){
   const x=r.left+u*r.width,y=r.top+v*r.height
   if(x<0||x>=W||y<0||y>=H)continue
   const stack=doc.elementsFromPoint(x,y),idx=stack.indexOf(el)
   if(idx<0)continue
   count++
   const cover=stack.slice(0,idx).some(a=>{
    if(el.contains(a)||a.contains(el)||!visible(a))return false
    const s=css(a)
    return interactive||s.backgroundColor!=='rgba(0, 0, 0, 0)'||s.backgroundImage!=='none'||a.localName==='img'||textOf(a)
   })
   if(cover){blocked++;if(u===.5&&v===.5)mid=true}
  }
  if(count>=3&&(blocked/count>=.32||interactive&&mid)){
   add('cover',count+' 个采样点中有 '+blocked+' 个上方存在其他元素'+(mid?'，含中心点':'')+(interactive?'，请手动试点按钮':''))
  }
 }
 return out
}


async function observe(state,readySelector,selectors,edits,offset,includeMarked,position,probe,inspect){
 await document.fonts.ready
 await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
 if(readySelector||!(position?.box||position?.target)){
  let ready
  try{ready=document.querySelector(readySelector||'[data-ui-state="'+state+'"]')}catch{throw Error('页面就绪条件写法有误，请核对选择器。')}
  if(!ready)return {pending:'没有等到指定的页面状态。请核对就绪条件，延迟内容可改用滚动后的加载完成标记。'}
 }
 const blocked=()=>document.querySelector('iframe,object,embed,input:not([type="hidden"]),textarea,select,[contenteditable],[data-ui-private],video')
 if(blocked())throw Error('检测到表单、私密区域或嵌入内容，请提供不含这些内容的独立测试视图')
const {box='',top=0,target='',loaded='',outer='',outerTop=0}=position||{}
 const pause=why=>({pending:why})
 const selector=raw=>/^[a-zA-Z0-9_-]+$/.test(raw)?'[data-ui-id="'+raw+'"],[id="'+raw+'"]':raw
 const unique=(raw,title)=>{
  let a
  try{a=document.querySelectorAll(selector(raw))}catch{throw Error(title+'的定位写法有误。请用组件编号或有效的 CSS 选择器。')}
  if(a.length>1)throw Error(title+'匹配了多处，请换用唯一的组件编号。')
  return a[0]
 }
 const tick=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
 const scroll=(node,y)=>node.scrollTo({left:0,top:y,behavior:'instant'})
 if(!target||box){
  if(window.scrollY!==offset){scroll(window,offset);await tick()}
  if(window.scrollX||window.scrollY!==offset)return pause('页面无法稳定停在登记的纵向位置 '+offset+' px，请核对页面高度和滚动设置。')
 }
 const parent=outer?unique(outer,'外层区域'):null
 if(outer&&!parent)return pause('没找到外层区域，请检查编号。')
 if(parent){
  if(!['auto','scroll','hidden'].includes(getComputedStyle(parent).overflowY)||!parent.clientHeight)throw Error('外层区域需要独立纵向滚动。')
  if(Math.abs(parent.scrollTop-outerTop)>.5){scroll(parent,outerTop);await tick()}
  if(Math.abs(parent.scrollTop-outerTop)>.5)return pause('外层未到登记的位置，请检查外层高度。')
 }
 const area=box?unique(box,'滚动区域'):null
 if(parent&&area&&(parent===area||!parent.contains(area)))throw Error('局部滚动区域必须位于指定外层区域内。')
 const visible=node=>{
  let r=node.getBoundingClientRect(),x=Math.max(0,r.left),y=Math.max(0,r.top),xx=Math.min(innerWidth,r.right),yy=Math.min(innerHeight,r.bottom)
  for(let p=node.parentElement;p&&p!==document.documentElement;p=p.parentElement){
   const s=getComputedStyle(p),b=p.getBoundingClientRect()
   if(s.overflowY!=='visible'){y=Math.max(y,b.top+p.clientTop);yy=Math.min(yy,b.top+p.clientTop+p.clientHeight)}
   if(s.overflowX!=='visible'){x=Math.max(x,b.left+p.clientLeft);xx=Math.min(xx,b.left+p.clientLeft+p.clientWidth)}
  }
  return xx>x&&yy>y
 }
 if(box&&!area)return pause('没找到指定的滚动区域。请检查区域编号与当前页面。')
 if(area){
  if(!['auto','scroll','hidden'].includes(getComputedStyle(area).overflowY))throw Error('指定区域没有独立的纵向滚动。请改用页面滚动或检查区域编号。')
  const a=area.getBoundingClientRect()
  if(!visible(area)||!area.clientHeight)return pause('滚动区域不在窗口中。请调整页面下滚距离。')
  if(!target&&area.scrollTop!==top){scroll(area,top);await tick()}
  if(!target&&Math.abs(area.scrollTop-top)>.5)return pause('列表还没到指定位置，请检查列表高度或等待数据加载。')
 }
 if(target){
  const el=unique(target,'定位目标')
  if(el&&area&&!area.contains(el))throw Error('目标不在所选列表里，请核对滚动区域。')
  const start=area?area.scrollTop:window.scrollY
  const height=area?area.clientHeight:window.innerHeight
  const host=area?area.getBoundingClientRect().top+area.clientTop:0
  const r=el?.getBoundingClientRect()
  if(!el||!r.width||!r.height){
   if(start<100000)scroll(area||window,Math.min(100000,Math.round(start+height*.78)))
   return pause('尚未找到目标组件。请检查组件编号、列表加载进度或缩短查找距离。')
  }
  const to=Math.max(0,Math.round(start+r.top+r.height/2-host-height/2))
  if(to>100000)throw Error('目标超过可定位距离，请缩小测试列表。')
  if(Math.abs(to-start)>.5){scroll(area||window,to);await tick()}
  const rr=el.getBoundingClientRect()
  if(!el.isConnected||!visible(el)||rr.bottom<=Math.max(0,host)||rr.top>=Math.min(host+height,innerHeight)||rr.right<=0||rr.left>=innerWidth)return pause('目标没有进入可见范围，请核对列表与窗口的滚动位置。')
 }
 if(loaded){
  const marker=unique(loaded,'加载完成标记')
  if(!marker||!marker.getClientRects().length||getComputedStyle(marker).visibility!=='visible'||marker.getAttribute('aria-busy')==='true')return pause('尚未看到加载完成标记，请确认测试数据、标记与加载状态。')
 }
 if(parent&&(!parent.isConnected||!area.isConnected||Math.abs(parent.scrollTop-outerTop)>.5))return pause('外层位置已变化，请检查加载状态。')
 const snapshotPos=()=>({box,top:Math.round(area?.scrollTop||0),target,...(outer?{outer,outerTop}:{})})
 const inner=snapshotPos(),actual=window.scrollY
 if(window.scrollX||actual<0||actual>100000||inner.top<0||inner.top>100000)throw Error('滚动范围超出限制，请核对窗口和列表。')


 if(blocked())throw Error('滚动后出现了私密区域、表单或嵌入内容，已停止采集。')
 const nodes=[]
 const targets=[]
 if(selectors){
  for(const [key,selector] of Object.entries(selectors)){
   const hit=document.querySelectorAll(selector)
   if(!hit.length)return pause('没有找到组件 '+key+'。请检查画面状态和组件定位。')
   if(hit.length!==1||targets.some(t=>t[1]===hit[0]))throw Error('组件映射不唯一，请核对选择器')
   targets.push([key,hit[0]])
  }
 }
 if(!selectors||includeMarked)for(const el of document.querySelectorAll('[data-ui-id]')){
  if(!targets.some(t=>t[1]===el))targets.push([el.dataset.uiId,el])
 }
 for(const edit of edits){
  const el=targets.find(([k])=>k===edit.id)?.[1]
  if(!el)throw Error('未找到要预览的组件')
  el.style.setProperty('transition','none','important')
  el.style.setProperty(edit.property,edit.value,'important')
 }
 for(const [key,el] of targets){
   const r=el.getBoundingClientRect(),cs=getComputedStyle(el)
   if(area&&area.contains(el)&&el!==area){
    const a=area.getBoundingClientRect()
    if(r.bottom<=a.top+area.clientTop||r.top>=a.top+area.clientTop+area.clientHeight||r.right<=a.left||r.left>=a.right)continue
   }
   if(!r.width||!r.height||r.right<=0||r.bottom<=0||r.left>=innerWidth||r.top>=innerHeight||cs.visibility!=='visible'||!+cs.opacity)continue
   const style={}
   for(const p of ['width','height','marginTop','marginLeft','marginRight','marginBottom','rowGap','columnGap','paddingLeft','paddingRight','paddingTop','paddingBottom','backgroundColor','color','fontSize','fontWeight','lineHeight','letterSpacing','borderRadius','borderWidth','borderColor','opacity','boxShadow','padding','textAlign'])style[p]=cs[p].slice(0,160)
   if(cs.borderWidth==='0px')delete style.borderColor
   nodes.push({key,name:(el.dataset.uiName||key).slice(0,52),role:(el.getAttribute('role')||el.localName).slice(0,80),txt:(el.innerText||el.getAttribute('alt')||'').trim().replace(/\s+/g,' ').slice(0,100),rect:[r.x,r.y,r.width,r.height].map(v=>Math.round(v*100)/100),style})
 }
const sharing=[]
 for(const item of probe||[]){
  const {rule,key,variable,component,here}=item
  const intended=here?targets.find(t=>t[0]===component)?.[1]:null
  let matches=[]
  try{matches=[...document.querySelectorAll(rule)]}catch{sharing.push({key,unknown:true});continue}
  let count=0,unnamed=0,hidden=0
  const examples=[]
  for(const el of matches){
   if(el===intended)continue
   count++
   const hit=targets.find(t=>t[1]===el)
   if(!hit){unnamed++;continue}
   const found=nodes.find(n=>n.key===hit[0])
   if(!found){hidden++;continue}
   if(examples.length<12)examples.push({key:found.key,name:found.name})
  }
  sharing.push({key,count,examples,unnamed,hidden,variable,unknown:!!intended&&!matches.includes(intended)})
 }


 if(window.scrollX||window.scrollY!==actual||snapshotPos().top!==inner.top||parent&&(!area.isConnected||!parent.contains(area)||Math.abs(parent.scrollTop-outerTop)>.5))throw Error('试改改变了画面的滚动位置，已停止采集。')
 return {nodes,sharing,inner,layout:inspect(document,targets,"registered"),width:innerWidth,height:innerHeight,scale:devicePixelRatio,scrollY:window.scrollY}
}
function bridge(profile){
 const binary=chromePath()
 ensure(binary,'找不到本机 Chrome 或 Edge，请配置 UI_CHROME')
 const proc=spawn(binary,['--headless=new','--disable-lcd-text','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-sync','--disable-background-networking','--remote-debugging-pipe','about:blank'],{windowsHide:true,stdio:['ignore','ignore','ignore','pipe','pipe']})
 let sequence=0,chunk='',waiting=new Map(),origins=new Map()
 function fail(){for(const f of waiting.values())f({error:{message:'浏览器已断开'}})}
 proc.on('error',fail);proc.on('exit',fail);proc.stdio[3].on('error',fail)
 proc.stdio[4].setEncoding('utf8').on('data',data=>{
  let parts=(chunk+data).split('\0');chunk=parts.pop()
  for(const s of parts){
   let m=JSON.parse(s)
   if(m.method==='Fetch.requestPaused'){
    let {requestId,request}=m.params,origin=origins.get(m.sessionId)
    let ok=origin&&new URL(request.url).origin===origin&&['GET','HEAD'].includes(request.method)
    call(ok?'Fetch.continueRequest':'Fetch.failRequest',ok?{requestId}:{requestId,errorReason:'BlockedByClient'},m.sessionId).catch(()=>{})
   }else waiting.get(m.id)?.(m)
  }
 })
 const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
  let id=++sequence
  let timeout=setTimeout(()=>{waiting.delete(id);reject(Error(method+' 超时'))},15000)
  waiting.set(id,m=>{clearTimeout(timeout);waiting.delete(id);if(m.error)reject(Error(m.error.message));else resolve(m.result)})
  proc.stdio[3].write(JSON.stringify({method,params,id,sessionId})+'\0')
 })
 call.origins=origins
 return {proc,call}
}
async function capture(call,entry,root,projectId,version){
 const {pageId,pageName,stateId,stateName,width,height}=entry
 const {scrollY=0,position={},probe=[]}=entry
 ensure(position&&typeof position==='object'&&!Array.isArray(position)&&['box','target','loaded','outer'].every(k=>position[k]===undefined||typeof position[k]==='string'&&position[k].length<=160&&!/[<>\x00-\x1f]/.test(position[k])),'列表和目标应为有效的定位条件。')
 ensure(Number.isInteger(position.outerTop??0)&&(position.outerTop??0)>=0&&(position.outerTop??0)<=100000&&(!position.outerTop||position.outer)&&(!position.outer||position.box&&position.box!==position.outer),'请核对双层列表区域和距离。')
 ensure(Number.isInteger(position.top??0)&&(position.top??0)>=0&&(position.top??0)<=100000&&(!position.top||position.box&&!position.target)&&!(position.target&&!position.box&&scrollY),'请用列表距离或目标定位其中一种方式。')
 ensure(Array.isArray(probe)&&probe.length<=64&&probe.every(x=>x&&id(x.key)&&id(x.component)&&typeof x.rule==='string'&&x.rule.length<=160),'共享规则数量或格式有误。')
 ensure(Number.isSafeInteger(scrollY)&&scrollY>=0&&scrollY<=100000,'页面纵向位置应为 0 到 100000 的整数。')
 const {readySelector,components}=entry
 ensure(!readySelector||typeof readySelector==='string','请提供有效的状态选择器')
 ensure(!components||Object.entries(components).length>0&&Object.entries(components).every(([k,v])=>id(k)&&typeof v==='string'&&v.length),'请提供有效的组件映射')
 ensure(id(pageId)&&id(stateId)&&[pageName,stateName].every(x=>typeof x==='string'&&x.length>0&&x.length<=100),'缺少页面或状态标识、名称')
 ensure(Number.isInteger(width)&&Number.isInteger(height)&&width>=240&&height>=200&&width<=2560&&height<=3200&&width*height<=4500000,'画板尺寸无效')
 let url
 if(entry.file){
  const f=fs.realpathSync(path.resolve(root,entry.file))
  ensure(f.startsWith(fs.realpathSync(root)+path.sep)&&/\.html?$/i.test(f),'测试页面须是清单目录内的 HTML')
  url=pathToFileURL(f);url.hash=stateId
 }else{
  url=new URL(entry.url)
  ensure(['http:','https:'].includes(url.protocol)&&['127.0.0.1','localhost','[::1]'].includes(url.hostname)&&!url.username&&!url.password,'仅支持本机测试地址')
 }
 const {targetId}=await call('Target.createTarget',{url:'about:blank'})
 let linked
 try{
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true})
  linked=sessionId
  const send=(m,p)=>call(m,p,sessionId)
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
  await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true})
  await send('Network.setBlockedURLs',{urls:entry.file?['http://*','https://*','ws://*','wss://*']:['ws://*','wss://*']})
  if(!entry.file){
   call.origins.set(sessionId,url.origin)
   await send('Network.setBypassServiceWorker',{bypass:true})
   await send('Fetch.enable',{patterns:[{urlPattern:'http://*'},{urlPattern:'https://*'}]})
  }
  let nav=await send('Page.navigate',{url:url.href})
  ensure(!nav.errorText,'页面无法打开。请检查测试服务是否启动、端口和页面文件是否正确。')
  let reason='页面尚未完成加载，或地址发生了跳转。请核对入口和测试数据。'
  async function measure(){
    let args=JSON.stringify([stateId,readySelector,components,entry.edits||[],scrollY,entry.includeMarked===true,position,probe])
    let {result,exceptionDetails}=await send('Runtime.evaluate',{expression:'location.href==='+JSON.stringify(url.href)+' && document.readyState==="complete" ? ('+observe.toString()+')(...'+args+',('+layoutInspect.toString()+')) : null',returnByValue:true,awaitPromise:true})
    ensure(!exceptionDetails,exceptionDetails?.exception?.description?.split('\n')[0]||'采集失败')
    return result.value
  }
  for(let n=0;n<38;n++){
   await new Promise(r=>setTimeout(r,150))
   let data=await measure()
   if(!data)continue
   if(data.pending){reason=data.pending;continue}
   if(!data.nodes.length){reason='当前画面没有可见的登记组件。请检查组件编号、位置和可见性。';continue}
   reason='画面仍在变化，请关闭持续动画或等待列表加载完成。'
   const {nodes}=data
   ensure(data.width===width&&data.height===height&&data.scale===1,'实际视口不一致')
   ensure(nodes.length<=150&&nodes.every(v=>id(v.key))&&new Set(nodes.map(v=>v.key)).size===nodes.length,'组件编号无效、重复或超过 150 个')
   const pic=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})
   if(JSON.stringify(data)!==JSON.stringify(await measure()))continue
   ensure(pic.data.length<11800000,'图片过大，请缩小视口')
   const html='<img alt="" style="display:block" src="data:image/png;base64,'+pic.data+'">'+nodes.map(v=>'<div data-ui-id="'+v.key+'" style="position:absolute;left:'+v.rect[0]+'px;top:'+v.rect[1]+'px;width:'+v.rect[2]+'px;height:'+v.rect[3]+'px"></div>').join('')
   const shot={format:'ui-delivery/1',type:'implementation',projectId,pageId,name:pageName,version,viewport:{width,height},css:'body{margin:0}',evidence:{kind:'runtime-snapshot',capturedAt:new Date().toISOString(),scale:1,scrollY:data.scrollY,...(position.box||position.target?{inner:data.inner}:{})},states:[{id:stateId,name:stateName,html,measurements:nodes,layout:data.layout}]}
   Object.defineProperty(shot,'sharing',{value:data.sharing})
   return shot
  }
  throw Error(reason)
 }finally{if(linked)call.origins.delete(linked);await call('Target.closeTarget',{targetId}).catch(()=>{})}
}

module.exports={chromePath,capture,bridge}
