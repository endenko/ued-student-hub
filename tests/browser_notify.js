/* Chạy tay khi máy chủ đang bật: BASE=http://localhost:5055 node tests/browser_notify.js
   Giả plugin thông báo của Android, chạy đúng scripts/native-bridge.js: nhắc giờ không được tự mở trang Cài đặt. */
const {chromium}=require('playwright');const fs=require('fs');const assert=require('assert');
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:360,height:780},serviceWorkers:'block'});
await c.addInitScript(()=>{const S=window.__s={exact:false,pages:0,pend:[],shown:[],ch:[]};
 window.UED_ORIGIN='';window.Capacitor={isNativePlatform:()=>true};
 window.capacitorLocalNotifications={LocalNotifications:{addListener(n,f){S.tap=f},createChannel:async c=>{S.ch.push(c.id)},registerActionTypes:async({types})=>{S.types=types[0].actions.map(a=>a.id)},checkPermissions:async()=>({display:'granted'}),requestPermissions:async()=>({display:'granted'}),
 checkExactNotificationSetting:async()=>({exact_alarm:S.exact?'granted':'denied'}),changeExactNotificationSetting:async()=>{S.pages++;S.exact=true;return{exact_alarm:'granted'}},
 getPending:async()=>({notifications:S.pend}),cancel:async({notifications:n})=>{S.pend=S.pend.filter(x=>!n.some(y=>y.id===x.id))},
 schedule:async({notifications:n})=>{if(!S.exact&&n.some(x=>x.isExactNotification!==false))S.pages+=100;for(const x of n)(x.schedule?S.pend:S.shown).push(x)}}}});
await c.addInitScript({content:fs.readFileSync(require('path').join(__dirname, '../scripts/native-bridge.js'),'utf8')});
const p=await c.newPage();p.on('pageerror',e=>console.log('ERR',e.message));p.setDefaultTimeout(10000);
await p.goto((process.env.BASE || 'http://localhost:5055') + '/#settings');await p.waitForSelector('#btnTestNotif');
const st=()=>p.evaluate(()=>({pages:__s.pages,pend:__s.pend.map(x=>x.isExactNotification),shown:__s.shown.length}));
await p.click('#btnTestNotif');await p.waitForFunction(()=>__s.shown.length===1);assert.equal((await st()).pages,0);
await p.click('#btnToggleNotif');await p.getByRole('button',{name:'Quay lại'}).click();
await p.evaluate(async()=>{const d=await import('/static/app/db.js');await d.putItem('examinations',{examId:'x',semesterId:'2026-2027__hk1',courseName:'Môn thử',examDate:new Date(Date.now()+3*864e5).toISOString().slice(0,10),startTime:'09:00'})});
await p.waitForFunction(()=>__s.pend.length>0);console.log(await st());assert.equal((await st()).pages,0);assert.ok((await st()).pend.every(x=>x===false));
const kinds=await p.evaluate(()=>({ch:__s.ch,types:__s.types,pend:__s.pend.map(x=>[x.channelId,x.actionTypeId||'',x.extra.url])}));
assert.deepEqual(kinds.ch,['hub-lich','hub-tomtat','hub-tin']);assert.deepEqual(kinds.types,['done','later']);assert.ok(kinds.pend.some(x=>x[0]==='hub-tomtat')&&kinds.pend.some(x=>x[0]==='hub-lich'));
await p.evaluate(async()=>{const d=await import('/static/app/db.js');await d.putItem('reminders',{reminderId:'v',title:'Nộp bài',dueDate:'2030-01-01',isCompleted:false})});
await p.waitForFunction(()=>__s.pend.some(x=>x.actionTypeId==='viec'&&x.extra.ref==='v')||__s.pend.every(x=>x.extra.ref!=='v'));
await p.evaluate(()=>__s.tap({actionId:'later',notification:{extra:{url:'/#reminders',ref:'v'}}}));
await p.waitForFunction(()=>__s.pend.some(x=>/Nhắc lại: Nộp bài/.test(x.title)&&x.actionTypeId==='viec'));
await p.evaluate(()=>__s.tap({actionId:'done',notification:{extra:{url:'/#reminders',ref:'v'}}}));
await p.waitForFunction(()=>__s.pend.every(x=>!/Nộp bài/.test(x.title)));
await p.evaluate(()=>__s.tap({actionId:'tap',notification:{extra:{url:'/#exams'}}}));await p.waitForFunction(()=>location.hash==='#exams');
await p.evaluate(()=>location.hash='#dashboard');await p.waitForTimeout(700);await p.evaluate(()=>location.hash='#settings');
await p.waitForSelector('#btnExact',{state:'visible'});await p.locator('#exactRow').scrollIntoViewIfNeeded();
await p.click('#btnExact');await p.waitForTimeout(400);await p.getByRole('button',{name:'Mở Cài đặt'}).click();
await p.waitForFunction(()=>__s.pend.length&&__s.pend.every(x=>x.isExactNotification));assert.ok(await p.locator('#exactRow').isHidden());console.log(await st(),'Đạt');await b.close()})().catch(e=>{console.log('HỎNG',e);process.exit(1)});
