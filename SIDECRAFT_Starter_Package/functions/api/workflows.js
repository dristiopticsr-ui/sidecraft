import {json} from "../_shared/ai.js";
export async function onRequestGet({env}) {
  const base=env.SUPABASE_URL,anon=env.SUPABASE_ANON_KEY;
  if(!base||!anon) return json({error:"Workflow service is not configured."},503);
  try {
    const res=await fetch(base.replace(/\/$/,"")+"/rest/v1/workflows?select=id,slug,title,description,category,input_label,input_placeholder,steps,language_support,runs_count,created_by&order=runs_count.desc,created_at.desc",{headers:{apikey:anon,Authorization:"Bearer "+anon}});
    if(!res.ok) return json({error:"Unable to load workflows."},502);
    return json({workflows:await res.json()});
  } catch { return json({error:"Unable to load workflows."},502); }
}
