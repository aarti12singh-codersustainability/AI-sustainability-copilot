const {createHash,timingSafeEqual}=require("node:crypto");
module.exports=async function(req,res){
res.setHeader("Cache-Control","no-store");
if(req.method!=="POST")return res.status(405).json({error:"POST required"});
const secret=process.env.FREIGHT_OWNER_CODE,key=process.env.GOOGLE_MAPS_API_KEY;
if(!secret||secret.length<20||!key)return res.status(503).json({error:"Live routing not configured. Public demo remains available."});
const digest=x=>createHash("sha256").update(x).digest();
const supplied=String(req.headers["x-owner-code"]||"");
if(supplied.length>256||!timingSafeEqual(digest(supplied),digest(secret)))return res.status(401).json({error:"Owner access required"});
const pairs=req.body?.pairs;
const valid=x=>typeof x==="string"&&/^[A-Z]{2}:[A-Z0-9 -]{1,16}$/.test(x);
if(!Array.isArray(pairs)||pairs.length>20||pairs.some(p=>!p||!valid(p.origin)||!valid(p.destination)))return res.status(400).json({error:"Maximum 20 valid postal pairs per request"});
const address=x=>x.slice(3)+", "+x.slice(0,2);
const routes={};let failed=0;
const unique=[...new Map(pairs.map(p=>[p.origin+"|"+p.destination,p])).values()];
await Promise.all(unique.map(async p=>{try{const response=await fetch("https://routes.googleapis.com/directions/v2:computeRoutes",{method:"POST",headers:{"Content-Type":"application/json","X-Goog-Api-Key":key,"X-Goog-FieldMask":"routes.distanceMeters"},body:JSON.stringify({origin:{address:address(p.origin)},destination:{address:address(p.destination)},travelMode:"DRIVE",routingPreference:"TRAFFIC_UNAWARE"}),signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error("route failed");const j=await response.json();const meters=j.routes?.[0]?.distanceMeters;if(!Number.isFinite(meters)||meters<=0)throw Error("no route");routes[p.origin+"|"+p.destination]=meters/1000}catch{failed++}}));
return res.status(200).json({routes,failed});
};
