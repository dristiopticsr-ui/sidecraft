document.addEventListener("DOMContentLoaded", () => {
  const config=window.SIDECRAFT_CONFIG||{},form=document.getElementById("account-form"),status=document.getElementById("account-status"),submit=document.getElementById("account-submit"),reset=document.getElementById("reset-password");
  if(!form||!status||!submit)return;
  const mode=form.dataset.accountMode==="signup"?"signup":"signin",field=id=>document.getElementById(id);
  const emailInput=field("account-email"),passwordInput=field("account-password"),passwordWrap=field("password-wrap"),newPasswordWrap=field("new-password-wrap");
  let recoveryMode=false;
  if(!window.supabase||!config.SUPABASE_URL||!config.SUPABASE_PUBLISHABLE_KEY){status.textContent="Account service is not configured yet. Please try again later.";submit.disabled=true;return;}
  const client=window.supabase.createClient(config.SUPABASE_URL,config.SUPABASE_PUBLISHABLE_KEY),emailRedirectTo=location.origin+"/login.html";
  function setBusy(busy,label){submit.disabled=busy;if(label)submit.textContent=label;else submit.textContent=recoveryMode?"Update password ↗":mode==="signup"?"Create account ↗":"Sign in ↗";}
  function safeMessage(error){const message=String(error?.message||"Something went wrong. Please try again.");if(/rate limit|email rate|over_email_send_rate_limit/i.test(message))return "Email sending is temporarily rate-limited. Wait before requesting another confirmation or reset email.";if(/invalid login credentials/i.test(message))return "Email or password is incorrect. Check both and try again.";if(/email not confirmed/i.test(message))return "Please confirm your email from your inbox before signing in.";if(/password should be at least|weak password/i.test(message))return "Choose a stronger password with at least 8 characters.";return message;}
  client.auth.onAuthStateChange(event=>{if(event==="PASSWORD_RECOVERY"){recoveryMode=true;if(passwordWrap)passwordWrap.hidden=true;if(newPasswordWrap)newPasswordWrap.hidden=false;const name=field("account-name"),confirm=field("account-password-confirm");if(name)name.closest("label").hidden=true;if(confirm)confirm.closest("label").hidden=true;status.textContent="Choose and confirm your new password.";setBusy(false);}});
  form.addEventListener("submit",async event=>{
    event.preventDefault();const email=(emailInput?.value||"").trim().toLowerCase(),password=passwordInput?.value||"";if(!email&&!recoveryMode){status.textContent="Enter your email address.";return;}
    setBusy(true,recoveryMode?"Updating password…":mode==="signup"?"Creating account…":"Signing in…");status.textContent=recoveryMode?"Updating your password securely…":"Connecting securely to SIDECRAFT…";
    try{
      if(recoveryMode){const next=field("new-password")?.value||"",confirm=field("new-password-confirm")?.value||"";if(next.length<8)throw new Error("Choose a password with at least 8 characters.");if(next!==confirm)throw new Error("The new passwords do not match.");const {error}=await client.auth.updateUser({password:next});if(error)throw error;recoveryMode=false;if(newPasswordWrap)newPasswordWrap.hidden=true;if(passwordWrap)passwordWrap.hidden=false;status.textContent="Password updated. You can now sign in with your new password.";field("new-password").value="";field("new-password-confirm").value="";setBusy(false);return;}
      if(mode==="signup"){const name=(field("account-name")?.value||"").trim(),confirm=field("account-password-confirm")?.value||"";if(!name)throw new Error("Enter your name.");if(password.length<8)throw new Error("Choose a password with at least 8 characters.");if(password!==confirm)throw new Error("The passwords do not match.");const {data,error}=await client.auth.signUp({email,password,options:{emailRedirectTo,data:{display_name:name}}});if(error)throw error;if(data.session){status.textContent="Account created. Opening your workspace…";location.href="/ai.html";return;}status.textContent="Account created. Check your email and open the confirmation link to activate your account, then sign in.";form.reset();}
      else{const {data,error}=await client.auth.signInWithPassword({email,password});if(error)throw error;if(!data.session)throw new Error("Sign-in did not create a session. Please try again.");status.textContent="Signed in successfully. Opening Filex…";location.href="/ai.html";return;}
    }catch(error){status.textContent=safeMessage(error);}finally{setBusy(false);}
  });
  if(reset)reset.addEventListener("click",async()=>{const email=(emailInput?.value||"").trim().toLowerCase();if(!email){status.textContent="Enter your email address above, then choose Forgot password again.";emailInput?.focus();return;}reset.disabled=true;status.textContent="Requesting a password reset email…";try{const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:emailRedirectTo});if(error)throw error;status.textContent="If this email belongs to an account, a password reset link has been sent. Check your inbox and spam folder.";}catch(error){status.textContent=safeMessage(error);}finally{reset.disabled=false;}});
  client.auth.getSession().then(({data,error})=>{
    if(error||!data?.session)return;
    const user=data.session.user;
    status.textContent="You are already signed in as "+(user.email||"your account")+". Your account is ready.";
    form.hidden=true;
    const links=document.querySelector(".account-links");if(links)links.hidden=true;
    let actions=document.getElementById("account-session-actions");
    if(!actions){
      actions=document.createElement("div");actions.id="account-session-actions";actions.className="account-session-actions";
      const profile=document.createElement("a");profile.className="btn dark";profile.href="/profile.html";profile.textContent="Manage account ↗";
      const workspace=document.createElement("a");workspace.className="btn";workspace.href="/ai.html";workspace.textContent="Open workspace ↗";
      const logout=document.createElement("button");logout.type="button";logout.className="btn";logout.textContent="Sign out";
      logout.addEventListener("click",async()=>{logout.disabled=true;logout.textContent="Signing out…";const {error}=await client.auth.signOut();if(error){status.textContent="Could not sign out: "+error.message;logout.disabled=false;logout.textContent="Sign out";return;}location.replace("/login.html?signedout=1");});
      actions.append(profile,workspace,logout);status.insertAdjacentElement("afterend",actions);
    }
  }).catch(()=>{});
});