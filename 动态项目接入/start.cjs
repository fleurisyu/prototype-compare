'use strict'
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),os=require('node:os')
const {spawn}=require('node:child_process')
const {capture,bridge,chromePath}=require('./capture.cjs')
function check(ok,msg){if(!ok)throw Error(msg)}
const hash=s=>crypto.createHash('sha256').update(s).digest('hex')
const id=v=>typeof v==='string'&&/^[\w.:-]{1,80}$/.test(v)
const colorSet=new Set(['background-color','color','border-color'])
const lengths=['font-size','border-radius','border-width','width','height','padding','padding-left','padding-right','padding-top','padding-bottom','line-height','letter-spacing','margin-top','margin-left','margin-right','margin-bottom','row-gap','column-gap']
const cssName=k=>k.replace(/-([a-z])/g,(_,c)=>c.toUpperCase())
const wait=ms=>new Promise(r=>setTimeout(r,ms))
function numeric(p,v){
 check(typeof v==='string'&&v.length<=16,'参数格式不正确。')
 if(colorSet.has(p)){check(/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(v),'请输入六位色值。');return v.toLowerCase().replace(/^#([a-f\d])([a-f\d])([a-f\d])$/,'#$1$1$2$2$3$3')}
 check(/^-?(?:0|[1-9]\d{0,3})(?:\.\d{1,2})?$/.test(v),'请填写普通数字，最多两位小数。')
 const n=Number(v)
 if(p==='opacity')check(n>=0&&n<=1,'不透明度须在 0 到 1 之间。')
 else if(p==='font-weight')check(Number.isInteger(n)&&n>=1&&n<=1000,'字重范围为 1 到 1000。')
 else check(lengths.includes(p)&&n<=(['font-size','letter-spacing'].includes(p)?300:2400)&&n>=(p==='letter-spacing'||p.startsWith('margin-')?-300:0),'这个值超出可调整的范围。')
 return String(n)
}
const inCSS=(p,v)=>v+(lengths.includes(p)?'px':'')
function observed(m,b){
 const value=m.style[cssName(b.property)]
 check(value,'此浏览器未返回对应属性。')
 if(colorSet.has(b.property)){
  const a=value.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/)
  return a?'#'+a.slice(1).map(x=>Number(x).toString(16).padStart(2,'0')).join(''):value
 }
 return value.replace(/px$/,'')
}
function isExpected(m,b,v){
 const actual=observed(m,b)
 return actual===v||(!colorSet.has(b.property)&&Math.abs(Number(actual)-Number(v))<.03)
}
function inside(root,name){
 check(typeof name==='string'&&name.length<230&&name.split('/').every(s=>/^[\p{L}\d_.@ -]+$/u.test(s)&&!s.startsWith('.')&&!/[ .]$/.test(s)&&!['dist','node_modules','build','public'].includes(s.toLowerCase())),'请指定项目内的源码路径，使用斜杠分隔。')
 let p=root
 for(const part of name.split('/')){
  p=path.join(p,part)
  check(!fs.lstatSync(p).isSymbolicLink(),'不允许用符号链接或目录联接写回。')
 }
 const f=fs.realpathSync(p),st=fs.statSync(f)
 check(f.startsWith(root+path.sep)&&st.isFile()&&st.nlink===1&&st.size<=1024*1024,'请使用项目内不超过 1 MB 的普通文件。')
 return f
}
const utf=p=>new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(fs.readFileSync(p))
// Only inspect top-level plain CSS blocks. Keep absolute UTF-16 offsets, including CRLF.
function vueStyles(text){
 const blocks=[],tag=/<(script|template|style)(?=[\s>])((?:"[^"]*"|'[^']*'|[^'"<>])*)>/iy
 let pos=0
 while(pos<text.length){
  if(/\s/.test(text[pos])){pos++;continue}
  if(text.startsWith('<!--',pos)){
   const end=text.indexOf('-->',pos+4)
   check(end!==-1,'Vue 注释未闭合。')
   pos=end+3;continue
  }
  tag.lastIndex=pos
  const match=tag.exec(text)
  check(match,'无法确认 Vue 顶层结构，请将要调的样式放进独立 CSS 文件。')
  const type=match[1].toLowerCase(),attrs=match[2]
  pos=tag.lastIndex
  if(/\/\s*$/.test(attrs))continue
  const end=type==='template'?/<!--[\s\S]*?-->|<\/?template(?=[\s>])(?:"[^"]*"|'[^']*'|[^'"<>])*>/gi:new RegExp('</'+type+'\\s*>','gi')
  end.lastIndex=pos
  for(let depth=1;depth>0;){
   const close=end.exec(text)
   check(close,'Vue 文件中有未闭合的区块，未定位样式。')
   if(close[0].startsWith('<!--')||/\/\s*>$/.test(close[0]))continue
   depth+=close[0].startsWith('</')?-1:1
   if(!depth&&type==='style'){
    check(/^(?:\s+(?:scoped|module(?:\s*=\s*(?:"[^"]*"|'[^']*'))?|lang\s*=\s*(?:"css"|'css'|css)))*\s*$/i.test(attrs),'此 Vue 组件包含外链或预处理样式，请改用独立的普通 CSS 参数。')
    blocks.push([pos,text.slice(pos,close.index)])
   }
  }
  pos=end.lastIndex
 }
 return blocks
}
function findSlot(text,b){
 let unit='',candidates=[]
 const {property:prop,file}=b,amount=lengths.includes(prop)
 if(/\.(?:css|vue)$/.test(file)){
  const css=b.cssVar||prop
  check(!b.cssVar||/^--[a-zA-Z_][\w-]*$/.test(b.cssVar),'变量名称无效。')
  check(typeof b.rule==='string'&&b.rule.trim().length>0&&b.rule.length<160,'样式需填写完整的单条选择器。')
  const pieces=file.endsWith('.vue')?vueStyles(text):[[0,text]]
  for(const [base,part] of pieces){
   const flat=part.replace(/\/\*[\s\S]*?\*\//g,s=>' '.repeat(s.length))
   for(const match of flat.matchAll(/(?<![^{}])([^{}]+)\{([^{}]*)\}/g)){
    if(match[1].trim()!==b.rule.trim())continue
    const attr=new RegExp('((?:^|;)\\s*'+css+'\\s*:\\s*)([^;]+)','g')
    for(const m of match[2].matchAll(attr)){
     const off=base+match.index+match[1].length+1+m.index+m[1].length
     const literal=m[2].trim().replace(/\s*!important$/i,'')
     check(text.slice(off,off+literal.length)===literal,'样式值被注释分隔，无法精确替换。')
     candidates.push([off,literal])
    }
   }
  }
  unit=amount?'px':''
 }else{
  check(/\.(?:jsx|tsx|js|ts)$/.test(file),'仅支持 CSS、Vue style 和带明确标记的 JS/TS/JSX/TSX。')
  const anchor='/* tune:'+b.key+' */',hits=text.split(anchor)
  check(hits.length===2,'请为样式字面量添加唯一标记 '+anchor)
  const [prefix,tail]=hits
  check(new RegExp('(?:^|[,{\\s])'+cssName(prop)+'\\s*:\\s*$').test(prefix),'标记须紧跟对应的样式属性名和冒号。')
  const m=tail.match(/^(\s*)(['"]?)(-?(?:0|[1-9]\d*)(?:\.\d+)?(?:px)?|#[a-f\d]{3}(?:[a-f\d]{3})?)\2(?=\s*[,}])/i)
  check(m&&(!colorSet.has(prop)||m[2])&&(!amount||!!m[2]===m[3].endsWith('px')),'仅支持直接的样式数值、带 px 的字符串或十六进制颜色。')
  candidates.push([prefix.length+anchor.length+m[1].length+m[2].length,m[3]])
  unit=amount&&m[2]?'px':''
 }
 check(candidates.length===1,'「'+b.label+'」找到 '+candidates.length+' 个位置，请检查文件、选择器和重名属性。')
 const [pos,val]=candidates[0]
 if(unit)check(val.endsWith(unit)||val==='0','暂只支持 px 或 0。')
 const current=numeric(prop,unit?val.replace(/px$/,''):val)
 const row=text.slice(0,pos).split(/\r\n?|\n/)
 const left=row.at(-1).slice(-78),right=text.slice(pos+val.length).split(/\r|\n/,1)[0].slice(0,80)
 return {pos,raw:val,unit,current,line:row.length,left,right,file}
}

function loadConfig(filename){
 const config=fs.realpathSync(filename),root=path.dirname(config)
 const raw=utf(config),manifest=JSON.parse(raw.replace(/^\uFEFF/,''))
 const {projectId,version,entries,bindings}=manifest
 check(id(projectId)&&id(version)&&manifest.syntheticTestData===true&&Array.isArray(entries)&&entries.length>0&&entries.length<=8&&Array.isArray(bindings)&&bindings.length>0&&bindings.length<=64,'请使用测试数据，配置 1 至 8 个画面和 1 至 64 个参数。')
 const keys=new Set(),frames=new Set()
 for(const e of entries){
  check(e.scrollY===undefined||Number.isSafeInteger(e.scrollY)&&e.scrollY>=0&&e.scrollY<=100000,'请填写 0 至 100000 的纵向滚动像素。')
  check(id(e.stateId)&&!frames.has(e.stateId)&&!e.edits&&!!e.url!==!!e.file,'每个画面需唯一的状态编号和一个本机入口。')
  frames.add(e.stateId)
  if(e.url){
   const url=new URL(e.url)
   check(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)&&!url.username&&!url.password&&!url.search,'仅接受不含查询参数的本机 HTTP 测试地址。')
  }else check(/\.html?$/i.test(inside(root,e.file)),'请选择测试 HTML。')
 }
 for(const b of bindings){
  check(id(b.key)&&!keys.has(b.key)&&id(b.component)&&typeof b.label==='string'&&b.label.length&&b.label.length<=45&&(colorSet.has(b.property)||lengths.includes(b.property)||['font-weight','opacity'].includes(b.property)),'参数名称、编号或属性不正确。')
  check(Array.isArray(b.states)&&b.states.length>0&&new Set(b.states).size===b.states.length&&b.states.every(s=>frames.has(s)),'请为参数明确标注适用的状态。')
  keys.add(b.key);inside(root,b.file)
 }
 return {root,config,raw,manifest}
}
function inspectBindings(ctx){
 check(utf(ctx.config)===ctx.raw,'清单已改变，请重新启动连接。')
 const files=new Map(),slots=new Map(),seen=new Map(),checks=[]
 for(const b of ctx.manifest.bindings){
  const item={key:b.key,file:b.file,label:b.label,component:b.component,states:b.states.length,reason:''}
  checks.push(item)
  try{
   if(!files.has(b.file))files.set(b.file,utf(inside(ctx.root,b.file)))
   const slot=findSlot(files.get(b.file),b)
   const id=(process.platform==='win32'?b.file.toLowerCase():b.file)+'/'+slot.pos
   item.line=slot.line
   const previous=seen.get(id)
   if(previous)previous.reason=item.reason='同一位置只能登记一次，请合并关联状态。'
   else seen.set(id,item)
   slots.set(b.key,slot)
  }catch(e){
   item.reason=e.code?'请核对源码是否存在、使用 UTF-8 编码且可以读取。':e.message
  }
 }
 return {files,slots,checks}
}
function readSources(ctx){
 const {files,slots,checks}=inspectBindings(ctx)
 const failed=checks.find(x=>x.reason)
 if(failed)throw Error(failed.label+' · '+failed.reason)
 return {files,slots,revision:hash(JSON.stringify([ctx.raw,...files]))}
}
function safeWrite(ctx,name,before,after){
 const file=inside(ctx.root,name),dir=path.dirname(file)
 const tmp=path.join(dir,'.ui-'+crypto.randomUUID()+'.tmp')
 const st=fs.statSync(file)
 try{
  fs.writeFileSync(tmp,after,{flag:'wx',mode:st.mode&0o777,flush:true})
  check(inside(ctx.root,name)===file&&utf(file)===before,'项目源文件已被其他人改动，未覆盖。请重新读取。')
  fs.renameSync(tmp,file)
 }finally{try{fs.unlinkSync(tmp)}catch{}}
}
// Keep recovery data outside directories served by development servers.
function historyDir(root){
 const base=path.join(os.homedir(),'.prototype-local-undo',hash(root))
 fs.mkdirSync(base,{recursive:true,mode:0o700});return base
}
async function run(ctx,call,folder=historyDir(ctx.root)){
 const {projectId,version,entries,bindings}=ctx.manifest
 const read=()=>readSources(ctx)
 let current=null,trial=null
 const history=path.join(folder,'last.json')
 const undoData=()=>fs.existsSync(history)?JSON.parse(utf(history)):null
 function validate(revision){
  const disk=read()
  check(disk.revision===revision,'项目文件已发生变化，未覆盖。请重新读取项目。')
  return disk
 }
 async function pictures(b=null,value=null){
  const out=[],failures=[]
  for(const entry of entries){
   const edits=b&&b.states.includes(entry.stateId)?[{id:b.component,property:b.property,value:inCSS(b.property,value)}]:[]
   const probe=bindings.filter(x=>x.rule).map(x=>({key:x.key,component:x.component,here:x.states.includes(entry.stateId),rule:x.rule,variable:!!x.cssVar}))
   let shot
   try{shot=await capture(call,{...entry,edits,probe},ctx.root,projectId,version)}
   catch(err){
    const reason=err.code?'请核对页面文件和本机服务。':err.message.replace(/^Error: /,'').slice(0,190)
    failures.push({page:entry.pageName,name:entry.stateName,id:entry.stateId,width:entry.width,reason})
    if(b||current)break
    continue
   }
   const s=shot.states[0],src=s.html.match(/data:image\/png;base64,[a-zA-Z0-9+/=]+/)[0]
   out.push({id:s.id,name:s.name,pageId:entry.pageId,scrollY:shot.evidence.scrollY,inner:shot.evidence.inner,sharing:shot.sharing,src,layout:s.layout,nodes:s.measurements,viewport:shot.viewport,shot})
  }
  if(failures.length){
   const e=Error('「'+failures[0].name+'」'+failures[0].reason+(failures.length>1?'　共 '+failures.length+' 个画面未完成。':''))
   e.frames=failures
   throw e
  }
  return out
 }
 const targets=(frames,b)=>frames.filter(f=>b.states.includes(f.id)).map(f=>{
  const m=f.nodes.find(n=>n.key===b.component)
  check(m,'「'+f.name+'」没有找到组件 '+b.component);return m
 })
 function view(source,frames){
  const rows=bindings.map(b=>{
   const slot=source.slots.get(b.key)
   let reason=''
   try{if(!targets(frames,b).every(m=>isExpected(m,b,slot.current)))reason='源文件与运行值不同，请检查覆盖样式或更新测试服务。'}catch(err){reason=err.message}
   return {...slot,sharedRule:b.rule||'',variable:b.cssVar||'',key:b.key,component:b.component,label:b.label,property:b.property,states:b.states,kind:colorSet.has(b.property)?'color':'number',displayUnit:lengths.includes(b.property)?'px':'',reason}
  })
  return {projectId,revision:source.revision,rows,frames:frames.map(({shot,...f})=>f),canUndo:undoData()?.revision===source.revision}
 }
 async function inspect(){
  trial=null;current=null
  const files=read(),frames=await pictures()
  validate(files.revision)
  current={files,frames}
  return view(files,frames)
 }
 async function preview(payload){
  trial=null
  check(current&&current.files.revision===payload.revision,'请重新读取项目。')
  const disk=validate(payload.revision),b=bindings.find(x=>x.key===payload.key)
  check(b,'参数未登记。')
  const slot=disk.slots.get(b.key),value=numeric(b.property,payload.value)
  check(value!==slot.current,'请先改一个值。')
  check(targets(current.frames,b).every(m=>isExpected(m,b,slot.current)),'代码与实际画面不一致，已停止。')
  const frames=await pictures(b,value)
  check(targets(frames,b).every(m=>isExpected(m,b,value)),'新参数未在全部目标画面生效，请核对尺寸或组件。')
  validate(disk.revision)
  const ticket=crypto.randomUUID()
  trial={ticket,b,disk,value,frames}
  return {ticket,frames:frames.map(({shot,...f})=>f),next:value+slot.unit}
 }
 function verify(frames,expected,b,value){
  check(targets(frames,b).every(m=>isExpected(m,b,value)),'重新运行后的实测值没有达到预期。')
  for(const [i,f] of frames.entries()){
   const prior=expected[i]
   check(prior.scrollY===f.scrollY&&JSON.stringify(prior.inner)===JSON.stringify(f.inner),'画面定位与预览不一致。')
   const other=prior.nodes
   check(other.length===f.nodes.length,'有其他已登记组件出现或消失。')
   for(const m of f.nodes){
    const n=other.find(x=>x.key===m.key)
    check(n&&n.txt===m.txt&&n.rect.every((v,k)=>Math.abs(v-m.rect[k])<=.5)&&Object.keys(n.style).every(k=>n.style[k]===m.style[k]),'「'+f.name+'」的 '+m.name+' 与预览不一致。')
   }
  }
 }
 async function write(name,before,after,checkResult,fromRevision){
  const backup=path.join(folder,new Date().toISOString().replace(/\D/g,'')+'-'+crypto.randomUUID()+'.bak')
  fs.writeFileSync(backup,before,{flag:'wx',mode:0o600,flush:true})
  validate(fromRevision)
  safeWrite(ctx,name,before,after)
  try{
   let last
   for(let i=0;i<3;i++){
    await wait([320,650,1100][i])
    try{
     const src=read()
     check(src.files.get(name)===after,'源文件又发生了变化。')
     const frames=await pictures()
     checkResult(frames)
     validate(src.revision)
     current={files:src,frames}
     return {backup,revision:src.revision}
    }catch(e){last=e}
   }
   throw last
  }catch(e){
   current=null
   try{safeWrite(ctx,name,after,before)}catch{throw Error('校验失败且期间源文件发生变化。未覆盖后续编辑，请用备份核对 '+backup)}
   throw Error('校验失败，已还原本次写入。'+e.message)
  }
 }
 async function commit(payload){
  const plan=trial;trial=null
  check(plan&&plan.ticket===payload.ticket&&payload.confirm===true,'请重新预览，并确认写回。')
  const {b,disk,value,frames}=plan,slot=disk.slots.get(b.key),name=b.file,before=disk.files.get(name)
  const after=before.slice(0,slot.pos)+value+slot.unit+before.slice(slot.pos+slot.raw.length)
  const result=await write(name,before,after,x=>verify(x,frames,b,value),disk.revision)
  const record={file:name,key:b.key,backup:path.basename(result.backup),before:hash(before),after:hash(after),revision:result.revision,old:slot.current,from:disk.revision}
  try{
   const tmp=history+'.'+crypto.randomUUID()
   fs.writeFileSync(tmp,JSON.stringify(record),{flag:'wx',mode:0o600,flush:true})
   fs.renameSync(tmp,history)
  }catch{throw Error('写回已生效，但未能保存还原记录。请保留原文件备份 '+result.backup)}
  return {data:view(current.files,current.frames),backup:result.backup,message:'写回成功，已重新运行并核对 '+entries.length+' 个画面。'}
 }
 async function undo(payload){
  trial=null
  const record=undoData(),src=validate(payload.revision)
  check(record&&record.revision===src.revision&&payload.confirm===true,'没有和当前版本匹配的还原记录。')
  const b=bindings.find(b=>b.key===record.key&&b.file===record.file)
  check(b&&/^[\da-f-]+\.bak$/.test(record.backup),'备份信息有误。')
  const before=src.files.get(record.file),after=utf(path.join(folder,record.backup))
  check(hash(before)===record.after&&hash(after)===record.before,'当前文件或备份已改变。')
  await write(record.file,before,after,frames=>check(targets(frames,b).every(m=>isExpected(m,b,record.old)),'还原值未生效。'),src.revision)
  fs.unlinkSync(history)
  return {data:view(current.files,current.frames),message:'已还原上一次写回，并重新读取运行画面。'}
 }
 return async ({action,...payload})=>{
  if(action==='info')return {projectId,version,entries:entries.map(x=>x.stateName),files:[...new Set(bindings.map(b=>b.file))],count:bindings.length,checks:inspectBindings(ctx).checks}
  if(action==='read')return inspect()
  if(action==='preview')return preview(payload)
  if(action==='commit')return commit(payload)
  if(action==='undo')return undo(payload)
  if(action==='snapshot'){
   check(current&&payload.revision===current.files.revision,'请重新读取项目。')
   validate(payload.revision)
   const shots=current.frames.map(f=>({...f.shot,version:version.slice(0,60)+'-'+payload.revision.slice(0,8)}))
   return shots
  }
  throw Error('未识别的操作。')
 }
}

async function serve(ctx,options={}){
 const secret=crypto.randomBytes(32).toString('hex')
 const profile=fs.mkdtempSync(path.join(options.tmp||os.tmpdir(),'prototype-local-'))
 const {proc,call}=bridge(profile)
 const handle=await run(ctx,call,options.backups)
 let origin,busy=false
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline';img-src data:;connect-src 'self';frame-ancestors 'none';base-uri 'none';form-action 'none'")
  res.setHeader('Referrer-Policy','no-referrer')
  if('http://'+req.headers.host!==origin){res.writeHead(403);return res.end()}
  if(req.method==='GET'&&req.url==='/'){
   res.setHeader('Content-Type','text/html;charset=utf-8')
   return res.end(fs.readFileSync(path.join(__dirname,'live.html')))
  }
  res.setHeader('Content-Type','application/json;charset=utf-8')
  if(req.method!=='POST'||req.url!=='/operation'||req.headers.origin!==origin||req.headers['x-local-session']!==secret||req.headers['content-type']!=='application/json'){
   res.writeHead(403);return res.end('{"error":"本机连接无效，请使用本次启动地址。"}')
  }
  if(busy){res.writeHead(409);return res.end('{"error":"正在处理上一项操作，请稍候。"}')}
  busy=true
  try{
   let body=''
   for await(const part of req){body+=part;check(body.length<=3000,'请求过长。')}
   const data=await handle(JSON.parse(body))
   res.end(JSON.stringify(data))
  }catch(error){res.writeHead(400);res.end(JSON.stringify({error:error.message,frames:error.frames}))}
  finally{busy=false}
 })
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r)})
 origin='http://127.0.0.1:'+server.address().port
 return {url:origin+'/#'+secret,async close(){
  server.close()
  while(busy)await wait(100)
  server.closeAllConnections()
  await call('Browser.close').catch(()=>proc.kill())
  if(proc.exitCode===null)await Promise.race([new Promise(r=>proc.once('exit',r)),wait(1500)])
  if(fs.existsSync(profile)&&path.basename(profile).startsWith('prototype-local-')&&path.dirname(profile)===path.resolve(options.tmp||os.tmpdir()))try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:3})}catch{}
 }}
}
async function main(){
 const target=process.argv.includes('--list-demo')?'长列表示例':process.argv.includes('--demo')?'示例项目':process.argv.includes('--vue-demo')?'Vue接入示例':'..'
 const manifest=path.join(__dirname,target,'对照台.json')
 check(fs.existsSync(manifest),'没有找到项目根目录的「对照台.json」。请先按接入指南配置，或运行示例。')
 check(chromePath(),'请安装本机 Chrome 或 Edge，或配置 UI_CHROME。')
 const ctx=loadConfig(manifest)
 const control=await serve(ctx)
 console.log('本机调参已启动。仅用于可信的本机测试项目。\n不要分享此地址，完成后按 Ctrl+C 停止。\n'+control.url)
 if(!process.argv.includes('--no-open'))spawn(chromePath(),[control.url],{detached:true,stdio:'ignore',windowsHide:true}).unref()
 process.once('SIGINT',async()=>{await control.close();process.exit(0)})
}
module.exports={serve,loadConfig,readSources,findSlot,run}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1})

