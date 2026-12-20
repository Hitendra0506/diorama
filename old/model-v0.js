// Shared by the command line tool and the canvas: YAML text in, checked model out.
function buildModel(files, load, plan){
  const errors=[], docs={};
  for(const[f,t]of Object.entries(files)){try{docs[f]=load(t)||{}}catch(e){errors.push({file:f,line:e.mark?e.mark.line+1:0,msg:e.reason||e.message})}}
  if(errors.length)return{errors};
  const arr=x=>x==null?[]:Array.isArray(x)?x:[x], err=(file,msg)=>errors.push({file,msg});
  const P=plan&&docs[`plans/${plan}.yaml`];
  if(P){for(const[s,ps]of Object.entries(P.parts||{})){const S=docs['system.yaml'][s]||(docs['system.yaml'][s]={name:s});S.parts={...S.parts,...ps};}
    for(const[m,x]of Object.entries(P.sends||{}))for(const S of Object.values(docs['system.yaml']))if(S.parts&&S.parts[m])S.parts[m].sends={...S.parts[m].sends,...x};
    Object.assign(docs['things.yaml'],P.things);Object.assign(docs['contracts.yaml'],P.contracts);if(P.scenario)docs[`scenarios/${plan}.yaml`]=P.scenario}
  const M={comments:arr(docs['comments.yaml']),questions:arr(docs['questions.yaml']),plans:Object.keys(docs).filter(f=>/^plans\/[^.]+\.yaml$/.test(f)).map(f=>({id:f.slice(6,-5),name:docs[f].name,icon:docs[f].icon})),
    plan:P?{id:plan,...P,mine:new Set(Object.values(P.parts||{}).flatMap(Object.keys)),log:arr(docs[`plans/${plan}.log.yaml`]),answers:docs[`plans/${plan}.answers.yaml`]||{}}:null,things:docs['things.yaml'],contracts:docs['contracts.yaml'],layout:docs['layout.yaml'],systems:{},mods:{},wires:[],scenarios:{},changes:{},broken:{},errors};
  const node=(id,d,sys)=>({id,sys,kind:d.kind||'',name:d.name||id,does:d.does||'',icon:d.icon||'shapes',color:d.color||'',shape:d.shape||'block',outside:!!d.outside,runs:arr(d.runs_on),watch:d.watch||'',starts:arr(d.starts),code:arr(d.code),stages:Object.entries(d.stages||{}).map(([k,s])=>({id:id+'.'+k,key:k,mod:id,name:s.name||k,icon:s.icon||'shapes'})),sends:d.sends||{}});
  for(const[id,d]of Object.entries(docs['system.yaml'])){
    const S=M.systems[id]={...node(id,d,id),parts:[]};
    if(d.parts)for(const[k,p]of Object.entries(d.parts)){if(M.mods[k])err('system.yaml',`"${k}" is used twice`);M.mods[k]=node(k,p,id);S.parts.push(k)}
    else{M.mods[id]={...S,leaf:true}}
  }
  M.people={};for(const[id,d]of Object.entries(docs['people.yaml']||{})){M.people[id]={id,name:d.name||id,does:d.does||'',color:d.color||'',uses:arr(d.uses),hears:arr(d.hears_from)};for(const x of[...arr(d.uses),...arr(d.hears_from)])if(!M.mods[x])err('people.yaml',`${id} uses "${x}", which does not exist`)}
  if(P)for(const[who,x]of Object.entries(P.people||{}))if(M.people[who])M.people[who].uses.push(...arr(x));
  // where it runs: things hold things, as deep as you like
  const F=M.platform={tree:{},mods:{},wires:[],layout:docs['platform-layout.yaml']||{}},pd=docs['platform.yaml']||{},talks=[];
  (function walk(L,up){for(const[id,d]of Object.entries(L)){const n=node(id,d,up);if(F.tree[id]||F.mods[id])err('platform.yaml',`"${id}" is used twice`);if(up)F.tree[up].holds.push(id);
    if(d.parts){F.tree[id]={...n,up,holds:[]};walk(d.parts,id)}else F.mods[id]={...n,up,leaf:!up};for(const t of arr(d.talks_to))talks.push([id,t])}})(pd,null);
  const CARRY={queue:'redis',database:'postgres',files:'files',email:'sendgrid'},DEF={message:'queue',record:'database',file:'http',money:'http',click:'http',json:'http'};
  const home=m=>F.mods[m]?m:M.mods[m]&&M.mods[m].runs.length===1?M.mods[m].runs[0]:null;
  // the services one piece of data passes through on its way from a to b
  M.hops=(a,b,c)=>{const C=M.contracts[c]||{},A=home(a),B=home(b);let v=arr(C.via||DEF[C.is]);if(v[0]==='http'&&A===B)v=['call'];const L=[A,...v.map(x=>CARRY[x]).filter(x=>F.mods[x]),B].filter(Boolean);return{via:v,list:L.filter((x,i)=>x!==L[i-1])}};
  for(const m of Object.values(M.mods))for(const x of m.runs)if(!F.mods[x])err('system.yaml',`${m.id} runs on "${x}", which is not in platform.yaml`);
  for(const m of Object.values(M.mods))for(const[c,t]of Object.entries(m.sends)){
    if(!M.contracts[c]){err('system.yaml',`${m.id} sends "${c}", which is not in contracts.yaml`);continue}
    for(const to of arr(t))M.mods[to]?M.wires.push({from:m.id,to,c}):err('system.yaml',`${m.id} sends ${c} to "${to}", which does not exist`)}
  for(const[c,d]of Object.entries(M.contracts))if(!M.things[d.about])err('contracts.yaml',`${c} is about "${d.about}", which is not in things.yaml`);
  for(const m of Object.values(F.mods))for(const x of m.starts)if(!M.mods[x])err('platform.yaml',`${m.id} starts "${x}", which does not exist`);
  {const seen=new Set,add=(a,b)=>{const k=[a,b].sort().join();if(a!==b&&!seen.has(k)){seen.add(k);F.wires.push({from:a,to:b})}};for(const w of M.wires){const l=M.hops(w.from,w.to,w.c).list;for(let i=1;i<l.length;i++)add(l[i-1],l[i])}
for(const[k,t]of talks)F.mods[t]?add(k,t):err('platform.yaml',`${k} talks to "${t}", which does not exist`)}
  // the same blocks, grouped two ways: by what they do, or by where they run
  M.view=by=>{const G={},loose=[];if(by!=='runs'){for(const S of Object.values(M.systems))S.parts.length?G[S.id]={...S,kind:S.kind||'Group',kids:[],up:null}:loose.push(S.id);return{G,loose,layout:M.layout,file:'layout.yaml'}}
    const at={};for(const m of Object.values(M.mods))if(!m.leaf)(at[m.runs[0]]=at[m.runs[0]]||[]).push(m.id);
    for(const g of Object.values(F.tree)){const c={...g,parts:[],kids:[]};for(const h of g.holds)(F.tree[h]||at[h])?c.kids.push(h):c.parts.push(h);G[g.id]=c}
    for(const m of Object.values(F.mods))if(at[m.id])G[m.id]={...m,kind:m.kind||'Service',parts:at[m.id],kids:[],up:m.up};else if(!m.up)loose.push(m.id);
    if(at[undefined])loose.push(...at[undefined]);return{G,loose,layout:F.layout,file:'platform-layout.yaml'}};
  const known=x=>{const[m,s]=String(x).split('.');return M.mods[m]&&(!s||M.mods[m].stages.some(q=>q.key===s))};
  for(const[f,d]of Object.entries(docs)){
    let m=f.match(/^scenarios\/(.+)\.yaml$/);
    if(m){
      // a what-if borrows the start of another story, up to and including the step it names
      const w=d.what_if,B=w&&docs[`scenarios/${w.of}.yaml`];let own=arr(d.steps),shared=0;
      if(w&&!B)err(f,`what_if: there is no story called "${w.of}"`);
      if(B&&w.same_until){const n=arr(B.steps).findIndex(s=>s.id===w.same_until);if(n<0)err(f,`what_if: "${w.of}" has no step called "${w.same_until}"`);else{own=[...arr(B.steps).slice(0,n+1),...own];shared=n+1}}
      const given=d.given||(B&&B.given),start=d.start||(B&&B.start)||{};let now={...start};
      const steps=own.map((s,i)=>{
        for(const e of[s.from,s.to])if(!known(e))err(f,`step ${i+1}: "${e}" does not exist`);
        const a=String(s.from).split('.')[0],b=String(s.to).split('.')[0];
        if(!M.contracts[s.send])err(f,`step ${i+1}: "${s.send}" is not in contracts.yaml`);
        else if(known(s.from)&&known(s.to)&&a!==b&&!M.wires.some(w=>w.from===a&&w.to===b&&w.c===s.send))err(f,`step ${i+1}: ${a} does not send ${s.send} to ${b}`);
        const items=arr(s.data),r=(M.contracts[s.send]||{}).rule,was=now;let broken=null;
        for(const k of Object.keys(s.now||{}))if(!(k in start))err(f,`step ${i+1}: "${k}" is not in the story's start`);
        now={...now,...s.now};
        if(r&&given&&given[r.at_most]!=null){const t=items.reduce((t,x)=>t+(x[r.total]||0),0),$=x=>'$'+(x/100).toFixed(2).replace('.00','');if(t>given[r.at_most])broken=(r.broken||r.say).replace('{total}',$(t)).replace('{limit}',$(given[r.at_most]))}
        if(broken)M.broken[a]={say:broken,rule:r.say,scenario:m[1],step:i};
        return{...s,a,b,items,broken,was,now}});
      M.scenarios[m[1]]={id:m[1],name:d.name||m[1],icon:d.icon||'play',order:d.order||99,note:d.note||'',also:arr(d.also),of:w&&w.of,shared,start,ends:d.ends,steps};}
    m=f.match(/^changes\/([^.]+)\.yaml$/);
    if(m)M.changes[m[1]]={id:m[1],...d,before:docs[`changes/${m[1]}.before.yaml`]||{}};
  }
  return M;
}
if(typeof module!=='undefined')module.exports={buildModel};
