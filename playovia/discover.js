(() => {
  const API = 'https://gpqvxqtqqsqfheecermk.supabase.co/functions/v1/castdoo-servers';
  const API_KEY = 'sb_publishable_E0oh5JkKpt69FrB4_1V_AQ_9uXgOgVr';
  const root = () => document.getElementById('discoverHub');
  const state = {loaded:false, loading:false, servers:[], joined:[], server:null, channels:[], categories:[], channel:null, messages:[], members:[], search:'', status:'', createOpen:false, poll:null};
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const user = () => window.PlayHubFirebase?.auth?.currentUser || window.firebase?.auth?.().currentUser || null;
  async function api(action, params={}) {
    const u=user(); if(!u) throw new Error('Sign in to Playovia to use communities.');
    const token=await u.getIdToken();
    const res=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token,'apikey':API_KEY},body:JSON.stringify({action,...params})});
    const data=await res.json().catch(()=>({}));
    if(!res.ok || data.ok===false) throw new Error(data.error || 'Community request failed');
    return data;
  }
  function status(message){state.status=message;const el=root()?.querySelector('[data-status]');if(el)el.textContent=message;}
  function stopPoll(){if(state.poll){clearInterval(state.poll);state.poll=null;}}
  async function loadServers(){
    if(state.loading)return;state.loading=true;render();
    try{const d=await api('list_servers');state.servers=d.servers||[];state.joined=d.joined||[];state.loaded=true;state.status='';}
    catch(e){state.status=e.message;}
    finally{state.loading=false;render();}
  }
  function card(s, joined){
    return '<article class="discover-card"><div class="discover-card-top"><div class="discover-avatar">'+esc((s.name||'C').slice(0,1).toUpperCase())+'</div><div style="min-width:0"><h3>'+esc(s.name)+'</h3><div class="discover-meta">'+Number(s.member_count||0).toLocaleString()+' members · '+esc(s.visibility||'public')+'</div></div></div><p>'+esc(s.description||'A CastDoo community on Playovia.')+'</p><div class="discover-actions"><button class="discover-button primary" data-open="'+esc(s.id)+'">'+(joined?'Open server':'View community')+'</button></div></article>';
  }
  function render(){
    const el=root();if(!el)return;
    if(!state.server){
      const all=[...state.joined,...state.servers.filter(s=>!state.joined.some(j=>j.id===s.id))].filter(s=>(s.name+' '+(s.description||'')).toLowerCase().includes(state.search.toLowerCase()));
      el.innerHTML='<div class="discover-wrap"><header class="discover-head"><div><p class="discover-kicker">PLAYOVIA COMMUNITIES</p><h1 class="discover-title">Find your community.</h1><p class="discover-subtitle">Discover servers, meet players and join conversations across Playovia and CastDoo.</p></div><button class="discover-button" data-refresh>Refresh</button></header><div class="discover-toolbar"><input class="discover-search" data-search placeholder="Search servers..." value="'+esc(state.search)+'"><input class="discover-input" data-invite placeholder="Invite code" maxlength="16" style="max-width:150px"><button class="discover-button" data-join-invite>Join invite</button><button class="discover-button primary" data-create-toggle>Create server</button></div><form class="discover-card" data-create-form style="display:'+ (state.createOpen?'flex':'none') +';margin-bottom:14px"><h3>Create a community</h3><input class="discover-input" name="serverName" maxlength="80" placeholder="Server name" required><textarea class="discover-input" name="serverDescription" maxlength="500" rows="2" placeholder="What is this community about?"></textarea><button class="discover-button primary" type="submit">Create server</button></form><div class="discover-status" data-status>'+esc(state.status|| (state.loading?'Loading communities…':''))+'</div><div class="discover-grid">'+(all.length?all.map(s=>card(s,state.joined.some(j=>j.id===s.id))).join(''):'<div class="discover-empty">No public communities found. Try another search.</div>')+'</div></div>';
      el.querySelector('[data-search]')?.addEventListener('input',e=>{state.search=e.target.value;const pos=e.target.selectionStart;render();const input=el.querySelector('[data-search]');input?.focus();input?.setSelectionRange(pos,pos);});
      el.querySelector('[data-create-toggle]')?.addEventListener('click',()=>{state.createOpen=!state.createOpen;render();});
      el.querySelector('[data-create-form]')?.addEventListener('submit',async e=>{e.preventDefault();const name=e.currentTarget.elements.serverName.value.trim();const description=e.currentTarget.elements.serverDescription.value.trim();if(name.length<2)return status('Server name must have at least two characters.');try{status('Creating server…');const d=await api('create_server',{name,description,visibility:'public',discoverable:true});state.createOpen=false;await loadServers();await openServer(d.server.id);}catch(err){status(err.message);}});
      el.querySelector('[data-refresh]')?.addEventListener('click',loadServers);
      el.querySelector('[data-join-invite]')?.addEventListener('click',async()=>{const code=el.querySelector('[data-invite]').value.trim();if(!code)return status('Enter an invite code.');try{status('Joining…');const d=await api('join_invite',{code});await loadServers();await openServer(d.server_id);}catch(e){status(e.message);}});
      el.querySelectorAll('[data-open]').forEach(b=>b.addEventListener('click',()=>openServer(b.dataset.open)));
      return;
    }
    const s=state.server, joined=state.joined.some(x=>x.id===s.id);
    const channelList=state.channels.map(ch=>'<button class="discover-channel '+(state.channel?.id===ch.id?'active':'')+'" data-channel="'+esc(ch.id)+'" '+(!joined?'disabled':'')+'># '+esc(ch.name)+'</button>').join('');
    const messageList=state.messages.map(m=>'<div class="discover-message"><strong>'+esc(m.profiles?.display_name||m.profiles?.username||'Playovia member')+'</strong>'+esc(m.content)+'</div>').join('');
    el.innerHTML='<div class="discover-wrap"><header class="discover-head"><div><p class="discover-kicker">COMMUNITY SERVER</p><h1 class="discover-title">'+esc(s.name)+'</h1><p class="discover-subtitle">'+esc(s.description||'')+' · '+Number(s.member_count||0).toLocaleString()+' members</p></div><div class="discover-actions"><button class="discover-button" data-back>← Discover</button>'+(joined?'<button class="discover-button" data-members>Members</button><button class="discover-button" data-invite-create>Create invite</button>':'<button class="discover-button primary" data-join>Join server</button>')+'</div></header><div class="discover-status" data-status>'+esc(state.status)+'</div><div class="discover-detail"><aside class="discover-panel"><div class="discover-panel-title">Channels</div>'+(channelList||'<p class="discover-note">No channels are available yet.</p>')+(joined?'<button class="discover-button" data-add-channel style="margin-top:12px">＋ Add channel</button>':'<p class="discover-note">Join this server to open channels and participate.</p>')+'</aside><section class="discover-panel"><div class="discover-panel-title">'+(state.channel?'# '+esc(state.channel.name):'Choose a channel')+'</div>'+(state.channel?'<div class="discover-messages" data-messages>'+(messageList||'<div class="discover-empty">No messages yet. Start the conversation.</div>')+'</div>'+(state.channel.read_only?'':'<form class="discover-compose" data-compose><input class="discover-input" name="message" maxlength="4000" placeholder="Message #'+esc(state.channel.name)+'"><button class="discover-button primary" type="submit">Send</button></form>'):'<div class="discover-empty">Select a channel first. The chat will open only after you choose one.</div>')+'</section></div></div>';
    el.querySelector('[data-back]')?.addEventListener('click',()=>{stopPoll();state.server=null;state.channel=null;state.status='';render();});
    el.querySelector('[data-join]')?.addEventListener('click',async()=>{try{status('Joining server…');await api('join_server',{server_id:s.id});await loadServers();await openServer(s.id);}catch(e){status(e.message);}});
    el.querySelectorAll('[data-channel]').forEach(b=>b.addEventListener('click',()=>selectChannel(b.dataset.channel)));
    el.querySelector('[data-compose]')?.addEventListener('submit',async e=>{e.preventDefault();const input=e.currentTarget.elements.message;const content=input.value.trim();if(!content)return;input.value='';try{await api('send_message',{server_id:s.id,channel_id:state.channel.id,content});await loadMessages();}catch(err){status(err.message);}});
    el.querySelector('[data-members]')?.addEventListener('click',async()=>{try{const d=await api('list_members',{server_id:s.id});const names=(d.members||[]).map(m=>m.profiles?.display_name||m.profiles?.username||'Member');status(names.length+' members: '+names.slice(0,12).join(', ')+(names.length>12?'…':''));}catch(e){status(e.message);}});
    el.querySelector('[data-invite-create]')?.addEventListener('click',async()=>{try{const d=await api('create_invite',{server_id:s.id});const url=location.origin+location.pathname+'?serverInvite='+encodeURIComponent(d.invite.code);await navigator.clipboard?.writeText(d.invite.code);status('Invite code '+d.invite.code+' copied. Share it with your friends.');}catch(e){status(e.message);}});
    el.querySelector('[data-add-channel]')?.addEventListener('click',async()=>{const name=prompt('New channel name');if(!name)return;try{await api('create_channel',{server_id:s.id,name});await openServer(s.id);}catch(e){status(e.message);}});
  }
  async function openServer(id){
    stopPoll();state.channel=null;state.messages=[];state.status='Loading server…';render();
    try{const d=await api('get_server',{server_id:id});state.server=d.server;state.channels=d.channels||[];state.categories=d.categories||[];state.status='';render();}
    catch(e){state.status=e.message;state.server=null;render();}
  }
  async function selectChannel(id){state.channel=state.channels.find(c=>c.id===id)||null;state.messages=[];render();if(!state.channel)return;await loadMessages();stopPoll();state.poll=setInterval(loadMessages,3500);}
  async function loadMessages(){if(!state.server||!state.channel||!state.joined.some(s=>s.id===state.server.id))return;try{const d=await api('list_messages',{server_id:state.server.id,channel_id:state.channel.id,limit:60});state.messages=d.messages||[];const box=root()?.querySelector('[data-messages]');if(box){const y=box.scrollHeight;box.innerHTML=state.messages.map(m=>'<div class="discover-message"><strong>'+esc(m.profiles?.display_name||m.profiles?.username||'Playovia member')+'</strong>'+esc(m.content)+'</div>').join('')||'<div class="discover-empty">No messages yet. Start the conversation.</div>';box.scrollTop=y;}}catch(e){status(e.message);}}
  window.playoviaLoadDiscover=async()=>{if(!root())return;const invite=new URLSearchParams(location.search).get('serverInvite');if(invite&&!state.inviteConsumed){state.inviteConsumed=true;try{const d=await api('join_invite',{code:invite});history.replaceState({},'',location.pathname);await loadServers();await openServer(d.server_id);return;}catch(e){state.status=e.message;}}if(!state.loaded)await loadServers();else render();};
  document.addEventListener('playovia:page-change',()=>{if(window.currentPage!=='discover')stopPoll();});
})();