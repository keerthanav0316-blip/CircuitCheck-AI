const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
function compile(src){
 const s=src.replace(/\/\/.*|\/\*[\s\S]*?\*\//g,'');
 if(!/\bmodule\b[\s\S]*\bendmodule\b/.test(s))throw Error('Need module ... endmodule');
 if(/\[|\balways\b|\binitial\b/.test(s))throw Error('This simulator supports 1-bit combinational "assign" logic only');
 const I=[],O=[],A={};
 for(const m of s.matchAll(/\b(input|output)\b(?:\s+(?:wire|reg)\b)?([^;)]*?)(?=\binput\b|\boutput\b|\)|;)/g))(m[1]=='input'?I:O).push(...m[2].split(',').map(x=>x.trim()).filter(Boolean));
 for(const m of s.matchAll(/\bassign\s+(\w+)\s*=\s*([^;]+);/g)){if(A[m[1]])throw Error(m[1]+' is assigned twice');A[m[1]]=parse(m[2])}
 if(!I.length||!O.length||I.length>6)throw Error('Declare 1 to 6 inputs and at least one output');
 return{I,O,run(v){const memo={...v},busy={};const get=n=>{if(n in memo)return memo[n];if(!A[n])throw Error('Signal '+n+' has no driver');if(busy[n])throw Error('Combinational loop at '+n);busy[n]=1;return memo[n]=A[n](get)};return Object.fromEntries(O.map(o=>[o,get(o)]))}}}
function parse(x){
 const t=[],re=/\s*(1'b[01]|[A-Za-z_]\w*|&&|\|\||==|!=|[~!&^|?:()01])/y;x=x.trim();
 while(re.lastIndex<x.length){const i=re.lastIndex,m=re.exec(x);if(!m)throw Error('Unexpected "'+x.slice(i)+'"');t.push(m[1])}
 let p=0;const L=[['||'],['&&'],['|'],['^'],['&'],['==','!=']];
 const F={'||':(a,b)=>a|b,'&&':(a,b)=>a&b,'|':(a,b)=>a|b,'^':(a,b)=>a^b,'&':(a,b)=>a&b,'==':(a,b)=>+(a==b),'!=':(a,b)=>+(a!=b)};
 const tern=()=>{const c=bin(0);if(t[p]!='?')return c;p++;const y=tern();if(t[p++]!=':')throw Error('Missing : in ?:');const n=tern();return g=>c(g)?y(g):n(g)};
 const bin=l=>{if(l==L.length)return un();let a=bin(l+1);while(L[l].includes(t[p])){const f=F[t[p++]],q=a,b=bin(l+1);a=g=>f(q(g),b(g))}return a};
 const un=()=>{const k=t[p++];if(k=='~'||k=='!'){const a=un();return g=>a(g)^1}if(k=='('){const a=tern();if(t[p++]!=')')throw Error('Missing )');return a}if(/^(1'b)?[01]$/.test(k))return()=>+k.slice(-1);if(/^[A-Za-z_]/.test(k))return g=>g(k);throw Error('Incomplete expression')};
 const r=tern();if(p<t.length)throw Error('Unexpected '+t[p]);return r}
const vars=e=>[...new Set((e.replace(/1'b[01]/g,'').match(/[A-Za-z_]\w*/g)||[]))].sort();
const rows=I=>[...Array(1<<I.length)].map((_,i)=>Object.fromEntries(I.map((n,j)=>[n,i>>(I.length-1-j)&1])));
const mod=(n,I,o)=>`module ${n}(\n  input ${I.join(', ')},\n  output ${Object.keys(o).join(', ')}\n);\n${Object.entries(o).map(([k,e])=>`  assign ${k} = ${e};`).join('\n')}\nendmodule`;
const LIB={'Half adder':mod('half_adder',['a','b'],{sum:'a ^ b',carry:'a & b'}),'Full adder':mod('full_adder',['a','b','cin'],{sum:'a ^ b ^ cin',cout:'(a & b) | (cin & (a ^ b))'}),'2:1 multiplexer':mod('mux2',['a','b','sel'],{y:'sel ? b : a'}),'4:1 multiplexer':mod('mux4',['a','b','c','d','s1','s0'],{y:'s1 ? (s0 ? d : c) : (s0 ? b : a)'}),'Half subtractor':mod('half_sub',['a','b'],{diff:'a ^ b',borrow:'~a & b'}),'2:4 decoder':mod('dec24',['a','b'],{y0:'~a & ~b',y1:'~a & b',y2:'a & ~b',y3:'a & b'}),'Majority voter':mod('majority',['a','b','c'],{y:'(a&b) | (b&c) | (a&c)'})};
const CASES=[['Swapped mux inputs',mod('mux2',['a','b','sel'],{y:'sel ? a : b'}),LIB['2:1 multiplexer']],['Wrong carry gate',mod('half_adder',['a','b'],{sum:'a ^ b',carry:'a | b'}),LIB['Half adder']],['Missing inversion',mod('half_sub',['a','b'],{diff:'a ^ b',borrow:'a & b'}),LIB['Half subtractor']]];
const LV=[['Logic gates','Output 1 only when a and b are both 1','a&b'],['Boolean algebra','NOT of (a OR b)','~(a|b)'],['Adders','Carry-out of a full adder (a, b, c)','a&b|c&(a^b)'],['Multiplexers','Pick b when s is 1, else a','s?b:a'],['Parity','1 when an odd number of a, b, c are 1','a^b^c'],['Comparator','1 when a equals b','~(a^b)'],['Enable logic','a XOR b, only while en is 1','en&(a^b)'],['Verification boss','1 when at least two of a, b, c are 1','a&b|b&c|a&c']];
const LS=[['Digital logic','AND is 1 when all inputs are 1. OR is 1 when any input is 1. NOT inverts.','1 & 0 equals?',['0','1'],0],['Combinational circuits','Outputs depend only on the present inputs. Adders and multiplexers are examples.','Which one is combinational?',['Counter','Multiplexer'],1],['Sequential circuits','Flip-flops store state, so outputs depend on past inputs too.','What stores one bit?',['D flip-flop','XOR gate'],0],['Verilog','assign drives a wire continuously. ^ is XOR, & is AND, ~ is NOT.','Which operator is XOR?',['|','^'],1],['Verification','A testbench applies inputs and compares outputs with expected values.','Exhaustive tests for 3 inputs?',['6','8'],1]];
let mem={users:{},cur:null,guest:null};try{mem=JSON.parse(localStorage.cc)||mem}catch(e){}
const fresh=()=>({xp:0,done:{},projects:[]});mem.guest||=fresh();
const U=()=>mem.users[mem.cur],D=()=>U()?U().data:mem.guest,save=()=>{try{localStorage.cc=JSON.stringify(mem)}catch(e){}};
const award=(k,x)=>{if(!D().done[k]){D().done[k]=1;D().xp+=x;save();say('+'+x+' XP')}else say('Correct (XP already earned)')};
let code=LIB['Half adder'],spec=null,result=null,vals={},gates=[],ai=null,ci=0,fix=CASES[0][1],timer,step=-1,tm;
const say=t=>{toast.textContent=t;clearTimeout(tm);tm=setTimeout(()=>toast.textContent='',3500)};
function verify(src,ref){const c=compile(src),r=ref?compile(ref):null;if(r&&(r.I+''!=c.I+''||r.O+''!=c.O+''))throw Error('Ports must be: inputs '+r.I+', outputs '+r.O);
 const t=rows(c.I).map(v=>{const got=c.run(v),exp=r&&r.run(v);return{v,got,exp,ok:!r||c.O.every(o=>got[o]==exp[o])}});return{I:c.I,O:c.O,t,ref:!!r,src,pass:t.every(x=>x.ok)}}
const table=r=>`<div class="sc"><table><tr>${[...r.I,...r.O].map(h=>`<th>${esc(h)}</th>`).join('')}${r.ref?'<th>Expected</th><th>Result</th>':''}</tr>${r.t.map((x,i)=>`<tr class="${i==step?'on':''}">${[...r.I.map(n=>x.v[n]),...r.O.map(n=>x.got[n])].map(v=>`<td>${v}</td>`).join('')}${r.ref?`<td>${r.O.map(o=>x.exp[o]).join(' ')}</td><td class="${x.ok?'ok">PASS':'no">FAIL'}</td>`:''}</tr>`).join('')}</table></div>`;
const wave=r=>{const n=[...r.I,...r.O],w=Math.min(60,600/r.t.length);return`<div class="sc"><svg viewBox="0 0 ${80+w*r.t.length} ${n.length*35+10}" style="min-width:420px">${n.map((s,j)=>`<text x="0" y="${j*35+28}">${esc(s)}</text><path style="stroke:var(--trace)" d="${r.t.map((x,i)=>{const y=j*35+((x.v[s]??x.got[s])?12:32);return(i?'V'+y:'M70 '+y)+'h'+w}).join('')}"/>`).join('')}</svg></div>`};
const B=(t,a,v='',p)=>`<button class="${p?'p':''}" data-a="${a}" data-v="${esc(v)}">${t}</button>`,C=(h,b)=>`<section class="c"><h3>${h}</h3>${b}</section>`,G=a=>`<div class="g">${a.join('')}</div>`,R=(...a)=>`<div class="row">${a.join('')}</div>`;
const inp=(i,ph,t='text',v='')=>`<input id="${i}" type="${t}" placeholder="${ph}" aria-label="${ph}" value="${esc(v)}">`,ta=(i,v)=>`<textarea id="${i}" aria-label="Verilog code" spellcheck="false" rows="11" style="width:100%;font:13px 'IBM Plex Mono',monospace">${esc(v)}</textarea>`;
const level=()=>1+Math.floor(D().xp/200),name=()=>U()?U().name:'Guest';
const gsrc=()=>{const e={A:'a',B:'b',C:'c'};gates.forEach((g,i)=>{const x=e[g.x],y=e[g.y],op={AND:'&',OR:'|',XOR:'^',NAND:'&',NOR:'|',XNOR:'^'}[g.t];e['G'+(i+1)]=g.t=='NOT'?`~(${x})`:/^(NAND|NOR|XNOR)$/.test(g.t)?`~(${x} ${op} ${y})`:`(${x} ${op} ${y})`});return mod('studio',['a','b','c'],{y:e['G'+gates.length]})};
const sel=(i,k)=>`<select data-g="${i}" data-k="${k}" aria-label="Gate input">${['A','B','C',...gates.slice(0,i).map((_,j)=>'G'+(j+1))].map(o=>`<option ${gates[i][k]==o?'selected':''}>${o}</option>`).join('')}</select>`;
const pages={
'Home':()=>`<div class="hero"><h1>Stop guessing. Start designing.</h1><p>Your digital electronics laboratory in the browser.</p>${R(B('Start designing','go','design-studio',1),B('Explore lessons','go','learning-lab'),B('Try a challenge','go','circuit-quest'))}</div>${G(['AI Assistant','Verilog Playground','Debugging Arena','Simulation Lab'].map(n=>C(n,B('Open','go',id(n)))))}`,
'Login':()=>U()?C('Signed in as '+esc(name()),B('Log out','out')):G([C('Log in',R(inp('le','Email','email'),inp('lp','Password','password'),B('Log in','login','',1),B('Continue as guest','go','dashboard'))),C('Create account',R(inp('rn','Full name'),inp('re','Email','email'),inp('rp','Password (6+ characters)','password'),B('Create account','register','',1)))])+'<p class="m">Accounts are stored in this browser only. Do not reuse a real password.</p>',
'Dashboard':()=>`<h1>Welcome, ${esc(name())}</h1>${G([C('Level '+level(),D().xp+` XP<progress max="200" value="${D().xp%200}"></progress>`),C('Progress',Object.keys(D().done).length+' tasks completed<br>'+D().projects.length+' saved projects'),C('Continue',R(B('Lessons','go','learning-lab'),B('Quest','go','circuit-quest'),B('Projects','go','my-projects')))])}`,
'AI Assistant':()=>`<h1>Circuit assistant</h1><p class="m">Rule-based helper, not a live AI model. Name a circuit or type an expression using ~ &amp; | ^.</p>${R(inp('q','e.g. full adder, or (a&b)|~c'),B('Generate','ask','',1))}${R(...Object.keys(LIB).map(n=>B(n,'ex',n)))}${ai?C('Generated design',`<pre>${esc(ai)}</pre>${table(verify(ai))}${B('Open in Playground','load',ai,1)}`):''}`,
'Design Studio':()=>{const r=gates.length?verify(gsrc()):null;return`<h1>Circuit design studio</h1>${C('Add gates (tap, or drag onto the list)',R(...['AND','OR','NOT','NAND','NOR','XOR','XNOR'].map(g=>`<button draggable="true" data-a="gate" data-v="${g}">${g}</button>`))+`<div id="canvas">${gates.map((g,i)=>R(`<b>G${i+1} ${g.t}</b>`,sel(i,'x'),g.t=='NOT'?'':sel(i,'y'))).join('')||'<span class="m">No gates yet. The last gate drives output y.</span>'}</div>`+R(B('Undo','undo'),B('Clear','clear'),gates.length?B('Open Verilog','load',gsrc(),1):''))}${r?C('Truth table',table(r)):''}`},
'Verilog Playground':()=>`<h1>Verilog playground</h1><p class="m">Supports 1-bit combinational modules with assign statements.</p>${ta('code',code)}${R(B('Simulate','sim','',1),B('Save project','saveP'),B('Download .v','dl'),...Object.keys(LIB).slice(0,3).map(n=>B(n,'load',LIB[n])))}`,
'Debugging Arena':()=>`<h1>Debugging arena</h1>${R(...CASES.map((c,i)=>B(c[0],'case',i,i==ci)))}<p>This module behaves wrongly. Edit it until every case passes.</p>${ta('fix',fix)}${R(B('Run test','test','',1),B('Show answer','answer'))}${result&&result.ref?table(result):''}`,
'Simulation Lab':()=>{let r;try{r=verify(code,spec)}catch(e){return`<h1>Simulation lab</h1><p class="no">${esc(e.message)}</p>`+B('Fix in Playground','go','verilog-playground')}return`<h1>Simulation lab</h1>${R(B('Step through','play','',1),B('Pause','pause'),B('Reset','reset'),B('Report','go','verification-report'))}${C('Exhaustive test',table(r))}${C('Waveform',wave(r))}`},
'Circuit Quest':()=>`<h1>Circuit Quest</h1><p>${D().xp} XP. Answer with an expression using ~ &amp; | ^.</p>${G(LV.map(([n,q],i)=>C((i+1)+'. '+n,i&&!D().done['q'+(i-1)]?'<span class="m">Locked. Clear the level above.</span>':q+R(inp('a'+i,'Expression'),B(D().done['q'+i]?'Solved ✓':'Check','quest',i)))))}`,
'Learning Lab':()=>`<h1>Learning lab</h1>${G(LS.map(([n,t,q,o],i)=>C(n+(D().done['l'+i]?' ✓':''),`<p>${t}</p><b>${q}</b>`+R(...o.map((x,j)=>B(x,'quiz',i+','+j))))))}`,
'Circuit Library':()=>`<h1>Circuit library</h1>${inp('search','Search circuits')}${G(Object.entries(LIB).map(([n,v])=>`<section class="c lib"><h3>${n}</h3><pre>${esc(v)}</pre>${B('Simulate','load',v)}</section>`))}`,
'My Projects':()=>`<h1>My projects</h1>${G(D().projects.map((p,i)=>C(esc(p.name),R(B('Open','open',i,1),B('Delete','del',i)))))}${D().projects.length?'':'<p>No projects yet. Save one from the Playground.</p>'}${B('New project','go','verilog-playground')}`,
'Profile':()=>`<h1>${esc(name())}</h1>${G([C('Level '+level(),D().xp+' XP'),C('Badges',[['First steps',D().xp>0],['Bug hunter',CASES.some((c,i)=>D().done['d'+i])],['Scholar',LS.every((l,i)=>D().done['l'+i])],['Gate master',LV.every((l,i)=>D().done['q'+i])]].map(([n,ok])=>(ok?'🏅 ':'🔒 ')+n).join('<br>'))])}${B(U()?'Log out':'Log in',U()?'out':'go','login')}`,
'Verification Report':()=>{let r;try{r=verify(code,spec)}catch(e){return`<p class="no">${esc(e.message)}</p>`}return`<h1>Verification report</h1><p class="${r.pass&&r.ref?'ok':'m'}">${r.ref?(r.pass?'VERIFIED against reference':'NOT VERIFIED'):'Simulated. No reference design, so correctness is not checked.'}</p><pre>${esc(code)}</pre>${table(r)}${B('Download report','report','',1)}`},
'Design Kit':()=>`<h1>Design kit</h1>${C('Components',R('<button class="p">Primary</button><button>Secondary</button><span class="ok">PASS</span><span class="no">FAIL</span>'))}`};
const id=n=>n.toLowerCase().replace(/ /g,'-'),N=Object.keys(pages),cur=()=>N.find(n=>id(n)==location.hash.slice(1))||'Home';
function draw(){const k=cur();app.innerHTML=`<div class="shell"><nav class="side"><b class="logo">⎓ CircuitCheck AI</b>${N.map(n=>`<a href="#${id(n)}" class="${n==k?'on':''}">${n}</a>`).join('')}</nav><main>${k=='Home'?'':'<div style="display:flex;justify-content:flex-end"><button data-a="back" aria-label="Close page and go back" title="Close and go back">✕</button></div>'}${pages[k]()}</main></div>`}
const go=p=>{location.hash==='#'+p?draw():location.hash=p};
const hash=s=>[...s].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);
const file=(n,t)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t]));a.download=n;a.click()};
const act={go,
register(){const n=$('#rn').value.trim(),e=$('#re').value.trim().toLowerCase(),p=$('#rp').value;if(!n||!/^\S+@\S+\.\S+$/.test(e)||p.length<6)return say('Enter a name, a valid email and a 6+ character password');if(mem.users[e])return say('That account exists. Log in.');mem.users[e]={name:n,hash:hash(p),data:fresh()};mem.cur=e;save();go('dashboard')},
login(){const e=$('#le').value.trim().toLowerCase(),u=mem.users[e];if(!u||u.hash!=hash($('#lp').value))return say('Wrong email or password');mem.cur=e;save();go('dashboard')},
out(){mem.cur=null;save();go('login')},
ex(n){ai=LIB[n];draw()},
ask(){const q=$('#q').value.trim(),k=Object.keys(LIB).find(n=>q.toLowerCase().includes(n.toLowerCase())||q.replace(/\s/g,'').toLowerCase()==n.replace(/\s/g,'').toLowerCase());if(k)ai=LIB[k];else{const v=vars(q);parse(q);if(!v.length||v.length>6||v.includes('y'))throw Error('Use 1 to 6 input names other than y');ai=mod('custom',v,{y:q})}draw()},
load(v){code=v;spec=Object.values(LIB).includes(v)?v:null;go('verilog-playground')},
sim(){verify(code,spec);go('simulation-lab')},
saveP(){compile(code);const n=code.match(/module\s+(\w+)/)?.[1]||'design',P=D().projects,i=P.findIndex(p=>p.name==n),p={name:n,code,spec};i<0?P.push(p):P[i]=p;save();say('Saved '+n)},
dl(){file('design.v',code)},
open(i){({code,spec}=D().projects[i]);go('verilog-playground')},
del(i){D().projects.splice(i,1);save();draw()},
gate(t){gates.push({t,x:gates.length?'G'+gates.length:'A',y:'B'});draw()},
undo(){gates.pop();draw()},clear(){gates=[];draw()},
case(i){ci=+i;fix=CASES[ci][1];result=null;draw()},
test(){result=verify(fix,CASES[ci][2]);code=fix;spec=CASES[ci][2];draw();if(result.pass)award('d'+ci,50);else say('Some cases still fail')},
answer(){fix=CASES[ci][2];result=null;draw()},
quest(i){const e=$('#a'+i).value,a=LV[i][2],v=vars(a),g=parse(e);if(vars(e).some(n=>!v.includes(n)))return say('Use only: '+v);const f=parse(a);if(rows(v).every(r=>g(n=>r[n])==f(n=>r[n]))){award('q'+i,100);draw()}else say('Not yet. Check the truth table.')},
quiz(s){const[i,j]=s.split(',').map(Number);if(LS[i][4]==j){award('l'+i,40);draw()}else say('Try again')},
play(){clearInterval(timer);const n=verify(code,spec).t.length;timer=setInterval(()=>{if(++step>=n-1)clearInterval(timer);if(cur()=='Simulation Lab')draw()},700)},
pause(){clearInterval(timer)},reset(){clearInterval(timer);step=-1;draw()},
report(){const r=verify(code,spec);file('report.txt',`CircuitCheck AI report\nAuthor: ${name()}\nDate: ${new Date().toLocaleString()}\nStatus: ${r.ref?(r.pass?'VERIFIED':'NOT VERIFIED'):'NO REFERENCE'}\n\n${code}\n\n${r.t.map(x=>JSON.stringify(x.v)+' -> '+JSON.stringify(x.got)+(r.ref?(x.ok?' PASS':' FAIL'):'')).join('\n')}`)}};
document.addEventListener('click',e=>{if('theme'in e.target.dataset){const r=document.documentElement,d=r.dataset.theme?r.dataset.theme=='dark':matchMedia('(prefers-color-scheme: dark)').matches;r.dataset.theme=d?'light':'dark';return}const b=e.target.closest('[data-a]');if(b)try{act[b.dataset.a](b.dataset.v)}catch(x){say(x.message)}});
document.addEventListener('input',e=>{const t=e.target;if(t.id=='code'){code=t.value;spec=null}if(t.id=='fix')fix=t.value;if(t.id=='search')document.querySelectorAll('.lib').forEach(c=>c.hidden=!c.textContent.toLowerCase().includes(t.value.toLowerCase()))});
document.addEventListener('change',e=>{const d=e.target.dataset;if(d.g){gates[d.g][d.k]=e.target.value;draw()}});
document.addEventListener('dragstart',e=>e.dataTransfer.setData('text',e.target.dataset?.v||''));
document.addEventListener('dragover',e=>e.target.closest?.('#canvas')&&e.preventDefault());
document.addEventListener('drop',e=>{if(e.target.closest?.('#canvas')){e.preventDefault();const g=e.dataTransfer.getData('text');if(/^(AND|OR|NOT|NAND|NOR|XOR|XNOR)$/.test(g))act.gate(g)}});
bar.innerHTML='<button data-theme>Light/Dark</button>';
let trail=[],at=cur(),backing=0;
act.back=()=>{const p=trail.pop()||'Home';backing=1;go(id(p))};
onhashchange=()=>{if(!backing)trail.push(at);backing=0;at=cur();clearInterval(timer);step=-1;draw();scrollTo(0,0)};draw();
