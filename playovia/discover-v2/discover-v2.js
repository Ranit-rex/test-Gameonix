(() => {
  "use strict";
  const CONFIG = {
    api: "https://gpqvxqtqqsqfheecermk.supabase.co/functions/v1/castdoo-servers",
    key: "sb_publishable_E0oh5JkKpt69FrB4_1V_AQ_9uXgOgVr",
    firebase: {apiKey:"AIzaSyB_pZ9WfVSx2XHuDeSZ7VrwEr-Pz_m_2QM",authDomain:"play-hub-688e8.firebaseapp.com",databaseURL:"https://play-hub-688e8-default-rtdb.asia-southeast1.firebasedatabase.app",projectId:"play-hub-688e8",storageBucket:"play-hub-688e8.firebasestorage.app",messagingSenderId:"195222206861",appId:"1:195222206861:web:828a8cf16991f982a925c4"}
  };
  const $ = (selector, root=document) => root.querySelector(selector);
  const state = {auth:null,user:null,servers:[],joined:[],activeServer:null,channels:[],categories:[],roles:[],activeChannel:null,messages:[],poll:null,search:"",loading:false,profileName:""};
  const safe = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
  const initial = value => (String(value || "P").trim()[0] || "P").toUpperCase();
  const isJoined = id => state.joined.some(server => server.id === id);
  const status = (selector, message, error=false) => {const node=$(selector);if(node){node.textContent=message||"";node.style.color=error?"#e6a1a1":"";}};
  function stopPolling(){if(state.poll){clearInterval(state.poll);state.poll=null;}}
  async function request(action, params={}) {
    if(!state.user) throw new Error("Sign in to continue.");
    const token=await state.user.getIdToken();
    const response=await fetch(CONFIG.api,{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token,"apikey":CONFIG.key},body:JSON.stringify({action,...params})});
    const payload=await response.json().catch(()=>({}));
    if(!response.ok || payload.ok===false) throw new Error(payload.error || "The community request failed.");
    return payload;
  }
  function enterWorkspace(user) {
    $("#auth-screen").hidden=true;
    $("#workspace").hidden=false;
    $("#workspace").classList.add("drawer-open");
    const name=state.profileName || user.displayName || "Player";
    $("#account-name").textContent=name;
    $("#account-avatar").textContent=initial(name);
    $("#user-initial").textContent=initial(name);
  }
  function leaveWorkspace() {
    stopPolling();
    state.user=null;state.activeServer=null;state.activeChannel=null;
    $("#workspace").hidden=true;
    $("#auth-screen").hidden=false;
    status("#auth-message","Sign in with your Playovia Google account to continue.");
  }
  async function beginGoogleSignIn() {
    const provider=new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({prompt:"select_account"});
    const mobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const button=$("#google-sign-in");button.disabled=true;
    status("#auth-message",mobile?"Opening Google account sign in…":"Connecting to Google…");
    try {
      if(mobile) { await state.auth.signInWithRedirect(provider); return; }
      await state.auth.signInWithPopup(provider);
    } catch(error) {
      const redirectable=["auth/popup-blocked","auth/operation-not-supported-in-this-environment","auth/web-storage-unsupported","auth/cancelled-popup-request"];
      if(redirectable.includes(error.code)) {
        try {status("#auth-message","Switching to secure Google sign in…");await state.auth.signInWithRedirect(provider);return;}
        catch(redirectError){error=redirectError;}
      }
      status("#auth-message",(error.code?error.code+": ":"")+error.message,true);
      button.disabled=false;
    }
  }
  async function loadCommunities() {
    status("#explore-message","Loading communities…");
    try {
      const data=await request("list_servers");
      state.servers=Array.isArray(data.servers)?data.servers:[];
      state.joined=Array.isArray(data.joined)?data.joined.filter(Boolean):[];
      renderServers();renderCommunityCards();
      status("#registry-status","NEON REGISTRY · SYNCED");
      status("#explore-message",state.servers.length?"":"No public communities are available yet.");
    } catch(error) {status("#registry-status","NEON REGISTRY · OFFLINE");status("#explore-message",error.message,true);$("#community-grid").innerHTML="";}
  }
  function combinedServers() {
    const map=new Map();
    state.joined.forEach(server=>{if(server?.id)map.set(server.id,server);});
    state.servers.forEach(server=>{if(server?.id&&!map.has(server.id))map.set(server.id,server);});
    return [...map.values()];
  }
  function renderServers() {
    const servers=state.joined;
    $("#joined-servers").innerHTML=servers.length?servers.map(server=>'<button class="server-entry '+(state.activeServer?.id===server.id?"active":"")+'" type="button" data-open-server="'+safe(server.id)+'"><span class="server-entry-icon">'+safe(initial(server.name))+'</span><span>'+safe(server.name)+'</span></button>').join(""):'<p class="muted">No joined communities yet. Explore and join one.</p>';
    $("#server-rail-items").innerHTML=servers.map(server=>'<button class="rail-server '+(state.activeServer?.id===server.id?"active":"")+'" type="button" data-open-server="'+safe(server.id)+'" title="'+safe(server.name)+'">'+safe(initial(server.name))+'</button>').join("");
  }
  function renderCommunityCards() {
    const query=state.search.toLowerCase();
    const visible=state.servers.filter(server=>(server.name+" "+(server.description||"")).toLowerCase().includes(query));
    $("#community-grid").innerHTML=visible.length?visible.map(server=>{
      const member=isJoined(server.id);
      return '<article class="community-card"><div class="card-head"><span class="card-emblem">'+safe(initial(server.name))+'</span><div><h3>'+safe(server.name)+'</h3><div class="card-meta">'+Number(server.member_count||0).toLocaleString()+' members · '+safe(server.visibility||"public")+'</div></div></div><p>'+safe(server.description||"A community for players to meet and chat.")+'</p><div class="card-actions"><span class="card-tag">PLAYOVIA COMMUNITY</span><button class="button '+(member?"button-quiet":"button-primary")+'" type="button" data-open-server="'+safe(server.id)+'">'+(member?"Open space":"View space")+'</button></div></article>';
    }).join(""):'<p class="muted">No communities match that search.</p>';
  }
  function showExplore() {
    stopPolling();state.activeServer=null;state.activeChannel=null;
    $("#server-settings").hidden=true;$("#server-members").hidden=true;$("#server-invite").hidden=true;
    $("#explore-view").hidden=false;$("#community-view").hidden=true;$("#channel-tree").hidden=true;
    $("#view-title").textContent="Explore communities";$("#view-subtitle").textContent="Find a place to play and talk";
    $("#workspace").classList.add("drawer-open");renderServers();renderCommunityCards();
  }
  async function openCommunity(id) {
    stopPolling();state.activeServer=null;state.activeChannel=null;state.channels=[];state.categories=[];
    $("#explore-view").hidden=true;$("#community-view").hidden=false;$("#community-intro").hidden=true;$("#choose-channel").hidden=true;$("#conversation").hidden=true;
    $("#channel-tree").hidden=false;$("#channel-tree").innerHTML='<p class="muted">Loading channels…</p>';
    $("#view-title").textContent="Loading community…";$("#view-subtitle").textContent="";
    try {
      const data=await request("get_server",{server_id:id});
      if(!data.server || data.server.id!==id) throw new Error("This community is no longer available.");
      state.activeServer=data.server;state.channels=Array.isArray(data.channels)?data.channels:[];state.categories=Array.isArray(data.categories)?data.categories:[];state.roles=Array.isArray(data.roles)?data.roles:[];
      $("#server-settings").hidden=!data.is_member;$("#server-members").hidden=!data.is_member;$("#server-invite").hidden=!data.is_member;
      if(data.is_member && !isJoined(id))state.joined.push(data.server);
      state.joined=state.joined.filter(server=>server.id!==id || data.is_member);
      $("#view-title").textContent=data.server.name;$("#view-subtitle").textContent=Number(data.server.member_count||0)+" members";
      $("#community-emblem").textContent=initial(data.server.name);$("#community-name").textContent=data.server.name;$("#community-description").textContent=data.server.description||"A place for players to meet and chat.";
      $("#join-community").hidden=!!data.is_member;
      $("#community-intro").hidden=!!data.is_member;
      $("#choose-channel").hidden=!data.is_member;
      renderChannelTree(!!data.is_member);renderServers();
      if(window.matchMedia("(max-width: 620px)").matches)$("#workspace").classList.add("drawer-open");
    } catch(error) {showExplore();status("#app-message",error.message,true);}
  }
  function renderChannelTree(isMember) {
    const root=$("#channel-tree");
    const categories=[...state.categories].sort((a,b)=>(a.position||0)-(b.position||0));
    const channels=[...state.channels].sort((a,b)=>(a.position||0)-(b.position||0));
    let html='<div class="tree-server"><span>'+safe(state.activeServer.name)+'</span><div class="tree-tools">'+(isMember?'<button type="button" data-add-category title="Add category">＋</button><button type="button" data-add-channel="" title="Add channel">#＋</button>':'')+'</div></div>';
    const rendered=new Set();
    categories.forEach(category=>{
      const group=channels.filter(channel=>String(channel.category_id||"")===String(category.id));
      if(!group.length)return;
      group.forEach(channel=>rendered.add(channel.id));
      html+='<div class="tree-category"><span>'+safe(category.name)+'</span>'+(isMember?'<button type="button" data-add-channel="'+safe(category.id)+'" title="Add channel">＋</button>':'')+'</div>';
      html+=group.map(channel=>'<button class="channel-entry '+(state.activeChannel?.id===channel.id?"active":"")+'" type="button" data-open-channel="'+safe(channel.id)+'" '+(!isMember?"disabled":"")+'><span class="hash">#</span>'+safe(channel.name)+'</button>').join("");
    });
    const ungrouped=channels.filter(channel=>!rendered.has(channel.id));
    if(ungrouped.length){html+='<div class="tree-category"><span>CHANNELS</span>'+(isMember?'<button type="button" data-add-channel="" title="Add channel">＋</button>':'')+'</div>';html+=ungrouped.map(channel=>'<button class="channel-entry '+(state.activeChannel?.id===channel.id?"active":"")+'" type="button" data-open-channel="'+safe(channel.id)+'" '+(!isMember?"disabled":"")+'><span class="hash">#</span>'+safe(channel.name)+'</button>').join("");}
    if(!channels.length)html+='<p class="muted">No channels have been created in this community.</p>';
    root.innerHTML=html;
  }
  async function openChannel(id) {
    const channel=state.channels.find(item=>item.id===id);
    if(!channel || !state.activeServer || !isJoined(state.activeServer.id))return;
    state.activeChannel=channel;state.messages=[];
    $("#workspace").classList.remove("drawer-open");
    $("#community-intro").hidden=true;$("#choose-channel").hidden=true;$("#conversation").hidden=false;
    $("#channel-name").textContent="# "+channel.name;$("#channel-topic").textContent=channel.topic||"";
    $("#message-input").placeholder="Message #"+channel.name;$("#message-input").disabled=!!channel.read_only;
    $("#conversation").querySelector("button[type=submit]").disabled=!!channel.read_only;
    $("#channel-readonly").hidden=!channel.read_only;
    renderChannelTree(true);await loadMessages();stopPolling();state.poll=setInterval(loadMessages,4000);
  }
  async function loadMessages() {
    if(!state.activeServer || !state.activeChannel || !isJoined(state.activeServer.id))return;
    try {
      const data=await request("list_messages",{server_id:state.activeServer.id,channel_id:state.activeChannel.id,limit:60});
      state.messages=Array.isArray(data.messages)?data.messages:[];
      status("#registry-status","R2 MESSAGES · SYNCED");
      const list=$("#message-list");
      list.innerHTML=state.messages.length?state.messages.map(message=>{
        const profile=message.profiles||{};const name=profile.username||profile.display_name||"Community member";
        const time=message.created_at?new Date(message.created_at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):"";
        return '<article class="message-item"><span class="message-avatar">'+safe(initial(name))+'</span><div class="message-content"><div class="message-meta"><strong>'+safe(name)+'</strong><time>'+safe(time)+'</time></div><div class="message-text">'+safe(message.content)+'</div></div></article>';
      }).join(""):'<p class="empty-chat">No messages yet. Start the conversation.</p>';
      list.scrollTop=list.scrollHeight;
    } catch(error) {status("#registry-status","R2 MESSAGES · OFFLINE",true);status("#app-message",error.message,true);}
  }
  function addCategoryDialog() {
    showDialog("Create category",'<input name="name" maxlength="60" minlength="2" placeholder="Category name" required>',"Create",async form=>{
      const id=state.activeServer.id;
      await request("create_category",{server_id:id,name:String(form.get("name")||"").trim()});
      await openCommunity(id);
    });
  }
  function addChannelDialog(categoryId="") {
    showDialog("Create channel",'<input name="name" maxlength="60" minlength="2" placeholder="Channel name" required><input name="topic" maxlength="120" placeholder="Channel topic (optional)">',"Create",async form=>{
      const id=state.activeServer.id;
      await request("create_channel",{server_id:id,name:String(form.get("name")||"").trim(),topic:String(form.get("topic")||"").trim(),category_id:categoryId||null});
      await openCommunity(id);
    });
  }
  function createRoleDialog() {
    const id=state.activeServer.id;
    showDialog("Create role",'<input name="name" maxlength="40" minlength="2" placeholder="Role name" required><p class="muted">Default permissions: view channels and send messages.</p>',"Create role",async form=>{
      await request("create_role",{server_id:id,name:String(form.get("name")||"").trim(),permissions:["View channels","Send messages"]});
      await openCommunity(id);
    });
  }
  async function showMembersDialog() {
    try {
      const data=await request("list_members",{server_id:state.activeServer.id});
      const members=Array.isArray(data.members)?data.members:[];
      const rows=members.map(member=>{
        const profile=member.profiles||{},role=member.castdoo_server_roles||{};
        const name=member.nickname||profile.username||profile.display_name||"Member";
        return '<div class="registry-member"><span class="member-avatar">'+safe(initial(name))+'</span><span><strong>'+safe(name)+'</strong><small>'+safe(role.name||"Member")+'</small></span></div>';
      }).join("")||'<p class="muted">No members found.</p>';
      showDialog("Community members",'<div class="registry-members">'+rows+'</div>',"Done",async()=>{});
    } catch(error) {status("#app-message",error.message,true);}
  }
  function serverSettingsDialog() {
    if(!state.activeServer)return;
    const id=state.activeServer.id;
    const visibility=state.activeServer.visibility||"public";
    const fields='<label class="field-label">Name</label><input name="name" maxlength="80" value="'+safe(state.activeServer.name)+'" required><label class="field-label">Description</label><textarea name="description" maxlength="500" rows="3">'+safe(state.activeServer.description||"")+'</textarea><label class="field-label">Visibility</label><select name="visibility"><option value="public" '+(visibility==="public"?"selected":"")+'>Public</option><option value="unlisted" '+(visibility==="unlisted"?"selected":"")+'>Unlisted</option><option value="private" '+(visibility==="private"?"selected":"")+'>Private</option></select><div class="settings-actions"><button type="button" class="button button-quiet" data-settings-action="invite">Create invite</button><button type="button" class="button button-quiet" data-settings-action="role">Create role</button><button type="button" class="button button-quiet" data-settings-action="leave">Leave community</button><button type="button" class="danger-link" data-settings-action="delete">Delete community</button></div>';
    showDialog("Community settings",fields,"Save",async form=>{
      await request("update_server",{server_id:id,name:String(form.get("name")||"").trim(),description:String(form.get("description")||"").trim(),visibility:form.get("visibility")});
      await openCommunity(id);
    });
    $("#active-dialog").querySelectorAll("[data-settings-action]").forEach(button=>button.addEventListener("click",async()=>{
      const action=button.dataset.settingsAction;
      try {
        if(action==="invite"){
          const data=await request("create_invite",{server_id:id});
          const code=data.invite?.code||data.code;
          if(!code)throw new Error("No invite code was returned.");
          const link=location.origin+location.pathname+"?invite="+encodeURIComponent(code);
          try{await navigator.clipboard.writeText(link);$("#dialog-error").textContent="Invite link copied.";}catch(_){$("#dialog-error").textContent="Invite code: "+code;}
        } else if(action==="role"){createRoleDialog();}
        else if(action==="leave"){
          if(!confirm("Leave this community?"))return;
          await request("leave_server",{server_id:id});$("#dialog-root").innerHTML="";await loadCommunities();showExplore();
        } else if(action==="delete"){
          if(!confirm("Delete this community for everyone? This cannot be undone."))return;
          await request("delete_server",{server_id:id});$("#dialog-root").innerHTML="";await loadCommunities();showExplore();
        }
      } catch(error){$("#dialog-error").textContent=error.message;}
    }));
  }
  async function joinCommunity() {
    if(!state.activeServer)return;
    try {await request("join_server",{server_id:state.activeServer.id});await loadCommunities();await openCommunity(state.activeServer.id);}
    catch(error){status("#app-message",error.message,true);}
  }
  function showDialog(title,fields,submitLabel,callback) {
    const root=$("#dialog-root");
    root.innerHTML='<div class="dialog-backdrop"><form class="dialog" id="active-dialog"><h2>'+safe(title)+'</h2>'+fields+'<p class="dialog-error" id="dialog-error"></p><div class="dialog-actions"><button class="button button-quiet" type="button" data-close-dialog>Cancel</button><button class="button button-primary" type="submit">'+safe(submitLabel)+'</button></div></form></div>';
    const form=$("#active-dialog");
    form.addEventListener("submit",async event=>{
      event.preventDefault();const button=form.querySelector('[type=submit]');button.disabled=true;
      try {await callback(new FormData(form));root.innerHTML="";}
      catch(error){$("#dialog-error").textContent=error.message;button.disabled=false;}
    });
    root.querySelectorAll("[data-close-dialog]").forEach(button=>button.addEventListener("click",()=>root.innerHTML=""));
    root.querySelector(".dialog-backdrop").addEventListener("click",event=>{if(event.target.classList.contains("dialog-backdrop"))root.innerHTML="";});
  }
  function createCommunityDialog() {
    showDialog("Create a community",'<input name="name" maxlength="80" minlength="2" placeholder="Community name" required><textarea name="description" maxlength="500" rows="3" placeholder="What is this community about?"></textarea><select name="visibility"><option value="public">Public and discoverable</option><option value="unlisted">Unlisted</option><option value="private">Private</option></select>',"Create",async form=>{
      const data=await request("create_server",{name:String(form.get("name")||"").trim(),description:String(form.get("description")||"").trim(),visibility:form.get("visibility"),discoverable:form.get("visibility")==="public"});
      await loadCommunities();await openCommunity(data.server.id);
    });
  }
  function inviteDialog() {
    showDialog("Join with an invite",'<input name="code" maxlength="32" placeholder="Invite code" required>',"Join",async form=>{
      const data=await request("join_invite",{code:String(form.get("code")||"").trim().toUpperCase()});
      await loadCommunities();await openCommunity(data.server_id);
    });
  }
  async function sendMessage(event) {
    event.preventDefault();const input=$("#message-input");const content=input.value.trim();
    if(!content || !state.activeServer || !state.activeChannel)return;
    input.value="";
    try {await request("send_message",{server_id:state.activeServer.id,channel_id:state.activeChannel.id,content});await loadMessages();}
    catch(error){input.value=content;status("#app-message",error.message,true);}
  }
  async function initialise() {
    $("#auth-screen").hidden=false;$("#workspace").hidden=true;
    try {
      if(!firebase.apps.length)firebase.initializeApp(CONFIG.firebase);
      state.auth=firebase.auth();
      try {await state.auth.getRedirectResult();} catch(error){status("#auth-message",(error.code?error.code+": ":"")+error.message,true);}
      $("#google-sign-in").addEventListener("click",beginGoogleSignIn);
      state.auth.onAuthStateChanged(async user=>{
        state.user=user;
        if(!user){leaveWorkspace();return;}
        try {
          const snapshot=await firebase.firestore().collection("users").doc(user.uid).get();
          const profile=snapshot.exists?(snapshot.data()||{}):{};
          state.profileName=String(profile.username||"").trim().slice(0,24);
          if(/^[A-Za-z0-9_.]{3,24}$/.test(state.profileName))await request("sync_profile",{username:state.profileName});
        } catch(error) {console.warn("Profile sync unavailable:",error);}
        enterWorkspace(user);await loadCommunities();
        const invite=new URLSearchParams(location.search).get("invite");
        if(invite){try{const data=await request("join_invite",{code:invite});history.replaceState({},"",location.pathname);await loadCommunities();await openCommunity(data.server_id);}catch(error){status("#app-message",error.message,true);}}
      });
    } catch(error) {status("#auth-message","Playovia sign in could not start: "+error.message,true);}
  }
  document.addEventListener("click",event=>{
    const server=event.target.closest("[data-open-server]");
    if(server){openCommunity(server.dataset.openServer);return;}
    const channel=event.target.closest("[data-open-channel]");
    if(channel){openChannel(channel.dataset.openChannel);return;}
    const addChannel=event.target.closest("[data-add-channel]");
    if(addChannel){addChannelDialog(addChannel.dataset.addChannel||"");return;}
    if(event.target.closest("[data-add-category]")){addCategoryDialog();return;}
  });
  $("#show-discover").addEventListener("click",showExplore);
  $("#server-settings").addEventListener("click",serverSettingsDialog);
  $("#server-members").addEventListener("click",showMembersDialog);
  $("#server-invite").addEventListener("click",async()=>{
    try {
      const data=await request("create_invite",{server_id:state.activeServer.id});
      const code=data.invite?.code||data.code;if(!code)throw new Error("No invite code was returned.");
      const link=location.origin+location.pathname+"?invite="+encodeURIComponent(code);
      try{await navigator.clipboard.writeText(link);status("#app-message","Invite link copied.");}catch(_){status("#app-message","Invite code: "+code);}
    } catch(error){status("#app-message",error.message,true);}
  });
  $("#toggle-sidebar").addEventListener("click",()=>$("#workspace").classList.toggle("drawer-open"));
  $("#create-server").addEventListener("click",createCommunityDialog);
  $("#add-server").addEventListener("click",createCommunityDialog);
  $("#join-invite").addEventListener("click",inviteDialog);
  $("#join-community").addEventListener("click",joinCommunity);
  $("#refresh-communities").addEventListener("click",loadCommunities);
  $("#community-search").addEventListener("input",event=>{state.search=event.target.value;renderCommunityCards();});
  $("#message-form").addEventListener("submit",sendMessage);
  $("#sign-out").addEventListener("click",async()=>{try{await state.auth.signOut();}catch(error){status("#app-message",error.message,true);}});
  initialise();
})();