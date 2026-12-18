'use strict'
const demoKey='mlink-pages-v1:'+location.pathname.replace(/index\.html$/,'')
const stamp=()=>new Date(Date.now()+32400000).toISOString().slice(0,19)
function ensure(ok,msg='入力内容を確認してください'){
 if(!ok)throw Error(msg)
}
function loadDemo(){
 const stored=localStorage.getItem(demoKey)
 if(stored)return JSON.parse(stored)
 const data=structuredClone(sample)
 const today=stamp().slice(0,10)
 const delta=Date.parse(today)-Date.parse(data.today)
 function shift(date){
  return date?new Date(Date.parse(date.slice(0,10))+delta).toISOString().slice(0,10)+date.slice(10):''
 }
 for(const s of data.sales){
  for(const k of ['date','due','actual'])s[k]=shift(s[k])
  s.number='SL-'+s.date.slice(0,7).replace('-','')+'-'+String(s.id).padStart(4,'0')
  for(const h of s.history)for(const k of ['time','due','actual'])h[k]=shift(h[k])
 }
 for(const n of data.announcements)n.start=shift(n.start)
 return {data,seen:{},logs:[],seq:Math.max(...data.sales.map(s=>s.id)),serial:0}
}
function demoAccounts(){
 try{return loadDemo().data.users.filter(u=>u.active).map(u=>opt(u.id,roles[u.role]+'　'+u.name,1)).join('')}
 catch{return '<option disabled>ブラウザのサイトデータ保存を許可してください</option>'}
}
document.addEventListener('click',e=>{
 if(e.target.closest('#resetDemo')&&confirm('このブラウザでのデモの変更をすべて破棄しますか？')){
  localStorage.removeItem(demoKey)
  sessionStorage.removeItem(demoKey)
  location.reload()
 }
})
function saveDemoSale(store,x,old,user){
 const d=store.data, states=d.statuses
 const status=x.status, due=x.due||'', actual=x.actual||''
 ensure(states.includes(status)&&x.date&&x.items.length&&x.items.length<=100)
 ensure(status!==states[1]||due,'予定日が必要です')
 ensure(!!actual===[states[2],states[3]].includes(status),'一部納品・納品完了の場合のみ納品日が必要です')
 const id=old?.id||++store.seq
 const sale={id,date:x.date,due,actual,status,note:x.note||'',owner:old?.owner||user.id,version:(old?.version||0)+1,
  number:old?.number||'SL-'+x.date.slice(0,7).replace('-','')+'-'+String(id).padStart(4,'0'),history:old?.history.slice()||[]}
 for(const [key,table] of Object.entries(refs)){
  if(key==='product')continue
  const m=d[table].find(m=>m.id==x[key])
  ensure(m&&(m.active||old?.[key]===m.id),'マスターを確認してください')
  if(key==='store')ensure(m.company===sale.company,'所属会社が異なります')
  sale[key]=m.id
  sale[key+'Name']=old?.[key]===m.id?old[key+'Name']:m.name
 }
 const changes=[], previous=new Map(old?.items.map(i=>[i.id,i]))
 let next=Math.max(0,...previous.keys())
 sale.items=x.items.map(i=>{
  const orig=previous.get(i.id)
  previous.delete(i.id)
  const product=d.products.find(m=>m.id==i.product), same=orig?.product===i.product
  ensure(product&&(same||product.active),'商品を確認してください')
  const {qty,price,cost}=i
  const done=status===states[3]?qty:status===states[2]?i.done:0
  ensure([qty,price,cost,done].every(v=>Number.isInteger(v)&&v>=0&&v<=999999999)&&qty>0&&qty<=10000&&done<=qty,'台数・単価を確認してください')
  const delta=done-(orig?.done||0)
  ensure(delta>=0&&(!orig?.done||same),'納品済みの台数の減少や商品変更はできません')
  const item={id:orig?.id||++next,sale:id,product:product.id,productName:same?orig.productName:product.name,qty,price,cost,done}
  if(delta)changes.push([item.id,item.productName,delta])
  return item
 })
 ensure(![...previous.values()].some(i=>i.done),'納品済み明細は削除できません')
 if(status===states[2])ensure(sale.items.some(i=>i.done)&&sale.items.some(i=>i.done<i.qty),'一部納品の累計台数を確認してください')
 for(const [k,v] of [['amount','price'],['purchase','cost']])sale[k]=sale.items.reduce((a,i)=>a+i[v]*i.qty,0)
 sale.profit=sale.amount-sale.purchase
 sale.margin=(sale.amount?sale.profit*100/sale.amount:0).toFixed(1)
 if(changes.length||['status','due','actual'].some(k=>old?.[k]!==sale[k]))
  sale.history.push({time:stamp(),name:user.name,status,due,actual,changes})
 if(old)d.sales[d.sales.indexOf(old)]=sale
 else d.sales.push(sale)
 return sale
}
function importDemo(store,raw,user,commit){
 const d=store.data,errors=[],lines=raw.trim().split(/\r?\n/).map(line=>line.split(',').map(v=>v.trim().replace(/^"(.*)"$/,'$1')))
 ensure(lines.length>=2&&lines.length<=501&&lines[0].join(',')==='販売日,会社コード,店舗コード,商品コード,区分コード,担当者コード,台数,仕入単価,販売単価','テンプレート形式で1〜500件指定してください')
 const key=(s,i)=>[s.date,s.store,i.product,i.qty,i.cost,i.price].join(',')
 const seen=new Set(d.sales.flatMap(s=>s.items.map(i=>key(s,i))))
 lines.slice(1).forEach((row,n)=>{
  try{
   const [date,...fields]=row
   ensure(row.length===9&&/^\d{4}-\d\d-\d\d$/.test(date)&&!isNaN(Date.parse(date))&&new Date(date).toISOString().startsWith(date),'日付・列数を確認してください')
   const x={date,status:d.statuses[0]}
   for(const [k,t] of Object.entries(refs)){
    const code=fields.shift(),m=d[t].find(m=>m.active&&m.code===code)
    ensure(m,'コードを確認してください')
    x[k]=m.id
   }
   ensure(fields.every(v=>/^\d+$/.test(v)),'数値を確認してください')
   const [qty,cost,price]=fields.map(Number),i={product:x.product,qty,cost,price}
   ensure(!seen.has(key(x,i)),'重複')
   saveDemoSale(store,{...x,items:[i]},null,user)
   seen.add(key(x,i))
  }catch(e){errors.push((n+2)+'行目 '+e.message)}
 })
 return {lines,errors,count:lines.length-1-errors.length}
}
async function api(path,x={}){
 const store=loadDemo(),d=store.data
 const uid=path==='login'?x.code:sessionStorage.getItem(demoKey)
 const user=d.users.find(u=>u.active&&u.id==uid)
 if(!user){login();throw Error('利用者を選択してください')}
 const isAdmin=user.role===1
 function audit(action,target='',before,after){
  store.logs.unshift({id:++store.serial,time:stamp(),name:user.name,action,target,before,after,ip:'ブラウザ内'})
  store.logs.length=Math.min(store.logs.length,500)
 }
 let result={}
 if(path==='state'){
  d.me={...user,rights:['view','edit','admin'].slice(0,4-user.role)}
  d.today=stamp().slice(0,10)
  if(!isAdmin)d.users=[]
  for(const a of d.announcements){
   a.visible=a.published&&a.start<=stamp()&&(!a.end||stamp()<=a.end)
   a.seen=!!store.seen[user.id+'-'+a.id]
  }
  d.announcements=d.announcements.filter(a=>isAdmin||a.visible)
  return d
 }
 if(path==='login'||path==='logout'){
  audit(path==='login'?'ログイン':'ログアウト')
 }else if(path==='read')store.seen[user.id+'-'+x.id]=true
 else if(path==='export')audit('CSV出力',x.target)
 else if(['preview','import'].includes(path)){
  ensure(user.role<=2)
  result=importDemo(store,x.csv,user,path==='import')
  if(path==='preview'||result.errors.length)return result
  audit('CSV販売登録',result.count+'件')
 }else if(['sales','delivery','delete'].includes(path)){
  const old=d.sales.find(s=>s.id==x.id)
  ensure(user.role<=2&&(!old||isAdmin||path==='delivery'||old.owner===user.id),'権限がありません')
  ensure(old?old.version===x.version:!x.id&&path==='sales','再読み込みしてください')
  if(path==='delete'){
   ensure(isAdmin)
   d.sales.splice(d.sales.indexOf(old),1)
   audit('販売削除',old.number,old)
  }else{
   const sale=saveDemoSale(store,x,old,user)
   audit(path==='delivery'?'納品更新':old?'販売編集':'販売登録',sale.number,old,sale)
  }
 }else{
  ensure(isAdmin,'権限がありません')
  if(path==='logs')return store.logs
  ensure(Object.hasOwn(schemas,path)&&x.name?.trim())
  const rows=d[path],old=rows.find(r=>r.id==x.id)
  const row={...x,id:old?.id||Math.max(0,...rows.map(r=>r.id))+1}
  if('code' in row){
   row.code=row.code.trim()
   ensure(row.code&&!rows.some(r=>r!==old&&r.code===row.code),'コードを確認してください。重複は登録できません')
  }
  if(path==='users'&&row.id===user.id)ensure(row.active&&row.role===1,'自分の管理権限は変更できません')
  if(path==='stores')ensure(d.companies.some(c=>c.id==row.company),'会社を選択してください')
  if(path==='announcements'){
   ensure(!row.end||row.end>row.start,'公開期間を確認してください')
   row.authorName=old?.authorName||user.name
  }
  if(old)rows[rows.indexOf(old)]=row
  else rows.push(row)
  audit(menu[path]+(old?'変更':'登録'),row.name,old,row)
 }
 try{localStorage.setItem(demoKey,JSON.stringify(store))}
 catch{throw Error('保存できません。ブラウザの空き容量と保存設定を確認してください')}
 if(path==='login')sessionStorage.setItem(demoKey,user.id)
 if(path==='logout')sessionStorage.removeItem(demoKey)
 return result
}
