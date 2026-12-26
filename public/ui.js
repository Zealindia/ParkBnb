
var LG="assets/logo.webp",PN="assets/pin.webp",D=[],B=[],AU=[],SU=null,V={},TP="",TV="",S={role:"c",su:0,pg:"home",q:"",ar:"All",open:null,sel:null,done:null};



function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function P(id){return D.filter(function(p){return p.id==id})[0]}
function free(p){return p.s.filter(function(x){return !x}).length}
function im(p,x){return '<div class="img" style="'+(p.img?'background-image:url('+p.img+')':'')+'">'+(p.img?'':'🅿️')+(V[p.id]?'<span class="vb">▶ Video</span>':'')+(x||'')+'</div>'}



function L(){document.getElementById("list").innerHTML=listH()}




function sheet(){
if(S.done){var b=S.done;return '<div class="ov" onclick="S.done=null;S.open=null;R()"><div class="sh" onclick="event.stopPropagation()"><div class="ok"><div class="tick">✓</div><h2 style="margin:0 0 4px;font-weight:800">Booking confirmed!</h2><div class="mu">Your slot is booked</div><div class="card in" style="margin:18px 0;text-align:left"><b class="t">'+esc(b.nm)+'</b><div class="mu">📍 '+esc(b.ar)+'</div><div style="margin-top:8px">Slot <b>P'+(b.i+1)+'</b> · '+b.d+'</div><div>Total: <b>₹'+(b.pr+(b.fee||10))+'</b> <span class="mu">pay at the gate</span></div><div class="mu" style="margin-top:8px">Booking ID: <b>'+b.code+'</b> · '+esc(b.vn)+'<br>Show this ID to the gate security.</div><span class="pill pg" style="display:inline-block;margin-top:10px">Status: Booked ✓</span></div><button class="btn" onclick="Dir(\''+b.bid+'\')">🧭 Take me to my spot in 3D</button><button class="btn" style="margin-top:10px;background:linear-gradient(135deg,#0f9d6e,#12d99a)" onclick="NavOpen(\''+b.bid+'\')">🗺️ Live map navigation</button><button class="btn" style="margin-top:10px;background:linear-gradient(135deg,#1e3a6e,#2d5aa8)" onclick="Cam(\''+b.bid+'\')">📷 Live camera guide</button><a class="btn g" style="display:block;text-align:center;text-decoration:none;margin:10px 0" href="'+gm(b)+'" target="_blank" rel="noopener">Open in Google Maps</a><button class="btn g" onclick="S.done=null;S.open=null;S.pg=\'bk\';R()">View my bookings</button></div></div></div>'}
if(S.open){var p=P(S.open),td=new Date().toISOString().slice(0,10);return '<div class="ov" onclick="S.open=null;R()"><div class="sh" onclick="event.stopPropagation()">'+im(p)+'<div class="in"><div class="row"><b class="t">'+esc(p.nm)+'</b><b>₹'+rt(p,VT,"h")+'/hr</b></div><div class="mu">📍 '+esc(p.ar)+'</div>'+rates(p)+info(p)+(V[p.id]?'<video src="'+V[p.id]+'" controls playsinline></video>':'')+'<p style="margin:16px 0 0;font-weight:800">Pick a slot <span class="mu">(🟩 free · 🟥 booked)</span></p>'+grid(p,1)+(S.sel!==null?spot(p)+''+bf(p,td)+'':'<button class="btn" disabled style="opacity:.4">Select a slot first</button>')+'</div></div></div>'}
return ""}
function spot(p){var ad=p.addr||(p.nm+", "+p.ar),q=encodeURIComponent(ad),im2=(p.sp&&p.sp[S.sel])||p.img;return '<div class="card" id="spot" style="margin:0 0 12px"><div class="img" style="height:190px;'+(im2?'background-image:url('+im2+')':'')+'">'+(im2?'':'🅿️')+'<span class="vb" style="left:12px;right:auto">Slot P'+(S.sel+1)+' · Free · '+((p.sp&&p.sp[S.sel])?'Slot photo':'Parking photo')+'</span></div><div class="in"><b class="t">📍 Location</b><div style="margin:6px 0 12px;font-weight:600">'+esc(ad)+'</div><a class="btn" style="display:block;text-align:center;text-decoration:none;background:var(--tx);color:var(--bg)" href="https://www.google.com/maps/search/?api=1&query='+q+'" target="_blank" rel="noopener">Open in Google Maps</a></div></div>'}
function spH(p){p.sp=p.sp||{};return '<p style="margin:4px 0 8px;font-weight:800">Slot photos</p><div class="sg">'+p.s.map(function(x,i){var u=p.sp[i];return '<label class="st"><div class="th" style="'+(u?'background-image:url('+u+');border-style:solid':'')+'">'+(u?'':'+')+'</div>P'+(i+1)+(u?' ✓':'')+'<input type="file" accept="image/*" onchange="SP('+p.id+','+i+',this)"></label>'}).join("")+'</div><p class="mu" style="margin:8px 0 10px">Tap a slot to add or change its photo.</p>'}

function Conf(){try{navigator.vibrate&&navigator.vibrate(40)}catch(e){}var c=["#ff385c","#ffb800","#00a874","#a855f7","#3b82f6"];for(var i=0;i<48;i++){var e=document.createElement("i");e.className="cf";e.style.cssText="left:"+Math.random()*100+"vw;background:"+c[i%5]+";animation-delay:"+Math.random()*.5+"s;--dx:"+(Math.random()*140-70)+"px;--rt:"+Math.random()*720+"deg";document.body.appendChild(e);setTimeout(function(x){return function(){x.remove()}}(e),2800)}}
function ok2(p){return p.noc===undefined||p.noc=="ok"}
function nb(p){return ok2(p)?'<span class="pill pg">NOC Verified ✓</span>':'<span class="pill" style="background:#fff3cd;color:#8a6d00">NOC pending</span>'}

function nocH(p){var ok=ok2(p);return '<div class="row" style="margin:10px 0">'+(ok?'<span class="pill pg">NOC Verified ✓</span>':'<span class="pill" style="background:#fff3cd;color:#8a6d00">'+(p.nocst=="rejected"?'NOC rejected · upload again':p.nocimg?'NOC under review':'NOC missing')+'</span>'+(SU.admin&&p.nocimg?'<button class="btn sm2" onclick="Vf('+p.id+')">Verify NOC</button>':'<label class="btn g sm2" style="cursor:pointer">Upload NOC<input type="file" accept="image/*" style="display:none" onchange="Nu('+p.id+',this)"></label>'))+'</div>'+(SU.admin&&p.nocimg&&!ok?'<img class="prev" src="'+p.nocimg+'" alt="NOC">':'')}


function nav(){var t=SU.role=="c"?[["home","🏠","Home"],["bk","🧾","My Bookings"]]:[["my","🅿️","My Parking"],["add","➕","Add Parking"]];
return '<div class="nav">'+t.map(function(x){return '<button class="'+(S.pg==x[0]?'on':'')+'" onclick="S.pg=\''+x[0]+'\';R()"><span>'+x[1]+'</span>'+x[2]+'</button>'}).join("")+'</div>'}







function Ar(a){S.ar=a;R()}
function Op(id){S.open=id;S.sel=null;R()}
function Sel(i){S.sel=i;R();var e=document.getElementById("spot");if(e)e.scrollIntoView({behavior:"smooth",block:"center"})}






/* ParkBnB v4 overrides */
var VT="car",IC={car:"🚗",bike:"🏍️"};
function g(i){return document.getElementById(i)}
function ty(p,i){return (p.t&&p.t[i])||"car"}
function rt(p,t,m){var r=p.r&&p.r[t=="car"?"c":"b"];if(r&&r[m]!=null)return r[m];var d=p.pr||100,c=t=="car"?d:Math.round(d/1.5);return m=="d"?c:m=="h"?Math.max(5,Math.round(c/8)):c*20}
function fv(p,t){var n=0;p.s.forEach(function(x,i){if(!x&&ty(p,i)==t)n++});return n}
function hasT(p,t){return p.s.some(function(x,i){return ty(p,i)==t})}
function dots(p){return '<div class="dots">'+p.s.map(function(x,i){return ty(p,i)==VT?'<i class="'+(x?'b':'')+'"></i>':''}).join("")+'</div>'}
function grid(p,c){return '<div class="slots">'+p.s.map(function(x,i){var t=ty(p,i);if(c&&t!=VT)return "";return x?'<div class="s b">'+IC[t]+' P'+(i+1)+'<small>Booked</small></div>':'<div class="s f'+(c&&S.sel===i?' sel':'')+'"'+(c?' onclick="Sel('+i+')"':'')+'>'+IC[t]+' P'+(i+1)+'<small>'+(c&&S.sel===i?'Selected':'Free')+'</small></div>'}).join("")+'</div>'}
function tg(p){return '<span class="tag">🕒 '+esc(p.et||"24×7")+'</span><span class="tag">'+(p.cc?'📷 CCTV':'📷 No CCTV')+'</span><span class="tag">💂 '+esc(p.sc&&p.sc!="none"?p.sc:"No guard")+'</span>'}
function listH(){var q=S.q.toLowerCase(),h="";
D.filter(function(p){return hasT(p,VT)&&(S.ar=="All"||p.ar==S.ar)&&(!q||(p.nm+" "+p.ar).toLowerCase().indexOf(q)>-1)}).forEach(function(p){var f=fv(p,VT);
h+='<div class="card" onclick="Op('+p.id+')">'+im(p)+'<div class="in"><div class="row"><b class="t">'+esc(p.nm)+'</b><b>₹'+rt(p,VT,"h")+'/hr</b></div><div class="row" style="margin-top:6px"><span class="mu">📍 '+esc(p.ar)+'</span><span class="pill '+(f?'pg':'pr')+'">'+(f?f+' free':'Full')+'</span></div><div class="mu" style="margin-top:4px">₹'+rt(p,VT,"d")+'/day · ₹'+rt(p,VT,"m")+'/month</div><div class="tg">'+nb(p)+tg(p)+'</div>'+dots(p)+'</div></div>'});
return h||'<p class="mu">No '+VT+' parking found.</p>'}
function Vt(t){VT=t;S.sel=null;R()}
function homeH(){var a=["All"];D.forEach(function(p){if(a.indexOf(p.ar)<0)a.push(p.ar)});
return '<h2 class="big">Park it.<br>Skip the circles <span class="wv">🌀</span></h2><div class="vt"><button class="'+(VT=="car"?"on":"")+'" onclick="Vt(\'car\')">🚗 Car</button><button class="'+(VT=="bike"?"on":"")+'" onclick="Vt(\'bike\')">🏍️ Bike</button></div><div class="trust"><span>✓ NOC-verified owners</span><span>📷 CCTV &amp; guard info</span><span>🔁 Free cancellation</span><span>🆔 Gate booking ID</span></div><div class="chips">'+a.map(function(x){return '<button class="chip '+(S.ar==x?'on':'')+'" onclick="Ar(this.dataset.a)" data-a="'+esc(x)+'">'+esc(x)+'</button>'}).join("")+'</div><div id="list">'+listH()+'</div>'}
function rates(p){return '<div class="rt3"><div><small>Hourly</small><b>₹'+rt(p,VT,"h")+'</b></div><div><small>Daily</small><b>₹'+rt(p,VT,"d")+'</b></div><div><small>Monthly</small><b>₹'+rt(p,VT,"m")+'</b></div></div>'}
function info(p){return '<div class="inf"><div><b>🕒 Entry timing</b><span>'+esc(p.et||"24×7")+'</span></div><div><b>📷 CCTV</b><span>'+(p.cc?'Available':'Not available')+'</span></div><div><b>💂 Security</b><span>'+esc(p.sc&&p.sc!="none"?p.sc:"No guard")+'</span></div><div><b>🚪 Gate rules</b><span>'+esc(p.gr||"Show your booking ID at the gate.")+'</span></div></div>'}
function bf(p,td){if(!ok2(p))return '<div class="note">⏳ This parking is waiting for NOC verification, so booking is paused.</div>';S.pl=S.pl||"d";var a=rt(p,VT,S.pl),L2={h:"Number of hours",d:"Number of days",m:"Number of months"};
return '<div class="seg3">'+[["h","Hourly"],["d","Daily"],["m","Monthly"]].map(function(x){return '<button data-p="'+x[0]+'" class="'+(S.pl==x[0]?'on':'')+'" onclick="Pl(\''+x[0]+'\')">'+x[1]+'</button>'}).join("")+'</div><div class="mu" id="ql" style="margin:0 0 4px">'+L2[S.pl]+'</div><input class="f" id="bq" type="number" min="1" max="60" value="1" oninput="Qt()"><div class="mu" style="margin:0 0 4px">Start date</div><input class="f" id="bd" type="date" min="'+td+'" value="'+td+'"><input class="f" id="bv" placeholder="Vehicle number (e.g. MH03 AB 1234)" style="text-transform:uppercase"><div class="pb"><div><span>'+IC[VT]+' Parking fee</span><b id="pf">₹'+a+'</b></div><div><span>Convenience fee</span><b>₹10</b></div><div class="tt"><span>Total</span><b id="tt">₹'+(a+10)+'</b></div></div><p class="mu" style="margin:0 0 12px">🔁 Free cancellation until 2 hours before start. Pay the host at the gate. Online payment is coming soon.</p><button class="btn" onclick="Bk()">Book slot P'+(S.sel+1)+' · <span id="bt">₹'+(a+10)+'</span></button>'}
function Qt(){var p=P(S.open),n=Math.max(1,parseInt(g("bq").value)||1),a=rt(p,VT,S.pl)*n;g("pf").textContent="₹"+a;g("tt").textContent="₹"+(a+10);g("bt").textContent="₹"+(a+10);g("ql").textContent=({h:"Number of hours",d:"Number of days",m:"Number of months"})[S.pl]}
function Pl(x){S.pl=x;g("bq").value=1;document.querySelectorAll(".seg3 button").forEach(function(e){e.classList.toggle("on",e.dataset.p==x)});Qt()}

function ownH(){var m=D.filter(function(p){return SU.admin||p.op==SU.ph}),n=0,e=0,tot=0;D.forEach(function(p){tot+=p.s.length});m.forEach(function(p){p.s.forEach(function(x,i){if(x){n++;e+=x.amt||rt(p,ty(p,i),"d")}})});
var h=(SU.admin?'<div class="card in"><div class="row"><b>🗺️ Supply goal</b><b>'+tot+'/100 slots</b></div><div class="bar"><i style="width:'+Math.min(100,tot)+'%"></i></div><div class="mu">Onboard hosts first so the map is never empty.</div></div>':'')+'<div class="sum"><div><b>'+n+'</b><span class="mu">Booked slots</span></div><div><b>₹'+Math.round(e*.85)+'</b><span class="mu">You earn (after 15% fee)</span></div></div>';
m.forEach(function(p){h+='<div class="card">'+im(p)+'<div class="in"><div class="row"><b class="t">'+esc(p.nm)+'</b><span class="pill '+(free(p)?'pg':'pr')+'">'+free(p)+'/'+p.s.length+' free</span></div><div class="mu">📍 '+esc(p.ar)+'</div><div class="mu" style="margin-top:4px">🚗 ₹'+rt(p,"car","h")+'/hr · ₹'+rt(p,"car","d")+'/day · ₹'+rt(p,"car","m")+'/mo<br>🏍️ ₹'+rt(p,"bike","h")+'/hr · ₹'+rt(p,"bike","d")+'/day · ₹'+rt(p,"bike","m")+'/mo</div><div class="tg">'+tg(p)+'</div>'+nocH(p)+grid(p,0)+spH(p);
p.s.forEach(function(x,i){if(x)h+='<div class="bs"><span><b>'+IC[ty(p,i)]+' P'+(i+1)+'</b> · '+esc(x.n)+' · '+esc(x.ph)+(x.vn?' · '+esc(x.vn):'')+'<br><span class="mu">'+x.d+'</span></span><span style="display:flex;gap:6px"><button class="btn sm2" onclick="NavTrack(\''+x.bid+'\')">📍 Track</button><button class="btn g sm2" onclick="Fr('+p.id+','+i+')">Free up</button></span></div>'});h+='</div></div>'});
return m.length?h:h+'<p class="mu" style="text-align:center;margin-top:30px">You have not listed any parking yet.<br>Tap Add Parking to start.</p>'}

function addH(){return '<div class="card in"><b class="t">List your parking</b><div style="height:12px"></div><input class="f" id="a_nm" placeholder="Name (e.g. Aspen Building Parking)"><input class="f" id="a_ar" placeholder="Area (e.g. Raheja Gardens)"><input class="f" id="a_ad" placeholder="Full address (building, street, city, PIN)"><div class="sec">Slots</div><div class="r2"><input class="f" id="a_nc" type="number" min="0" max="40" placeholder="🚗 Car slots"><input class="f" id="a_nk" type="number" min="0" max="40" placeholder="🏍️ Bike slots"></div><div class="sec">🏍️ Bike rates</div>'+r3("a_kh","a_kd","a_km")+'<div class="sec">🚗 Car rates</div>'+r3("a_ch","a_cd","a_cm")+'<button class="btn g" style="margin-bottom:6px" onclick="Af()">Set car rates = bike + 50%</button><div class="hint">Car rate can be at most 50% higher than the bike rate.</div><div class="sec">Entry, safety &amp; rules</div><input class="f" id="a_et" placeholder="Entry timing (e.g. 24×7 or 7 AM – 11 PM)"><input class="f" id="a_gr" placeholder="Gate rules (e.g. Show booking ID to guard)"><select class="f" id="a_cc"><option value="1">📷 CCTV available</option><option value="0">📷 No CCTV</option></select><select class="f" id="a_sc"><option value="24×7 guard">💂 24×7 guard</option><option value="Night guard">💂 Night guard only</option><option value="none">💂 No guard</option></select><label class="up">📷 Add a photo of your parking<input type="file" accept="image/*" onchange="Ph(this)"></label><div id="pp"></div><label class="up">🎥 Add a video of the parking area<input type="file" accept="video/*" onchange="Vd(this)"></label><div id="pv"></div><p class="mu">Note: in this demo the video plays only in the current session.</p><button class="btn g" style="margin-bottom:6px" onclick="Pin()">📍 Pin exact location (stand at your parking)</button><div class="hint" id="pinh">Used for live camera guidance for your customers.</div><label class="mu" style="display:flex;gap:10px;margin-bottom:14px;align-items:flex-start"><input type="checkbox" id="a_cn" style="margin-top:3px"> I own this parking and will upload my society NOC before bookings go live.</label><button class="btn" onclick="Add()">Publish listing</button></div>'}
function Af(){["h","d","m"].forEach(function(k){var b=parseFloat(g("a_k"+k).value)||0;g("a_c"+k).value=Math.round(b*1.5)})}



/* ParkBnB v5: guest-first customer app, owner portal, admin console, 3D guide */
var DV={a_kh:49,a_kd:99,a_km:1999,a_ch:73,a_cd:148,a_cm:2998};
function r3(a,b,c){return '<div class="r3">'+[[a,"₹/hour"],[b,"₹/day"],[c,"₹/month"]].map(function(x){return '<input class="f" id="'+x[0]+'" type="number" min="0" value="'+DV[x[0]]+'" placeholder="'+x[1]+'">'}).join("")+'</div>'}

function gm(b){var p=P(b.pid)||{};return "https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(p.addr||((p.nm||"")+", "+(p.ar||"")))}
function earnFab(){return '<button class="earn" onclick="Lg(\'o\')"><span class="coin">₹</span><span><small>Own parking?</small><b>Add it &amp; earn</b></span></button>'}
function hdr(c){var nm=SU?esc(SU.name.split(" ")[0]):"there";return '<div class="hd"><div class="row"><div style="display:flex;gap:10px;align-items:center"><img class="pn" src="'+PN+'" alt=""><div><div class="sm">'+(c?'Find parking':'Host dashboard')+'</div><b class="loc">Hi, '+nm+'</b></div></div>'+(SU?'<button class="lo" onclick="Out()">Log out</button>':'<button class="lo" onclick="Lg(\'c\')">Log in</button>')+'</div>'+(c&&S.pg=="home"?'<input class="srch" placeholder="Search area or building…" value="'+esc(S.q)+'" oninput="S.q=this.value;L()">':'')+'</div>'}
function nav2(c){var t=c?[["home","🏠","Home"],["bk","🧾","My Bookings"]]:[["my","🅿️","My Parking"],["add","➕","Add Parking"]];return '<div class="nav">'+t.map(function(x){return '<button class="'+(S.pg==x[0]?'on':'')+'" onclick="S.pg=\''+x[0]+'\';R()"><span>'+x[1]+'</span>'+x[2]+'</button>'}).join("")+'</div>'}
function bkH2(){if(!SU)return '<div class="card in" style="text-align:center"><b class="t">Log in to see your bookings</b><div style="height:12px"></div><button class="btn" onclick="Lg(\'c\')">Log in</button></div>';
var m=B.filter(function(b){return b.cp==SU.ph});if(!m.length)return '<p class="mu" style="text-align:center;margin-top:50px">No bookings yet.<br>Find a spot on Home.</p>';
return m.slice().reverse().map(function(b){return '<div class="card in"><div class="row"><b class="t">'+esc(b.nm)+'</b><span class="pill pg">Booked ✓</span></div><div class="mu" style="margin:6px 0 10px">📍 '+esc(b.ar)+' · '+IC[b.vt||"car"]+' P'+(b.i+1)+' · '+b.d+'<br>ID <b>'+b.code+'</b> · '+esc(b.vn||"")+'</div><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn sm2" style="flex:1" onclick="Dir(\''+b.bid+'\')">🧭 3D guide</button><button class="btn sm2" style="flex:1;background:linear-gradient(135deg,#0f9d6e,#12d99a)" onclick="NavOpen(\''+b.bid+'\')">🗺️ Live map</button><button class="btn sm2" style="flex:1;background:linear-gradient(135deg,#1e3a6e,#2d5aa8)" onclick="Cam(\''+b.bid+'\')">📷 Camera</button><button class="btn g sm2" onclick="Cn(\''+b.bid+'\')">Cancel</button></div></div>'}).join("")}
function R(){if(S.auth){app.innerHTML=authH();return}
var ro=SU?SU.role:"c";if(ro=="a"){app.innerHTML=admH();return}
var c=ro=="c";if(c&&S.pg!="home"&&S.pg!="bk")S.pg="home";if(!c&&S.pg!="my"&&S.pg!="add")S.pg="my";
var an=(window.LP!==S.pg+ro);window.LP=S.pg+ro;var so=(window.LO!==""+S.open+(S.done?1:0));window.LO=""+S.open+(S.done?1:0);
var b=S.pg=="home"?homeH():S.pg=="bk"?bkH2():S.pg=="my"?ownH():addH();
app.innerHTML=hdr(c)+'<div class="mn'+(an?' an':'')+'">'+b+'</div>'+nav2(c)+(c?earnFab()+sheet():"");
var o=document.querySelector(".ov");if(o&&so)o.classList.add("go");if(an)setTimeout(function(){var m=document.querySelector(".mn");if(m)m.classList.remove("an")},1000)}
function Lg(r){if(SU&&SU.role!=r){sb.auth.signOut();SU=null;loadAll().catch(function(){});}S.auth=1;S.role=r;S.su=0;R()}





function DirP(){var d=window.D3,e=g("cr3");if(!d||!e)return;(window.DT||[]).forEach(clearTimeout);window.DT=[];
var d1=d.cx-d.x0,d2=Math.abs(d.sy-d.ly),o=Math.max(.2,d1/(d1+d2+1)*.8),X=function(x,y,r){return "translate("+(x-d.cw/2)+"px,"+(y-27)+"px) rotate("+r+"deg)"},fr=d.up?0:180,T=6200;
if(e.getAnimations)e.getAnimations().forEach(function(a){a.cancel()});
e.animate([{transform:X(d.x0,d.ly,90)},{transform:X(d.cx,d.ly,90),offset:o},{transform:X(d.cx,d.ly,fr),offset:o+.08},{transform:X(d.cx,d.sy,fr)}],{duration:T,fill:"forwards",easing:"ease-in-out"});
var s=g("stp"),say=function(t,m){window.DT.push(setTimeout(function(){if(g("stp"))g("stp").textContent=m},t))};
s.textContent="① Enter through the gate and show ID "+d.code;
say(900,d.col?"② Drive straight past "+d.col+" slot"+(d.col>1?"s":"")+" on each side":"② Your slot is right at the entrance");
say(T*o*.92,"③ Turn "+(d.up?"left":"right")+" into slot P"+(d.i+1));
say(T-300,"✅ You have arrived at slot P"+(d.i+1)+"!")}
function DirX(){var v=g("dv");if(v)v.remove();(window.DT||[]).forEach(clearTimeout)}
function At(t){S.at=t;S.cd=null;R()}


function admH(){var t=S.at||"ov",ns=0,bd2=0,pend=0,rev=0;D.forEach(function(p){ns+=p.s.length;p.s.forEach(function(x){if(x)bd2++});if(!ok2(p)&&p.nocimg)pend++});B.forEach(function(b){rev+=Math.round(b.pr*.15)+10});
var cu=AU.filter(function(u){return u.role=="c"}).length,ow=AU.filter(function(u){return u.role=="o"}).length;
var h='<div class="hd adm"><div class="row"><div style="display:flex;gap:10px;align-items:center"><img class="pn" src="'+PN+'" alt=""><div><div class="sm">ParkBnB</div><b class="loc">Admin Console</b></div></div><button class="lo" onclick="Out()">Log out</button></div></div><div class="mn">';
if(t=="ov")h+='<div class="kp"><div><b>'+D.length+'</b>Listings</div><div><b>'+ns+'</b>Total slots</div><div><b>'+bd2+'</b>Booked slots</div><div><b>₹'+rev+'</b>Platform revenue</div><div><b>'+cu+'</b>Customers</div><div><b>'+ow+'</b>Hosts</div></div><div class="card in"><div class="row"><b>🗺️ Supply goal</b><b>'+ns+'/100 slots</b></div><div class="bar"><i style="width:'+Math.min(100,ns)+'%"></i></div><div class="mu">Onboard hosts first so the map is never empty.</div></div>'+(pend?'<div class="note">⏳ '+pend+' NOC document(s) waiting for review. Open Listings.</div>':'');
if(t=="ls")D.forEach(function(p){var ok=ok2(p),nc=0,nk=0;p.s.forEach(function(x,i){ty(p,i)=="car"?nc++:nk++});
h+='<div class="card in"><div class="row"><b class="t">'+esc(p.nm)+'</b>'+nb(p)+'</div><div class="mu">📍 '+esc(p.ar)+' · Host: '+esc(p.on||"—")+'<br>🚗 '+nc+' · 🏍️ '+nk+' slots · '+free(p)+' free</div>'+(p.nocimg?'<img class="prev" style="margin-top:10px" src="'+p.nocimg+'" alt="NOC">':(ok?'':'<div class="mu" style="margin:8px 0">No NOC uploaded yet.</div>'))+'<div class="row" style="gap:8px;margin-top:10px">'+(ok?'':'<button class="btn sm2" '+(p.nocimg?'':'disabled style="opacity:.4" ')+'onclick="Vf('+p.id+')">Verify NOC</button><button class="btn g sm2" onclick="Rj('+p.id+')">Reject</button>')+'<button class="btn g sm2" style="margin-left:auto" onclick="Dl('+p.id+')">'+(S.cd==p.id?'Tap again to delete':'Delete')+'</button></div></div>'});
if(t=="bk")h+=B.length?B.slice().reverse().map(function(b){return '<div class="card in"><div class="row"><b class="t">'+esc(b.nm)+'</b><b>₹'+b.pr+'</b></div><div class="mu" style="margin:6px 0 10px">ID '+b.code+' · '+IC[b.vt||"car"]+' P'+(b.i+1)+' · '+b.d+'<br>Customer '+esc(b.cn||b.cp)+' · '+esc(b.vn||"")+'</div><button class="btn g sm2" onclick="Cn(\''+b.bid+'\')">Cancel booking</button></div>'}).join(""):'<p class="mu" style="text-align:center;margin-top:50px">No bookings yet.</p>';
if(t=="us")h+=AU.length?AU.map(function(u){return '<div class="card in"><div class="row"><b>'+esc(u.name)+'</b><span class="pill '+(u.role=="o"?'pr':'pg')+'">'+(u.role=="o"?'Host':'Customer')+'</span></div><div class="mu">'+esc(u.ph)+'</div></div>'}).join(""):'<p class="mu" style="text-align:center;margin-top:50px">No users yet.</p>';
h+='</div><div class="nav">'+[["ov","📊","Overview"],["ls","🅿️","Listings"],["bk","🧾","Bookings"],["us","👥","Users"]].map(function(x){return '<button class="'+(t==x[0]?'on':'')+'" onclick="At(\''+x[0]+'\')"><span>'+x[1]+'</span>'+x[2]+'</button>'}).join("")+'</div>';return h}

function csv(c,t){return t=="bike"?'<svg viewBox="0 0 18 54"><rect x="7" y="4" width="4" height="46" rx="2" fill="#11151f"/><rect x="5.5" y="14" width="7" height="22" rx="3.5" fill="'+c+'"/><rect x="1" y="12" width="16" height="3.2" rx="1.6" fill="#11151f"/><circle cx="9" cy="26" r="3.2" fill="#cfe8ff"/><rect x="7.5" y="1" width="3" height="4" rx="1.5" fill="#fff3a3"/></svg>':'<svg viewBox="0 0 30 54"><g fill="#11151f"><rect x="1.2" y="10" width="3.4" height="9" rx="1.4"/><rect x="25.4" y="10" width="3.4" height="9" rx="1.4"/><rect x="1.2" y="35" width="3.4" height="9" rx="1.4"/><rect x="25.4" y="35" width="3.4" height="9" rx="1.4"/></g><path d="M5 9 Q15 -1 25 9 L26.5 20 L26.5 43 Q26.5 53 15 53 Q3.5 53 3.5 43 L3.5 20 Z" fill="'+c+'"/><rect x="0.8" y="19" width="3.4" height="3.6" rx="1" fill="'+c+'"/><rect x="25.8" y="19" width="3.4" height="3.6" rx="1" fill="'+c+'"/><path d="M8.5 17 L21.5 17 L20 25.5 L10 25.5 Z" fill="#cfe8ff"/><rect x="9.5" y="25.5" width="11" height="9" rx="2" fill="rgba(0,0,0,.22)"/><path d="M10 34.5 L20 34.5 L21.5 41 L8.5 41 Z" fill="#cfe8ff"/><path d="M10 12.5 Q15 10.5 20 12.5" stroke="rgba(255,255,255,.4)" stroke-width="1" fill="none"/><ellipse cx="8.6" cy="8.6" rx="2.6" ry="1.6" fill="#fff3a3"/><ellipse cx="21.4" cy="8.6" rx="2.6" ry="1.6" fill="#fff3a3"/><rect x="7" y="50" width="5" height="1.8" rx=".9" fill="#ff4d4d"/><rect x="18" y="50" width="5" height="1.8" rx=".9" fill="#ff4d4d"/></svg>'}

function sh(c,f){var n=parseInt(c.slice(1),16),r=(n>>16)&255,gg=(n>>8)&255,b=n&255,m=function(v){return Math.min(255,Math.round(v*f))};return "rgb("+m(r)+","+m(gg)+","+m(b)+")"}
function bx(x,y,z,w,l,h,c,o){o=o||{};var t=o.t||c,f=o.f||sh(c,.8),s=o.s||sh(c,.62);
return '<div class="bx" style="left:'+x+'px;top:'+y+'px;width:'+w+'px;height:'+l+'px;transform:translateZ('+z+'px)"><i style="width:'+w+'px;height:'+l+'px;background:'+t+';border-radius:'+(o.r==null?2:o.r)+'px;transform:translateZ('+h+'px)"></i><i style="top:0;left:0;width:'+w+'px;height:'+h+'px;background:'+f+';transform-origin:0 0;transform:rotateX(90deg)"></i><i style="top:'+l+'px;left:0;width:'+w+'px;height:'+h+'px;background:'+f+';transform-origin:0 0;transform:rotateX(90deg)"></i><i style="top:0;left:0;width:'+h+'px;height:'+l+'px;background:'+s+';transform-origin:0 0;transform:rotateY(-90deg)"></i><i style="top:0;left:'+w+'px;width:'+h+'px;height:'+l+'px;background:'+s+';transform-origin:0 0;transform:rotateY(-90deg)"></i></div>'}
function v3(c,t){var k="#11151f",o="";
if(t=="bike"){o+='<div class="gs" style="width:14px;height:58px"></div>'+bx(6.5,1,0,5,14,13,k,{r:3})+bx(6.5,39,0,5,14,13,k,{r:3})+bx(5.5,14,5,7,26,6,c,{r:3})+bx(5.5,30,11,7,10,3,"#2a2f3a")+bx(6,8,9,6,8,5,sh(c,.9))+bx(1,9,14,16,2.4,2.4,"#2a2f3a",{r:1})+bx(7.5,0,8,3,2,3,"#fff3a3");return '<div class="v3">'+o+'</div>'}
o+='<div class="gs" style="width:38px;height:62px"></div>'+bx(-2,7,0,5,11,9,k,{r:3})+bx(27,7,0,5,11,9,k,{r:3})+bx(-2,37,0,5,11,9,k,{r:3})+bx(27,37,0,5,11,9,k,{r:3})+bx(0,0,2,30,54,9,c,{r:7})+bx(4.5,15,11,21,25,8,c,{t:sh(c,1.12),f:"#8fbce6",s:"#a8d0f2",r:4})+bx(3,-.5,6,6,2,3,"#fff3a3",{r:1})+bx(21,-.5,6,6,2,3,"#fff3a3",{r:1})+bx(3,52.5,6,6,2,3,"#ff4d4d",{r:1})+bx(21,52.5,6,6,2,3,"#ff4d4d",{r:1});
return '<div class="v3">'+o+'</div>'}
function Dir(bid){var b=B.filter(function(x){return x.bid==bid})[0],p=b&&P(b.pid);if(!p){alert("Booking not found");return}
var n=p.s.length,cols=Math.ceil(n/2),W=54,H=82,G=8,LN=76,GX=70,tY=8,lY=tY+H+8,bY=lY+LN+8,TH=bY+H+8,TW=GX+cols*(W+G)+G,i=b.i,col=Math.floor(i/2),up=(i%2==0),cx=GX+G+col*(W+G)+W/2,ly=lY+LN/2,sy=up?tY+H/2:bY+H/2,x0=28,vt=b.vt||"car",cw=vt=="bike"?18:30;
var h='<div class="as" style="width:'+TW+'px;height:'+TH+'px"></div><div class="lane" style="left:'+GX+'px;top:'+lY+'px;width:'+(TW-GX)+'px;height:'+LN+'px"></div><div class="gate" style="top:'+(ly-24)+'px">GATE</div>';
for(var k=0;k<n;k++){var c2=Math.floor(k/2),u=(k%2==0),me=(k==i),oc=p.s[k]&&!me,tk=ty(p,k);h+='<div class="sl3'+(me?' mine':'')+'" style="left:'+(GX+G+c2*(W+G))+'px;top:'+(u?tY:bY)+'px;width:'+W+'px;height:'+H+'px"><span>P'+(k+1)+'</span>'+(oc?'<i class="oc" style="left:'+(tk=="bike"?18:12)+'px">'+v3("#8b93a3",tk)+'</i>':'')+'</div>'}
h+='<div class="pth" style="left:'+x0+'px;top:'+(ly-3)+'px;width:'+(cx-x0)+'px"></div><div class="pth v" style="left:'+(cx-3)+'px;top:'+Math.min(ly,sy)+'px;height:'+Math.abs(sy-ly)+'px"></div><img class="pin3" src="'+PN+'" alt="" style="left:'+(cx-22)+'px;top:'+(sy-40)+'px"><div class="cr" id="cr3" style="width:'+cw+'px;height:54px;left:0;top:0">'+v3("#e04a26",vt)+'</div>';
var sc=Math.min(1.15,(Math.min(innerWidth,640)-24)/TW);DirX();var d=document.createElement("div");d.id="dv";d.className="dir";
d.innerHTML='<div class="dh"><div class="row"><div><div class="sm">Booking '+esc(b.code)+'</div><b class="loc">Slot P'+(i+1)+' · '+esc(p.nm)+'</b></div><button class="lo" onclick="DirX()">Close</button></div></div><div class="stg"><div class="l3" style="width:'+TW+'px;height:'+TH+'px;--k:'+sc+'">'+h+'</div></div><div class="dc"><div class="stp" id="stp"></div><div class="row" style="gap:10px"><button class="btn g" onclick="DirP()">↻ Replay</button><button class="btn" onclick="DirX();Cam(\''+b.bid+'\')">📷 Live camera</button></div></div>';
document.body.appendChild(d);window.D3={cx:cx,ly:ly,sy:sy,x0:x0,up:up,col:col,cw:cw,i:i,code:b.code};DirP()}
var TL=null;
function Pin(){if(!navigator.geolocation){alert("Location is not supported on this device");return}g("pinh").textContent="Getting location…";navigator.geolocation.getCurrentPosition(function(p){TL={lat:p.coords.latitude,lng:p.coords.longitude};g("pinh").textContent="📍 Pinned ("+TL.lat.toFixed(5)+", "+TL.lng.toFixed(5)+")"},function(){g("pinh").textContent="Could not read location. Allow location access and try again."},{enableHighAccuracy:true,timeout:15000})}
function hav(a,b,c,d){var r=Math.PI/180,x=(c-a)*r,y=(d-b)*r,h=Math.sin(x/2)*Math.sin(x/2)+Math.cos(a*r)*Math.cos(c*r)*Math.sin(y/2)*Math.sin(y/2);return 12742000*Math.asin(Math.sqrt(h))}
function brg(a,b,c,d){var r=Math.PI/180,y=Math.sin((d-b)*r)*Math.cos(c*r),x=Math.cos(a*r)*Math.sin(c*r)-Math.sin(a*r)*Math.cos(c*r)*Math.cos((d-b)*r);return (Math.atan2(y,x)/r+360)%360}
function Cam(bid){var b=B.filter(function(x){return x.bid==bid})[0],p=b&&P(b.pid);if(!p)return;CamX();
var c=window.C={b:b,p:p,hd:null,pos:null,sim:false,sd:220,sr:35,t:0};
var dest=p.lat!=null?p.lat+","+p.lng:encodeURIComponent(p.addr||p.nm+", "+p.ar);
var d=document.createElement("div");d.id="cv";d.className="cam";
d.innerHTML='<video id="cvv" autoplay playsinline muted></video><div class="chud"><div class="row"><div><div class="sm">Live guide · Slot P'+(b.i+1)+'</div><b class="loc">'+esc(p.nm)+'</b></div><button class="lo" onclick="CamX()">Close</button></div><div class="cdist"><b id="cd">--</b><span id="cs2">Finding your location…</span></div></div><div class="ar"><div class="fl" id="fl"><div class="rb"></div></div></div><div class="cpin hide" id="cp"><img src="'+PN+'" alt=""><b id="cpd"></b></div><div class="turn hide" id="tn"></div><svg class="rdr" viewBox="-60 -60 120 120"><circle r="58" fill="rgba(0,0,0,.5)" stroke="rgba(255,255,255,.4)"/><circle r="38" fill="none" stroke="rgba(255,255,255,.2)"/><circle r="19" fill="none" stroke="rgba(255,255,255,.2)"/><g id="rn"><text y="-46" text-anchor="middle" fill="#fff" font-size="11" font-weight="800">N</text></g><line id="rl" x1="0" y1="0" x2="0" y2="0" stroke="#ffce56" stroke-width="2" stroke-dasharray="4 3"/><circle id="rd" r="6" fill="#e04a26" stroke="#fff" stroke-width="2"/><path d="M0 -7 L6 6 L0 3 L-6 6 Z" fill="#fff"/></svg><button class="btn cgo hide" id="cgo" onclick="CamX();Dir(\''+b.bid+'\')">Arrived · open 3D slot guide</button><div class="cbt"><button class="btn g" onclick="CamS()">▶ Simulate walk</button><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination='+dest+'&travelmode=walking">Live map (Google)</a></div>';
document.body.appendChild(d);
if(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia)navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false}).then(function(s){if(window.C!==c){s.getTracks().forEach(function(t){t.stop()});return}c.st=s;g("cvv").srcObject=s}).catch(function(){g("cs2").textContent="Camera is blocked here. Open this page in your phone browser to use it."});
if(navigator.geolocation&&p.lat!=null)c.wid=navigator.geolocation.watchPosition(function(q){c.pos={lat:q.coords.latitude,lng:q.coords.longitude};CamU()},function(){g("cs2").textContent="Allow location access, or tap Simulate walk to preview."},{enableHighAccuracy:true,maximumAge:1000});
var oh=function(e){var h=e.webkitCompassHeading!=null?e.webkitCompassHeading:((e.absolute||e.type=="deviceorientationabsolute")&&e.alpha!=null?(360-e.alpha)%360:null);if(h!=null){c.hd=c.hd==null?h:(c.hd+(((h-c.hd+540)%360)-180)*.25+360)%360;CamU()}};c.oh=oh;
var go=function(){addEventListener("deviceorientationabsolute",oh,true);addEventListener("deviceorientation",oh,true)};
if(window.DeviceOrientationEvent&&DeviceOrientationEvent.requestPermission){DeviceOrientationEvent.requestPermission().then(function(r){if(r=="granted")go()}).catch(function(){})}else go();
if(p.lat==null){g("cs2").textContent="Host has not pinned the exact location yet. Showing a demo walk.";CamS()}else CamU()}
function CamS(){var c=window.C;if(!c)return;c.sim=!c.sim;clearInterval(c.iv);if(c.sim){c.sd=220;c.t=0;c.iv=setInterval(function(){c.t+=.1;c.sd=Math.max(0,c.sd-1.3);c.sr=40*Math.sin(c.t/1.2)*Math.min(1,c.sd/150);CamU()},100)}CamU()}
function CamU(){var c=window.C;if(!c||!g("cd"))return;var d=null,rel=0;
if(c.sim){d=c.sd;rel=c.sr}else if(c.pos&&c.p.lat!=null){d=hav(c.pos.lat,c.pos.lng,c.p.lat,c.p.lng);rel=((brg(c.pos.lat,c.pos.lng,c.p.lat,c.p.lng)-(c.hd==null?0:c.hd)+540)%360)-180}
if(d==null){g("fl").style.opacity=0;return}
var near=d<20,n=c.b.i+1;g("fl").style.opacity=near?0:1;g("fl").style.setProperty("--r",rel+"deg");
g("cd").textContent=d<1000?Math.round(d)+" m":(d/1000).toFixed(1)+" km";
g("cs2").textContent=near?"You are here. Follow the 3D guide to slot P"+n:(c.sim?"Demo walk · ":"")+(Math.abs(rel)<20?"Go straight ahead":rel>0?"Turn right":"Turn left");
var inv=Math.abs(rel)<45&&!near;g("cp").classList.toggle("hide",!inv);if(inv){g("cp").style.left=(50+rel/45*40)+"%";g("cpd").textContent="P"+n+" · "+Math.round(d)+" m"}
var tn=g("tn"),side=Math.abs(rel)>=45&&!near;tn.classList.toggle("hide",!side);if(side){tn.className="turn "+(rel>0?"r":"l");tn.textContent=rel>0?"➡":"⬅"}
g("cgo").classList.toggle("hide",!near);
var a=rel*Math.PI/180,rr=Math.min(52,52*Math.log(1+d)/Math.log(501)),x=rr*Math.sin(a),y=-rr*Math.cos(a);g("rd").setAttribute("cx",x);g("rd").setAttribute("cy",y);g("rl").setAttribute("x2",x);g("rl").setAttribute("y2",y);
g("rn").setAttribute("transform","rotate("+(-(c.sim?0:(c.hd||0)))+")")}
function CamX(){var c=window.C;if(c){clearInterval(c.iv);if(c.st)c.st.getTracks().forEach(function(t){t.stop()});if(c.wid!=null&&navigator.geolocation)navigator.geolocation.clearWatch(c.wid);if(c.oh){removeEventListener("deviceorientationabsolute",c.oh,true);removeEventListener("deviceorientation",c.oh,true)}}window.C=null;var v=g("cv");if(v)v.remove()}



