import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const URL=Deno.env.get("SUPABASE_URL")!;
const SECRET=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}").default??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const allowed=new Set(["https://aq-law.nl","https://www.aq-law.nl","https://nagham2824.github.io"]);
const previewOrigin=(origin:string|null)=>!!origin&&/^https:\/\/al-qanon-[a-z0-9-]+-mahmoodnagham1-8896\.vercel\.app$/.test(origin);
const cors=(origin:string|null)=>({"Access-Control-Allow-Origin":origin&&(allowed.has(origin)||previewOrigin(origin))?origin:"https://aq-law.nl","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"});
const reply=(body:unknown,status=200,origin:string|null=null)=>new Response(JSON.stringify(body),{status,headers:{...cors(origin),"Content-Type":"application/json","Cache-Control":"no-store"}});
const admin=createClient(URL,SECRET,{auth:{autoRefreshToken:false,persistSession:false}});
async function hash(v:string){const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v));return Array.from(new Uint8Array(d),x=>x.toString(16).padStart(2,"0")).join("")}
Deno.serve(async req=>{const origin=req.headers.get("origin");if(req.method==="OPTIONS")return new Response("ok",{headers:cors(origin)});if(req.method!=="POST")return reply({error:"Method not allowed"},405,origin);try{const b=await req.json();const action=String(b.action??"");const email=String(b.email??"").trim().toLowerCase();if(email.length>320||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return reply({error:"Enter a valid email address."},400,origin);
if(action==="subscribe"){if(b.consent!==true)return reply({error:"Explicit consent is required."},400,origin);const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");const timestamp=new Date().toISOString();
const values={email,consent_at:timestamp,status:"active",manage_token_hash:await hash(token),unsubscribed_at:null,updated_at:timestamp};
const {error}=await admin.from("newsletter_subscriptions").insert(values);
if(error){
 if(error.code!=="23505")throw error;
 // Keep the existing token for an active subscription. Only re-activate a cancelled one.
 const {data:reactivated,error:updateError}=await admin.from("newsletter_subscriptions").update(values).eq("email",email).eq("status","unsubscribed").select("id");
 if(updateError)throw updateError;
 if(!reactivated?.length)return reply({ok:true,alreadySubscribed:true},200,origin);
}
return reply({ok:true,manageToken:token},200,origin)}
if(action==="unsubscribe"){const token=String(b.manageToken??"");if(token.length<32||token.length>128)return reply({error:"Invalid email or management token."},400,origin);const {data,error}=await admin.from("newsletter_subscriptions").update({status:"unsubscribed",unsubscribed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("email",email).eq("manage_token_hash",await hash(token)).select("id");if(error)throw error;return reply({ok:true},200,origin)}return reply({error:"Unknown action."},400,origin)}catch(e){console.error("newsletter-consent error",e);return reply({error:"Could not process the request."},500,origin)}});
