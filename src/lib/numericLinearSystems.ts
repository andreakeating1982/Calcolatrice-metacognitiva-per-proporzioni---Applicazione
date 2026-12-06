/* Eliminazione esatta per i sistemi lineari numerici prima rappresentati
 * soltanto con domande qualitative. Ogni elemento della riga trasformata
 * viene calcolato separatamente; la riga resta sempre intera e i coefficienti
 * non ancora confermati sono mostrati come operazioni non svolte.
 * Non si divide mai per un perno nullo né si inventano valori liberi. */
import {
  sub, mul, div, neg, q, qLatex, qText, calculateNumber,
  numericAnswer, extendedSystemCertificate, type Exercise, type Q, type Step, type StepGuidance,
} from './equazioni';
import {equationToLatex} from './equationNotationLatex';

const zero=q(0), one=q(1);
const isZero=(a:Q)=>a.n===0n;
const equal=(a:Q,b:Q)=>a.n===b.n&&a.d===b.d;
function rational(input:string):Q {
  const normalized=calculateNumber(input), match=/^([+-]?\d+)(?:\/(\d+))?$/.exec(normalized);
  if(!match)throw Error('Il coefficiente non è razionale.');
  return q(BigInt(match[1]),BigInt(match[2]||'1'));
}
function equation(row:Q[],variables:string[]):string {
  const pieces:string[]=[];
  for(let j=0;j<variables.length;j++){
    const c=row[j];if(isZero(c))continue;
    const magnitude=c.n<0n?neg(c):c;
    const sign=c.n<0n?'-':pieces.length?'+':'';
    pieces.push(sign+(equal(magnitude,one)?'':qLatex(magnitude))+variables[j]);
  }
  return `${pieces.join('')||'0'}=${qLatex(row[variables.length])}`;
}
function system(rows:Q[][],variables:string[]):string {
  return `\\begin{cases}${rows.map(row=>equation(row,variables)).join('\\\\')}\\end{cases}`;
}
function label(column:number,variables:string[]):string {
  return column===variables.length?'termine noto':`coefficiente di ${variables[column]}`;
}
function calcStep(title:string,prompt:string,expression:string,value:Q,progress:string):Step {
  const operation=equationToLatex(expression);
  return {title,prompt,kind:'number',expected:qText(value),operationLatex:operation,solvedLeftLatex:operation,progressLatex:progress};
}
function appendRowChange(out:Step[],matrix:Q[][],variables:string[],row:number,
  updated:Q[],descriptions:{column:number;expression:string;value:Q}[],reason:string):void {
  if(!descriptions.length)return;
  const before=system(matrix,variables);
  const next=matrix.map((r,i)=>i===row?updated:r);
  const after=system(next,variables),completed=new Set<number>();
  /** Mostro TUTTA l'operazione di riga, mantenendo come calcoli espliciti i
   * coefficienti non ancora confermati: un misto di vecchi e nuovi valori
   * senza operazione non sarebbe un sistema equivalente. */
  const staged=(marker?:number)=>{
    const renderRow=()=>{
      const terms:string[]=[];
      for(let column=0;column<variables.length;column++){
        const pending=descriptions.find(p=>p.column===column);
        if(pending&&!completed.has(column)){
          const expr=column===marker?'@@CALCOLO@@':equationToLatex(pending.expression);
          terms.push(`${terms.length?'+':''}\\left(${expr}\\right)${variables[column]}`);continue;
        }
        const value=pending?updated[column]:matrix[row][column];if(isZero(value))continue;
        const positive=value.n<0n?neg(value):value,sign=value.n<0n?'-':terms.length?'+':'';
        terms.push(sign+(equal(positive,one)?'':qLatex(positive))+variables[column]);
      }
      const j=variables.length,pending=descriptions.find(p=>p.column===j);
      const rhs=pending&&!completed.has(j)
        ?`\\left(${j===marker?'@@CALCOLO@@':equationToLatex(pending.expression)}\\right)`
        :qLatex(pending?updated[j]:matrix[row][j]);
      return `${terms.join('')||'0'}=${rhs}`;
    };
    return `\\begin{cases}${matrix.map((r,i)=>i===row?renderRow():equation(r,variables)).join('\\\\')}\\end{cases}`;
  };
  descriptions.forEach((part,i)=>{
    const item=label(part.column,variables);
    const result=`\\text{${item}, riga ${row+1}}=${qLatex(part.value)}`;
    const progress=i===descriptions.length-1?`\\begin{gathered}${result}\\\\${after}\\end{gathered}`:result;
    const step=calcStep(`Riga ${row+1} · ${item}`,`Calcolo il nuovo ${item} della riga ${row+1}.`,part.expression,part.value,progress);
    step.equationCalculationTemplateLatex=staged(part.column);
    completed.add(part.column);step.equationProgressLatex=staged();
    if(i===0)step.guideBefore=[{text:reason,latex:before}];
    out.push(step);
  });
  matrix[row]=updated;
}

export function prepareNumericLinearSystem(source:Exercise):Exercise {
  if(!/^Sistema lineare con \d+ incognit/i.test(source.family))return source;
  const c=extendedSystemCertificate(source.original);
  if(c.parameters.length||c.restrictions.length||c.degrees.some(d=>d>1))
    throw Error('Questo sistema richiede condizioni o parametri che non posso ancora guidare con soli calcoli numerici.');
  const variables=c.variables,n=variables.length;
  if(n<1||n>3||c.coefficients.length>4)throw Error('Numero di incognite non ancora disponibile nel percorso numerico.');
  const matrix=c.coefficients.map(row=>[...row.linear.map(rational),neg(rational(row.constant))]);
  const steps:Step[]=[],pivots:number[]=[],pending:StepGuidance[]=[];let lead=0;
  const flush=(before:number)=>{
    if(pending.length&&steps.length>before){steps[before].guideBefore=[...pending.splice(0),...(steps[before].guideBefore||[])];}
  };
  for(let column=0;column<n&&lead<matrix.length;column++){
    let pivot=lead;while(pivot<matrix.length&&isZero(matrix[pivot][column]))pivot++;
    if(pivot===matrix.length)continue;
    if(pivot!==lead){
      const swap=matrix[lead];matrix[lead]=matrix[pivot];matrix[pivot]=swap;
      pending.push({text:`Scambio la riga ${lead+1} con la riga ${pivot+1}, così il coefficiente di ${variables[column]} non è zero.`,latex:system(matrix,variables)});
    }
    const pivotValue=matrix[lead][column];
    if(!equal(pivotValue,one)){
      const before=matrix[lead],updated=[...before],items:{column:number;expression:string;value:Q}[]=[];
      for(let j=column;j<=n;j++)if(!isZero(before[j])){
        const value=div(before[j],pivotValue);updated[j]=value;
        items.push({column:j,expression:`(${qText(before[j])})/(${qText(pivotValue)})`,value});
      }
      const beforeSteps=steps.length;
      appendRowChange(steps,matrix,variables,lead,updated,items,
        `Divido ogni coefficiente della riga ${lead+1} per il suo coefficiente non nullo di ${variables[column]}.`);
      flush(beforeSteps);
    }
    for(let row=0;row<matrix.length;row++){
      if(row===lead)continue;
      const factor=matrix[row][column];if(isZero(factor))continue;
      const before=matrix[row],reference=matrix[lead],updated=[...before];
      const items:{column:number;expression:string;value:Q}[]=[];
      for(let j=column;j<=n;j++){
        if(isZero(reference[j]))continue;
        const value=sub(before[j],mul(factor,reference[j]));updated[j]=value;
        items.push({column:j,expression:`(${qText(before[j])})-(${qText(factor)})*(${qText(reference[j])})`,value});
      }
      const beforeSteps=steps.length;
      appendRowChange(steps,matrix,variables,row,updated,items,
        `Alla riga ${row+1} sottraggo ${qText(factor)} volte la riga ${lead+1}, un coefficiente alla volta.`);
      flush(beforeSteps);
    }
    pivots.push(column);lead++;
  }
  const incompatible=matrix.some(row=>row.slice(0,n).every(isZero)&&!isZero(row[n]));
  if(!incompatible&&pivots.length<n)
    throw Error('Il sistema ha incognite libere: il percorso con soli calcoli numerici non è ancora disponibile.');
  const start=source.steps.findIndex(s=>s.title==='Riconosco le incognite');
  if(start<0)throw Error('Il percorso del sistema non è disponibile.');
  const prefix=source.steps.slice(0,start);
  const {solutionRows:_oldRows,solutionLatex:_oldLatex,note:_oldNote,...rest}=source;
  const domain=/\\mathbb\{C\}/.test(source.solutionLatex||'')?'complessa':'reale';
  if(incompatible){
    if(!steps.length)throw Error('Non riesco ancora a guidare la verifica di questo sistema impossibile.');
    return {...rest,steps:[...prefix,...steps],answers:[],answerLatex:[],note:`Nessuna soluzione ${domain}`};
  }
  const values:Q[]=Array.from({length:n},()=>zero);
  for(let row=0;row<pivots.length;row++)values[pivots[row]]=matrix[row][n];
  // Se le equazioni erano già isolate non esiste una trasformazione di riga
  // da verificare: chiedo esplicitamente i valori. Negli altri casi i valori
  // emergono dai coefficienti appena calcolati, senza riproporli come quiz.
  if(!steps.length)for(let i=0;i<n;i++){
    const expression=`(${qText(values[i])})/1`;
    const step=calcStep(`Calcolo ${variables[i]}`,`Leggo la riga ottenuta e calcolo ${variables[i]}.`,expression,values[i],`${variables[i]}=${qLatex(values[i])}`);
    if(i===0)step.guideBefore=[...pending.splice(0),{text:'Le righe sono già isolate: calcolo le incognite.',latex:system(matrix,variables)}];
    steps.push(step);
  }
  const replacements=Object.fromEntries(variables.map((v,i)=>[v,qText(values[i])]));
  const substitute=(s:string)=>s.replace(/[xyz]/gi,ch=>`(${replacements[ch.toLowerCase()]||ch})`);
  for(const [index,row] of source.original.split(';').entries()){
    const parts=row.split('=');if(parts.length!==2)throw Error('Controlla le equazioni del sistema.');
    const left=substitute(parts[0]),right=substitute(parts[1]),l=calculateNumber(left),r=calculateNumber(right);
    if(numericAnswer(l,r)!=='correct')throw Error('La verifica esatta del sistema non è riuscita.');
    const leftStep:Step={title:`Verifica · equazione ${index+1} · primo membro`,prompt:'Sostituisco i valori trovati e calcolo il primo membro.',kind:'number',expected:l,operationLatex:equationToLatex(left),solvedLeftLatex:equationToLatex(left),progressLatex:`${equationToLatex(l)}=${equationToLatex(right)}`};
    if(index===0&&pending.length)leftStep.guideBefore=pending.splice(0);
    const rightStep:Step={title:`Verifica · equazione ${index+1} · secondo membro`,prompt:'Calcolo il secondo membro e confronto i due valori.',kind:'number',expected:r,operationLatex:equationToLatex(right),solvedLeftLatex:equationToLatex(right),progressLatex:`${equationToLatex(l)}=${equationToLatex(r)}`};
    steps.push(leftStep,rightStep);
  }
  const tuple=values.map(qText).join(';'),tupleLatex=values.map(qLatex).join(',');
  return {...rest,steps:[...prefix,...steps],answers:[tuple],answerLatex:[`\\left(${tupleLatex}\\right)`],solutionRows:variables.map((name,i)=>`${name}=${qLatex(values[i])}`)};
}

