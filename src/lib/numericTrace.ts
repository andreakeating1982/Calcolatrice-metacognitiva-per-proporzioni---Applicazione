/* Segmentazione deterministica di un'espressione numerica già prodotta dal
 * motore. Ogni nodo è verificato con lo stesso campo esatto: nessun eval,
 * arrotondamento o testo prodotto dall'IA. */
import { calculateComplexNumber, calculateNumber, complexAnswer, numericAnswer, parse, qText, type Q, type Step } from './equazioni';
import { equationToLatex } from './equationNotationLatex';
import {FRACTION_PROMPT,FRACTION_RESULT_TOKEN,fractionOperationManyLatex,type WrittenFraction} from './guidedFractionSums';

type Node={value:string;op?:string;family?:'sum'|'product'|'neg'|'power'|'root';children?:Node[];format?:(children:string[])=>string;
 literalFraction?:WrittenFraction;fractionTerms?:WrittenFraction[]};
export function latexMathToPlain(input:string):string {
  let pos=0;
  const group=():string=>{
    if(input[pos]!=='{')throw Error('Gruppo LaTeX mancante');pos++;
    let out='';while(pos<input.length&&input[pos]!=='}')out+=item();
    if(input[pos]!=='}')throw Error('Gruppo LaTeX incompleto');pos++;return out;
  };
  const item=():string=>{
    if(input.startsWith('\\left',pos)){pos+=5;return '';}
    if(input.startsWith('\\right',pos)){pos+=6;return '';}
    if(input.startsWith('\\cdot',pos)){pos+=5;return '*';}
    if(input.startsWith('\\times',pos)){pos+=6;return '*';}
    if(input.startsWith('\\div',pos)){pos+=4;return '/';}
    if(input.startsWith('\\mathrm{i}',pos)){pos+='\\mathrm{i}'.length;return 'i';}
    const frac=input.startsWith('\\dfrac',pos)?'\\dfrac':input.startsWith('\\frac',pos)?'\\frac':'';
    if(frac){pos+=frac.length;const a=group(),b=group();return `((${a})/(${b}))`;}
    if(input.startsWith('\\sqrt',pos)){
      pos+=5;let index='2';
      if(input[pos]==='['){pos++;const end=input.indexOf(']',pos);if(end<0)throw Error('Indice mancante');index=input.slice(pos,end);pos=end+1;}
      const a=group();return `${index==='2'?'sqrt':`root${index}`}(${a})`;
    }
    if(input[pos]==='{')return `(${group()})`;
    if(input[pos]==='\\')throw Error('Comando non numerico');
    return input[pos++];
  };
  let out='';while(pos<input.length)out+=item();
  if(/[=|]|(?<![a-zA-Z])[xyzt](?![a-zA-Z])/i.test(out))throw Error('Non è una singola espressione numerica');
  return out;
}

function trace(expression:string,complex:boolean):Node[]{
  const calc=complex?calculateComplexNumber:calculateNumber;
  const lit=(value:string):Node=>({value});
  const binary=(operator:string,a:Node,b:Node):Node=>({value:calc(`(${a.value})${operator}(${b.value})`),op:`(${a.value})${operator}(${b.value})`,family:operator==='+'?'sum':'product',children:[a,b],format:parts=>`(${parts[0]})${operator}(${parts[1]})`});
  const numericInt=(n:Node)=>!n.op&&/^-?\d+$/.test(n.value);
  const is=(n:Node,value:string)=>!n.op&&n.value===value;
  const opposite=(a:Node):Node=>{
    const value=calc(`-(${a.value})`),fraction=a.literalFraction?{...a.literalFraction,n:-a.literalFraction.n}:undefined;
    const terms=a.fractionTerms?.map(item=>({...item,n:-item.n}));
    return !a.op?{...lit(value),...(fraction?{literalFraction:fraction}:{})}:
     {value,op:`-(${a.value})`,family:'neg',children:[a],format:parts=>`-(${parts[0]})`,...(fraction?{literalFraction:fraction}:{}),...(terms?{fractionTerms:terms}:{})};
  };
  const fraction=(node:Node):WrittenFraction|null=>{
    if(node.literalFraction)return node.literalFraction;
    if(node.op)return null;
    const match=/^([+-]?\d+)(?:\/(\d+))?$/.exec(node.value);if(!match)return null;
    const n=BigInt(match[1]),d=BigInt(match[2]||'1');return {n,d,key:'',fractional:d>1n};
  };
  const sum=(a:Node,b:Node):Node=>{
    if(is(a,'0'))return b;if(is(b,'0'))return a;
    const result=binary('+',a,b);
    const terms=(node:Node):WrittenFraction[]|null=>{
      if(node.fractionTerms)return node.fractionTerms;
      const item=fraction(node);return item?[item]:null;
    };
    const left=terms(a),right=terms(b),all=left&&right?[...left,...right]:null;
    if(all&&all.some(item=>item.d>1n)){
      try {fractionOperationManyLatex(all);result.fractionTerms=all;}catch{/* Non raggruppo se il m.c.m. non è verificabile. */}
    }
    return result;
  };
  const gcd=(a:bigint,b:bigint):bigint=>{a=a<0n?-a:a;b=b<0n?-b:b;while(b){const t=a%b;a=b;b=t;}return a;};
  const ring={
    num:(v:Q)=>lit(qText(v)),variable:():Node=>{throw Error('Lettera incognita');},
    symbol:(name:string):Node=>{if(complex&&name==='i')return lit('i');throw Error('Lettera incognita');},
    add:sum,
    neg:opposite,
    mul:(a:Node,b:Node)=>is(a,'0')||is(b,'0')?lit('0'):is(a,'1')?b:is(b,'1')?a:is(a,'-1')?opposite(b):is(b,'-1')?opposite(a):binary('*',a,b),
    div:(a:Node,b:Node):Node=>{
      if(is(b,'1'))return a;
      if(is(b,'-1'))return opposite(a);
      const result=binary('/',a,b);
      if(numericInt(a)&&numericInt(b)&&BigInt(b.value)!==0n){
        let numerator=BigInt(a.value),denominator=BigInt(b.value);
        if(denominator<0n){numerator=-numerator;denominator=-denominator;}
        const literalFraction={n:numerator,d:denominator,key:'',fractional:denominator>1n};
        // 2/4 rimane un dato scritto se partecipa a una somma di frazioni,
        // ma continua a essere un calcolo autonomo quando è da sola.
        if(gcd(numerator,denominator)===1n)return {...lit(result.value),literalFraction};
        return {...result,literalFraction};
      }
      return result;
    },
    pow:(a:Node,n:number):Node=>n===1?a:!a.op&&(is(a,'1')||is(a,'-1')||(is(a,'0')&&n>0))?lit(calc(`(${a.value})^(${n})`)):
      ({value:calc(`(${a.value})^(${n})`),op:`(${a.value})^(${n})`,family:'power',children:[a],format:parts=>`(${parts[0]})^(${n})`}),
    root:(a:Node,n:number):Node=>{
      const expression=`${n===2?'sqrt':`root${n}`}(${a.value})`,value=calc(expression);
      // Una radice già esatta e irriducibile è un dato, non un calcolo da ricopiare.
      return !a.op&&value.replace(/\s+/g,'')===expression.replace(/\s+/g,'')?lit(value):
        {value,op:expression,family:'root',children:[a],format:parts=>`${n===2?'sqrt':`root${n}`}(${parts[0]})`};
    },
  };
  const root=parse(expression,ring),nodes:Node[]=[];
  // Il solo cambio di segno non diventa un box: è parte dell'operazione
  // circostante e viene applicato automaticamente dopo il calcolo utile.
  const isNoopAfterChildren=(node:Node):boolean=>{
    if(!node.op)return true;
    if(node.children?.length===1&&node.op.startsWith('-('))return true;
    if(node.children?.length===2&&!node.fractionTerms){
      const [c0,c1]=node.children;
      // Un valore intermedio non è noto solo perché il motore lo ha già
      // calcolato: deve essere un dato o un box precedente confermabile.
      // Altrimenti, in -2-3+5-3, lo zero intermedio farebbe sparire il
      // conto intero prima che l'alunno lo abbia mai svolto.
      const known=(child:Node):boolean=>!child.op||nodes.includes(child)
        ||(child.family==='neg'&&!!child.children?.[0]&&known(child.children[0]));
      if(node.op.includes(')+(')&&((c0.value==='0'&&known(c0))||(c1.value==='0'&&known(c1))))return true;
      if(node.op.includes(')*(')&&((c0.value==='1'&&known(c0))||(c1.value==='1'&&known(c1))))return true;
      if(node.op.includes(')/(')&&c1.value==='1'&&known(c1))return true;
    }
    return false;
  };
  const visit=(node:Node)=>{
    if(!node.op)return;
    // Un intero gruppo di frazioni già scritte si calcola insieme, senza
    // ridurre prima un singolo addendo né anticipare somme parziali.
    if(node.fractionTerms){nodes.push(node);return;}
    const grouped=node.family==='sum'||node.family==='product'?node.family:undefined;
    const visitChild=(child:Node)=>{
      // Stessa precedenza: raggruppo l'intero sottoalbero mantenendo tutte le
      // parentesi; operazioni di precedenza diversa restano box precedenti.
      if(grouped&&child.family===grouped&&!child.fractionTerms&&child.op){
        for(const nested of child.children||[])visitChild(nested);
      }else if(grouped==='sum'&&child.family==='neg'&&!child.fractionTerms&&child.children?.[0]?.family==='sum'){
        // Anche un'intera somma preceduta da meno rimane nello stesso box:
        // la parentesi viene conservata, non si cambia l'ordine dei segni.
        for(const nested of child.children[0].children||[])visitChild(nested);
      }else visit(child);
    };
    for(const child of node.children||[])visitChild(child);
    if(!isNoopAfterChildren(node))nodes.push(node);
  };
  visit(root);return nodes;
}

/** Solo quando il parser dimostra che non resta alcuna operazione utile.
 * Non viene applicato a formule simboliche, monomi o polinomi. */
export function isTrivialNumericStep(step:Step):boolean {
  if(step.kind!=='number'&&step.kind!=='complex')return false;
  if(!step.operationLatex||step.formulaLabel==='FORMULA DI RIFERIMENTO')return false;
  try {
    const expression=latexMathToPlain(step.operationLatex);
    const nodes=trace(expression,step.kind==='complex');
    const calculate=step.kind==='complex'?calculateComplexNumber:calculateNumber;
    const check=step.kind==='complex'?complexAnswer:numericAnswer;
    return nodes.length===0&&check(calculate(expression),step.expected)==='correct';
  }catch{return false;}
}

/** Se non è possibile dimostrare che la riga è numerica ed equivalente alla
 * risposta, lascia il passo originale: mai indovinare una trasformazione. */
export function segmentNumericStep(step:Step):Step[] {
  if(step.kind==='choice'||step.kind==='monomial'||step.kind==='polynomial'||!step.operationLatex)return [step];
  try {
    const plain=latexMathToPlain(step.operationLatex),nodes=trace(plain,step.kind==='complex');
    if(!nodes.length||nodes.length>60||(nodes.length===1&&!nodes[0].fractionTerms))return [step];
    const last=nodes[nodes.length-1],verify=step.kind==='complex'?complexAnswer:numericAnswer;
    if(verify(last.value,step.expected)!=='correct')return [step];
    const solved=new Set<Node>();
    const partial=(node:Node,marked?:Node,marker=''):string=>{
      if(node===marked)return marker;
      if(!node.op||solved.has(node))return node.value;
      if(node.children?.length===1&&node.op.startsWith('-(')&&(!node.children[0].op||solved.has(node.children[0])))return node.value;
      return node.format?.((node.children||[]).map(child=>partial(child,marked,marker)))||node.op;
    };
    return nodes.map((node,index)=>{
      // Ricostruisco il gruppo prima di segnarlo risolto: tutti i fattori o
      // addendi ancora da svolgere restano visibili nel medesimo box.
      const operation=node.fractionTerms?fractionOperationManyLatex(node.fractionTerms):equationToLatex(partial(node));
      solved.add(node);
      const partialLatex=equationToLatex(partial(last));
      const calculationProgressLatex=step.calculationTemplateLatex?.replace('@@CALCOLO@@',partialLatex)||partialLatex;
      let fractionProgressTemplateLatex:string|undefined;
      if(node.fractionTerms){
        const marker='984783495792483959627491';
        const marked=equationToLatex(partial(last,node,marker)).replace(marker,FRACTION_RESULT_TOKEN);
        const calculation=step.calculationTemplateLatex?.replace('@@CALCOLO@@',marked)||marked;
        fractionProgressTemplateLatex=step.equationCalculationTemplateLatex?.replace('@@CALCOLO@@',marked)
         ||(!step.equationProgressLatex?calculation:undefined);
      }
      // Nelle verifiche il risultato del membro va reinserito nell'intera
      // uguaglianza, lasciando l'altro membro ancora da calcolare.
      let equationProgressLatex=step.equationCalculationTemplateLatex?.replace('@@CALCOLO@@',partialLatex);
      const progress=step.progressLatex||'';
      if(!equationProgressLatex&&/verifica/i.test(step.title)&&!progress.includes('\\begin')&&(progress.match(/=/g)||[]).length===1){
        const [left,right]=progress.split('=');
        equationProgressLatex=/secondo membro/i.test(step.title)?`${left}=${partialLatex}`:`${partialLatex}=${right}`;
      }
      if(index===nodes.length-1){
        if(step.equationCalculationTemplateLatex&&step.equationProgressLatex)equationProgressLatex=step.equationProgressLatex;
        const left=step.solvedLeftLatex===step.operationLatex?operation:(step.solvedLeftLatex||operation);
        return {...step,operationLatex:operation,solvedLeftLatex:node.fractionTerms?operation:left,guideBefore:index===0?step.guideBefore:undefined,calculationProgressLatex,
          ...(node.fractionTerms?{prompt:`${FRACTION_PROMPT} La semplificazione è facoltativa.`,fractionSum:true,noSegment:true,
           ...(fractionProgressTemplateLatex?{fractionProgressTemplateLatex}:{})}:{}),
          ...(equationProgressLatex?{equationProgressLatex}:{})};
      }
      return {title:`${step.title} · calcolo ${index+1}`,prompt:node.fractionTerms?`${FRACTION_PROMPT} La semplificazione è facoltativa.`:'Svolgo il conto indicato rispettando le parentesi e scrivo il risultato.',
        expected:node.value,kind:step.kind,operationLatex:operation,solvedLeftLatex:operation,
        ...(node.fractionTerms?{fractionSum:true,noSegment:true,...(fractionProgressTemplateLatex?{fractionProgressTemplateLatex}:{})}:{}),
        progressLatex:`${operation}=${equationToLatex(node.value)}`,calculationProgressLatex,
        ...(step.calculationTemplateLatex?{calculationTemplateLatex:step.calculationTemplateLatex}:{}),
        ...(equationProgressLatex?{equationProgressLatex}:{}),
        ...(index===0&&step.guideBefore?.length?{guideBefore:step.guideBefore}:{})};
    });
  } catch {return [step];}
}

