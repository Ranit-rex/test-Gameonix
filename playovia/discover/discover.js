(() => {
  const API = "https://gpqvxqtqqsqfheecermk.supabase.co/functions/v1/castdoo-servers";
  const API_KEY = "sb_publishable_E0oh5JkKpt69FrB4_1V_AQ_9uXgOgVr";
  const FIREBASE_CONFIG = {apiKey:"AIzaSyB_pZ9WfVSx2XHuDeSZ7VrwEr-Pz_m_2QM",authDomain:"play-hub-688e8.firebaseapp.com",databaseURL:"https://play-hub-688e8-default-rtdb.asia-southeast1.firebasedatabase.app",projectId:"play-hub-688e8",storageBucket:"play-hub-688e8.firebasestorage.app",messagingSenderId:"195222206861",appId:"1:195222206861:web:828a8cf16991f982a925c4"};
  const $ = s => document.querySelector(s);
  const state = {auth:null,user:null,playoviaUsername:"",servers:[],joined:[],server:null,channels:[],categories:[],roles:[],channel:null,messages:[],members:[],poll:null,memberPoll:null,loading:false,search:"",modalBusy:false};
  const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const initials = v => (String(v||"C").trim().slice(0,1)||"C").toUpperCase();
  const joined = id => state.joined.some(s=>s.id===id);
  function messageStatus(text,error=false){const e=$("#globalStatus");e.textContent=text||"";e.style.color=error?"#ef7777":"#9a9da5";}
  function gateStatus(text,error=false){const e=$("#authStatus");if(e){e.textContent=text;e.style.color=error?"#ef7777":"";}}
  async function api(action,params={}){
    if(!state.user)throw new Error("Sign in to continue.");
    const token=await state.user.getIdToken();
    const response=await fetch(API,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token,"apikey":API_KEY},body:JSON.stringify({action,...params})});
    const data=await response.json().catch(()=>({}));
    if(!response.ok||data.ok===false)throw new Error(data.error||"Community request failed.");
    return data;
  }
  function stopPoll(){if(state.poll){clearInterval(state.poll);state.poll=null;}if(state.memberPoll){clearInterval(state.memberPoll);state.memberPoll=null;}}
  function showApp(){
    $("#authGate").classList.add("hidden");$("#serverApp").classList.remove("hidden");
    $("#serverApp").classList.add("drawer-open");
    $("#userDisplayName").textContent=state.playoviaUsername||state.user.displayName||"Player";
    const avatar=$("#userAvatar");if(state.user.photoURL){avatar.src=state.user.photoURL;avatar.hidden=false;}else{avatar.removeAttribute("src");avatar.hidden=true;}
  }
  async function signIn(){
    const provider=new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({prompt:"select_account"});
    gateStatus("Opening Google sign in…");
    try{
      await state.auth.signInWithPopup(provider);
    }catch(e){
      const redirectCodes=["auth/popup-blocked","auth/operation-not-supported-in-this-environment","auth/web-storage-unsupported"];
      if(redirectCodes.includes(e.code)){
        try{gateStatus("Opening secure Google sign in…");await state.auth.signInWithRedirect(provider);return;}
        catch(redirectError){e=redirectError;}
      }
      gateStatus((e.code?e.code+": ":"")+e.message,true);
    }
  }
  async function loadServers(){
    try{
      const d=await api("list_servers");
      state.servers=Array.isArray(d.servers)?d.servers:[];
      state.joined=Array.isArray(d.joined)?d.joined.filter(s=>s&&s.id):[];
      renderRail();renderServerList();renderDiscoverCards();
    }catch(e){messageStatus(e.message,true);}
  }
  function allServers(){const map=new Map();state.joined.forEach(s=>map.set(s.id,s));state.servers.forEach(s=>{if(!map.has(s.id))map.set(s.id,s);});return [...map.values()];}
  function renderRail(){
    const items=allServers();$("#serverRailItems").innerHTML=items.map(s=>'<button class="rail-server '+(state.server?.id===s.id?"active":"")+'" data-server="'+esc(s.id)+'" title="'+esc(s.name)+'"><span>'+esc(initials(s.name))+'</span></button>').join("");
  }
  function renderServerList(){
    const items=state.joined;
    $("#serverList").innerHTML=items.length?items.map(s=>'<button class="server-list-item '+(state.server?.id===s.id?"active":"")+'" data-server="'+esc(s.id)+'"><span class="server-list-avatar">'+esc(initials(s.name))+'</span><span>'+esc(s.name)+'</span></button>').join(""):'<div class="inline-status" style="padding:8px">No joined servers yet.</div>';
  }
  function renderDiscoverCards(){
    const q=state.search.toLowerCase();
    const items=allServers().filter(s=>(s.name+" "+(s.description||"")).toLowerCase().includes(q));
    $("#serverCards").innerHTML=items.length?items.map(s=>'<article class="server-card"><div class="server-card-top"><div class="server-card-avatar">'+esc(initials(s.name))+'</div><div><h3>'+esc(s.name)+'</h3><div class="meta">'+Number(s.member_count||0).toLocaleString()+' members · '+esc(s.visibility||"public")+'</div></div></div><p>'+esc(s.description||"A CastDoo community. Join the conversation.")+'</p><button class="'+(joined(s.id)?"secondary-button":"primary-button")+'" data-server="'+esc(s.id)+'">'+(joined(s.id)?"Open server":"View community")+'</button></article>').join(""):'<div class="inline-status">No communities match this search.</div>';
  }
  function showDiscover(){
    stopPoll();state.server=null;state.channel=null;state.messages=[];
    $("#serverApp").classList.add("drawer-open");
    $("#discoverView").classList.remove("hidden");$("#serverView").classList.add("hidden");$("#channelNavigation").classList.add("hidden");
    $("#headerTitle").textContent="Discover communities";$("#headerSubtitle").textContent="Find a place to play and talk";
    $("#membersButton").hidden=true;$("#settingsButton").hidden=true;$("#membersPanel").classList.add("hidden");
    renderRail();renderServerList();renderDiscoverCards();
  }
  async function openServer(id){
    stopPoll();state.channel=null;state.messages=[];state.server=null;$("#serverApp").classList.add("drawer-open");$("#discoverView").classList.add("hidden");$("#serverView").classList.remove("hidden");$("#headerTitle").textContent="Loading server…";$("#headerSubtitle").textContent="";$("#channelNavigation").classList.remove("hidden");$("#channelNavigation").innerHTML='<p class="inline-status">Loading channels…</p>';
    $("#serverWelcome").classList.add("hidden");$("#channelPrompt").classList.remove("hidden");$("#chatView").classList.add("hidden");
    try{
      const d=await api("get_server",{server_id:id});
      if(!d.server||d.server.id!==id)throw new Error("SERVER_NOT_FOUND");
      state.server=d.server;
      state.channels=Array.isArray(d.channels)?d.channels:[];
      state.categories=Array.isArray(d.categories)?d.categories:[];
      state.roles=Array.isArray(d.roles)?d.roles:[];
      state.joined=state.joined.filter(s=>s&&s.id!==id||d.is_member);
      if(d.is_member&&!state.joined.some(s=>s.id===id))state.joined.push(d.server);
      $("#headerTitle").textContent=state.server.name;$("#headerSubtitle").textContent=Number(state.server.member_count||0)+" members";
      $("#serverWelcomeMark").textContent=initials(state.server.name);$("#serverWelcomeName").textContent=state.server.name;$("#serverWelcomeDescription").textContent=state.server.description||"A CastDoo community.";
      $("#joinServerButton").classList.toggle("hidden",!!d.is_member);
      $("#serverWelcome").classList.toggle("hidden",!!d.is_member);
      $("#channelPrompt").classList.toggle("hidden",!d.is_member);
      $("#membersButton").hidden=!d.is_member;$("#settingsButton").hidden=!d.is_member;
      renderRail();renderServerList();renderChannels(!!d.is_member);
      if(!d.is_member){$("#channelPrompt").classList.add("hidden");}
    }catch(e){
      const code=String(e.message||"");
      if(code==="SERVER_NOT_FOUND"){
        state.servers=state.servers.filter(s=>s.id!==id);
        state.joined=state.joined.filter(s=>s.id!==id);
        renderRail();renderServerList();renderDiscoverCards();
        messageStatus("This server no longer exists or is unavailable. The stale server entry was removed.",true);
      }else messageStatus(code||"Could not open this server.",true);
      showDiscover();
    }
  }
  function renderChannels(isMember){
    const nav=$("#channelNavigation");
    const categories=[...state.categories].sort((a,b)=>(a.position||0)-(b.position||0));
    const channels=[...state.channels].sort((a,b)=>(a.position||0)-(b.position||0));
    let html='<div class="channel-server-title"><strong>'+esc(state.server.name)+'</strong><button data-action="server-settings" title="Server settings">⋯</button></div>';
    const rendered=new Set();
    categories.forEach(cat=>{
      const grouped=channels.filter(ch=>String(ch.category_id||"")===String(cat.id));
      if(!grouped.length)return;
      grouped.forEach(ch=>rendered.add(ch.id));
      html+='<div class="category-label"><span>'+esc(cat.name)+'</span>'+(isMember?'<button data-add-channel="'+esc(cat.id)+'" title="Add channel">＋</button>':'')+'</div>';
      html+=grouped.map(ch=>'<button class="channel-item '+(state.channel?.id===ch.id?"active":"")+'" data-channel="'+esc(ch.id)+'" '+(!isMember?"disabled":"")+'><span class="hash">#</span><span>'+esc(ch.name)+'</span></button>').join("");
    });
    const ungrouped=channels.filter(ch=>!rendered.has(ch.id));
    if(ungrouped.length){
      html+='<div class="category-label"><span>'+(categories.length?"OTHER CHANNELS":"CHANNELS")+'</span>'+(isMember?'<button data-add-channel="" title="Add channel">＋</button>':'')+'</div>';
      html+=ungrouped.map(ch=>'<button class="channel-item '+(state.channel?.id===ch.id?"active":"")+'" data-channel="'+esc(ch.id)+'" '+(!isMember?"disabled":"")+'><span class="hash">#</span><span>'+esc(ch.name)+'</span></button>').join("");
    }
    if(!channels.length)html+='<p class="inline-status" style="padding:10px 12px">No channels have been created in this server yet.</p>';
    if(isMember)html+='<div class="category-label"><span>SERVER TOOLS</span><button data-action="add-category" title="Add category">＋</button></div>';
    nav.innerHTML=html;
  }
  async function selectChannel(id){
    const channel=state.channels.find(c=>c.id===id);if(!channel||!joined(state.server.id))return;
    state.channel=channel;state.messages=[];$("#serverApp").classList.remove("drawer-open");$("#serverWelcome").classList.add("hidden");$("#channelPrompt").classList.add("hidden");$("#chatView").classList.remove("hidden");
    $("#chatChannelName").textContent="# "+channel.name;$("#chatChannelTopic").textContent=channel.topic||"";$("#messageInput").placeholder="Message #"+channel.name;$("#messageInput").disabled=!!channel.read_only;$("#messageForm").querySelector("button[type=submit]").disabled=!!channel.read_only;$("#readOnlyLabel").hidden=!channel.read_only;
    renderChannels(true);await loadMessages();stopPoll();state.poll=setInterval(loadMessages,2500);
  }
  function renderMessages(){
    const list=$("#messagesList");
    if(!state.messages.length){list.innerHTML='<div class="empty-chat">No messages yet. Start the conversation.</div>';return;}
    list.innerHTML=state.messages.map(m=>{
      const p=m.profiles||{},name=p.username||p.display_name||"CastDoo member",avatar=p.avatar_url||"";
      const when=m.created_at?new Date(m.created_at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):"";
      return '<article class="message-row"><div class="message-avatar">'+(avatar?'<img src="'+esc(avatar)+'" alt="">':esc(initials(name)))+'</div><div class="message-body"><div class="message-meta"><strong>'+esc(name)+'</strong><time>'+esc(when)+'</time></div><div class="message-content">'+esc(m.content||"")+'</div></div></article>';
    }).join("");
    list.scrollTop=list.scrollHeight;
  }
  async function loadMessages(){
    if(!state.server||!state.channel||!joined(state.server.id))return;
    try{const d=await api("list_messages",{server_id:state.server.id,channel_id:state.channel.id,limit:60});state.messages=d.messages||[];renderMessages();}
    catch(e){messageStatus(e.message,true);}
  }
  async function joinServer(){
    if(!state.server)return;
    try{await api("join_server",{server_id:state.server.id});await loadServers();await openServer(state.server.id);}
    catch(e){messageStatus(e.message,true);}
  }
  function openModal(title,body,submitLabel,submit){
    const root=$("#modalRoot");root.innerHTML='<div class="modal-backdrop"><form class="modal-card" id="activeModal"><div class="modal-head"><h2>'+esc(title)+'</h2><button type="button" class="modal-close" data-modal-close>×</button></div>'+body+'<p class="modal-error" id="modalError"></p><div class="modal-actions"><button type="button" class="secondary-button" data-modal-close>Cancel</button><button class="primary-button" type="submit">'+esc(submitLabel)+'</button></div></form></div>';
    const form=$("#activeModal");form.addEventListener("submit",async e=>{e.preventDefault();if(state.modalBusy)return;state.modalBusy=true;const btn=form.querySelector('[type=submit]');btn.disabled=true;try{await submit(new FormData(form));root.innerHTML="";}catch(err){$("#modalError").textContent=err.message;}finally{state.modalBusy=false;btn.disabled=false;}});
    root.querySelectorAll("[data-modal-close]").forEach(b=>b.addEventListener("click",()=>root.innerHTML=""));
    root.querySelector(".modal-backdrop").addEventListener("click",e=>{if(e.target.classList.contains("modal-backdrop"))root.innerHTML="";});
  }
  function createServerModal(){
    openModal("Create a server",'<input class="modal-field" name="name" maxlength="80" minlength="2" placeholder="Server name" required><textarea class="modal-field" name="description" maxlength="500" rows="3" placeholder="Describe your community"></textarea><select class="modal-field" name="visibility"><option value="public">Public · Discoverable</option><option value="unlisted">Unlisted · Invite link only</option><option value="private">Private · Invite required</option></select>',"Create server",async fd=>{
      const d=await api("create_server",{name:String(fd.get("name")||"").trim(),description:String(fd.get("description")||"").trim(),visibility:fd.get("visibility"),discoverable:fd.get("visibility")==="public"});await loadServers();await openServer(d.server.id);
    });
  }
  function inviteModal(){
    openModal("Join with an invite",'<input class="modal-field" name="code" maxlength="16" placeholder="Enter invite code" required>',"Join server",async fd=>{
      let code=String(fd.get("code")||"").trim();try{if(code.includes("://"))code=new URL(code).searchParams.get("invite")||code;}catch(_){}const d=await api("join_invite",{code:code.toUpperCase()});await loadServers();await openServer(d.server_id);
    });
  }
  function settingsModal(){
    if(!state.server)return;
    const body='<label class="section-label">SERVER NAME</label><input class="modal-field" name="name" maxlength="80" value="'+esc(state.server.name)+'" required><label class="section-label">DESCRIPTION</label><textarea class="modal-field" name="description" maxlength="500" rows="2">'+esc(state.server.description||"")+'</textarea><div class="modal-actions"><button type="button" class="secondary-button" data-settings-action="invite">Create invite</button><button type="button" class="secondary-button" data-settings-action="category">Add category</button><button type="button" class="secondary-button" data-settings-action="role">Create role</button></div><div class="modal-actions"><button type="button" class="secondary-button" data-settings-action="leave">Leave server</button><button type="button" class="secondary-button" data-settings-action="delete" style="color:#ef7777">Delete server</button></div>';
    openModal("Server settings",body,"Save changes",async fd=>{await api("update_server",{server_id:state.server.id,name:String(fd.get("name")||"").trim(),description:String(fd.get("description")||"").trim()});await openServer(state.server.id);});
    $("#activeModal").querySelectorAll("[data-settings-action]").forEach(btn=>btn.addEventListener("click",async()=>{
      const action=btn.dataset.settingsAction;try{
        if(action==="invite"){const d=await api("create_invite",{server_id:state.server.id});const code=d.invite.code;const link=location.origin+location.pathname+"?invite="+encodeURIComponent(code);await navigator.clipboard?.writeText(link);$("#modalError").textContent="Invite link copied: "+code;}
        if(action==="category"){const name=prompt("Category name");if(name){await api("create_category",{server_id:state.server.id,name});await openServer(state.server.id);$("#modalRoot").innerHTML="";}}
        if(action==="role"){const name=prompt("Role name");if(name){await api("create_role",{server_id:state.server.id,name,permissions:["View channels","Send messages"]});$("#modalError").textContent="Role created."}}
        if(action==="leave"){if(!confirm("Leave this server?"))return;await api("leave_server",{server_id:state.server.id});$("#modalRoot").innerHTML="";await loadServers();showDiscover();}
        if(action==="delete"){if(!confirm("Delete this server for everyone?"))return;await api("delete_server",{server_id:state.server.id});$("#modalRoot").innerHTML="";await loadServers();showDiscover();}
      }catch(e){$("#modalError").textContent=e.message;}
    }));
  }
  function renderMemberList(){
    $("#membersList").innerHTML=state.members.map(m=>{const p=m.profiles||{},role=m.castdoo_server_roles||{},name=m.nickname||p.username||p.display_name||"Member";return '<div class="member-row">'+(p.avatar_url?'<img src="'+esc(p.avatar_url)+'" alt="">':'<div class="member-avatar">'+esc(initials(name))+'</div>')+'<div><strong>'+esc(name)+'</strong><small>'+esc(role.name||"Member")+'</small></div></div>';}).join("")||'<p class="inline-status">No members found.</p>';
  }
  async function showMembers(){
    if(!state.server)return;
    $("#membersPanel").classList.remove("hidden");
    const serverId=state.server.id;
    const refresh=async()=>{try{const d=await api("list_members",{server_id:serverId});if(state.server?.id!==serverId||$("#membersPanel").classList.contains("hidden"))return;state.members=d.members||[];renderMemberList();}catch(e){messageStatus(e.message,true);}};
    await refresh();
    if(state.memberPoll)clearInterval(state.memberPoll);
    state.memberPoll=setInterval(refresh,10000);
  }
  async function addChannel(categoryId){
    const name=prompt("Channel name");if(!name)return;
    try{await api("create_channel",{server_id:state.server.id,name,category_id:categoryId||null});await openServer(state.server.id);}
    catch(e){messageStatus(e.message,true);}
  }
  async function handleAction(action){
    try{
      if(action==="create-server")createServerModal();
      else if(action==="join-invite")inviteModal();
      else if(action==="show-discover")showDiscover();
      else if(action==="toggle-drawer")$("#serverApp").classList.toggle("drawer-open");
      else if(action==="close-drawer")$("#serverApp").classList.remove("drawer-open");
      else if(action==="refresh")await loadServers();
      else if(action==="join-server")await joinServer();
      else if(action==="server-settings")settingsModal();
      else if(action==="members")await showMembers();
      else if(action==="close-members"){$("#membersPanel").classList.add("hidden");if(state.memberPoll){clearInterval(state.memberPoll);state.memberPoll=null;}}
      else if(action==="add-category"){const name=prompt("Category name");if(name){await api("create_category",{server_id:state.server.id,name});await openServer(state.server.id);}}
      else if(action==="sign-out"){await state.auth.signOut();}
    }catch(e){messageStatus(e.message,true);}
  }
  document.addEventListener("click",e=>{
    const action=e.target.closest("[data-action]");if(action){handleAction(action.dataset.action);return;}
    const server=e.target.closest("[data-server]");if(server){openServer(server.dataset.server);return;}
    const channel=e.target.closest("[data-channel]");if(channel){selectChannel(channel.dataset.channel);return;}
    const add=e.target.closest("[data-add-channel]");if(add){addChannel(add.dataset.addChannel);return;}
  });
  $("#serverSearch").addEventListener("input",e=>{state.search=e.target.value;renderDiscoverCards();});
  $("#messageForm").addEventListener("submit",async e=>{
    e.preventDefault();const input=$("#messageInput"),content=input.value.trim();if(!content||!state.server||!state.channel)return;
    input.value="";
    try{await api("send_message",{server_id:state.server.id,channel_id:state.channel.id,content});await loadMessages();}
    catch(err){messageStatus(err.message,true);input.value=content;}
  });
  async function init(){
    // Fail closed: never expose community content before Firebase confirms a session.
    $("#authGate").classList.remove("hidden");
    $("#serverApp").classList.add("hidden");
    try{
      if(!firebase.apps.length)firebase.initializeApp(FIREBASE_CONFIG);
      state.auth=firebase.auth();
      try{await state.auth.getRedirectResult();}catch(redirectError){gateStatus((redirectError.code?redirectError.code+": ":"")+redirectError.message,true);}
      state.auth.onAuthStateChanged(async user=>{
        state.user=user;
        if(!user){stopPoll();$("#serverApp").classList.add("hidden");$("#authGate").classList.remove("hidden");gateStatus("Sign in with your Playovia Google account to continue.");return;}
        try{const profileSnap=await firebase.firestore().collection("users").doc(user.uid).get();const profileData=profileSnap.exists?(profileSnap.data()||{}):{};state.playoviaUsername=String(profileData.username||"").trim().slice(0,24);if(/^[a-zA-Z0-9_.]{3,24}$/.test(state.playoviaUsername))await api("sync_profile",{username:state.playoviaUsername});}catch(profileError){console.warn("Discovery profile sync:",profileError);}
        showApp();await loadServers();
        const params=new URLSearchParams(location.search);const invite=params.get("invite")||params.get("serverInvite");
        if(invite){try{const d=await api("join_invite",{code:invite});history.replaceState({},"",location.pathname);await loadServers();await openServer(d.server_id);}catch(e){messageStatus(e.message,true);}}
      });
      $("#signInButton").addEventListener("click",signIn);
    }catch(e){gateStatus("Playovia sign in could not start: "+e.message,true);}
  }
  init();
})();