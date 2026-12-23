/* Pure geometry and CTC decoding shared by the worker and behavior tests. */
(function(root){
 const area=b=>Math.max(0,b[2]-b[0])*Math.max(0,b[3]-b[1]);
 const overlap=(a,b)=>Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
 function mergeBoxes(boxes){
  const result=[];
  for(const box of boxes.sort((a,b)=>area(b)-area(a))){if(area(box)<=0)continue;
   if(result.some(old=>overlap(box,old)/Math.min(area(box),area(old))>=.65&&Math.max(area(box),area(old))/Math.min(area(box),area(old))<=4))continue;
   result.push(box.map(Math.round));
  }return result.sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
 }
 function decode(values,dims,characters){
  const [batch,steps,vocabulary]=dims,results=[];
  for(let b=0;b<batch;b++){
   let previous=-1,text='',sum=0,count=0;
   for(let step=0;step<steps;step++){
    const base=(b*steps+step)*vocabulary;let token=0,score=-Infinity;
    for(let v=0;v<vocabulary;v++)if(values[base+v]>score){score=values[base+v];token=v;}
    if(token&&token!==previous){text+=characters[token]||'';sum+=score;count++;}previous=token;
   }results.push({text,confidence:count?sum/count*100:0});
  }return results;
 }
 root.PpOcrCore={mergeBoxes,decode};
})(globalThis);
