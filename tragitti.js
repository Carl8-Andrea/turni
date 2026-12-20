// Calcolo dei tragitti con i mezzi pubblici, tutto sul telefono. Dati: orari.json (GTT S.p.A., dati aperti).
// Ricerca a ritroso: dall'ora in cui bisogna essere sul posto all'ultimo momento utile per partire.
const Tragitti=(()=>{
  // [nome, fermate in direzione A, fermate in direzione R] oppure [nome, lat, lon] per i depositi
  const POSTI={GERB:['Deposito Gerbido',45.03942,7.58828],VENA:['Deposito Venaria',['404'],['405']],SPAO:['Deposito San Paolo',['1222'],['126']],
    CATT:['Piazza Cattaneo',['307'],['308']],ORSA:['Orbassano / Sebastopoli',['728'],['729']],ORSN:['Orbassano / Sebastopoli (Santa Rita)',['317'],['318']],
    CLGR:['Collegno, Francia / Gramsci',['969'],['968']],SIRA:['Siracusa / Monfalcone',['1222'],['126']],CLMA:['Francia / Macedonia',['853'],['852']],
    LING:['Stazione Lingotto',['2604'],['2603']],FILA:['Gorizia / Filadelfia',['1665'],['1666']],CAIO:['Piazza Caio Mario',['1103'],['1102']],
    CAIA:['Piazza Caio Mario, capolinea 63B',['1232'],['1232']],CAIQ:['Piazza Caio Mario, capolinea 39',['1119'],['1119']],OSET:['Orbassano / Settembrini',['299'],['300']],
    GRGO:['Grugliasco, Echirolles / Goito',['1971'],['2652']],BABE:['Barbera / Unione Sovietica',['1169'],['1170']],PORT:['Portone / Gorini',['691'],['690']],
    LEPA:['Corso Lepanto',['1105'],['2528']],FERM:['Stazione Fermi',['5001'],['884']],SABN:['Piazza Sabotino',['2392'],['550']],OMER:['Piazza Omero',['3423'],['3423']],
    OMRO:['Piazza Omero',['309'],['3436']],BENS:['Piazza Bengasi',['2430'],['908']],MASU:['Piazza Massaua',['1854','1855'],['1853']],STPL:['Piazza Stampalia',['2410'],['2409']],
    CARH:['Piazza Carducci',['739'],['740']],CASJ:['Piazza Castello',['471'],['472']],MARO:['Corso Maroncelli',['1182'],['1182']],NUOV:['Porta Nuova',['39'],['40']]};
  const PRIMA=240,ATTESA=2,CAMBI=4,A_PIEDI={inizio:1000,fine:800,cambio:400,diretto:2200};
  let D=null;
  const metri=(a,b,c,d)=>Math.hypot((a-c)*110540,(b-d)*78630);
  const minPiedi=m=>Math.ceil(m*1.3/75);            // strada un po' più lunga della linea retta, 4,5 km/h
  async function carica(){
    if(D)return D;
    const r=await fetch('orari.json');if(!r.ok)throw new Error('orari non raggiungibili');
    const q=await r.json(),n=q.fermate.length,in_=Array.from({length:n},()=>[]);
    q.schemi.forEach((s,i)=>{
      s[4]=s[4].map(p=>{const o=new Int16Array(p.length+1);for(let j=0;j<p.length;j++)o[j+1]=o[j]+p.charCodeAt(j)-48;return o});
      s[3].forEach((f,j)=>in_[f].push([i,j]));
    });
    const ord=[...q.fermate.keys()].sort((a,b)=>q.fermate[a][2]-q.fermate[b][2]),vic=Array.from({length:n},()=>[]),gr=A_PIEDI.cambio/110540;
    for(let x=0;x<n;x++)for(let y=x+1;y<n;y++){
      const a=q.fermate[ord[x]],b=q.fermate[ord[y]];if(b[2]-a[2]>gr)break;
      const m=metri(a[2],a[3],b[2],b[3]);if(m<=A_PIEDI.cambio){vic[ord[x]].push([ord[y],minPiedi(m)]);vic[ord[y]].push([ord[x],minPiedi(m)])}
    }
    return D={...q,in_,vic,cod:new Map(q.fermate.map((f,i)=>[f[0],i]))};
  }
  // punti di un posto cambio: se la direzione è nota vale solo la sua fermata
  function punti(sigla,dir){
    const p=POSTI[sigla];if(!p)return null;
    if(typeof p[1]==='number')return [[p[1],p[2]]];
    return [...new Set(dir==='A'?p[1]:dir==='R'?p[2]:[...p[1],...p[2]])].map(c=>D.fermate[D.cod.get(c)]).filter(Boolean).map(f=>[f[2],f[3]]);
  }
  const vicine=(pt,max)=>{const o=[];D.fermate.forEach((f,i)=>{let m=1e9;for(const [a,b] of pt)m=Math.min(m,metri(f[2],f[3],a,b));if(m<=max)o.push([i,minPiedi(m)])});return o};
  const sposta=(k,n)=>{const [y,m,d]=k.split('-').map(Number),x=new Date(Date.UTC(y,m-1,d+n));return x.toISOString().slice(0,10)};
  // corse utili tra T-PRIMA e T, comprese quelle del giorno prima dopo mezzanotte e del giorno dopo
  function corse(giorno,T){
    const att=[-1,0,1].map(n=>[n*1440,new Set(D.giorni[sposta(giorno,n)]||[])]),cache=new Map();
    return i=>{
      let o=cache.get(i);if(o)return o;o=[];const s=D.schemi[i];
      for(const [off,sv] of att)for(const [id,l] of s[5]){if(!sv.has(id))continue;
        for(let j=0;j<l.length;j+=2){const a=l[j]+off,p=s[4][l[j+1]];if(a<=T&&a+p[p.length-1]>=T-PRIMA)o.push([a,p])}}
      cache.set(i,o);return o;
    };
  }
  function cerca(limite,corseDi,partenza,arrivo){
    const best=new Map(),giri=[new Map()],trovati=[];
    for(const [s,w] of arrivo){const t=limite-w;giri[0].set(s,{t,fine:w});best.set(s,t)}
    for(let g=1;g<=CAMBI;g++){
      const prec=giri[g-1],ora=new Map(),sch=new Map();
      for(const s of prec.keys())for(const [i,j] of D.in_[s])if(j>(sch.get(i)??0))sch.set(i,j);
      for(const [i,da] of sch){
        const s=D.schemi[i],lista=corseDi(i);if(!lista.length)continue;let cur=null,giu=0;
        for(let j=da;j>=0;j--){
          const f=s[3][j];
          if(cur&&j<giu){const p=cur[0]+cur[1][j],t=p-ATTESA;if(t>(best.get(f)??-1e9)){best.set(f,t);ora.set(f,{t,corsa:cur,i,su:j,giu,poi:prec.get(s[3][giu])})}}
          const e=prec.get(f);if(!e||!j)continue;
          for(const c of lista){const x=c[0]+c[1][j];if(x<=e.t&&(!cur||x>cur[0]+cur[1][j])){cur=c;giu=j}}
        }
      }
      let m=null;for(const [s,w] of partenza){const e=ora.get(s);if(e?.corsa&&(!m||e.t-w>m.t))m={t:e.t-w,w,e}}
      if(m)trovati.push(m);
      for(const [s,e] of [...ora])if(e.corsa)for(const [v,w] of D.vic[s]){const t=e.t-w;if(t>(best.get(v)??-1e9)){best.set(v,t);ora.set(v,{t,piedi:w,poi:e})}}
      if(!ora.size)break;giri.push(ora);
    }
    return trovati;
  }
  const fer=i=>({n:D.fermate[i][1],c:D.fermate[i][0]});
  function componi(m,limite){
    const passi=[];let e=m.e,t=m.t;
    passi.push({piedi:m.w,da:t,a:t+m.w});
    while(e){
      if(e.corsa){const s=D.schemi[e.i],a=e.corsa[0]+e.corsa[1][e.su],b=e.corsa[0]+e.corsa[1][e.giu];
        passi.push({linea:s[0],verso:s[2],da:a,a:b,su:fer(s[3][e.su]),giu:fer(s[3][e.giu]),fermate:e.giu-e.su});t=b}
      else if(e.piedi){passi.push({piedi:e.piedi,da:t,a:t+e.piedi});t+=e.piedi}
      else{passi.push({piedi:e.fine,da:t,a:t+e.fine});t+=e.fine}
      e=e.poi;
    }
    return {parti:m.t,arrivi:t,cambi:passi.filter(p=>p.linea).length-1,passi};
  }
  // T = minuto del giorno in cui inizia la ripresa; nonPrima = minuto prima del quale non si può partire
  function calcola({giorno,T,da,a,nonPrima=-1e9}){
    if(!D.giorni[giorno])return {stato:'orari'};
    const corseDi=corse(giorno,T),pa=vicine(da,A_PIEDI.inizio),ar=vicine(a,A_PIEDI.fine),tutti=[];
    let m=1e9;for(const x of da)for(const y of a)m=Math.min(m,metri(...x,...y));
    if(m<=A_PIEDI.diretto){const w=minPiedi(m);tutti.push({parti:T-15-w,arrivi:T-15,cambi:-1,passi:[{piedi:w,da:T-15-w,a:T-15}]})}
    for(let an=10;an<=40;an+=5){
      let meglio=-1e9;
      for(const x of cerca(T-an,corseDi,pa,ar))if(x.t>=meglio+5){meglio=x.t;tutti.push(componi(x,T-an))}
    }
    const buoni=tutti.filter(v=>v.parti>=nonPrima&&v.parti>=T-PRIMA),chiave=v=>v.passi.map(p=>(p.linea||'p')+p.da).join();
    const unici=[...new Map(buoni.map(v=>[chiave(v),v])).values()];
    const giusti=unici.filter(v=>T-v.arrivi<=45),lista=giusti.length?giusti:unici;
    const voto=v=>v.parti-7*Math.max(0,v.cambi)-Math.max(0,15-(T-v.arrivi))-(v.cambi<0?v.passi[0].piedi/3:0);
    const netti=lista.filter(v=>!lista.some(u=>u!==v&&u.parti>=v.parti&&u.arrivi<=v.arrivi&&u.cambi<=v.cambi)).sort((x,y)=>voto(y)-voto(x));
    return netti.length?{stato:'ok',presto:!giusti.length,viaggi:netti.slice(0,giusti.length?4:1)}:{stato:tutti.length?'tempo':'nessuno'};
  }
  return {carica,calcola,punti,POSTI,fine:()=>D?.fine};
})();
