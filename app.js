'use strict'
const $=q=>document.querySelector(q),root=$('#root'),dlg=$('dialog')
const esc=v=>String(v??'').replace(/[&<>"']/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[a]))
const icon=n=>`<i data-lucide="${n}"></i>`
const btn=(a,t,i='',cl='',v='')=>`<button type="button" class="${cl}" data-a="${a}" data-v="${esc(v)}" aria-label="${esc(t||i)}">${i?icon(i):''}${esc(t)}</button>`
const opt=(v,t,s)=>`<option value="${esc(v)}" ${String(s)==String(v)?'selected':''}>${esc(t)}</option>`
const fmt=n=>Number(n).toLocaleString('ja-JP'),yen=n=>'¥'+fmt(n)
const brand=`<div class="brand"><svg width="40" height="40" viewBox="0 0 40 40"><rect width="40" height="40" rx="11" fill="#2563eb"/><path d="M8 29V11L20 24L32 11V29" fill="none" stroke="white" stroke-width="4" stroke-linejoin="round"/></svg><div>M-Link<small>Sales Management</small></div></div>`
const menu={home:'ダッシュボード',sales:'販売履歴',new:'新規販売登録',delivery:'納品管理',report:'売上集計',announcements:'最新情報',companies:'会社マスター',stores:'店舗マスター',products:'商品マスター',sales_categories:'販売区分マスター',sales_staff:'担当者マスター',users:'ユーザー管理',logs:'操作履歴',settings:'システム設定'}
const icons='layout-dashboard shopping-cart circle-plus truck chart-column bell building-2 store package tags contact users history settings'.split(' ')
const refs={company:'companies',store:'stores',product:'products',category:'sales_categories',staff:'sales_staff'}
const labels={company:'会社',store:'店舗',product:'商品',category:'販売区分',staff:'担当者',date:'販売日',due:'納品予定日',actual:'納品日',status:'納品状況',note:'備考',qty:'台数',cost:'仕入単価',price:'販売単価',done:'納品済累計',code:'コード',name:'名称',postal:'郵便番号',address:'住所',phone:'電話番号',contact:'担当者名',email:'メールアドレス',maker:'メーカー名',model:'型番',image:'商品画像URL（https）',dept:'所属部署',active:'使用状態',role:'権限',password:'パスワード',body:'本文',priority:'重要度',published:'公開状態',start:'公開開始',end:'公開終了'}
const roles=['','管理者','営業担当者','閲覧者']
const colors=['#d97706','#2563eb','#8755cf','#11986b','#64748b']
let db,page='home',month,admin,edit,dirty=false,busy=false,timer,filters={},pg=1,size=20,sort='',asc=true,hidden=new Set(),draft,logs=[],group='月別',basis='date',csvRows,raw,revision=0
function toast(t){clearTimeout(timer);let e=$('#toast');e.hidden=false;e.textContent=t;timer=setTimeout(()=>e.hidden=true,3800)}
function draw(){lucide.createIcons()}
function popup(t,h){dlg.innerHTML=`<div class="between"><h2>${esc(t)}</h2>${btn('close','','x','plain')}</div>${h}<p class="bad" id="error"></p>`;dlg.showModal();draw()}
function fail(e){if(dlg.open&&$('#error'))$('#error').textContent=e.message;else toast(e.message)}
function login(){
 sessionStorage.removeItem(demoKey);db=null;dirty=false;dlg.close()
 root.innerHTML=`<div class="login"><form id="login" class="card">${brand}<h2>営業・販売管理システム</h2><p>デモ版の利用者を選択してください。</p><label>利用者<select name="code">${demoAccounts()}</select></label><button class="primary">ログイン ${icon('arrow-right')}</button><small>変更はこのブラウザに保存されます。実際の顧客情報や販売データは入力しないでください。</small><button type="button" id="resetDemo" class="link">サンプルデータに戻す</button></form></div>`;draw()
}
async function refresh(){
 let ticket=++revision
 let data=await api('state')
 if(ticket!=revision)return
 db=data;month??=db.today.slice(0,7);admin=db.me.rights.includes('admin');edit=db.me.rights.includes('edit')
 if(page=='logs'&&admin)logs=await api('logs')
 render()
}
function go(k,x={},over=false){
 if(dirty&&!confirm('未保存の入力を破棄しますか？'))return
 dirty=false;dlg.close();hidden.clear();page=k;filters=over?{late:true}:{};pg=1;sort='';asc=true
 if(k=='new'||k=='delivery'&&x.id)draft=structuredClone(x.id||x.items?x:{date:db.today,status:db.statuses[0],items:[{qty:1,done:0}]})
 if(k=='new'&&!draft.id)draft.nonce=crypto.randomUUID()
 if(innerWidth<=1080)document.body.classList.remove('closed')
 window.scrollTo(0,0)
 if(k=='logs')return refresh()
 render()
}
const live=s=>s.status!=db.statuses[4],pending=s=>live(s)&&s.status!=db.statuses[3],late=s=>pending(s)&&s.due&&s.due<db.today
const badge=s=>`<span class="badge" style="color:${colors[db.statuses.indexOf(s)]};background:${colors[db.statuses.indexOf(s)]}15">${esc(s)}</span>`
const news=()=>db.announcements.filter(n=>n.visible).sort((a,b)=>b.start.localeCompare(a.start))
function render(){
 if(!db)return
 const nav=Object.keys(menu).map((k,i)=>i>5&&!admin||k=='new'&&!edit?'':(i==0?'<h4>メインメニュー</h4>':i==6?'<h4>マスター管理</h4>':i==11?'<h4>システム管理</h4>':'')+btn('go',menu[k],icons[i],page==k?'on':'',k)).join('')
 const title=page=='new'&&draft.id?'販売実績の編集':menu[page]
 const period=`<input aria-label="集計対象月" id="month" type="month" value="${month}">`
 root.innerHTML=`<aside>${brand}${nav}</aside><div class="cover" data-a="toggle"></div><main><header><div class="row">${btn('toggle','','panel-left','plain')}<span class="wide muted">${esc(db.settings[0].name)}　 /　 ${title}</span>${db.demo?'<span class="demo">デモ版</span>':''}</div><div class="row">${btn('go','','bell','plain '+(news().some(n=>!n.seen)?'bell':''),'announcements')}<span class="avatar">${esc(db.me.name[0])}</span><b class="wide">${esc(db.me.name)}<small>${roles[db.me.role]}</small></b>${btn('logout','','log-out','plain')}</div></header><section><div class="between"><h1>${title}</h1><div class="actions">${page=='home'?period:''}${['sales','home'].includes(page)&&edit?btn('go','新規販売登録','plus','primary','new'):''}</div></div><div id="content"></div></section></main>`
 content();draw()
}
function content(){
 $('#content').innerHTML=page=='home'?home():page=='new'?formSale(draft):['sales','delivery'].includes(page)?historyPage():page=='report'?report():page=='announcements'?feed(true):management()
 draw()
}
const sum=(rows,k)=>rows.reduce((a,i)=>a+i[k],0)
function total(rows){
 let amount=0,purchase=0,qty=0,remain=0
 for(let s of rows)for(let i of s.items){
 amount+=i.qty*i.price;purchase+=i.qty*i.cost;qty+=i.qty;if(live(s))remain+=i.qty-i.done}
 let profit=amount-purchase
 return {amount,purchase,profit,qty,remain,count:rows.length,margin:amount?(Math.sign(profit)*Number((BigInt(Math.abs(profit))*2000n+BigInt(amount))/(2n*BigInt(amount)))/10).toFixed(1):'0.0'}
}
function offset(m,n){let d=new Date(m+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,7)}
const change=(a,b)=>+b?((a-b)/Math.abs(b)*100).toFixed(1):null
function delta(a,b){
 const v=change(a,b)
 return v===null?'—':`<b class="${v<0?'bad':'good'}">${v>0?'↗ +':v<0?'↘ ':''}${v}%</b>`
}
function graph(data){
 let max=Math.max(...data.flatMap(d=>[Math.abs(d.amount),Math.abs(d.profit)]),1),unit=max>=100000?'万円':'円',scale=unit=='円'?1:10000
 let top=Math.ceil(max/scale/4)*4,neg=data.some(d=>d.profit<0),base=neg?125:220,h=base-20,w=600/data.length
 let y=v=>base-v/scale/top*h
 return `<div class="between"><small>（${unit}）</small><small><i class="dot" style="background:#367af1"></i>売上高　<i class="dot" style="background:#10b981"></i>粗利益額</small></div><div class="scroll"><svg class="plot" viewBox="0 0 670 257">${Array.from({length:5},(_,i)=>`<text x="52" y="${20+h*i/4+4}" text-anchor="end">${fmt(top*(4-i)/4)}</text><path stroke="#e4eaf1" stroke-dasharray="4 3" d="M60 ${20+h*i/4}h600"/>`).join('')}${data.map((d,i)=>`<rect x="${60+w*(i+.2)}" width="${w*.6}" y="${y(d.amount)}" height="${base-y(d.amount)}" fill="#367af1" rx="4"><title>${esc(d.name)}　${yen(d.amount)}</title></rect><text text-anchor="middle" x="${60+w*(i+.5)}" y="246">${esc(d.name.slice(0,Math.max(2,Math.floor(w/13))))}</text>`).join('')}<polyline fill="none" stroke="#10b981" stroke-width="3" points="${data.map((d,i)=>[60+w*(i+.5),y(d.profit)].join(',')).join(' ')}"/>${data.map((d,i)=>`<circle cx="${60+w*(i+.5)}" cy="${y(d.profit)}" r="4" fill="white" stroke="#10b981" stroke-width="2"><title>${yen(d.profit)}</title></circle>`).join('')}</svg></div>`
}
function grouped(rows,k){
 let g=new Map()
 function put(n,s){if(!g.has(n))g.set(n,[]);g.get(n).push(s)}
 for(let s of rows){
 if(k=='product'){for(let n of new Set(s.items.map(i=>i.productName)))put(n,{...s,items:s.items.filter(i=>i.productName==n)})}
 else put(s[k+'Name']||s[basis]?.slice(0,({'日別':10,'月別':7,'年別':4})[k]),s)}
 return [...g].map(([name,r])=>({name,...total(r)}))
}
function rank(rows,k,title){
 let field=k=='product'?'qty':'amount',a=grouped(rows,k).sort((x,y)=>y[field]-x[field]).slice(0,5)
 return `<div class="card"><h2>${title}</h2>${a.map((r,i)=>`<div class="row rank"><b>${i+1}</b>${esc(r.name)}<b>${field=='qty'?r.qty+'台':yen(r.amount)}</b></div><div class="bar"><div style="width:${100*r[field]/(a[0][field]||1)}%"></div></div>`).join('')||'該当なし'}</div>`
}
function home(){
 let all=db.sales.filter(live),by=m=>all.filter(s=>s.date.startsWith(m)),rows=by(month),prev=offset(month,-1),a=total(rows),b=total(by(prev))
 const outstanding=m=>total(db.sales.filter(s=>s.date.slice(0,7)<=m)).remain
 a.remain=outstanding(month)
 let lateCount=db.sales.filter(late).length,important=news().find(n=>n.priority=='重要'&&!n.seen)
 let cards=['amount','profit','margin','qty','count','remain'].map((k,i)=>{
 let c=['#2563eb','#059669','#8755cf','#0891b2','#4f63ce','#d97706'][i]
 return `<div class="card"><div class="row"><span class="tile" style="background:${c}12;color:${c}">${icon(['japanese-yen','trending-up','percent','package','clipboard-list','truck'][i])}</span>${['売上高','粗利益額','粗利率','販売台数','販売件数','未納品台数'][i]}</div><div class="metric ${a[k]<0?'bad':''}">${i<2?yen(a[k]):a[k]}<span>${['','','%','台','件','台'][i]}</span></div><small>${i==5?'対象月までの販売分':'前月比　'+delta(a[k],b[k])}</small></div>`}).join('')
 let set=db.sales.filter(s=>s.date.startsWith(month)),pos=0
 let legend='',stops=db.statuses.map((s,i)=>{let n=set.filter(r=>r.status==s).length,p=100*n/(set.length||1),start=pos;pos+=p;legend+=`<div class="between legend"><span><i class="dot" style="background:${colors[i]}"></i>${s}</span><b>${n} 件　<span class="muted">${p.toFixed(1)}%</span></b></div>`;return colors[i]+' '+start+'% '+pos+'%'}).join(',')
 return (important?btn('news','重要　'+important.name,'megaphone','alert notice',important.id):'')+(lateCount?btn('late','納品予定日を過ぎた案件が '+lateCount+' 件あります','triangle-alert','alert'):'')+`<div class="kpis">${cards}</div><div class="charts"><div class="card"><div class="between"><h2>売上高・粗利益推移</h2><small>直近12ヶ月</small></div>${graph(Array.from({length:12},(_,i)=>{let m=offset(month,i-11);return {name:Number(m.slice(-2))+'月',...total(by(m))}}))}</div><div class="card"><h2>納品ステータス</h2><div class="donut" style="background:conic-gradient(${set.length?stops:'#eee,#eee'})"><div><small>販売件数</small>${set.length}件</div></div>${legend}</div></div><div class="three">${rank(rows,'product','商品別販売台数 TOP 5')+rank(rows,'staff','担当者別売上 TOP 5')+rank(rows,'company','取引先別売上 TOP 5')}</div>${mini(rows.sort((a,b)=>b.date.localeCompare(a.date)),'直近の販売実績','sales')+mini(all.filter(s=>pending(s)&&s.due).sort((a,b)=>a.due.localeCompare(b.due)),'直近の納品予定','delivery')+feed(false)}`
}
function mini(rows,t,k){return `<div class="card"><div class="between"><h2>${t}</h2>${btn('go','一覧へ','arrow-right','link',k)}</div><div class="scroll"><table>${rows.slice(0,5).map(s=>`<tr><td>${btn('detail',s.number,'','link',s.id)}</td><td>${k=='sales'?s.date:s.due}</td><td>${esc(s.companyName)}</td><td>${esc(s.items[0].productName)}</td><td>${yen(s.amount)}</td><td>${badge(s.status)}</td></tr>`).join('')}</table></div></div>`}

function field(k,v='',type='text',req=false,title=labels[k],extra=''){
 let attrs=`name="${k}" ${req?'required':''} ${extra}`
 return `<label>${title}${req?' *':''}${Array.isArray(type)?`<select ${attrs}>${type.map(o=>Array.isArray(o)?opt(...o,v):opt(o,o,v)).join('')}</select>`:type=='textarea'?`<textarea ${attrs}>${esc(v)}</textarea>`:`<input type="${type}" value="${esc(v)}" ${attrs} ${type=='number'?'min="'+(k=='qty'?1:0)+'" step="1"':''}>`}</label>`
}
function choices(k,c,id){return db[refs[k]].filter(m=>m.id==id||m.active&&(k!='store'||m.company==c))}
const caption=m=>m.code+'　'+m.name
function combo(k,id,c='',suffix=''){
 let list=choices(k,c,id),v=list.find(m=>m.id==id)
 return field(k,v?caption(v):'','text',true,labels[k],`list="${k+suffix}" placeholder="入力して検索" autocomplete="off" data-ref="${k}"`)+`<datalist id="${k+suffix}">${list.map(m=>opt(caption(m),m.name)).join('')}</datalist>`
}
function refId(e){return db[refs[e.name]].find(m=>caption(m)==e.value)?.id}
function values(f){
 let o={}
 for(let e of f.querySelectorAll('input,select,textarea')){
 let k=e.name,v=e.value
 if(e.dataset.ref)v=refId(e)
 else if(e.type=='number'||k=='role')v=+v
 else if(k=='active'||k=='published')v=v=='true'
 o[k]=v
 }
 return o
}
function formSale(s,delivery=false){
 let basic=delivery?`<p>${esc(s.companyName)}　${esc(s.storeName)}</p>`:`<div class="card"><h2>基本情報</h2><div class="fields" id="basic">${field('date',s.date,'date',true)+combo('company',s.company)+'<div id="stores">'+combo('store',s.store,s.company)+'</div>'+combo('staff',s.staff)+combo('category',s.category)}</div></div>`
 return `<form id="sale" data-delivery="${delivery}">${basic}<div class="card"><div class="between"><h2>商品明細 <small>金額はすべて税抜です</small></h2>${delivery?'':btn('add','明細追加','plus')}</div><div id="lines">${s.items.map((i,n)=>line(i,n,delivery)).join('')}</div><div class="total" id="total">${totalsHtml(s.items)}</div></div><div class="card"><h2>納品情報</h2><div class="fields" id="shipping">${field('status',s.status,db.statuses,true)+field('due',s.due,'date')+field('actual',s.actual,'date')+(delivery?'':field('note',s.note,'textarea'))}</div><small>一部納品は各明細に納品済の累計台数を入力してください。納品完了では全台を計上します。一部納品と完了時は納品日が必須です。</small></div><div class="bottom">${btn(delivery?'close':'go','キャンセル','','','sales')}<button class="primary">${delivery?'納品状況を更新':'登録内容を確認'}</button></div></form>`
}
function line(i,n,delivery){
 return `<div class="fields line" data-id="${i.id||''}">${delivery?'<b>'+esc(i.productName)+'</b>':combo('product',i.product,'',n)}${['qty','cost','price','done'].map(k=>field(k,i[k]??(k=='done'?0:''),'number',true,labels[k],delivery&&k!='done'?'readonly':'')).join('')}${delivery?'':btn('remove','','trash-2','plain bad')}</div>`
}
const getItems=()=>[...document.querySelectorAll('.line')].map((el,n)=>({...($('#sale').dataset.delivery=='true'?draft.items[n]:{}),...values(el),id:+el.dataset.id||undefined}))
function totalsHtml(items){
 let t=total([{items:items.map(i=>({qty:i.qty||0,price:i.price||0,cost:i.cost||0}))}])
 return `<span>販売合計　${yen(t.amount)}</span><span>仕入合計　${yen(t.purchase)}</span><span class="${t.profit<0?'bad':''}">粗利益　${yen(t.profit)}</span><span>粗利率　${t.margin}%</span>`
}
let pendingSave
function details(s){
 return `<p>${s.date}　${esc(s.companyName)} / ${esc(s.storeName)}</p><p>${esc(s.categoryName)}　担当 ${esc(s.staffName)}</p><div class="scroll"><table><tr><th>商品</th><th>台数</th><th>仕入単価</th><th>販売単価</th><th>納品済</th><th>残数</th></tr>${s.items.map(i=>`<tr><td>${esc(i.productName)}</td><td>${i.qty}</td><td>${yen(i.cost)}</td><td>${yen(i.price)}</td><td>${i.done}</td><td>${live(s)?i.qty-i.done:0}</td></tr>`).join('')}</table></div>${totalsHtml(s.items)}<p>${badge(s.status)}　予定 ${s.due||'—'}　実績 ${s.actual||'—'}</p><pre>${esc(s.note)}</pre>${(s.history||[]).map(d=>`<small>${esc(d.time)}　${esc(d.name)}　${d.status}　予定 ${d.due}　実績 ${d.actual}　${d.changes.map(a=>esc(a[1])+' +'+a[2]+'台').join('、')}</small>`).join('')}`
}
function actions(s){return (edit?btn('deliver','納品','','link',s.id)+(admin||s.owner==db.me.id?btn('edit','編集','','link',s.id):'')+btn('copy','複製','','link',s.id):'')+(admin?btn('delete','削除','','plain bad',s.id):'')}
function filterBox(){
 return `<div class="card"><div class="fields" id="filters">${field('q',filters.q,'search',false,'キーワード')+field('from',filters.from,'date',false,'販売開始日')+field('to',filters.to,'date',false,'販売終了日')+Object.keys(refs).map(k=>field(k,filters[k],[['','すべて'],...db[refs[k]].map(m=>[m.id,m.name])])).join('')+field('status',filters.status,[['','すべて'],...db.statuses])}</div><div class="actions">${btn('reset',filters.late?'期限超過の絞込を解除':'リセット','rotate-ccw')+btn('cols','表示列','columns-3')+btn('export','CSV出力','download')+(edit&&page=='sales'?btn('import','CSV取込','upload'):'')}</div></div><div id="result">${results()}</div>`
}
function historyPage(){return filterBox()}
let headings=[]
function tableHtml(headers,rows,ops=[],paged=false){
 headings=headers
 let cols=headers.map((_,i)=>i).filter(i=>!paged||!hidden.has(i))
 if(paged&&sort!==''){
 let order=rows.map((r,i)=>i).sort((i,j)=>String(rows[i][sort]).replaceAll(',','').localeCompare(String(rows[j][sort]).replaceAll(',',''),'ja',{numeric:true})*(asc?1:-1))
 rows=order.map(i=>rows[i]);ops=order.map(i=>ops[i])
 }
 csvRows=[headers,...rows]
 let end=Math.max(1,Math.ceil(rows.length/size))
 pg=Math.min(pg,end)
 let start=paged?(pg-1)*size:0
 return `<div class="scroll"><table><thead><tr>${cols.map(i=>'<th>'+(paged?btn('sort',headers[i]+(i===sort?asc?' ↑':' ↓':''),'','plain',i):esc(headers[i]))+'</th>').join('')}${ops.length?'<th>操作</th>':''}</tr></thead><tbody>${rows.slice(start,paged?start+size:undefined).map((row,j)=>'<tr>'+cols.map(i=>`<td class="${i==0?'sticky':''}">${headers[i]=='納品状況'?badge(row[i]):esc(row[i])}</td>`).join('')+(ops.length?'<td>'+ops[j+start]+'</td>':'')+'</tr>').join('')}</tbody></table>${rows.length?'':'該当するデータがありません'}</div>${paged?`<div class="bottom">全 ${rows.length} 件<select id="size">${[10,20,50,100].map(n=>opt(n,n+'件',size)).join('')}</select>${btn('prev','','chevron-left')} ${pg} / ${end} ${btn('next','','chevron-right')}</div>`:''}`
}
function results(){
 let f=filters,rows=[],ops=[],set=[]
 for(let s of [...db.sales].reverse()){
 if(f.late&&!late(s)||f.from&&s.date<f.from||f.to&&s.date>f.to||['company','store','category','staff','status'].some(k=>f[k]&&s[k]!=f[k]))continue
 let items=s.items.filter(i=>(!f.product||f.product==i.product)&&(!f.q||[s.number,s.companyName,s.storeName,i.productName,s.staffName,s.note,s.categoryName].join(' ').toLowerCase().includes(f.q.toLowerCase())))
 if(!items.length)continue
 set.push({...s,items})
 for(let i of items){
 let t=total([{items:[i]}])
 rows.push([s.number,s.date,s.companyName,s.storeName,i.productName,s.status,s.due,(late(s)?'⚠ 期限超過':''),i.qty,i.done,t.remain*(live(s)?1:0),s.actual,s.categoryName,fmt(i.cost),fmt(i.price),fmt(t.amount),fmt(t.profit),t.margin+'%',s.staffName,s.note])
 ops.push(btn('detail','詳細','file-text','link',s.id)+(edit?btn('deliver','納品','truck','link',s.id):''))
 }}
 let t=total(set.filter(live))
 let headers='販売管理番号 販売日 会社名 店舗名 商品名 納品状況 納品予定日 警告 台数 納品済 未納品 納品日 販売区分 仕入単価 販売単価 販売合計額 粗利益額 粗利率 担当者 備考'.split(' ')
 let summary='売上合計 '+yen(t.amount)+'　粗利益 '+yen(t.profit)+'　'+t.qty+'台'
 if(page=='delivery'){
   const order=[0,6,7,5,10,9,8,3,4,2,11,18,1,19]
   summary='未納品 '+t.remain+' 台　納品済 '+(t.qty-t.remain)+' 台'
   headers=order.map(i=>headers[i])
   rows=rows.map(r=>order.map(i=>r[i]))
 }
 return `<div class="card"><div class="between"><b>${summary}</b><small>税抜・キャンセル除外 ／ 明細単位</small></div>${tableHtml(headers,rows,ops,true)}</div>`
}
function report(){
 const by=m=>db.sales.filter(s=>live(s)&&s[basis]&&s[basis].startsWith(m))
 let temporal=['月別','日別','年別'].includes(group)
 let data=grouped(by(group=='月別'||group=='年別'?'':month),group).sort((a,b)=>temporal?a.name.localeCompare(b.name):b.amount-a.amount)
 function compare(d,n){
 let m=group=='月別'?d.name:group=='年別'?d.name+'-12':month
 let target=offset(m,n)
 if(group=='年別')return delta(total(by(m)).amount,total(by(target)).amount)
 if(group=='日別')return delta(d.amount,total(by(target+d.name.slice(7))).amount)
 return delta(d.amount,group=='月別'?total(by(target)).amount:grouped(by(target),group).find(x=>x.name==d.name)?.amount)
 }
 return `<div class="card"><div class="fields">${field('group',group,['日別','月別','年別',...Object.keys(refs).map(k=>[k,labels[k]+'別'])],false,'集計単位')+field('basis',basis,[['date','販売日'],['actual','納品日']],false,'集計基準')+(['月別','年別'].includes(group)?'':field('period',month,'month',false,'対象月'))}</div><small>税抜・キャンセル除外。納品日基準は最新の実績日に取引全額を計上します。年別の比較は各年12月基準です。</small></div><div class="card"><h2>売上高・粗利益額 ${data.length>12?'（12件表示）':''}</h2><div style="max-width:900px;margin:auto">${data.length?graph(temporal?data.slice(-12):data.slice(0,12)):'該当なし'}</div></div><div class="card"><div class="between"><h2>集計結果</h2>${btn('export','CSV出力','download')}</div>${tableHtml('集計対象 販売件数 販売台数 売上高 仕入原価 粗利益額 粗利率 前月比 前年同月比'.split(' '),data.map(d=>[d.name,d.count,d.qty,fmt(d.amount),fmt(d.purchase),fmt(d.profit),d.margin+'%',...[compare(d,-1),compare(d,-12)].map(v=>v.replace(/<[^>]*>/g,''))]))}</div>`
}

const schemas={companies:'code name postal address phone contact email note active',stores:'code company name postal address phone note active',products:'code name category maker model cost price image note active',sales_categories:'code name active',sales_staff:'code name dept email active',users:'code name role active',settings:'name',announcements:'name body category priority start end published'}
function titleOf(k){return page=='announcements'&&k=='name'?'タイトル':k=='category'?'カテゴリ':page=='settings'?'組織名':page=='products'&&['cost','price'].includes(k)?'参考'+labels[k]:labels[k]}
function feed(full){
 let list=full&&admin?[...db.announcements].reverse():news()
 return `<div class="card"><div class="between"><h2>お知らせ</h2>${full?admin?btn('manage','新規掲載','plus','primary'):'':btn('go','一覧へ','arrow-right','link','announcements')}</div>${list.map(n=>`<div class="row feed"><small>${esc(n.start.slice(0,10))}　${esc(n.category)}</small><b class="bad">${n.visible?n.seen?'':'● 未読':'非公開'}</b>${esc(n.priority)}${btn('news',n.name,'','link',n.id)}${full&&admin?btn('manage','編集','','',n.id):''}</div>`).join('')}</div>`
}
function management(){
 if(!admin)return ''
 if(page=='settings')return `<div class="card"><h2>${esc(db.settings[0].name)}</h2>日本語 ／ JPY ／ Asia/Tokyo　${btn('manage','組織名を編集','pencil','',1)}</div>`
 if(page=='logs')return `<div class="card"><h2>直近500件</h2>${tableHtml(['日時','操作者','操作','対象','IP'],logs.map(l=>[l.time,l.name,l.action,l.target,l.ip]),logs.map(l=>btn('audit','詳細','','link',l.id)),true)}</div>`
 return `<div class="card"><div class="actions"><input type="search" id="find" placeholder="キーワード検索" value="${esc(filters.q)}">${btn('manage','新規登録','plus','primary')+(page=='users'?'':btn('export','CSV出力','download'))}</div><div id="result">${masterRows()}</div></div>`
}
function masterRows(){
 let keys=schemas[page].split(' ').filter(k=>k!='password')
 let rows=db[page].filter(m=>Object.values(m).join(' ').toLowerCase().includes((filters.q||'').toLowerCase()))
 return tableHtml(keys.map(titleOf),rows.map(m=>keys.map(k=>k=='company'?db.companies.find(c=>c.id==m.company)?.name:k=='role'?roles[m.role]:k=='active'?m.active?'有効':'無効':m[k])),rows.map(m=>btn('manage','編集','','link',m.id)),true)
}
function manage(id){
 let m=db[page].find(x=>x.id==id)||{active:true,role:3,published:false,priority:'通常'}
 let types={active:[[true,'有効'],[false,'無効']],published:[[true,'公開'],[false,'下書き']],priority:['通常','重要'],start:'datetime-local',end:'datetime-local',role:roles.slice(1).map((r,i)=>[i+1,r]),note:'textarea',body:'textarea',cost:'number',price:'number',password:'password',email:'email',image:'url'}
 popup(menu[page]+(id?'の編集':'の登録'),`<form id="master" data-id="${id}"><div class="fields">${schemas[page].split(' ').map(k=>k=='company'?combo(k,m[k]):field(k,m[k],types[k]||'text',['name','code','start','cost','price','body'].includes(k)||k=='password'&&!id,titleOf(k)+(k=='password'?'（12文字以上）':''),k=='image'?'pattern="https://.+"':'')).join('')}</div>${m.image?.startsWith('https://')?`<img width="120" referrerpolicy="no-referrer" src="${esc(m.image)}">`:''}<div class="bottom"><button class="primary">保存</button></div></form>`)
}
async function download(rows,name){
 await api('export',{target:name})
 let data=rows.map(row=>row.map(v=>'"'+String(v??'').replace(/^(\s*[=+@-]|[\t\r\n])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n')
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+data],{type:'text/csv;charset=utf-8'}));a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
async function saved(path,x,message='保存しました'){
 await api(path,x);dirty=false;dlg.close()
 if(path=='sales'){page='sales';filters={};pg=1;sort=''}
 await refresh();toast(message)
}
async function run(fn){
 if(busy)return
 busy=true;try{await fn()}catch(e){fail(e)}finally{busy=false}
}
document.addEventListener('submit',e=>{
 e.preventDefault()
 let f=e.target
 run(async()=>{
 if(f.id=='login'){await api('login',values(f));page='home';filters={};await refresh();return}
 if(f.id=='master'){await saved(page,{...values(f),id:+f.dataset.id});return}
 let x={...draft,...values($('#shipping')),items:getItems()}
 if(f.dataset.delivery=='true'){await saved('delivery',x);return}
 Object.assign(x,values($('#basic')))
 for(let [k,t] of Object.entries(refs)){
 for(let obj of k=='product'?x.items:[x]){
 let m=db[t].find(m=>m.id==obj[k])
 if(!m)throw Error('マスター候補から選択してください')
 let old=k=='product'?draft.items.find(i=>i.id&&i.id==obj.id):draft
 obj[k+'Name']=old?.id&&old[k]==obj[k]?old[k+'Name']:m.name
 }}
 x.items.forEach(i=>i.done=x.status==db.statuses[3]?i.qty:x.status==db.statuses[2]?i.done:0)
 pendingSave=x;popup('販売内容の確認',details({...x,history:[]})+'<div class="bottom">'+btn('close','戻る')+btn('commit','確定して保存','check','primary')+'</div>')
 })
})
function updateResult(){
 if(!$('#result'))return content()
 $('#result').innerHTML=['sales','delivery'].includes(page)?results():masterRows();draw()
}
document.addEventListener('input',e=>{
 let t=e.target
 if(t.closest('#master'))dirty=true
 if(t.closest('#sale')){
 dirty=true
 if(t.name=='company')$('#stores').innerHTML=combo('store',null,refId(t))
 if(t.name=='product'){
 let m=db.products.find(p=>p.id==refId(t))
 if(m)for(let k of ['cost','price'])t.closest('.line').querySelector('[name='+k+']').value=m[k]
 }
 $('#total').innerHTML=totalsHtml(getItems())
 }
 if(t.closest('#filters')||t.id=='find'){filters[t.name||'q']=t.value;pg=1;updateResult()}
})
document.addEventListener('change',e=>{
 let t=e.target
 if((t.id=='month'||t.name=='period')&&/^\d{4}-\d\d$/.test(t.value)){month=t.value;content()}
 if(t.name=='group'){group=t.value;content()}
 if(t.name=='basis'){basis=t.value;content()}
 if(t.id=='size'){size=+t.value;pg=1;updateResult()}
 if(t.dataset.col){let k=+t.dataset.col;t.checked?hidden.delete(k):hidden.add(k);updateResult()}
 if(t.id=='file'&&t.files.length)run(async()=>{
 let f=t.files[0]
 $('#preview').innerHTML=''
 if(!/\.csv$/i.test(f.name)||f.size>300000)throw Error('300KB以内のCSVを選択してください')
 raw=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())
 let d=await api('preview',{csv:raw})
 $('#preview').innerHTML=`<pre class="bad">${esc(d.errors.join('\n'))}</pre><p>有効 ${d.count} 件</p><div class="scroll"><table>${d.lines.map(l=>'<tr>'+l.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')}</table></div>${d.errors.length?'':btn('upload','取込を確定','check','primary')}`;draw()
 })
})
document.addEventListener('click',e=>{
 let b=e.target.closest('[data-a]');if(!b)return
 let {a,v}=b.dataset,id=+v,s=db?.sales.find(x=>x.id==id)
 run(async()=>{
 switch(a){
 case 'toggle':document.body.classList.toggle('closed');break
 case 'go':return go(v)
 case 'late':return go('delivery',{},true)
 case 'close':if(dirty&&page!='new'&&!confirm('入力を破棄しますか？'))return;dlg.close();if(page!='new')dirty=false;break
 case 'logout':if(dirty&&!confirm('入力を破棄してログアウトしますか？'))return;await api('logout',{});login();break
 case 'manage':manage(id);break
 case 'edit':return go('new',s)
 case 'copy':return go('new',{...s,id:undefined,date:db.today,due:'',actual:'',status:db.statuses[0],items:s.items.map(i=>({...i,id:undefined,done:0}))})
 case 'delete':if(confirm(s.number+' を削除しますか？'))await saved('delete',{id,version:s.version},'削除しました');break
 case 'detail':popup(s.number,details(s)+'<div class="bottom">'+actions(s)+'</div>');break
 case 'deliver':draft=structuredClone(s);popup(s.number+'　納品更新',formSale(s,true));break
 case 'add':$('#lines').insertAdjacentHTML('beforeend',line({qty:1},Date.now(),false));dirty=true;draw();break
 case 'remove':if(getItems().length>1){b.closest('.line').remove();$('#total').innerHTML=totalsHtml(getItems());dirty=true}break
 case 'commit':await saved('sales',pendingSave,'販売実績を保存しました');break
 case 'reset':return go(page)
 case 'sort':asc=sort==id?!asc:true;sort=id;updateResult();break
 case 'prev':pg=Math.max(1,pg-1);updateResult();break
 case 'next':pg++;updateResult();break
 case 'cols':popup('表示列','<div class="fields">'+headings.map((h,i)=>`<label><input type="checkbox" data-col="${i}" ${hidden.has(i)?'':'checked'}>${h}</label>`).join('')+'</div>');break
 case 'export':await download(csvRows,page=='delivery'?'販売履歴':menu[page]);break
 case 'import':popup('販売実績の取込',`<p>UTF-8形式・1行1取引、最大500件 / 300KB。全行正常時に一括登録します。</p>${btn('template','テンプレート','download')}<input type="file" accept=".csv" id="file"><div id="preview"></div>`);break
 case 'template':await download(['販売日,会社コード,店舗コード,商品コード,区分コード,担当者コード,台数,仕入単価,販売単価'.split(',')],'テンプレート');break
 case 'upload':{let d=await api('import',{csv:raw});if(d.errors.length)throw Error(d.errors.join(' '));dlg.close();await refresh();toast(d.count+'件取り込みました');break}
 case 'news':{let n=db.announcements.find(n=>n.id==id);if(n.visible&&!n.seen){await api('read',{id});n.seen=true;content()}popup(n.name,`<small>${esc(n.start)}　${esc(n.authorName)}</small><pre>${esc(n.body)}</pre>`);break}
 case 'audit':popup('変更履歴','<pre>'+esc(JSON.stringify(logs.find(l=>l.id==id),null,2))+'</pre>');break
 }
 })
})
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}}
dlg.addEventListener('cancel',e=>{if(dirty&&page!='new'&&!confirm('入力を破棄しますか？'))e.preventDefault();else if(page!='new')dirty=false})
setInterval(async()=>{
 if(!db||busy||dirty||dlg.open||page=='new'||document.hidden||document.activeElement.matches('input,select,textarea'))return
 let rev=revision
 try{let fresh=await api('state');if(db&&rev==revision&&!busy&&!dirty&&!dlg.open&&page!='new'&&JSON.stringify(fresh)!=JSON.stringify(db)){db=fresh;render()}}catch(e){fail(e)}
},10000)
if(sessionStorage.getItem(demoKey))refresh().catch(e=>{if(db)fail(e);else login()});else login()

