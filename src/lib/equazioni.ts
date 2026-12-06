/* Motore locale: razionali esatti e radicali quadratici. Nessun campionamento
   numerico viene usato per dichiarare corretto un risultato. */
import { groupImplicitColonDivisors, normalizeKeyboardNotation } from './keyboardNotation';
import { periodicToFractionNotation } from './periodicNotation';
import { equationToLatex } from './equationNotationLatex';
import { buildIsolatedPolynomial, buildConditionalIsolatedPolynomial, type PolynomialCondition } from './generalPolynomial';
import { removeForbiddenPolynomialFactors, isolateRealPolynomialRoots, polynomialSignAtIsolatedRoot, type RootInterval } from './algebraicRoots';
import { exponentialByLogs, linearLogarithm, positiveBasePowerLatex, trigonometricByInverse } from './symbolicElementary';
import { hasParameters, solveParametric, parametricCertificate as makeParametricCertificate } from './parametricEquations';
import { solveParametricFunction, parametricFunctionCertificate as makeParametricFunctionCertificate } from './parametricFunctions';
import { solveComplexBinomial, complexBinomialCertificate as makeComplexBinomialCertificate } from './complexBinomials';
import { solveQuadraticSystem, systemCertificate as makeSystemCertificate } from './quadraticSystems';
import { solveGaussianSystem, gaussianSystemCertificate as makeGaussianSystemCertificate } from './gaussianSystems';
import { solveNonlinearParametric, nonlinearParametricCertificate as makeNonlinearParametricCertificate } from './nonlinearParametric';
import { solveExtendedSystem, extendedSystemCertificate as makeExtendedSystemCertificate } from './extendedSystems';
import { solveTriangularSystem, triangularCertificate as makeTriangularCertificate } from './triangularSystems';
import { solveThreeVariableSystem, threeVariableCertificate as makeThreeVariableCertificate } from './triangularThreeSystems';
import { solveFactoredParametric, factoredParametricCertificate as makeFactoredParametricCertificate } from './factoredParametric';
import { guidedNormalization } from './guidedNormalization';
import { guidedFractionSums } from './guidedFractionSums';
import { readSimplePolynomial, simplePolynomialText } from './simplePolynomial';
import { symbolicEnvironment } from './symbolicRational';
import { guidedPolynomialDivision } from './guidedPolynomialDivision';
import { isQuadraticCoefficientA, QUADRATIC_COEFFICIENT_A_PROMPT } from './quadraticCoefficientGuide';
import { replaceXWithT, solveFractionalSingleRadical, solveRadicalSubstitution, solveTwoSquareRoots, wrapBareRadicals, type RadicalTools } from './radicalEquations';
import { intermediateRationalPowerRoot, solveAffinePowerFallback, solvePowerSubstitution, type PowerSubTools } from './powerSubstitution';

export type Q = { n: bigint; d: bigint };
const abs = (n: bigint) => n < 0n ? -n : n;
function gcd(a: bigint, b: bigint): bigint { a=abs(a); b=abs(b); while(b){const t=a%b;a=b;b=t;} return a||1n; }
export function q(n: bigint|number, d: bigint|number=1): Q { let a=BigInt(n),b=BigInt(d); if(!b)throw Error('Divisione per zero.'); if(b<0n){a=-a;b=-b;} const g=gcd(a,b); return {n:a/g,d:b/g}; }
const Q0=q(0), Q1=q(1);
export const add=(a:Q,b:Q)=>q(a.n*b.d+b.n*a.d,a.d*b.d);
export const neg=(a:Q)=>q(-a.n,a.d);
export const sub=(a:Q,b:Q)=>add(a,neg(b));
export const mul=(a:Q,b:Q)=>q(a.n*b.n,a.d*b.d);
export const div=(a:Q,b:Q)=>q(a.n*b.d,a.d*b.n);
const eq=(a:Q,b:Q)=>a.n===b.n&&a.d===b.d;
const zero=(a:Q)=>a.n===0n;
export const qText=(a:Q)=>a.d===1n?String(a.n):`${a.n}/${a.d}`;
export const qLatex=(a:Q)=>a.d===1n?String(a.n):`${a.n<0n?'-':''}\\frac{${abs(a.n)}}{${a.d}}`;
function rational(s:string):Q { if(s.length>280)throw Error('Numero troppo lungo per il controllo esatto.'); let [a,b='']=s.replace(',','.').split('.'); return q(BigInt((a||'0')+b),10n**BigInt(b.length)); }
/** L'estremo superiore dipende dalla radice cercata, non dal numero di
 * partenza: anche una potenza di indice 99 richiede poche iterazioni. */
function intRoot(n:bigint,k:number):bigint {
 if(n<0n)throw Error('Radice non reale.');
 if(!Number.isInteger(k)||k<1||k>99)throw Error('Indice della radice non supportato.');
 if(n<2n)return n;
 let lo=0n,hi=1n<<BigInt(Math.ceil(n.toString(2).length/k)+1);
 while(hi-lo>1n){const m=(lo+hi)/2n; if(m**BigInt(k)<=n)lo=m;else hi=m;}
 return lo;
}
function squareFree(n:bigint):[bigint,bigint] { if(n>1000000000000n)throw Error('Radicale troppo grande per essere verificato con sicurezza.'); let out=1n,rem=n; for(let p=2n;p*p<=rem;p++){let count=0;while(rem%p===0n){rem/=p;count++;} if(count>=2)out*=p**BigInt(Math.floor(count/2)); if(count%2){} } return [out,n/(out*out)]; }
function gcdSmall(a:number,b:number):number { let x=Math.abs(a),y=Math.abs(b); while(y){const r=x%y;x=y;y=r;} return x||1; }
function lcmSmall(a:number,b:number):number { return Math.abs(a/gcdSmall(a,b)*b); }
function factorPositiveBigInt(n:bigint):[bigint,number][] {
 if(n>1000000000000n)throw Error('Radicale troppo grande per essere verificato con sicurezza.');
 const out:[bigint,number][]=[];let rem=n;
 for(let p=2n;p*p<=rem;p++){
  if(rem%p===0n){let count=0;while(rem%p===0n){rem/=p;count++;}out.push([p,count]);}
 }
 if(rem>1n)out.push([rem,1]);
 return out;
}
function qIntPow(v:Q,exp:number):Q {
 if(!Number.isInteger(exp)||Math.abs(exp)>99)throw Error('Esponente troppo grande.');
 if(exp===0)return Q1;
 const m=BigInt(Math.abs(exp));
 const num=v.n**m,den=v.d**m;
 if(String(num).length>280||String(den).length>280)throw Error('Il risultato è troppo lungo per il controllo esatto.');
 return exp<0?q(den,num):q(num,den);
}
export type Field={a:Q,b:Q,r:bigint,k?:number}; // a+b·ᵏ√r (k>=2; k=2 se omesso)
const f=(v:Q):Field=>({a:v,b:Q0,r:1n});
function fieldIndex(v:Field):number { return !zero(v.b)&&v.r>1n?(v.k??2):2; }
function clean(v:Field):Field {
 if(zero(v.b))return f(v.a);
 if(v.r===1n)return f(add(v.a,v.b));
 const k=v.k??2;
 return k===2?{a:v.a,b:v.b,r:v.r}:{a:v.a,b:v.b,r:v.r,k};
}
/** Forma canonica unica per la radice reale positiva di indice k (2<=k<=12) di un
 * razionale positivo: riduce l'indice comune (es. ⁴√4 = √2, ⁶√8 = √2), estrae i
 * fattori k-esimi e razionalizza il denominatore per garantire unicità in fEq. */
function canonicalPositiveRoot(rad:Q,k:number):Field {
 if(rad.n<=0n)throw Error('Radicando non positivo.');
 if(eq(rad,Q1)||k===1)return f(rad);
 const pr=perfectRoot(rad,k);
 if(pr)return f(pr);
 if(k<2||k>12)throw Error('Questa radice non è una potenza razionale perfetta.');
 const numF=factorPositiveBigInt(rad.n),denF=factorPositiveBigInt(rad.d);
 let g=k;
 for(const [,e] of numF)g=gcdSmall(g,e);
 for(const [,e] of denF)g=gcdSmall(g,e);
 const kRed=k/g;
 if(kRed===1){
  let nVal=1n,dVal=1n;
  for(const [p,e] of numF)nVal*=p**BigInt(e/g);
  for(const [p,e] of denF)dVal*=p**BigInt(e/g);
  return f(q(nVal,dVal));
 }
 let outNum=1n,outDen=1n,inside=1n;
 for(const [p,rawE] of numF){
  const e=rawE/g,quo=Math.floor(e/kRed),rem=e%kRed;
  if(quo>0)outNum*=p**BigInt(quo);
  if(rem>0)inside*=p**BigInt(rem);
  if(inside>1000000000000000n)throw Error('Radicale troppo grande per essere verificato con sicurezza.');
 }
 for(const [p,rawE] of denF){
  const e=rawE/g,quo=Math.ceil(e/kRed),rem=quo*kRed-e;
  if(quo>0)outDen*=p**BigInt(quo);
  if(rem>0)inside*=p**BigInt(rem);
  if(inside>1000000000000000n)throw Error('Radicale troppo grande per essere verificato con sicurezza.');
 }
 return clean({a:Q0,b:q(outNum,outDen),r:inside,k:kRed});
}
function align(x:Field,y:Field):[Field,Field,bigint,number] {
 x=clean(x);y=clean(y);
 const xk=fieldIndex(x),yk=fieldIndex(y);
 if(!zero(x.b)&&!zero(y.b)&&(x.r!==y.r||xk!==yk))throw Error('Questa espressione contiene radicali diversi: non posso verificarla con sicurezza.');
 return [x,y,!zero(x.b)?x.r:y.r,!zero(x.b)?xk:yk];
}
function fAdd(x:Field,y:Field):Field {const [a,b,r,k]=align(x,y);return clean({a:add(a.a,b.a),b:add(a.b,b.b),r,k});}
function fNeg(x:Field):Field {return clean({a:neg(x.a),b:neg(x.b),r:x.r,k:x.k});}
function fMul(x:Field,y:Field):Field {
 x=clean(x);y=clean(y);
 if(zero(x.b)&&zero(y.b))return f(mul(x.a,y.a));
 if(zero(x.b))return clean({a:mul(x.a,y.a),b:mul(x.a,y.b),r:y.r,k:y.k});
 if(zero(y.b))return clean({a:mul(x.a,y.a),b:mul(x.b,y.a),r:x.r,k:x.k});
 if(zero(x.a)&&zero(y.a)){
  const xk=fieldIndex(x),yk=fieldIndex(y),L=lcmSmall(xk,yk);
  if(L<=12){
   const rad=mul(qIntPow(q(x.r),L/xk),qIntPow(q(y.r),L/yk));
   const rootPart=canonicalPositiveRoot(rad,L);
   return fMul(f(mul(x.b,y.b)),rootPart);
  }
 }
 const [a,b,r,k]=align(x,y);
 if(k!==2)throw Error('Questa espressione contiene prodotti di radicali non verificabili con sicurezza.');
 return clean({a:add(mul(a.a,b.a),mul(mul(a.b,b.b),q(r))),b:add(mul(a.a,b.b),mul(a.b,b.a)),r});
}
function mulExtVec(x:Q[],y:Q[],rQ:Q):Q[] {
 const k=x.length,out:Q[]=Array.from({length:k},()=>Q0);
 for(let i=0;i<k;i++)if(!zero(x[i]))for(let j=0;j<k;j++)if(!zero(y[j])){
  const prod=mul(x[i],y[j]);
  if(i+j<k)out[i+j]=add(out[i+j],prod);
  else out[i+j-k]=add(out[i+j-k],mul(prod,rQ));
 }
 return out;
}
function divExtVec(numVec:Q[],denVec:Q[],rQ:Q):Q[] {
 const k=numVec.length;
 if(denVec.every(zero))throw Error('Divisione per zero.');
 if(numVec.every(zero))return Array.from({length:k},()=>Q0);
 const mat:Q[][]=Array.from({length:k},(_,row)=>Array.from({length:k+1},(__,col)=>col===k?numVec[row]:Q0));
 for(let j=0;j<k;j++)for(let i=0;i<k;i++)if(!zero(denVec[i])){
  if(i+j<k)mat[i+j][j]=add(mat[i+j][j],denVec[i]);
  else mat[i+j-k][j]=add(mat[i+j-k][j],mul(denVec[i],rQ));
 }
 for(let col=0;col<k;col++){
  let piv=col;
  while(piv<k&&zero(mat[piv][col]))piv++;
  if(piv===k)throw Error('Divisione per zero o elemento non invertibile nell’estensione.');
  if(piv!==col){const tmp=mat[col];mat[col]=mat[piv];mat[piv]=tmp;}
  const pv=mat[col][col];
  for(let c=col;c<=k;c++)mat[col][c]=div(mat[col][c],pv);
  for(let row=0;row<k;row++)if(row!==col&&!zero(mat[row][col])){
   const factor=mat[row][col];
   for(let c=col;c<=k;c++)mat[row][c]=sub(mat[row][c],mul(factor,mat[col][c]));
  }
 }
 const sol=mat.map(row=>row[k]);
 const check=mulExtVec(denVec,sol,rQ);
 if(!check.every((c,idx)=>eq(c,numVec[idx])))throw Error('Controllo esatto della divisione non riuscito.');
 return sol;
}
function extVecToField(vec:Q[],r:bigint):Field|null {
 const k=vec.length;
 const nonZeroRad:number[]=[];
 for(let j=1;j<k;j++)if(!zero(vec[j]))nonZeroRad.push(j);
 if(!nonZeroRad.length)return f(vec[0]);
 if(nonZeroRad.length===1){
  const j=nonZeroRad[0];
  const radPart=canonicalPositiveRoot(qIntPow(q(r),j),k);
  return fAdd(f(vec[0]),fMul(f(vec[j]),radPart));
 }
 return null;
}
function fDiv(x:Field,y:Field):Field {
 x=clean(x);y=clean(y);
 if(zero(y.a)&&zero(y.b))throw Error('Divisione per zero.');
 if(zero(x.a)&&zero(x.b))return f(Q0);
 if(zero(y.b))return clean({a:div(x.a,y.a),b:div(x.b,y.a),r:x.r,k:x.k});
 if(zero(y.a)){
  const yk=fieldIndex(y);
  const invRad=canonicalPositiveRoot(q(1n,y.r),yk);
  const invY=fMul(f(div(Q1,y.b)),invRad);
  return fMul(x,invY);
 }
 const [a,b,r,k]=align(x,y);
 if(k===2){
  const den=sub(mul(b.a,b.a),mul(mul(b.b,b.b),q(r)));if(zero(den))throw Error('Divisione per zero.');
  const n=fMul(a,{a:b.a,b:neg(b.b),r});return clean({a:div(n.a,den),b:div(n.b,den),r});
 }
 const aVec:Q[]=Array.from({length:k},(_,i)=>i===0?a.a:i===1?a.b:Q0);
 const bVec:Q[]=Array.from({length:k},(_,i)=>i===0?b.a:i===1?b.b:Q0);
 const qVec=divExtVec(aVec,bVec,q(r));
 const asField=extVecToField(qVec,r);
 if(asField)return asField;
 throw Error('Divisione con radicali di indice superiore non verificabile con sicurezza.');
}
function fSqrt(x:Field):Field {
 x=clean(x);
 if(!zero(x.b)){
  if(zero(x.a)&&x.b.n>0n){
   const k=fieldIndex(x),tot=2*k;
   const inner=mul(qIntPow(x.b,k),q(x.r));
   const pr=perfectRoot(inner,tot);if(pr)return f(pr);
   if(tot<=12)return canonicalPositiveRoot(inner,tot);
  }
  throw Error('Radici annidate non ancora verificabili.');
 }
 if(x.a.n<0n)throw Error('La radice quadrata non è reale.');
 if(zero(x.a))return f(Q0);
 const [outside,inside]=squareFree(x.a.n*x.a.d);return clean({a:Q0,b:q(outside,x.a.d),r:inside});
}
function fPow(x:Field,n:number):Field {
 if(!Number.isInteger(n)||Math.abs(n)>99)throw Error('Esponente troppo grande.');
 let out=f(Q1),base=x,remaining=Math.abs(n);
 while(remaining){if(remaining%2)out=fMul(out,base);remaining=Math.floor(remaining/2);if(remaining)base=fMul(base,base);
  if([out.a,out.b,base.a,base.b].some(v=>qText(v).length>280))throw Error('Il risultato è troppo lungo per il controllo esatto.');}
 return n<0?fDiv(f(Q1),out):out;
}
/** Radici reali esatte: fino all'indice 12 anche per radicali irrazionali
 * ridotti in forma canonica; fino a 99 per le potenze razionali perfette. */
function fRoot(x:Field,n:number):Field {
 if(!Number.isInteger(n)||n<1||n>99)throw Error('L’indice deve essere un intero da 1 a 99.');
 if(n===1)return clean(x);
 if(n===2)return fSqrt(x);
 x=clean(x);
 if(zero(x.b)){
  if(zero(x.a))return f(Q0);
  if(x.a.n<0n){
   if(n%2===0)throw Error('La radice di indice pari non è reale.');
   return fNeg(fRoot(f(neg(x.a)),n));
  }
  const result=perfectRoot(x.a,n);
  if(result)return f(result);
  if(n<=12)return canonicalPositiveRoot(x.a,n);
  throw Error('Questa radice non è una potenza razionale perfetta.');
 }
 if(zero(x.a)){
  if(x.b.n<0n){
   if(n%2===0)throw Error('La radice di indice pari non è reale.');
   return fNeg(fRoot(fNeg(x),n));
  }
  const k=fieldIndex(x),tot=n*k;
  const inner=mul(qIntPow(x.b,k),q(x.r));
  const pr=perfectRoot(inner,tot);if(pr)return f(pr);
  if(tot<=12)return canonicalPositiveRoot(inner,tot);
 }
 throw Error('Radice annidata non ancora verificabile.');
}
function fEq(x:Field,y:Field):boolean {
 x=clean(x);y=clean(y);
 if(zero(x.b)!==zero(y.b))return false;
 if(zero(x.b))return eq(x.a,y.a);
 return eq(x.a,y.a)&&eq(x.b,y.b)&&x.r===y.r&&fieldIndex(x)===fieldIndex(y);
}
/** Per k>=3 ricostruisce la frazione ridotta sotto radice quando il denominatore
 * esterno proviene solo dalla razionalizzazione (es. ⁴√(3/5) invece di (1/5)·⁴√375). */
function displayHigherRadicalParts(v:Field):{outMag:Q;rad:Q;k:number} {
 const k=fieldIndex(v);
 let outNum=abs(v.b.n),outDen=v.b.d,radNum=v.r,radDen=1n;
 if(k>=3){
  for(;;){
   const g=gcd(outDen,radNum);
   if(g===1n)break;
   let p=g;
   for(let d=2n;d*d<=p;d++)if(p%d===0n){p=d;break;}
   let c=0;
   while(radNum%p===0n){radNum/=p;c++;}
   outDen/=p;
   radDen*=p**BigInt(k-c);
  }
 }
 return {outMag:q(outNum,outDen),rad:q(radNum,radDen),k};
}
function fText(v:Field):string {
 v=clean(v);if(zero(v.b))return qText(v.a);
 const k=fieldIndex(v);
 const sign=v.b.n<0n?'-':'+';
 if(k===2){
  const magnitude=q(abs(v.b.n),v.b.d);
  const term=eq(magnitude,Q1)?`sqrt(${v.r})`:`(${qText(magnitude)})*sqrt(${v.r})`;
  return zero(v.a)?`${sign==='-'?'-':''}${term}`:`${qText(v.a)}${sign}${term}`;
 }
 const {outMag,rad}=displayHigherRadicalParts(v);
 const radCall=`root${k}(${qText(rad)})`;
 const term=eq(outMag,Q1)?radCall:`(${qText(outMag)})*${radCall}`;
 return zero(v.a)?`${sign==='-'?'-':''}${term}`:`${qText(v.a)}${sign}${term}`;
}
function fLatex(v:Field):string {
 v=clean(v);if(zero(v.b))return qLatex(v.a);
 const k=fieldIndex(v),b=v.b;
 if(k===2){
  const term=(abs(b.n)===b.d?'':qLatex(q(abs(b.n),b.d)))+`\\sqrt{${v.r}}`;
  return (zero(v.a)?(b.n<0n?'-':''):qLatex(v.a)+(b.n<0n?'-':'+'))+term;
 }
 const {outMag,rad}=displayHigherRadicalParts(v);
 const coeffTex=eq(outMag,Q1)?'':qLatex(outMag);
 const term=`${coeffTex}\\sqrt[${k}]{${qLatex(rad)}}`;
 return (zero(v.a)?(b.n<0n?'-':''):qLatex(v.a)+(b.n<0n?'-':'+'))+term;
}

interface Ring<T>{ num(q:Q):T; variable():T; special?():T; symbol?(name:string):T; add(a:T,b:T):T; neg(a:T):T; mul(a:T,b:T):T; div(a:T,b:T):T; pow(a:T,n:number):T; sqrt?(a:T):T; root?(a:T,n:number):T }
function normalise(s:string):string {
  // Trascrizione e calcolo sono separati: la virgola/periodico rimangono
  // visibili, qui il solo periodo esplicito diventa frazione esatta.
  let out=groupImplicitColonDivisors(periodicToFractionNotation(normalizeKeyboardNotation(s)).trim())
    .replace(/(⁻?(?:[\u2070\u00b9\u00b2\u00b3\u2074-\u2079]+|\u207f)√|[∛∜])\s*(\d+(?:[.,]\d+)?)/g,'$1($2)');
  const sup:Record<string,string>={'⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9','⁻':'-','ⁿ':'n'};
  out=out.replace(/⁻?(?:[⁰¹²³⁴⁵⁶⁷⁸⁹]+|ⁿ)√/g,m=>`root${[...m.slice(0,-1)].map(c=>sup[c]).join('')}`)
    .replace(/∛/g,'root3').replace(/∜/g,'root4')
    .replace(/⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,m=>`^${[...m].map(c=>sup[c]).join('')}`)
    .replace(/−|–|—/g,'-').replace(/[·×]/g,'*').replace(/÷|:|⁄/g,'/').replace(/\s+/g,'')
    .replace(/\\left|\\right/g,'').replace(/\\cdot|\\times/g,'*').replace(/\\sqrt/g,'sqrt')
    .replace(/√/g,'sqrt').replace(/\b(radice|rad)\b/gi,'sqrt');
  for(let i=0;i<6;i++){let next=out.replace(/\\(?:d?frac)\{([^{}]+)\}\{([^{}]+)\}/g,'(($1)/($2))');if(next===out)break;out=next;}
  return wrapBareRadicals(out.replace(/[\[{]/g,'(').replace(/[\]}]/g,')'));
}
export function parse<T>(input:string,ring:Ring<T>):T {
  const s=normalise(input);if(!s||s.length>300)throw Error('Scrivi una espressione non troppo lunga.');
  const tokens=s.match(/sqrt|root-?\d+|[a-zA-Z]|\d+(?:[.,]\d+)?|[()+\-*/^]/g)||[];if(tokens.join('')!==s)throw Error('Scrittura non riconosciuta: controlla simboli e parentesi.');let i=0;
  const peek=()=>tokens[i];
  function primary():T {const t=tokens[i++]; if(t==='('){const v=expression();if(tokens[i++]!==')')throw Error('Controlla le parentesi.');return v;}
   if(t==='sqrt'||/^root-?\d+$/.test(t||'')){
    const n=t==='sqrt'?2:Number(t.slice(4));if(!ring.root&&!ring.sqrt)throw Error('Le radici nell’equazione non sono ancora supportate.');
    let val:T;if(peek()==='('){i++;val=expression();if(tokens[i++]!==')')throw Error('Controlla la radice.');}else val=primary();
    const rad=ring.root?ring.root(val,Math.abs(n)):n===2&&ring.sqrt?ring.sqrt(val):null;
    if(rad===null||n===0)throw Error('Indice della radice non supportato.');return n<0?ring.div(ring.num(Q1),rad):rad;
   }
   if(t==='x'||t==='X')return ring.variable();if(t==='y'||t==='Y'){if(ring.special)return ring.special();if(ring.symbol)return ring.symbol('y');throw Error('Questa forma richiede una sola incognita: usa x.');}if(t&&/^[a-zA-Z]$/.test(t)){if(ring.symbol)return ring.symbol(t.toLowerCase());throw Error(`La lettera ${t} non è supportata in questa forma.`);}if(t&&/^\d/.test(t))return ring.num(rational(t));throw Error('Controlla la scrittura dell’espressione.');}
  function power():T {
   let v=primary();if(peek()==='^'){
    i++;let par=false;if(peek()==='('){par=true;i++;}let sign=1;if(peek()==='-'){sign=-1;i++;}else if(peek()==='+')i++;
    const token=tokens[i++];if(!token||!/^\d/.test(token))throw Error('Scrivi un esponente numerico.');
    let exponent=rational(token);
    if(par&&peek()==='/'){i++;const denominator=tokens[i++];if(!denominator||!/^\d/.test(denominator))throw Error('Controlla il denominatore dell’esponente.');exponent=div(exponent,rational(denominator));}
    if(par&&tokens[i++]!==')')throw Error('Controlla l’esponente.');
    exponent=mul(exponent,q(sign));
    if(abs(exponent.n)>99n||exponent.d>99n)throw Error('Esponente o indice troppo grande: il limite è 99.');
    if(exponent.d!==1n){if(!ring.root)throw Error('Questa potenza con esponente frazionario non è verificabile qui.');v=ring.root(v,Number(exponent.d));}
    v=ring.pow(v,Number(exponent.n));
   }return v;
  }
  function unary():T {if(peek()==='+'){i++;return unary();}if(peek()==='-'){i++;return ring.neg(unary());}return power();}
  function term():T {let v=unary();while(i<tokens.length){const t=peek();if(t==='*'||t==='/'){i++;let rhs=unary();v=t==='*'?ring.mul(v,rhs):ring.div(v,rhs);}else if(t==='('||t==='sqrt'||/^root-?\d+$/.test(t||'')||/^[a-zA-Z]$/.test(t||'')||/^\d/.test(t||'')){v=ring.mul(v,unary());}else break;}return v;}
  function expression():T {let v=term();while(peek()==='+'||peek()==='-'){const t=tokens[i++],rhs=term();v=ring.add(v,t==='-'?ring.neg(rhs):rhs);}return v;}
  const value=expression();if(i!==tokens.length)throw Error('Controlla parentesi o operatori.');return value;
}
const fieldRing:Ring<Field>={num:f,variable:()=>{throw Error('Inserisci un numero, non la x.');},add:fAdd,neg:fNeg,mul:fMul,div:fDiv,pow:fPow,sqrt:fSqrt,root:fRoot};
export function numericAnswer(s:string,expected:string):'correct'|'wrong'|'unverifiable'{try{return fEq(parse(s,fieldRing),parse(expected,fieldRing))?'correct':'wrong';}catch{return 'unverifiable';}}

/** Numeri complessi esatti: parte reale e immaginaria sono campi quadratici.
 * Non usiamo tolleranze o campioni numerici per accettare una risposta. */
type ComplexField={re:Field;im:Field};
const complex=(re:Field,im:Field=f(Q0)):ComplexField=>({re,im});
const cAdd=(a:ComplexField,b:ComplexField):ComplexField=>complex(fAdd(a.re,b.re),fAdd(a.im,b.im));
const cNeg=(a:ComplexField):ComplexField=>complex(fNeg(a.re),fNeg(a.im));
const cMul=(a:ComplexField,b:ComplexField):ComplexField=>complex(fAdd(fMul(a.re,b.re),fNeg(fMul(a.im,b.im))),fAdd(fMul(a.re,b.im),fMul(a.im,b.re)));
const cDiv=(a:ComplexField,b:ComplexField):ComplexField=>{
 const den=fAdd(fMul(b.re,b.re),fMul(b.im,b.im));
 if(fEq(den,f(Q0)))throw Error('Divisione complessa per zero.');
 const num=cMul(a,complex(b.re,fNeg(b.im)));
 return complex(fDiv(num.re,den),fDiv(num.im,den));
};
const cPow=(a:ComplexField,n:number):ComplexField=>{
 if(Math.abs(n)>99)throw Error('Esponente complesso troppo grande.');
 if(n===0&&cEq(a,complex(f(Q0))))throw Error('La potenza zero di zero non è definita.');
 let out=complex(f(Q1));for(let i=0;i<Math.abs(n);i++)out=cMul(out,a);
 return n<0?cDiv(complex(f(Q1)),out):out;
};
const cRoot=(a:ComplexField,n:number):ComplexField=>{
 if(fEq(a.im,f(Q0))){
  if(n===2&&signField(a.re)<0)return complex(f(Q0),fSqrt(fNeg(a.re)));
  return complex(fRoot(a.re,n));
 }
 // Radice quadrata principale di a+bi razionale: se il modulo è
 // razionale, le due componenti restano in un campo quadratico esatto.
 // Nei casi annidati non rappresentabili, rifiutiamo anziché approssimare.
 const re=clean(a.re),im=clean(a.im);
 if(n!==2||!zero(re.b)||!zero(im.b))throw Error('La radice di questo complesso non è ancora verificabile.');
 const norm2=add(mul(re.a,re.a),mul(im.a,im.a)),modulus=perfectRoot(norm2,2);
 if(!modulus)throw Error('La radice complessa annidata non è ancora verificabile.');
 const realSquare=div(add(modulus,re.a),q(2)),imagSquare=div(sub(modulus,re.a),q(2));
 if(realSquare.n<0n||imagSquare.n<0n)throw Error('Radice complessa non verificabile.');
 const real=fSqrt(f(realSquare));let imaginary=fSqrt(f(imagSquare));
 if(im.a.n<0n)imaginary=fNeg(imaginary);
 const result=complex(real,imaginary);
 if(!cEq(cMul(result,result),a))throw Error('Radice complessa non verificata.');
 return result;
};
const complexRing:Ring<ComplexField>={
 num:v=>complex(f(v)),variable:()=>{throw Error('Inserisci un valore, non la x.');},
 symbol:name=>{if(name==='i')return complex(f(Q0),f(Q1));throw Error('Usa i per l’unità immaginaria.');},
 add:cAdd,neg:cNeg,mul:cMul,div:cDiv,pow:cPow,root:cRoot,
};
function cEq(a:ComplexField,b:ComplexField):boolean{return fEq(a.re,b.re)&&fEq(a.im,b.im);}
function cText(a:ComplexField):string {
 const re=fText(a.re);if(fEq(a.im,f(Q0)))return re;
 const negative=signField(a.im)<0,mag=negative?fNeg(a.im):a.im;
 const coeff=fEq(mag,f(Q1))?'':`(${fText(mag)})*`;
 const imag=`${coeff}i`;
 return fEq(a.re,f(Q0))?`${negative?'-':''}${imag}`:`(${re})${negative?'-':'+'}${imag}`;
}
function cLatex(a:ComplexField):string {
 if(fEq(a.im,f(Q0)))return fLatex(a.re);
 const negative=signField(a.im)<0,mag=negative?fNeg(a.im):a.im;
 const coeff=fEq(mag,f(Q1))?'':(!zero(mag.a)&&!zero(mag.b))?`\\left(${fLatex(mag)}\\right)`:fLatex(mag);
 const imag=`${coeff}\\mathrm{i}`;
 return fEq(a.re,f(Q0))?`${negative?'-':''}${imag}`:`${fLatex(a.re)}${negative?'-':'+'}${imag}`;
}
export function complexAnswer(s:string,expected:string):'correct'|'wrong'|'unverifiable'{
 try{return cEq(parse(s,complexRing),parse(expected,complexRing))?'correct':'wrong';}catch{return 'unverifiable';}
}
/** Calcolatrici esatte: operano solo su espressioni numeriche verificabili. */
export function calculateNumber(s:string):string { return fText(parse(s,fieldRing)); }
export function calculateComplexNumber(s:string):string { return cText(parse(s,complexRing)); }
type Poly=Q[];
const trim=(a:Poly)=>{while(a.length>1&&zero(a[a.length-1]))a.pop();return a;};
const pAdd=(a:Poly,b:Poly)=>trim(Array.from({length:Math.max(a.length,b.length)},(_,i)=>add(a[i]||Q0,b[i]||Q0)));
const pNeg=(a:Poly)=>a.map(neg);
const pMul=(a:Poly,b:Poly)=>{if(a.length+b.length>34)throw Error('Grado troppo alto per questa anteprima.');let c=Array.from({length:a.length+b.length-1},()=>Q0);a.forEach((x,i)=>b.forEach((y,j)=>{c[i+j]=add(c[i+j],mul(x,y));}));return trim(c);};
const pRing:Ring<Poly>={num:(v)=>[v],variable:()=>[Q0,Q1],add:pAdd,neg:pNeg,mul:pMul,div:(a,b)=>{b=trim(b);if(b.length!==1)throw Error('Le equazioni con la x al denominatore non sono ancora supportate: servono condizioni di esistenza.');return a.map(v=>div(v,b[0]));},pow:(a,n)=>{if(n<0)throw Error('Esponente negativo non disponibile.');if(n>32)throw Error('Grado troppo alto per questa anteprima.');let r:Poly=[Q1];for(let i=0;i<n;i++)r=pMul(r,a);return r;}};
// Correzione delle potenze numeriche negative, mantenendo aritmetica esatta.
pRing.pow=(a,n)=>{if(Math.abs(n)>32)throw Error('Esponente troppo grande.');if(n===0&&(trim([...a]).length>1||isZeroPoly(a)))throw Error('Questa potenza a esponente zero richiede condizioni sulla base: non è ancora supportata.');if(n<0&&trim(a).length!==1)throw Error('Esponenti negativi con la x non sono ancora supportati.');let r:Poly=[Q1];for(let i=0;i<Math.abs(n);i++)r=pMul(r,a);return n<0?[div(Q1,r[0])]:r;};
function evalPolyExt(p:Poly,v:Field):{vec:Q[];r:bigint} {
 v=clean(v);
 const k=zero(v.b)?1:fieldIndex(v),r=zero(v.b)?1n:v.r,rQ=q(r);
 const vVec:Q[]=Array.from({length:k},(_,i)=>i===0?v.a:i===1?v.b:Q0);
 let acc:Q[]=Array.from({length:k},()=>Q0);
 for(let i=p.length-1;i>=0;i--){
  acc=mulExtVec(acc,vVec,rQ);
  acc[0]=add(acc[0],p[i]);
 }
 return {vec:acc,r};
}
function evalPoly(p:Poly,v:Field):Field {
 v=clean(v);
 const k=fieldIndex(v);
 if(zero(v.b)||k===2){
  let r=f(Q0);for(let i=p.length-1;i>=0;i--)r=fAdd(fMul(r,v),f(p[i]));return r;
 }
 const {vec,r}=evalPolyExt(p,v);
 const conv=extVecToField(vec,r);
 if(conv)return conv;
 throw Error('Questa espressione contiene radicali diversi: non posso verificarla con sicurezza.');
}
function verifyRationalExprAtField(leftRaw:string,rightRaw:string,root:Field):boolean {
 const v=clean(root);
 const k=zero(v.b)?1:fieldIndex(v),r=zero(v.b)?1n:v.r,rQ=q(r);
 const numVec=(c:Q):Q[]=>Array.from({length:k},(_,i)=>i===0?c:Q0);
 const varVec:Q[]=Array.from({length:k},(_,i)=>i===0?v.a:i===1?v.b:Q0);
 const extRing:Ring<Q[]>={
  num:numVec,
  variable:()=>[...varVec],
  add:(a,b)=>a.map((x,i)=>add(x,b[i])),
  neg:a=>a.map(neg),
  mul:(a,b)=>mulExtVec(a,b,rQ),
  div:(a,b)=>divExtVec(a,b,rQ),
  pow:(a,n)=>{
   if(!Number.isInteger(n)||Math.abs(n)>99)throw Error('Esponente troppo grande.');
   if(n<=0&&a.every(zero))throw Error('Potenza non positiva di zero.');
   let out=numVec(Q1),base=[...a],rem=Math.abs(n);
   while(rem){if(rem%2)out=mulExtVec(out,base,rQ);rem=Math.floor(rem/2);if(rem)base=mulExtVec(base,base,rQ);}
   return n<0?divExtVec(numVec(Q1),out,rQ):out;
  },
 };
 try{
  const lv=parse(leftRaw,extRing),rv=parse(rightRaw,extRing);
  return lv.every((x,i)=>eq(x,rv[i]));
 }catch{return false;}
}
function polynomial(input:string):{left:Poly,right:Poly,p:Poly} {if((input.match(/=/g)||[]).length!==1)throw Error('Scrivi una sola equazione con un solo segno =.');const [l,r]=input.split('=');if(!l.trim()||!r.trim())throw Error('Scrivi entrambi i membri dell’equazione.');let left=parse(l,pRing),right=parse(r,pRing);return {left,right,p:pAdd(left,pNeg(right))};}
export type StepGuidance={text:string;latex?:string};
export type Step={title:string;prompt:string;formula?:string;formulaLabel?:string;expected:string;kind:'number'|'complex'|'monomial'|'polynomial'|'choice';options?:string[];optionsAreMath?:boolean;note?:string;operationLatex?:string;solvedLeftLatex?:string;progressLatex?:string;
 /** Equazione/sistema completo dopo questo singolo conto: non renderizzare prima della conferma. */
 equationProgressLatex?:string;
 /** Sagoma interna con un solo segnaposto per i sottocalcoli dell'equazione. */
 equationCalculationTemplateLatex?:string;
 /** Formula ausiliaria con segnaposto per il conto intermedio. */
 calculationTemplateLatex?:string;
 /** Dettaglio della riga progressiva condivisa tra pillola e PDF. */
 pillDetailLatex?:string;
 /** Espressione numerica intera, parzialmente risolta durante la segmentazione. */
 calculationProgressLatex?:string;
 /** Istruzioni non valutate, mostrate prima del calcolo successivo. */
 guideBefore?:StepGuidance[];
 /** Indicazioni interne per trasformare i vecchi quiz in verifiche numeriche. */
 numericReplacement?:Step[];skipForNumeric?:boolean;sourceIndex?:number;requireReduced?:boolean;
 /** Le somme di due frazioni accettano anche il numeratore già moltiplicato
  * ma non ancora addizionato, e le frazioni equivalenti non ridotte. */
 fractionSum?:boolean;
 /** La formula della pillola contiene il valore effettivamente confermato,
  * senza sostituirlo prima con una semplificazione non scelta. */
 fractionProgressTemplateLatex?:string;
 /** Un calcolo intero concordato (delta, formula risolutiva o prodotto
  * polinomiale) non va spezzato in sotto-box automatici. */
 noSegment?:boolean};
export type Exercise={original:string;family:string;steps:Step[];answers:string[];answerLatex:string[];note?:string;solutionLatex?:string;solutionRows?:string[];choiceOffset?:number;
 numericPathVersion?:number;progressPillVersion?:number;finalGuide?:StepGuidance[]};
const nstep=(title:string,prompt:string,expected:Q|Field,formula?:string):Step=>({title,prompt,formula,expected:'r'in expected?fText(expected):qText(expected),kind:'number'});
const choice=(title:string,prompt:string,expected:string,options:string[]):Step=>({title,prompt,expected,kind:'choice',options});
/** La vista non contiene alcuna risposta: progressLatex è montata solo dopo
 * che il box è corretto. solvedLeftLatex evita uguaglianze spurie per C.E. */
function work(step:Step, operationLatex:string, solvedLeftLatex=operationLatex, progressLatex?:string):Step {
 step.operationLatex=operationLatex; step.solvedLeftLatex=solvedLeftLatex; if(progressLatex)step.progressLatex=progressLatex; return step;
}
function substitutedPolyLatex(poly:Poly, root:Field):string {
 const parts:string[]=[]; const value=fLatex(root);
 for(let i=poly.length-1;i>=0;i--){const c=poly[i];if(zero(c))continue;const mag=q(abs(c.n),c.d);const sign=c.n<0n?'-':parts.length?'+':'';
  const term=i===0?qLatex(mag):`${eq(mag,Q1)?'':`${qLatex(mag)}\\cdot`}(${value})${i>1?`^{${i}}`:''}`;
  parts.push(sign+term);
 }
 return parts.join('')||'0';
}
function verification(steps:Step[],left:Poly,right:Poly,roots:Field[]) {
 roots.forEach((root,i)=>{const l=evalPoly(left,root),r=evalPoly(right,root);if(!fEq(l,r))throw Error('Verifica interna non riuscita.');
  const leftOp=substitutedPolyLatex(left,root),rightOp=substitutedPolyLatex(right,root);
  steps.push(work(nstep(`Verifica ${i+1} · primo membro`,'Sostituisco la soluzione nell’equazione iniziale e calcolo il primo membro.',l),leftOp,leftOp,`${fLatex(l)}=${rightOp}`));
  steps.push(work(nstep(`Verifica ${i+1} · secondo membro`,'Sostituisco la stessa soluzione e calcolo il secondo membro.',r),rightOp,rightOp,`${fLatex(l)}=${fLatex(r)}`));
 });
}
/** Gli esiti dei controlli sono visibili nella pillola solo dopo la risposta. */
function candidateProgress(value:Field, accepted:boolean):string {
 return `x=${fLatex(value)}\\quad\\text{${accepted?'ammesso':'da escludere'}}`;
}
/** Insieme descritto esattamente da condizioni, anche quando non viene
 * trasformato in una lista di intervalli espliciti. */
function realSet(condition:string):string {return `\\left\\{x\\in\\mathbb{R}\\mid ${condition}\\right\\}`;}
function partialQuotientLatex(quotient:Poly, lowestKnown:number):string {
 const known=quotient.map((c,i)=>i>=lowestKnown?c:Q0);
 return `Q(x)=${polyLatex(known)}${lowestKnown>0?'+\\cdots':''}`;
}
function perfectRoot(v:Q,k:number):Q|null {if(v.n<0n&&k%2===0)return null;let a=intRoot(abs(v.n),k),b=intRoot(v.d,k);if(a**BigInt(k)!==abs(v.n)||b**BigInt(k)!==v.d)return null;return q(v.n<0n?-a:a,b);}
/* Scomposizione per radici razionali (grado 3–6). Le prove sono esatte;
   se la scomposizione completa non è disponibile il percorso viene rifiutato,
   non viene mai restituito un insieme di soluzioni incompleto. */
function integerDivisors(n:bigint):bigint[] {
 n=abs(n);const small:bigint[]=[],large:bigint[]=[];
 for(let i=1n;i*i<=n;i++)if(n%i===0n){small.push(i);if(i*i!==n)large.push(n/i);}
 return [...small,...large.reverse()];
}
function rationalRoot(p:Poly):Q|null {
 p=trim([...p]);if(zero(p[0]))return Q0;
 let lcm=1n;for(const c of p){lcm=lcm/gcd(lcm,c.d)*c.d;if(lcm>1000000n)throw Error('I coefficienti sono troppo grandi per la scomposizione esatta di questa anteprima.');}
 const ints=p.map(c=>c.n*(lcm/c.d));
 if(ints.some(v=>abs(v)>1000000n))throw Error('I coefficienti sono troppo grandi per la scomposizione esatta di questa anteprima.');
 const numerators=integerDivisors(ints[0]),denominators=integerDivisors(ints[ints.length-1]);
 if(numerators.length*denominators.length*2>1000)throw Error('Ci sono troppe prove razionali per questa anteprima.');
 const seen=new Set<string>();
 for(const numerator of numerators)for(const denominator of denominators)for(const sign of [1n,-1n]){
  const v=q(sign*numerator,denominator),key=qText(v);if(seen.has(key))continue;seen.add(key);
  if(zero(evalPoly(p,f(v)).a))return v;
 }
 return null;
}
/* Le prove della scomposizione vengono mostrate nell'ordine effettivo,
 * anche quando non annullano il polinomio. Non suggeriscono in anticipo
 * quale candidato sia la radice. Sopra 60 tentativi il percorso numerico
 * si ferma invece di nascondere prove o generare centinaia di box. */
function numericRootTrials(input:Poly,root:Q,round:number):Step[]|null {
 const p=trim([...input]),trials:Q[]=[];
 if(zero(p[0]))trials.push(Q0);
 else {
  let common=1n;for(const c of p)common=common/gcd(common,c.d)*c.d;
  const ints=p.map(c=>c.n*(common/c.d)),seen=new Set<string>();
  for(const numerator of integerDivisors(ints[0]))for(const denominator of integerDivisors(ints[ints.length-1]))for(const sign of [1n,-1n]){
   const v=q(sign*numerator,denominator),key=qText(v);if(seen.has(key))continue;seen.add(key);
   trials.push(v);if(eq(v,root))break;
  }
 }
 const end=trials.findIndex(v=>eq(v,root));
 if(end<0||end>=60)return null;
 return trials.slice(0,end+1).map((v,i)=>{
  const operation=substitutedPolyLatex(p,f(v)),result=evalPoly(p,f(v));
  return work(nstep(`Scomposizione ${round} · prova ${i+1}`,`Sostituisco x=${qText(v)} nel polinomio e calcolo il risultato.`,result,`P(x)=${polyLatex(p)}`),operation,operation,`P(${qLatex(v)})=${fLatex(result)}`);
 });
}
function divideByLinear(p:Poly,root:Q):Poly {
 const n=p.length-1, quotient:Poly=Array.from({length:n},()=>Q0);quotient[n-1]=p[n];
 for(let i=n-2;i>=0;i--)quotient[i]=add(p[i+1],mul(root,quotient[i+1]));
 if(!zero(add(p[0],mul(root,quotient[0]))))throw Error('Scomposizione non verificata.');
 return trim(quotient);
}
function factorablePolynomial(original:string,left:Poly,right:Poly,input:Poly):Exercise {
 if(input.length-1>6)throw Error('La scomposizione di grado superiore a 6 non è ancora supportata.');
 const steps:Step[]=[],rationalRoots:Field[]=[];let current=trim([...input]),round=0;
 while(current.length-1>2){
  const candidate=rationalRoot(current);
  if(candidate===null)throw Error('Non riesco a scomporre completamente questa equazione con le radici razionali supportate.');
  const quotient=divideByLinear(current,candidate);
  const factor=zero(candidate)?'x':candidate.n<0n?`(x+${qLatex(neg(candidate))})`:`(x-${qLatex(candidate)})`;round++;
  // La radice non viene annunciata in anticipo: prima lo studente sceglie
  // fra valori di prova; i distrattori sono controllati e non sono radici.
  const distractors:Q[]=[];
  for(let d=-6;d<=6&&distractors.length<2;d++){
   const value=q(d);if(!eq(value,candidate)&&!zero(evalPoly(current,f(value)).a))distractors.push(value);
  }
  if(distractors.length<2)throw Error('Non riesco a preparare le prove della scomposizione.');
  const answers=distractors.map(qText),candidateText=qText(candidate);
  answers.splice((round+Number(abs(candidate.n)%3n))%3,0,candidateText);
  const polyLine=`P(x)=${polyLatex(current)}`;
  const oldChoice=work(choice(`Scomposizione ${round} · scelta`,`Quale valore, tra quelli proposti, annulla il polinomio? Provo a sostituirlo.`,candidateText,answers),polyLine,polyLine,`P(${qLatex(candidate)})=0`);
  const trials=numericRootTrials(current,candidate,round);if(trials)oldChoice.numericReplacement=trials;
  steps.push(oldChoice);
  const test=nstep(`Scomposizione ${round} · prova`, `Per la prova scelta pongo x=${qText(candidate)}. Sostituisco questo valore nel polinomio e calcolo il risultato.`,Q0,`P(x)=${polyLatex(current)}`);
  const substitution=substitutedPolyLatex(current,f(candidate));
  test.formulaLabel='POLINOMIO DA CONTROLLARE';test.skipForNumeric=true;steps.push(work(test,substitution,substitution,`P(${qLatex(candidate)})=0`));
  const factorEquation=`P(x)=${factor}Q(x)`;
  steps.push(work(choice(`Scomposizione ${round} · conclusione`, 'Se il risultato della prova è zero, che cosa posso concludere?', 'Il numero provato è una radice', ['Il numero provato è una radice','Il polinomio non ha radici','Tutti i numeri sono radici']),`P(${qLatex(candidate)})=0`,`P(${qLatex(candidate)})=0`,factorEquation));
  for(let i=quotient.length-1;i>=0;i--){
   const exponent=String(i).replace(/[0-9]/g,d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
   const label=i===0?'termine noto':i===1?'coefficiente di x':`coefficiente di x${exponent}`;
   const step=nstep(`Scomposizione ${round} · ${label}`, `Divido il polinomio per il fattore indicato e scrivo il ${label} del quoziente. Se manca, scrivo zero.`,quotient[i], `P(x)=${factor}Q(x)`);
   // Divisione sintetica: soltanto coefficienti già trovati nei box precedenti.
   const op=i===quotient.length-1?qLatex(current[i+1]):`(${qLatex(current[i+1])})+(${qLatex(candidate)})\\cdot(${qLatex(quotient[i+1])})`;
   step.formulaLabel='DIVISIONE TRA POLINOMI';steps.push(work(step,op,op,partialQuotientLatex(quotient,i)));
  }
  const product=`${factor}(${polyLatex(quotient)})=0`;
  steps.push(work(choice(`Scomposizione ${round} · prodotto nullo`,'Quando un prodotto è uguale a zero, come posso procedere?', 'Pongo uguale a zero almeno un fattore',['Pongo uguale a zero almeno un fattore','Divido sempre per un fattore senza controllarlo','Sommo tutti i fattori']),product,product,product));
  rationalRoots.push(f(candidate));current=quotient;
 }
 const reduced=solvedPoly(current);
 if(reduced.note==='Tutti i numeri reali')throw Error('Scomposizione non verificabile per questa equazione.');
 steps.push(...branchSteps(reduced,'Fattore rimasto',`${polyLatex(current)}=0`));
 const roots=uniqueRoots([...rationalRoots,...reduced.answers.map(v=>parse(v,fieldRing))]);
 verification(steps,left,right,roots);
 return finiteResult(original,'Equazione polinomiale scomponibile',steps,roots);
}
function polynomialEquation(original:string, domain:'real'|'complex'='real', prepared=false):Exercise {
 const {left,right,p}=polynomial(original),degree=trim(p).length-1;const steps:Step[]=[];
 if(degree<=1){
  // Dopo la preparazione l’equazione di lavoro è già p(x)=0, ma la
  // verifica finale continua a usare i due membri ORIGINALI.
  const workLeft=prepared?p:left,workRight=prepared?[Q0]:right;
  const a=p[1]||Q0,b=neg(p[0]||Q0),l1=workLeft[1]||Q0,r1=workRight[1]||Q0,l0=workLeft[0]||Q0,r0=workRight[0]||Q0;
  const coefficientOp=`(${qLatex(l1)})-(${qLatex(r1)})`, knownOp=`(${qLatex(r0)})-(${qLatex(l0)})`;
  const afterX=`(${qLatex(a)})x+(${qLatex(l0)})=${qLatex(r0)}`, afterKnown=`(${qLatex(a)})x=${qLatex(b)}`;
  steps.push(work(nstep('1 · Termini con la x','Porto i termini con la x a sinistra: sottraggo i coefficienti. Se in un membro manca la x, considero zero.',a),coefficientOp,coefficientOp,afterX));
  steps.push(work(nstep('2 · Termini noti','Porto i numeri a destra: dal numero a destra sottraggo quello a sinistra. Se manca, considero zero.',b),knownOp,knownOp,afterKnown));
  if(zero(a)){const all=domain==='complex'?'Tutti i numeri complessi':'Tutti i numeri reali',none=domain==='complex'?'Nessuna soluzione complessa':'Nessuna soluzione reale';const expected=zero(b)?all:none;steps.push(work(choice('3 · Conclusione','Osservo l’uguaglianza ottenuta. Quale conclusione è corretta?',expected,[all,none]),afterKnown,afterKnown,afterKnown));return {original,family:'Equazione di primo grado o degenere',steps,answers:[],answerLatex:[],note:expected};}
  const root=div(b,a),isolate=`\\dfrac{${qLatex(b)}}{${qLatex(a)}}`;
  const alreadySolvedRight=zero(l1)&&eq(r1,Q1)&&zero(r0);
  const alreadySolved=(eq(l1,Q1)&&zero(r1)&&zero(l0))||alreadySolvedRight;
  const effectiveIsolate=alreadySolvedRight?`\\dfrac{${qLatex(root)}}{1}`:isolate;
  const noMoveCalc=(zero(l1)||zero(r1))&&(zero(l0)||zero(r0));
  const isolateIsLiteral=abs(a.n)===a.d||sameDisplayMath(effectiveIsolate,qLatex(root))||(a.n>0n&&b.n<0n&&sameDisplayMath(`\\dfrac{${qLatex(neg(b))}}{${qLatex(a)}}`,qLatex(neg(root))));
  const linearEqTex=`${polyLatex(workLeft)}=${polyLatex(workRight)}`;
  const useEqOp=!prepared&&!alreadySolved&&noMoveCalc&&isolateIsLiteral;
  const minusL0=l0.n<0n?`-\\left(${qLatex(l0)}\\right)`:zero(l0)?'0':`-${qLatex(l0)}`;
  const fullLinearFormula=!alreadySolvedRight&&abs(a.n)!==a.d?`\\dfrac{${zero(r0)?minusL0:`${qLatex(r0)}${l0.n<0n?`+\\left(${qLatex(neg(l0))}\\right)`:`-${qLatex(l0)}`}`}}{${qLatex(a)}}`:effectiveIsolate;
  const linearProgress=!alreadySolvedRight&&abs(a.n)!==a.d?formulaWithResultLatex('x',fullLinearFormula,qLatex(root)):`x=${qLatex(root)}`;
  const isolateStep=work(nstep('3 · Isolo la x',useEqOp?'Porto il termine noto a destra cambiandolo di segno e isolo la x.':'Divido il termine noto per il coefficiente della x.',root,'x=\\frac{\\text{termine noto}}{\\text{coefficiente di }x}'),useEqOp?linearEqTex:effectiveIsolate,useEqOp?'x':effectiveIsolate,linearProgress);
  if(alreadySolvedRight)isolateStep.guideBefore=[{text:'Riscrivo l’uguaglianza con l’incognita al primo membro.',latex:`x=${qLatex(root)}`}];
  steps.push(isolateStep);
  verification(steps,left,right,[f(root)]);return {original,family:'Equazione di primo grado',steps,answers:[qText(root)],answerLatex:[qLatex(root)]};
 }
 const incomplete=incompleteOrCommonFactorEquation(original,left,right,p,domain);
 if(incomplete)return incomplete;
 let k=1;if(degree>2){const mid=degree/2;const trinomial=degree%2===0&&!p.some((v,i)=>!zero(v)&&i!==0&&i!==mid&&i!==degree);if(!trinomial)return factorablePolynomial(original,left,right,p);k=mid;}
 const a=p[2*k]||Q0,b=p[k]||Q0,c=p[0]||Q0;const D=sub(mul(b,b),mul(q(4),mul(a,c)));
 const family=k===1?'Equazione di secondo grado':k===2?'Equazione biquadratica':'Equazione riconducibile al secondo grado';const z=k===1?'x':'t';
 const reducedEquation=`${polyLatex(k===1?p:[c,b,a]).replace(/x/g,z)}=0`;
 if(k>1)steps.push(work(choice('1 · Sostituzione',`Scelgo la sostituzione per trasformare l’equazione in una di secondo grado.`,`t=x^${k}`,[`t=x^${k}`,`t=x^${2*k}`,`t=x`]),`${polyLatex(p)}=0`,`${polyLatex(p)}=0`,reducedEquation));
 steps.push(work(nstep('Coefficiente a',QUADRATIC_COEFFICIENT_A_PROMPT,a),reducedEquation,'a',reducedEquation));
 steps.push(work(nstep('Coefficiente b','Individuo il coefficiente del termine di primo grado.',b),reducedEquation,'b',reducedEquation));
 steps.push(work(nstep('Coefficiente c','Individuo il termine noto.',c),reducedEquation,'c',reducedEquation));
 const delta='\\Delta=b^2-4ac', b2=mul(b,b), fourac=mul(q(4),mul(a,c));
 const b2Op=`(${qLatex(b)})^{2}`, fouracOp=`4\\cdot(${qLatex(a)})\\cdot(${qLatex(c)})`,deltaOp=`(${qLatex(b2)})-(${qLatex(fourac)})`;
 const deltaFullFormula=`(${qLatex(b)})^{2}-4\\cdot(${qLatex(a)})\\cdot(${qLatex(c)})`;
 steps.push(work(nstep('Calcolo b²','Elevo al quadrato il coefficiente b.',b2,delta),b2Op,b2Op,`\\Delta=${qLatex(b2)}-4\\cdot(${qLatex(a)})\\cdot(${qLatex(c)})`));
 const fourStep=work(nstep('Calcolo 4ac','Moltiplico 4, a e c.',fourac,delta),fouracOp,fouracOp,`\\Delta=${qLatex(b2)}-(${qLatex(fourac)})`);
 fourStep.calculationTemplateLatex=`\\Delta=${qLatex(b2)}-\\left(@@CALCOLO@@\\right)`;steps.push(fourStep);
 steps.push(work(nstep('Calcolo il delta','Sottraggo i due valori trovati.',D,delta),deltaOp,deltaOp,`\\Delta=${deltaFullFormula}=${qLatex(D)}`));
 if(D.n<0n){
  if(domain==='complex'&&k===1)return complexQuadratic(original,left,right,a,b,D,steps,family);
  const dline=`\\Delta=${deltaFullFormula}=${qLatex(D)}`;steps.push(work(choice('Conclusione','Osservo il segno del delta. Che cosa posso dire nei numeri reali?','Nessuna soluzione reale',['Due soluzioni reali','Una soluzione reale','Nessuna soluzione reale']),dline,dline,dline));return {original,family,steps,answers:[],answerLatex:[],note:'Nessuna soluzione reale'};
 }
 const sqrtD=fSqrt(f(D)), denom=f(mul(q(2),a));const minusB=f(neg(b));const t1=fDiv(fAdd(minusB,sqrtD),denom),t2=fDiv(fAdd(minusB,fNeg(sqrtD)),denom);
 if(k>1&&(!zero(t1.b)||!zero(t2.b)))throw Error('Per questa trinomia le soluzioni intermedie contengono radicali annidati: non sono ancora verificabili con sicurezza.');
 const rootFormula=`${z}_{1,2}=\\frac{-b\\pm\\sqrt{\\Delta}}{2a}`;
 // Il segno opposto è già scritto: non si crea un conto autonomo «−(2)».
 const formulaPlus=`\\dfrac{${qLatex(neg(b))}+\\sqrt{${qLatex(D)}}}{2\\cdot(${qLatex(a)})}`;
 const formulaMinus=`\\dfrac{${qLatex(neg(b))}-\\sqrt{${qLatex(D)}}}{2\\cdot(${qLatex(a)})}`;
 steps.push(work(nstep(`Calcolo ${z}₁`,'Uso la formula con il segno più.',t1,rootFormula),formulaPlus,`${z}_{1}`,formulaWithResultLatex(`${z}_{1}`,formulaPlus,fLatex(t1))));
 if(!fEq(t1,t2))steps.push(work(nstep(`Calcolo ${z}₂`,'Uso la formula con il segno meno.',t2,rootFormula),formulaMinus,`${z}_{2}`,formulaWithResultLatex(`${z}_{2}`,formulaMinus,fLatex(t2))));
 let roots:Field[]=[];
 if(k===1)roots=fEq(t1,t2)?[t1]:[t1,t2];else {
 const vals=fEq(t1,t2)?[t1.a]:[t1.a,t2.a];
 for(let i=0;i<vals.length;i++){const t=vals[i];
 if(zero(t)){roots.push(f(Q0));continue;}
 if(t.n<0n&&k%2===0){const negativePower=`x^{${k}}=${qLatex(t)}`;steps.push(work(choice(`Ritorno alla x · t${i+1}`,'Il valore trovato per t può essere una potenza pari di un numero reale?','Nessuna soluzione reale',['Una soluzione reale','Due soluzioni reali','Nessuna soluzione reale']),negativePower,negativePower,negativePower));continue;}
 let workK=k,workT=t;
 if(k>=4){
  const mid=intermediateRationalPowerRoot(workT,workK,perfectRoot);
  if(mid){
   const midOp=mid.divisor===2?`\\sqrt{${qLatex(workT)}}`:`\\sqrt[${mid.divisor}]{${qLatex(workT)}}`;
   const remTex=`x^{${mid.remainingExp}}`,remPlain=`x${unicodeSuperscript(mid.remainingExp)}`;
   const evenNote=mid.divisor%2===0&&mid.remainingExp%2===0?' (il valore negativo non è accettabile nei reali)':'';
   const sm=work(nstep(`Ritorno alla x · Calcolo ${remPlain}`,mid.divisor===2?`Estraggo la radice quadrata positiva di t${i+1} per trovare ${remPlain}${evenNote}.`:`Estraggo la radice di indice ${mid.divisor} di t${i+1} per trovare ${remPlain}${evenNote}.`,f(mid.midValue),`${remTex}=${mid.divisor===2?`\\sqrt{t_{${i+1}}}`:`\\sqrt[${mid.divisor}]{t_{${i+1}}}`}`),midOp,remTex,formulaWithResultLatex(remTex,midOp,qLatex(mid.midValue)));
   sm.noSegment=true;steps.push(sm);
   workK=mid.remainingExp;workT=mid.midValue;
  }
 }
 let rr:Field;
 if(workK===2)rr=fSqrt(f(workT));
 else if(workK<=12)rr=fRoot(f(workT),workK);
 else {const perfect=perfectRoot(workT,workK);if(!perfect)throw Error(`Il ritorno con radice di indice ${workK} non è ancora verificabile per questo esercizio.`);rr=f(perfect);}
 const formula=workK===k?(k===2?`x^2=t_{${i+1}}`:`x^{${k}}=t_{${i+1}}`):`x_{1,2}=\\pm${workK===2?'\\sqrt{x^{2}}':`\\sqrt[${workK}]{x^{${workK}}}`}`;
 const powerEq=`x^{${workK}}=${qLatex(workT)}`;
 const rootOp=workK===2?`\\sqrt{${qLatex(workT)}}`:`\\sqrt[${workK}]{${qLatex(workT)}}`;
 const absT=workT.n<0n?neg(workT):workT,absRr=signField(rr)<0?fNeg(rr):rr;
 const posRootOp=workK===2?`\\sqrt{${qLatex(absT)}}`:`\\sqrt[${workK}]{${qLatex(absT)}}`;
 const irreducibleRoot=sameDisplayMath(posRootOp,fLatex(absRr));
 const idx1=roots.length+1;
 const firstBack=work(nstep(`Ritorno alla x · soluzione ${idx1}`,workK===k?`Torno alla x usando il valore di t${i+1} già trovato.`:`Estraggo la radice${workK%2===0?' positiva':''}${workK===2?' quadrata':` di indice ${workK}`} per trovare x${unicodeSubscript(idx1)}.`,rr,formula),irreducibleRoot?powerEq:rootOp,`x_{${idx1}}`,formulaWithResultLatex(`x_{${idx1}}`,rootOp,fLatex(rr)));
 if(!irreducibleRoot)firstBack.noSegment=true;
 steps.push(firstBack);roots.push(rr);
 if(workK%2===0&&!fEq(rr,f(Q0))){const idx2=roots.length+1,negroot=fNeg(rr),minusRootOp=`-${rootOp}`;const secondBack=work(nstep(`Ritorno alla x · soluzione ${idx2}`,'Scrivo anche la soluzione opposta.',negroot,formula),irreducibleRoot?powerEq:minusRootOp,`x_{${idx2}}`,formulaWithResultLatex(`x_{${idx2}}`,minusRootOp,fLatex(negroot)));if(!irreducibleRoot)secondBack.noSegment=true;steps.push(secondBack);roots.push(negroot);}}
 }
 // Le radici coincidenti vengono contate una sola volta.
 roots=roots.filter((v,i)=>roots.findIndex(u=>fEq(u,v))===i);
 if(roots.length)verification(steps,left,right,roots);
 return {original,family,steps,answers:roots.map(fText),answerLatex:roots.map(fLatex),...(roots.length?{}:{note:'Nessuna soluzione reale'})};
}

function sameDisplayMath(a:string,b:string):boolean {
 const norm=(s:string)=>s.replace(/\\dfrac/g,'\\frac').replace(/\\left|\\right|\s+/g,'');
 return norm(a)===norm(b);
}
function formulaWithResultLatex(lhs:string,formulaLatex:string,resultLatex:string):string {
 return sameDisplayMath(formulaLatex,resultLatex)?`${lhs}=${resultLatex}`:`${lhs}=${formulaLatex}=${resultLatex}`;
}
function unicodeSubscript(n:number):string {
 return String(n).replace(/[0-9]/g,d=>'₀₁₂₃₄₅₆₇₈₉'[Number(d)]);
}
function unicodeSuperscript(n:number):string {
 return String(n).replace(/[0-9]/g,d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
}
function shiftXRootIndex(step:Step,offset:number):Step {
 const shiftUnicode=(s:string)=>s.replace(/Calcolo x([₀₁₂₃₄₅₆₇₈₉]+)/g,(_,digits:string)=>{
  const num=Number([...digits].map(ch=>'₀₁₂₃₄₅₆₇₈₉'.indexOf(ch)).join(''));
  return `Calcolo x${unicodeSubscript(num+offset)}`;
 }).replace(/Calcolo x(\d+)\b/g,(_,d:string)=>`Calcolo x${Number(d)+offset}`)
   .replace(/soluzione (\d+)/g,(_,d:string)=>`soluzione ${Number(d)+offset}`);
 const shiftTex=(s:string)=>s.replace(/x_\{(\d+),(\d+)\}/g,(_,a:string,b:string)=>`x_{${Number(a)+offset},${Number(b)+offset}}`)
   .replace(/x_\{(\d+)\}/g,(_,d:string)=>`x_{${Number(d)+offset}}`);
 return {
  ...step,
  title:shiftUnicode(step.title),
  ...(step.solvedLeftLatex?{solvedLeftLatex:shiftTex(step.solvedLeftLatex)}:{}),
  ...(step.progressLatex?{progressLatex:shiftTex(step.progressLatex)}:{}),
  ...(step.pillDetailLatex?{pillDetailLatex:shiftTex(step.pillDetailLatex)}:{}),
  ...(step.formula?{formula:shiftTex(step.formula)}:{}),
 };
}

function verifyComplexRoots(steps:Step[],left:Poly,right:Poly,roots:ComplexField[]):void {
 const evaluate=(p:Poly,root:ComplexField)=>{let r=complex(f(Q0));for(let i=p.length-1;i>=0;i--)r=cAdd(cMul(r,root),complex(f(p[i])));return r;};
 const substitute=(p:Poly,root:ComplexField)=>{
  const parts:string[]=[];for(let i=p.length-1;i>=0;i--){const coefficient=p[i];if(zero(coefficient))continue;
   const mag=q(abs(coefficient.n),coefficient.d),sign=coefficient.n<0n?'-':parts.length?'+':'';
   parts.push(sign+(i===0?qLatex(mag):`${eq(mag,Q1)?'':`${qLatex(mag)}\\cdot`}\\left(${cLatex(root)}\\right)${i>1?`^{${i}}`:''}`));
  }return parts.join('')||'0';
 };
 roots.forEach((root,i)=>{
  const l=evaluate(left,root),r=evaluate(right,root);if(!cEq(l,r))throw Error('Verifica esatta della soluzione complessa non riuscita.');
  const lOp=substitute(left,root),rOp=substitute(right,root);
  const first:Step={title:`Verifica ${i+1} · primo membro`,prompt:'Sostituisco la soluzione complessa nell’equazione iniziale e calcolo il primo membro.',expected:cText(l),kind:'complex'};
  const second:Step={title:`Verifica ${i+1} · secondo membro`,prompt:'Calcolo il secondo membro e confronto i due risultati.',expected:cText(r),kind:'complex'};
  steps.push(work(first,lOp,lOp,`${cLatex(l)}=${rOp}`));steps.push(work(second,rOp,rOp,`${cLatex(l)}=${cLatex(r)}`));
 });
}

/** Forme ridotte (monomia, spuria, pura, binomia) e raccoglimento di x^m
 * quando nell'equazione di grado ≥ 2 manca almeno un termine: evita la
 * formula risolutiva standard e qualsiasi box su coefficienti nulli o √0. */
function incompleteOrCommonFactorEquation(original:string,left:Poly,right:Poly,input:Poly,domain:'real'|'complex'):Exercise|null {
 const trimmed=trim([...input]),degree=trimmed.length-1;
 if(degree<2)return null;
 const nonzero=trimmed.map((v,i)=>!zero(v)?i:-1).filter(i=>i>=0);
 if(!nonzero.length)return null;
 const m=nonzero[0],steps:Step[]=[];
 // 1. Forma monomia: a·x^n = 0 (a ≠ 0) ⇒ x = 0.
 if(nonzero.length===1){
  const eqTex=`${polyLatex(trimmed)}=0`;
  const baseFamily=degree===2?'Equazione di secondo grado monomia':'Equazione monomia';
  const family=domain==='complex'?`${baseFamily} nei numeri complessi`:baseFamily;
  steps.push(work(nstep('Isolo x','Un monomio con coefficiente diverso da zero si annulla solo per x = 0.',Q0),'\\dfrac{0}{1}','x','x=0'));
  steps.push(work(choice('Conclusione','Quando una potenza con coefficiente diverso da zero è uguale a zero?','Solo per x = 0',['Solo per x = 0','Per qualsiasi valore di x','Per nessun valore']),eqTex,eqTex,'x=0'));
  if(domain==='real')verification(steps,left,right,[f(Q0)]);
  else verifyComplexRoots(steps,left,right,[complex(f(Q0))]);
  return {original,family,steps,answers:['0'],answerLatex:['0']};
 }
 // 2. Equazione di secondo grado spuria: a·x² + b·x = 0 (c = 0) ⇒ x(ax + b) = 0.
 if(degree===2&&m===1){
  const a=trimmed[2],b=trimmed[1],reducedEquation=`${polyLatex(trimmed)}=0`,factored=`x\\left(${polyLatex([b,a])}\\right)=0`;
  const family=domain==='complex'?'Equazione di secondo grado spuria nei numeri complessi':'Equazione di secondo grado spuria';
  steps.push(work(choice('Raccoglimento della x','Manca il termine noto: raccolgo la x a fattor comune. Come trovo le soluzioni?','Dal primo fattore ottengo x₁ = 0 e risolvo il secondo fattore',['Dal primo fattore ottengo x₁ = 0 e risolvo il secondo fattore','Cancello la x e perdo una soluzione','Uso la formula completa con c = 0']),reducedEquation,reducedEquation,factored));
  const root2=div(neg(b),a),spuriaFormula='ax+b=0\\implies x_{2}=\\dfrac{-b}{a}';
  const factorEq=`${polyLatex([b,a])}=0`;
  const minusBTex=b.n<0n?`-\\left(${qLatex(b)}\\right)`:qLatex(neg(b));
  const isolateFormula=`\\dfrac{${minusBTex}}{${qLatex(a)}}`;
  const progress=abs(a.n)!==a.d
   ?`\\begin{gathered}${factored}\\\\x_{1}=0\\\\${formulaWithResultLatex('x_{2}',isolateFormula,qLatex(root2))}\\end{gathered}`
   :`\\begin{gathered}${factored}\\\\x_{1}=0\\qquad x_{2}=${qLatex(root2)}\\end{gathered}`;
  const prompt=abs(a.n)!==a.d
   ?'Dal secondo fattore ax + b = 0 porto il termine noto a destra cambiandolo di segno e divido per il coefficiente dell’incognita.'
   :'Pongo uguale a zero il fattore in parentesi: porto il termine noto a destra cambiandolo di segno e scrivo la seconda soluzione.';
  steps.push(work(nstep('Calcolo x₂',prompt,root2,spuriaFormula),factorEq,'x_{2}',progress));
  if(domain==='real')verification(steps,left,right,[f(Q0),f(root2)]);
  else verifyComplexRoots(steps,left,right,[complex(f(Q0)),complex(f(root2))]);
  return {original,family,steps,answers:['0',qText(root2)],answerLatex:['0',qLatex(root2)]};
 }
 // 3. Raccoglimento a fattor comune per grado ≥ 3 senza termine noto: x^m · Q(x) = 0.
 if(degree>=3&&m>=1&&m<degree){
  const quotient=trim(trimmed.slice(m));
  const factorPower:Poly=Array.from({length:m+1},(_,i)=>i===m?Q1:Q0);
  if(!samePolynomial(pMul(factorPower,quotient),trimmed))throw Error('Raccoglimento a fattor comune non verificato.');
  const commonLatex=m===1?'x':`x^{${m}}`,commonPlain=m===1?'x':`x^${m}`;
  const pTools={parse,q,add,neg,mul,div,qText};
  const expectedQuotient=simplePolynomialText(readSimplePolynomial(polyString(quotient),pTools),pTools);
  const factored=`${commonLatex}\\left(${polyLatex(quotient)}\\right)=0`;
  const factorProgress=`\\begin{gathered}${factored}\\\\x_{1}=0\\qquad ${polyLatex(quotient)}=0\\end{gathered}`;
  steps.push({
   title:'Raccoglimento a fattor comune',
   prompt:`Manca il termine noto: raccolgo ${commonPlain} a fattor comune. Divido ogni termine per ${commonPlain} e scrivo il polinomio che resta nella parentesi.`,
   kind:'polynomial',expected:expectedQuotient,
   operationLatex:`\\dfrac{${polyLatex(trimmed)}}{${commonLatex}}`,
   solvedLeftLatex:`\\dfrac{${polyLatex(trimmed)}}{${commonLatex}}`,
   formula:`${polyLatex(trimmed)}=0`,formulaLabel:'EQUAZIONE RIDOTTA',
   progressLatex:factorProgress,noSegment:true,
  });
  steps.push(work(choice('Prodotto nullo','Per la legge di annullamento del prodotto, come procedo dopo il raccoglimento?','Dal fattore raccolto ottengo x₁ = 0 e pongo uguale a zero il polinomio nella parentesi',['Dal fattore raccolto ottengo x₁ = 0 e pongo uguale a zero il polinomio nella parentesi','Cancello il fattore raccolto','Sommo i due fattori']),factored,factored,`${polyLatex(quotient)}=0`));
  if(quotient.length===2){
   const a1=quotient[1],a0=quotient[0],root2=div(neg(a0),a1);
   const factorEq=`${polyLatex(quotient)}=0`;
   const minusA0=a0.n<0n?`-\\left(${qLatex(a0)}\\right)`:qLatex(neg(a0));
   const isolateFormula=`\\dfrac{${minusA0}}{${qLatex(a1)}}`;
   const progress=abs(a1.n)!==a1.d?formulaWithResultLatex('x_{2}',isolateFormula,qLatex(root2)):`x_{2}=${qLatex(root2)}`;
   const prompt=abs(a1.n)!==a1.d
    ?'Pongo uguale a zero il fattore in parentesi: porto il termine noto a destra cambiandolo di segno e divido per il coefficiente dell’incognita.'
    :'Pongo uguale a zero il fattore in parentesi: porto il termine noto a destra cambiandolo di segno e scrivo la soluzione.';
   steps.push(work(nstep('Fattore in parentesi · Calcolo x₂',prompt,root2,'ax+b=0\\implies x_{2}=\\dfrac{-b}{a}'),factorEq,'x_{2}',progress));
   const roots=[f(Q0),f(root2)];verification(steps,left,right,roots);
   return finiteResult(original,'Equazione scomponibile per raccoglimento',steps,roots);
  }
  const inner=polynomialEquation(`${polyString(quotient)}=0`,domain,true);
  const innerSteps=inner.steps.filter(s=>!s.title.startsWith('Verifica')).map(s=>shiftXRootIndex({...s,title:`Fattore in parentesi · ${s.title.replace(/^\d+\s*·\s*/,'')}`},1));
  steps.push(...innerSteps);
  const innerRoots=inner.answers.map(v=>parse(v,fieldRing));
  const roots=uniqueRoots([f(Q0),...innerRoots]);
  verification(steps,left,right,roots);
  return {...finiteResult(original,'Equazione scomponibile per raccoglimento',steps,roots),...(inner.finalGuide?.length?{finalGuide:inner.finalGuide}:{})};
 }
 // 4. Equazione pura / binomia: a·x^k + c = 0 (a ≠ 0, c ≠ 0, tutti gli altri termini nulli).
 if(m===0&&nonzero.length===2){
  const kExp=degree,a=trimmed[kExp],c=trimmed[0],rhs=div(neg(c),a);
  const powerTex=`x^{${kExp}}`,powerPlain=`x${unicodeSuperscript(kExp)}`,isolateOp=`\\dfrac{${qLatex(neg(c))}}{${qLatex(a)}}`;
  const family=kExp===2?(domain==='complex'?'Equazione di secondo grado pura nei numeri complessi':'Equazione di secondo grado pura'):'Equazione binomia';
  const isolateStep=work(nstep(`Isolo ${powerPlain}`,`Manca il termine intermedio: porto il termine noto a destra cambiandolo di segno e isolo ${powerPlain}.`,rhs,`${powerTex}=\\frac{-c}{a}`),isolateOp,powerTex,formulaWithResultLatex(powerTex,isolateOp,qLatex(rhs)));
  // Quando a = 1 il passo di isolamento è banale e viene saltato nel percorso
  // numerico: la guida mostra x^k = rhs al passo di estrazione radice.
  // Quando a ≠ 1 il box chiede proprio di calcolare -c/a: NON anticipare rhs!
  if(eq(a,Q1)){
   isolateStep.guideBefore=[{text:kExp===2?'Equazione pura: isolo x² portando il termine noto al secondo membro.':`Equazione binomia: isolo ${powerPlain} portando il termine noto al secondo membro.`,latex:`${powerTex}=${qLatex(rhs)}`}];
  }
  steps.push(isolateStep);
  if(domain==='complex'&&kExp===2){
   if(rhs.n<0n){
    const pos=neg(rhs),im=fSqrt(f(pos)),r1=complex(f(Q0),im),r2=complex(f(Q0),fNeg(im));
    const rem='x_{1,2}=\\pm\\sqrt{\\frac{-c}{a}}=\\pm\\mathrm{i}\\sqrt{\\frac{c}{a}}';
    steps.push(work(choice('Radice nel campo complesso','Il secondo membro è negativo. Come estraggo la radice quadrata nei numeri complessi?','Uso l’unità immaginaria i, con i² = −1',['Uso l’unità immaginaria i, con i² = −1','La radice è un numero reale','Ignoro il segno negativo']),`${powerTex}=${qLatex(rhs)}`,`${powerTex}=${qLatex(rhs)}`,`\\sqrt{${qLatex(rhs)}}=\\mathrm{i}\\sqrt{${qLatex(pos)}}`));
    const op1=`\\sqrt{${qLatex(rhs)}}`,op2=`-\\sqrt{${qLatex(rhs)}}`;
    const s1:Step={title:'Calcolo x1 complessa',prompt:'Estraggo la radice quadrata con il segno più usando l’unità immaginaria i.',expected:cText(r1),kind:'complex',formula:rem,noSegment:true};
    const s2:Step={title:'Calcolo x2 complessa',prompt:'Scrivo la soluzione opposta con il segno meno.',expected:cText(r2),kind:'complex',formula:rem,noSegment:true};
    steps.push(work(s1,op1,'x_{1}',formulaWithResultLatex('x_{1}',op1,cLatex(r1))),work(s2,op2,'x_{2}',formulaWithResultLatex('x_{2}',op2,cLatex(r2))));
    verifyComplexRoots(steps,left,right,[r1,r2]);
    return {original,family,steps,answers:[cText(r1),cText(r2)],answerLatex:[cLatex(r1),cLatex(r2)]};
   }
   const r1=fSqrt(f(rhs)),r2=fNeg(r1),rem='x_{1,2}=\\pm\\sqrt{\\frac{-c}{a}}';
   const op1=`\\sqrt{${qLatex(rhs)}}`,op2=`-\\sqrt{${qLatex(rhs)}}`;
   const eqContext=eq(a,Q1)?`${polyLatex(trimmed)}=0`:`${powerTex}=${qLatex(rhs)}`;
   const irred=sameDisplayMath(op1,fLatex(r1));
   const s1=work(nstep('Calcolo x₁','Estraggo la radice quadrata positiva.',r1,rem),irred?eqContext:op1,'x_{1}',formulaWithResultLatex('x_{1}',op1,fLatex(r1)));if(!irred)s1.noSegment=true;
   const s2=work(nstep('Calcolo x₂','Scrivo la soluzione opposta con il segno meno.',r2,rem),irred?eqContext:op2,'x_{2}',formulaWithResultLatex('x_{2}',op2,fLatex(r2)));if(!irred)s2.noSegment=true;
   steps.push(s1,s2);verifyComplexRoots(steps,left,right,[complex(r1),complex(r2)]);
   return {original,family,steps,answers:[fText(r1),fText(r2)],answerLatex:[fLatex(r1),fLatex(r2)]};
  }
  if(rhs.n<0n&&kExp%2===0){
   const line=`${powerTex}=${qLatex(rhs)}`;
   steps.push(work(choice('Conclusione','Una potenza con esponente pari può essere uguale a un numero negativo nei reali?','Nessuna soluzione reale',['Due soluzioni reali','Una soluzione reale','Nessuna soluzione reale']),line,line,line));
   return {original,family,steps,answers:[],answerLatex:[],note:'Nessuna soluzione reale',finalGuide:[{text:'Una potenza di esponente pari non può essere negativa nei numeri reali.',latex:`${line}<0`}]};
  }
  if(kExp===2){
   const r1=fSqrt(f(rhs)),r2=fNeg(r1),rem='x_{1,2}=\\pm\\sqrt{\\frac{-c}{a}}';
   const op1=`\\sqrt{${qLatex(rhs)}}`,op2=`-\\sqrt{${qLatex(rhs)}}`;
   const eqContext=eq(a,Q1)?`${polyLatex(trimmed)}=0`:`${powerTex}=${qLatex(rhs)}`;
   const irred=sameDisplayMath(op1,fLatex(r1));
   const s1=work(nstep('Calcolo x₁','Estraggo la radice quadrata positiva per trovare la prima soluzione.',r1,rem),irred?eqContext:op1,'x_{1}',formulaWithResultLatex('x_{1}',op1,fLatex(r1)));if(!irred)s1.noSegment=true;
   const s2=work(nstep('Calcolo x₂','Scrivo la soluzione opposta con il segno meno.',r2,rem),irred?eqContext:op2,'x_{2}',formulaWithResultLatex('x_{2}',op2,fLatex(r2)));if(!irred)s2.noSegment=true;
   steps.push(s1,s2);verification(steps,left,right,[r1,r2]);
   return {original,family,steps,answers:[fText(r1),fText(r2)],answerLatex:[fLatex(r1),fLatex(r2)]};
  }
  const exact=perfectRoot(rhs,kExp);
  if(exact){
   if(kExp%2===1){
    const r1=f(exact),op1=`\\sqrt[${kExp}]{${qLatex(rhs)}}`,rem=`x=\\sqrt[${kExp}]{\\frac{-c}{a}}`;
    const s1=work(nstep('Calcolo x₁',`Estraggo la radice di indice ${kExp}.`,r1,rem),op1,'x_{1}',formulaWithResultLatex('x_{1}',op1,fLatex(r1)));s1.noSegment=true;
    steps.push(s1);verification(steps,left,right,[r1]);
    return {original,family,steps,answers:[fText(r1)],answerLatex:[fLatex(r1)]};
   }
   const r1=f(exact),r2=fNeg(r1),op1=`\\sqrt[${kExp}]{${qLatex(rhs)}}`,op2=`-\\sqrt[${kExp}]{${qLatex(rhs)}}`,rem=`x_{1,2}=\\pm\\sqrt[${kExp}]{\\frac{-c}{a}}`;
   const s1=work(nstep('Calcolo x₁',`Estraggo la radice positiva di indice ${kExp}.`,r1,rem),op1,'x_{1}',formulaWithResultLatex('x_{1}',op1,fLatex(r1)));s1.noSegment=true;
   const s2=work(nstep('Calcolo x₂','Scrivo la soluzione opposta con il segno meno.',r2,rem),op2,'x_{2}',formulaWithResultLatex('x_{2}',op2,fLatex(r2)));s2.noSegment=true;
   steps.push(s1,s2);verification(steps,left,right,[r1,r2]);
   return {original,family,steps,answers:[fText(r1),fText(r2)],answerLatex:[fLatex(r1),fLatex(r2)]};
  }
  if(kExp>=4&&kExp<=12){
   const mid=intermediateRationalPowerRoot(rhs,kExp,perfectRoot);
   if(mid){
    const midOp=mid.divisor===2?`\\sqrt{${qLatex(rhs)}}`:`\\sqrt[${mid.divisor}]{${qLatex(rhs)}}`;
    const remTex=`x^{${mid.remainingExp}}`,remPlain=`x${unicodeSuperscript(mid.remainingExp)}`;
    const evenNote=mid.divisor%2===0&&mid.remainingExp%2===0?' (il valore negativo non è accettabile nei reali)':'';
    const sm=work(nstep(`Calcolo ${remPlain}`,mid.divisor===2?`Estraggo la radice quadrata positiva per trovare ${remPlain}${evenNote}.`:`Estraggo la radice di indice ${mid.divisor} per trovare ${remPlain}${evenNote}.`,f(mid.midValue),`${remTex}=${mid.divisor===2?'\\sqrt{\\frac{-c}{a}}':`\\sqrt[${mid.divisor}]{\\frac{-c}{a}}`}`),midOp,remTex,formulaWithResultLatex(remTex,midOp,qLatex(mid.midValue)));sm.noSegment=true;steps.push(sm);
    const r1=fRoot(f(mid.midValue),mid.remainingExp);
    const absMid=mid.midValue.n<0n?neg(mid.midValue):mid.midValue,absR1=signField(r1)<0?fNeg(r1):r1;
    const posOp=mid.remainingExp===2?`\\sqrt{${qLatex(absMid)}}`:`\\sqrt[${mid.remainingExp}]{${qLatex(absMid)}}`;
    const op1=mid.remainingExp===2?`\\sqrt{${qLatex(mid.midValue)}}`:`\\sqrt[${mid.remainingExp}]{${qLatex(mid.midValue)}}`;
    const remEq=`${remTex}=${qLatex(mid.midValue)}`,irredMid=sameDisplayMath(posOp,fLatex(absR1));
    if(mid.remainingExp%2===1){
     const s1=work(nstep('Calcolo x₁',`Estraggo la radice di indice ${mid.remainingExp} per trovare x₁.`,r1,`x=\\sqrt[${mid.remainingExp}]{${remTex}}`),irredMid?remEq:op1,'x_{1}',formulaWithResultLatex('x_{1}',op1,fLatex(r1)));if(!irredMid)s1.noSegment=true;
     steps.push(s1);verification(steps,left,right,[r1]);
     return {original,family,steps,answers:[fText(r1)],answerLatex:[fLatex(r1)]};
    }
    const r2=fNeg(r1),op2=`-${op1}`,remFormula=mid.remainingExp===2?'x_{1,2}=\\pm\\sqrt{x^{2}}':`x_{1,2}=\\pm\\sqrt[${mid.remainingExp}]{${remTex}}`;
    const s1=work(nstep('Calcolo x₁',mid.remainingExp===2?'Estraggo la radice quadrata positiva per trovare x₁.':`Estraggo la radice positiva di indice ${mid.remainingExp} per trovare x₁.`,r1,remFormula),irredMid?remEq:op1,'x_{1}',formulaWithResultLatex('x_{1}',op1,fLatex(r1)));if(!irredMid)s1.noSegment=true;
    const s2=work(nstep('Calcolo x₂','Scrivo la soluzione opposta con il segno meno.',r2,remFormula),irredMid?remEq:op2,'x_{2}',formulaWithResultLatex('x_{2}',op2,fLatex(r2)));if(!irredMid)s2.noSegment=true;
    steps.push(s1,s2);verification(steps,left,right,[r1,r2]);
    return {original,family,steps,answers:[fText(r1),fText(r2)],answerLatex:[fLatex(r1),fLatex(r2)]};
   }
  }
  if(kExp<=12){
   const r1=fRoot(f(rhs),kExp);
   const absRhs=rhs.n<0n?neg(rhs):rhs,absR1=signField(r1)<0?fNeg(r1):r1;
   const posOp=`\\sqrt[${kExp}]{${qLatex(absRhs)}}`;
   const op1=`\\sqrt[${kExp}]{${qLatex(rhs)}}`;
   const eqContext=eq(a,Q1)?`${polyLatex(trimmed)}=0`:`${powerTex}=${qLatex(rhs)}`;
   const irred=sameDisplayMath(posOp,fLatex(absR1));
   if(kExp%2===1){
    const rem=`x=\\sqrt[${kExp}]{\\frac{-c}{a}}`;
    const s1=work(nstep('Calcolo x₁',`Estraggo la radice di indice ${kExp} per trovare la soluzione.`,r1,rem),irred?eqContext:op1,'x_{1}',formulaWithResultLatex('x_{1}',op1,fLatex(r1)));if(!irred)s1.noSegment=true;
    steps.push(s1);verification(steps,left,right,[r1]);
    return {original,family,steps,answers:[fText(r1)],answerLatex:[fLatex(r1)]};
   }
   const r2=fNeg(r1),op2=`-${op1}`,rem=`x_{1,2}=\\pm\\sqrt[${kExp}]{\\frac{-c}{a}}`;
   const s1=work(nstep('Calcolo x₁',`Estraggo la radice positiva di indice ${kExp} per trovare la prima soluzione.`,r1,rem),irred?eqContext:op1,'x_{1}',formulaWithResultLatex('x_{1}',op1,fLatex(r1)));if(!irred)s1.noSegment=true;
   const s2=work(nstep('Calcolo x₂','Scrivo la soluzione opposta con il segno meno.',r2,rem),irred?eqContext:op2,'x_{2}',formulaWithResultLatex('x_{2}',op2,fLatex(r2)));if(!irred)s2.noSegment=true;
   steps.push(s1,s2);verification(steps,left,right,[r1,r2]);
   return {original,family,steps,answers:[fText(r1),fText(r2)],answerLatex:[fLatex(r1),fLatex(r2)]};
  }
  throw Error(`La radice reale di indice ${kExp} non è ancora verificabile con radicali elementari.`);
 }
 return null;
}

/** Secondo grado completo a coefficienti razionali in ℂ, con verifica esatta
 * di entrambi i membri per ciascuna radice complessa coniugata. */
function complexQuadratic(original:string,left:Poly,right:Poly,a:Q,b:Q,delta:Q,steps:Step[],family:string):Exercise {
 const positive=neg(delta),sqrt=fSqrt(f(positive));
 const re=f(div(neg(b),mul(q(2),a))),im=fDiv(sqrt,f(mul(q(2),a)));
 const roots=[complex(re,im),complex(re,fNeg(im))];
 const shownDelta=`\\Delta=${qLatex(delta)}`;
 steps.push(work(choice('Radice del delta','Il delta è negativo. Quale proprietà uso nei numeri complessi?',
  'Uso l’unità immaginaria i, con i² = −1',['Uso l’unità immaginaria i, con i² = −1','La radice è un numero reale','Ignoro il segno del delta']),
  shownDelta,shownDelta,`\\sqrt{${qLatex(delta)}}=\\mathrm{i}\\sqrt{${qLatex(positive)}}`));
 const reminder=`x_{1,2}=\\dfrac{-b\\pm\\mathrm{i}\\sqrt{-\\Delta}}{2a}`;
 roots.forEach((root,i)=>{
  const sign=i===0?'+':'-',op=`\\dfrac{${qLatex(neg(b))}${sign}\\mathrm{i}\\sqrt{${qLatex(positive)}}}{2\\cdot(${qLatex(a)})}`;
  const step:Step={title:`Calcolo x${i+1} complessa`,prompt:`Uso la formula con il segno ${i===0?'più':'meno'} e scrivo il numero complesso usando i.`,expected:cText(root),kind:'complex',formula:reminder};
  steps.push(work(step,op,`x_{${i+1}}`,formulaWithResultLatex(`x_{${i+1}}`,op,cLatex(root))));
 });
 verifyComplexRoots(steps,left,right,roots);
 return {original,family:`${family} nei numeri complessi`,steps,answers:roots.map(cText),answerLatex:roots.map(cLatex)};
}

/** Separa soltanto prodotti espliciti o parentesi affiancate. Alla fine la
 * moltiplicazione dei fattori viene confrontata ESATTAMENTE col polinomio
 * originale, per non trasformare una somma o una divisione in prodotto. */
function splitFactoredProduct(input:string):string[]|null {
 let s=normalise(input);
 const fullyWrapped=(text:string)=>{
  if(!text.startsWith('(')||!text.endsWith(')'))return false;
  let d=0;for(let i=0;i<text.length;i++){if(text[i]==='(')d++;else if(text[i]===')')d--;if(d===0&&i<text.length-1)return false;if(d<0)return false;}return d===0;
 };
 while(fullyWrapped(s))s=s.slice(1,-1);
 const parts:string[]=[];let start=0,depth=0;
 const push=(end:number)=>{const v=s.slice(start,end);if(v)parts.push(v);start=end;};
 for(let i=0;i<s.length;i++){
  const ch=s[i];
  if(ch==='('){
   if(depth===0&&i>start&&/[xX0-9)]/.test(s[i-1]))push(i);
   depth++;
  } else if(ch===')'){
   depth--;if(depth<0)return null;
   if(depth===0&&i+1<s.length&&/[xX0-9(]/.test(s[i+1]))push(i+1);
  } else if(ch==='*'&&depth===0){
   if(i===start)return null;push(i);start=i+1;
  } else if(depth===0&&(ch==='+'||(ch==='-'&&i>start&&s[i-1]!=='^')))return null;
 }
 if(depth!==0)return null;
 if(start<s.length)push(s.length);
 return parts.length>1?parts:null;
}
function samePolynomial(a:Poly,b:Poly):boolean {
 const x=trim([...a]),y=trim([...b]);return x.length===y.length&&x.every((v,i)=>eq(v,y[i]));
}
function factoredEquation(original:string):Exercise|null {
 const [leftText,rightText]=eqParts(original);let left:Poly,right:Poly;
 try {left=parse(leftText,pRing);right=parse(rightText,pRing);}catch{return null;}
 let factorSide:string,sidePoly:Poly;
 if(isZeroPoly(right)){factorSide=leftText;sidePoly=left;}
 else if(isZeroPoly(left)){factorSide=rightText;sidePoly=right;}
 else return null;
 if(isZeroPoly(sidePoly)||trim([...sidePoly]).length>7)return null;
 const raw=splitFactoredProduct(factorSide);if(!raw)return null;
 let factors:Poly[];
 try { factors=raw.map(x=>parse(x,pRing)); } catch { return null; }
 if(factors.filter(p=>trim([...p]).length>1).length<2)return null;
 const reconstructed=factors.reduce((a,b)=>pMul(a,b),[Q1] as Poly);
 if(!samePolynomial(reconstructed,sidePoly))return null;
 const shown=`${factors.map(p=>`(${polyLatex(p)})`).join('\\cdot')}=0`;
 const steps:Step[]=[work(choice('Prodotto nullo','Un prodotto è uguale a zero. Come procedo?','Pongo uguale a zero almeno un fattore',['Pongo uguale a zero almeno un fattore','Sommo tutti i fattori','Divido per un fattore senza controllarlo']),shown,shown,shown)];
 const used:Poly[]=[],roots:Field[]=[];
 for(let i=0;i<factors.length;i++){
  if(trim([...factors[i]]).length===1)continue;
  // (A(x))^n=0 ha gli stessi zeri di A(x), per n intero positivo.
  let factor=factors[i],factorText=normalise(raw[i]);const pos=topPower(factorText);
  if(pos>=0&&/^\d+$/.test(factorText.slice(pos+1))&&Number(factorText.slice(pos+1))>0){
   try { const base=parse(factorText.slice(0,pos),pRing); if(trim([...base]).length>1)factor=base; } catch { /* conservo il fattore completo */ }
  }
  if(used.some(p=>samePolynomial(p,factor)))continue;used.push(factor);
  const equation=`${polyLatex(factor)}=0`,solved=solvedPoly(factor);
  if(solved.note==='Tutti i numeri reali')throw Error('Fattore nullo non verificabile.');
  steps.push(...branchSteps(solved,`Fattore ${used.length}`,equation));
  roots.push(...solved.answers.map(v=>parse(v,fieldRing)));
 }
 const distinct=uniqueRoots(roots);verification(steps,left,right,distinct);
 return finiteResult(original,'Equazione già scomposta in fattori',steps,distinct);
}

/* Famiglie aggiuntive: solo trasformazioni equivalenti controllate in ℝ.
   Le condizioni dei denominatori sono raccolte durante il parsing originale,
   prima di qualunque semplificazione o moltiplicazione tra i membri. */
function signField(x:Field):number {
 x=clean(x); const as=x.a.n<0n?-1:x.a.n>0n?1:0, bs=x.b.n<0n?-1:x.b.n>0n?1:0;
 if(!bs)return as;if(!as)return bs;if(as===bs)return as;
 const k=fieldIndex(x);
 const absA=x.a.n<0n?neg(x.a):x.a, absB=x.b.n<0n?neg(x.b):x.b;
 const ak=qIntPow(absA,k),bk=mul(qIntPow(absB,k),q(x.r));
 const diff=sub(ak,bk).n;return diff===0n?0:diff>0n?as:bs;
}
function eqParts(input:string):[string,string] {
 if((input.match(/=/g)||[]).length!==1)throw Error('Scrivi una sola equazione con un solo segno =.');
 const [a,b]=input.split('=');if(!a.trim()||!b.trim())throw Error('Scrivi entrambi i membri dell’equazione.');return [a,b];
}
const isZeroPoly=(p:Poly)=>trim([...p]).length===1&&zero(p[0]);
function polyString(p:Poly):string {
 p=trim([...p]);return p.map((v,i)=>zero(v)?'':`(${qText(v)})${i===0?'':i===1?'*x':`*x^${i}`}`).filter(Boolean).join('+')||'0';
}
function polyLatex(p:Poly):string {
 const parts:string[]=[];for(let i=p.length-1;i>=0;i--){const v=p[i];if(zero(v))continue;const magnitude=q(abs(v.n),v.d),term=i===0?qLatex(magnitude):`${eq(magnitude,Q1)?'':qLatex(magnitude)}x${i>1?`^{${i}}`:''}`;parts.push(`${v.n<0n?'-':parts.length?'+':''}${term}`);}return parts.join('')||'0';
}
function productLatex(a:Poly,b:Poly):string {
 if(isZeroPoly(a)||isZeroPoly(b))return '0';
 const ac=trim([...a]).length===1,bc=trim([...b]).length===1;
 if(ac&&eq(a[0],Q1))return polyLatex(b);if(bc&&eq(b[0],Q1))return polyLatex(a);
 if(ac&&!bc)return `${polyLatex(a)}(${polyLatex(b)})`;if(bc&&!ac)return `${polyLatex(b)}(${polyLatex(a)})`;
 return `(${polyLatex(a)})(${polyLatex(b)})`;
}
function solvedPoly(p:Poly):Exercise {return polynomialEquation(`${polyString(p)}=0`);}
function realRoots(p:Poly):Field[] {
 const ex=solvedPoly(p);if(ex.note==='Tutti i numeri reali')throw Error('Questa forma produce un insieme infinito non ancora rappresentabile nel percorso.');
 return ex.answers.map(a=>parse(a,fieldRing));
}
function uniqueRoots(roots:Field[]):Field[] {return roots.filter((r,i)=>roots.findIndex(x=>fEq(r,x))===i);}
function finiteResult(original:string,family:string,steps:Step[],roots:Field[],empty='Nessuna soluzione reale'):Exercise {
 roots=uniqueRoots(roots);return {original,family,steps,answers:roots.map(fText),answerLatex:roots.map(fLatex),...(roots.length?{}:{note:empty})};
}
/** Radici isolate e filtrate con sole condizioni algebriche esatte. Non si
 * usa l'approssimazione dell'intervallo per stabilire segni o uguaglianze. */
function filteredIsolatedRoots(poly:Poly,conditions:PolynomialCondition[]):RootInterval[] {
 const accepted:RootInterval[]=[];
 for(const initial of isolateRealPolynomialRoots(poly).intervals){
  let interval=initial,good=true;
  for(const condition of conditions){
   const checked=polynomialSignAtIsolatedRoot(poly,condition.polynomial,interval);
   interval=checked.interval;
   if(condition.relation==='>'?checked.sign<=0:condition.relation==='>='?checked.sign<0:checked.sign===0)good=false;
  }
  if(good)accepted.push(interval);
 }
 return accepted;
}
function isolatedRootLatex(poly:Poly,interval:RootInterval,symbol='x'):string {
 const expression=symbol==='x'?polyLatex(poly):polyInSymbolLatex(poly,symbol);
 return `\\operatorname{radice}_{(${qLatex(interval.left)},${qLatex(interval.right)})}\\!\\left(${expression}=0\\right)`;
}
function branchSteps(ex:Exercise,prefix:string,workingEquation?:string):Step[] {
 const out=ex.steps.filter(s=>!s.title.startsWith('Verifica')).map(s=>({...s,title:`${prefix} · ${s.title.replace(/^\d+\s*·\s*/,'')}`}));
 // Il coefficiente a mostra già l'equazione ridotta come operazione.
 // La precedente equazione non sviluppata sarebbe fuorviante e ridondante.
 if(workingEquation&&out.length&&!out[0].formula&&!isQuadraticCoefficientA(out[0])){out[0].formula=workingEquation;out[0].formulaLabel='EQUAZIONE DI LAVORO';}
 // Anche le equazioni ottenute DOPO una trasformazione devono mostrare i
 // calcoli necessari, ad esempio (2)^2 prima di x+1=4. Il testo di lavoro
 // è polinomiale, mentre le condizioni della famiglia rimangono nel chiamante.
 if(workingEquation&&!/\\\\(?:begin|end|text|operatorname)/.test(workingEquation)){
  try {
   const prep=guidedNormalization(workingEquation,ex.family,{normalize:normalise,parse,q,add,sub,neg,mul,div,qText,qLatex},{forceLinear:true});
   if(prep?.steps.length)return [...prep.steps.map(s=>({...s,title:`${prefix} · ${s.title}`})),...out];
  }catch(error){
   // Formule di lavoro non rappresentabili non vengono reinterpretate.
   // Gli errori interni di equivalenza non devono essere mascherati.
   if(error instanceof Error && /controllo dei coefficienti non riuscito/i.test(error.message))throw error;
  }
 }
 return out;
}

type RationalExpression={num:Poly;den:Poly;restrictions:Poly[]};
const rx=(num:Poly,den:Poly=[Q1],restrictions:Poly[]=[]):RationalExpression=>({num,den,restrictions});
function rationalLatex(value:RationalExpression, root?:Field):string {
 const num=root?substitutedPolyLatex(value.num,root):polyLatex(value.num);
 const den=root?substitutedPolyLatex(value.den,root):polyLatex(value.den);
 return value.den.length===1&&eq(value.den[0],Q1)?num:`\\dfrac{${num}}{${den}}`;
}
function exclusionLatex(values:Field[]):string {
 const distinct=uniqueRoots(values);
 return distinct.length?distinct.map(v=>`x\\ne ${fLatex(v)}`).join('\\quad '):'x\\in\\mathbb{R}';
}
const rationalRing:Ring<RationalExpression>={
 num:v=>rx([v]),variable:()=>rx([Q0,Q1]),
 add:(a,b)=>rx(pAdd(pMul(a.num,b.den),pMul(b.num,a.den)),pMul(a.den,b.den),[...a.restrictions,...b.restrictions]),
 neg:a=>rx(pNeg(a.num),a.den,a.restrictions),
 mul:(a,b)=>rx(pMul(a.num,b.num),pMul(a.den,b.den),[...a.restrictions,...b.restrictions]),
 div:(a,b)=>{if(isZeroPoly(b.num))throw Error('Un denominatore è sempre zero: l’espressione non è definita.');return rx(pMul(a.num,b.den),pMul(a.den,b.num),[...a.restrictions,...b.restrictions,b.num]);},
 pow:(a,n)=>{if(Math.abs(n)>8)throw Error('Esponente troppo grande per le equazioni fratte di questa anteprima.');if(n===0&&(trim([...a.num]).length>1||isZeroPoly(a.num)))throw Error('Questa potenza a esponente zero richiede condizioni sulla base: non è ancora supportata.');if(n<0&&isZeroPoly(a.num))throw Error('Un denominatore è sempre zero: l’espressione non è definita.');let num:Poly=[Q1],den:Poly=[Q1];for(let i=0;i<Math.abs(n);i++){num=pMul(num,a.num);den=pMul(den,a.den);}return n<0?rx(den,num,[...a.restrictions,a.num]):rx(num,den,a.restrictions);},
};

/** Numeratore portato a zero per confrontare esattamente due equazioni
 * razionali ricavate tramite sostituzione. Le restrizioni restano separate. */
export function rationalPolynomialCertificate(original:string):string[] {
 const [a,b]=eqParts(original),left=parse(a,rationalRing),right=parse(b,rationalRing);
 return trim(pAdd(pMul(left.num,right.den),pNeg(pMul(right.num,left.den)))).map(qText);
}

/** Mantiene somme e prodotti NON svolti quando si eliminano i denominatori.
 * Le condizioni restano quelle controllate da rationalRing. Il polinomio
 * ottenuto è confrontato esattamente con il motore prima di mostrarlo. */
type DraftFraction={num:string;den:string};
function draftHasSum(value:string):boolean {
 let depth=0;
 for(let i=0;i<value.length;i++){
  if(value[i]==='(')depth++;else if(value[i]===')')depth--;
  else if(depth===0&&i>0&&(value[i]==='+'||value[i]==='-')&&value[i-1]!=='^')return true;
 }
 return false;
}
const draftFactor=(a:string)=>draftHasSum(a)?`(${a})`:a;
const draftMul=(a:string,b:string)=>a==='0'||b==='0'?'0':a==='1'?b:b==='1'?a:`${draftFactor(a)}*${draftFactor(b)}`;
const draftAdd=(a:string,b:string)=>a==='0'?b:b==='0'?a:`${a}${b.startsWith('-')?'':'+'}${b}`;
const draftNeg=(a:string)=>a==='0'?'0':/^-?\d+(?:\/\d+)?$/.test(a)?(a.startsWith('-')?a.slice(1):`-${a}`):`-(${a})`;
// Il denominatore interno di ogni polinomio è 1: elevarlo non deve
// introdurre fattori 1², 1³, … nella guida o in successivi box inutili.
// Una base diversa da 1, anche negativa o letterale, rimane invariata.
const draftPower=(a:string,n:number)=>n===0||a==='1'?'1':n===1?a:`${/^[a-zA-Z0-9]+$/.test(a)?a:`(${a})`}^${n}`;
const draftRing:Ring<DraftFraction>={
 num:v=>({num:v.d===1n?String(v.n):`(${qText(v)})`,den:'1'}),
 variable:()=>({num:'x',den:'1'}),special:()=>({num:'y',den:'1'}),symbol:name=>({num:name,den:'1'}),
 add:(a,b)=>({num:draftAdd(draftMul(a.num,b.den),draftMul(b.num,a.den)),den:draftMul(a.den,b.den)}),
 neg:a=>({num:draftNeg(a.num),den:a.den}),
 mul:(a,b)=>({num:draftMul(a.num,b.num),den:draftMul(a.den,b.den)}),
 div:(a,b)=>({num:draftMul(a.num,b.den),den:draftMul(a.den,b.num)}),
 pow:(a,n)=>n<0?({num:draftPower(a.den,-n),den:draftPower(a.num,-n)}):({num:draftPower(a.num,n),den:draftPower(a.den,n)}),
};
function clearedWithoutExpansion(original:string,expected:Poly):string {
 const [a,b]=eqParts(original),left=parse(a,draftRing),right=parse(b,draftRing);
 const plain=`${draftMul(left.num,right.den)}=${draftMul(right.num,left.den)}`;
 let actual:Poly;
 try{actual=polynomial(plain).p;}catch{throw Error('Questa equazione richiede troppi passaggi per mostrare in sicurezza l’eliminazione dei denominatori.');}
 if(!samePolynomial(actual,expected))throw Error('Eliminazione dei denominatori non verificata: le due forme non coincidono.');
 return plain;
}
function rationalEquation(original:string):Exercise {
 const [a,b]=eqParts(original),left=parse(a,rationalRing),right=parse(b,rationalRing);
 const rawRestrictions=[...left.restrictions,...right.restrictions].filter(p=>trim([...p]).length>1);
 const restrictions=rawRestrictions.filter((p,idx)=>rawRestrictions.findIndex(other=>samePolynomial(p,other))===idx);
 if(!restrictions.length)throw Error('Questa forma non è ancora supportata.');
 const steps:Step[]=[],excluded:Field[]=[];
 for(let i=0;i<restrictions.length;i++){
  const p=restrictions[i],tp=trim([...p]);if(tp.length>7)throw Error('Il denominatore ha grado superiore a 6: non riesco ancora a verificare tutte le condizioni di esistenza.');
  const roots=realRoots(p),higher=tp.length>3;
  const nonzeroDen=tp.map((coef,idx)=>!zero(coef)?idx:-1).filter(idx=>idx>=0);
  const unitMonomialDen=nonzeroDen.length===1&&nonzeroDen[0]>=1&&abs(tp[nonzeroDen[0]].n)===tp[nonzeroDen[0]].d;
  if(unitMonomialDen){
   excluded.push(...roots);
   const op=`${polyLatex(p)}=0`;
   steps.push(work(choice(`Condizioni di esistenza · ${i+1}`,'Quale condizione impone il denominatore considerato?','L’incognita deve essere diversa da zero',['L’incognita deve essere diversa da zero','L’incognita deve essere uguale a zero','Non servono condizioni']),op,op,exclusionLatex(excluded)));
  }else if(higher){
   const domain=solvedPoly(p);steps.push(...branchSteps(domain,`Denominatore ${i+1} · ricerca degli zeri`,`${polyLatex(p)}=0`));
   if(roots.length){excluded.push(...roots);const op=`${polyLatex(p)}=0`;steps.push(work(choice(`Condizioni di esistenza · ${i+1}`,'Che cosa faccio con i valori appena trovati, che annullano il denominatore?','Li escludo dalle soluzioni',['Li escludo dalle soluzioni','Li accetto sempre','Li sostituisco senza controllare']),op,op,exclusionLatex(excluded)));}
   else {const op=`${polyLatex(p)}=0`;steps.push(work(choice(`Condizioni di esistenza · ${i+1}`,'Il denominatore considerato può essere zero nei numeri reali?','No',['Sì','No']),op,op,exclusionLatex(excluded)));}
  }else if(!roots.length){const completeQuad=tp.length===3&&!zero(tp[1])&&!zero(tp[0]);const domain=choice(`Condizioni di esistenza · ${i+1}`,'Il denominatore considerato può essere zero nei numeri reali?','No',['Sì','No']);const op=`${polyLatex(p)}=0`;domain.formula=completeQuad?`\\begin{gathered}${op}\\\\\\Delta=b^{2}-4ac\\end{gathered}`:`\\begin{gathered}${op}\\\\x^{2}=\\frac{-c}{a}<0\\end{gathered}`;domain.formulaLabel='DENOMINATORE DA CONTROLLARE';steps.push(work(domain,op,op,exclusionLatex(excluded)));}
  else roots.forEach((v,j)=>{const quadratic=tp.length===3,completeQuad=quadratic&&!zero(tp[1])&&!zero(tp[0]),spuriaQuad=quadratic&&!zero(tp[1])&&zero(tp[0]),puraQuad=quadratic&&zero(tp[1])&&!zero(tp[0]);const prompt=completeQuad&&roots.length>1?`Trovo il valore che annulla il denominatore usando la formula risolutiva con il segno ${j===0?'più':'meno'}: va escluso.`:spuriaQuad?'Trovo il valore che annulla il denominatore raccogliendo la x: va escluso.':puraQuad?`Trovo il valore che annulla il denominatore isolando x² (segno ${j===0?'più':'meno'}): va escluso.`:'Trovo il valore di x che annulla il denominatore considerato: va escluso.';const op=`${polyLatex(p)}=0`;const reminder=completeQuad?`\\begin{gathered}${op}\\\\\\Delta=b^{2}-4ac\\\\x_{1,2}=\\frac{-b\\pm\\sqrt{\\Delta}}{2a}\\end{gathered}`:spuriaQuad?`\\begin{gathered}${op}\\\\x\\left(${polyLatex(tp.slice(1))}\\right)=0\\end{gathered}`:puraQuad?`\\begin{gathered}${op}\\\\x_{1,2}=\\pm\\sqrt{\\frac{-c}{a}}\\end{gathered}`:op;const s=nstep(`Condizioni di esistenza · ${i+1}.${j+1}`,prompt,v,reminder);s.formulaLabel='DENOMINATORE DA CONTROLLARE';excluded.push(v);steps.push(work(s,op,'x',exclusionLatex(excluded)));});
 }
 const banned=uniqueRoots(excluded);
 const p=pAdd(pMul(left.num,right.den),pNeg(pMul(right.num,left.den)));
 const initial=equationToLatex(original),clearedPlain=clearedWithoutExpansion(original,p),cleared=equationToLatex(clearedPlain);
 steps.push(work(choice('Elimino i denominatori','Dopo aver indicato le condizioni di esistenza, quale operazione posso usare?','Moltiplicare entrambi i membri per i denominatori',['Moltiplicare entrambi i membri per i denominatori','Cancellare tutte le x','Ignorare le condizioni di esistenza']),initial,initial,cleared));
 if(trim([...p]).length>7)throw Error('Dopo aver eliminato i denominatori si ottiene un grado superiore a 6: questa forma non è ancora supportata.');
 const reduced=solvedPoly(p);steps.push(...branchSteps(reduced,'Equazione ottenuta',clearedPlain));
 if(reduced.note==='Tutti i numeri reali'){
  steps.push(work(choice('Conclusione','L’uguaglianza ottenuta è un’identità. Quali valori restano ammessi?','Tutti i reali che rispettano le condizioni di esistenza',['Tutti i numeri reali','Tutti i reali che rispettano le condizioni di esistenza','Nessuna soluzione reale']),cleared,cleared,exclusionLatex(banned)));
  return {original,family:'Equazione fratta',steps,answers:[],answerLatex:[],note:banned.length?`Tutti i numeri reali tranne: ${banned.map(fText).join(', ')}.`:'Tutti i numeri reali'};
 }
 const candidates=reduced.answers.map(v=>parse(v,fieldRing)),accepted:Field[]=[];
 candidates.forEach((r,i)=>{
  const admissible=!banned.some(x=>fEq(x,r));
  const substituteLeft=rationalLatex(left,r),substituteRight=rationalLatex(right,r);
  const decision=work(choice(`Controllo candidato ${i+1}`,`Il candidato già trovato ${fText(r)} rispetta le condizioni di esistenza?`,admissible?'Sì, è ammesso':'No, va escluso',['Sì, è ammesso','No, va escluso']),`x=${fLatex(r)}\\quad ${exclusionLatex(banned)}`,'',candidateProgress(r,admissible));
  for(const den of restrictions){
   const denExt=evalPolyExt(den,r);
   if(admissible&&denExt.vec.every(zero))throw Error('Il candidato ammesso annulla un denominatore originale.');
  }
  try{
   decision.numericReplacement=restrictions.map((den,j)=>{
    const operation=substitutedPolyLatex(den,r),value=evalPoly(den,r);
    const progress=j===restrictions.length-1?`\\begin{gathered}${operation}=${fLatex(value)}\\\\${candidateProgress(r,admissible)}\\end{gathered}`:`${operation}=${fLatex(value)}`;
    return work(nstep(`Verifica candidato ${i+1} · denominatore ${j+1}`,'Sostituisco il candidato nel denominatore originale e calcolo. Un denominatore uguale a zero esclude il candidato.',value),operation,operation,progress);
   });
  }catch{
   // Per radici di indice k >= 3 un denominatore di grado intermedio può
   // contenere potenze diverse di ᵏ√r pur essendo verificato non nullo sopra.
  }
  steps.push(decision);
  if(admissible){
   const lDenExt=evalPolyExt(left.den,r),rDenExt=evalPolyExt(right.den,r);
   if(lDenExt.vec.every(zero)||rDenExt.vec.every(zero))throw Error('Divisione per zero nella verifica interna.');
   const lExt=divExtVec(evalPolyExt(left.num,r).vec,lDenExt.vec,q(lDenExt.r));
   const rExt=divExtVec(evalPolyExt(right.num,r).vec,rDenExt.vec,q(rDenExt.r));
   if(!lExt.every((c,idx)=>eq(c,rExt[idx]))||!verifyRationalExprAtField(a,b,r))
    throw Error('Verifica interna dell’equazione fratta non riuscita.');
   const lField=extVecToField(lExt,lDenExt.r),rField=extVecToField(rExt,rDenExt.r);
   if(lField&&rField){
    steps.push(work(nstep(`Verifica ${i+1} · primo membro`,'Sostituisco il candidato ammesso nell’equazione iniziale e calcolo il primo membro.',lField),substituteLeft,substituteLeft,`${fLatex(lField)}=${substituteRight}`));
    steps.push(work(nstep(`Verifica ${i+1} · secondo membro`,'Calcolo il secondo membro dell’equazione iniziale.',rField),substituteRight,substituteRight,`${fLatex(lField)}=${fLatex(rField)}`));
   }
   accepted.push(r);
  }
 });
 return finiteResult(original,'Equazione fratta',steps,accepted);
}

/** Fallback esatto per fratte con polinomi non scomponibili nelle forme
 * elementari: conserva OGNI condizione originale, anche se una frazione si
 * semplifica. Un gcd razionale elimina solo gli zeri vietati dal dominio. */
function rationalEquationByIsolation(original:string):Exercise {
 const [a,b]=eqParts(original),left=parse(a,rationalRing),right=parse(b,rationalRing);
 const restrictions=[...left.restrictions,...right.restrictions].filter(p=>trim([...p]).length>1);
 if(!restrictions.length)throw Error('Non sono presenti denominatori dipendenti dalla x.');
 const conditions=restrictions.map(p=>`${polyLatex(p)}\\ne0`).join('\\quad\\text{e}\\quad ');
 const p=trim(pAdd(pMul(left.num,right.den),pNeg(pMul(right.num,left.den))));
 const initial=equationToLatex(original),clearedPlain=clearedWithoutExpansion(original,p),cleared=equationToLatex(clearedPlain);
 const prefix:Step[]=[
  work(choice('Condizioni di esistenza','Quale condizione devono rispettare tutti i denominatori originali?',
   'Devono essere diversi da zero',['Devono essere diversi da zero','Devono essere tutti uguali a zero','Le condizioni non servono']),initial,initial,conditions),
  work(choice('Elimino i denominatori','Dopo le condizioni di esistenza, quale operazione posso eseguire?',
   'Moltiplico entrambi i membri per i denominatori',['Moltiplico entrambi i membri per i denominatori','Cancello le x','Ignoro il dominio']),initial,initial,cleared),
 ];
 const prep=guidedNormalization(clearedPlain,'Equazione di primo grado',{normalize:normalise,parse,q,add,sub,neg,mul,div,qText,qLatex},{forceLinear:true});
 if(prep?.steps.length)prefix.push(...prep.steps.map(s=>({...s,title:`Equazione ottenuta · ${s.title}`})));
 if(isZeroPoly(p)){
  prefix.push(work(choice('Conclusione','L’uguaglianza ottenuta è un’identità. Quali valori mantengo?',
   'Solo i reali che rispettano le condizioni di esistenza',['Solo i reali che rispettano le condizioni di esistenza','Sempre tutti i reali','Nessun valore']),cleared,cleared,conditions));
  return {original,family:'Equazione fratta con dominio esatto',steps:prefix,answers:[],answerLatex:[],solutionLatex:realSet(conditions)};
 }
 const reduced=removeForbiddenPolynomialFactors(p,restrictions);
 const filtered=polyLatex(reduced.coefficients);
 prefix.push(work(choice('Controllo del dominio','Come tratto gli eventuali zeri comuni al polinomio ottenuto e a un denominatore originale?',
  'Escludo i valori che annullano un denominatore',['Escludo i valori che annullano un denominatore','Accetto tutti senza controllare','Elimino tutte le soluzioni']),
  `${polyLatex(p)}=0`,`${polyLatex(p)}=0`,`${filtered}=0\\quad\\text{con}\\quad ${conditions}`));
 const isolated=buildIsolatedPolynomial(original,reduced.coefficients,filtered);
 return {...isolated,family:'Equazione fratta con isolamento esatto',steps:[...prefix,...isolated.steps]};
}

function unwrapCall(s:string,name:string):string|null {
 s=normalise(s);const prefix=name+'(';if(!s.startsWith(prefix)||!s.endsWith(')'))return null;
 let depth=0;for(let i=name.length;i<s.length;i++){if(s[i]==='(')depth++;else if(s[i]===')')depth--;if(depth===0&&i<s.length-1)return null;if(depth<0)return null;}return depth===0?s.slice(prefix.length,-1):null;
}
function onlyLinear(s:string):Poly {const p=trim(parse(s,pRing));if(p.length>2)throw Error('Questa forma è supportata solo con espressioni di primo grado nella x.');return p;}
function onlyQuadratic(s:string):Poly {const p=trim(parse(s,pRing));if(p.length>3)throw Error('Questa forma è supportata solo con espressioni fino al secondo grado nella x.');return p;}
/** Gradi superiori solo se le equazioni risultanti sono completamente
 * scomponibili dal motore esatto; nessun campionamento numerico. */
function onlyPolynomial(s:string,maxDegree=6):Poly {
 const p=trim(parse(s,pRing));
 if(p.length>maxDegree+1)throw Error(`Questa forma è supportata solo fino al grado ${maxDegree}.`);
 return p;
}
function rootEquation(original:string):Exercise {
 const [a,b]=eqParts(original);const la=unwrapCall(a,'sqrt'),rb=unwrapCall(b,'sqrt');
 if(la!==null&&rb!==null)return twoRootEquation(original,la,rb);
 if(la===null&&rb===null)throw Error('Isola la radice quadrata, per esempio sqrt(x+3)=x-3 oppure sqrt(x+3)=sqrt(2*x).');
 const rad=onlyPolynomial(la!==null?la:rb!),other=onlyPolynomial(la!==null?b:a,3);
 const rootLine=`\\sqrt{${polyLatex(rad)}}=${polyLatex(other)}`;
 const conditions=`${polyLatex(rad)}\\ge0\\quad\\text{e}\\quad ${polyLatex(other)}\\ge0`;
 const squared=`${polyLatex(rad)}=(${polyLatex(other)})^{2}`;
 const steps:Step[]=[work(choice('Condizioni di esistenza','Prima di elevare al quadrato, quali condizioni devo controllare?','Radicando e membro senza radice non negativi',['Radicando e membro senza radice non negativi','Solo il radicando non negativo','Non servono condizioni']),rootLine,rootLine,conditions)];
 steps.push(work(choice('Elevo al quadrato','Come posso eliminare la radice quadrata isolata?','Elevo entrambi i membri al quadrato',['Elevo entrambi i membri al quadrato','Cancello la radice senza fare altro','Cambio il segno del secondo membro']),rootLine,rootLine,squared));
 const p=pAdd(rad,pNeg(pMul(other,other)));let reduced:Exercise;
 try{reduced=solvedPoly(p);}catch{
  const fallback=buildConditionalIsolatedPolynomial(original,p,polyLatex(p),[
   {polynomial:rad,polynomialLatex:polyLatex(rad),relation:'>='},
   {polynomial:other,polynomialLatex:polyLatex(other),relation:'>='},
  ]);
  return {...fallback,family:'Equazione irrazionale con dominio esatto',steps:[...steps,...fallback.steps]};
 }
 if(reduced.note==='Tutti i numeri reali'){
  steps.push(work(choice('Conclusione','La trasformazione è un’identità. Quali valori mantengo?','Quelli che rispettano entrambe le condizioni',['Tutti senza controlli','Quelli che rispettano entrambe le condizioni','Nessun valore']),squared,squared,conditions));
  return {original,family:'Equazione irrazionale',steps,answers:[],answerLatex:[],solutionLatex:realSet(conditions)};
 }
 steps.push(...branchSteps(reduced,'Equazione dopo il quadrato',`${polyLatex(rad)}=(${polyLatex(other)})^{2}`));
 const candidates=reduced.answers.map(v=>parse(v,fieldRing)),accepted:Field[]=[];
 candidates.forEach((r,i)=>{
  const right=evalPoly(other,r),radval=evalPoly(rad,r);const good=signField(right)>=0&&signField(radval)>=0&&fEq(fMul(right,right),radval);
  const radOp=substitutedPolyLatex(rad,r),otherOp=substitutedPolyLatex(other,r),check=`\\sqrt{${radOp}}=${otherOp}`;
  const decision=work(choice(`Controllo candidato ${i+1}`,`Il candidato già trovato ${fText(r)} rispetta le condizioni iniziali e l’uguaglianza originale?`,good?'Sì, è ammesso':'No, va escluso',['Sì, è ammesso','No, va escluso']),check,check,candidateProgress(r,good));
  if(!good)decision.numericReplacement=[
   work(nstep(`Verifica candidato ${i+1} · radicando`,'Sostituisco il candidato nel radicando e calcolo.',radval),radOp,radOp,`${radOp}=${fLatex(radval)}`),
   work(nstep(`Verifica candidato ${i+1} · altro membro`,'Calcolo l’altro membro e controllo le condizioni iniziali.',right),otherOp,otherOp,`\\begin{gathered}${otherOp}=${fLatex(right)}\\\\${candidateProgress(r,false)}\\end{gathered}`),
  ];
  steps.push(decision);
  if(good){steps.push(work(nstep(`Verifica ${i+1} · radicando`,'Sostituisco il candidato nel radicando originale.',radval),radOp,radOp,`\\sqrt{${fLatex(radval)}}=${otherOp}`));steps.push(work(nstep(`Verifica ${i+1} · altro membro`,'Calcolo il membro senza radice e controllo che sia non negativo.',right),otherOp,otherOp,`\\sqrt{${fLatex(radval)}}=${fLatex(right)}`));accepted.push(r);}
 });
 return finiteResult(original,'Equazione irrazionale',steps,accepted);
}
/* Con due radici quadrate: uguaglio i radicandi ma non perdo le
   condizioni originarie. Le identità possono richiedere intervalli. */
function twoRootEquation(original:string,leftText:string,rightText:string):Exercise {
 const left=onlyPolynomial(leftText),right=onlyPolynomial(rightText);
 const initial=`\\sqrt{${polyLatex(left)}}=\\sqrt{${polyLatex(right)}}`,conditions=`${polyLatex(left)}\\ge0\\quad\\text{e}\\quad ${polyLatex(right)}\\ge0`,equation=`${polyLatex(left)}=${polyLatex(right)}`;
 const steps:Step[]=[work(choice('Condizioni di esistenza','Quali condizioni devono rispettare i due radicandi nei numeri reali?','Entrambi devono essere maggiori o uguali a zero',['Entrambi devono essere maggiori o uguali a zero','Solo il primo deve essere non negativo','Non servono condizioni']),initial,initial,conditions),work(choice('Confronto delle radici','Dopo aver considerato le condizioni, come posso eliminare le due radici quadrate?','Uguaglio i due radicandi',['Uguaglio i due radicandi','Sommo sempre i due radicandi','Ignoro i radicandi']),initial,initial,equation)];
 const p=pAdd(left,pNeg(right));let reduced:Exercise;
 try{reduced=solvedPoly(p);}catch{
  const fallback=buildConditionalIsolatedPolynomial(original,p,polyLatex(p),[
   {polynomial:left,polynomialLatex:polyLatex(left),relation:'>='},
   {polynomial:right,polynomialLatex:polyLatex(right),relation:'>='},
  ]);
  return {...fallback,family:'Equazione con due radici e dominio esatto',steps:[...steps,...fallback.steps]};
 }
 if(reduced.note==='Tutti i numeri reali'){
  steps.push(work(choice('Conclusione','I radicandi sono uguali. Quali valori mantengo?','Quelli per cui entrambi i radicandi sono non negativi',['Quelli per cui entrambi i radicandi sono non negativi','Tutti senza controlli','Nessun valore']),equation,equation,conditions));
  return {original,family:'Equazione irrazionale con due radici',steps,answers:[],answerLatex:[],solutionLatex:realSet(conditions)};
 }
 steps.push(...branchSteps(reduced,'Equazione dei radicandi',`${polyLatex(left)}=${polyLatex(right)}`));
 const accepted:Field[]=[];
 reduced.answers.map(v=>parse(v,fieldRing)).forEach((v,i)=>{
  const lv=evalPoly(left,v),rv=evalPoly(right,v),good=signField(lv)>=0&&signField(rv)>=0&&fEq(lv,rv);
  const leftOp=substitutedPolyLatex(left,v),rightOp=substitutedPolyLatex(right,v),check=`\\sqrt{${leftOp}}=\\sqrt{${rightOp}}`;
  const decision=work(choice(`Controllo candidato ${i+1}`,`Per il candidato già trovato ${fText(v)}, entrambi i radicandi sono non negativi e uguali?`,good?'Sì, è ammesso':'No, va escluso',['Sì, è ammesso','No, va escluso']),check,check,candidateProgress(v,good));
  if(!good)decision.numericReplacement=[
   work(nstep(`Verifica candidato ${i+1} · primo radicando`,'Calcolo il primo radicando sostituendo il candidato.',lv),leftOp,leftOp,`${leftOp}=${fLatex(lv)}`),
   work(nstep(`Verifica candidato ${i+1} · secondo radicando`,'Calcolo l’altro radicando e controllo le condizioni.',rv),rightOp,rightOp,`\\begin{gathered}${rightOp}=${fLatex(rv)}\\\\${candidateProgress(v,false)}\\end{gathered}`),
  ];
  steps.push(decision);
  if(good){steps.push(work(nstep(`Verifica ${i+1} · primo radicando`,'Sostituisco il candidato nel primo radicando.',lv),leftOp,leftOp,`\\sqrt{${fLatex(lv)}}=\\sqrt{${rightOp}}`));steps.push(work(nstep(`Verifica ${i+1} · secondo radicando`,'Calcolo il secondo radicando e lo confronto con il primo.',rv),rightOp,rightOp,`\\sqrt{${fLatex(lv)}}=\\sqrt{${fLatex(rv)}}`));accepted.push(v);}
 });
 return finiteResult(original,'Equazione irrazionale con due radici',steps,accepted);
}
/* Radici di indice positivo o negativo: tutte le trasformazioni sono
 * equivalenti nei reali sotto le condizioni mostrate nel primo box. */
type IndexedRoot={index:number;rad:Poly};
function indexedRoot(side:string):IndexedRoot|null {
 const text=normalise(side),match=/^root(-?\d+)\(/.exec(text);if(!match)return null;
 const name=`root${match[1]}`,inside=unwrapCall(text,name),index=Number(match[1]);
 if(inside===null)throw Error('Isola la radice e controlla le parentesi.');
 if(!Number.isInteger(index)||index===0||Math.abs(index)>99)throw Error('La radice richiede un indice intero non nullo tra −99 e 99.');
 return {index,rad:onlyPolynomial(inside)};
}
function polyPow(p:Poly,n:number):Poly {
 if(!Number.isInteger(n)||n<0||n>99)throw Error('L’indice deve essere compreso tra 1 e 99.');
 let out:Poly=[Q1];for(let i=0;i<n;i++){out=pMul(out,p);if(out.some(v=>qText(v).length>280))throw Error('Il risultato è troppo lungo per il controllo esatto.');}
 return out;
}
function rootLatex(root:IndexedRoot):string {return `\\sqrt[${root.index}]{${polyLatex(root.rad)}}`;}
function indexedRootEquation(original:string):Exercise {
 const [a,b]=eqParts(original),left=indexedRoot(a),right=indexedRoot(b);
 if(!left&&!right)throw Error('Isola la radice, per esempio (x)^(1/3)=2.');
 if(left&&right&&left.index!==right.index)throw Error('Per ora il confronto richiede due radici isolate con lo stesso indice.');
 const root=left||right!,n=Math.abs(root.index),negative=root.index<0,even=n%2===0;
 const displayLeft=left?rootLatex(left):polyLatex(onlyPolynomial(a));
 const displayRight=right?rootLatex(right):polyLatex(onlyPolynomial(b));
 const initial=`${displayLeft}=${displayRight}`,steps:Step[]=[];
 const rootConditions=negative?(even?'Ogni radicando è positivo':'Ogni radicando è diverso da zero'):(even?'Ogni radicando è non negativo':'Il radicando può essere qualsiasi numero reale');
 const condition=left&&right?rootConditions:negative?(even?'Il radicando e l’altro membro sono positivi':'Il radicando e l’altro membro sono diversi da zero'):(even?'Il radicando e l’altro membro sono non negativi':'Il radicando può essere qualsiasi numero reale');
 const options=[condition,'Non serve controllare il dominio','Il radicando deve essere sempre negativo'];
 const other=left&&right?null:onlyPolynomial(left?b:a);
 const conditionTex=left&&right?[left,right].map(r=>`${polyLatex(r.rad)}${negative?(even?'>0':'\\ne0'):(even?'\\ge0':'\\in\\mathbb{R}')}`).join('\\quad\\text{e}\\quad '):negative?`${polyLatex(root.rad)}${even?'>0':'\\ne0'}\\quad\\text{e}\\quad ${polyLatex(other!)}${even?'>0':'\\ne0'}`:even?`${polyLatex(root.rad)}\\ge0\\quad\\text{e}\\quad ${polyLatex(other!)}\\ge0`:`${polyLatex(root.rad)}\\in\\mathbb{R}`;
 steps.push(work(choice('Condizioni di esistenza','Quali condizioni devo controllare prima di trasformare l’equazione?',condition,options),initial,initial,conditionTex));
 let reducedPoly:Poly,after:string;
 if(left&&right){
  reducedPoly=pAdd(left.rad,pNeg(right.rad));after=`${polyLatex(left.rad)}=${polyLatex(right.rad)}`;
  steps.push(work(choice('Confronto delle radici','Dopo aver controllato il dominio, come confronto le due radici con lo stesso indice?','Uguaglio i radicandi',['Uguaglio i radicandi','Sommo i radicandi','Ignoro i radicandi']),initial,initial,after));
 } else {
  const op=polyPow(other!,n);
  reducedPoly=negative?pAdd(pMul(root.rad,op),pNeg([Q1])):pAdd(root.rad,pNeg(op));
  after=negative?`(${polyLatex(root.rad)})\\cdot(${polyLatex(other!)})^{${n}}=1`:`${polyLatex(root.rad)}=(${polyLatex(other!)})^{${n}}`;
  const method=negative?'Elevo l’altro membro all’indice e moltiplico per il radicando':'Elevo entrambi i membri all’indice della radice';
  steps.push(work(choice('Trasformo la radice','Dopo le condizioni di esistenza, quale trasformazione uso?',method,[method,'Cancello la radice senza controllare','Moltiplico sempre i due membri per zero']),initial,initial,after));
 }
 let reduced:Exercise;
 try{reduced=solvedPoly(reducedPoly);}catch{
  const domain:PolynomialCondition[]=[];
  const relation:PolynomialCondition['relation']=negative?(even?'>':'!='):'>=';
  if(negative||even){domain.push({polynomial:root.rad,polynomialLatex:polyLatex(root.rad),relation});
   if(left&&right)domain.push({polynomial:right.rad,polynomialLatex:polyLatex(right.rad),relation});
   else if(other)domain.push({polynomial:other,polynomialLatex:polyLatex(other),relation});
  }
  const fallback=buildConditionalIsolatedPolynomial(original,reducedPoly,polyLatex(reducedPoly),domain);
  return {...fallback,family:'Equazione con radice di indice intero e dominio esatto',steps:[...steps,...fallback.steps]};
 }
 if(reduced.note==='Tutti i numeri reali'){
  steps.push(work(choice('Conclusione','L’equazione trasformata è un’identità. Quali valori mantengo?','Quelli che rispettano le condizioni di esistenza',['Tutti i valori senza controlli','Quelli che rispettano le condizioni di esistenza','Nessun valore']),after,after,conditionTex));
  steps.push(work(choice('Verifica delle condizioni','Come verifico un valore dell’insieme ottenuto?',
   'Controllo il dominio e sostituisco nell’equazione iniziale',
   ['Controllo il dominio e sostituisco nell’equazione iniziale','Ignoro il dominio','Divido per zero']),conditionTex,conditionTex,conditionTex));
  return {original,family:'Equazione con radice di indice intero',steps,answers:[],answerLatex:[],solutionLatex:`\\left\\{x\\in\\mathbb{R}\\mid ${conditionTex}\\right\\}`};
 }
 steps.push(...branchSteps(reduced,'Equazione trasformata',after));
 const candidates=uniqueRoots(reduced.answers.map(v=>parse(v,fieldRing))),accepted:Field[]=[];
 candidates.forEach((x,i)=>{
  const radValue=evalPoly(root.rad,x),otherValue=other?evalPoly(other,x):evalPoly((right||left)!.rad,x);
  let good:boolean;
  if(left&&right){const second=evalPoly(right.rad,x),first=evalPoly(left.rad,x);good=fEq(first,second)&&(negative?(even?signField(first)>0:signField(first)!==0):(even?signField(first)>=0:true));}
  else if(negative)good=signField(radValue)!==0&&signField(otherValue)!==0&&(!even||(signField(radValue)>0&&signField(otherValue)>0))&&fEq(fMul(radValue,fPow(otherValue,n)),f(Q1));
  else good=(!even||(signField(radValue)>=0&&signField(otherValue)>=0))&&fEq(radValue,fPow(otherValue,n));
  const op=left&&right?`${substitutedPolyLatex(left.rad,x)}=${substitutedPolyLatex(right.rad,x)}`:`${substitutedPolyLatex(root.rad,x)}${negative?'\\cdot':'='}${negative?`(${substitutedPolyLatex(other!,x)})^{${n}}=1`:`(${substitutedPolyLatex(other!,x)})^{${n}}`}`;
  // La verifica dell'equivalenza e del dominio resta visibile anche nel PDF,
  // senza mostrare un candidato prima che lo studente l'abbia trovato.
  const checked=`\\begin{gathered}${candidateProgress(x,good)}\\\\${op}\\end{gathered}`;
  const decision=work(choice(`Verifica candidato ${i+1}`,`Il candidato già trovato ${fText(x)} rispetta dominio e uguaglianza iniziali?`,good?'Sì, è ammesso':'No, va escluso',['Sì, è ammesso','No, va escluso']),op,op,checked);
  const firstOp=substitutedPolyLatex(root.rad,x),secondOp=substitutedPolyLatex(other||((right||left)!.rad),x);
  decision.numericReplacement=[
   work(nstep(`Verifica candidato ${i+1} · radicando`,'Sostituisco il candidato nel primo radicando e calcolo.',radValue),firstOp,firstOp,`${firstOp}=${fLatex(radValue)}`),
   work(nstep(`Verifica candidato ${i+1} · secondo valore`,'Calcolo il secondo valore e controllo il dominio della radice.',otherValue),secondOp,secondOp,`\\begin{gathered}${secondOp}=${fLatex(otherValue)}\\\\${candidateProgress(x,good)}\\end{gathered}`),
  ];
  steps.push(decision);
  if(good)accepted.push(x);
 });
 return finiteResult(original,'Equazione con radice di indice intero',steps,accepted);
}

function unwrapAbs(s:string):string|null {
 const n=normalise(s);if(n.startsWith('|')&&n.endsWith('|')&&n.slice(1,-1).indexOf('|')<0)return n.slice(1,-1);
 return unwrapCall(n,'abs');
}
function absEquation(original:string):Exercise {
 const [a,b]=eqParts(original),la=unwrapAbs(a),rb=unwrapAbs(b);
 if(la!==null&&rb!==null)return twoAbsEquation(original,la,rb);
 if(la===null&&rb===null)throw Error('Isola i valori assoluti, per esempio |x-1|=3 oppure |x-1|=|2*x|.');
 const inner=onlyPolynomial(la!==null?la:rb!),other=onlyPolynomial(la!==null?b:a);
 const initial=`\\left|${polyLatex(inner)}\\right|=${polyLatex(other)}`,cases=`${polyLatex(inner)}=${polyLatex(other)}\\quad\\text{oppure}\\quad ${polyLatex(inner)}=-(${polyLatex(other)})`;
 const steps:Step[]=[work(choice('Valore assoluto','Il valore assoluto è sempre…','Maggiore o uguale a zero',['Maggiore o uguale a zero','Sempre negativo','Sempre uguale a zero']),initial,initial,initial),work(choice('Due casi','Per risolvere |A|=B, quali casi devo esaminare?','A=B oppure A=-B',['A=B oppure A=-B','Solo A=B','Solo A=-B']),initial,initial,cases)];
 const onePoly=pAdd(inner,pNeg(other)),twoPoly=pAdd(inner,other);
 if(isZeroPoly(onePoly)||isZeroPoly(twoPoly)){
  const same=isZeroPoly(onePoly),condition=`${polyLatex(inner)}${same?'\\ge0':'\\le0'}`;
  const expected=same?'L’argomento è non negativo':'L’argomento è non positivo';
  steps.push(work(choice('Condizione finale',same?'Quando il valore assoluto è uguale al suo argomento?':'Quando il valore assoluto è uguale all’opposto del suo argomento?',expected,['L’argomento è non negativo','L’argomento è non positivo','Solo quando è negativo']),initial,initial,condition));
  return {original,family:'Equazione con valore assoluto',steps,answers:[],answerLatex:[],solutionLatex:realSet(condition)};
 }
 let one:Exercise,two:Exercise;
 try{one=solvedPoly(onePoly);two=solvedPoly(twoPoly);}catch{
  const squared=pMul(onePoly,twoPoly),condition=`${polyLatex(other)}\\ge0`;
  steps.push(work(choice('Condizione sul secondo membro','Quale condizione deve soddisfare il membro uguale a un valore assoluto?',
   'Deve essere maggiore o uguale a zero',['Deve essere maggiore o uguale a zero','Deve essere negativo','Non ci sono condizioni']),initial,initial,condition));
  const fallback=buildConditionalIsolatedPolynomial(original,squared,polyLatex(squared),[
   {polynomial:other,polynomialLatex:polyLatex(other),relation:'>='},
  ]);
  return {...fallback,family:'Equazione con valore assoluto e dominio esatto',steps:[...steps,...fallback.steps]};
 }
 steps.push(...branchSteps(one,'Primo caso',`${polyLatex(inner)}=${polyLatex(other)}`),...branchSteps(two,'Secondo caso',`${polyLatex(inner)}=-(${polyLatex(other)})`));
 const candidates=uniqueRoots([...one.answers,...two.answers].map(v=>parse(v,fieldRing))),accepted:Field[]=[];
 candidates.forEach((r,i)=>{const innerVal=evalPoly(inner,r),otherVal=evalPoly(other,r),absolute=signField(innerVal)<0?fNeg(innerVal):innerVal;const good=signField(otherVal)>=0&&fEq(absolute,otherVal);
  const absOp=`\\left|${substitutedPolyLatex(inner,r)}\\right|`,otherOp=substitutedPolyLatex(other,r),check=`${absOp}=${otherOp}`;
  const decision=work(choice(`Controllo candidato ${i+1}`,`Il candidato già trovato ${fText(r)} soddisfa l’equazione con il valore assoluto iniziale?`,good?'Sì, è ammesso':'No, va escluso',['Sì, è ammesso','No, va escluso']),check,check,candidateProgress(r,good));
  if(!good)decision.numericReplacement=[
   work(nstep(`Verifica candidato ${i+1} · valore assoluto`,'Calcolo il valore assoluto per il candidato.',absolute),absOp,absOp,`${absOp}=${fLatex(absolute)}`),
   work(nstep(`Verifica candidato ${i+1} · altro membro`,'Calcolo l’altro membro e confronto i valori.',otherVal),otherOp,otherOp,`\\begin{gathered}${otherOp}=${fLatex(otherVal)}\\\\${candidateProgress(r,false)}\\end{gathered}`),
  ];
  steps.push(decision);
  if(good){steps.push(work(nstep(`Verifica ${i+1} · valore assoluto`,'Sostituisco il candidato e calcolo il valore assoluto.',absolute),absOp,absOp,`${fLatex(absolute)}=${otherOp}`));steps.push(work(nstep(`Verifica ${i+1} · altro membro`,'Calcolo l’altro membro dell’equazione iniziale.',otherVal),otherOp,otherOp,`${fLatex(absolute)}=${fLatex(otherVal)}`));accepted.push(r);}
 });return finiteResult(original,'Equazione con valore assoluto',steps,accepted);
}

/* |A|=|B| equivale a A=B oppure A=-B anche se B è negativo.
   Se una delle due equazioni è un'identità, vale per ogni x reale. */
function twoAbsEquation(original:string,leftText:string,rightText:string):Exercise {
 const left=onlyPolynomial(leftText),right=onlyPolynomial(rightText);
 const initial=`\\left|${polyLatex(left)}\\right|=\\left|${polyLatex(right)}\\right|`,cases=`${polyLatex(left)}=${polyLatex(right)}\\quad\\text{oppure}\\quad ${polyLatex(left)}=-(${polyLatex(right)})`;
 const steps:Step[]=[work(choice('Due valori assoluti','Come posso confrontare due valori assoluti?','Uguaglio gli argomenti oppure li rendo opposti',['Uguaglio gli argomenti oppure li rendo opposti','Uguaglio solo gli argomenti','I loro argomenti devono essere positivi']),initial,initial,cases)];
 const onePoly=pAdd(left,pNeg(right)),twoPoly=pAdd(left,right);
 if(isZeroPoly(onePoly)||isZeroPoly(twoPoly)){
  const same=isZeroPoly(onePoly);steps.push(work(choice('Conclusione',same?'I due argomenti sono identici. Come sono i loro valori assoluti?':'I due argomenti sono opposti. Come sono i loro valori assoluti?','Sono uguali per ogni numero reale',['Sono uguali per ogni numero reale','Sono uguali solo per x=0','Non sono mai uguali']),initial,initial,'x\\in\\mathbb{R}'));
  return {original,family:'Equazione con due valori assoluti',steps,answers:[],answerLatex:[],note:'Tutti i numeri reali'};
 }
 let one:Exercise,two:Exercise;
 try{one=solvedPoly(onePoly);two=solvedPoly(twoPoly);}catch{
  const p=pMul(onePoly,twoPoly),fallback=buildIsolatedPolynomial(original,p,polyLatex(p));
  return {...fallback,family:'Equazione con due valori assoluti e isolamento esatto',steps:[...steps,...fallback.steps]};
 }
 steps.push(...branchSteps(one,'Primo caso',`${polyLatex(left)}=${polyLatex(right)}`),...branchSteps(two,'Secondo caso',`${polyLatex(left)}=-(${polyLatex(right)})`));
 const candidates=uniqueRoots([...one.answers,...two.answers].map(v=>parse(v,fieldRing))),accepted:Field[]=[];
 candidates.forEach((v,i)=>{
  const lv=evalPoly(left,v),rv=evalPoly(right,v),l=signField(lv)<0?fNeg(lv):lv,r=signField(rv)<0?fNeg(rv):rv,good=fEq(l,r);
  const leftOp=`\\left|${substitutedPolyLatex(left,v)}\\right|`,rightOp=`\\left|${substitutedPolyLatex(right,v)}\\right|`,check=`${leftOp}=${rightOp}`;
  const decision=work(choice(`Controllo candidato ${i+1}`,`Per il candidato già trovato ${fText(v)}, i due valori assoluti sono uguali?`,good?'Sì, è ammesso':'No, va escluso',['Sì, è ammesso','No, va escluso']),check,check,candidateProgress(v,good));
  if(!good)decision.numericReplacement=[
   work(nstep(`Verifica candidato ${i+1} · primo valore assoluto`,'Calcolo il primo valore assoluto.',l),leftOp,leftOp,`${leftOp}=${fLatex(l)}`),
   work(nstep(`Verifica candidato ${i+1} · secondo valore assoluto`,'Calcolo il secondo valore assoluto e confronto.',r),rightOp,rightOp,`\\begin{gathered}${rightOp}=${fLatex(r)}\\\\${candidateProgress(v,false)}\\end{gathered}`),
  ];
  steps.push(decision);
  if(good){steps.push(work(nstep(`Verifica ${i+1} · primo valore assoluto`,'Sostituisco il candidato nel primo valore assoluto e calcolo.',l),leftOp,leftOp,`${fLatex(l)}=${rightOp}`));steps.push(work(nstep(`Verifica ${i+1} · secondo valore assoluto`,'Calcolo il secondo valore assoluto e confronto.',r),rightOp,rightOp,`${fLatex(l)}=${fLatex(r)}`));accepted.push(v);}
 });return finiteResult(original,'Equazione con due valori assoluti',steps,accepted);
}

type Exponential={base:Q;exp:Poly};
function topPower(s:string):number {let depth=0;for(let i=0;i<s.length;i++){if(s[i]==='(')depth++;else if(s[i]===')')depth--;else if(s[i]==='^'&&depth===0)return i;}return -1;}
function asExponential(s:string):Exponential|null {
 const n=normalise(s),idx=topPower(n);if(idx<0)return null;
 const baseText=n.slice(0,idx),expText=n.slice(idx+1);if(!/[xX]/.test(expText)||/[xX]/.test(baseText))return null;
 if(!/^[xX]$/.test(expText)){let depth=0,wrap=expText.startsWith('(')&&expText.endsWith(')');for(let i=0;wrap&&i<expText.length;i++){if(expText[i]==='(')depth++;else if(expText[i]===')')depth--;if(depth===0&&i<expText.length-1)wrap=false;if(depth<0)wrap=false;}if(!wrap||depth!==0)throw Error('Metti tra parentesi tutto l’esponente, per esempio 2^(x+1).');}
 let base:Field;try{base=parse(baseText,fieldRing);}catch{throw Error('Per le equazioni esponenziali usa una base numerica, per esempio 2^(x+1).');}
 if(!zero(base.b)||base.a.n<=0n||eq(base.a,Q1))throw Error('La base esponenziale deve essere razionale, positiva e diversa da 1.');
 return {base:base.a,exp:onlyPolynomial(expText)};
}
/* Trova solo relazioni esatte fra potenze razionali con esponenti positivi
   fino a 8; le basi reciprocamente legate sono trattate separatamente. */
function relatedBases(a:Q,b:Q):{m:number;n:number;opposite:boolean}|null {
 let av=Q1;for(let m=1;m<=8;m++){av=mul(av,a);let bv=Q1;for(let n=1;n<=8;n++){bv=mul(bv,b);if(eq(av,bv))return {m,n,opposite:false};if(eq(mul(av,bv),Q1))return {m,n,opposite:true};}}
 return null;
}
function scalePoly(p:Poly,c:Q):Poly {return trim(p.map(v=>mul(v,c)));}
function exponentialEquation(original:string):Exercise|null {
 const [a,b]=eqParts(original),left=asExponential(a),right=asExponential(b);if(!left&&!right)return null;
 const power=left||right!,otherSide=left?b:a;let otherExp:Poly,numericOther:Q|undefined;
 let relation:{m:number;n:number;opposite:boolean}|null=null;
 if(left&&right){if(!eq(left.base,right.base)){relation=relatedBases(left.base,right.base);if(!relation)return exponentialByLogs(original,left,right);}otherExp=right.exp;}
 else {
  let number:Field;try{number=parse(otherSide,fieldRing);}catch{throw Error('L’altro membro deve essere numerico o una potenza con la stessa base.');}
  if(!zero(number.b))throw Error('Per ora il numero deve essere una potenza intera razionale della base.');
  numericOther=number.a;
  if(number.a.n<=0n){const powerLine=`(${qLatex(power.base)})^{${polyLatex(power.exp)}}=${qLatex(number.a)}`;const steps=[work(choice('Segno della potenza','Una potenza con base positiva può essere uguale a un numero nullo o negativo?','No',['Sì','No']),powerLine,powerLine,'\\varnothing')];return finiteResult(original,'Equazione esponenziale',steps,[]);}
  let found:number|null=null;for(let i=-32;i<=32;i++){const value=fPow(f(power.base),i);if(fEq(value,number)){found=i;break;}}
  if(found===null){
   const numeric:Exponential={base:number.a,exp:[Q1]};
   return exponentialByLogs(original,left?power:numeric,left?numeric:power);
  }
  otherExp=[q(found)];
 }
 const rawLeft=left?left.exp:otherExp,rawRight=left?otherExp:right!.exp;
 const actualLeft=relation?scalePoly(rawLeft,q(relation.n)):rawLeft,actualRight=relation?scalePoly(rawRight,q(relation.opposite?-relation.m:relation.m)):rawRight;
 const showPower=(entry:Exponential)=>`(${qLatex(entry.base)})^{${polyLatex(entry.exp)}}`;
 const initial=`${left?showPower(left):qLatex(numericOther!)}=${right?showPower(right):qLatex(numericOther!)}`;
 const exponentEquation=`${polyLatex(actualLeft)}=${polyLatex(actualRight)}`;
 const steps:Step[]=[];
 if(relation&&left&&right){
  const relationFormula=relation.opposite?`(${qLatex(left.base)})^m\\cdot(${qLatex(right.base)})^n=1`:`(${qLatex(left.base)})^m=(${qLatex(right.base)})^n`;
  steps.push(work(choice('Basi diverse','Le basi sono diverse. Quale relazione cerco prima di confrontare gli esponenti?', 'Una relazione tra potenze delle due basi', ['Una relazione tra potenze delle due basi','Cancello le basi senza controllare','Sommo sempre le basi']),initial,initial,relationFormula));
  const p1=nstep('Relazione tra le basi · m','Cerco i più piccoli interi positivi m e n che soddisfano la relazione indicata. Scrivo m.',q(relation.m),relationFormula);p1.formulaLabel='RELAZIONE DA VERIFICARE';steps.push(work(p1,relationFormula,'m',`m=${relation.m}\\quad ${relationFormula}`));
  const relationKnownM=relation.opposite?`(${qLatex(left.base)})^{${relation.m}}\\cdot(${qLatex(right.base)})^{n}=1`:`(${qLatex(left.base)})^{${relation.m}}=(${qLatex(right.base)})^{n}`;
  const relationKnownBoth=relation.opposite?`(${qLatex(left.base)})^{${relation.m}}\\cdot(${qLatex(right.base)})^{${relation.n}}=1`:`(${qLatex(left.base)})^{${relation.m}}=(${qLatex(right.base)})^{${relation.n}}`;
  const p2=nstep('Relazione tra le basi · n','Usando la stessa relazione, scrivo n.',q(relation.n),relationFormula);p2.formulaLabel='RELAZIONE DA VERIFICARE';steps.push(work(p2,relationKnownM,'n',relationKnownBoth));
  steps.push(work(choice('Confronto degli esponenti',relation.opposite?'Le potenze indicate sono reciproche. Come tengo conto della relazione?':'Le potenze indicate sono uguali. Come posso confrontare gli esponenti?',relation.opposite?'Moltiplico gli esponenti incrociando m e n e cambio il segno di uno':'Moltiplico gli esponenti incrociando m e n',['Moltiplico gli esponenti incrociando m e n','Moltiplico gli esponenti incrociando m e n e cambio il segno di uno','Ignoro la relazione tra le basi']),relationKnownBoth,relationKnownBoth,exponentEquation));
 }else steps.push(work(choice('Basi uguali','Quando le basi sono uguali, positive e diverse da 1, che cosa posso confrontare?','Gli esponenti',['Gli esponenti','Solo i coefficienti','Non è possibile confrontarle']),initial,initial,left&&right?exponentEquation:initial));
 if(!left||!right){const findExponent=`(${qLatex(power.base)})^{\\square}=${qLatex(numericOther!)}`;steps.push(work(nstep('Scrivo la stessa base','Trovo l’esponente intero della base che produce il numero dato.',otherExp[0]),findExponent,'\\text{esponente}',exponentEquation));}
 const p=pAdd(actualLeft,pNeg(actualRight));
 const alreadyLinearSolved=(trim([...actualLeft]).length===2&&zero(actualLeft[0])&&eq(actualLeft[1],Q1)&&trim([...actualRight]).length<=1)
  ||(trim([...actualRight]).length===2&&zero(actualRight[0])&&eq(actualRight[1],Q1)&&trim([...actualLeft]).length<=1);
 let reduced:Exercise;
 try{reduced=alreadyLinearSolved?polynomialEquation(`${polyString(actualLeft)}=${polyString(actualRight)}`):solvedPoly(p);}catch{
  const fallback=buildIsolatedPolynomial(original,p,polyLatex(p));
  return {...fallback,family:'Equazione esponenziale con isolamento esatto',steps:[...steps,...fallback.steps]};
 }
 steps.push(...branchSteps(reduced,'Equazione degli esponenti',alreadyLinearSolved?undefined:`${polyLatex(actualLeft)}=${polyLatex(actualRight)}`));
 if(reduced.note==='Tutti i numeri reali')return {original,family:'Equazione esponenziale',steps,answers:[],answerLatex:[],note:'Tutti i numeri reali'};
 const roots=reduced.answers.map(v=>parse(v,fieldRing));
 roots.forEach((r,i)=>{const lhs=evalPoly(actualLeft,r),rhs=evalPoly(actualRight,r);if(!fEq(lhs,rhs))throw Error('Verifica interna degli esponenti non riuscita.');const leftOp=substitutedPolyLatex(actualLeft,r),rightOp=substitutedPolyLatex(actualRight,r);steps.push(work(nstep(`Verifica ${i+1} · primo esponente`,relation?'Sostituisco la soluzione nel primo esponente trasformato.':'Sostituisco la soluzione nel primo esponente.',lhs),leftOp,leftOp,`${fLatex(lhs)}=${rightOp}`));steps.push(work(nstep(`Verifica ${i+1} · secondo esponente`,relation?'Sostituisco la soluzione nel secondo esponente trasformato e confronto.':'Sostituisco la soluzione nel secondo esponente e confronto.',rhs),rightOp,rightOp,`${fLatex(lhs)}=${fLatex(rhs)}`));});
 return finiteResult(original,'Equazione esponenziale',steps,roots);
}

type SpecialAtom={start:number;end:number;text:string;kind:'call'|'exp'|'abs'};
/** Cerca atomi speciali interi, senza interpretarli per semplici sostituzioni
 * testuali: le parentesi sono bilanciate e gli argomenti restano intatti. */
function scanSpecialAtoms(input:string):SpecialAtom[] {
 const s=normalise(input),out:SpecialAtom[]=[];
 const endGroup=(open:number):number=>{let depth=0;for(let j=open;j<s.length;j++){if(s[j]==='(')depth++;else if(s[j]===')'&&--depth===0)return j+1;}return -1;};
 for(let i=0;i<s.length;){
  if(s[i]==='|'){
   const end=s.indexOf('|',i+1);if(end<0)throw Error('Chiudi il valore assoluto.');
   out.push({start:i,end:end+1,text:s.slice(i,end+1),kind:'abs'});i=end+1;continue;
  }
  const call=/^(?:root-?\d+|sqrt|abs|sin|sen|cos|tan|tg|log\d*|ln)\(/i.exec(s.slice(i));
  if(call&&!(i>0&&/[a-zA-Z]/.test(s[i-1]))){
   const open=i+call[0].length-1,end=endGroup(open);if(end<0)throw Error('Controlla le parentesi della funzione.');
   out.push({start:i,end,text:s.slice(i,end),kind:'call'});i=end;continue;
  }
  let baseEnd=-1;
  if(!(i>0&&/[0-9.,^]/.test(s[i-1]))){
   const numeric=/^\d+(?:[.,]\d+)?(?=\^)/.exec(s.slice(i));
   if(numeric)baseEnd=i+numeric[0].length;
   else if(s[i]==='('){const end=endGroup(i);if(end>0&&s[end]==='^'&&!/[xXyY]|[a-zA-Z]/.test(s.slice(i,end)))baseEnd=end;}
  }
  if(baseEnd>=0&&s[baseEnd]==='^'){
   const next=baseEnd+1;let end=-1;
   if(/[xX]/.test(s[next]||'')&&s[next+1]!=='^')end=next+1;
   else if(s[next]==='('){const close=endGroup(next);if(close>0&&/[xX]/.test(s.slice(next,close)))end=close;}
   if(end>0){out.push({start:i,end,text:s.slice(i,end),kind:'exp'});i=end;continue;}
  }
  i++;
 }
 return out;
}
function maskSpecialAtoms(input:string,atoms:SpecialAtom[]):string {
 const s=normalise(input);let out='',last=0;
 for(const atom of atoms){out+=s.slice(last,atom.start)+'y';last=atom.end;}
 return out+s.slice(last);
}
/** Forma A(x)·y+B(x), con prodotti e divisioni solo quando dimostrably
 * lineari in y. Non si divide per espressioni contenenti l'incognita. */
type AffineSpecial={coefficient:Poly;rest:Poly};
const affine=(coefficient:Poly,rest:Poly):AffineSpecial=>({coefficient:trim(coefficient),rest:trim(rest)});
const affineRing:Ring<AffineSpecial>={
 num:v=>affine([Q0],[v]),variable:()=>affine([Q0],[Q0,Q1]),special:()=>affine([Q1],[Q0]),
 add:(a,b)=>affine(pAdd(a.coefficient,b.coefficient),pAdd(a.rest,b.rest)),
 neg:a=>affine(pNeg(a.coefficient),pNeg(a.rest)),
 mul:(a,b)=>{
  if(!isZeroPoly(a.coefficient)&&!isZeroPoly(b.coefficient))throw Error('La funzione compare in un prodotto non lineare.');
  return affine(pAdd(pMul(a.coefficient,b.rest),pMul(b.coefficient,a.rest)),pMul(a.rest,b.rest));
 },
 div:(a,b)=>{
  if(!isZeroPoly(b.coefficient)||trim([...b.rest]).length!==1||zero(b.rest[0]))throw Error('La divisione per questa espressione richiede condizioni aggiuntive.');
  return affine(a.coefficient.map(v=>div(v,b.rest[0])),a.rest.map(v=>div(v,b.rest[0])));
 },
 pow:(a,n)=>{
  if(!Number.isInteger(n)||Math.abs(n)>16)throw Error('Esponente non verificabile.');
  if(n===0&&(!isZeroPoly(a.coefficient)||trim([...a.rest]).length>1||isZeroPoly(a.rest)))throw Error('La potenza zero richiede condizioni aggiuntive.');
  if(n<0&&(!isZeroPoly(a.coefficient)||trim([...a.rest]).length!==1||isZeroPoly(a.rest)))throw Error('La potenza negativa richiede condizioni aggiuntive.');
  let result=affine([Q0],[Q1]);for(let i=0;i<Math.abs(n);i++)result=affineRing.mul(result,a);
  return n<0?affineRing.div(affine([Q0],[Q1]),result):result;
 },
};
/** Isola una stessa funzione, sommata o moltiplicata per razionali, solo se
 * il suo coefficiente finale è una costante non nulla. Il percorso già
 * esistente si occupa poi di dominio e verifica, senza perdite di soluzioni. */
function isolateAffineSpecial(original:string):Exercise|null {
 const normalized=normalise(original),atoms=scanSpecialAtoms(original);
 if(!atoms.length||atoms.some(a=>a.text!==atoms[0].text))return null;
 const atom=atoms[0].text,[leftText,rightText]=eqParts(normalized);
 if(atoms.length===1&&(leftText===atom||rightText===atom))return null;
 let left:AffineSpecial,right:AffineSpecial;
 try{const [a,b]=eqParts(maskSpecialAtoms(original,atoms));left=parse(a,affineRing);right=parse(b,affineRing);}catch{return null;}
 const coefficient=trim(pAdd(left.coefficient,pNeg(right.coefficient))),rest=pAdd(left.rest,pNeg(right.rest));
 if(coefficient.length!==1||zero(coefficient[0]))return null;
 const c=coefficient[0],target=rest.map(v=>div(neg(v),c));
 const isolated=`${atom}=${polyString(target)}`;
 // La preparazione degli argomenti appartiene al percorso dell'equazione
 // originale, non va ripetuta quando la funzione viene isolata internamente.
 let solved:Exercise;try{solved=buildEquationRaw(isolated,'real');}catch{return null;}
 const originalTex=equationToLatex(original),atomTex=equationToLatex(atom),targetTex=polyLatex(target);
 const grouped=`(${qLatex(c)})\\cdot\\left(${atomTex}\\right)+\\left(${polyLatex(rest)}\\right)=0`;
 const isolatedTex=`${atomTex}=${targetTex}`;
 const constRest=trim([...rest]).length<=1,rest0=rest[0]||Q0,targetVal=target[0]||Q0;
 const divOp=`\\dfrac{${rest0.n<0n?`-\\left(${qLatex(rest0)}\\right)`:qLatex(neg(rest0))}}{${qLatex(c)}}`;
 const needsFunctionIsolationCalc=constRest&&!eq(c,Q1)&&!sameDisplayMath(divOp,qLatex(targetVal));
 const prefix:Step[]=[
  work(choice('Raccolgo la funzione','La stessa funzione compare insieme ad altri termini. Quale passaggio posso fare per prima?',
   'Raccolgo la funzione e porto gli altri termini dall’altro lato',['Raccolgo la funzione e porto gli altri termini dall’altro lato','Cancello la funzione senza controllare','Divido per un’espressione con la x senza controllarla']),originalTex,originalTex,grouped),
  ...(needsFunctionIsolationCalc
   ? [work(nstep('Isolo il valore della funzione','Porto il termine noto al secondo membro cambiandolo di segno e divido per il coefficiente della funzione.',targetVal),divOp,atomTex,formulaWithResultLatex(atomTex,divOp,targetTex))]
   : [work(choice('Isolo la funzione','Il coefficiente è diverso da zero. Come isolo la funzione?',
      'Sottraggo gli altri termini e divido per il coefficiente',['Sottraggo gli altri termini e divido per il coefficiente','Elimino le condizioni di esistenza','Moltiplico sempre per zero']),grouped,grouped,isolatedTex)]),
 ];
 return {...solved,original,family:`${solved.family} con funzione isolata`,steps:[...prefix,...solved.steps]};
}

/** Polinomio in un simbolo arbitrario: evita di sostituire lettere dentro
 * i comandi LaTeX quando si torna da t alla funzione esponenziale. */
function polyInSymbolLatex(input:Poly,symbol:string):string {
 const parts:string[]=[];const p=trim([...input]);
 for(let i=p.length-1;i>=0;i--){const value=p[i];if(zero(value))continue;
  const magnitude=q(abs(value.n),value.d),sign=value.n<0n?'-':parts.length?'+':'';
  const term=i===0?qLatex(magnitude):`${eq(magnitude,Q1)?'':qLatex(magnitude)}${symbol}${i>1?`^{${i}}`:''}`;
  parts.push(sign+term);
 }
 return parts.join('')||'0';
}
function rewriteVariableToT(step:Step,prefix:string):Step {
 const tex=(s:string|undefined)=>s!==undefined?replaceXWithT(s):undefined;
 const cleanTitle=tex(step.title.replace(/^\d+\s*·\s*/,''))||step.title.replace(/^\d+\s*·\s*/,'');
 return {...step,title:`${prefix} · ${cleanTitle}`,
  prompt:tex(step.prompt)||step.prompt,
  ...((step.kind==='polynomial'||step.kind==='monomial'||step.kind==='choice')?{expected:tex(step.expected)||step.expected}:{}),
  ...(step.options?{options:step.options.map(o=>tex(o)||o)}:{}),
  ...(step.guideBefore?{guideBefore:step.guideBefore.map(g=>({text:tex(g.text)||g.text,...(g.latex?{latex:tex(g.latex)}:{})}))}:{}),
  ...(step.formula?{formula:tex(step.formula)}:{}),
  ...(step.operationLatex?{operationLatex:tex(step.operationLatex)}:{}),
  ...(step.solvedLeftLatex?{solvedLeftLatex:tex(step.solvedLeftLatex)}:{}),
  ...(step.progressLatex?{progressLatex:tex(step.progressLatex)}:{}),
  ...(step.equationProgressLatex?{equationProgressLatex:tex(step.equationProgressLatex)}:{}),
  ...(step.equationCalculationTemplateLatex?{equationCalculationTemplateLatex:tex(step.equationCalculationTemplateLatex)}:{}),
  ...(step.calculationTemplateLatex?{calculationTemplateLatex:tex(step.calculationTemplateLatex)}:{}),
  ...(step.pillDetailLatex?{pillDetailLatex:tex(step.pillDetailLatex)}:{}),
  ...(step.calculationProgressLatex?{calculationProgressLatex:tex(step.calculationProgressLatex)}:{})};
}
/** Trova solo potenze intere esattamente uguali, anche reciproche. */
function integerPowerOf(base:Q,candidate:Q):number|null {
 for(let i=-8;i<=8;i++)if(eq(fPow(f(candidate),i).a,base))return i;
 return null;
}
/** Somme, prodotti e quozienti di potenze con basi commensurabili:
 * t=b^x > 0 trasforma l'equazione in una fratta razionale in t.
 * Si escludono esattamente i valori vietati dai denominatori originari. */
function exponentialPolynomial(original:string):Exercise|null {
 const normalized=normalise(original),atoms=scanSpecialAtoms(original);
 if(!atoms.length||atoms.some(a=>a.kind!=='exp'))return null;
 const [originalLeft,originalRight]=eqParts(normalized);
 if(atoms.length===1&&(originalLeft===atoms[0].text||originalRight===atoms[0].text))return null;
 // Se entrambi i membri sono singole potenze, il confronto degli esponenti
 // conserva il percorso elementare e le eventuali risposte numeriche esatte.
 if(atoms.length===2&&originalLeft===atoms[0].text&&originalRight===atoms[1].text)return null;
 const masked=maskSpecialAtoms(original,atoms);
 if(/[xX]/.test(masked))return null; // Nessuna x fuori dalle esponenziali.
 let powers:Exponential[];
 try{powers=atoms.map(a=>{const e=asExponential(a.text);if(!e||e.exp.length>2)throw Error('Esponente non lineare.');return e;});}catch{return null;}
 // La base comune può non comparire nel testo: ad esempio 4 e 8 hanno
 // base 2. La ricavo soltanto con radici razionali perfette, mai per stima.
 const candidates:Q[]=powers.map(p=>p.base);
 for(const power of powers)for(let degree=2;degree<=8;degree++){
  const candidate=perfectRoot(power.base,degree);
  if(candidate&&!eq(candidate,Q1)&&!candidates.some(old=>eq(old,candidate)))candidates.push(candidate);
 }
 let base:Q|null=null,multipliers:number[]=[];
 for(const candidate of candidates){
  const m=powers.map(p=>integerPowerOf(p.base,candidate));
  if(m.every((v):v is number=>v!==null)){base=candidate;multipliers=m;break;}
 }
 if(!base)return null;
 const expansions:{coefficient:Q;power:number}[]=[];
 for(let i=0;i<powers.length;i++){
  const a=mul(powers[i].exp[1]||Q0,q(multipliers[i])),b=mul(powers[i].exp[0]||Q0,q(multipliers[i]));
  if(a.d!==1n||b.d!==1n||abs(a.n)>8n||abs(b.n)>8n)return null;
  expansions.push({coefficient:fPow(f(base),Number(b.n)).a,power:Number(a.n)});
 }
 let converted='',last=0;
 for(let i=0;i<atoms.length;i++){
  const {coefficient,power}=expansions[i],variable=power===0?'1':power>0?`x^${power}`:`(1/(x^${-power}))`;
  converted+=normalized.slice(last,atoms[i].start)+`((${qText(coefficient)})*${variable})`;last=atoms[i].end;
 }
 converted+=normalized.slice(last);
 let left:RationalExpression,right:RationalExpression;
 try{const [a,b]=eqParts(converted);left=parse(a,rationalRing);right=parse(b,rationalRing);}catch{return null;}
 const restrictions=[...left.restrictions,...right.restrictions].filter(p=>trim([...p]).length>1);
 let polynomialT:Poly;
 try{polynomialT=pAdd(pMul(left.num,right.den),pNeg(pMul(right.num,left.den)));}catch{return null;}
 let solved:Exercise|null=null;
 try{solved=solvedPoly(polynomialT);}catch{/* l'isolamento esatto viene tentato più avanti */}
 const basis=qLatex(base),powerSymbol=`\\left(${basis}\\right)^{x}`,initial=equationToLatex(original);
 const polyTex=`${polyInSymbolLatex(polynomialT,'t')}=0`,restrictionsT=restrictions.map(p=>`${polyInSymbolLatex(p,'t')}\\ne0`).join('\\quad\\text{e}\\quad ');
 const domain=restrictionsT?`t>0\\quad\\text{e}\\quad ${restrictionsT}`:'t>0';
 const steps:Step[]=[
  work(choice('Sostituzione esponenziale','Come posso ridurre a una sola incognita le potenze con basi collegate?',
   'Pongo t uguale alla potenza con la base comune',['Pongo t uguale alla potenza con la base comune','Cancello le potenze senza controllare','Pongo sempre t uguale a zero']),initial,initial,`t=${powerSymbol}`),
  work(choice('Condizioni di esistenza','Che cosa devo controllare per la nuova incognita e per gli eventuali denominatori?',
   't è positivo e i denominatori originali sono diversi da zero',['t è positivo e i denominatori originali sono diversi da zero','t può essere negativo e ignoro i denominatori','t è sempre zero']),`t=${powerSymbol}`,`t=${powerSymbol}`,domain),
  work(choice('Equazione in t','Dopo la sostituzione e le condizioni, come procedo?',
   'Riduco l’uguaglianza a un’equazione polinomiale in t',['Riduco l’uguaglianza a un’equazione polinomiale in t','Elimino tutte le condizioni','Assumo che ogni numero sia soluzione']),`t=${powerSymbol}`,`t=${powerSymbol}`,polyTex),
 ];
 if(!solved){
  const conditions:PolynomialCondition[]=[
   {polynomial:[Q0,Q1],polynomialLatex:'x',relation:'>'},
   ...restrictions.map(polynomial=>({polynomial,polynomialLatex:polyLatex(polynomial),relation:'!=' as const})),
  ];
  const isolated=buildConditionalIsolatedPolynomial(original,polynomialT,polyLatex(polynomialT),conditions);
  steps.push(...isolated.steps.map(s=>rewriteVariableToT(s,'Equazione in t')));
  const roots=filteredIsolatedRoots(polynomialT,conditions);
  if(!roots.length)return {original,family:'Equazione esponenziale con sostituzione e isolamento esatto',steps,answers:[],answerLatex:[],note:'Nessuna soluzione reale'};
  const rows=roots.map((root,i)=>{
   const t=isolatedRootLatex(polynomialT,root,'t');
   const answer=`\\dfrac{\\ln\\!\\left(${t}\\right)}{\\ln\\!\\left(${basis}\\right)}`;
   const equation=`${powerSymbol}=${t}`;
   steps.push(work(choice(`Ritorno alla x · ${i+1}`,'La radice isolata è positiva. Come torno alla x?',
    'Uso il logaritmo e conservo la radice esatta',['Uso il logaritmo e conservo la radice esatta','Accetto t come x senza trasformarlo','Ignoro il segno di t']),equation,equation,`x=${answer}`));
   return `x_{${i+1}}=${answer}`;
  });
  return {original,family:'Equazione esponenziale con sostituzione e isolamento esatto',steps,answers:[],answerLatex:[],solutionLatex:`\\begin{gathered}${rows.join('\\\\')}\\end{gathered}`};
 }
 steps.push(...solved.steps.filter(s=>!s.title.startsWith('Verifica')).map(s=>rewriteVariableToT(s,'Equazione in t')));
 if(solved.note==='Tutti i numeri reali'){
  if(!restrictions.length)return {original,family:'Equazione esponenziale con sostituzione',steps,answers:[],answerLatex:[],note:'Tutti i numeri reali'};
  const condition=restrictions.map(p=>`${polyInSymbolLatex(p,`\\left(${powerSymbol}\\right)`)}\\ne0`).join('\\quad\\text{e}\\quad ');
  steps.push(work(choice('Conclusione','L’equazione trasformata è un’identità. Quali valori mantengo?',
   'Solo quelli che rispettano le condizioni di esistenza',['Solo quelli che rispettano le condizioni di esistenza','Tutti senza controlli','Nessun valore']),domain,domain,condition));
  return {original,family:'Equazione esponenziale con sostituzione',steps,answers:[],answerLatex:[],solutionLatex:realSet(condition)};
 }
 const accepted:Field[]=[];
 for(const [i,text] of solved.answers.entries()){
  const value=parse(text,fieldRing);if(!zero(evalPoly(polynomialT,value).a)||!zero(evalPoly(polynomialT,value).b))throw Error('Controllo della radice in t non riuscito.');
  const good=signField(value)>0&&restrictions.every(p=>signField(evalPoly(p,value))!==0);
  const op=`t=${fLatex(value)}\\quad ${domain}`;
  steps.push(work(choice(`Controllo t${i+1}`,`Il valore di t appena trovato è positivo e rispetta tutte le condizioni di esistenza?`,
   good?'Sì, è ammesso':'No, va escluso',['Sì, è ammesso','No, va escluso']),op,op,`t=${fLatex(value)}\\quad\\text{${good?'ammesso':'da escludere'}}`));
  if(good)accepted.push(value);
 }
 if(!accepted.length)return {original,family:'Equazione esponenziale con sostituzione',steps,answers:[],answerLatex:[],note:'Nessuna soluzione reale'};
 const rows=accepted.map((t,i)=>{
  let exponent:Q|null=null;
  for(let den=1;den<=8&&!exponent;den++){
   const tPow=fPow(t,den);
   if(!zero(tPow.b))continue;
   for(let num=-32;num<=32;num++){
    if(fEq(fPow(f(base!),num),tPow)){exponent=q(num,den);break;}
   }
  }
  const answer=exponent===null?`\\dfrac{\\ln\\!\\left(${fLatex(t)}\\right)}{\\ln\\!\\left(${basis}\\right)}`:qLatex(exponent);
  const equation=`${powerSymbol}=${fLatex(t)}`;
  const retStep=work(choice(`Ritorno alla x · ${i+1}`,'Dopo aver controllato che t è positivo, quale operazione permette di trovare la x?',
   'Uso il logaritmo oppure riconosco una potenza della base',['Uso il logaritmo oppure riconosco una potenza della base','Accetto t come x senza trasformarlo','Ignoro il segno di t']),equation,equation,`x=${answer}`);
  if(exponent!==null){
   const subStep=work(nstep(`Ritorno alla x · x${unicodeSubscript(i+1)}`,'Trovo l’esponente della base che produce il valore positivo di t trovato.',exponent),`(${basis})^{\\square}=${fLatex(t)}`,`x_{${i+1}}`,`x_{${i+1}}=${answer}`);
   subStep.noSegment=true;
   subStep.guideBefore=[{text:`Torno all’incognita x ponendo ${powerSymbol} uguale al valore ammesso di t.`,latex:equation}];
   retStep.numericReplacement=[subStep];
  }
  steps.push(retStep);
  return `x_{${i+1}}=${answer}`;
 });
 return {original,family:'Equazione esponenziale con sostituzione',steps,answers:[],answerLatex:[],solutionLatex:`\\begin{gathered}${rows.join('\\\\')}\\end{gathered}`};
}

/** Combinazione lineare di seno e coseno dello stesso argomento. Si usa
 * atan2(b,a) per conservare il quadrante, senza divisioni per sin o cos. */
type LinearTrig={sine:Q;cosine:Q;constant:Q};
const linearTrig=(sine:Q,cosine:Q,constant:Q):LinearTrig=>({sine,cosine,constant});
const trigRing:Ring<LinearTrig>={
 num:v=>linearTrig(Q0,Q0,v),variable:()=>linearTrig(Q1,Q0,Q0),special:()=>linearTrig(Q0,Q1,Q0),
 add:(a,b)=>linearTrig(add(a.sine,b.sine),add(a.cosine,b.cosine),add(a.constant,b.constant)),
 neg:a=>linearTrig(neg(a.sine),neg(a.cosine),neg(a.constant)),
 mul:(a,b)=>{
  const av=!zero(a.sine)||!zero(a.cosine),bv=!zero(b.sine)||!zero(b.cosine);
  if(av&&bv)throw Error('Il prodotto fra funzioni non è lineare.');
  return linearTrig(add(mul(a.sine,b.constant),mul(b.sine,a.constant)),add(mul(a.cosine,b.constant),mul(b.cosine,a.constant)),mul(a.constant,b.constant));
 },
 div:(a,b)=>{if(!zero(b.sine)||!zero(b.cosine)||zero(b.constant))throw Error('Il denominatore dipende dalla funzione.');return linearTrig(div(a.sine,b.constant),div(a.cosine,b.constant),div(a.constant,b.constant));},
 pow:(a,n)=>{
  if(n===1)return a;
  if(!zero(a.sine)||!zero(a.cosine))throw Error('La potenza della funzione non è lineare.');
  if(n===0&&zero(a.constant))throw Error('0 elevato a 0 non è definito.');
  const value=fPow(f(a.constant),n);return linearTrig(Q0,Q0,value.a);
 },
};
function linearTrigonometricCombination(original:string):Exercise|null {
 const normalized=normalise(original),atoms=scanSpecialAtoms(original);
 if(atoms.length<2||atoms.some(a=>a.kind!=='call'||!/^(?:sin|sen|cos)\(/i.test(a.text)))return null;
 let functions:{kind:TrigKind;arg:Poly}[];
 try{functions=atoms.map(a=>{const v=asTrig(a.text);if(!v)throw Error('Funzione non riconosciuta.');return v;});}catch{return null;}
 if(!functions.some(f=>f.kind==='sin')||!functions.some(f=>f.kind==='cos')||functions.some(f=>!samePolynomial(f.arg,functions[0].arg)))return null;
 if(/[xX]/.test(maskSpecialAtoms(original,atoms)))return null;
 const arg=functions[0].arg,coefficient=arg[1]||Q0,shift=arg[0]||Q0;if(zero(coefficient))return null;
 let rewritten='',last=0;
 for(let i=0;i<atoms.length;i++){rewritten+=normalized.slice(last,atoms[i].start)+(functions[i].kind==='sin'?'x':'y');last=atoms[i].end;}
 rewritten+=normalized.slice(last);
 let left:LinearTrig,right:LinearTrig;
 try{const [a,b]=eqParts(rewritten);left=parse(a,trigRing);right=parse(b,trigRing);}catch{return null;}
 const combined=trigRing.add(left,trigRing.neg(right)),a=combined.sine,b=combined.cosine,c=neg(combined.constant);
 const initial=equationToLatex(original),argument=polyLatex(arg);
 const line=`(${qLatex(a)})\\sin(${argument})+(${qLatex(b)})\\cos(${argument})=${qLatex(c)}`;
 const coeffReminder=`a=${qLatex(a)},\\quad b=${qLatex(b)},\\quad c=${qLatex(c)}`;
 const steps:Step[]=[
  work(choice('Raccolgo seno e coseno','Le due funzioni hanno lo stesso argomento. Come organizzo i termini?',
   'Raccolgo i coefficienti di seno e coseno',['Raccolgo i coefficienti di seno e coseno','Divido per il coseno senza controllare','Cancello le due funzioni']),initial,initial,`\\begin{gathered}${line}\\\\${coeffReminder}\\end{gathered}`),
 ];
 const amplitudeSquared=add(mul(a,a),mul(b,b));
 if(zero(amplitudeSquared)){
  const identity=zero(c),result=identity?'Tutti i numeri reali':'Nessuna soluzione reale';
  steps.push(work(choice('Conclusione','I coefficienti delle funzioni sono entrambi zero. Come interpreto il termine rimasto?',result,
   ['Tutti i numeri reali','Nessuna soluzione reale']),line,line,identity?'0=0':'\\varnothing'));
  return {original,family:'Equazione trigonometrica con seno e coseno',steps,answers:[],answerLatex:[],note:result};
 }
 const boundComparison=sub(mul(c,c),amplitudeSquared),amplitude=fSqrt(f(amplitudeSquared));
 const amplitudeTex=fLatex(amplitude),amplitudeStep=`R=\\sqrt{(${qLatex(a)})^2+(${qLatex(b)})^2}`;
 steps.push(work(nstep('Quadrato dell’ampiezza','Sommo i quadrati dei due coefficienti.',amplitudeSquared),`(${qLatex(a)})^2+(${qLatex(b)})^2`,'R^2',`R^2=${qLatex(amplitudeSquared)}`));
 steps.push(work(choice('Controllo dei valori','Per avere soluzioni reali, quale confronto deve valere?',
  'Il quadrato del termine noto non supera il quadrato dell’ampiezza',['Il quadrato del termine noto non supera il quadrato dell’ampiezza','Il termine noto deve essere sempre negativo','L’ampiezza deve essere sempre zero']),line,line,`${qLatex(mul(c,c))}\\le ${qLatex(amplitudeSquared)}`));
 if(boundComparison.n>0n){
  // Il confronto nel box precedente deve mostrare la relazione corretta,
  // non un'inequazione falsa quando non ci sono soluzioni.
  steps[steps.length-1].progressLatex=`${qLatex(mul(c,c))}>${qLatex(amplitudeSquared)}`;
  steps.push(work(choice('Conclusione','Il valore richiesto supera l’ampiezza. Quante soluzioni reali ci sono?',
   'Nessuna soluzione reale',['Nessuna soluzione reale','Una soluzione reale','Tutti i numeri reali']),line,line,'\\varnothing'));
  return {original,family:'Equazione trigonometrica con seno e coseno',steps,answers:[],answerLatex:[],note:'Nessuna soluzione reale'};
 }
 const target=fDiv(f(c),amplitude),alpha=`\\arcsin\\!\\left(${fLatex(target)}\\right)`;
 const phase=`\\operatorname{atan2}\\!\\left(${qLatex(b)},${qLatex(a)}\\right)`;
 const theta=`\\theta=${argument}`,reduced=`\\sin(\\theta+${phase})=${fLatex(target)}`;
 steps.push(work(choice('Angolo di fase','Come posso usare insieme seno e coseno dello stesso angolo?',
  'Li trasformo in un solo seno con ampiezza e fase',['Li trasformo in un solo seno con ampiezza e fase','Divido per il coseno senza condizioni','Ignoro il secondo termine']),line,line,reduced));
 const first=`x=\\dfrac{${alpha}-${phase}-(${qLatex(shift)})+2k\\pi}{${qLatex(coefficient)}}`;
 const second=`x=\\dfrac{\\pi-${alpha}-${phase}-(${qLatex(shift)})+2k\\pi}{${qLatex(coefficient)}}`;
 const solution=`\\begin{gathered}${first}\\\\\\text{oppure}\\\\${second}\\end{gathered},\\quad k\\in\\mathbb{Z}`;
 const formula=`R=\\sqrt{a^2+b^2},\\qquad \\varphi=\\operatorname{atan2}(b,a)`;
 const phaseStep=choice('Famiglie periodiche','Come ricavo tutte le soluzioni in radianti?',
  'Uso entrambe le famiglie del seno e poi isolo la x',['Uso entrambe le famiglie del seno e poi isolo la x','Scelgo un solo angolo','Tralascio il periodo']);
 phaseStep.formula=formula;phaseStep.formulaLabel='PROMEMORIA';
 steps.push(work(phaseStep,reduced,reduced,solution));
 steps.push(work(choice('Verifica','Come controllo le famiglie trovate?',
  'Sostituisco un valore intero di k nell’equazione iniziale',['Sostituisco un valore intero di k nell’equazione iniziale','Non controllo i coefficienti','Converto i radianti in gradi senza dirlo']),solution,solution,solution));
 void amplitudeTex;void amplitudeStep;void theta;
 return {original,family:'Equazione trigonometrica con seno e coseno (radianti)',steps,answers:[],answerLatex:[],solutionLatex:solution};
}

/** Valori assoluti di argomenti lineari: si suddivide per segni e si
 * conservano anche i rami identici, che possono descrivere un intervallo. */
function piecewiseAbsoluteEquation(original:string):Exercise|null {
 const normalized=normalise(original),atoms=scanSpecialAtoms(original);
 if(!atoms.length||atoms.some(a=>a.kind!=='abs'&&!(a.kind==='call'&&/^abs\(/i.test(a.text))))return null;
 const [l,r]=eqParts(normalized);
 if((atoms.length===1&&(l===atoms[0].text||r===atoms[0].text))||
    (atoms.length===2&&l===atoms[0].text&&r===atoms[1].text))return null;
 const args:Poly[]=[],indices:number[]=[];
 try{
  for(const atom of atoms){const inside=unwrapAbs(atom.text);if(inside===null)return null;
   const p=onlyLinear(inside),old=args.findIndex(a=>samePolynomial(a,p));
   if(old>=0)indices.push(old);else {indices.push(args.length);args.push(p);}
  }
 }catch{return null;}
 if(args.length>3)return null;
 type Branch={signs:number[];condition:string;polynomial:Poly;exercise:Exercise|null};
 const branches:Branch[]=[];
 const compare=(a:Q,b:Q)=>sub(a,b).n<0n?-1:sub(a,b).n>0n?1:0;
 for(let mask=0;mask<2**args.length;mask++){
  const signs=args.map((_p,i)=>(mask&(1<<i))?1:-1);let lower:Q|null=null,upper:Q|null=null,possible=true;
  for(let i=0;i<args.length;i++){
   const constant=args[i][0]||Q0,slope=args[i][1]||Q0,positive=signs[i]>0;
   if(zero(slope)){if(positive?constant.n<0n:constant.n>0n)possible=false;continue;}
   const boundary=div(neg(constant),slope),isLower=positive?slope.n>0n:slope.n<0n;
   if(isLower){if(lower===null||compare(boundary,lower)>0)lower=boundary;}
   else if(upper===null||compare(boundary,upper)<0)upper=boundary;
  }
  if(!possible||(lower!==null&&upper!==null&&compare(lower,upper)>0))continue;
  let rewritten='',last=0;
  for(let i=0;i<atoms.length;i++){
   rewritten+=normalized.slice(last,atoms[i].start)+`((${signs[indices[i]]})*(${polyString(args[indices[i]])}))`;last=atoms[i].end;
  }
  rewritten+=normalized.slice(last);
  let parsed:ReturnType<typeof polynomial>,exercise:Exercise|null=null;
  try{parsed=polynomial(rewritten);}catch{return null;}
  try{exercise=solvedPoly(parsed.p);}catch{/* si prova l'isolamento esatto nel singolo caso */}
  const condition=args.map((p,i)=>`${polyLatex(p)}${signs[i]>0?'\\ge0':'\\le0'}`).join('\\quad\\text{e}\\quad ');
  branches.push({signs,condition,polynomial:parsed.p,exercise});
 }
 if(!branches.length)return null;
 const initial=equationToLatex(original),steps:Step[]=[work(choice('Studio dei segni','Per eliminare i valori assoluti senza perdere soluzioni, che cosa devo fare?',
  'Distinguo i casi in base al segno di ogni argomento',['Distinguo i casi in base al segno di ogni argomento','Tolgo sempre tutte le barre','Divido per un argomento senza controllarlo']),initial,initial,initial)];
 const candidates:Field[]=[],sets:string[]=[],algebraicSets:string[]=[];
 for(const [i,branch] of branches.entries()){
  const equation=`${polyLatex(branch.polynomial)}=0`,display=`\\text{Caso ${i+1}:}\\quad ${branch.condition}`;
  steps.push(work(choice(`Caso ${i+1} · segni`,'Quale trasformazione uso in questo caso?',
   'Sostituisco ogni valore assoluto rispettando il segno del suo argomento',['Sostituisco ogni valore assoluto rispettando il segno del suo argomento','Cancello i segni senza controllare','Accetto tutti i valori senza verifica']),display,display,equation));
  if(!branch.exercise){
   const conditions:PolynomialCondition[]=args.map((p,j)=>({
    polynomial:branch.signs[j]>0?p:pNeg(p),
    polynomialLatex:branch.signs[j]>0?polyLatex(p):`-(${polyLatex(p)})`,relation:'>=' as const,
   }));
   const isolated=buildConditionalIsolatedPolynomial(original,branch.polynomial,polyLatex(branch.polynomial),conditions);
   steps.push(...branchSteps(isolated,`Caso ${i+1}`,equation));
   for(const root of filteredIsolatedRoots(branch.polynomial,conditions))
    algebraicSets.push(`\\left\\{${isolatedRootLatex(branch.polynomial,root)}\\right\\}`);
   continue;
  }
  steps.push(...branchSteps(branch.exercise,`Caso ${i+1}`,equation));
  if(branch.exercise.note==='Tutti i numeri reali'){
   sets.push(realSet(branch.condition));
   steps.push(work(choice(`Caso ${i+1} · identità`,'L’equazione del caso è un’identità. Quali valori mantengo?',
    'Solo quelli che rispettano i segni del caso',['Solo quelli che rispettano i segni del caso','Tutti senza controlli','Nessun valore']),equation,equation,branch.condition));
   continue;
  }
  for(const text of branch.exercise.answers){
   const value=parse(text,fieldRing),polyValue=evalPoly(branch.polynomial,value);
   if(!fEq(polyValue,f(Q0)))throw Error('Verifica esatta del caso non riuscita.');
   const good=args.every((p,j)=>branch.signs[j]>0?signField(evalPoly(p,value))>=0:signField(evalPoly(p,value))<=0);
   const candidate=`x=${fLatex(value)}\\quad ${branch.condition}`;
   const decision=work(choice(`Caso ${i+1} · controllo`,'Il valore trovato rispetta tutti i segni di questo caso?',
    good?'Sì, è ammesso':'No, va escluso',['Sì, è ammesso','No, va escluso']),candidate,candidate,candidateProgress(value,good));
   decision.numericReplacement=args.map((p,j)=>{
    const operation=substitutedPolyLatex(p,value),result=evalPoly(p,value);
    const progress=j===args.length-1?`\\begin{gathered}${operation}=${fLatex(result)}\\\\${candidateProgress(value,good)}\\end{gathered}`:`${operation}=${fLatex(result)}`;
    return work(nstep(`Caso ${i+1} · verifica del segno ${j+1}`,'Sostituisco il candidato nell’argomento e calcolo il valore per controllarne il segno.',result),operation,operation,progress);
   });
   steps.push(decision);
   if(good)candidates.push(value);
  }
 }
 const roots=uniqueRoots(candidates);
 if(!sets.length&&!algebraicSets.length)return finiteResult(original,'Equazione con valori assoluti per casi',steps,roots);
 const finite=roots.length?`\\left\\{${roots.map(fLatex).join(';')}\\right\\}`:'';
 const solutionLatex=[...sets,...algebraicSets,...(finite?[finite]:[])].join('\\cup');
 return {original,family:'Equazione con valori assoluti per casi',steps,answers:[],answerLatex:[],solutionLatex};
}

/* Catene di funzioni reali invertibili su rami verificabili. Ogni valore
 * intermedio è razionale ESATTO; se servirebbe un valore non rappresentabile
 * il percorso viene rifiutato invece di produrre una soluzione parziale. */
type CompositeLayer = {kind:'sqrt'|'abs'|'log'|'ln'|'exp'|'affine';text:string;inner:string;base?:Q;coefficient?:Q;shift?:Q};
function stripCompleteGroup(input:string):string {
 let s=input;
 for(;;){if(!s.startsWith('(')||!s.endsWith(')'))return s;let depth=0,full=true;
  for(let i=0;i<s.length;i++){if(s[i]==='(')depth++;else if(s[i]===')')depth--;if(depth===0&&i<s.length-1){full=false;break;}if(depth<0){full=false;break;}}
  if(!full||depth!==0)return s;s=s.slice(1,-1);
 }
}
function compositeLayer(input:string):CompositeLayer|null {
 const s=stripCompleteGroup(normalise(input).toLowerCase());
 const square=unwrapCall(s,'sqrt');if(square!==null)return {kind:'sqrt',text:s,inner:square};
 const absolute=unwrapAbs(s);if(absolute!==null)return {kind:'abs',text:s,inner:absolute};
 const logarithm=/^log(\d*)\(/.exec(s);
 if(logarithm){const name=`log${logarithm[1]}`,inner=unwrapCall(s,name);if(inner===null)return null;
  const base=q(logarithm[1]?Number(logarithm[1]):10);if(base.n<=0n||eq(base,Q1)||base.n>1000000n)return null;
  return {kind:'log',text:s,inner,base};
 }
 const natural=unwrapCall(s,'ln');if(natural!==null)return {kind:'ln',text:s,inner:natural};
 const power=topPower(s);
 if(power>0){
  const baseText=s.slice(0,power),raw=s.slice(power+1);if(!/[xX]/.test(raw))return null;
  if(raw!=='x'&&!(raw.startsWith('(')&&stripCompleteGroup(raw)!==raw))return null;
  let base:Field;try{base=parse(baseText,fieldRing);}catch{return null;}
  if(!zero(base.b)||base.a.n<=0n||eq(base.a,Q1))return null;
  return {kind:'exp',text:s,inner:stripCompleteGroup(raw),base:base.a};
 }
 // Anche A·f(x)+B è una trasformazione reversibile quando A è una costante
 // razionale non nulla e B è una costante: non si divide mai per una x.
 try{
  const atoms=scanSpecialAtoms(s);if(!atoms.length||atoms.some(a=>a.text!==atoms[0].text))return null;
  if(atoms.length===1&&atoms[0].text===s)return null;
  const aff=parse(maskSpecialAtoms(s,atoms),affineRing),coef=trim([...aff.coefficient]),rest=trim([...aff.rest]);
  if(coef.length!==1||rest.length!==1||zero(coef[0]))return null;
  return {kind:'affine',text:s,inner:atoms[0].text,coefficient:coef[0],shift:rest[0]};
 }catch{return null;}
}
function rationalPower(base:Q,n:number):Q {
 if(!Number.isInteger(n)||Math.abs(n)>64)throw Error('Esponente troppo grande nella composizione.');
 if(n<0&&zero(base))throw Error('Divisione per zero nella composizione.');
 return n<0?q(base.d**BigInt(-n),base.n**BigInt(-n)):q(base.n**BigInt(n),base.d**BigInt(n));
}
function rationalPowerFraction(base:Q,power:Q):Q|null {
 if(base.n<=0n||power.d>8n||abs(power.n)>32n)return null;
 const root=perfectRoot(base,Number(power.d));return root?rationalPower(root,Number(power.n)):null;
}
function exactRationalLog(base:Q,value:Q):Q|null {
 if(value.n<=0n)return null;
 for(let den=1;den<=8;den++){
  const right=rationalPower(value,den);
  for(let num=-32;num<=32;num++)if(eq(rationalPower(base,num),right))return q(num,den);
 }
 return null;
}
function compositionEquation(original:string):Exercise|null {
 const [left,right]=eqParts(normalise(original));
 const find=(side:string,other:string)=>{
  let target:Field;try{target=parse(other,fieldRing);}catch{return null;}
  if(!zero(target.b))return null;
  let current=stripCompleteGroup(side),layers:CompositeLayer[]=[];
  for(let i=0;i<10;i++){const layer=compositeLayer(current);if(!layer)break;layers.push(layer);current=stripCompleteGroup(layer.inner);}
  if(layers.filter(x=>x.kind!=='affine').length<2)return null;
  let leaf:Poly;try{leaf=trim(parse(current,pRing));}catch{return null;}
  if(leaf.length>3)throw Error('Per questa composizione, l’espressione più interna deve essere un polinomio fino al secondo grado.');
  return {target:target.a,layers,leaf,leafText:current};
 };
 const model=find(left,right)||find(right,left);if(!model)return null;
 type Branch={value:Q;history:Q[]};
 let branches:Branch[]=[{value:model.target,history:[model.target]}];
 const steps:Step[]=[];
 for(let index=0;index<model.layers.length;index++){
  const layer=model.layers[index],next:Branch[]=[];
  for(const [branchIndex,branch] of branches.entries()){
   const target=branch.value,current=`${equationToLatex(layer.text)}=${qLatex(target)}`;
   const inner=equationToLatex(layer.inner),caseName=branches.length>1?` · caso ${branchIndex+1}`:'';
   if((layer.kind==='sqrt'||layer.kind==='abs')&&target.n<0n || layer.kind==='exp'&&target.n<=0n){
    const expected=layer.kind==='exp'?'No, una potenza con base positiva è positiva':'No, il risultato non può essere negativo';
    steps.push(work(choice(`Controllo dei valori${caseName}`,'Il valore richiesto è possibile per questa funzione reale?',expected,
     [expected,'Sì, è sempre possibile','Posso ignorare il segno']),current,current,'\\varnothing'));
    continue;
   }
   if(layer.kind==='abs'){
    const values=zero(target)?[target]:[target,neg(target)];
    const progression=values.map(v=>`${inner}=${qLatex(v)}`).join('\\quad\\text{oppure}\\quad ');
    steps.push(work(choice(`Valore assoluto${caseName}`,'Quali casi devo considerare?',
     'L’argomento è il valore dato oppure il suo opposto',['L’argomento è il valore dato oppure il suo opposto','Solo l’argomento positivo','Ignoro il valore assoluto']),current,current,progression));
    for(const value of values)next.push({value,history:[...branch.history,value]});
    continue;
   }
   let value:Q,operation:string,method:string,distractors:string[];
   if(layer.kind==='sqrt'){
    value=mul(target,target);operation=`(${qLatex(target)})^{2}`;method='Elevo al quadrato il valore non negativo';
    distractors=[method,'Cambio soltanto il segno','Dimentico il vincolo di non negatività'];
   }else if(layer.kind==='affine'){
    value=div(sub(target,layer.shift!),layer.coefficient!);
    operation=`\\dfrac{${qLatex(target)}-(${qLatex(layer.shift!)})}{${qLatex(layer.coefficient!)}}`;
    method='Sottraggo il termine noto e divido per il coefficiente';
    distractors=[method,'Divido per zero','Cancello la funzione'];
   }else if(layer.kind==='ln'){
    if(!zero(target))throw Error('In questa composizione, il logaritmo naturale è supportato solo quando deve valere zero.');
    value=Q1;operation='e^{0}';method='Uso la definizione del logaritmo naturale';
    distractors=[method,'Metto sempre l’argomento a zero','Ignoro il dominio'];
   }else if(layer.kind==='log'){
    const result=rationalPowerFraction(layer.base!,target);
    if(!result)throw Error('La composizione richiede una potenza non razionale: questa forma non è ancora verificabile.');
    value=result;operation=`\\left(${qLatex(layer.base!)}\\right)^{${qLatex(target)}}`;
    method='Elevo la base al valore del logaritmo';distractors=[method,'Metto sempre l’argomento a zero','Ignoro il dominio'];
   }else{
    const result=exactRationalLog(layer.base!,target);
    if(!result)throw Error('La composizione richiede un logaritmo non razionale: questa forma non è ancora verificabile.');
    value=result;operation=`\\log_{${qLatex(layer.base!)}}\\!\\left(${qLatex(target)}\\right)`;
    method='Uso il logaritmo nella stessa base';distractors=[method,'Divido sempre per zero','Ignoro il segno del secondo membro'];
   }
   const pending=`${inner}=${operation}`;
   steps.push(work(choice(`Trasformo la funzione${caseName}`,'Quale operazione inversa posso usare rispettando il dominio?',method,distractors),current,current,pending));
   steps.push(work(nstep(`Calcolo il valore${caseName}`,'Calcolo il valore indicato, senza arrotondare.',value),operation,operation,`${inner}=${qLatex(value)}`));
   next.push({value,history:[...branch.history,value]});
  }
  branches=next;if(!branches.length)break;
 }
 const candidates:Field[]=[];let allReal=false;
 for(let i=0;i<branches.length;i++){
  const branch=branches[i],workEquation=`${model.leafText}=${qText(branch.value)}`;
  const reduced=polynomialEquation(workEquation);
  steps.push(...branchSteps(reduced,branches.length>1?`Caso ${i+1}`:'Equazione interna',equationToLatex(workEquation)));
  if(reduced.note==='Tutti i numeri reali'){allReal=true;continue;}
  for(const answer of reduced.answers){
   const root=parse(answer,fieldRing);
   // Certificato deterministico: la radice verifica il polinomio interno e
   // ogni passaggio inverso ricostruisce il valore del livello precedente.
   if(!fEq(evalPoly(model.leaf,root),f(branch.value)))throw Error('Verifica interna della composizione non riuscita.');
   for(let j=0;j<model.layers.length;j++){
    const layer=model.layers[j],outer=branch.history[j],inner=branch.history[j+1];let valid=false;
    if(layer.kind==='sqrt')valid=outer.n>=0n&&eq(mul(outer,outer),inner);
    else if(layer.kind==='abs')valid=eq(q(abs(inner.n),inner.d),outer);
    else if(layer.kind==='affine')valid=eq(add(mul(layer.coefficient!,inner),layer.shift!),outer);
    else if(layer.kind==='ln')valid=zero(outer)&&eq(inner,Q1);
    else if(layer.kind==='log'){const v=rationalPowerFraction(layer.base!,outer);valid=!!v&&eq(v,inner);}
    else {const v=rationalPowerFraction(layer.base!,inner);valid=!!v&&eq(v,outer);}
    if(!valid)throw Error('Verifica esatta delle funzioni composte non riuscita.');
   }
   if(candidates.some(v=>fEq(v,root)))continue;
   const substituted=equationToLatex(original.replace(/[xX]/g,`(${fText(root)})`));
   steps.push(work(choice(`Verifica ${candidates.length+1} · composizione`,'Il candidato trovato rispetta le condizioni e l’equazione originale?',
    'Sì, è ammesso',['Sì, è ammesso','No, va escluso']),substituted,substituted,candidateProgress(root,true)));
   candidates.push(root);
  }
 }
 if(allReal)return {original,family:'Equazione con composizione di funzioni reali',steps,answers:[],answerLatex:[],note:'Tutti i numeri reali'};
 return finiteResult(original,'Equazione con composizione di funzioni reali',steps,candidates);
}

const parameterTools={normalize:normalise,parse,q,add,neg,mul,qText,qLatex};
const systemTools={normalize:normalise,parse,q,add,sub,neg,mul,div,qText,qLatex,
 f,complex,cAdd,cNeg,cMul,cDiv,cRoot,cEq,cText,cLatex,signField,rationalRoot,divideByLinear};
/** Certificati esportati per prove esatte indipendenti, non per mostrare risposte in anticipo. */
export function parametricCertificate(original:string){return makeParametricCertificate(original,parameterTools);}
export function systemCertificate(original:string){return makeSystemCertificate(original,systemTools);}
export function gaussianSystemCertificate(original:string){return makeGaussianSystemCertificate(original,systemTools);}
/** Certificati destinati esclusivamente ai collaudi indipendenti. */
export function nonlinearParametricCertificate(original:string){
 const {params,k,A,B,C,restrictions}=makeNonlinearParametricCertificate(original,parameterTools);
 return {params,k,A,B,C,restrictions};
}
export function extendedSystemCertificate(original:string){
 const c=makeExtendedSystemCertificate(original,parameterTools),e=c._environment;
 const coefficients=c.equations.map(q=>{
  const zero=Object.fromEntries(c.variables.map(v=>[v,0]));
  return {constant:e.text(e.coefficient(q.numerator,zero)),
   linear:c.variables.map(v=>e.text(e.coefficient(q.numerator,{...zero,[v]:1}))),
   ...(c.variables.length===2&&c.variables[0]==='x'&&c.variables[1]==='y'?{
    xx:e.text(e.coefficient(q.numerator,{x:2,y:0})),xy:e.text(e.coefficient(q.numerator,{x:1,y:1})),yy:e.text(e.coefficient(q.numerator,{x:0,y:2}))}:{}),
  };
 });
 return {variables:c.variables,parameters:c.parameters,numerators:c.equations.map(q=>e.text(q.numerator)),coefficients,restrictions:c.restrictions.map(e.text),degrees:c.degrees};
}
export function triangularSystemCertificate(original:string){
 const {y,polynomial,restrictions}=makeTriangularCertificate(original,parameterTools);
 return {y,polynomial,restrictions};
}
export function parametricFunctionCertificate(original:string){return makeParametricFunctionCertificate(original,parameterTools);}
export function complexBinomialCertificate(original:string){return makeComplexBinomialCertificate(original,parameterTools);}
export function threeVariableSystemCertificate(original:string){
 const {y,z,polynomial,restrictions}=makeThreeVariableCertificate(original,parameterTools);
 return {y,z,polynomial,restrictions};
}
export function factoredParametricCertificate(original:string){
 const {params,factors,coefficients,restrictions}=makeFactoredParametricCertificate(original,parameterTools);
 return {params,factors,coefficients,restrictions};
}
export type SolutionDomain = 'real' | 'complex';
const guidanceTools={normalize:normalise,parse,q,add,sub,neg,mul,div,qText,qLatex};

/** Calcoli polinomiali contenuti negli argomenti di funzioni e nei membri
 * numerici: sono espressioni, NON finte equazioni uguali a zero. La guida
 * non cambia la funzione né elimina le successive condizioni di dominio. */
function prepareSpecialParts(original:string,built:Exercise,domain:SolutionDomain,includeDenominators:boolean):Step[] {
 const normalized=normalise(original),atoms=scanSpecialAtoms(normalized);
 type SpecialPart={value:string;label:string;ranges:{start:number;end:number}[]};
 const parts:SpecialPart[]=[];
 const addPart=(value:string,label:string,start:number)=>{
  if(!value||start<0||normalized.slice(start,start+value.length)!==value)return;
  let part=parts.find(p=>p.value===value);
  if(!part){part={value,label,ranges:[]};parts.push(part);}
  if(!part.ranges.some(r=>r.start===start))part.ranges.push({start,end:start+value.length});
 };
 const skipOuterForRadicalSub=/sostituzione (?:radicale|di potenza)/i.test(built.family);
 if(includeDenominators&&!skipOuterForRadicalSub){
  // Prima delle C.E. espando, se necessario, il polinomio che compare in
  // un denominatore tra parentesi; la condizione rimane comunque richiesta.
  for(let i=0;i<normalized.length;i++)if(normalized[i]==='/'&&normalized[i+1]==='('){
   const open=i+1;let depth=1,end=open+1;
   while(end<normalized.length&&depth){if(normalized[end]==='(')depth++;else if(normalized[end]===')')depth--;end++;}
   if(!depth)addPart(normalized.slice(open+1,end-1),'denominatore originale',open+1);
  }
 }
 const call=/(?:root-?\d+|sqrt|abs|sin|sen|cos|tan|tg|log\d*|ln)\(/gi;
 let match:RegExpExecArray|null;
 while((match=call.exec(normalized))){
  if(match.index>0&&/[a-zA-Z]/.test(normalized[match.index-1]))continue;
  const open=match.index+match[0].length-1;let depth=1,end=open+1;
  while(end<normalized.length&&depth){if(normalized[end]==='(')depth++;else if(normalized[end]===')')depth--;end++;}
  if(!depth)addPart(normalized.slice(open+1,end-1),`argomento di ${match[0].slice(0,-1)}`,open+1);
 }
 // Anche le barre dentro un'altra funzione sono espressioni da preparare.
 for(const item of normalized.matchAll(/\|([^|]+)\|/g))addPart(item[1],'argomento del valore assoluto',(item.index??0)+1);
 for(const atom of atoms){
  if(atom.kind==='abs')addPart(atom.text.slice(1,-1),'argomento del valore assoluto',atom.start+1);
  if(atom.kind==='exp'){
   const caret=atom.text.indexOf('^'),exponent=atom.text.slice(caret+1),wrapped=exponent.startsWith('(')&&exponent.endsWith(')');
   addPart(wrapped?exponent.slice(1,-1):exponent,'esponente della potenza',atom.start+caret+1+(wrapped?1:0));
  }
 }
 const sides=normalized.split('=');
 if(!skipOuterForRadicalSub&&(atoms.length||includeDenominators)&&sides.length===2&&!normalized.includes(';')){
  for(const [index,side] of sides.entries()){
   // Un membro numerico va preparato anche se l'altro contiene un
   // denominatore con x: la somma frazionaria non deve scomparire prima
   // delle condizioni di esistenza e dell'equazione ottenuta.
   if(!scanSpecialAtoms(side).length)addPart(side,index===0?'primo membro':'secondo membro',index===0?0:sides[0].length+1);
  }
 }
 const steps:Step[]=[],completedParts=new Map<number,string>();
 const groups=parts.map(part=>({part,prepared:guidedNormalization(`${part.value}=0`,'Espressione',guidanceTools,
  {forceLinear:true,expressionMode:true,imaginaryUnit:domain==='complex'})})).filter(item=>!!item.prepared?.steps.length);
 /** Inserisco il calcolo nella posizione esatta dell'equazione di partenza,
  * non mediante una ricerca testuale che confonderebbe ad esempio x+1 con
  * x+10. Conserva anche gli argomenti già preparati nei box precedenti. */
 const wholeEquation=(current:number,partial:string):string|undefined=>{
  const selected:{start:number;end:number;index:number;value:string}[]=[];
  const indices=[current,...[...completedParts.keys()].filter(i=>i!==current).reverse()];
  for(const index of indices){
   const value=index===current?partial:completedParts.get(index)!;
   for(const range of groups[index].part.ranges){
    if(selected.some(old=>range.start<old.end&&old.start<range.end))continue;
    selected.push({...range,index,value});
   }
  }
  if(!selected.some(item=>item.index===current))return undefined;
  selected.sort((a,b)=>a.start-b.start);
  const markers=new Map<number,string>();
  for(const item of selected)if(!markers.has(item.index)){
   let marker=`QPPILL${'Z'.repeat(item.index+1)}Q`;
   while(normalized.includes(marker))marker=`Q${marker}Q`;
   markers.set(item.index,marker);
  }
  let raw='',cursor=0;
  for(const item of selected){raw+=normalized.slice(cursor,item.start)+markers.get(item.index);cursor=item.end;}
  raw+=normalized.slice(cursor);
  let latex=equationToLatex(raw);
  if(!latex.includes(markers.get(current)!))return undefined;
  for(const item of selected)latex=latex.split(markers.get(item.index)!).join(item.value);
  return latex;
 };
 for(const [index,{part,prepared}] of groups.entries()){
  const mapped=prepared!.steps.map(s=>{
   const snapshot=s.equationProgressLatex;
   const whole=snapshot&&!snapshot.includes('=')&&!snapshot.includes('\\begin')?wholeEquation(index,snapshot):undefined;
   const fractionTemplate=s.fractionProgressTemplateLatex;
   const wholeFractionTemplate=fractionTemplate&&!fractionTemplate.includes('=')&&!fractionTemplate.includes('\\begin')
    ?wholeEquation(index,fractionTemplate):undefined;
   return {...s,title:`${part.label} · ${s.title}`,...(whole?{equationProgressLatex:whole}:{}),
    ...(wholeFractionTemplate?{fractionProgressTemplateLatex:wholeFractionTemplate}:{})};
  });
  steps.push(...mapped);
  const final=prepared!.steps[prepared!.steps.length-1].progressLatex;
  if(final&&!final.includes('=')&&!final.includes('\\begin'))completedParts.set(index,final);
 }
 // Se una stessa funzione è mischiata ad altri termini, uso la lettera y
 // soltanto come promemoria temporaneo; tutti i calcoli della forma mascherata
 // vengono poi mostrati prima dell'isolamento già previsto dal motore.
 if(atoms.length&&/con funzione isolata/i.test(built.family)&&atoms.every(a=>a.text===atoms[0].text)){
  // Riporto nella pillola la funzione per intero invece del solo segnaposto
  // y e conservo gli eventuali argomenti già svolti nei box precedenti.
  const atom=atoms[0],selected:{start:number;end:number;index:number;value:string}[]=[];
  for(const [index,value] of [...completedParts.entries()].reverse())for(const range of groups[index].part.ranges){
   if(range.start<atom.start||range.end>atom.end||selected.some(old=>range.start<old.end&&old.start<range.end))continue;
   selected.push({...range,index,value});
  }
  selected.sort((a,b)=>a.start-b.start);
  let atomRaw='',cursor=atom.start;
  for(const item of selected){atomRaw+=normalized.slice(cursor,item.start)+`QPPATOM${'Z'.repeat(item.index+1)}Q`;cursor=item.end;}
  atomRaw+=normalized.slice(cursor,atom.end);
  let shownAtom=equationToLatex(atomRaw);
  for(const item of selected)shownAtom=shownAtom.split(`QPPATOM${'Z'.repeat(item.index+1)}Q`).join(item.value);
  const temporaryToFunction=(latex:string)=>latex.replace(/(?<![a-zA-Z\\\\])y(?![a-zA-Z])/g,`\\left(${shownAtom}\\right)`);
  const originalAtom=equationToLatex(atom.text),coefficient=built.steps.find(s=>s.title==='Coefficiente della funzione'||s.title==='Isolo il valore della funzione');
  if(coefficient?.progressLatex?.includes(originalAtom))coefficient.equationProgressLatex=coefficient.progressLatex.split(originalAtom).join(shownAtom);
  const masked=maskSpecialAtoms(normalized,atoms);
  const prepared=guidedNormalization(masked,'Equazione con funzione',guidanceTools,{forceLinear:true});
  if(prepared?.steps.length){
   const definition=`y=${equationToLatex(atoms[0].text)}`;
   steps.push(work(choice('Promemoria per la funzione','Per raccogliere la stessa funzione senza cambiarla, come posso indicarla temporaneamente?',
    'Con una lettera che rappresenta tutta la funzione',['Con una lettera che rappresenta tutta la funzione','Ponendola sempre uguale a zero','Eliminandola dall’equazione']),equationToLatex(original),equationToLatex(original),definition));
   steps.push(...prepared.steps.map(s=>({...s,title:`Funzione indicata con y · ${s.title}`,
    ...(s.equationProgressLatex?{equationProgressLatex:temporaryToFunction(s.equationProgressLatex)}:{})})));
  }
 }
 return steps;
}

/** Le frazioni con parametri richiedono prima C.E. e moltiplicazione di
 * entrambi i membri. Ogni riga ottenuta è controllata esattamente, non per
 * campionamento, contro il numeratore del parser simbolico originale. */
function prepareSymbolicDenominators(original:string,built:Exercise,domain:SolutionDomain):Step[]|null {
 if(!/parametr|sistema lineare|sistema quadratico simbolico/i.test(built.family)||/fattorizzata/i.test(built.family))return null;
 if(scanSpecialAtoms(original).length)return null;
 const environment=symbolicEnvironment(parameterTools),rows=original.split(';').map(s=>s.trim());
 let equations:ReturnType<typeof environment.equation>[],drafts:string[];
 try{
  equations=rows.map(row=>environment.equation(row));
  if(!equations.some(row=>row.restrictions.length))return null;
  drafts=rows.map(row=>{
   const [a,b]=eqParts(row),left=parse(a,draftRing),right=parse(b,draftRing);
   return `${draftMul(left.num,right.den)}=${draftMul(right.num,left.den)}`;
  });
  drafts.forEach((draft,index)=>{
   if(environment.key(environment.equation(draft).numerator)!==environment.key(equations[index].numerator))
    throw Error('La preparazione dei denominatori non coincide con il controllo simbolico esatto.');
  });
 }catch(error){
  if(error instanceof Error&&/non coincide con il controllo/i.test(error.message))throw error;
  // Mai mostrare come già svolto un caso che non siamo riusciti a guidare.
  throw Error('Non riesco ancora a preparare in sicurezza i calcoli con questi denominatori simbolici.');
 }
 const conditions=environment.unique(equations.flatMap(row=>row.restrictions));
 if(!conditions.length)return null;
 const after=equationToLatex(drafts.join(';')),before=equationToLatex(original);
 const domainLine=conditions.map(p=>`\\left(${environment.latex(p)}\\right)\\ne0`).join('\\quad\\text{e}\\quad ');
 const prefix:Step[]=[
  work(choice('Condizioni di esistenza preliminari','Prima di eliminare i denominatori, quali condizioni conservo?',
   'Ogni denominatore originale deve essere diverso da zero',['Ogni denominatore originale deve essere diverso da zero','I denominatori possono essere sempre zero','Non servono condizioni']),before,before,domainLine),
  work(choice('Elimino i denominatori con cautela','Dopo aver scritto le condizioni, come elimino i denominatori?',
   'Moltiplico entrambi i membri di ciascuna equazione per i denominatori necessari',['Moltiplico entrambi i membri di ciascuna equazione per i denominatori necessari','Cancello le lettere senza controllare','Ignoro le condizioni di esistenza']),before,before,after),
 ];
 const prepared=guidedNormalization(drafts.join(';'),built.family,guidanceTools,{forceLinear:true,imaginaryUnit:domain==='complex'});
 if(!prepared)throw Error('Non riesco ancora a mostrare in sicurezza tutti i calcoli dopo aver eliminato i denominatori.');
 return [...prefix,...prepared.steps.map(s=>({...s,title:`Dopo i denominatori · ${s.title}`}))];
}

/** Prima costruisce il percorso matematico esatto, poi premette i calcoli
 * necessari per arrivare alla forma normale, mantenendo il dominio originale. */
export function buildEquation(original:string,domain:SolutionDomain='real'):Exercise {
 if(/(?<![-=])(?:<=|>=|<|>|≤|≥)/.test(original))
  throw Error('Hai inserito una disequazione: questo strumento guida passo dopo passo equazioni e sistemi di equazioni. Per trovare i valori di confine puoi risolvere qui l’equazione associata sostituendo il verso con =.');
 return buildEquationWithDivisions(original,domain,0);
}
function buildEquationWithDivisions(original:string,domain:SolutionDomain,depth:number):Exercise {
 const built=buildEquationRaw(original,domain);
 // Se un membro contiene denominatori letterali, svolgere prima l'eventuale
 // somma numerica già scritta e proseguire dalla forma ottenuta. Altrimenti
 // il percorso fratto ripeterebbe gli stessi prodotti dopo la conferma.
 // La sostituzione è esatta e non tocca il dominio; inoltre confrontiamo le
 // soluzioni con il motore dell'equazione originale prima di riusare i passi.
 const fractions=depth<12?guidedFractionSums(original,guidanceTools):null;
 const nonPolynomial=fractions&&original.split(';').some(row=>row.split('=').some(side=>{
  try{readSimplePolynomial(side,guidanceTools);return false;}catch{return true;}
 }));
 if(fractions&&nonPolynomial){
  const after=buildEquationWithDivisions(fractions.rewritten,domain,depth+1);
  const compare=domain==='complex'?complexAnswer:numericAnswer;
  const same=(a:string,b:string)=>{
   const x=a.split(';'),y=b.split(';');return x.length===y.length&&x.every((v,i)=>compare(v,y[i])==='correct');
  };
  const sameFinite=built.answers.length>0&&built.answers.length===after.answers.length
   &&built.answers.every(value=>after.answers.some(other=>same(value,other)));
  const sameEmpty=!built.answers.length&&!after.answers.length&&!!built.note&&built.note===after.note;
  const sameDescribedSet=!built.answers.length&&!after.answers.length&&!!built.solutionLatex&&built.solutionLatex===after.solutionLatex;
  if(sameFinite||sameEmpty||sameDescribedSet){
   return {...after,original,family:built.family,answers:built.answers,answerLatex:built.answerLatex,
    steps:[...fractions.steps,...after.steps]};
  }
 }
 // In una divisione polinomiale, quoziente, prodotto e resto vengono tutti
 // richiesti allo studente. Si parte sempre dal dominio dell'espressione
 // ORIGINALE, anche se il resto diventa zero e il denominatore scompare.
 const division=depth<12?guidedPolynomialDivision(original,guidanceTools):null;
 if(division){
  const after=buildEquationWithDivisions(division.rewritten,domain,depth+1);
  const first=equationToLatex(original);
  const condition=division.conditions?work(choice('Condizioni di esistenza preliminari',
   'Quali condizioni mantengo durante la divisione?',
   'Ogni denominatore originale deve essere diverso da zero',
   ['Ogni denominatore originale deve essere diverso da zero','I denominatori possono essere zero','Non servono condizioni']),first,first,division.conditions):null;
  const compare=domain==='complex'?complexAnswer:numericAnswer;
  const excluded=after.answers.filter(value=>!value.includes(';')&&!built.answers.some(accepted=>compare(value,accepted)==='correct'));
  const finalGuide=excluded.length
   ?[{text:'Le condizioni di esistenza escludono i valori non ammessi.',latex:excluded.map(value=>`x=${equationToLatex(value)}\\quad\\text{escluso}`).join('\\qquad ')}]
   :undefined;
  return {...built,steps:[...(condition?[condition]:[]),...division.steps,...after.steps],...(finalGuide?{finalGuide}:{})};
 }
 const skipOuterForPowerSub=/sostituzione (?:radicale|di potenza)/i.test(built.family);
 const preparation=skipOuterForPowerSub?null:guidedNormalization(original,built.family,guidanceTools,{imaginaryUnit:domain==='complex'});
 const special=prepareSpecialParts(original,built,domain,preparation===null);
 const symbolic=preparation===null?prepareSymbolicDenominators(original,built,domain):null;
 const guided=preparation?.steps??symbolic??[];
 if(!guided.length&&!special.length)return built;
 let working=guided.length&&/^Equazione di primo grado(?: o degenere)?$/.test(built.family)
  ?polynomialEquation(original,domain,true):built;
 // Se l'utente ha sviluppato esplicitamente un monomio per un polinomio,
 // continua dalla forma sviluppata invece di passare senza spiegazione ai
 // fattori originali. Nei gradi maggiori preserva il solutore fattorizzato.
 if(guided.some(step=>step.kind==='polynomial'||step.kind==='monomial')&&/^Equazione già scomposta in fattori$/.test(built.family)){
  const coefficients=polynomial(original).p;
  if(trim([...coefficients]).length<=3)working=polynomialEquation(original,domain,true);
 }
 return {...working,steps:[...special,...guided,...working.steps]};
}
function buildEquationRaw(original:string,domain:SolutionDomain='real'):Exercise {
 // Il punto e virgola esplicita un sistema: non confondere i suoi due segni =
 // con l'equazione singola, né far passare le incognite nel parser parametrico.
 if(original.includes(';')){
  const isComplexCoefficient=/i/i.test(normalise(original));
  if(isComplexCoefficient&&domain!=='complex')throw Error('Il sistema contiene i: scegli COMPLESSI (ℂ).');
  // Mantengo i percorsi esistenti con coppie esplicite; il nuovo percorso
  // interviene solo sulle forme che quelli precedenti non sanno trattare.
  if(original.split(';').length===2){
   try{return isComplexCoefficient?solveGaussianSystem(original,systemTools):solveQuadraticSystem(original,domain,systemTools);}
   catch(previous){
    if(isComplexCoefficient)throw previous; // non interpretare i come parametro reale
    if(!(previous instanceof Error)||!/nei sistemi|denominator|grado|potenze|lettera|supportat|esponente/i.test(previous.message))throw previous;
    try{return solveExtendedSystem(original,domain,parameterTools);}
    catch(extended){
     if(!(extended instanceof Error)||!/grado totale rispetto alle incognite non può superare 2/i.test(extended.message))throw extended;
     return solveTriangularSystem(original,domain,parameterTools,buildEquation);
    }
   }
  }
  if(isComplexCoefficient)throw Error('Con più di due equazioni, i coefficienti complessi non sono ancora supportati.');
  try { return solveExtendedSystem(original,domain,parameterTools); }
  catch (error) {
   if (!(error instanceof Error) || !/grado totale rispetto alle incognite non può superare 2|sistemi non lineari con parametri sono supportati solo/i.test(error.message)) throw error;
   return solveThreeVariableSystem(original,domain,parameterTools,buildEquation);
  }
 }
 eqParts(original);const normalized=normalise(original);
 const solveParametricNonlinear=():Exercise=>{
  try{return solveNonlinearParametric(original,domain,parameterTools);}
  catch(previous){
   // Il prodotto si prova solo per una forma fuori copertura o con
   // sostituzione x^k non disponibile nei complessi: non mascherare errori.
   if(!(previous instanceof Error)||!/non è ancora riconducibile|Grado superiore a 8|disponibili per ora solo nei reali/i.test(previous.message))throw previous;
   return solveFactoredParametric(original,domain,parameterTools);
  }
 };
 if(domain==='complex'){
  const binomial=solveComplexBinomial(original,parameterTools);
  if(binomial)return binomial;
 }
 if(domain==='complex'&&hasParameters(original,normalise))return solveParametricNonlinear();
 if(domain==='complex'){
  // In ℂ non riutilizzare i percorsi reali per gradi superiori: potrebbero
  // restituire solo una parte delle radici. Il rifiuto è preferibile.
  let result:ReturnType<typeof polynomial>;
  try{result=polynomial(original);}catch{throw Error('Nei numeri complessi sono disponibili solo polinomi con coefficienti razionali fino al secondo grado.');}
  if(trim([...result.p]).length>3)throw Error('Nei numeri complessi sono disponibili solo polinomi con coefficienti razionali fino al secondo grado.');
  return polynomialEquation(original,'complex');
 }
 // Le lettere dell'utente non vanno confuse con la y usata internamente
 // come segnaposto nei percorsi di funzioni: risolvere prima la forma parametrica.
 if(hasParameters(original,normalise)){
  const functionPath=solveParametricFunction(original,parameterTools);
  if(functionPath)return functionPath;
  try{return solveParametric(original,parameterTools);}
  catch(previous){
   // Il fallback riguarda soltanto limiti dichiarati, non errori interni.
   if(!(previous instanceof Error)||!/primo grado|denominatori non possono contenere x|condizioni di esistenza contenenti x|potenza negativa|potenza zero/i.test(previous.message))throw previous;
   return solveParametricNonlinear();
  }
 }
 const composed=compositionEquation(original);if(composed)return composed;
 const isolated=isolateAffineSpecial(original);if(isolated)return isolated;
 const substitution=exponentialPolynomial(original);if(substitution)return substitution;
 const trigonometric=linearTrigonometricCombination(original);if(trigonometric)return trigonometric;
 const absolute=piecewiseAbsoluteEquation(original);if(absolute)return absolute;
 if(/(?:sin|sen|cos|tan|tg)\(/i.test(normalized))return trigonometricEquation(original);
 if(/\bln\(/i.test(normalized))return naturalLogEquation(original);
 if(/log/i.test(normalized))return logarithmEquation(original);
 if(normalized.includes('|')||normalized.includes('abs('))return absEquation(original);
 const tryAdvancedRadicals=():Exercise|null=>{
  const radTools:RadicalTools={q,add,sub,neg,mul,div,eq,zero,qText,qLatex,f,fAdd,fNeg,fMul,fDiv,fPow,fRoot,fSqrt,fEq,signField,fText,fLatex,perfectRoot,normalise,eqParts,parse,fieldRing,rationalRing,trim,pAdd,pNeg,pMul,samePolynomial,isZeroPoly,evalPoly,polyLatex,polyString,realRoots,solvedPoly,exclusionLatex,finiteResult,realSet,work,nstep,choice,branchSteps,shiftXRootIndex,rewriteVariableToT,formulaWithResultLatex,buildEquation,buildEquationRaw};
  return solveRadicalSubstitution(original,radTools)||solveFractionalSingleRadical(original,radTools)||solveTwoSquareRoots(original,radTools);
 };
 if(/root-?\d+/.test(normalized)){
  try{return indexedRootEquation(original);}
  catch(err){const adv=tryAdvancedRadicals();if(adv)return adv;throw err;}
 }
 if(normalized.includes('sqrt')){
  try{return rootEquation(original);}
  catch(err){const adv=tryAdvancedRadicals();if(adv)return adv;throw err;}
 }
 if(/\^\([+-]?\d+\/\d+\)/.test(normalized)){
  const adv=tryAdvancedRadicals();if(adv)return adv;
 }
 const exp=exponentialEquation(original);if(exp)return exp;
 const powerTools:PowerSubTools={q,add,sub,neg,mul,div,eq,zero,qText,qLatex,f,fAdd,fNeg,fMul,fDiv,fPow,fRoot,fEq,signField,fText,fLatex,perfectRoot,sameDisplayMath,eqParts,parse,fieldRing,rationalRing,trim,pAdd,pNeg,pMul,samePolynomial,isZeroPoly,evalPoly,polyLatex,realRoots,realSet,work,nstep,choice,rewriteVariableToT,formulaWithResultLatex,buildEquation,verifyRationalExprAtField};
 const hasHigherGroupedPower=/\)\s*\^\s*\(?(?:[3-9]|1[0-2])\b/.test(normalized);
 try{
  const factored=factoredEquation(original);if(factored)return factored;
  if(hasHigherGroupedPower){
   const affinePoly=solveAffinePowerFallback(original,powerTools);
   if(affinePoly)return affinePoly;
  }
  return polynomialEquation(original);
 }catch(e){
  // Ritentiamo solo se il parser razionale rileva almeno un denominatore
  // dipendente da x; altrimenti conserviamo il messaggio originario.
  let hasVariableDenominator=false;
  try{const [a,b]=eqParts(original),l=parse(a,rationalRing),r=parse(b,rationalRing);hasVariableDenominator=[...l.restrictions,...r.restrictions].some(p=>trim([...p]).length>1);}catch(extra){
   if(extra instanceof Error && /denominatore è sempre zero/.test(extra.message))throw extra;
   if(extra instanceof Error && /Esponente troppo grande per le equazioni fratte/.test(extra.message)){
    const highPowerSub=solvePowerSubstitution(original,powerTools)||solveAffinePowerFallback(original,powerTools);
    if(highPowerSub)return highPowerSub;
   }
  }
  if(hasVariableDenominator){
   const powerSub=solvePowerSubstitution(original,powerTools)||(hasHigherGroupedPower?solveAffinePowerFallback(original,powerTools):null);
   if(powerSub)return powerSub;
   try{return rationalEquation(original);}catch(problem){
    const affineRational=solveAffinePowerFallback(original,powerTools);
    if(affineRational)return affineRational;
    // Non maschero errori matematici interni o divisioni per zero. Il
    // fallback si usa solo quando il percorso elementare dichiara un limite.
    if(!(problem instanceof Error)||!/non riesco a scomporre|non riesco ancora a verificare|grado superiore|non è ancora supportat|non sono ancora supportat/i.test(problem.message))throw problem;
    return rationalEquationByIsolation(original);
   }
  }
  const affinePoly=solveAffinePowerFallback(original,powerTools);
  if(affinePoly)return affinePoly;
  // Se la scomposizione elementare non riesce, un polinomio reale a
  // coefficienti razionali può ancora essere risolto tramite intervalli
  // esatti di radici algebriche, senza inventare formule o perdere radici.
  let parsed:ReturnType<typeof polynomial>|null=null;
  try{parsed=polynomial(original);}catch{/* conserva l’errore originale */}
  if(parsed&&trim([...parsed.p]).length>3)return buildIsolatedPolynomial(original,parsed.p,polyLatex(parsed.p));
  throw e;
 }
}



/* log_b(A) con b intera >1, scritta log2(A), log10(A), ecc.
   Argomenti fino al secondo grado e potenze razionali esatte. */
function asLog(s:string):{base:Q;arg:Poly}|null {
 const n=normalise(s),m=/^log(\d*)\(/i.exec(n);if(!m)return null;
 const prefix=m[0].slice(0,-1),inside=unwrapCall(n,prefix);
 if(inside===null)throw Error('Isola il logaritmo in un membro, per esempio log2(x+1)=3.');
 if(m[1].length>3)throw Error('La base del logaritmo è troppo grande.');
 // La forma log(x) segue la convenzione scolastica in base 10; ln(x)
 // è distinta e rappresenta sempre il logaritmo naturale.
 const base=q(BigInt(m[1]||'10'));if(base.n<=1n)throw Error('La base del logaritmo deve essere maggiore di 1.');
 return {base,arg:onlyPolynomial(inside)};
}
function logarithmEquation(original:string):Exercise {
 const [a,b]=eqParts(original),left=asLog(a),right=asLog(b);
 if(!left&&!right)throw Error('Scrivi un logaritmo isolato come log2(x+1)=3.');
 const log=left||right!;let other:Poly,explicitPower:Field|undefined;
 if(left&&right&&!eq(left.base,right.base))throw Error('Per ora i logaritmi devono avere la stessa base.');
 if(!left||!right){try{explicitPower=parse(left?b:a,fieldRing);}catch{throw Error('L’altro membro deve essere un numero razionale o un logaritmo con la stessa base.');}}
 const showLog=(entry:{base:Q;arg:Poly})=>`\\log_{${qLatex(entry.base)}}(${polyLatex(entry.arg)})`;
 const initial=`${left?showLog(left):fLatex(explicitPower!)}=${right?showLog(right):fLatex(explicitPower!)}`;
 const conditions=[left,right].filter((v):v is {base:Q;arg:Poly}=>!!v).map(v=>`${polyLatex(v.arg)}>0`).join('\\quad\\text{e}\\quad ');
 const steps:Step[]=[work(choice('Condizioni di esistenza','Quale condizione deve rispettare ogni argomento del logaritmo?','Deve essere maggiore di zero',['Deve essere maggiore di zero','Deve essere uguale a zero','Può essere negativo']),initial,initial,conditions)];
 if(left&&right){other=right.arg;steps.push(work(choice('Stessa base','Se i logaritmi hanno la stessa base, quali espressioni posso uguagliare?','Gli argomenti',['Gli argomenti','Gli esponenti della x','Le condizioni di esistenza si possono ignorare']),initial,initial,`${polyLatex(left.arg)}=${polyLatex(right.arg)}`));}
 else {
  const power=explicitPower!;
  if(!zero(power.b)||power.a.n < -32n||power.a.n>32n||power.a.d>32n)throw Error('Per ora l’esponente dev’essere razionale con numeratore tra -32 e 32 e denominatore al massimo 32.');
  const baseRoot=perfectRoot(log.base,Number(power.a.d));
  if(!baseRoot)return linearLogarithm(original,log.arg,polyLatex(log.arg),initial,positiveBasePowerLatex(qLatex(log.base),power.a));
  const val=fPow(f(baseRoot),Number(power.a.n));other=[val.a];
  const powerOp=`(${qLatex(log.base)})^{${qLatex(power.a)}}`;
  steps.push(work(choice('Definizione di logaritmo','Come posso riscrivere l’uguaglianza?','L’argomento è la base elevata al numero dato',['L’argomento è la base elevata al numero dato','La base è sempre uguale a zero','I logaritmi non hanno condizioni']),initial,initial,`${polyLatex(log.arg)}=${powerOp}`));
  const fractional=power.a.d!==1n;const powerStep=nstep('Calcolo la potenza',fractional?'Per un esponente frazionario uso la radice indicata dal denominatore e poi la potenza del numeratore.':'Elevo la base al numero indicato nell’equazione.',val,fractional?'b^{m/n}=(\\sqrt[n]{b})^{m}':undefined);if(fractional)powerStep.formulaLabel='RICORDA LA POTENZA FRAZIONARIA';steps.push(work(powerStep,powerOp,powerOp,`${polyLatex(log.arg)}=${fLatex(val)}`));
 }
 const l=left?left.arg:other,r=left?other:right!.arg,p=pAdd(l,pNeg(r));
 const alreadyLinearArg=(trim([...l]).length===2&&zero(l[0])&&eq(l[1],Q1)&&trim([...r]).length<=1)
  ||(trim([...r]).length===2&&zero(r[0])&&eq(r[1],Q1)&&trim([...l]).length<=1);
 let solved:Exercise;
 try{solved=alreadyLinearArg?polynomialEquation(`${polyString(l)}=${polyString(r)}`):solvedPoly(p);}catch{
  const fallback=buildConditionalIsolatedPolynomial(original,p,polyLatex(p),[
   {polynomial:l,polynomialLatex:polyLatex(l),relation:'>'},
   {polynomial:r,polynomialLatex:polyLatex(r),relation:'>'},
  ]);
  return {...fallback,family:'Equazione logaritmica con dominio esatto',steps:[...steps,...fallback.steps]};
 }
 if(solved.note==='Tutti i numeri reali'){
  steps.push(work(choice('Conclusione','Gli argomenti risultano uguali. Quali valori mantengo?','Quelli che soddisfano le condizioni di esistenza',['Quelli che soddisfano le condizioni di esistenza','Tutti senza controlli','Nessun valore']),initial,initial,conditions));
  return {original,family:'Equazione logaritmica',steps,answers:[],answerLatex:[],solutionLatex:realSet(conditions)};
 }
 steps.push(...branchSteps(solved,'Equazione degli argomenti',alreadyLinearArg?undefined:`${polyLatex(l)}=${polyLatex(r)}`));const candidates=solved.answers.map(v=>parse(v,fieldRing)),accepted:Field[]=[];
 candidates.forEach((v,i)=>{const lv=evalPoly(l,v),rv=evalPoly(r,v);const good=signField(lv)>0&&signField(rv)>0&&fEq(lv,rv);
  const leftOp=substitutedPolyLatex(l,v),rightOp=substitutedPolyLatex(r,v),check=`${leftOp}>0\\quad\\text{e}\\quad ${rightOp}>0`;
  const decision=work(choice(`Controllo candidato ${i+1}`,`L’argomento corrispondente al candidato già trovato ${fText(v)} è positivo?`,good?'Sì, è ammesso':'No, va escluso',['Sì, è ammesso','No, va escluso']),check,check,candidateProgress(v,good));
  if(!good)decision.numericReplacement=[
   work(nstep(`Verifica candidato ${i+1} · primo argomento`,'Calcolo il primo argomento sostituendo il candidato.',lv),leftOp,leftOp,`${leftOp}=${fLatex(lv)}`),
   work(nstep(`Verifica candidato ${i+1} · secondo argomento`,'Calcolo il secondo argomento e controllo che siano positivi.',rv),rightOp,rightOp,`\\begin{gathered}${rightOp}=${fLatex(rv)}\\\\${candidateProgress(v,false)}\\end{gathered}`),
  ];
  steps.push(decision);
  if(good){steps.push(work(nstep(`Verifica ${i+1} · primo argomento`,'Sostituisco il candidato e calcolo il primo argomento o la potenza equivalente.',lv),leftOp,leftOp,`${fLatex(lv)}=${rightOp}`));steps.push(work(nstep(`Verifica ${i+1} · secondo argomento`,'Calcolo l’altro argomento o la potenza equivalente e confronto.',rv),rightOp,rightOp,`${fLatex(lv)}=${fLatex(rv)}`));accepted.push(v);}
 });return finiteResult(original,'Equazione logaritmica',steps,accepted);
}



/* Il logaritmo naturale usa base e. Con due ln, o ln(A)=0, la
 * trasformazione sugli argomenti coincide esattamente con ogni base valida. */
function naturalLogEquation(original:string):Exercise {
 const [a,b]=eqParts(original),left=unwrapCall(a,'ln'),right=unwrapCall(b,'ln');
 if(left===null&&right===null)throw Error('Isola il logaritmo naturale, per esempio ln(x)=1.');
 const fixLn=(tex:string)=>tex.replace(/\\log_\{2\}/g,'\\ln').replace(/\(2\)\^\{0\}/g,'\\mathrm{e}^{0}');
 const rewrite=(exercise:Exercise):Exercise=>({
  ...exercise,original,family:'Equazione con logaritmo naturale',
  steps:exercise.steps.map(s=>({...s,...(s.formula?{formula:fixLn(s.formula)}:{}),...(s.operationLatex?{operationLatex:fixLn(s.operationLatex)}:{}),...(s.solvedLeftLatex?{solvedLeftLatex:fixLn(s.solvedLeftLatex)}:{}),...(s.progressLatex?{progressLatex:fixLn(s.progressLatex)}:{})})),
 });
 if(left!==null&&right!==null)return rewrite(logarithmEquation(`log2(${left})=log2(${right})`));
 const arg=onlyPolynomial(left!==null?left:right!),other=left!==null?b:a;
 let value:Field;try{value=parse(other,fieldRing);}catch{throw Error('L’altro membro del logaritmo deve essere un numero razionale.');}
 if(!zero(value.b)||abs(value.a.n)>32n||value.a.d>32n)throw Error('Il termine del logaritmo naturale deve essere un razionale entro i limiti di verifica.');
 if(zero(value.a))return rewrite(logarithmEquation(`log2(${polyString(arg)})=0`));
 const shown=`\\ln(${polyLatex(arg)})`,initial=left!==null?`${shown}=${qLatex(value.a)}`:`${qLatex(value.a)}=${shown}`;
 return linearLogarithm(original,arg,polyLatex(arg),initial,positiveBasePowerLatex('\\mathrm{e}',value.a));
}

/* Trigonometriche elementari in radianti: funzione isolata sin/cos/tan
   di un argomento affine e secondo membro −1, 0 o 1. Niente gradi. */
type TrigKind='sin'|'cos'|'tan';
function asTrig(side:string):{kind:TrigKind;arg:Poly}|null {
 const n=normalise(side),m=/^(sin|sen|cos|tan|tg)\(/i.exec(n);if(!m)return null;
 const name=m[1],inside=unwrapCall(n,name);if(inside===null)throw Error('Isola la funzione trigonometrica in un membro, per esempio sin(x)=0.');
 const alias=name.toLowerCase(),kind:TrigKind=alias==='sen'?'sin':alias==='tg'?'tan':alias as TrigKind;return {kind,arg:onlyLinear(inside)};
}
function trigSolutionsLatex(constant:Q,anchor:Q,period:Q):string {
 const parts:string[]=[];
 function part(c:Q,symbol:string){if(zero(c))return;const mag=q(abs(c.n),c.d),coefficient=symbol&&eq(mag,Q1)?'':qLatex(mag);parts.push(`${c.n<0n?'-':parts.length?'+':''}${coefficient}${symbol}`);}
 part(constant,'');part(anchor,'\\pi');part(period,'k\\pi');
 return `x=${parts.join('')||'0'},\\qquad k\\in\\mathbb{Z}`;
}
function trigonometricEquation(original:string):Exercise {
 const [a,b]=eqParts(original),left=asTrig(a),right=asTrig(b);
 if((!left&&!right)||(!!left&&!!right))throw Error('È supportata una sola funzione trigonometrica isolata, per esempio sin(x)=0.');
 const tr=left||right!,other=left?b:a;let val:Field;
 try{val=parse(other,fieldRing);}catch{throw Error('L’altro membro deve essere un numero razionale o un radicale quadratico verificabile.');}
 const coeff=tr.arg[1]||Q0,shift=tr.arg[0]||Q0;if(zero(coeff))throw Error('L’argomento deve contenere la x con coefficiente diverso da zero.');
 if(!zero(val.b)||val.a.d!==1n||abs(val.a.n)>1n){
  // Il confronto con ±1 è esatto anche per un radicale quadratico;
  // mai classificare l'esistenza con un arrotondamento numerico.
  const inRange=tr.kind==='tan'||(signField(fAdd(val,fNeg(f(Q1))))<=0&&signField(fAdd(val,f(Q1)))>=0);
  return trigonometricByInverse(original,tr.kind,coeff,shift,fLatex(val),inRange,polyLatex(tr.arg));
 }
 const value=Number(val.a.n);let angle:Q,period:Q;
 if(tr.kind==='sin'){angle=value===1?q(1,2):value===-1?q(-1,2):Q0;period=value===0?Q1:q(2);}
 else if(tr.kind==='cos'){angle=value===1?Q0:value===-1?Q1:q(1,2);period=value===0?Q1:q(2);}
 else {angle=value===1?q(1,4):value===-1?q(-1,4):Q0;period=Q1;}
 const angleChoice=zero(angle)?'0':eq(angle,Q1)?'π':eq(angle,q(1,2))?'π/2':eq(angle,q(-1,2))?'−π/2':eq(angle,q(1,4))?'π/4':'−π/4';
 const periodChoice=eq(period,Q1)?'π':'2π';const steps:Step[]=[];
 const trigLine=`\\${tr.kind}(${polyLatex(tr.arg)})=${qLatex(val.a)}`,argLine=`\\theta=${polyLatex(tr.arg)}`;
 const angleLine=zero(angle)?'0':`${qLatex(angle)}\\pi`,periodLine=`${qLatex(period)}k\\pi`;
 if(tr.kind==='tan')steps.push(work(choice('Condizione di esistenza','Quando la tangente è definita?','Quando il coseno dell’argomento è diverso da zero',['Quando il coseno dell’argomento è diverso da zero','Per ogni valore dell’argomento','Solo quando il coseno è zero']),trigLine,trigLine,`\\cos(${polyLatex(tr.arg)})\\ne0`));
 const argGuide=`${argLine}\\quad\\left(a=${qLatex(coeff)},\\; b=${qLatex(shift)}\\right)`;
 const anglePrompt=value===0&&tr.kind==='cos'?'In radianti, quale angolo positivo più vicino a zero soddisfa l’uguaglianza?':value===0?'In radianti, quale angolo più vicino a zero soddisfa l’uguaglianza?':'In radianti, quale angolo tra quelli proposti soddisfa l’uguaglianza?';
 const refAngleStep=work(choice('Un angolo di riferimento',anglePrompt,angleChoice,['0','π/2','−π/2','π','π/4','−π/4']),trigLine,trigLine,`\\theta_{0}=${angleLine}`);
 refAngleStep.guideBefore=[{text:'Osservo i coefficienti dell’argomento della funzione.',latex:argGuide}];
 steps.push(refAngleStep);
 const constant=div(neg(shift),coeff),anchor=div(angle,coeff),rawPeriod=div(period,coeff),positivePeriod=q(abs(rawPeriod.n),rawPeriod.d);
 const complete=trigSolutionsLatex(constant,anchor,positivePeriod);
 const unitCoeff=abs(coeff.n)===coeff.d;
 const periodStepProgress=unitCoeff&&zero(shift)?`\\begin{gathered}\\theta=${angleLine}+${periodLine},\\quad k\\in\\mathbb{Z}\\\\${complete}\\end{gathered}`:`\\theta=${angleLine}+${periodLine},\\quad k\\in\\mathbb{Z}`;
 steps.push(work(choice('Periodicità','Con quale periodo si ripetono tutte le soluzioni per questo caso? ',periodChoice,['π','2π']),trigLine,trigLine,periodStepProgress));
 const formula='x=\\frac{\\theta_{0}+kT-b}{a}';
 const absCoeff=q(abs(coeff.n),coeff.d);
 const constantOp=`\\dfrac{-(${qLatex(shift)})}{${qLatex(coeff)}}`,anchorOp=`\\dfrac{${qLatex(angle)}}{${qLatex(coeff)}}`,periodOp=`\\dfrac{${qLatex(period)}}{${qLatex(absCoeff)}}`;
 const progress1=`x=${qLatex(constant)}+\\dfrac{${angleLine}+${periodLine}}{${qLatex(coeff)}}`;
 const progress2=unitCoeff?complete:`x=${qLatex(constant)}+(${qLatex(anchor)})\\pi+\\dfrac{${qLatex(period)}}{${qLatex(coeff)}}k\\pi`;
 steps.push(work(nstep('Termine senza π','Isolo la x: qual è il termine numerico senza π?',constant,formula),constantOp,constantOp,progress1));
 steps.push(work(nstep('Coefficiente di π','Qual è il coefficiente di π senza k? Scrivo zero se è assente.',anchor,formula),anchorOp,anchorOp,progress2));
 if(!unitCoeff)steps.push(work(nstep('Coefficiente di kπ','Qual è il coefficiente positivo di kπ? Se necessario, cambio il segno di k, che rappresenta qualsiasi intero.',positivePeriod,formula),periodOp,periodOp,complete));
 const verificationChoice=work(choice('Verifica','Come posso fare un primo controllo della famiglia di soluzioni?','Sostituisco un valore intero di k nell’equazione iniziale',['Sostituisco un valore intero di k nell’equazione iniziale','Controllo solo il termine noto','Non serve verificare']),complete,complete,complete);
 // Controllo numerico esplicito del rappresentante k=0. La periodicità già
 // determinata giustifica gli altri valori: il controllo di uno non è una
 // dimostrazione separata dell'intera famiglia.
 const constantCheck=add(mul(coeff,constant),shift),angleCheck=mul(coeff,anchor);
 if(!zero(constantCheck)||!eq(angleCheck,angle))throw Error('Verifica trigonometrica non coerente.');
 const verifyConstantOp=`(${qLatex(coeff)})\\cdot(${qLatex(constant)})+(${qLatex(shift)})`;
 const verifyAngleOp=`(${qLatex(coeff)})\\cdot(${qLatex(anchor)})`;
 const trigOp=`\\${tr.kind}\\left(${angleLine}\\right)`;
 verificationChoice.numericReplacement=[
  work(nstep('Verifica · termine senza π','Pongo k=0: calcolo la parte senza π dell’argomento.',constantCheck),verifyConstantOp,verifyConstantOp,`${verifyConstantOp}=${qLatex(constantCheck)}`),
  work(nstep('Verifica · coefficiente di π','Calcolo il coefficiente di π nell’argomento.',angleCheck),verifyAngleOp,verifyAngleOp,`${verifyAngleOp}=${qLatex(angleCheck)}`),
  work(nstep('Verifica · valore della funzione','Calcolo il valore della funzione per l’angolo di riferimento.',val.a),trigOp,trigOp,`${trigOp}=${qLatex(val.a)}`),
 ];
 verificationChoice.numericReplacement[0].guideBefore=[{text:'Controllo il rappresentante k=0. La periodicità già trovata descrive gli altri valori.'}];
 steps.push(verificationChoice);
 return {original,family:'Equazione trigonometrica elementare (radianti)',steps,answers:[],answerLatex:[],solutionLatex:trigSolutionsLatex(constant,anchor,positivePeriod)};
}

export type { ComplexField, Poly, RationalExpression, Ring };
export {
 Q0, Q1, abs, gcd, eq, zero, normalise, eqParts,
 f, clean, fAdd, fNeg, fMul, fDiv, fPow, fRoot, fSqrt, fEq, signField, fText, fLatex, fieldRing,
 perfectRoot, canonicalPositiveRoot,
 complex, cAdd, cNeg, cMul, cDiv, cPow, cRoot, cEq, cText, cLatex, complexRing,
 trim, pAdd, pNeg, pMul, pRing, rationalRing, samePolynomial, isZeroPoly, evalPoly,
 polyLatex, polyString, polyInSymbolLatex, solvedPoly, realRoots, uniqueRoots,
 divideByLinear, rationalRoot, numericRootTrials,
 formulaWithResultLatex, sameDisplayMath, unicodeSubscript, unicodeSuperscript,
 rewriteVariableToT, work, nstep, choice,
};

