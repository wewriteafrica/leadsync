"use client";
import Image from "next/image";
import {useEffect,useRef,useState} from 'react';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Button} from '@/components/ui/button';

const MAX_PHOTO_CHARS=200_000;
const PHOTO_TYPES=['image/png','image/jpeg','image/webp'];

function cameraMessage(error:unknown){
  const name=error&&typeof error==='object'&&'name' in error?String((error as {name:string}).name):'';
  if(name==='NotAllowedError'||name==='SecurityError')return 'Camera access was blocked. Allow the camera for this site in your browser settings, then try again.';
  if(name==='NotFoundError'||name==='OverconstrainedError')return 'No camera was found on this device. You can still upload a photo file.';
  if(name==='NotReadableError')return 'The camera is being used by another app. Close that app and try again.';
  if(error instanceof Error)return error.message;
  return 'The camera could not be opened. You can still upload a photo file.';
}

async function frameToPhoto(video:HTMLVideoElement){
  const sourceWidth=video.videoWidth,sourceHeight=video.videoHeight;
  if(!sourceWidth||!sourceHeight)throw Error('The camera is still starting. Wait a moment and try again.');
  for(const longestSide of [512,448,384,320]){
    const scale=Math.min(1,longestSide/Math.max(sourceWidth,sourceHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(sourceWidth*scale));
    canvas.height=Math.max(1,Math.round(sourceHeight*scale));
    const context=canvas.getContext('2d');
    if(!context)throw Error('This browser cannot capture a photo. You can still upload a photo file.');
    context.drawImage(video,0,0,canvas.width,canvas.height);
    for(const quality of [0.85,0.7,0.55,0.4]){
      const url=canvas.toDataURL('image/jpeg',quality);
      if(url.length<=MAX_PHOTO_CHARS)return url;
    }
  }
  throw Error('The captured photo is too large to store. Move a little further from the camera and try again.');
}

async function fileToPhoto(file:File){
  if(!PHOTO_TYPES.includes(file.type))throw Error('Choose a PNG, JPEG or WebP photo.');
  if(file.size>MAX_PHOTO_CHARS)throw Error('Choose a PNG, JPEG or WebP photo smaller than 200 KB.');
  const url=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(Error('The photo could not be read.'));
    reader.readAsDataURL(file);
  });
  if(url.length>MAX_PHOTO_CHARS)throw Error('That photo is too large once converted. Choose a smaller image.');
  return url;
}

export function PhotoField({value,onChange,onError}:{value:string;onChange:(v:string)=>void;onError:(m:string)=>void}){
  const [camera,setCamera]=useState(false),[starting,setStarting]=useState(false),[failure,setFailure]=useState(''),[attempt,setAttempt]=useState(0);
  const video=useRef<HTMLVideoElement|null>(null);
  const fileReadId=useRef(0);

  useEffect(()=>()=>{fileReadId.current+=1},[]);

  useEffect(()=>{
    if(!camera)return;
    let cancelled=false;
    let stream:MediaStream|null=null;
    void (async()=>{
      try{
        if(typeof navigator==='undefined'||!navigator.mediaDevices?.getUserMedia)throw Error('This browser cannot open a camera here. Camera capture needs HTTPS (or localhost) and permission. You can still upload a photo file.');
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'user'},width:{ideal:1280},height:{ideal:960}},audio:false});
        if(cancelled){stream.getTracks().forEach(track=>track.stop());return;}
        const element=video.current;
        if(!element){stream.getTracks().forEach(track=>track.stop());return;}
        element.srcObject=stream;
        await element.play();
        if(!cancelled)setStarting(false);
      }catch(error){
        stream?.getTracks().forEach(track=>track.stop());
        if(video.current?.srcObject===stream)video.current.srcObject=null;
        if(!cancelled){setStarting(false);setFailure(cameraMessage(error));}
      }
    })();
    return ()=>{cancelled=true;stream?.getTracks().forEach(track=>track.stop());};
  },[camera,attempt]);

  async function capture(){
    const element=video.current;
    try{
      if(!element)throw Error('The camera is not ready.');
      onChange(await frameToPhoto(element));
      onError('');
      setCamera(false);
      setFailure('');
    }catch(error){
      setFailure(error instanceof Error?error.message:'The photo could not be captured.');
    }
  }

  if(camera)return <div className="field">
    <Label htmlFor="patient-camera">Patient photo</Label>
    <video id="patient-camera" ref={video} autoPlay muted playsInline aria-label="Live camera preview" className="w-full max-w-md aspect-[4/3] rounded-xl bg-black object-cover"/>
    {starting&&<p role="status" className="caption-5">Starting camera…</p>}
    {failure&&<p role="alert" className="error">{failure}</p>}
    <div className="actions wrap">
      <Button type="button" disabled={starting||!!failure} onClick={()=>void capture()}>Capture photo</Button>
      {failure&&<Button type="button" variant="outline" onClick={()=>{setFailure('');setStarting(true);setAttempt(n=>n+1)}}>Try again</Button>}
      <Button type="button" variant="outline" onClick={()=>{setCamera(false);setFailure('')}}>Cancel</Button>
    </div>
    <p className="caption-5">The live preview is not recorded or uploaded; only the photo you capture is saved with this record.</p>
  </div>;

  return <div className="field">
    <Label htmlFor="patient-photo">Patient photo (optional)</Label>
    {value&&<Image unoptimized width={96} height={96} src={value} alt="Patient photo preview" className="h-24 w-24 rounded-lg object-cover"/>}
    <div className="actions wrap">
      <Button type="button" onClick={()=>{fileReadId.current+=1;setFailure('');setStarting(true);setCamera(true)}}>Take photo</Button>
      {value&&<Button type="button" variant="outline" onClick={()=>{fileReadId.current+=1;onChange('');onError('')}}>Remove photo</Button>}
    </div>
    <Input id="patient-photo" type="file" accept="image/png,image/jpeg,image/webp" aria-describedby="patient-photo-help" onChange={async e=>{
      const requestId=++fileReadId.current;
      const input=e.currentTarget;
      const file=input.files?.[0];
      if(!file)return;
      try{
        const photo=await fileToPhoto(file);
        if(requestId===fileReadId.current){onChange(photo);onError('');}
      }catch(error){
        if(requestId===fileReadId.current)onError(error instanceof Error?error.message:'The photo could not be read.');
      }finally{input.value='';}
    }}/>
    <p id="patient-photo-help" className="caption-5">Use this device&apos;s camera, or choose a PNG, JPEG or WebP file up to 200 KB.</p>
  </div>;
}
