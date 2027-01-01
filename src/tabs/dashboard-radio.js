const spotifyPlayer=(()=>{
 const key='thuis.spotify.embed.v1'
 let share='',active=false,change=()=>{},stopRadio=()=>{},select=()=>{},reset=()=>{}
 try{share=localStorage.getItem(key)||''}catch{}
 try{localStorage.removeItem('thuis.spotify.tokens.v1');localStorage.removeItem('thuis.spotify.v1')}catch{}
 function parse(value){
  value=(value||'').trim()
  let match=value.match(/^spotify:(playlist|album|artist|track|show|episode):([a-zA-Z0-9]+)$/)
  if(!match){
   try{
    const url=new URL(value)
    if(url.hostname!=='open.spotify.com')return null
    match=url.pathname.match(/^\/(?:intl-[a-z]{2}\/)?(playlist|album|artist|track|show|episode)\/([a-zA-Z0-9]+)/i)
   }catch{return null}
  }
  return match?{type:match[1].toLowerCase(),id:match[2],share:'https://open.spotify.com/'+match[1].toLowerCase()+'/'+match[2]}:null
 }
 function current(){return parse(share)}
 function render(){
  const host=document.querySelector('.spotifyEmbed')
  if(!host)return
  const item=current()
  if(!active||!item){host.innerHTML='';return}
  const src='https://open.spotify.com/embed/'+item.type+'/'+item.id+'?utm_source=generator&theme=0'
  host.innerHTML='<div class="spotifyEmbedHead"><span>Spotify · geluid via tablet</span><button type="button" aria-label="Soundbar kiezen in Spotify" title="Soundbar kiezen in Spotify">'+uiIcon('cast')+'</button></div><iframe title="Spotify-speler" src="'+src+'" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>'
  host.querySelector('button').onclick=()=>{window.open(item.share,'_blank','noopener');toggle()}
 }
 function openSettings(message){
  if(namesDialog.hidden)editNames()
  spotifyPanel.open=true
  if(message)spotifyEmbedStatus.textContent=message
  spotifyEmbedLink.focus()
 }
 function activate(){
  if(!current()){openSettings('Plak eerst een geldige Spotify-link.');return}
  select();stopRadio();active=true;render();change()
 }
 function toggle(){active=false;render();change()}
 function prepare(){
  spotifyEmbedLink.value=share
  spotifyEmbedStatus.textContent=current()?'Spotify-speler is ingesteld.':'Nog geen Spotify-link ingesteld.'
 }
 function save(){
  const item=parse(spotifyEmbedLink.value)
  if(!item){spotifyEmbedStatus.textContent='Gebruik een geldige link naar Spotify-content.';return}
  share=item.share
  try{localStorage.setItem(key,share)}catch{spotifyEmbedStatus.textContent='Opslaan in deze browser is mislukt.';return}
  spotifyEmbedLink.value=share;spotifyEmbedStatus.textContent='Spotify-speler opgeslagen.';render();change()
 }
 function clear(){
  share='';active=false
  try{localStorage.removeItem(key)}catch{}
  if(document.getElementById('spotifyEmbedLink'))spotifyEmbedLink.value=''
  if(document.getElementById('spotifyEmbedStatus'))spotifyEmbedStatus.textContent='Spotify-speler verwijderd.'
  render();reset();change()
 }
 function attach(callbacks){change=callbacks.change||change;stopRadio=callbacks.stopRadio||stopRadio;select=callbacks.select||select;reset=callbacks.reset||reset;render()}
 return {attach,activate,toggle,prepare,save,clear,view:()=>({state:active?'live':'idle',title:'Spotify',note:'',playing:active,busy:false,device:null,connected:!!current()})}
})()
function prepareSpotify(){spotifyPlayer.prepare()}
function saveSpotifyEmbed(){spotifyPlayer.save()}
function clearSpotifyEmbed(){spotifyPlayer.clear()}
function radioCareHint(){
 const box=document.getElementById('liveRadio')
 const hint=box?.querySelector('.radioCareHint')
 if(!hint)return
 if(box.dataset.source==='spotify'){hint.hidden=true;hint.textContent='';return}
 const mode=box.dataset.cast
 const help=mode==='connected'?({
  idle:'Verbonden. Tik op een zender om te starten.',
  loading:'De speaker laadt de zender.',
  live:'De radio speelt via Cast. Tik op stop om de muziek te stoppen of op het Cast-icoon om te ontkoppelen.',
  error:'Probeer een andere zender of verbreek de verbinding via het Cast-icoon.'
 })[box.dataset.state]:mode==='ready'?'Tik op het Cast-icoon en kies de Samsung-soundbar. Kies daarna een zender.':mode==='missing'?'Geen Cast-apparaat gevonden. Controleer of de tablet en soundbar op dezelfde wifi zitten.':''
 const message=careOn()?help||({
  idle:'Zet de tv aan. Kies op de tablet bij Bluetooth de Samsung-tv en tik dan op een zender.',
  loading:'De radio laadt. Wacht even tot er Live staat.',
  live:'Geluid uit de tablet? Kies bij Bluetooth de Samsung-tv en bevestig zo nodig op de tv. Tik op pauze om te stoppen.',
  error:'De zender laadt niet. Controleer de wifi en tik opnieuw op de zender of kies een andere.'
 })[box.dataset.state]:''
 hint.hidden=!message
 if(hint.textContent!==message)hint.textContent=message||''
}
const radioWidget=(()=>{
 const stations=[
  {name:'Sky Radio',url:'https://playerservices.streamtheworld.com/api/livestream-redirect/SKYRADIO.mp3',logo:'https://upload.wikimedia.org/wikipedia/commons/1/12/Sky_Radio_logo_2019.svg'},
  {name:'Qmusic',url:'https://stream.qmusic.nl/qmusic/mp3',logo:'https://upload.wikimedia.org/wikipedia/commons/7/70/Qmusic_logo.svg'},
  {name:'538',url:'https://playerservices.streamtheworld.com/api/livestream-redirect/RADIO538.mp3',logo:'https://upload.wikimedia.org/wikipedia/commons/3/3a/Logo_Radio_538_2014.svg'},
  {name:'Radio 10',url:'https://playerservices.streamtheworld.com/api/livestream-redirect/RADIO10.mp3',logo:'https://upload.wikimedia.org/wikipedia/commons/1/19/Radio_10_logo_2019.svg'},
  {name:'JOE',url:'https://stream.joe.nl/joe/mp3',logo:'https://upload.wikimedia.org/wikipedia/commons/1/15/JOE_Logo_2023.png'},
  {name:'Omrop Fryslân',url:'https://d3pvma9xb2775h.cloudfront.net/icecast/omropfryslan/radio.mp3',logo:'https://s.regiogroei.cloud/img/brand-logos/resized/logo_friesland.svg'},
  {name:'NPO 3FM',url:'https://icecast.omroep.nl/3fm-bb-mp3',logo:'https://www.npo3fm.nl/favicon.ico'},
  {name:'SLAM!',url:'https://playerservices.streamtheworld.com/api/livestream-redirect/SLAM_MP3.mp3',logo:'https://www.slam.nl/favicon.ico'},
  {name:'Deep Radio',url:'https://playerservices.streamtheworld.com/api/livestream-redirect/DEEP_RADIO.mp3',logo:'https://www.deep.radio/static/img/deep_radio_logo.png'}
 ]
 const startVolume=.05,maxVolume=.1
 let selected=0,player=null,state='idle',source='radio'
 const url=i=>stations[i].url
 let ctx,remote,control,session=null,init=false,busy=false,version=0,last=''
 try{last=localStorage.getItem('radio.receiver')||''}catch{}
 function sync(){
  if(!session||busy)return
  const i=stations.findIndex((_,n)=>url(n)===remote.mediaInfo?.contentId)
  if(i>=0)selected=i
  state=i<0?'idle':remote.playerState==='PLAYING'?'live':['BUFFERING','LOADING'].includes(remote.playerState)?'loading':'idle'
  draw()
 }
 function capCastVolume(){
  if(!session||busy||state!=='live'||!remote.canControlVolume||!(remote.volumeLevel>maxVolume))return
  remote.volumeLevel=maxVolume
  control.setVolumeLevel()
 }
 async function send(i,starting){
  if(busy)return
  const v=++version,receiver=session
  busy=true;selected=i;state='loading';draw()
  try{
   if(starting&&remote.canControlVolume&&(!Number.isFinite(remote.volumeLevel)||remote.volumeLevel>startVolume)){
    await receiver.setVolume(startVolume)
   }
   if(version!==v)return
   const m=window.chrome.cast.media,info=new m.MediaInfo(url(i),'audio/mpeg')
   info.streamType=m.StreamType.LIVE
   info.metadata=new m.GenericMediaMetadata()
   info.metadata.title=stations[i].name
   const req=new m.LoadRequest(info)
   req.autoplay=true
   await receiver.loadMedia(req)
   if(version===v){busy=false;sync()}
  }catch{if(version===v){busy=false;state='error';draw()}}
 }
 function change(next){
  if(session===next)return
  const playing=!!player
  version++;busy=false;stop();session=next
  if(session){
   last=session.getCastDevice().friendlyName
   try{localStorage.setItem('radio.receiver',last)}catch{}
   if(playing){send(selected,true);return}
   sync()
  }
  draw()
 }
 let castNote='',castIssue=''
 async function chooseSpeaker(){
  if(session){
   if(confirm('Stoppen met casten naar '+last+'?'))ctx.endCurrentSession(true)
   return
  }
  if(!ctx){
   castNote=castIssue||'Google Cast wordt geladen. Probeer het zo opnieuw.'
   draw();return
  }
  castNote=''
  try{await ctx.requestSession()}
  catch(e){
   const code=e?.code||e
   if(code!=='cancel')castNote=ctx.getCastState()==='NO_DEVICES_AVAILABLE'?'Geen speaker gevonden. Controleer of de tablet en soundbar dezelfde wifi gebruiken en Google Cast aanstaat.':'Cast kon niet starten. Open het dashboard in Chrome en probeer opnieuw.'
   draw()
  }
 }
 function setup(){
  if(init)return
  init=true
  function ready(ok){
   if(ctx)return
   if(!ok){castIssue='Cast is hier niet beschikbaar. Open het dashboard in Chrome op de tablet.';if(castNote){castNote=castIssue;draw()}return}
   castNote='';castIssue=''
   try{
    const f=window.cast.framework,c=window.chrome.cast
    ctx=f.CastContext.getInstance()
    ctx.setOptions({receiverApplicationId:c.media.DEFAULT_MEDIA_RECEIVER_APP_ID,autoJoinPolicy:c.AutoJoinPolicy.ORIGIN_SCOPED})
    remote=new f.RemotePlayer()
    control=new f.RemotePlayerController(remote)
    control.addEventListener(f.RemotePlayerEventType.ANY_CHANGE,sync)
    control.addEventListener(f.RemotePlayerEventType.VOLUME_LEVEL_CHANGED,capCastVolume)
    ctx.addEventListener(f.CastContextEventType.CAST_STATE_CHANGED,draw)
    ctx.addEventListener(f.CastContextEventType.SESSION_STATE_CHANGED,e=>{
     if(['SESSION_STARTED','SESSION_RESUMED'].includes(e.sessionState))change(ctx.getCurrentSession())
     if(e.sessionState==='SESSION_ENDED')change(null)
    })
    change(ctx.getCurrentSession());draw()
   }catch{ctx=null;ready(false);draw()}
  }
  if(window.cast?.framework){ready(true);return}
  window.__onGCastApiAvailable=ready
  const script=document.createElement('script')
  script.src='https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1'
  script.onerror=()=>ready(false)
  setTimeout(()=>{if(!ctx)ready(false)},10000)
  script.async=true;document.head.appendChild(script)
 }
 function output(box){
  box.dataset.source=source
  if(source==='spotify'){
   const spotify=spotifyPlayer.view(),line=box.querySelector('.radioOutput')
   line.textContent=spotify.note||spotify.device?.name||''
   line.hidden=!line.textContent
   return
  }
  const mode=session?'connected':!ctx?'local':ctx.getCastState()==='NO_DEVICES_AVAILABLE'?'missing':'ready'
  box.dataset.cast=mode
  const button=box.querySelector('.radioCast')
  button.onclick=chooseSpeaker
  button.setAttribute('aria-label',session?'Cast stoppen':'Cast naar speaker')
  if(session)castNote=''
  const line=box.querySelector('.radioOutput')
  line.textContent=session?'● '+last:castNote?castNote:mode==='ready'&&last?'Laatst gebruikt · '+last:''
  line.hidden=!line.textContent

 }
 function draw(){
  const box=document.getElementById('liveRadio')
  if(!box)return
  output(box)
  const spotify=spotifyPlayer.view(),shown=source==='spotify'?spotify.state:state
  box.dataset.state=shown
  radioCareHint()
  const active=source==='spotify'?spotify.playing:session?state==='live'||state==='loading':!!player
  const play=box.querySelector('button')
  play.disabled=source==='spotify'?spotify.busy:busy
  play.setAttribute('aria-label',active?(source==='spotify'||!session?'Pauzeren':'Stoppen'):'Afspelen')
  const controlIcon=active&&source==='radio'&&session?'square':active?'pause':'play'
  if(play.dataset.icon!==controlIcon){play.dataset.icon=controlIcon;play.innerHTML=uiIcon(controlIcon)}
  box.querySelector('strong').textContent=source==='spotify'?spotify.title:stations[selected].name
  box.querySelector('small').textContent=source==='spotify'?({idle:'Spotify',loading:'Verbinden…',live:'Spotify',error:'Spotify · controleer melding'})[shown]:({idle:'Radio',loading:'Verbinden…',live:'Live',error:'Geen stream · probeer opnieuw'})[shown]
  box.querySelectorAll('[data-station]').forEach((b,i)=>b.setAttribute('aria-pressed',String(source==='radio'&&i===selected)))
  box.querySelector('.spotifyChoice').setAttribute('aria-pressed',String(source==='spotify'))
 }
 function stop(next='idle'){
  const old=player
  player=null
  if(old){old.pause();old.removeAttribute('src');old.load()}
  state=next;draw()
 }
 function start(i){
  source='radio'
  if(spotifyPlayer.view().playing)spotifyPlayer.toggle()
  if(session){send(i,state!=='live'&&state!=='loading');return}
  const volume=player?.volume??startVolume
  stop()
  selected=i
  const audio=player=new Audio()
  const fail=()=>{if(player===audio)stop('error')}
  audio.onerror=audio.onended=fail
  audio.onpause=()=>{if(player===audio)stop()}
  audio.onplaying=()=>{if(player===audio){state='live';draw()}}
  audio.onwaiting=()=>{if(player===audio){state='loading';draw()}}
  audio.volume=volume
  audio.src=url(i)
  state='loading';draw()
  audio.play().catch(fail)
 }
 return function mount(){
  const box=document.getElementById('liveRadio')
  box.innerHTML='<div class="radioBar"><button type="button"></button><div aria-live="polite"><small></small><strong></strong></div><button type="button" class="radioCast" aria-label="Cast naar speaker">'+uiIcon('cast')+'</button></div><div class="radioOutput" role="status" hidden></div><div class="stationList">'+stations.map((station,i)=>'<button type="button" data-station="'+i+'" aria-label="'+station.name+'"><img referrerpolicy="no-referrer" src="'+station.logo+'" alt="'+station.name+'" onerror="this.replaceWith(this.alt)"></button>').join('')+'<button type="button" class="spotifyChoice" aria-label="Spotify"><span><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11"/><path d="M6 9q6-2 12 1M7 13q5-2 10 1M8 16q4-1 8 1" fill="none" stroke="#121212" stroke-width="1.7" stroke-linecap="round"/></svg>Spotify</span></button></div><p class="radioCareHint" hidden></p>'
  box.querySelector('.radioBar').insertAdjacentHTML('afterend','<div class="spotifyEmbed"></div>')
  box.querySelector('button').onclick=()=>{
   if(source==='spotify'){spotifyPlayer.toggle();return}
   if(session&&(state==='live'||state==='loading')){control.stop();return}
   if(player)stop();else start(selected)
  }
  box.querySelectorAll('[data-station]').forEach((b,i)=>b.onclick=()=>{if(selected!==i||(!player&&state!=='live'))start(i)})
  box.querySelector('.spotifyChoice').onclick=()=>spotifyPlayer.activate()
  spotifyPlayer.attach({change:draw,select:()=>{source='spotify';draw()},reset:()=>{source='radio';draw()},stopRadio:()=>{
   stop()
   if(session)ctx?.endCurrentSession(true)
  }})
  draw();setup()
 }
})()
