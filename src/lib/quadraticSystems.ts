/* Sistemi di due polinomi razionali in x e y, di grado totale <= 2.
 * L'eliminazione è esatta in Q e conserva anche i rami in cui un
 * coefficiente si annulla. Le radici semplici sono calcolate e verificate in
 * campi quadratici/complessi; altrimenti viene restituita una descrizione
 * esatta come insieme di radici, NON una lista incompleta o approssimata. */
import type { Exercise, Field, Q, Step } from './equazioni';
import { equationToLatex } from './equationNotationLatex';

type Complex = {re:Field;im:Field};
type Domain = 'real'|'complex';
type Ring<T> = {
 num(q:Q):T; variable():T; special?():T; symbol?(name:string):T;
 add(a:T,b:T):T; neg(a:T):T; mul(a:T,b:T):T; div(a:T,b:T):T; pow(a:T,n:number):T;
 sqrt?(a:T):T; root?(a:T,n:number):T;
};
type Tools = {
 normalize(s:string):string; parse<T>(s:string,ring:Ring<T>):T;
 q(n:bigint|number,d?:bigint|number):Q; add(a:Q,b:Q):Q; sub(a:Q,b:Q):Q; neg(a:Q):Q;
 mul(a:Q,b:Q):Q; div(a:Q,b:Q):Q; qText(a:Q):string; qLatex(a:Q):string;
 f(a:Q):Field; complex(a:Field,b?:Field):Complex; cAdd(a:Complex,b:Complex):Complex;
 cNeg(a:Complex):Complex; cMul(a:Complex,b:Complex):Complex; cDiv(a:Complex,b:Complex):Complex;
 cRoot(a:Complex,n:number):Complex; cEq(a:Complex,b:Complex):boolean; cText(a:Complex):string;
 cLatex(a:Complex):string; signField(a:Field):number;
 rationalRoot(p:Q[]):Q|null; divideByLinear(p:Q[],root:Q):Q[];
};
// costante, x, y, x², xy, y²
const powers:[[number,number],[number,number],[number,number],[number,number],[number,number],[number,number]]=
 [[0,0],[1,0],[0,1],[2,0],[1,1],[0,2]];
type Bi = Q[];
type Poly = Q[];
type Prepared = {f:Bi;g:Bi;first:string;second:string};
type Analysis = {
 kind:'quadratic'|'linear'|'independent'; f:Bi;g:Bi;
 a:Q; d:Q; b:Poly; c:Poly; e:Poly; h:Poly; L:Poly; K:Poly; R:Poly;
};

function structure(t:Tools){
 const z=t.q(0),one=t.q(1),empty=()=>Array.from({length:6},()=>z);
 const isZero=(n:Q)=>n.n===0n;
 const constant=(n:Q):Bi=>{const out=empty();out[0]=n;return out;};
 const variable=(i:1|2):Bi=>{const out=empty();out[i]=one;return out;};
 const plus=(a:Bi,b:Bi):Bi=>a.map((v,i)=>t.add(v,b[i]));
 const minus=(a:Bi):Bi=>a.map(t.neg);
 const product=(a:Bi,b:Bi):Bi=>{
  const out=empty();
  for(let i=0;i<6;i++)for(let j=0;j<6;j++){
   if(isZero(a[i])||isZero(b[j]))continue;
   const x=powers[i][0]+powers[j][0],y=powers[i][1]+powers[j][1];
   const k=powers.findIndex(v=>v[0]===x&&v[1]===y);
   if(k<0)throw Error('Nei sistemi il grado totale di ogni equazione deve essere al massimo 2.');
   out[k]=t.add(out[k],t.mul(a[i],b[j]));
   if(t.qText(out[k]).length>160)throw Error('Coefficienti troppo grandi per la verifica esatta del sistema.');
  }
  return out;
 };
 const ring:Ring<Bi>={
  num:constant,variable:()=>variable(1),special:()=>variable(2),
  symbol:()=>{throw Error('Nei sistemi sono ammesse solo x e y, con coefficienti razionali.');},
  add:plus,neg:minus,mul:product,
  div:(a,b)=>{
   if(b.slice(1).some(v=>!isZero(v)))throw Error('Nei sistemi i denominatori non possono contenere incognite.');
   if(isZero(b[0]))throw Error('Divisione per zero nel sistema.');
   return a.map(v=>t.div(v,b[0]));
  },
  pow:(a,n)=>{
   if(!Number.isInteger(n)||n<0||n>2)throw Error('Nei sistemi sono supportate potenze intere da 0 a 2.');
   if(n===0){if(a.some((v,i)=>i>0&&!isZero(v))||isZero(a[0]))throw Error('Una potenza zero con base variabile richiede condizioni non ancora gestite.');return constant(one);}
   return n===1?a:product(a,a);
  },
 };
 const trim=(p:Poly):Poly=>{const a=p.slice();while(a.length>1&&isZero(a[a.length-1]))a.pop();return a;};
 const pzero=(p:Poly)=>trim(p).length===1&&isZero(p[0]);
 const padd=(a:Poly,b:Poly):Poly=>trim(Array.from({length:Math.max(a.length,b.length)},(_,i)=>t.add(a[i]||z,b[i]||z)));
 const pneg=(a:Poly):Poly=>a.map(t.neg);
 const psub=(a:Poly,b:Poly):Poly=>padd(a,pneg(b));
 const pmul=(a:Poly,b:Poly):Poly=>{
  if(pzero(a)||pzero(b))return [z];
  if(a.length+b.length>7)throw Error('Il risultante supera il grado verificabile.');
  const out=Array.from({length:a.length+b.length-1},()=>z);
  a.forEach((v,i)=>b.forEach((w,j)=>{out[i+j]=t.add(out[i+j],t.mul(v,w));}));
  if(out.some(v=>t.qText(v).length>250))throw Error('Il risultante ha coefficienti troppo grandi per il controllo esatto.');
  return trim(out);
 };
 const pscale=(p:Poly,n:Q):Poly=>trim(p.map(v=>t.mul(v,n)));
 const pdiv=(a:Poly,b:Poly):{quotient:Poly;remainder:Poly}=>{
  const divisor=trim(b);if(pzero(divisor))throw Error('Divisione polinomiale per zero.');
  let r=trim(a);const out=Array.from({length:Math.max(1,r.length-divisor.length+1)},()=>z);
  while(!pzero(r)&&r.length>=divisor.length){
   const k=r.length-divisor.length,c=t.div(r.at(-1)!,divisor.at(-1)!);out[k]=t.add(out[k],c);
   const next=r.slice();for(let i=0;i<divisor.length;i++)next[k+i]=t.sub(next[k+i],t.mul(c,divisor[i]));r=trim(next);
  }
  return {quotient:trim(out),remainder:r};
 };
 const pgcd=(a:Poly,b:Poly):Poly=>{
  let x=trim(a),y=trim(b),steps=0;
  while(!pzero(y)){if(++steps>10)throw Error('MCD polinomiale non verificabile.');const r=pdiv(x,y).remainder;x=y;y=r;}
  if(pzero(x))return [z];return pscale(x,t.div(one,x.at(-1)!));
 };
 return {z,one,empty,isZero,ring,trim,pzero,padd,pneg,psub,pmul,pscale,pdiv,pgcd};
}

type Ops = ReturnType<typeof structure>;

/** Due equazioni separate da ';': niente inferenze silenziose dall'input. */
function readSystem(original:string,t:Tools,o:Ops):Prepared {
 const source=original.trim();if(source.length>500)throw Error('Il sistema è troppo lungo: usa al massimo 500 caratteri.');
 const parts=source.split(';').map(x=>x.trim());
 if(parts.length!==2||parts.some(x=>!x))throw Error('Scrivi due equazioni separate da ;, per esempio x^2+y^2=5; x-y=1.');
 const read=(text:string):Bi=>{
  const sides=text.split('=');if(sides.length!==2||sides.some(s=>!s.trim()))throw Error('Ogni equazione del sistema deve avere due membri e un solo segno =.');
  const left=t.parse(sides[0],o.ring),right=t.parse(sides[1],o.ring);
  return o.ring.add(left,o.ring.neg(right));
 };
 return {f:read(parts[0]),g:read(parts[1]),first:parts[0],second:parts[1]};
}

function analyze(data:Prepared,t:Tools,o:Ops):Analysis {
 let f=data.f,g=data.g;
 // Se è presente y² scelgo una prima equazione con coefficiente costante
 // non nullo; scambiare le equazioni preserva esattamente il sistema.
 if(o.isZero(f[5])&&!o.isZero(g[5]))[f,g]=[g,f];
 let b=o.trim([f[2],f[4]]),c=o.trim([f[0],f[1],f[3]]);
 let e=o.trim([g[2],g[4]]),h=o.trim([g[0],g[1],g[3]]);
 if(o.isZero(f[5])&&o.isZero(g[5])&&o.pzero(b)&&!o.pzero(e)){
  [f,g]=[g,f];b=o.trim([f[2],f[4]]);c=o.trim([f[0],f[1],f[3]]);
  e=o.trim([g[2],g[4]]);h=o.trim([g[0],g[1],g[3]]);
 }
 const a=f[5],d=g[5];
 if(!o.isZero(a)){
  const L=o.psub(o.pscale(e,a),o.pscale(b,d));
  const K=o.psub(o.pscale(h,a),o.pscale(c,d));
  const R=o.padd(o.psub(o.pscale(o.pmul(K,K),a),o.pmul(o.pmul(b,K),L)),o.pmul(c,o.pmul(L,L)));
  return {kind:'quadratic',f,g,a,d,b,c,e,h,L,K,R};
 }
 if(o.pzero(b)&&o.pzero(e)){
  return {kind:'independent',f,g,a,d,b,c,e,h,L:[o.z],K:[o.z],R:o.pgcd(c,h)};
 }
 const R=o.psub(o.pmul(b,h),o.pmul(e,c));
 return {kind:'linear',f,g,a,d,b,c,e,h,L:b,K:c,R};
}

function polyText(p:Poly,t:Tools,o:Ops,variable='x'):string {
 const values=o.trim(p),parts:string[]=[];
 for(let i=values.length-1;i>=0;i--){const v=values[i];if(o.isZero(v))continue;
  const mag=t.q(v.n<0n?-v.n:v.n,v.d),sign=v.n<0n?'-':parts.length?'+':'';
  const power=i===0?'':i===1?variable:`${variable}^{${i}}`;
  const coeff=power&&mag.n===mag.d?'':t.qLatex(mag);
  parts.push(sign+coeff+power);
 }
 return parts.join('')||'0';
}
function biText(p:Bi,t:Tools,o:Ops):string {
 const parts:string[]=[];
 for(const i of [3,4,5,1,2,0]){const v=p[i];if(o.isZero(v))continue;
  const mag=t.q(v.n<0n?-v.n:v.n,v.d),sign=v.n<0n?'-':parts.length?'+':'';
  const [x,y]=powers[i],m=(x?(x===1?'x':`x^{${x}}`):'')+(y?(y===1?'y':`y^{${y}}`):'');
  const coeff=m&&mag.n===mag.d?'':t.qLatex(mag);parts.push(sign+coeff+m);
 }
 return parts.join('')||'0';
}
function polynomialAt(p:Poly, x:Complex,t:Tools,o:Ops):Complex {
 let value=t.complex(t.f(o.z));
 for(let i=p.length-1;i>=0;i--)value=t.cAdd(t.cMul(value,x),t.complex(t.f(p[i])));
 return value;
}
/** Riconosce somme al livello principale del LaTeX generato dal motore.
 * Non interpreta né modifica la notazione inserita dallo studente. */
function hasTopLevelSum(source:string):boolean {
 let braces=0,round=0;
 for(let i=0;i<source.length;i++){
  const c=source[i];
  if(c==='{')braces++;else if(c==='}')braces--;
  else if(braces===0&&c==='(')round++;else if(braces===0&&c===')')round--;
  else if(braces===0&&round===0&&i>0&&(c==='+'||c==='-'))return true;
 }
 return false;
}

/** Composizione di una equazione in y senza parentesi attorno a singoli
 * numeri; i coefficienti composti restano raggruppati. */
function equationInY(linear:string,constant:string,quadratic?:string,keepZeroLinear=false):string {
 const parts:string[]=[];
 const append=(part:string)=>{if(part)parts.push((parts.length&&!part.startsWith('-')?'+':'')+part);};
 const withVariable=(coefficient:string,variable:string,keepZero=false)=>{
  if(coefficient==='0')return keepZero?`0${variable}`:'';
  if(coefficient==='1')return variable;
  if(coefficient==='-1')return `-${variable}`;
  return (hasTopLevelSum(coefficient)?`\\left(${coefficient}\\right)`:coefficient)+variable;
 };
 if(quadratic!==undefined)append(withVariable(quadratic,'y^{2}'));
 append(withVariable(linear,'y',keepZeroLinear));
 if(constant!=='0')append(constant);
 return `${parts.join('')||'0'}=0`;
}

/** Mantiene il raggruppamento quando serve: (−2)², 2·(−2) e somme
 * complesse restano integri. Un singolo numero positivo o negativo non
 * viene invece racchiuso due volte. */
function substitutedX(p:Poly,x:Complex,t:Tools,o:Ops):string {
 const parts:string[]=[],value=t.cLatex(x),compound=hasTopLevelSum(value),negative=value.startsWith('-');
 for(let i=p.length-1;i>=0;i--){const coefficient=p[i];if(o.isZero(coefficient))continue;
  const magnitude=t.q(coefficient.n<0n?-coefficient.n:coefficient.n,coefficient.d);
  const sign=coefficient.n<0n?'-':parts.length?'+':'';
  const prefix=i===0||magnitude.n!==magnitude.d?t.qLatex(magnitude):'';
  if(i===0){parts.push(sign+prefix);continue;}
  // Un valore con radicale o frazione può contenere più fattori: quando
  // viene elevato a potenza la base completa deve rimanere raggruppata.
  const grouped=compound||(i>1&&!/^\d+$/.test(value))||(negative&&(!!prefix||sign==='-'));
  const atom=grouped?`\\left(${value}\\right)`:value;
  const power=atom+(i===1?'':`^{${i}}`);
  // + (−numero) con coefficiente uno diventa direttamente −numero.
  const separator=sign==='+'&&negative&&!grouped?'':sign;
  parts.push(separator+prefix+(prefix?'\\cdot ':'')+power);
 }
 return parts.join('')||'0';
}
function specializedEquation(poly:Bi,x:Complex,t:Tools,o:Ops):string {
 const b=o.trim([poly[2],poly[4]]),c=o.trim([poly[0],poly[1],poly[3]]);
 return equationInY(substitutedX(b,x,t,o),substitutedX(c,x,t,o),t.qLatex(poly[5]));
}
function biAt(p:Bi,x:Complex,y:Complex,t:Tools,o:Ops):Complex {
 const X=[t.complex(t.f(o.one)),x,t.cMul(x,x)];
 const Y=[t.complex(t.f(o.one)),y,t.cMul(y,y)];
 let value=t.complex(t.f(o.z));
 for(let i=0;i<6;i++)if(!o.isZero(p[i]))value=t.cAdd(value,t.cMul(t.complex(t.f(p[i])),t.cMul(X[powers[i][0]],Y[powers[i][1]])));
 return value;
}
function substituted(p:Bi,x:Complex,y:Complex,t:Tools,o:Ops):string {
 const parts:string[]=[];const xx=`\\left(${t.cLatex(x)}\\right)`,yy=`\\left(${t.cLatex(y)}\\right)`;
 for(const i of [3,4,5,1,2,0]){const value=p[i];if(o.isZero(value))continue;
  const mag=t.q(value.n<0n?-value.n:value.n,value.d),sign=value.n<0n?'-':parts.length?'+':'';
  const [xp,yp]=powers[i],vars=(xp?`${xx}${xp===2?'^{2}':''}`:'')+(yp?`${yy}${yp===2?'^{2}':''}`:'');
  const coeff=vars&&mag.n===mag.d?'':t.qLatex(mag);
  parts.push(sign+coeff+(coeff&&vars?'\\cdot ':'')+vars);
 }
 return parts.join('')||'0';
}
function isReal(v:Complex,t:Tools,o:Ops):boolean{return t.cEq(t.complex(v.im),t.complex(t.f(o.z)));}
function asComplex(v:Q,t:Tools):Complex{return t.complex(t.f(v));}

/** Radici esatte di un polinomio di grado <=2 con coefficienti nel campo
 * corrente. Se la radice non appartiene al campo supportato, il chiamante
 * ripiega sull'insieme simbolico completo anziché perdere soluzioni. */
function solveSmall(p:Complex[],domain:Domain,t:Tools,o:Ops):Complex[]|null {
 const zero=asComplex(o.z,t),one=asComplex(o.one,t),v=p.slice();
 while(v.length>1&&t.cEq(v.at(-1)!,zero))v.pop();
 if(v.length===1)return t.cEq(v[0],zero)?null:[];
 if(v.length===2){const x=t.cDiv(t.cNeg(v[0]),v[1]);return domain==='real'&&!isReal(x,t,o)?[]:[x];}
 if(v.length!==3)throw Error('Grado superiore al secondo nella sostituzione.');
 const [c,b,a]=v,four=asComplex(t.q(4),t),two=asComplex(t.q(2),t);
 const D=t.cAdd(t.cMul(b,b),t.cNeg(t.cMul(four,t.cMul(a,c))));
 if(domain==='real'){
  if(!isReal(D,t,o))throw Error('Discriminante non reale nel percorso reale.');
  if(t.signField(D.re)<0)return [];
 }
 const sqrt=t.cRoot(D,2),den=t.cMul(two,a),minusB=t.cNeg(b);
 const first=t.cDiv(t.cAdd(minusB,sqrt),den),second=t.cDiv(t.cAdd(minusB,t.cNeg(sqrt)),den);
 if(domain==='real'&&(!isReal(first,t,o)||!isReal(second,t,o)))throw Error('Radici non reali nel percorso reale.');
 return t.cEq(first,second)?[first]:[first,second];
}

function abs(n:bigint):bigint{return n<0n?-n:n;}
function gcd(a:bigint,b:bigint):bigint {a=abs(a);b=abs(b);while(b){const r=a%b;a=b;b=r;}return a||1n;}
function integerSqrt(n:bigint):bigint {if(n<0n)throw Error('Radice non reale.');if(n<2n)return n;let lo=0n,hi=1n<<BigInt(Math.ceil(n.toString(2).length/2)+1);while(hi-lo>1n){const m=(lo+hi)/2n;if(m*m<=n)lo=m;else hi=m;}return lo;}
function divisors(n:bigint):bigint[] {n=abs(n);const out:bigint[]=[];for(let i=1n;i*i<=n;i++)if(n%i===0n){out.push(i);if(i*i!==n)out.push(n/i);}return out;}

/** Fattorizza un quartico razionale, quando possibile, in due quadratiche
 * razionali. Gauss: i fattori primitivi possono essere cercati negli interi.
 * Sia in caso di fallimento sia oltre i limiti si torna al risultato simbolico. */
function quarticFactors(p:Poly,t:Tools,o:Ops):[Poly,Poly]|null {
 if(o.trim(p).length!==5||!p[0].n)return null;
 let lcm=1n;for(const q of p){lcm=lcm/gcd(lcm,q.d)*q.d;if(lcm>1_000_000n)return null;}
 let values=p.map(q=>q.n*(lcm/q.d));const content=values.reduce((g,n)=>gcd(g,n),0n);
 values=values.map(n=>n/content);if(values.some(n=>abs(n)>1_000_000n))return null;
 const [E,D,C,B,A]=values;
 const leads=divisors(A),constants=divisors(E);if(leads.length*constants.length*4>25_000)return null;
 function accept(u:bigint,v:bigint,w:bigint,s:bigint,r:bigint,z:bigint):[Poly,Poly]|null{
  if(u*s!==A||u*r+s*v!==B||u*z+v*r+w*s!==C||v*z+w*r!==D||w*z!==E)return null;
  return [[t.q(w),t.q(v),t.q(u)],[t.q(z),t.q(r),t.q(s)]];
 }
 for(const lu of leads)for(const wu of constants)for(const su of [1n,-1n])for(const sw of [1n,-1n]){
  const u=lu*su,w=wu*sw,s=A/u,z=E/w,det=s*w-u*z;
  if(det){
   const nv=B*w-u*D,nr=s*D-B*z;if(nv%det||nr%det)continue;
   const found=accept(u,nv/det,w,s,nr/det,z);if(found)return found;
  }else{
   // s*v²-B*v+u*(C-u*z-w*s)=0; anche qui richiedo radice intera esatta.
   const disc=B*B-4n*s*u*(C-u*z-w*s);if(disc<0n)continue;
   const square=integerSqrt(disc);if(square*square!==disc)continue;
   for(const root of [square,-square]){
    const numerator=B+root,denominator=2n*s;if(!denominator||numerator%denominator)continue;
    const v=numerator/denominator,rem=B-s*v;if(rem%u)continue;
    const found=accept(u,v,w,s,rem/u,z);if(found)return found;
   }
  }
 }
 return null;
}
function factors(p:Poly,t:Tools,o:Ops):Poly[]|null {
 const value=o.trim(p),degree=value.length-1;
 if(degree<=0)return o.pzero(value)?null:[];
 if(degree<=2)return [value];
 let root:Q|null=null;try{root=t.rationalRoot(value);}catch{/* oltre i limiti: provo i fattori quadratici */}
 if(root){
  const remaining=factors(t.divideByLinear(value,root),t,o);
  return remaining?[ [t.neg(root),o.one],...remaining ]:null;
 }
 if(degree===4){const split=quarticFactors(value,t,o);if(split)return split;}
 return null;
}
function rootCandidates(p:Poly,domain:Domain,t:Tools,o:Ops):{roots:Complex[];factors:Poly[]}|null {
 const fact=factors(p,t,o);if(!fact)return null;
 const roots:Complex[]=[];
 for(const factor of fact){
  const current=solveSmall(factor.map(q=>asComplex(q,t)),domain,t,o);if(current===null)return null;
  for(const root of current)if(!roots.some(existing=>t.cEq(existing,root)))roots.push(root);
 }
 return {roots,factors:fact};
}
type Pair={x:Complex;y:Complex};
function explicitSolutions(a:Analysis,domain:Domain,t:Tools,o:Ops):{pairs:Pair[];factorList:Poly[]}|null {
 // Se L è identicamente nullo, la sottrazione dà K=0; usare K evita
 // un risultante quadratico superfluo e non divide mai per zero.
 const eliminated=a.kind==='quadratic'&&o.pzero(a.L)?a.K:a.R;
 const candidate=rootCandidates(eliminated,domain,t,o);if(!candidate)return null;
 const pairs:Pair[]=[],zero=asComplex(o.z,t);
 for(const x of candidate.roots){
  // Le due equazioni specializzate conservano i coefficienti originali:
  // anche gli zeri del coefficiente principale vengono esaminati, non divisi.
  const f=[polynomialAt(a.c,x,t,o),polynomialAt(a.b,x,t,o),asComplex(a.a,t)];
  const g=[polynomialAt(a.h,x,t,o),polynomialAt(a.e,x,t,o),asComplex(a.d,t)];
  let ys:Complex[]|null;
  if(!t.cEq(f[2],zero)||!t.cEq(g[2],zero)){
   let first=f,second=g;if(t.cEq(first[2],zero))[first,second]=[second,first];
   const L=t.cAdd(t.cMul(first[2],second[1]),t.cNeg(t.cMul(second[2],first[1])));
   const K=t.cAdd(t.cMul(first[2],second[0]),t.cNeg(t.cMul(second[2],first[0])));
   if(!t.cEq(L,zero))ys=[t.cDiv(t.cNeg(K),L)];
   else if(!t.cEq(K,zero))ys=[];
   else ys=solveSmall(first,domain,t,o);
  }else if(!t.cEq(f[1],zero))ys=[t.cDiv(t.cNeg(f[0]),f[1])];
  else if(!t.cEq(g[1],zero))ys=[t.cDiv(t.cNeg(g[0]),g[1])];
  else if(t.cEq(f[0],zero)&&t.cEq(g[0],zero))ys=null;
  else ys=[];
  if(ys===null)return null; // una retta verticale di soluzioni
  for(const y of ys){
   if(domain==='real'&&!isReal(y,t,o))continue;
   if(!t.cEq(biAt(a.f,x,y,t,o),zero)||!t.cEq(biAt(a.g,x,y,t,o),zero))continue;
   if(!pairs.some(pair=>t.cEq(pair.x,x)&&t.cEq(pair.y,y)))pairs.push({x,y});
  }
 }
 return {pairs,factorList:candidate.factors};
}

function choice(title:string,prompt:string,expected:string,options:string[],operation:string,progress:string):Step {
 return {title,prompt,expected,options,kind:'choice',operationLatex:operation,solvedLeftLatex:operation,progressLatex:progress};
}
function numeric(title:string,prompt:string,expected:string,domain:Domain,operation:string,left:string,progress:string,formula?:string):Step {
 return {title,prompt,expected,kind:domain==='complex'?'complex':'number',operationLatex:operation,solvedLeftLatex:left,progressLatex:progress,...(formula?{formula,formulaLabel:'PROMEMORIA'}:{})};
}
function systemTex(a:Bi,b:Bi,t:Tools,o:Ops):string{return `\\begin{cases}${biText(a,t,o)}=0\\\\${biText(b,t,o)}=0\\end{cases}`;}

/** Certificato controllabile indipendentemente, privo di dati personali. */
export function systemCertificate(original:string,t:Tools):{kind:string;f:string[];g:string[];L:string[];K:string[];R:string[]} {
 const o=structure(t),source=readSystem(original,t,o),a=analyze(source,t,o),txt=(p:Q[])=>p.map(t.qText);
 return {kind:a.kind,f:txt(a.f),g:txt(a.g),L:txt(a.L),K:txt(a.K),R:txt(a.R)};
}

function symbolicSolution(a:Analysis,domain:Domain,t:Tools,o:Ops):string {
 const field=domain==='real'?'\\mathbb{R}':'\\mathbb{C}';
 const R=polyText(a.R,t,o,'t'),L=polyText(a.L,t,o,'t'),K=polyText(a.K,t,o,'t');
 if(a.kind==='independent'){
  if(o.pzero(a.R))return `\\left\\{(t,s)\\in${field}^{2}\\mid t,s\\in${field}\\right\\}`;
  if(o.trim(a.R).length===1)return '\\varnothing';
  return `\\left\\{(t,s)\\in${field}^{2}\\mid ${R}=0\\right\\}`;
 }
 const rows:string[]=[];
 if(!o.pzero(a.L)){
  rows.push(`S_{1}=\\left\\{\\left(t,-\\dfrac{K(t)}{L(t)}\\right)\\;\\middle|\\;t\\in${field},\\ R(t)=0,\\ L(t)\\ne0\\right\\}`);
 }
 // Se gcd(L,K) è costante, non può esistere alcun ramo eccezionale.
 const common=o.pgcd(a.L,a.K),hasException=o.pzero(common)||o.trim(common).length>1;
 if(hasException){
  if(a.kind==='quadratic'){
   const b=polyText(a.b,t,o,'t'),c=polyText(a.c,t,o,'t'),aq=t.qLatex(a.a);
   const D=`D(t)=(${b})^{2}-4\\cdot(${aq})\\cdot(${c})`;
   rows.push(`S_{2}=\\left\\{\\left(t,\\dfrac{-B(t)\\pm\\sqrt{D(t)}}{2\\cdot(${aq})}\\right)\\;\\middle|\\;t\\in${field},\\ L(t)=K(t)=0${domain==='real'?',\\ D(t)\\ge0':''}\\right\\}`);
   rows.push(`B(t)=${b},\\quad ${D}`);
  }else{
   const e=polyText(a.e,t,o,'t'),h=polyText(a.h,t,o,'t');
   rows.push(`S_{2}=\\left\\{\\left(t,-\\dfrac{H(t)}{E(t)}\\right)\\;\\middle|\\;t\\in${field},\\ L(t)=K(t)=0,\\ E(t)\\ne0\\right\\}`);
   rows.push(`S_{3}=\\left\\{(t,s)\\in${field}^{2}\\;\\middle|\\;L(t)=K(t)=E(t)=H(t)=0\\right\\}`);
   rows.push(`E(t)=${e},\\quad H(t)=${h}`);
  }
 }
 if(!rows.length)return '\\varnothing';
 const labels=[!o.pzero(a.L)?'S_{1}':'',hasException?'S_{2}':'',hasException&&a.kind==='linear'?'S_{3}':''].filter(Boolean);
 rows.push(`S=${labels.join('\\cup ')}`);
 rows.push(`L(t)=${L},\\quad K(t)=${K}`);
 if(!o.pzero(a.L))rows.push(`R(t)=${R}`);
 return `\\begin{gathered}${rows.join('\\\\')}\\end{gathered}`;
}

export function solveQuadraticSystem(original:string,domain:Domain,t:Tools):Exercise {
 const o=structure(t),source=readSystem(original,t,o),a=analyze(source,t,o);
 const originalTex=equationToLatex(original),standard=systemTex(a.f,a.g,t,o);
 const family=`Sistema polinomiale fino al secondo grado ${domain==='complex'?'nei numeri complessi':'nei numeri reali'}`;
 const steps:Step[]=[choice('Riconosco il sistema','Come preparo entrambe le equazioni per confrontarle?',
  'Porto entrambi i membri a sinistra e mantengo le due equazioni',
  ['Porto entrambi i membri a sinistra e mantengo le due equazioni','Ignoro una delle due equazioni','Sommo sempre tutte le soluzioni'],originalTex,standard)];
 if(a.kind==='independent'){
  const common=polyText(a.R,t,o),progress=o.pzero(a.R)?'0=0':`${common}=0`;
  steps.push(choice('Incognita libera','Le equazioni non dipendono da y. Come tratto y?',
   'y è libera per ogni x che soddisfa entrambe le equazioni',
   ['y è libera per ogni x che soddisfa entrambe le equazioni','Pongo sempre y uguale a zero','Scelgo y prima di controllare x'],standard,progress));
  steps.push(choice('Verifica','Come controllo il risultato?',
   'Sostituisco x in entrambe le equazioni e ricordo che y è libera',
   ['Sostituisco x in entrambe le equazioni e ricordo che y è libera','Controllo una sola equazione','Ignoro il caso senza soluzioni'],progress,progress));
  return {original,family,steps,answers:[],answerLatex:[],solutionLatex:symbolicSolution(a,domain,t,o)};
 }
 const L=polyText(a.L,t,o),K=polyText(a.K,t,o),R=polyText(a.R,t,o);
 const linear=equationInY(L,K,undefined,o.pzero(a.L)),resultant=`${R}=0`;
 steps.push(choice('Elimino la potenza di y',a.kind==='quadratic'?'Come posso eliminare il termine y² combinando le due equazioni?':'Come preparo l’equazione lineare in y?',
  a.kind==='quadratic'?'Moltiplico e sottraggo le equazioni con coefficienti adatti':'Individuo il coefficiente di y e il termine restante',
  a.kind==='quadratic'?['Moltiplico e sottraggo le equazioni con coefficienti adatti','Cancello y² senza modificare l’altra equazione','Divido sempre per zero']:['Individuo il coefficiente di y e il termine restante','Pongo sempre y uguale a zero','Ignoro la seconda equazione'],standard,linear));
 const alwaysZero=o.pzero(a.L);
 if(alwaysZero){
  steps.push(choice('Coefficiente nullo','Il coefficiente di y nella combinazione ottenuta è zero. Come procedo?',
   'Non divido per zero e considero il termine restante',
   ['Non divido per zero e considero il termine restante','Divido comunque per zero','Elimino la seconda equazione'],linear,linear));
 }else{
  steps.push(choice('Distinguo i casi','Prima di dividere per il coefficiente di y, quale controllo faccio?',
   'Distinguo coefficiente diverso da zero e coefficiente uguale a zero',
   ['Distinguo coefficiente diverso da zero e coefficiente uguale a zero','Divido anche se il coefficiente è zero','Scarto il caso in cui il coefficiente è zero'],linear,`${L}\\ne0\\quad\\text{oppure}\\quad ${L}=0`));
 }
 const eliminated=alwaysZero?`${K}=0`:resultant;
 if(alwaysZero){
  steps.push(choice('Elimino y','Il coefficiente di y è sempre zero. Quale condizione ricavo e come proseguo?',
   'Pongo a zero il termine restante e torno alle equazioni del sistema',
   ['Pongo a zero il termine restante e torno alle equazioni del sistema','Divido per il coefficiente nullo','Scarto tutti i valori di x'],linear,eliminated));
 }else{
  steps.push(choice('Elimino y','Nel caso in cui il coefficiente sia diverso da zero, come posso ottenere un’equazione nella sola x?',
   'Isolo y e sostituisco nell’altra equazione',
   ['Isolo y e sostituisco nell’altra equazione','Sostituisco sempre y con zero','Ignoro le condizioni'],linear,resultant));
 }
 let explicit:ReturnType<typeof explicitSolutions>=null;
 try{explicit=explicitSolutions(a,domain,t,o);}catch{/* il percorso simbolico conserva tutti i rami */}
 if(explicit){
  let xOperation=eliminated;
  if(explicit.factorList.length>1){
   const factorLine=explicit.factorList.map(p=>`\\left(${polyText(p,t,o)}\\right)`).join('')+'=0';
   steps.push(choice('Scompongo il polinomio','Come posso trattare un prodotto di fattori uguale a zero?',
    'Pongo a zero ciascun fattore',['Pongo a zero ciascun fattore','Pongo tutti i fattori uguali a uno','Cancello un fattore a scelta'],eliminated,factorLine));
   xOperation=factorLine;
  }
  for(let i=0;i<explicit.pairs.length;i++){
   const pair=explicit.pairs[i],x=t.cText(pair.x),y=t.cText(pair.y),xTex=t.cLatex(pair.x),yTex=t.cLatex(pair.y);
   const xline=`x_{${i+1}}=${xTex}`,pairline=`(x,y)=\\left(${xTex},${yTex}\\right)`;
   // Non proporre la formula del secondo grado per un'equazione lineare:
   // compare solo quando il fattore che genera questa x è quadratico.
   const quadraticFactor=explicit.factorList.some(factor=>o.trim(factor).length===3&&
    t.cEq(polynomialAt(factor,pair.x,t,o),asComplex(o.z,t)));
   const quadraticReminder=quadraticFactor?'Ax^{2}+Bx+C=0\\quad\\Rightarrow\\quad x=\\dfrac{-B\\pm\\sqrt{B^{2}-4AC}}{2A}':undefined;
   steps.push(numeric(`Coppia ${i+1} · x`,'Trovo un valore di x dall’equazione eliminata; verifico poi se permette una coppia nel sistema.',x,domain,xOperation,`x_{${i+1}}`,xline,quadraticReminder));
   const zero=asComplex(o.z,t),lValue=polynomialAt(a.L,pair.x,t,o);
   // Nel ramo L(x)=0 non si può isolare y dalla combinazione nulla:
   // uso una delle equazioni originali specializzata al valore già trovato.
   const yOp=!t.cEq(lValue,zero)
    ?equationInY(substitutedX(a.L,pair.x,t,o),substitutedX(a.K,pair.x,t,o))
    :specializedEquation(a.kind==='quadratic'||!t.cEq(polynomialAt(a.b,pair.x,t,o),zero)?a.f:a.g,pair.x,t,o);
   steps.push(numeric(`Coppia ${i+1} · y`,'Uso il valore di x già trovato nelle equazioni per calcolare il valore corrispondente di y.',y,domain,yOp,`y_{${i+1}}`,pairline));
  }
  for(let i=0;i<explicit.pairs.length;i++){
   const pair=explicit.pairs[i];
   for(const [j,poly] of [a.f,a.g].entries()){
    const op=substituted(poly,pair.x,pair.y,t,o);
    steps.push(numeric(`Verifica coppia ${i+1} · equazione ${j+1}`,
     'Sostituisco entrambi i valori nella corrispondente equazione e calcolo il primo membro portato a zero.',
     '0',domain,op,op,'0=0'));
   }
  }
  if(!explicit.pairs.length){
   steps.push(choice('Verifica','Dopo aver controllato entrambe le equazioni e i casi del coefficiente nullo, quale conclusione è corretta?',
    domain==='real'?'Nessuna coppia reale soddisfa il sistema':'Nessuna coppia complessa soddisfa il sistema',
    domain==='real'?['Nessuna coppia reale soddisfa il sistema','Tutte le coppie reali soddisfano il sistema']:['Nessuna coppia complessa soddisfa il sistema','Tutte le coppie complesse soddisfano il sistema'],resultant,'\\varnothing'));
   return {original,family,steps,answers:[],answerLatex:[],note:domain==='real'?'Nessuna soluzione reale':'Nessuna soluzione complessa'};
  }
  const answers=explicit.pairs.map(v=>`${t.cText(v.x)};${t.cText(v.y)}`);
  const answerLatex=explicit.pairs.map(v=>`\\left(${t.cLatex(v.x)},${t.cLatex(v.y)}\\right)`);
  const solutionLatex=`\\begin{gathered}${answerLatex.map(v=>`(x,y)=${v}`).join('\\\\')}\\end{gathered}`;
  return {original,family,steps,answers,answerLatex,solutionLatex};
 }
 // Per il risultante non scomponibile, o per radicali algebrici non ancora
 // calcolabili nel campo, una descrizione tramite radici/parametri è esatta.
 steps.push(choice('Descrivo le radici','Se il polinomio non si scompone nei campi disponibili, come posso indicare i valori senza approssimarli?',
  'Come radici esatte del polinomio, mantenendo tutti i casi',
  ['Come radici esatte del polinomio, mantenendo tutti i casi','Elimino le radici che non conosco','Approssimo e dichiaro esatta l’approssimazione'],eliminated,eliminated));
 // F e G sono i primi membri delle due equazioni normalizzate. Le
 // identità verificano il risultante e il ramo eccezionale senza divisioni
 // indebite, anche quando le soluzioni restano in forma simbolica.
 const member=(leading:Q,b:Poly,c:Poly)=>{
  const terms:string[]=[];
  if(!o.isZero(leading))terms.push(`\\left(${t.qLatex(leading)}\\right)y^{2}`);
  if(!o.pzero(b))terms.push(`\\left(${polyText(b,t,o)}\\right)y`);
  if(!o.pzero(c))terms.push(`\\left(${polyText(c,t,o)}\\right)`);
  return terms.join('+')||'0';
 };
 const proof:string[]=[
  '\\text{F e G: primi membri portati a zero}',
  `F(x,y)=${member(a.a,a.b,a.c)}`,
  `G(x,y)=${member(a.d,a.e,a.h)}`,
  `L(x)=${L}`,
  `K(x)=${K}`,
 ];
 if(!alwaysZero)proof.push(`R(x)=${R}`);
 if(a.kind==='quadratic'){
  if(!alwaysZero)proof.push('L\\ne0:\\quad L^{2}F\\!\\left(x,-\\dfrac{K}{L}\\right)=R');
  proof.push(`\\left(${t.qLatex(a.a)}\\right)G-\\left(${t.qLatex(a.d)}\\right)F=Ly+K`);
  proof.push('L=K=0:\\quad F=0\\Rightarrow G=0');
 }else{
  proof.push('L\\ne0:\\quad F\\!\\left(x,-\\dfrac{K}{L}\\right)=0');
  proof.push('L\\ne0:\\quad L G\\!\\left(x,-\\dfrac{K}{L}\\right)=R');
  proof.push('L=K=0:\\quad F=0\\;\\text{e controllo}\\;G=0');
 }
 const verification=`\\begin{gathered}${proof.join('\\\\')}\\end{gathered}`;
 steps.push(choice('Verifica','F e G sono i primi membri portati a zero. Come controllo anche il caso in cui il coefficiente di y è zero?',
  'Controllo il ramo nullo separatamente e sostituisco nelle due equazioni',
  ['Controllo il ramo nullo separatamente e sostituisco nelle due equazioni','Divido per il coefficiente nullo','Ignoro il secondo membro'],linear,verification));
 return {original,family,steps,answers:[],answerLatex:[],solutionLatex:symbolicSolution(a,domain,t,o),
  note:undefined};
}

