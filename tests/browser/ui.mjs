import {chromium} from 'playwright-core';
import {createServer} from 'vite';
import {PGlite} from '@electric-sql/pglite';
import {schema} from '../../server/database.js';
import {request} from '../../server/store.js';
import {Document,Paragraph,Packer} from 'docx';
import pptxgen from 'pptxgenjs';
import * as XLSX from 'xlsx';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {zipSync,unzipSync} from 'fflate';
import {randomBytes} from 'node:crypto';
const sql=new PGlite();await sql.exec(schema);
const set=(path,data)=>({path,data,mode:'set'});
const send=(auth,writes)=>sql.transaction(tx=>request(tx,auth,{action:'commit',writes}));
for(const uid of ['Alice','Bob']){
  await send(uid,[set('accountSessions/'+uid,{uid}),set('users/'+uid,{uid,authUid:uid,displayName:uid,username:uid.toLowerCase(),photoURL:'animal:fox',autoDeleteDuration:3600000,isPublic:true})]);
}
await send('Alice',[set('chats/dm_Alice_Bob',{type:'dm',participants:['Alice','Bob'],requestStatus:'accepted',name:'Alice & Bob',approvalVersion:1,requestSenderId:'Alice',requestReceiverId:'Bob',acceptedAt:{$op:'now'},lastMessageAt:{$op:'now'},participantsDetails:{Alice:{displayName:'Alice'},Bob:{displayName:'Bob'}}})]);
const server=await createServer({configFile:false,envFile:false,plugins:[{name:'local-auth-fixture',enforce:'pre',transform(code,id){
 if(id.endsWith('/src/lib/firebase.ts'))return code.replace('export const auth = getAuth(app);',`const uid=location.search.substring(1); export const auth:any={currentUser:{uid,getIdToken:async()=>uid},authStateReady:async()=>{}};`).replace('  onAuthStateChanged,','  onAuthStateChanged as realAuthListener,').replace('export {\n','export {\n').replace('export const db =','const onAuthStateChanged=()=>()=>{};export const db =');
}}],resolve:{alias:{'simple-peer':process.cwd()+'/node_modules/simple-peer/simplepeer.min.js'}},define:{global:'globalThis'},server:{host:'127.0.0.1',port:3189,strictPort:true,hmr:false}});
let browser;const pages=[];
try{
  await server.listen();
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  for(const uid of ['Alice','Bob']){
    const page=await browser.newPage({acceptDownloads:true,serviceWorkers:'block',viewport:{width:1360,height:940}});
    pages.push(page);
    page.setDefaultTimeout(50000);
    page.on('pageerror',err=>console.log('page',err.message.slice(0,160)));
    page.on('console',msg=>{if(msg.type()==='error')console.log('error',msg.text().slice(0,130))});
    await page.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.hostname!=='127.0.0.1')return route.abort();
      if(u.pathname!=='/api/data')return route.continue();
      const input=req.postDataJSON();
      try{
        const result=await sql.transaction(tx=>request(tx,uid,input));
        await route.fulfill({json:result});
      }catch(err){
        console.log('request rejected',err.message.slice(0,100),input.action,input.path);
        await route.fulfill({status:err.reason==='aborted'?409:403,json:{code:err.reason||'error'}});
      }
    });
    await page.goto(server.resolvedUrls.local[0]+'?'+uid);
    await page.getByText(uid==='Alice'?'Bob':'Alice',{exact:true}).first().click();
    await page.getByPlaceholder('Type a message').waitFor();
  }
  const [a,b]=pages;
  await a.getByPlaceholder('Type a message').fill('Hello from Alice 120');
  await a.getByPlaceholder('Type a message').press('Enter');
  await b.getByText('Hello from Alice 120',{exact:false}).last().waitFor();
  console.log('PASS text');
  const ppt=new pptxgen();ppt.addSlide().addText('Presentation file test',{x:1,y:1,w:5,h:1});
  const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Name','Result'],['Workbook test','東京 42']]),'Test');
  function padOffice(bytes,size) {
    const files=unzipSync(new Uint8Array(bytes));
    // Add a valid, unreferenced XML part so the document goes through chunking.
    const part='customXml/item120.xml';
    files[part]=new TextEncoder().encode('<data></data>');
    const remain=size*1024*1024-zipSync(files,{level:0}).length;
    files[part]=new TextEncoder().encode('<data>'+randomBytes(Math.ceil(remain*0.75)).toString('base64').slice(0,remain)+'</data>');
    return Buffer.from(zipSync(files,{level:0}));
  }
  const fixtures=[
    ['chat.docx',await Packer.toBuffer(new Document({sections:[{children:[new Paragraph('Word file test')]}]})),'Word file test'],
    ['chat.pptx',Buffer.from(await ppt.write({outputType:'nodebuffer'})),'Presentation file test'],
    ['chat.xlsx',XLSX.write(book,{type:'buffer',bookType:'xlsx'}),'東京 42'],
    ['chat.xls',XLSX.write(book,{type:'buffer',bookType:'xls'}),'東京 42'],
    ['large.xlsx',padOffice(XLSX.write(book,{type:'buffer',bookType:'xlsx'}),4),'東京 42'],
    ['large.pptx',padOffice(await ppt.write({outputType:'nodebuffer'}),30),'Presentation file test'],
    ['large.bin',randomBytes(4*1024*1024),null]
  ];
  for(const [name,buffer,preview] of fixtures){
    await a.getByTitle('Attach media or document').click();
    await a.locator('input[accept="*/*"]').setInputFiles({name,mimeType:'application/octet-stream',buffer});
    await b.getByText(name,{exact:true}).first().waitFor({timeout:180000});
    for(const p of pages){
      const card=p.getByText(name,{exact:true}).first();
      if(preview){
        await card.click();
        await p.getByText(preview,{exact:false}).last().waitFor();
        await p.getByTitle('Close',{exact:true}).last().click();
      }
      const event=p.waitForEvent('download');
      await card.locator('../..').getByTitle('Download File',{exact:true}).click();
      const file=await event;
      assert(readFileSync(await file.path()).equals(buffer),'file differs');
    }
    console.log('PASS both sides',name,buffer.length,preview?'preview + download':'download');
  }
  const saved=await sql.query("SELECT body->>'fileName' AS name FROM chat120_docs WHERE parent='chats/dm_Alice_Bob/messages' AND body ? 'fileName'");
  assert.deepEqual(saved.rows.map(x=>x.name).sort(),fixtures.map(x=>x[0]).sort());
  console.log('PASS no duplicate attachments');
}catch(err){
  console.log(err.message.slice(0,360));
  for(const p of pages) console.log((await p.locator('body').innerText()).slice(-400));
  process.exitCode=1;
}finally{await browser?.close();await sql.close();await server.close()}
