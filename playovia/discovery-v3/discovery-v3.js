(() => {
"use strict";
const CONFIG = {
  api: "https://gpqvxqtqqsqfheecermk.supabase.co/functions/v1/castdoo-social",
  key: "sb_publishable_E0oh5JkKpt69FrB4_1V_AQ_9uXgOgVr",
  firebaseApiKey: "AIzaSyBuNI9MYuqU341vJRiZ0liOihad_N3XkEY",
  googleClientId: "464964505379-adhjuamik8b98s9fhmg0ggpmbm6q12d9.apps.googleusercontent.com"
};
const $ = id => document.getElementById(id);
const state = {session:null,profileName:"Player",mode:"for_you",query:"",cursor:null,hasMore:true,loading:false,pendingReset:false,activePost:null,seen:new Set(),searchTimer:null,googleInitialized:false,threadPollTimer:null};
const safe = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initials = value => (String(value || "P").trim()[0] || "P").toUpperCase();
const setStatus = (id,message,error=false) => { const el=$(id); if(el){el.textContent=message||"";el.classList.toggle("error",!!error);} };
const storeSession = s => {state.session=s;sessionStorage.setItem("castdoo.discovery.v3.session",JSON.stringify(s));};
function readSession(){try{return JSON.parse(sessionStorage.getItem("castdoo.discovery.v3.session")||"null");}catch(_){return null;}}
async function firebasePassword(email,password){
 const r=await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key="+CONFIG.firebaseApiKey,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email,password,returnSecureToken:true})});
 const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"FIREBASE_SIGN_IN_FAILED");
 return {provider:"firebase",token:d.idToken,refreshToken:d.refreshToken,expiresAt:Date.now()+Number(d.expiresIn||3600)*1000,email:d.email,displayName:d.displayName||""};
}
async function supabasePassword(email,password){
 const r=await fetch("https://gpqvxqtqqsqfheecermk.supabase.co/auth/v1/token?grant_type=password",{method:"POST",headers:{"content-type":"application/json",apikey:CONFIG.key},body:JSON.stringify({email,password})});
 const d=await r.json();if(!r.ok)throw new Error(d.msg||d.message||d.error_description||"SUPABASE_SIGN_IN_FAILED");
 return {provider:"supabase",token:d.access_token,refreshToken:d.refresh_token,expiresAt:Date.now()+Number(d.expires_in||3600)*1000,email:d.user?.email||email,displayName:d.user?.user_metadata?.display_name||""};
}
async function googleCredential(credential){
 const postBody=new URLSearchParams({id_token:credential,providerId:"google.com"}).toString();
 const r=await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key="+CONFIG.firebaseApiKey,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({postBody,requestUri:location.origin,returnSecureToken:true,returnIdpCredential:true})});
 const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"GOOGLE_SIGN_IN_FAILED");
 return {provider:"firebase",token:d.idToken,refreshToken:d.refreshToken,expiresAt:Date.now()+Number(d.expiresIn||3600)*1000,email:d.email,displayName:d.displayName||""};
}
async function refreshSession(){
 const s=state.session;if(!s)return null;
 if(s.expiresAt>Date.now()+60000)return s.token;
 try{
  let d;
  if(s.provider==="firebase"){
   const r=await fetch("https://securetoken.googleapis.com/v1/token?key="+CONFIG.firebaseApiKey,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"refresh_token",refresh_token:s.refreshToken})});
   d=await r.json();if(!r.ok)throw new Error("SESSION_EXPIRED");
   storeSession({...s,token:d.id_token,refreshToken:d.refresh_token,expiresAt:Date.now()+Number(d.expires_in||3600)*1000});
  }else{
   const r=await fetch("https://gpqvxqtqqsqfheecermk.supabase.co/auth/v1/token?grant_type=refresh_token",{method:"POST",headers:{"content-type":"application/json",apikey:CONFIG.key},body:JSON.stringify({refresh_token:s.refreshToken})});
   d=await r.json();if(!r.ok)throw new Error("SESSION_EXPIRED");
   storeSession({...s,token:d.access_token,refreshToken:d.refresh_token,expiresAt:Date.now()+Number(d.expires_in||3600)*1000});
  }
  return state.session.token;
 }catch(_){logout();throw new Error("Your session expired. Please sign in again.");}
}
async function api(action,payload={}){
 const token=await refreshSession();if(!token)throw new Error("Sign in to continue.");
 const r=await fetch(CONFIG.api,{method:"POST",cache:"no-store",headers:{"content-type":"application/json",apikey:CONFIG.key,authorization:"Bearer "+token},body:JSON.stringify({action,...payload})});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(d.message||d.error||"Discovery request failed.");
 return d;
}
function enterApp(){
 $("auth-gate").hidden=true;$("discovery-app").hidden=false;
 const name=state.session?.displayName||state.session?.email?.split("@")[0]||"Player";state.profileName=name;
 $("user-name").textContent=name;$("user-avatar").textContent=initials(name);$("composer-avatar").textContent=initials(name);
 loadFeed(true).catch(e=>setStatus("feed-status",e.message,true));
}
function logout(){state.session=null;sessionStorage.removeItem("castdoo.discovery.v3.session");$("discovery-app").hidden=true;$("auth-gate").hidden=false;setStatus("auth-message","Sign in with your CastDoo account. Discovery is currently in private beta.");}
async function signInEmail(event){
 event.preventDefault();const button=$("email-login");button.disabled=true;setStatus("auth-message","Signing in…");
 const email=$("login-email").value.trim(),password=$("login-password").value;
 try{
  let session;try{session=await firebasePassword(email,password);}catch(_){session=await supabasePassword(email,password);}
  storeSession(session);await api("discovery_feed",{mode:"for_you"});enterApp();
 }catch(e){setStatus("auth-message",e.message,true);}finally{button.disabled=false;}
}
function initGoogle(){
 if(state.googleInitialized||!window.google?.accounts?.id)return;
 state.googleInitialized=true;
 google.accounts.id.initialize({client_id:CONFIG.googleClientId,callback:async response=>{
  const button=$("google-sign-in");setStatus("auth-message","Checking your account…");
  try{const session=await googleCredential(response.credential);storeSession(session);await api("discovery_feed",{mode:"for_you"});enterApp();}
  catch(e){setStatus("auth-message",e.message,true);}
 }});
 google.accounts.id.renderButton($("google-sign-in"),{type:"standard",theme:"outline",size:"large",shape:"rectangular",text:"continue_with",width:320});
}
function timeLabel(value){
 const t=Date.parse(value||"");if(!Number.isFinite(t))return "";
 const m=Math.max(0,Math.floor((Date.now()-t)/60000));
 if(m<1)return "now";if(m<60)return m+"m";if(m<1440)return Math.floor(m/60)+"h";if(m<10080)return Math.floor(m/1440)+"d";
 return new Date(t).toLocaleDateString(undefined,{day:"numeric",month:"short"});
}
function avatarHtml(author,small=false){
 const name=author?.display_name||author?.username||"Player",url=String(author?.avatar_url||"");
 if(/^https:\/\//i.test(url))return '<span class="post-avatar"><img src="'+safe(url)+'" alt="" loading="lazy"></span>';
 return '<span class="post-avatar">'+safe(initials(name))+'</span>';
}
function postHtml(post){
 const author=post.author||{},name=author.display_name||author.username||"CastDoo creator";
 const handle=author.username?"@"+author.username:(author.public_id?"ID "+author.public_id:"");
 const body=safe(post.body||"").replace(/(https?:\/\/[^\s<]+)/g,'<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
 const liked=!!post.liked_by_me;
 return '<article class="post" data-post-id="'+safe(post.id)+'">'+avatarHtml(author)+'<div class="post-main"><div class="post-head"><strong class="post-name">'+safe(name)+'</strong><span class="post-handle">'+safe(handle)+'</span><span class="post-dot">·</span><time class="post-time">'+safe(timeLabel(post.created_at))+'</time><button class="post-menu" type="button" data-report="'+safe(post.id)+'" aria-label="Report post">···</button></div><div class="post-body">'+body+'</div><div class="post-actions"><button class="post-action '+(liked?"liked":"")+'" type="button" data-like="'+safe(post.id)+'"><span>'+(liked?"♥":"♡")+'</span><b>'+Number(post.like_count||0)+'</b></button><button class="post-action" type="button" data-reply="'+safe(post.id)+'"><span>↩</span><b>'+Number(post.reply_count||0)+' · Discuss</b></button><button class="post-action" type="button" data-share="'+safe(post.id)+'"><span>↗</span><b>Share</b></button></div></div></article>';
}
function observePosts(){
 if(!("IntersectionObserver" in window))return;
 const observer=new IntersectionObserver(entries=>{
  const ids=entries.filter(e=>e.isIntersecting&&e.intersectionRatio>=.45).map(e=>e.target.dataset.postId).filter(id=>id&&!state.seen.has(id));
  const fresh=[...new Set(ids)];if(!fresh.length)return;
  fresh.forEach(id=>state.seen.add(id));api("discovery_impressions",{post_ids:fresh.slice(0,20),dwell_ms:0}).catch(()=>{});
 },{threshold:[.45,.7]});
 document.querySelectorAll(".post[data-post-id]").forEach(el=>observer.observe(el));
}
function renderEmpty(){
 $("feed").innerHTML='<div class="empty-feed"><h2>'+(state.query?"No matching posts":"Your feed is just getting started")+'</h2><p>'+(state.query?"Try a different name, topic or phrase.":"Share the first idea or question. New conversations will appear here as the community grows.")+'</p><button type="button" id="empty-compose">Write the first post ↗</button></div>';
 $("empty-compose")?.addEventListener("click",()=>$("post-body").focus());
}
async function loadFeed(reset=false){
 if(state.loading){if(reset)state.pendingReset=true;return;}
 if(!reset&&(!state.hasMore||!state.cursor))return;
 state.loading=true;$("loading-more").hidden=false;
 if(reset){state.cursor=null;state.hasMore=true;$("feed").innerHTML='<div class="skeleton-post"><i></i><div><b></b><span></span><span></span></div></div><div class="skeleton-post"><i></i><div><b></b><span></span><span></span></div></div>';setStatus("feed-status","");}
 try{
  const payload={mode:state.mode,query:state.query};if(!reset)payload.cursor=state.cursor;
  const data=await api("discovery_feed",payload),posts=Array.isArray(data.posts)?data.posts:[];
  if(reset)$("feed").innerHTML="";
  if(posts.length){$("feed").insertAdjacentHTML("beforeend",posts.map(postHtml).join(""));observePosts();}
  else if(reset)renderEmpty();
  state.cursor=data.next_cursor||null;state.hasMore=!!data.has_more&&!!state.cursor;
  setStatus("feed-status",posts.length?"":(state.query?"No matching posts.":""));
  if(!state.hasMore&&posts.length&&!reset){$("loading-more").hidden=true;const end=document.createElement("p");end.className="feed-status";end.style.textAlign="center";end.style.padding="20px";end.textContent="You're all caught up."; $("feed").appendChild(end);}
 }catch(e){setStatus("feed-status",e.message,true);if(reset)$("feed").innerHTML='<div class="empty-feed"><h2>Could not load Discovery</h2><p>'+safe(e.message)+'</p><button id="retry-feed" type="button">Try again</button></div>';$("retry-feed")?.addEventListener("click",()=>loadFeed(true));}
 finally{state.loading=false;$("loading-more").hidden=true;if(state.pendingReset){state.pendingReset=false;loadFeed(true);}}
}
async function publishPost(){
 const body=$("post-body").value.trim();if(!body)return;
 const button=$("publish-post");button.disabled=true;button.textContent="Posting…";
 try{await api("discovery_create_post",{body});$("post-body").value="";$("character-count").textContent="0 / 2,000";await loadFeed(true);}
 catch(e){setStatus("feed-status",e.message,true);}
 finally{button.disabled=false;button.innerHTML='Post <span>↗</span>';}
}
async function likePost(id,button){
 button.disabled=true;const liked=button.classList.contains("liked");
 try{const result=await api(liked?"discovery_unlike":"discovery_like",{post_id:id});button.classList.toggle("liked",!liked);button.querySelector("span").textContent=liked?"♡":"♥";button.querySelector("b").textContent=Number(result.like_count||0);}
 catch(e){setStatus("feed-status",e.message,true);}finally{button.disabled=false;}
}
function replyHtml(reply){
 const author=reply.author||{},name=author.display_name||author.username||"CastDoo creator";
 return '<article class="reply">'+avatarHtml(author,true)+'<div class="reply-content"><div class="reply-head"><strong>'+safe(name)+'</strong><span>@'+safe(author.username||"creator")+'</span><span>· '+safe(timeLabel(reply.created_at))+'</span></div><p class="reply-body">'+safe(reply.body||"")+'</p></div></article>';
}
async function refreshThreadReplies(id){
 if(!id||state.activePost!==id)return;
 try{
  const data=await api("discovery_replies",{post_id:id}),replies=Array.isArray(data.replies)?data.replies:[];
  $("reply-list").innerHTML=replies.length?replies.map(replyHtml).join(""):'<p class="reply-empty">No replies yet. Start the conversation.</p>';
 }catch(e){$("reply-list").innerHTML='<p class="reply-empty">'+safe(e.message)+'</p>';}
}
async function openThread(id){
 state.activePost=id;$("thread-root").innerHTML="";$("reply-list").innerHTML='<p class="reply-empty">Loading replies…</p>';$("reply-body").value="";
 if(!$("thread-dialog").open)$("thread-dialog").showModal();
 const postEl=document.querySelector('[data-post-id="'+CSS.escape(id)+'"]');if(postEl)$("thread-root").innerHTML=postEl.outerHTML;
 await refreshThreadReplies(id);
 if(state.threadPollTimer)clearInterval(state.threadPollTimer);
 state.threadPollTimer=setInterval(()=>{if($("thread-dialog").open)refreshThreadReplies(id);},10000);
}
async function sendReply(event){
 event.preventDefault();const body=$("reply-body").value.trim();if(!body||!state.activePost)return;
 $("send-reply").disabled=true;
 try{await api("discovery_reply",{post_id:state.activePost,body});$("reply-body").value="";await openThread(state.activePost);await loadFeed(true);}
 catch(e){$("reply-list").innerHTML='<p class="reply-empty">'+safe(e.message)+'</p>';}
 finally{$("send-reply").disabled=false;}
}
async function reportPost(id){
 if(!confirm("Report this post to the Discovery moderation team?"))return;
 try{await api("discovery_report_post",{post_id:id,reason:"Inappropriate content"});setStatus("feed-status","Post reported. Thank you.");}
 catch(e){setStatus("feed-status",e.message,true);}
}
async function sharePost(id){
 const el=document.querySelector('[data-post-id="'+CSS.escape(id)+'"]'),text=el?.querySelector(".post-body")?.textContent||"";
 const shareText=text+"\n\nJoin the conversation on Playovia Discovery: https://playovia.xyz/playovia/discovery-v3/";
 try{if(navigator.share)await navigator.share({title:"Playovia Discovery",text:shareText});else{await navigator.clipboard.writeText(shareText);setStatus("feed-status","Post text and Discovery link copied.");}}
 catch(e){if(e.name!=="AbortError")setStatus("feed-status","Could not share this post.",true);}
}
function bind(){
 $("login-form").addEventListener("submit",signInEmail);
 $("publish-post").addEventListener("click",publishPost);
 $("post-body").addEventListener("input",()=>{$("character-count").textContent=$("post-body").value.length.toLocaleString()+" / 2,000";$("publish-post").disabled=!$("post-body").value.trim();});
 $("refresh-feed").addEventListener("click",()=>loadFeed(true));
 $("sign-out").addEventListener("click",logout);
 $("close-thread").addEventListener("click",()=>$("thread-dialog").close());
 $("thread-dialog").addEventListener("close",()=>{if(state.threadPollTimer)clearInterval(state.threadPollTimer);state.threadPollTimer=null;state.activePost=null;});
 $("reply-form").addEventListener("submit",sendReply);
 $("feed-search").addEventListener("input",event=>{state.query=event.target.value.trim();$("clear-search").hidden=!event.target.value;clearTimeout(state.searchTimer);state.searchTimer=setTimeout(()=>loadFeed(true),350);});
 $("clear-search").addEventListener("click",()=>{$("feed-search").value="";state.query="";$("clear-search").hidden=true;loadFeed(true);});
 document.querySelectorAll(".feed-tab").forEach(button=>button.addEventListener("click",()=>{document.querySelectorAll(".feed-tab").forEach(x=>x.classList.toggle("active",x===button));state.mode=button.dataset.mode;$("feed-mode-note").textContent=state.mode==="for_you"?"RECOMMENDED FOR YOU":"NEWEST FIRST";loadFeed(true);}));
 $("feed").addEventListener("click",event=>{
  const like=event.target.closest("[data-like]");if(like){likePost(like.dataset.like,like);return;}
  const reply=event.target.closest("[data-reply]");if(reply){openThread(reply.dataset.reply);return;}
  const share=event.target.closest("[data-share]");if(share){sharePost(share.dataset.share);return;}
  const report=event.target.closest("[data-report]");if(report){reportPost(report.dataset.report);}
 });
 const sentinelObserver=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)&&state.hasMore&&!state.loading)loadFeed(false);},{rootMargin:"500px 0px"});
 sentinelObserver.observe($("feed-sentinel"));
}
async function initialise(){
 bind();
 window.addEventListener("load",initGoogle);
 if(window.google?.accounts?.id)initGoogle();
 const saved=readSession();if(saved){state.session=saved;try{await api("discovery_feed",{mode:"for_you"});enterApp();}catch(e){logout();setStatus("auth-message",e.message,true);}}
}
window.addEventListener("DOMContentLoaded",initialise);
})();