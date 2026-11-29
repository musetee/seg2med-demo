import { Client, handle_file } from '@gradio/client';
import { phantomFiles, type Modality } from './phantom';

export const SPACE='Zeyu0601/seg2med-demo';
export const SPACE_URL='https://huggingface.co/spaces/'+SPACE;
export const SPACE_HOST='https://zeyu0601-seg2med-demo.hf.space';
const MODALITY={ct:0,t1:1,t2:2};
export interface RunResult {output:string;prior:string;label:string;}

function imageUrl(value:unknown):string {
  if(typeof value==='object' && value!==null && 'url' in value && typeof value.url==='string') {
    const url=new URL(value.url);
    if(url.protocol==='https:' && url.hostname.endsWith('.hf.space'))return url.href;
  }
  throw new Error('The Space did not return a displayable image. Open the original Space for details.');
}

/** One isolated Gradio session; uploads ONLY the programmatically generated phantom. */
export async function runPhantom(labels:Uint8Array,modality:Modality,slice:number,onStatus:(s:string)=>void):Promise<RunResult>{
  let client:Awaited<ReturnType<typeof Client.connect>>|undefined;
  let timer:ReturnType<typeof setTimeout>|undefined;
  try {
    const execute=async()=>{
    onStatus('Connecting to the Hugging Face Space…');
    client=await Client.connect(SPACE_HOST,{events:['data','status'],record_history:false});
    const files=phantomFiles(labels);
    onStatus('Sending the original digital phantom. No patient data.');
    await client.predict('/upload_callback',{
      organs:handle_file(files.organs),tissue:handle_file(files.tissue),image:null,
      kind:'ct',custom_threshold:false,threshold:-500,min_area:0,editable:[],
    });
    const scene=await client.predict('/rebuild_callback',{index:slice,editable:[]});
    const sceneData=scene.data as unknown[];
    const payload=sceneData[0];
    if(!payload || typeof payload!=='object' || !('revision' in payload))throw new Error('The Space returned an incompatible anatomy scene.');
    onStatus('Simulating the physics-informed prior on the Space…');
    const simulation=await client.predict('/simulation_callback',{
      payload,modality:MODALITY[modality],csv:null,
      expression:'rho * sin(alpha_rad) * (1 - exp(-TR/T1)) * exp(-TE/T2) / (1 - cos(alpha_rad) * exp(-TR/T1))',
      te:4,tr:7,alpha:10,
    });
    const prior=imageUrl((simulation.data as unknown[])[0]);
    onStatus('Running DDPM on the Space. GPU queues can take a few minutes…');
    const job=client.submit('/inference_callback',{payload,model_kind:'DDPM',checkpoint:'',modality:MODALITY[modality]});
    let output='';
    for await(const message of job){
      if(message.type==='data')output=imageUrl(message.data[0]);
      if(message.type==='status' && message.stage==='error')throw new Error(typeof message.message==='string'?message.message:'The Space could not run inference.');
      if(message.type==='status' && message.progress_data?.length){
        const progress=message.progress_data[0];
        onStatus(progress.desc||'DDPM denoising on the Space…');
      }
    }
    if(!output)throw new Error('DDPM finished without an image. Try the original Space.');
    return {output,prior,label:imageUrl(sceneData[1])};
    };
    return await Promise.race([execute(),new Promise<never>((_,reject)=>{
      timer=setTimeout(()=>reject(new Error('The Space did not finish within five minutes. Retry later or open the original Space.')),300_000);
    })]);
  } finally {clearTimeout(timer);client?.close();}
}
