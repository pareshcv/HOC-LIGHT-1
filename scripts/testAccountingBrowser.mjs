// Optional browser acceptance runner. Install Playwright or set HOC_PLAYWRIGHT_MODULE.
const { chromium } = await import(process.env.HOC_PLAYWRIGHT_MODULE || 'playwright');
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../dist/', import.meta.url));
const server=http.createServer((req,res)=>{const file=path.join(root,decodeURIComponent(new URL(req.url,'http://localhost').pathname)==='/'?'index.html':decodeURIComponent(new URL(req.url,'http://localhost').pathname));try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.statusCode=404;res.end();}});
await new Promise(resolve=>server.listen(4173,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.HOC_CHROMIUM_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
const user={id:'test-accounts',name:'Test Accounts',memberId:'9999999999',mobile:'9999999999',role:'ACCOUNTING',status:'active'};
const editedLine='213 12w bk G.bk 3k';
const longLine='Finish 213 12W BK G.BK 4K Extra long custom reflector and driver specification for a single unbroken order line';
const items=[{id:'ready',modelNumber:'TEST-LED',productName:'Test LED',quantity:1,readyStockQty:1,issuedQuantity:0,quotedPrice:99},{id:'made',modelNumber:'',variant:editedLine,wattage:'12W',cct:'4K',quantity:5,readyStockQty:0,issuedQuantity:5,quotedPrice:75}];
const order={id:'test-jv',masterOrderId:'TEST-JV',customerShopName:'Test Shop',customerName:'Test Person',factoryDivision:'PRODUCTION_LINE',orderStatus:'processing',factoryStage:'qc_inspection',stockJournalStatus:'PENDING',materialStatus:'FULL_ISSUED',materialIssuedQty:5,createdAt:new Date().toISOString(),items};
const history=Array.from({length:24},(_,i)=>({...order,id:'history-'+i,masterOrderId:'HISTORY-'+i,customerShopName:'Test History Shop '+i,stockJournalStatus:'POSTED',factoryStage:'completed',orderStatus:'completed',invoiceNumber:'INV-'+i,invoiceAmount:1000+i,billingStatus:'BILLING_COMPLETED',invoiceDate:new Date().toISOString()}));
const pi={...order,id:'test-pi',masterOrderId:'TEST-PI',stockJournalStatus:'NOT_APPLICABLE',factoryStage:'new_order',piRequired:true,piStatus:'PI_PENDING'};
const orders=[order,pi,...history];
const historyOrder={...order,id:'history-audit',masterOrderId:'HISTORY-AUDIT',customerMobile:'9999999999',date:'22/10/2026',time:'08:00 pm',items:[{id:'h1',modelNumber:'HOC-DIRECT',productName:'214 12W WH 3in1',variant:'Finish 214 12W WH 3in1',quantity:1,readyStockQty:1,issuedQuantity:0},{id:'h2',modelNumber:'HOC-DIRECT',productName:'205 3W BK 3K',variant:longLine,quantity:5,issuedQuantity:5},{...items[1],id:'h3'}],orderAuditTrail:[{id:'event-1',stage:'MATERIAL_ISSUED',title:'Material Issued',description:'Material issuance recorded.',timestamp:'2026-10-22T20:30:10Z',formattedDate:'Label must not hide time',actorName:'Full Staff Member Name For Audit',actorRole:'PRODUCTION_TEAM',actorDepartment:'Production Line'},{id:'event-legacy',stage:'LEGACY',title:'Legacy Record',description:'Historical record with missing timestamp.',timestamp:'',formattedDate:'Billing Completed',actorName:'Historical Staff',actorRole:'ACCOUNTING'}]};

const enquiries=Array.from({length:4},(_,i)=>({id:'enquiry-'+i,customerShopName:'Test Wholesale Shop '+i,customerName:'Test Customer',customerPhone:'9999999999',city:'Surat',status:'converted',createdAt:new Date().toISOString(),source:'Custom Order (B2B Member)',inquiryItems:Array.from({length:24},(_,j)=>({id:`enquiry-${i}-item-${j}`,modelNumber:'CHIP-'+j,description:'Long technical specification '.repeat(5),quantity:j+1,unitPrice:100,totalPrice:100*(j+1)}))}));

async function fixture(context,admin=false){
 await context.addInitScript(({user,admin})=>{localStorage.setItem('hoc_member_user',JSON.stringify(admin?{...user,role:'MAIN_ADMIN'}:user));localStorage.setItem('hoc_member_role',admin?'MAIN_ADMIN':'ACCOUNTING');localStorage.setItem('hoc_member_token','local-test');if(admin){localStorage.setItem('hoc_admin_token','local-admin');localStorage.setItem('hoc_admin_user',JSON.stringify({name:'Test Admin',role:'MAIN_ADMIN'}));}}, {user,admin});
 await context.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!=='http://127.0.0.1:4173')return route.abort();if(!u.pathname.startsWith('/api/'))return route.continue();let data={};
 if(u.pathname==='/api/admin/quick-controls')data={staff:{totalStaff:1,activeStaff:1,inactiveStaff:0},loginLockUntil:0};else if(u.pathname==='/api/orders')data=orders;else if(u.pathname.startsWith('/api/orders/'))data=u.pathname.endsWith('/history-audit') ? historyOrder : orders.find(o=>u.pathname.endsWith(o.id))||{};
 else if(u.pathname==='/api/auth/validate-session')data={valid:true};
 else if(/notifications/.test(u.pathname))data={notifications:[],unreadCount:0};
 else if(u.pathname==='/api/enquiries'||u.pathname==='/api/crm/enquiries')data=enquiries;
 else if(/products|categories|inquiry-pis|stock-jv-history|members/.test(u.pathname))data=[];
 else if(u.pathname==='/api/settings')data={};
 else if(u.pathname==='/api/auth/login-window')data={open:true,allowed:true};
 await route.fulfill({json:data});});
}
async function swipe(page,loc,dx,dy){await loc.scrollIntoViewIfNeeded();const box=await loc.boundingBox();let x=Math.min(box.x+box.width/2,350),y=Math.max(150,Math.min(box.y+box.height/2,650));const cdp=await page.context().newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=12;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/12,y:y+dy*i/12}]});await page.waitForTimeout(25);}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(350);await cdp.detach();}
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});await fixture(context);const page=await context.newPage();page.on('pageerror',e=>{throw e;});await page.goto('http://127.0.0.1:4173/#accounting-dashboard');await page.getByRole('button',{name:/3\. Stock Journal Pending/}).waitFor();
 assert.equal(await page.getByRole('button',{name:/9\. Factory|10\. Profile/}).count(),0);
 await page.getByRole('button',{name:/3\. Stock Journal Pending/}).click();
 const jvCard=page.getByRole('article',{name:'Stock journal pending order TEST-JV',exact:true});
 assert(await jvCard.evaluate(el=>{const s=getComputedStyle(el);return s.borderTopColor==='rgb(0, 0, 0)' && parseFloat(s.borderTopWidth)>=2;}));
 assert(await jvCard.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 console.log('PASS JV pending entry has a separate black outline and fits mobile width');
 await page.getByRole('button',{name:'Post Stock Journal (JV)',exact:true}).click();
 assert.equal(await page.getByText('Approved PI Rate',{exact:false}).count(),0);assert.equal(await page.getByText('No verified current approval recorded',{exact:false}).count(),0);assert.equal(await page.getByText('₹99',{exact:true}).count(),1);
 assert.equal(await page.getByText(editedLine,{exact:true}).count(),1);
 const jvRows=page.locator('form table tbody tr');
 assert.equal(await jvRows.nth(0).locator('td').nth(6).innerText(),'1 pcs');
 assert.equal(await jvRows.nth(0).locator('td').nth(7).innerText(),'0 pcs');
 assert.equal(await jvRows.nth(0).locator('td').nth(8).innerText(),'1 pcs');
 assert.equal(await jvRows.nth(1).locator('td').nth(7).innerText(),'5 pcs');
 assert.equal(await page.locator('form table tfoot td').last().innerText(),'6 pcs');
 console.log('PASS screenshot quantities in JV: finished row 1+0=1; issued row 0+5=5; bill total 6');
 await page.screenshot({path:'/tmp/hoc-fixed-jv-mobile.png'});
 const jvMatrix=page.locator('form .overflow-auto').first();await swipe(page,jvMatrix,-200,0);assert((await jvMatrix.evaluate(el=>el.scrollLeft))>0);
 await page.getByRole('button',{name:'Cancel',exact:true}).click();await page.getByRole('button',{name:/4\. Billing Pending/}).click();await page.getByRole('button',{name:'View Matrix & Add Invoice',exact:true}).click();assert.equal(await page.getByText(editedLine,{exact:true}).count(),1);assert.equal(await page.getByText('Approved PI Rate',{exact:false}).count(),0);assert.equal(await page.getByText('₹99',{exact:true}).count(),1);assert.equal(await page.locator('form table tbody tr').first().locator('td').nth(5).innerText(),'1 pcs');assert.equal(await page.locator('form table tbody tr').first().locator('td').nth(6).innerText(),'0 pcs');assert.equal(await page.locator('form table tbody tr').first().locator('td').nth(7).innerText(),'1 pcs');assert.equal(await page.locator('form table tfoot td').last().innerText(),'6 pcs');console.log('PASS same quantities in Billing: ready 1, issued 5, deliverable 6');await page.screenshot({path:'/tmp/hoc-fixed-billing-mobile.png'});await page.getByRole('button',{name:'Cancel',exact:true}).click();
 await page.getByRole('button',{name:/7\. Billing Detail History/}).click();const table=page.locator('table').first();await table.scrollIntoViewIfNeeded();const track=table.locator('xpath=../..');await swipe(page,track,-220,0);assert((await track.evaluate(el=>el.scrollLeft))>0);const before=await page.evaluate(()=>window.scrollY);await swipe(page,track,0,-200);const after=await page.evaluate(()=>window.scrollY);assert(after>before,`History swipe must move page: ${before} -> ${after}`);await page.screenshot({path:'/tmp/hoc-fixed-history-mobile.png'});
 console.log('PASS mobile: JV/Billing retain quoted prices, omit PI columns/notices; table horizontal swipe and vertical page scroll',before,'->',after);
 await page.getByRole('button',{name:/2\. Order PI Pending/}).click();await page.getByRole('button',{name:/Create.*PI|Upload.*PI|Generate.*PI/}).first().click();assert.equal(await page.getByText('PI Unit Rate (₹)',{exact:true}).count(),0);console.log('PASS document-only PI editor has no manual line rates');await context.close();
 const desktop=await browser.newContext({viewport:{width:1440,height:1000}});await fixture(desktop);const dp=await desktop.newPage();await dp.goto('http://127.0.0.1:4173/#accounting-dashboard');await dp.getByRole('button',{name:/3\. Stock Journal Pending/}).waitFor();assert.equal(await dp.getByRole('button',{name:/^Factory Running Orders \(Read-Only\)/}).count(),1);assert.equal(await dp.getByRole('button',{name:'Profile Management & Password',exact:true}).count(),1);assert.equal(await dp.getByRole('button',{name:/9\. Factory|10\. Profile/}).count(),0);await dp.getByRole('button',{name:/^Factory Running Orders \(Read-Only\)/}).click();await dp.getByRole('button',{name:'Profile Management & Password',exact:true}).click();console.log('PASS desktop sidebar: running orders and profile accessible independently from eight pipeline stages');await desktop.close();
 const originalItems=order.items;
 order.items=[...items,...Array.from({length:30},(_,i)=>({id:'extra-'+i,modelNumber:'EXTRA-'+i,quantity:1,readyStockQty:1,issuedQuantity:0,quotedPrice:10}))];
 const nested=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await fixture(nested);const np=await nested.newPage();await np.goto('http://127.0.0.1:4173/#accounting-dashboard');await np.getByRole('button',{name:/3\. Stock Journal Pending/}).click();await np.getByRole('button',{name:'Post Stock Journal (JV)',exact:true}).click();
 const inner=np.locator('form .overflow-auto').first();await swipe(np,inner,0,-140);const innerY=await inner.evaluate(el=>el.scrollTop);assert(innerY>0);
 await inner.evaluate(el=>el.scrollTop=el.scrollHeight);const parent=np.locator('form > .overflow-y-auto').first();const py=await parent.evaluate(el=>el.scrollTop);await swipe(np,inner,0,-140);const py2=await parent.evaluate(el=>el.scrollTop);assert(py2>py,`Nested table must chain at bottom: ${py} -> ${py2}`);
 console.log('PASS nested matrix: inner vertical scroll and bottom-edge chaining to modal',innerY,py,'->',py2);await nested.close();order.items=originalItems;
 const admin=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await fixture(admin,true);const ap=await admin.newPage();ap.on('pageerror',e=>{throw e;});await ap.goto('http://127.0.0.1:4173/#admin');await ap.locator('#admin-nav-accounting_hub').waitFor({state:'attached'});assert.equal(await ap.locator('#admin-nav-accounting_running').count(),0);await ap.getByRole('button',{name:'Toggle Navigation Menu',exact:true}).click();await ap.locator('#admin-nav-accounting_hub').click();await ap.getByRole('button',{name:/7\. Billing Detail History/}).waitFor();console.log('PASS Admin redundant running-orders menu removed; Accounting Hub remains accessible');
 await ap.getByRole('button',{name:/7\. Billing Detail History/}).click();
 const at=ap.locator('table').first();await at.scrollIntoViewIfNeeded();const ax=at.locator('xpath=../..');
 await swipe(ap,ax,-200,0);assert(await ax.evaluate(el=>el.scrollLeft)>0);
 const scrollPane=ap.locator('#admin-layout > main');const sy=await scrollPane.evaluate(el=>el.scrollTop);
 await swipe(ap,ax,0,-200);const ey=await scrollPane.evaluate(el=>el.scrollTop);assert(ey>sy,`Admin parent scrolling ${sy} -> ${ey}`);
 console.log('PASS embedded Admin billing history horizontal swipe and vertical parent scroll',sy,'->',ey);


 await ap.getByRole('button',{name:'Toggle Navigation Menu',exact:true}).click();await ap.locator('#admin-nav-production_manager_pipeline').click();
 await ap.getByRole('button',{name:'All Orders',exact:false}).first().click();
 await ap.getByText(editedLine,{exact:true}).first().waitFor();
 assert(await ap.getByText(editedLine,{exact:true}).count()>0);
 console.log('PASS Production matrices render the exact same edited line as JV and Billing');
 await ap.getByRole('button',{name:'Toggle Navigation Menu',exact:true}).click();await ap.locator('#admin-nav-enquiries').click();
 await ap.locator('[aria-label="WhatsApp enquiry enquiry-0"]').waitFor();
 for(const width of [360,390,768,1440]) {
   await ap.setViewportSize({width,height:844});
   assert(await ap.locator('#admin-layout > main').evaluate(el=>el.scrollWidth<=el.clientWidth+1),`Admin pane overflow at ${width}`);
   for(const card of await ap.locator('[aria-label^="WhatsApp enquiry "]').all()) {
     assert(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1),`Card overflow at ${width}`);
     const scroller=card.locator('.overflow-auto');
     const bounds=await scroller.evaluate(el=>{const s=el.getBoundingClientRect();const c=el.closest('[aria-label^="WhatsApp enquiry "]').getBoundingClientRect();return {left:s.left,right:s.right,cardLeft:c.left,cardRight:c.right};});
     assert(bounds.left>=bounds.cardLeft && bounds.right<=bounds.cardRight+1,`Matrix escaped card at ${width}`);
   }
 }
 await ap.setViewportSize({width:390,height:844});
 const enquiryScroll=ap.locator('[aria-label^="WhatsApp enquiry "] .overflow-auto').first();
 await swipe(ap,enquiryScroll,-200,0);assert(await enquiryScroll.evaluate(el=>el.scrollLeft)>0);
 await swipe(ap,enquiryScroll,0,-140);assert(await enquiryScroll.evaluate(el=>el.scrollTop)>0);
 await enquiryScroll.evaluate(el=>el.scrollTop=el.scrollHeight);const eqBefore=await scrollPane.evaluate(el=>el.scrollTop);
 await swipe(ap,enquiryScroll,0,-140);const eqAfter=await scrollPane.evaluate(el=>el.scrollTop);assert(eqAfter>eqBefore,`Enquiry scroll must chain to Admin page: ${eqBefore}->${eqAfter}`);
 await ap.screenshot({path:'/tmp/hoc-fixed-enquiries-mobile.png'});
 console.log('PASS WhatsApp enquiries: 360/390/768/1440 widths contained; horizontal and internal vertical swipes; bottom handoff to page');

 await ap.goto('http://127.0.0.1:4173/#order-detail/history-audit');

 await ap.getByRole('columnheader',{name:'Configuration / CCT',exact:true}).waitFor();
 assert.equal(await ap.getByRole('columnheader',{name:'Model No',exact:true}).count(),0);
 assert.equal(await ap.getByRole('columnheader',{name:'Product Description',exact:true}).count(),0);
 assert.equal(await ap.getByText('Finish 214 12W WH 3in1',{exact:true}).count(),1);
 assert.equal(await ap.getByText('Finish '+editedLine,{exact:true}).count(),1);
 const longSpec=ap.locator('[data-order-specification]').filter({hasText:longLine});
 assert.equal(await longSpec.count(),1);
 assert(await longSpec.evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);return r.getClientRects().length===1 && getComputedStyle(el.parentElement).whiteSpace==='nowrap';}));
 const specScroller=longSpec.locator('xpath=ancestor::div[contains(@class,"overflow-x-auto")][1]');
 assert(await specScroller.evaluate(el=>el.scrollWidth>el.clientWidth));
 console.log('PASS History configuration remains one complete row, including extra-long lines; edited line matches every dashboard');

 assert(await ap.getByText('Full Staff Member Name For Audit',{exact:true}).count()>0);
 assert(await ap.getByText('Production Line',{exact:true}).count()>0);
 assert(await ap.getByText('23/10/2026 02:00:10 am IST',{exact:true}).count()>0);
 assert(await ap.getByText('Date / time not recorded (legacy)',{exact:true}).count()>0);
 const historyTextIST=await ap.getByText('23/10/2026 02:00:10 am IST',{exact:true}).first().innerText();
 const cdp=await admin.newCDPSession(ap);await cdp.send('Emulation.setTimezoneOverride',{timezoneId:'America/Los_Angeles'});await ap.reload();
 await ap.getByRole('columnheader',{name:'Configuration / CCT',exact:true}).waitFor();assert.equal(await ap.getByText('23/10/2026 02:00:10 am IST',{exact:true}).first().innerText(),historyTextIST);
 await ap.getByRole('columnheader',{name:'Configuration / CCT',exact:true}).scrollIntoViewIfNeeded();
 await ap.screenshot({path:'/tmp/hoc-history-audit-mobile.png'});
 console.log('PASS Order History: duplicate columns removed, full staff/department shown, IST date/time stable across device timezone, legacy unknown timestamp explicit');
 await admin.close();
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
