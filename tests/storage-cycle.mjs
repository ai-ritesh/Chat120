// Standalone disposable Postgres exercise. No network or production credentials.
import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {schema} from '../server/database.js';
import {request,cleanup} from '../server/store.js';
const sql=new PGlite({initialMemory:256*1024*1024});
const sizes=[4,6,8,10,12,14,16,20,24,30];
const set=(path,data)=>({path,mode:'set',data});
const size=async()=>Number((await sql.query("SELECT pg_total_relation_size('chat120_docs') n")).rows[0].n);
const count=async()=>Number((await sql.query('SELECT count(*) AS n FROM chat120_docs')).rows[0].n);
try{
  await sql.exec(schema);
  for(let cycle=1;cycle<=2;cycle++){
    const time=Date.now();
    const id=i=>'guest'+cycle+'_'+(i%10);
    const commit=(i,...writes)=>sql.transaction(tx=>request(tx,'auth'+id(i),{action:'commit',writes},time));
    for(let i=0;i<10;i++){
      const uid=id(i),authUid='auth'+uid;
      await commit(i,set('accountSessions/'+authUid,{uid}),set('users/'+uid,{uid,authUid,isPublic:true,autoDeleteDuration:3600000,disappearingDuration:null}));
    }
    let chunks=0;
    for(const [i,mb] of sizes.entries()){
      const uid=id(i),peer=id(i+1),chatId='chat'+uid,path='chats/'+chatId,media=path+'/messages/file';
      const fileSize=mb*1024*1024,totalChunks=Math.ceil(fileSize/(450*1024));
      await commit(i,set(path,{type:'dm',participants:[uid,peer],requestSenderId:uid,requestReceiverId:peer,requestStatus:'accepted',disappearingDuration:null}),
        set(path+'/messages/text',{chatId,senderId:uid,createdAt:{$op:'now'},text:'cycle '+cycle}),
        set(media,{senderId:uid,chatId,isChunked:true,totalChunks,fileSize,type:'file'}));
      for(let k=0;k<totalChunks;k++){
        const data='data:application/octet-stream;base64,'+randomBytes(Math.min(450*1024,fileSize-k*450*1024)).toString('base64');
        await commit(i,set(media+'/chunks/'+k,{index:k,data}));
        chunks++;
      }
      await commit(i,{mode:'update',path:media,data:{createdAt:{$op:'now'}}});
      const incoming=await request(sql,'auth'+peer,{action:'read',path:media},time+10);
      assert.equal(incoming.rows[0].body.fileSize,fileSize);
    }
    const full=await size(),rows=await count();
    assert.equal(rows,chunks+50);
    assert.deepEqual(await cleanup(sql,time+3599999),{profiles:0,messages:0});
    const result=await sql.transaction(tx=>cleanup(tx,time+3600000));
    assert.deepEqual(result,{profiles:10,messages:20});
    assert.equal(await count(),0);
    const postDelete=await size();
    await sql.exec('VACUUM (ANALYZE) chat120_docs');
    console.log({cycle,chunks,rows,full,postDelete,postVacuum:await size(),remaining:await count(),...result});
  }
}finally{await sql.close()}
