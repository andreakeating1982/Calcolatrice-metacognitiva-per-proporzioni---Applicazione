/* Eliminazione esatta per due coniche con coefficienti gaussiani Q(i).
 * Non si divisione mai per un polinomio che può annullarsi: il ramo L=0
 * viene descritto separatamente. I risultati simbolici contengono tutti i
 * valori t che annullano il risultante, non una selezione approssimata. */
import type {Exercise,Field,Step} from './equazioni';
type Complex={re:Field;im:Field};type Bi=Complex[];type Poly=Complex[];
type Tools={cAdd(a:Complex,b:Complex):Complex;cNeg(a:Complex):Complex;cMul(a:Complex,b:Complex):Complex;
 cEq(a:Complex,b:Complex):boolean;cLatex(a:Complex):string;cText(a:Complex):string};
type Environment={zero:Complex;one:Complex;iszero(v:Complex):boolean;guard(v:Complex):Complex};

type Ops=ReturnType<typeof ops>;
function ops(t:Tools,e:Environment){
 const trim=(p:Poly)=>{const a=p.slice();while(a.length>1&&e.iszero(a.at(-1)!))a.pop();return a;};
 const iszero=(p:Poly)=>{const v=trim(p);return v.length===1&&e.iszero(v[0]);};
 const add=(p:Poly,q:Poly)=>trim(Array.from({length:Math.max(p.length,q.length)},(_,i)=>e.guard(t.cAdd(p[i]||e.zero,q[i]||e.zero))));
 const neg=(p:Poly)=>p.map(v=>t.cNeg(v));
 const sub=(p:Poly,q:Poly)=>add(p,neg(q));
 const scale=(p:Poly,n:Complex)=>trim(p.map(v=>e.guard(t.cMul(v,n))));
 const mul=(p:Poly,q:Poly)=>{
  if(iszero(p)||iszero(q))return [e.zero];
  if(p.length+q.length>7)throw Error('Il risultante supera il grado verificabile.');
  const out=Array.from({length:p.length+q.length-1},()=>e.zero);
  p.forEach((v,i)=>q.forEach((w,j)=>{out[i+j]=e.guard(t.cAdd(out[i+j],t.cMul(v,w)));}));
  return trim(out);
 };
 return {trim,iszero,add,neg,sub,scale,mul};
}
type Analysis={kind:'quadratic'|'linear'|'independent';f:Bi;g:Bi;a:Complex;d:Complex;
 b:Poly;c:Poly;h:Poly;j:Poly;L:Poly;K:Poly;R:Poly};
export function analyzeGeneralGaussian(input:[Bi,Bi],t:Tools,e:Environment):Analysis{
 const o=ops(t,e);let [f,g]=input;
 if(e.iszero(f[5])&&!e.iszero(g[5]))[f,g]=[g,f];
 let b=o.trim([f[2],f[4]]),c=o.trim([f[0],f[1],f[3]]);
 let h=o.trim([g[2],g[4]]),j=o.trim([g[0],g[1],g[3]]);
 if(e.iszero(f[5])&&e.iszero(g[5])&&o.iszero(b)&&!o.iszero(h)){
  [f,g]=[g,f];b=o.trim([f[2],f[4]]);c=o.trim([f[0],f[1],f[3]]);
  h=o.trim([g[2],g[4]]);j=o.trim([g[0],g[1],g[3]]);
 }
 const a=f[5],d=g[5];
 if(!e.iszero(a)){
  const L=o.sub(o.scale(h,a),o.scale(b,d)),K=o.sub(o.scale(j,a),o.scale(c,d));
  const R=o.add(o.sub(o.scale(o.mul(K,K),a),o.mul(o.mul(b,K),L)),o.mul(c,o.mul(L,L)));
  return {kind:'quadratic',f,g,a,d,b,c,h,j,L,K,R};
 }
 if(o.iszero(b)&&o.iszero(h))return {kind:'independent',f,g,a,d,b,c,h,j,L:[e.zero],K:[e.zero],R:[e.zero]};
 const R=o.sub(o.mul(b,j),o.mul(h,c));
 return {kind:'linear',f,g,a,d,b,c,h,j,L:b,K:c,R};
}
function tex(p:Poly,variable:string,t:Tools,e:Environment,o:Ops):string{
 const terms:string[]=[];
 for(let k=o.trim(p).length-1;k>=0;k--){const q=p[k];if(e.iszero(q))continue;
  const v=k===0?'':variable+(k===1?'':`^{${k}}`),coefficient=v&&t.cEq(q,e.one)?'':`\\left(${t.cLatex(q)}\\right)`;
  terms.push((terms.length?'+':'')+coefficient+(coefficient&&v?'\\cdot ':'')+v);
 }
 return terms.join('')||'0';
}
function choice(title:string,prompt:string,expected:string,options:string[],operation:string,progress:string):Step{
 return {title,prompt,expected,options,kind:'choice',operationLatex:operation,solvedLeftLatex:operation,progressLatex:progress};
}
function solution(a:Analysis,t:Tools,e:Environment,o:Ops):string {
 const field='\\mathbb{C}',L=tex(a.L,'t',t,e,o),K=tex(a.K,'t',t,e,o);
 if(a.kind==='independent'){
  const c=tex(a.c,'t',t,e,o),h=tex(a.j,'t',t,e,o);
  return `\\left\\{(t,s)\\in${field}^{2}\\;\\middle|\\;${c}=0,\\quad ${h}=0\\right\\}`;
 }
 const rows:string[]=[],labels:string[]=[];
 if(!o.iszero(a.L)){
  rows.push(`S_{1}=\\left\\{\\left(t,-\\dfrac{K(t)}{L(t)}\\right)\\;\\middle|\\;\\begin{gathered}t\\in${field}\\\\R(t)=0\\\\L(t)\\ne0\\end{gathered}\\right\\}`);labels.push('S_{1}');
 }
 // Anche se alcuni insiemi sono vuoti, conservarli è più sicuro che
 // eliminare un ramo senza un MCD complesso verificato.
 if(a.kind==='quadratic'){
  const b=tex(a.b,'t',t,e,o),c=tex(a.c,'t',t,e,o),aa=t.cLatex(a.a);
  rows.push(`S_{2}=\\left\\{\\left(t,\\dfrac{-B(t)\\pm\\sqrt{D(t)}}{2\\cdot\\left(${aa}\\right)}\\right)\\;\\middle|\\;\\begin{gathered}t\\in${field}\\\\L(t)=K(t)=0\\end{gathered}\\right\\}`);labels.push('S_{2}');
  rows.push(`B(t)=${b}`);
  rows.push(`C(t)=${c}`);
  rows.push(`D(t)=B(t)^{2}-4\\cdot\\left(${aa}\\right)\\cdot C(t)`);
 }else{
  const h=tex(a.h,'t',t,e,o),j=tex(a.j,'t',t,e,o);
  rows.push(`S_{2}=\\left\\{\\left(t,-\\dfrac{H(t)}{E(t)}\\right)\\;\\middle|\\;\\begin{gathered}t\\in${field}\\\\L(t)=K(t)=0\\\\E(t)\\ne0\\end{gathered}\\right\\}`);
  rows.push(`S_{3}=\\left\\{(t,s)\\in${field}^{2}\\;\\middle|\\;\\begin{gathered}L(t)=K(t)=0\\\\E(t)=H(t)=0\\end{gathered}\\right\\}`);labels.push('S_{2}','S_{3}');
  rows.push(`E(t)=${h}`);
  rows.push(`H(t)=${j}`);
 }
 rows.push(`L(t)=${L}`);
 rows.push(`K(t)=${K}`);
 if(!o.iszero(a.L))rows.push(`R(t)=${tex(a.R,'t',t,e,o)}`);
 rows.push(`S=${labels.join('\\cup ')}`);
 return `\\begin{gathered}${rows.join('\\\\')}\\end{gathered}`;
}

export function solveGeneralGaussian(original:string,input:[Bi,Bi],initial:string,standard:string,t:Tools,e:Environment,steps:Step[]):Exercise{
 const o=ops(t,e),a=analyzeGeneralGaussian(input,t,e),family='Sistema di secondo grado con coefficienti complessi';
 if(a.kind==='independent'){
  steps.push(choice('Incognita libera','Le due equazioni non dipendono da y. Come considero y?',
   'y è libera per ogni x che soddisfa entrambe le equazioni',
   ['y è libera per ogni x che soddisfa entrambe le equazioni','Pongo sempre y uguale a zero','Ignoro la seconda equazione'],standard,standard));
  steps.push(choice('Verifica','Come controllo la famiglia di coppie?',
   'Verifico entrambe le equazioni per ogni x indicata',
   ['Verifico entrambe le equazioni per ogni x indicata','Controllo una sola equazione','Scarto i numeri complessi'],standard,standard));
  return {original,family,steps,answers:[],answerLatex:[],solutionLatex:solution(a,t,e,o)};
 }
 const L=tex(a.L,'x',t,e,o),K=tex(a.K,'x',t,e,o),R=tex(a.R,'x',t,e,o),linear=`(${L})y+(${K})=0`;
 steps.push(choice('Elimino la potenza di y',a.kind==='quadratic'?'Come elimino il termine y²?':'Come preparo l’equazione lineare in y?',
  a.kind==='quadratic'?'Moltiplico e sottraggo le equazioni con coefficienti adatti':'Individuo il coefficiente di y e il termine restante',
  a.kind==='quadratic'?['Moltiplico e sottraggo le equazioni con coefficienti adatti','Cancello una equazione','Divido per zero']:['Individuo il coefficiente di y e il termine restante','Ignoro la seconda equazione','Divido per zero'],standard,linear));
 const alwaysZero=o.iszero(a.L),eliminated=alwaysZero?`${K}=0`:`${R}=0`;
 if(alwaysZero)steps.push(choice('Coefficiente nullo','Il coefficiente di y è sempre zero. Come procedo?',
  'Non divido per zero e considero il termine restante',
  ['Non divido per zero e considero il termine restante','Divido comunque per zero','Elimino la seconda equazione'],linear,linear));
 else steps.push(choice('Distinguo i casi','Prima di dividere per il coefficiente di y, quale controllo faccio?',
  'Distinguo coefficiente diverso da zero e coefficiente uguale a zero',
  ['Distinguo coefficiente diverso da zero e coefficiente uguale a zero','Divido anche se il coefficiente è zero','Scarto il coefficiente nullo'],linear,`${L}\\ne0\\quad\\text{oppure}\\quad ${L}=0`));
 steps.push(choice('Elimino y',alwaysZero?'Quale condizione ricavo dal termine restante?':'Nel caso del coefficiente non nullo, come ricavo un’equazione nella sola x?',
  alwaysZero?'Pongo a zero il termine restante e torno alle equazioni':'Isolo y e sostituisco nell’altra equazione',
  alwaysZero?['Pongo a zero il termine restante e torno alle equazioni','Divido per zero','Elimino tutti i valori di x']:['Isolo y e sostituisco nell’altra equazione','Pongo sempre y uguale a zero','Ignoro il caso nullo'],linear,eliminated));
 steps.push(choice('Descrivo le radici','Come rappresento tutte le radici anche quando non riesco a semplificarle?',
  'Come radici esatte del polinomio, conservando i casi',
  ['Come radici esatte del polinomio, conservando i casi','Scarto le radici non semplificabili','Uso una stima come valore esatto'],eliminated,eliminated));
 // Certificato simbolico della verifica: F e G sono i due primi membri
 // normalizzati. Nel ramo regolare il risultante dimostra la sostituzione;
 // nel ramo nullo si usa la combinazione senza mai dividere per L.
 const member=(leading:Complex,b:Poly,c:Poly)=>{
  const terms:string[]=[];
  if(!e.iszero(leading))terms.push(`\\left(${t.cLatex(leading)}\\right)y^{2}`);
  if(!o.iszero(b))terms.push(`\\left(${tex(b,'x',t,e,o)}\\right)y`);
  if(!o.iszero(c))terms.push(`\\left(${tex(c,'x',t,e,o)}\\right)`);
  return terms.join('+')||'0';
 };
 const proof:string[]=[
  '\\text{F e G: primi membri portati a zero}',
  `F(x,y)=${member(a.a,a.b,a.c)}`,
  `G(x,y)=${member(a.d,a.h,a.j)}`,
  `L(x)=${L}`,
  `K(x)=${K}`,
 ];
 if(!alwaysZero)proof.push(`R(x)=${R}`);
 if(a.kind==='quadratic'){
  if(!alwaysZero)proof.push('L\\ne0:\\quad L^{2}F\\!\\left(x,-\\dfrac{K}{L}\\right)=R');
  proof.push(`\\left(${t.cLatex(a.a)}\\right)G-\\left(${t.cLatex(a.d)}\\right)F=Ly+K`);
  proof.push('L=K=0:\\quad F=0\\Rightarrow G=0');
 }else{
  proof.push('L\\ne0:\\quad F\\!\\left(x,-\\dfrac{K}{L}\\right)=0');
  proof.push('L\\ne0:\\quad L G\\!\\left(x,-\\dfrac{K}{L}\\right)=R');
  proof.push('L=K=0:\\quad F=0\\;\\text{e controllo}\\;G=0');
 }
 const verification=`\\begin{gathered}${proof.join('\\\\')}\\end{gathered}`;
 steps.push(choice('Verifica','F e G sono i primi membri portati a zero. Come controllo anche il caso in cui il coefficiente di y è zero?',
  'Controllo il ramo nullo separatamente e sostituisco nelle due equazioni',
  ['Controllo il ramo nullo separatamente e sostituisco nelle due equazioni','Divido per il coefficiente nullo','Ignoro la seconda equazione'],linear,verification));
 return {original,family,steps,answers:[],answerLatex:[],solutionLatex:solution(a,t,e,o)};
}

