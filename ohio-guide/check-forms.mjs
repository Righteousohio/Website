import { formCards } from './form-catalog.mjs';
import { inspectTarget } from './retrieval.mjs';

const now=Math.floor(Date.now()/1000);
const results=await Promise.all(formCards.map(async form=>{
  const observed=await inspectTarget({url:form.url,county:'',kind:'pdf'},null,now);
  return {code:form.code,verified:observed.status==='ok'&&observed.sha===form.sha256,status:observed.status};
}));
for(const row of results) console.log(row.code,row.verified?'hash verified':row.status+' · review required');
if(results.some(row=>!row.verified)) process.exitCode=1;
