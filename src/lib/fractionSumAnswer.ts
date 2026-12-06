/* Verifica esatta delle risposte a un box che somma due frazioni. Accetta
 * una sola frazione con numeratore già moltiplicato ma non necessariamente
 * addizionato, oppure qualsiasi equivalente numerico non ridotto o ridotto. */
import {add,div,mul,neg,parse,q,qText} from './equazioni';
import {expressionTree,productNotation,type ProductExpr} from './guidedProducts';
import {equalSimplePolynomials,readSimplePolynomial} from './simplePolynomial';

const tools={parse,q,add,neg,mul,div,qText};
export type FractionAnswerVerdict='correct'|'wrong'|'unverifiable'|'incomplete';
function containsFraction(node:ProductExpr):boolean {
 return node.kind==='div'||!!(node.a&&containsFraction(node.a))||!!(node.b&&containsFraction(node.b));
}
function onlyNumber(source:string,node:ProductExpr):boolean {
 try{return [...readSimplePolynomial(source.slice(node.start,node.end),tools).terms.keys()].every(k=>!k);}catch{return false;}
}
/** Nella risposta il numeratore può ancora contenere una somma, ma non i
 * prodotti da eseguire, né due frazioni ancora separate da sommare. */
function unfinished(source:string,node:ProductExpr,inNumerator=false):boolean {
 if(node.kind==='mul'&&node.a&&node.b&&onlyNumber(source,node.a)&&onlyNumber(source,node.b))return true;
 if((node.kind==='add'||node.kind==='sub')&&!inNumerator&&node.a&&node.b&&containsFraction(node.a)&&containsFraction(node.b))return true;
 if(node.kind==='div'&&node.a&&node.b)return unfinished(source,node.a,true)||unfinished(source,node.b,false);
 return !!((node.a&&unfinished(source,node.a,inNumerator))||(node.b&&unfinished(source,node.b,inNumerator)));
}
export function fractionSumAnswer(value:string,expected:string):FractionAnswerVerdict {
 try {
  const source=productNotation(value),tree=expressionTree(source);
  const actual=readSimplePolynomial(source,tools),target=readSimplePolynomial(expected,tools);
  if(!equalSimplePolynomials(actual,target))return 'wrong';
  return unfinished(source,tree)?'incomplete':'correct';
 }catch{return 'unverifiable';}
}

