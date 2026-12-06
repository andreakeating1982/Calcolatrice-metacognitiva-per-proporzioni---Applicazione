/* Soluzioni in formato da tastiera della guida: (A)^(1/n).
 * Converte la SOLA rappresentazione: non modifica mai il valore atteso,
 * la verifica matematica, la trascrizione o la digitazione dell'utente. */
export function keyboardAnswerNotation(source:string):string {
  const text=source.trim();
  let result='';
  for(let i=0;i<text.length;){
    const rest=text.slice(i);
    const match=/^(sqrt|root(-?\d+))\s*\(/i.exec(rest);
    if(!match || (i>0 && /[a-zA-Z]/.test(text[i-1]))){
      result+=text[i++];
      continue;
    }
    const index=match[1].toLowerCase()==='sqrt'?2:Number(match[2]);
    if(!Number.isInteger(index)||index===0||Math.abs(index)>99){result+=text[i++];continue;}
    const open=i+match[0].length-1;
    let depth=1,end=open+1;
    while(end<text.length&&depth){
      if(text[end]==='(')depth++;
      else if(text[end]===')')depth--;
      end++;
    }
    if(depth){result+=text[i++];continue;}
    const inside=keyboardAnswerNotation(text.slice(open+1,end-1));
    result+=`(${inside})^(${index<0?'-':''}1/${Math.abs(index)})`;
    i=end;
  }
  return result;
}

