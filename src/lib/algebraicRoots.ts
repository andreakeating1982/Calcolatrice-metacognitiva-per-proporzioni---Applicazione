/* Isolamento ESATTO delle radici reali di polinomi razionali con la
 * successione di Sturm. Nessuna ricerca per campionamento o tolleranza:
 * ogni intervallo aperto prodotto contiene precisamente UNA radice distinta.
 * Limiti espliciti fermano lavori troppo costosi anziché troncare i risultati. */
export type Rational = { n: bigint; d: bigint };
type Poly = Rational[];
export type RootInterval = {
  left: Rational; right: Rational;
  variationsLeft: number; variationsRight: number;
  signsLeft: number[]; signsRight: number[];
};
export type Isolation = {
  total: number; minusVariations: number; plusVariations: number;
  signsMinus: number[]; signsPlus: number[]; intervals: RootInterval[];
};
const absolute=(v:bigint)=>v<0n?-v:v;
function gcd(a:bigint,b:bigint):bigint {a=absolute(a);b=absolute(b);while(b){const r=a%b;a=b;b=r;}return a||1n;}
function check(v:bigint):bigint {if(absolute(v).toString(2).length>2048)throw Error('I coefficienti richiedono numeri troppo grandi per una verifica esatta.');return v;}
function r(n:bigint,d=1n):Rational {if(!d)throw Error('Divisione per zero.');if(d<0n){n=-n;d=-d;}const g=gcd(n,d);return {n:check(n/g),d:check(d/g)};}
const z=r(0n),one=r(1n);
const plus=(a:Rational,b:Rational)=>r(a.n*b.d+b.n*a.d,a.d*b.d);
const neg=(a:Rational)=>r(-a.n,a.d);
const minus=(a:Rational,b:Rational)=>plus(a,neg(b));
const times=(a:Rational,b:Rational)=>r(a.n*b.n,a.d*b.d);
const over=(a:Rational,b:Rational)=>r(a.n*b.d,a.d*b.n);
const cmp=(a:Rational,b:Rational)=>{const d=a.n*b.d-b.n*a.d;return d<0n?-1:d>0n?1:0;};
const sign=(a:Rational)=>a.n<0n?-1:a.n>0n?1:0;
function trim(p:Poly):Poly {const result=p.slice();while(result.length>1&&!result[result.length-1].n)result.pop();return result;}
const isZero=(p:Poly)=>trim(p).length===1&&!p[0].n;
/** Moltiplica per una costante positiva: segni e variazioni sono invariati. */
function primitive(poly:Poly):Poly {
 const p=trim(poly);if(isZero(p))return [z];let lcm=1n;
 for(const x of p)lcm=check(lcm/gcd(lcm,x.d)*x.d);
 const ints=p.map(x=>check(x.n*(lcm/x.d)));
 const common=ints.reduce((g,x)=>x?gcd(g,x):g,0n)||1n;
 return trim(ints.map(x=>r(x/common)));
}
function derivative(p:Poly):Poly {return p.length<=1?[z]:trim(p.slice(1).map((v,i)=>times(v,r(BigInt(i+1)))));}
function remainder(a:Poly,b:Poly):Poly {
 let work=trim(a);const divisor=trim(b);if(isZero(divisor))throw Error('Successione di Sturm non valida.');
 let iterations=0;
 while(!isZero(work)&&work.length>=divisor.length){
  if(++iterations>40)throw Error('Divisione polinomiale troppo complessa.');
  const shift=work.length-divisor.length,coeff=over(work[work.length-1],divisor[divisor.length-1]);
  const next=work.slice();
  for(let i=0;i<divisor.length;i++)next[i+shift]=minus(next[i+shift],times(coeff,divisor[i]));
  work=trim(next);
 }
 return work;
}
/** Divisione esatta tra polinomi razionali, con resto controllato. */
function divideExact(a:Poly,b:Poly):Poly {
 let work=trim(a),divisor=trim(b);
 if(isZero(divisor))throw Error('Divisione polinomiale per zero.');
 const out:Array<Rational>=Array.from({length:Math.max(1,work.length-divisor.length+1)},()=>z);
 let iterations=0;
 while(!isZero(work)&&work.length>=divisor.length){
  if(++iterations>40)throw Error('Divisione polinomiale troppo complessa.');
  const shift=work.length-divisor.length,coeff=over(work.at(-1)!,divisor.at(-1)!);
  out[shift]=plus(out[shift],coeff);
  for(let i=0;i<divisor.length;i++)work[i+shift]=minus(work[i+shift],times(coeff,divisor[i]));
  work=trim(work);
 }
 if(!isZero(work))throw Error('Il fattore comune non divide esattamente il polinomio.');
 return primitive(out);
}
function gcdPoly(a:Poly,b:Poly):Poly {
 let left=primitive(a),right=primitive(b),iterations=0;
 while(!isZero(right)){
  if(++iterations>40)throw Error('Calcolo del massimo comun divisore troppo complesso.');
  const rest=primitive(remainder(left,right));left=right;right=rest;
 }
 return primitive(left);
}
/** Rimuove TUTTE le molteplicità degli zeri del numeratore che violano il
 * dominio. Usa gcd/divisione razionali esatte: nessun confronto numerico.
 * La rappresentazione rimasta ha precisamente le radici ammissibili. */
export function removeForbiddenPolynomialFactors(coefficients:Rational[], restrictions:Rational[][]):{coefficients:Rational[];removed:boolean} {
 let result=primitive(coefficients),removed=false;
 if(isZero(result))throw Error('Un’identità si gestisce separatamente dalle radici isolate.');
 if(result.length>17||restrictions.some(p=>trim(p).length>17))throw Error('Per questa verifica il grado massimo dei polinomi è 16.');
 for(const raw of restrictions){
  const denominator=primitive(raw);if(isZero(denominator))throw Error('Un denominatore è sempre zero.');
  let iterations=0;
  while(result.length>1){
   if(++iterations>17)throw Error('Molteplicità del fattore non verificabile.');
   const common=gcdPoly(result,denominator);
   if(common.length===1)break;
   result=divideExact(result,common);removed=true;
  }
 }
 return {coefficients:result,removed};
}
function sturmSequence(p:Poly):Poly[] {
 const first=primitive(p),d=primitive(derivative(first));
 if(isZero(first))throw Error('Il polinomio identicamente nullo non ha radici isolate.');
 if(isZero(d))return [first];
 const seq=[first,d];
 while(true){
  const rem=remainder(seq[seq.length-2],seq[seq.length-1]);
  if(isZero(rem))break;
  seq.push(primitive(rem.map(neg)));
  if(seq.length>first.length+1)throw Error('Successione di Sturm troppo lunga.');
 }
 return seq;
}
function evaluate(p:Poly,x:Rational):Rational {let value=z;for(let i=p.length-1;i>=0;i--)value=plus(times(value,x),p[i]);return value;}
function signsAt(seq:Poly[],x:Rational):number[] {return seq.map(p=>sign(evaluate(p,x)));}
function signsInfinity(seq:Poly[],direction:-1|1):number[] {return seq.map(p=>{const v=trim(p);return sign(v[v.length-1])*(direction===-1&&(v.length-1)%2?-1:1);});}
function variations(signs:number[]):number {let changes=0,previous=0;for(const s of signs){if(!s)continue;if(previous&&s!==previous)changes++;previous=s;}return changes;}
function bound(p:Poly):bigint {
 const lead=trim(p).at(-1)!;let largest=0n;
 for(const c of p.slice(0,-1)){
  const ratio=over(c,lead),numerator=absolute(ratio.n),ceiling=(numerator+ratio.d-1n)/ratio.d;
  if(ceiling>largest)largest=ceiling;
 }
 const result=largest+2n;
 if(result>1000000n)throw Error('Le radici richiedono intervalli troppo grandi per questa verifica.');
 return result;
}
function midpointAvoidingRoots(p:Poly,left:Rational,right:Rational):Rational {
 // Al più grado(p) punti distinti possono annullare il polinomio: tra
  // questi candidati deve essercene uno non nullo, salvo limiti di calcolo.
 for(let denominator=2;denominator<=p.length+3;denominator++){
  const k=BigInt(denominator),point=over(plus(times(left,r(k-1n)),right),r(k));
  if(sign(evaluate(p,point)))return point;
 }
 throw Error('Non riesco a separare gli intervalli senza toccare una radice.');
}

/** Segno ESATTO di Q nella radice isolata di P. Il gcd rileva Q=0;
 * altrimenti si raffina l'intervallo finché Q non ha zeri al suo interno.
 * Una risposta arrotondata non decide mai il dominio. */
export function polynomialSignAtIsolatedRoot(coefficients:Rational[],condition:Rational[],initial:RootInterval):{sign:-1|0|1;interval:RootInterval} {
 const p=primitive(coefficients),q=primitive(condition);
 if(isZero(p))throw Error('Il polinomio nullo non ha una radice isolata.');
 if(isZero(q))return {sign:0,interval:initial};
 if(q.length===1)return {sign:sign(q[0]) as -1|0|1,interval:initial};
 const common=gcdPoly(p,q),pseq=sturmSequence(p),qseq=sturmSequence(q);
 let left=initial.left,right=initial.right,signsLeft=signsAt(pseq,left),signsRight=signsAt(pseq,right);
 if(variations(signsLeft)-variations(signsRight)!==1)throw Error('L’intervallo non contiene una sola radice del polinomio.');
 if(common.length>1){
  const sequence=sturmSequence(common);
  const shared=variations(signsAt(sequence,left))-variations(signsAt(sequence,right));
  if(shared===1)return {sign:0,interval:initial};
  if(shared!==0)throw Error('Il controllo delle radici comuni non è univoco.');
 }
 for(let i=0;i<512;i++){
  const leftSign=sign(evaluate(q,left)),rightSign=sign(evaluate(q,right));
  if(leftSign&&rightSign&&variations(signsAt(qseq,left))-variations(signsAt(qseq,right))===0){
   const interval={left,right,signsLeft,signsRight,variationsLeft:variations(signsLeft),variationsRight:variations(signsRight)};
   return {sign:leftSign as -1|1,interval};
  }
  const midpoint=midpointAvoidingRoots(p,left,right),middle=signsAt(pseq,midpoint);
  const leftCount=variations(signsLeft)-variations(middle),rightCount=variations(middle)-variations(signsRight);
  if(leftCount===1&&rightCount===0){right=midpoint;signsRight=middle;}
  else if(leftCount===0&&rightCount===1){left=midpoint;signsLeft=middle;}
  else throw Error('Raffinamento dell’intervallo non verificabile.');
 }
 throw Error('Non riesco a stabilire esattamente il segno sul dominio.');
}

export function isolateRealPolynomialRoots(coefficients: Rational[]): Isolation {
 const p=primitive(coefficients);
 if(p.length>17)throw Error('Il grado supera il limite 16 per l’isolamento esatto.');
 if(isZero(p))throw Error('Il polinomio nullo ha infinite soluzioni, non radici isolate.');
 const seq=sturmSequence(p),signsMinus=signsInfinity(seq,-1),signsPlus=signsInfinity(seq,1);
 const minusVariations=variations(signsMinus),plusVariations=variations(signsPlus),total=minusVariations-plusVariations;
 const b=bound(p),initialLeft=r(-b),initialRight=r(b);
 const startLeft=signsAt(seq,initialLeft),startRight=signsAt(seq,initialRight);
 if(variations(startLeft)-variations(startRight)!==total)throw Error('Controllo degli estremi di Sturm non riuscito.');
 type Pending={left:Rational;right:Rational;signsLeft:number[];signsRight:number[]};
 const todo:Pending[]=[{left:initialLeft,right:initialRight,signsLeft:startLeft,signsRight:startRight}];
 const intervals:RootInterval[]=[];let cycles=0;
 while(todo.length){
  if(++cycles>4096)throw Error('Le radici sono troppo vicine per completare la separazione con sicurezza.');
  const item=todo.pop()!,vl=variations(item.signsLeft),vr=variations(item.signsRight),count=vl-vr;
  if(count<0)throw Error('Numero di radici incoerente.');if(count===0)continue;
  if(count===1&&cmp(minus(item.right,item.left),r(1n,2n))<=0){
   intervals.push({...item,variationsLeft:vl,variationsRight:vr});continue;
  }
  const mid=midpointAvoidingRoots(p,item.left,item.right),middle=signsAt(seq,mid),vm=variations(middle);
  if(vl-vm<0||vm-vr<0||vl-vm+vm-vr!==count)throw Error('Suddivisione degli intervalli non verificabile.');
  if(vm-vr)todo.push({left:mid,right:item.right,signsLeft:middle,signsRight:item.signsRight});
  if(vl-vm)todo.push({left:item.left,right:mid,signsLeft:item.signsLeft,signsRight:middle});
 }
 intervals.sort((a,b)=>cmp(a.left,b.left));
 if(intervals.length!==total||intervals.some(i=>i.variationsLeft-i.variationsRight!==1))throw Error('La lista delle radici non è completa.');
 return {total,minusVariations,plusVariations,signsMinus,signsPlus,intervals};
}

