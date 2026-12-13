(() => {
"use strict";
// Discovery V3 uses the unified CastDoo API. Auth remains on the retained Supabase Auth project; media bytes upload directly to Cloudflare R2.
const CONFIG = {
  api: "https://fugpeyjaxilvosneiuzf.supabase.co/functions/v1/castdoo-api",
  key: "sb_publishable_eVyq1r7UnEUrLueXXIhGDw_0R5pyo6S",
  authKey: "sb_publishable_E0oh5JkKpt69FrB4_1V_AQ_9uXgOgVr",
  firebaseApiKey: "AIzaSyBuNI9MYuqU341vJRiZ0liOihad_N3XkEY",
  googleClientId: "464964505379-adhjuamik8b98s9fhmg0ggpmbm6q12d9.apps.googleusercontent.com",
};
const $ = id => document.getElementById(id);
const state = {session:null,profileName:"Player",currentProfileId:"",mode:"for_you",query:"",cursor:null,hasMore:true,loading:false,pendingReset:false,activePost:null,seen:new Set(),searchTimer:null,googleInitialized:false,threadPollTimer:null,posts:[],view:"feed",profilePage:0,profileId:"",feedSnapshot:null,feedScrollY:0,selectedMedia:null,uploadedMedia:null,mediaObjectUrl:null};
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
 const r=await fetch("https://gpqvxqtqqsqfheecermk.supabase.co/functions/v1/castdoo-social",{method:"POST",headers:{"content-type":"application/json",apikey:CONFIG.authKey},body:JSON.stringify({action:"login",identifier:email,password})});
 const d=await r.json();if(!r.ok)throw new Error(d.message||d.error||d.msg||"SUPABASE_SIGN_IN_FAILED");
 const session=d.session;if(!session?.access_token)throw new Error("SUPABASE_SIGN_IN_FAILED");
 return {provider:"supabase",token:session.access_token,refreshToken:session.refresh_token,expiresAt:Date.now()+Number(session.expires_in||3600)*1000,email:d.user?.email||email,displayName:d.user?.user_metadata?.display_name||d.profile?.display_name||""};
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
   const r=await fetch("https://gpqvxqtqqsqfheecermk.supabase.co/auth/v1/token?grant_type=refresh_token",{method:"POST",headers:{"content-type":"application/json",apikey:CONFIG.authKey},body:JSON.stringify({refresh_token:s.refreshToken})});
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
async function enterApp(profileResult=null){
 $("auth-gate").hidden=true;$("discovery-app").hidden=false;
 const name=state.session?.displayName||state.session?.email?.split("@")[0]||"Player";state.profileName=name;
 $("user-name").textContent=name;$("user-avatar").textContent=initials(name);$("composer-avatar").textContent=initials(name);
 try{const result=profileResult||await api("discovery_my_profile");state.currentProfileId=result.profile?.id||"";}catch(e){setStatus("auth-message",e.message,true);$("discovery-app").hidden=true;$("auth-gate").hidden=false;return;}
 const restored=await restoreCachedFeed();
 if(restored)loadFeed(true,true).catch(e=>setStatus("feed-status",e.message,true));
 else loadFeed(true).catch(e=>setStatus("feed-status",e.message,true));
}
function logout(){state.session=null;sessionStorage.removeItem("castdoo.discovery.v3.session");$("discovery-app").hidden=true;$("auth-gate").hidden=false;setStatus("auth-message","Sign in with your CastDoo account. Discovery is currently in private beta.");}
async function signInEmail(event){
 event.preventDefault();const button=$("email-login");button.disabled=true;setStatus("auth-message","Signing in…");
 const email=$("login-email").value.trim(),password=$("login-password").value;
 try{
  let session;try{session=await firebasePassword(email,password);}catch(_){session=await supabasePassword(email,password);}
  storeSession(session);const mine=await api("discovery_my_profile");await enterApp(mine);
 }catch(e){setStatus("auth-message",e.message,true);}finally{button.disabled=false;}
}
function initGoogle(){
 if(state.googleInitialized||!window.google?.accounts?.id)return;
 state.googleInitialized=true;
 google.accounts.id.initialize({client_id:CONFIG.googleClientId,callback:async response=>{
  const button=$("google-sign-in");setStatus("auth-message","Checking your account…");
  try{const session=await googleCredential(response.credential);storeSession(session);const mine=await api("discovery_my_profile");await enterApp(mine);}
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

function validDiscoveryMediaUrl(raw){try{const url=new URL(String(raw||""));if(url.protocol!=="https:")return false;if(["castdoo-media-api.castdoo-dc.workers.dev","castdoo-data-api.castdoo-dc.workers.dev"].includes(url.hostname))return /^\/v1\/discovery\/[0-9a-f-]{36}$/i.test(url.pathname);return url.hostname==="b5c1d2e842281d0dc79fa58e1bb6f78f.r2.cloudflarestorage.com"&&/^\/castdoo-media\/discovery\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|gif|mp4|webm)$/i.test(url.pathname)&&url.searchParams.has("X-Amz-Signature");}catch(_){return false;}}
function postMediaHtml(raw,post={}){if(!validDiscoveryMediaUrl(raw))return "";const url=new URL(raw),type=String(post.media_mime_type||"").toLowerCase()||url.searchParams.get("type")||"",isVideo=post.media_type==="video"||type==="video/mp4"||type==="video/webm";if(isVideo)return '<div class="post-media post-video"><video controls playsinline preload="metadata"><source src="'+safe(url.href)+'" type="'+safe(type||"video/mp4")+'"></video></div>';return '<div class="post-media"><img src="'+safe(url.href)+'" alt="Post attachment" loading="lazy"></div>';}
function updateComposerState(){$("publish-post").disabled=!$("post-body").value.trim()&&!state.selectedMedia;}
function clearComposerMedia(){if(state.mediaObjectUrl)URL.revokeObjectURL(state.mediaObjectUrl);state.mediaObjectUrl=null;state.selectedMedia=null;state.uploadedMedia=null;$("media-file").value="";$("media-preview").innerHTML="";$("media-preview").hidden=true;$("remove-media").hidden=true;$("add-media").textContent="＋ Add photo or video";setStatus("media-status","");updateComposerState();}
async function optimizeImageForUpload(source){
 if(!source||!source.type.startsWith("image/")||source.type==="image/gif")return source;
 try{
  const bitmap=await createImageBitmap(source),maxEdge=1600;
  if(bitmap.width<=maxEdge&&bitmap.height<=maxEdge&&source.size<=3*1024*1024){bitmap.close?.();return source;}
  const scale=Math.min(1,maxEdge/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const context=canvas.getContext("2d",{alpha:true});if(!context){bitmap.close?.();return source;}
  context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",0.82));
  if(!blob||blob.size>=source.size)return source;
  return new File([blob],source.name.replace(/\\.[^.]+$/,"")+".webp",{type:"image/webp",lastModified:Date.now()});
 }catch(_){return source;}
}
async function uploadSelectedMedia(){if(state.uploadedMedia)return state.uploadedMedia;const original=state.selectedMedia;if(!original)return null;const isImage=["image/jpeg","image/png","image/webp","image/gif"].includes(original.type),isVideo=["video/mp4","video/webm"].includes(original.type);if((!isImage&&!isVideo)||original.size<1||original.size>(isVideo?100*1024*1024:15*1024*1024))throw new Error("Unsupported file or size. Images: up to 15 MB. MP4/WebM videos: up to 100 MB.");setStatus("media-status","Optimizing image for mobile…");const file=isImage?await optimizeImageForUpload(original):original;setStatus("media-status","Preparing secure R2 upload…");const token=await refreshSession();if(!token)throw new Error("Sign in to upload media.");const response=await fetch(CONFIG.api+"/media/upload",{method:"POST",headers:{apikey:CONFIG.key,authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({content_type:file.type,size_bytes:file.size})});const data=await response.json().catch(()=>({}));if(!response.ok||!data.upload_url||!String(data.media_url||"").startsWith("r2://"))throw new Error(data.message||data.error||"Could not prepare R2 upload.");const uploadUrl=new URL(data.upload_url);if(uploadUrl.protocol!=="https:"||uploadUrl.hostname!=="b5c1d2e842281d0dc79fa58e1bb6f78f.r2.cloudflarestorage.com")throw new Error("Discovery returned an unexpected storage endpoint.");setStatus("media-status","Uploading directly to Cloudflare R2…");const put=await fetch(data.upload_url,{method:"PUT",headers:{"Content-Type":file.type,...(data.upload_headers||{})},body:file});if(!put.ok)throw new Error("R2 upload failed ("+put.status+"). Try again.");state.uploadedMedia={media_url:data.media_url,media_object_key:data.media_object_key,content_type:data.media_mime_type||file.type,media_type:data.media_type};setStatus("media-status","Uploaded directly to R2 · ready to post");return state.uploadedMedia;}
async function deleteUploadedMedia(){/* Uploads are created only when publishing; an unposted selection stays local. */state.uploadedMedia=null;}
function selectComposerFile(file){if(!file)return;const isImage=["image/jpeg","image/png","image/webp","image/gif"].includes(file.type),isVideo=["video/mp4","video/webm"].includes(file.type),max=isVideo?100*1024*1024:15*1024*1024;if((!isImage&&!isVideo)||file.size<1||file.size>max){setStatus("media-status","Choose JPG, PNG, WebP, GIF (15 MB max) or MP4/WebM (100 MB max).",true);$("media-file").value="";return;}clearComposerMedia();state.selectedMedia=file;state.mediaObjectUrl=URL.createObjectURL(file);$("media-preview").innerHTML=isVideo?'<video controls playsinline preload="metadata" src="'+safe(state.mediaObjectUrl)+'"></video>':'<img src="'+safe(state.mediaObjectUrl)+'" alt="Selected post attachment">';$("media-preview").hidden=false;$("remove-media").hidden=false;$("add-media").textContent="Change media";setStatus("media-status",file.name+" · "+(file.size/1024/1024).toFixed(1)+" MB");updateComposerState();}

function postHtml(post){
 const author=post.author||{},name=author.display_name||author.username||"CastDoo creator";
 const handle=author.username?"@"+author.username:(author.public_id?"ID "+author.public_id:"");
 const body=safe(post.body||"").replace(/(https?:\/\/[^\s<]+)/g,'<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
 const liked=!!post.liked_by_me,own=!!state.currentProfileId&&post.author_profile_id===state.currentProfileId;
 const follow=own?"":'<button class="follow-inline '+(post.is_following?"following":"")+'" type="button" data-follow="'+safe(post.author_profile_id)+'" data-following="'+(post.is_following?"1":"0")+'">'+(post.is_following?"Following":"Follow")+'</button>';
 const menu=own?'<button class="post-menu" type="button" data-delete="'+safe(post.id)+'" aria-label="Delete post">···</button>':'<button class="post-menu" type="button" data-report="'+safe(post.id)+'" aria-label="Report post">···</button>';
 return '<article class="post" data-post-id="'+safe(post.id)+'">'+avatarHtml(author)+'<div class="post-main"><div class="post-head"><button class="creator-link" type="button" data-creator="'+safe(author.public_id||"")+'"><strong class="post-name">'+safe(name)+'</strong><span class="post-handle">'+safe(handle)+'</span></button>'+follow+'<span class="post-dot">·</span><time class="post-time">'+safe(timeLabel(post.created_at))+'</time>'+menu+'</div><div class="post-body">'+body+'</div>'+postMediaHtml(post.media_url,post)+'<div class="post-actions"><button class="post-action '+(liked?"liked":"")+'" type="button" data-like="'+safe(post.id)+'"><span>'+(liked?"♥":"♡")+'</span><b>'+Number(post.like_count||0)+'</b></button><button class="post-action" type="button" data-reply="'+safe(post.id)+'"><span>↩</span><b>'+Number(post.reply_count||0)+' · Discuss</b></button><button class="post-action" type="button" data-share="'+safe(post.id)+'"><span>↗</span><b>Share</b></button></div></div></article>';
}
function observePosts(){
 if(!("IntersectionObserver" in window))return;
 const observer=new IntersectionObserver(entries=>{
  const ids=entries.filter(e=>e.isIntersecting&&e.intersectionRatio>=.45).map(e=>e.target.dataset.postId).filter(id=>id&&!state.seen.has(id));
  const fresh=[...new Set(ids)];if(!fresh.length)return;
  fresh.forEach(id=>state.seen.add(id));
 },{threshold:[.45,.7]});
 document.querySelectorAll(".post[data-post-id]").forEach(el=>observer.observe(el));
}
function renderEmpty(){
 $("feed").innerHTML='<div class="empty-feed"><h2>'+(state.query?"No matching posts":"Your feed is just getting started")+'</h2><p>'+(state.query?"Try a different name, topic or phrase.":"Share the first idea or question. New conversations will appear here as the community grows.")+'</p><button type="button" id="empty-compose">Write the first post ↗</button></div>';
 $("empty-compose")?.addEventListener("click",()=>$("post-body").focus());
}
function renderPostCards(posts,append=true){
 const feed=$("feed");if(!append)feed.innerHTML="";
 for(let i=0;i<posts.length;i+=5){
  const group=posts.slice(i,i+5);if(!group.length)continue;
  const card=document.createElement("section");card.className="feed-card";
  card.innerHTML=group.map(postHtml).join("");
  feed.appendChild(card);
 }
 observePosts();
}
async function cacheDb(){
 return await new Promise((resolve,reject)=>{
  const request=indexedDB.open("castdoo-discovery-v3",1);
  request.onupgradeneeded=()=>request.result.createObjectStore("feeds",{keyPath:"key"});
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
 });
}
async function saveFeedCache(){
 if(!state.session||!window.indexedDB||state.view!=="feed")return;
 try{const db=await cacheDb(),tx=db.transaction("feeds","readwrite");
 tx.objectStore("feeds").put({key:(state.session.email||"account")+"|"+state.mode+"|"+state.query,posts:state.posts,cursor:state.cursor,hasMore:state.hasMore,mode:state.mode,query:state.query,scrollY:window.scrollY,updatedAt:Date.now()});
 }catch(_){}
}
async function restoreCachedFeed(){
 if(!state.session||!window.indexedDB)return false;
 try{
  const db=await cacheDb(),key=(state.session.email||"account")+"|"+state.mode+"|"+state.query;
  const cached=await new Promise((resolve,reject)=>{const tx=db.transaction("feeds","readonly"),req=tx.objectStore("feeds").get(key);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error);});
  if(!cached||!Array.isArray(cached.posts)||!cached.posts.length)return false;
  state.posts=cached.posts;state.cursor=cached.cursor||null;state.hasMore=!!cached.hasMore;
  renderPostCards(state.posts,false);
  window.scrollTo(0,0);
  return true;
 }catch(_){return false;}
}
async function loadFeed(reset=false,preserveExisting=false){
 if(state.loading){if(reset)state.pendingReset=true;return;}
 if(!reset&&(!state.hasMore||!state.cursor))return;
 const previousCursor=state.cursor,previousHasMore=state.hasMore;
 state.loading=true;$("loading-more").hidden=false;
 if(reset){state.cursor=null;state.hasMore=true;if(!preserveExisting){state.posts=[];$("feed").innerHTML='<div class="skeleton-post"><i></i><div><b></b><span></span><span></span></div></div><div class="skeleton-post"><i></i><div><b></b><span></span><span></span></div></div>';}setStatus("feed-status",preserveExisting?"Refreshing feed…":"");}
 try{
  const payload={mode:state.mode,query:state.query};if(!reset)payload.cursor=state.cursor;
  const data=await api("discovery_feed",payload),posts=Array.isArray(data.posts)?data.posts:[];
  if(reset&&preserveExisting){const known=new Set(posts.map(p=>p.id));state.posts=[...posts,...state.posts.filter(p=>!known.has(p.id))];renderPostCards(state.posts,false);}
  else if(reset){state.posts=posts;renderPostCards(posts,false);}
  else{
   const known=new Set(state.posts.map(p=>p.id));const fresh=posts.filter(p=>!known.has(p.id));
   state.posts.push(...fresh);renderPostCards(fresh,true);
  }
  state.cursor=data.next_cursor||null;state.hasMore=!!data.has_more&&!!state.cursor;
  setStatus("feed-status",posts.length?"":(state.query?"No matching posts.":""));
  if(!state.hasMore&&state.posts.length&&!reset){$("loading-more").hidden=true;const end=document.createElement("p");end.className="feed-status";end.style.textAlign="center";end.style.padding="20px";end.textContent="You're all caught up.";$("feed").appendChild(end);}
  await saveFeedCache();
  if(reset)window.scrollTo(0,0);
  if(!state.posts.length&&reset)renderEmpty();
 }catch(e){if(preserveExisting){state.cursor=previousCursor;state.hasMore=previousHasMore;}setStatus("feed-status",e.message,true);if(reset&&!preserveExisting)$("feed").innerHTML='<div class="empty-feed"><h2>Could not load Discovery</h2><p>'+safe(e.message)+'</p><button id="retry-feed" type="button">Try again</button></div>';$("retry-feed")?.addEventListener("click",()=>loadFeed(true,true));}
 finally{state.loading=false;$("loading-more").hidden=true;if(state.pendingReset){state.pendingReset=false;loadFeed(true);}}
}
async function followCreator(profileId,button){
 if(!profileId)return;const following=button.dataset.following==="1";button.disabled=true;
 try{
  await api(following?"unfollow":"follow",{target_profile_id:profileId});
  button.dataset.following=following?"0":"1";button.textContent=following?"Follow":"Following";button.classList.toggle("following",!following);
  state.posts.forEach(post=>{if(post.author_profile_id===profileId)post.is_following=!following;});
  document.querySelectorAll('[data-follow="'+CSS.escape(profileId)+'"]').forEach(el=>{el.dataset.following=following?"0":"1";el.textContent=following?"Follow":"Following";el.classList.toggle("following",!following);});
  await saveFeedCache();
 }catch(e){setStatus("feed-status",e.message,true);}finally{button.disabled=false;}
}
async function deletePost(id){
 if(!confirm("Delete this post? This cannot be undone."))return;
 try{await api("discovery_delete_post",{post_id:id});state.posts=state.posts.filter(post=>post.id!==id);renderPostCards(state.posts,false);await saveFeedCache();setStatus("feed-status","Post deleted.");}
 catch(e){setStatus("feed-status",e.message,true);}
}
async function openCreator(publicId){
 if(!publicId)return;
 state.feedScrollY=window.scrollY;state.feedSnapshot={html:$("feed").innerHTML,posts:state.posts,cursor:state.cursor,hasMore:state.hasMore,scrollY:state.feedScrollY,mode:state.mode,query:state.query};state.view="creator";
 history.pushState({view:"creator",publicId},"","?creator="+encodeURIComponent(publicId));
 setStatus("feed-status","Loading creator…");$("feed").innerHTML="";
 $("composer").hidden=true;$("search-row").hidden=true;$("feed-tabs").hidden=true;
 $("profile-back").hidden=false;$("page-title").textContent="Creator";$("page-description").textContent="Posts from this creator";
 try{
  const result=await api("creator_profile",{public_id:publicId}),profile=result.profile;
  if(!profile)throw new Error("Creator not found.");
  $("page-title").textContent=profile.display_name||profile.username||"Creator";
  $("page-description").textContent="@"+(profile.username||"creator")+" · "+Number(profile.followers_count||0)+" followers";
  const posts=await api("discovery_profile_posts",{profile_id:profile.id,page:0});
  state.view="creator";state.profileId=profile.id;state.profilePage=0;state.posts=posts.posts||[];
  renderPostCards(state.posts,false);setStatus("feed-status",state.posts.length?"":"This creator has not posted yet.");
 }catch(e){setStatus("feed-status",e.message,true);}
}
async function loadCreatorMore(){
 if(state.loading||!state.profileHasMore||!state.profileId)return;state.loading=true;$("loading-more").hidden=false;
 try{const result=await api("discovery_profile_posts",{profile_id:state.profileId,page:++state.profilePage});const fresh=(result.posts||[]).filter(p=>!state.posts.some(old=>old.id===p.id));state.posts.push(...fresh);renderPostCards(fresh,true);state.profileHasMore=!!result.has_more;}
 catch(e){setStatus("feed-status",e.message,true);}finally{state.loading=false;$("loading-more").hidden=true;}
}
function returnToFeed(){
 if(state.feedSnapshot){
  $("feed").innerHTML=state.feedSnapshot.html;state.posts=state.feedSnapshot.posts;state.cursor=state.feedSnapshot.cursor;state.hasMore=state.feedSnapshot.hasMore;state.mode=state.feedSnapshot.mode;state.query=state.feedSnapshot.query;
  $("composer").hidden=false;$("search-row").hidden=false;$("feed-tabs").hidden=false;$("profile-back").hidden=true;
  $("page-title").textContent="Discovery";$("page-description").textContent="Ideas, creators and conversations in one place.";
  const y=state.feedSnapshot.scrollY;state.view="feed";state.feedSnapshot=null;history.replaceState({view:"feed"},"",location.pathname);requestAnimationFrame(()=>window.scrollTo(0,y));
 }
}

async function publishPost(){
 const body=$("post-body").value.trim();if(!body&&!state.selectedMedia)return;
 const button=$("publish-post");button.disabled=true;button.textContent="Posting…";$("add-media").disabled=true;$("remove-media").disabled=true;
 try{const uploaded=await uploadSelectedMedia();const result=await api("discovery_create_post",{body,media_url:uploaded?.media_url||""});$("post-body").value="";$("character-count").textContent="0 / 2,000";if(result.post){const newPost={...result.post,media_url:result.post.media_url||uploaded?.media_url||null,author_profile_id:state.currentProfileId,liked_by_me:false,like_count:0,reply_count:0,is_following:false};state.posts.unshift(newPost);const card=document.createElement("section");card.className="feed-card";card.innerHTML=postHtml(newPost);$("feed").prepend(card);observePosts();window.scrollTo(0,0);await saveFeedCache();}clearComposerMedia();setStatus("feed-status","Post published.");}
 catch(e){setStatus("feed-status",e.message,true);}
 finally{button.innerHTML='Post <span>↗</span>';$("add-media").disabled=false;$("remove-media").disabled=false;updateComposerState();}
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
}
async function sendReply(event){
 event.preventDefault();const body=$("reply-body").value.trim();if(!body||!state.activePost)return;
 $("send-reply").disabled=true;
 try{await api("discovery_reply",{post_id:state.activePost,body});$("reply-body").value="";const item=state.posts.find(p=>p.id===state.activePost);if(item)item.reply_count=Number(item.reply_count||0)+1;await openThread(state.activePost);await saveFeedCache();}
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
 $("add-media").addEventListener("click",()=>$("media-file").click());
 $("media-file").addEventListener("change",async event=>{await deleteUploadedMedia();selectComposerFile(event.target.files?.[0]);});
 $("remove-media").addEventListener("click",async()=>{await deleteUploadedMedia();clearComposerMedia();});
 $("post-body").addEventListener("input",()=>{$("character-count").textContent=$("post-body").value.length.toLocaleString()+" / 2,000";updateComposerState();});
 $("refresh-feed").addEventListener("click",()=>loadFeed(true,true));
 $("profile-back").addEventListener("click",()=>history.back());
 window.addEventListener("scroll",()=>{if(state.view==="feed")saveFeedCache();},{passive:true});
 window.addEventListener("pagehide",()=>saveFeedCache());
 window.addEventListener("popstate",event=>{if(state.view==="creator")returnToFeed();});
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
  const follow=event.target.closest("[data-follow]");if(follow){followCreator(follow.dataset.follow,follow);return;}
  const del=event.target.closest("[data-delete]");if(del){deletePost(del.dataset.delete);return;}
  const creator=event.target.closest("[data-creator]");if(creator){openCreator(creator.dataset.creator);return;}
  const report=event.target.closest("[data-report]");if(report){reportPost(report.dataset.report);}
 });
 const sentinelObserver=new IntersectionObserver(entries=>{if(!entries.some(e=>e.isIntersecting)||state.loading)return;if(state.view==="creator")loadCreatorMore();else if(state.hasMore)loadFeed(false);},{rootMargin:"500px 0px"});
 sentinelObserver.observe($("feed-sentinel"));
}
async function initialise(){
 bind();
 window.addEventListener("load",initGoogle);
 if(window.google?.accounts?.id)initGoogle();
 const saved=readSession();if(saved){state.session=saved;try{const mine=await api("discovery_my_profile");await enterApp(mine);}catch(e){logout();setStatus("auth-message",e.message,true);}}
}
window.addEventListener("DOMContentLoaded",initialise);
})();