/* Same PP-OCRv5 model bytes and processing stages as the verified local experiment. */
importScripts('/ocr-ppv5/v1/ort.wasm.min.js','/ocr-ppv5/v1/opencv.js','/ocr-ppv5/v1/clipper.js','/ocr-ppv5/core.js');
let CV,detector,readers;
const base=new URL('/ocr-ppv5/v1/',self.location.href).href;
const progress=(id,done,total)=>postMessage({id,type:'progress',done,total});
async function initialize(){
 CV=await self.cv;
 ort.env.wasm.wasmPaths=base;ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
 const session=name=>ort.InferenceSession.create(base+name+'.onnx',{executionProviders:['wasm'],graphOptimizationLevel:'all'});
 detector=await session('ch_PP-OCRv5_det_mobile');readers=[];
 for(const name of ['eslav_PP-OCRv5_rec_mobile','en_PP-OCRv5_rec_mobile']){
  const dictionary=await fetch(base+name+'.json').then(r=>{if(!r.ok)throw Error('Dictionary download failed');return r.json();});
  readers.push({session:await session(name),dictionary});
 }
}
const ready=initialize();ready.then(()=>postMessage({type:'ready'}),error=>postMessage({type:'error',error:String(error.message||error)}));
function resize(source,width,height,interpolation=CV.INTER_LINEAR){
 const result=new CV.Mat();CV.resize(source,result,new CV.Size(width,height),0,0,interpolation);return result;
}
function tensor(image,width=image.cols){
 const height=image.rows,data=new Float32Array(3*height*width),pixels=image.data;
 for(let y=0;y<height;y++)for(let x=0;x<image.cols;x++)for(let c=0;c<3;c++)data[c*height*width+y*width+x]=pixels[(y*image.cols+x)*3+c]/127.5-1;
 return new ort.Tensor('float32',data,[1,3,height,width]);
}
async function infer(session,input){try{const output=await session.run({[session.inputNames[0]]:input});return output[session.outputNames[0]];}finally{input.dispose();}}
function contourBoxes(values,width,height,destinationWidth,destinationHeight){
 const bitmap=new CV.Mat(height,width,CV.CV_8UC1);for(let i=0;i<width*height;i++)bitmap.data[i]=values[i]>.25?255:0;
 const kernel=CV.Mat.ones(2,2,CV.CV_8U),dilated=new CV.Mat(),contours=new CV.MatVector(),hierarchy=new CV.Mat();
 CV.dilate(bitmap,dilated,kernel);CV.findContours(dilated,contours,hierarchy,CV.RETR_LIST,CV.CHAIN_APPROX_SIMPLE);
 const boxes=[];
 try{
  for(let i=0;i<Math.min(contours.size(),1000);i++){
   const contour=contours.get(i);
   try{
    const rotated=CV.minAreaRect(contour);if(Math.min(rotated.size.width,rotated.size.height)<3)continue;
    const points=CV.RotatedRect.points(rotated);
    const x0=Math.max(0,Math.floor(Math.min(...points.map(p=>p.x)))),x1=Math.min(width-1,Math.ceil(Math.max(...points.map(p=>p.x))));
    const y0=Math.max(0,Math.floor(Math.min(...points.map(p=>p.y)))),y1=Math.min(height-1,Math.ceil(Math.max(...points.map(p=>p.y))));
    const mask=CV.Mat.zeros(y1-y0+1,x1-x0+1,CV.CV_8UC1),polygon=CV.matFromArray(4,1,CV.CV_32SC2,points.flatMap(p=>[Math.trunc(p.x-x0),Math.trunc(p.y-y0)])),polygons=new CV.MatVector();
    polygons.push_back(polygon);CV.fillPoly(mask,polygons,new CV.Scalar(1));
    let sum=0,count=0;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(mask.data[(y-y0)*mask.cols+x-x0]){sum+=values[y*width+x];count++;}
    mask.delete();polygon.delete();polygons.delete();if(!count||sum/count<.4)continue;
    const distance=rotated.size.width*rotated.size.height*1.6/(2*(rotated.size.width+rotated.size.height));
    const offset=new ClipperLib.ClipperOffset();offset.AddPath(points.map(p=>({X:Math.trunc(p.x),Y:Math.trunc(p.y)})),ClipperLib.JoinType.jtRound,ClipperLib.EndType.etClosedPolygon);
    const expanded=new ClipperLib.Paths();offset.Execute(expanded,distance);if(!expanded.length)continue;
    const coordinates=expanded.flat().flatMap(p=>[p.X,p.Y]),expandedMat=CV.matFromArray(coordinates.length/2,1,CV.CV_32SC2,coordinates);
    const rect=CV.minAreaRect(expandedMat);expandedMat.delete();if(Math.min(rect.size.width,rect.size.height)<5)continue;
    const mapped=CV.RotatedRect.points(rect).map(p=>({x:Math.max(0,Math.min(destinationWidth-1,Math.round(p.x/width*destinationWidth))),y:Math.max(0,Math.min(destinationHeight-1,Math.round(p.y/height*destinationHeight)))}));
    boxes.push([Math.min(...mapped.map(p=>p.x)),Math.min(...mapped.map(p=>p.y)),Math.max(...mapped.map(p=>p.x)),Math.max(...mapped.map(p=>p.y))]);
   }finally{contour.delete();}
  }
 }finally{bitmap.delete();kernel.delete();dilated.delete();contours.delete();hierarchy.delete();}
 return boxes;
}
async function detect(image,id){
 const views=[[0,0,image.cols,image.rows,1.5]];
 for(let y=0;y<image.rows;y+=520)for(let x=0;x<image.cols;x+=760){const w=Math.min(880,image.cols-x),h=Math.min(640,image.rows-y);if(Math.min(w,h)>=50)views.push([x,y,w,h,2]);}
 const boxes=[];
 for(let i=0;i<views.length;i++){
  const [x,y,w,h,factor]=views[i],roi=image.roi(new CV.Rect(x,y,w,h));
  const scaled=resize(roi,Math.round(w*factor),Math.round(h*factor),CV.INTER_CUBIC);roi.delete();
  const max=Math.max(scaled.cols,scaled.rows),limit=max<960?960:max<1500?1500:2000,ratio=Math.min(1,limit/max);
  const input=resize(scaled,Math.max(32,Math.round(scaled.cols*ratio/32)*32),Math.max(32,Math.round(scaled.rows*ratio/32)*32));
  try{
   const result=await infer(detector,tensor(input));
   try{for(const b of contourBoxes(result.data,result.dims[3],result.dims[2],scaled.cols,scaled.rows)){
    const box=[b[0]/factor+x,b[1]/factor+y,b[2]/factor+x,b[3]/factor+y];if(box[2]-box[0]>=12&&box[3]-box[1]>=4)boxes.push(box);
   }}finally{result.dispose();}
  }finally{scaled.delete();input.delete();}
  progress(id,i+1,views.length+2);
 }
 return PpOcrCore.mergeBoxes(boxes).slice(0,300);
}
function crop(image,box){
 const [x0,y0,x1,y1]=box,padding=Math.max(1,Math.round((y1-y0)*.08));
 const x=Math.max(0,x0-padding),y=Math.max(0,y0-padding),right=Math.min(image.cols,x1+padding),bottom=Math.min(image.rows,y1+padding);
 const roi=image.roi(new CV.Rect(x,y,right-x,bottom-y));
 const result=resize(roi,Math.max(1,Math.round(roi.cols*48/roi.rows)),48,CV.INTER_CUBIC);roi.delete();
 const gray=new CV.Mat();CV.cvtColor(result,gray,CV.COLOR_BGR2GRAY);
 const histogram=new Uint32Array(256);for(const p of gray.data)histogram[p]++;let count=0,median=0;
 while(median<255&&(count+=histogram[median])<gray.data.length/2)median++;gray.delete();
 if(median<128)CV.bitwise_not(result,result);return result;
}
async function recognize(width,height,buffer,id){
 const rgba=CV.matFromArray(height,width,CV.CV_8UC4,new Uint8Array(buffer)),image=new CV.Mat();CV.cvtColor(rgba,image,CV.COLOR_RGBA2BGR);rgba.delete();
 let crops=[];
 try{
  const boxes=await detect(image,id);crops=boxes.map(box=>crop(image,box));const captions=[];
  for(let language=0;language<readers.length;language++){
   const reader=readers[language];
   for(let i=0;i<crops.length;i++){
    const output=await infer(reader.session,tensor(crops[i],Math.max(320,crops[i].cols)));
    try{const decoded=PpOcrCore.decode(output.data,output.dims,reader.dictionary)[0];
     if(decoded.text.trim())captions.push({id:crypto.randomUUID(),...decoded,text:decoded.text.trim(),bbox:{x0:boxes[i][0],y0:boxes[i][1],x1:boxes[i][2],y1:boxes[i][3]}});
    }finally{output.dispose();}
    progress(id,language*crops.length+i+1,2*crops.length);
   }
  }return captions;
 }finally{image.delete();crops.forEach(c=>c.delete());}
}
let busy=false;
self.onmessage=async event=>{
 const {id,width,height,buffer}=event.data;
 if(busy){postMessage({id,type:'error',error:'Розпізнавання вже виконується'});return;}busy=true;
 try{await ready;const captions=await recognize(width,height,buffer,id);postMessage({id,type:'result',captions});}
 catch(error){postMessage({id,type:'error',error:String(error.message||error)});}
 finally{busy=false;}
};
