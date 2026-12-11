

const ENGINE = {
  SR: 50,
  WIN_SEC: 3.0,
  PROM_RATIO: 0.33,
  AMP_HUGE: 0.100,
  MIN_AMP_STRONG: 0.050,

  MIN_AMP_PERIODIC: 0.018,

  R_PERIODIC: 0.45,
  R_STRICT: 0.60,
  PERIOD_LO: 185, PERIOD_HI: 720,
  GAP_FLOOR_MS: 120,
  MIN_RISE_FLOOR: 0.014,
  FILTER_LAG_MS: 40,

  Q_BASE: 0.88,
  Q_FLOOR: 0.06,
  R_HIST_MIN: 0.35,
  CV_MAX: 0.10,
  GAP_NO_LOCK_MS: 280,
  GAP_LOCK_RATIO: 0.55,
  PROM_K_NOLOCK: 1.70,
  PROM_K_STEADY: 0.75,
  GAP_OK_LO: 0.70, GAP_OK_HI: 1.40,
  GAP_FILL_TOL: 0.45,

  HFIX:true, HFIX_R:0.75,
  LFILL:true, LF_LO2:1.55, LF_HI2:2.5, LF_HI3:3.5, LF_EVID:0.45,
};
ENGINE.NWIN     = Math.round(ENGINE.SR * ENGINE.WIN_SEC);
ENGINE.MIN_FILL = Math.round(ENGINE.SR * 0.6);
ENGINE.LAG_MIN  = Math.round(ENGINE.SR * 0.16);
ENGINE.LAG_MAX  = Math.round(ENGINE.SR * 1.40);

let K_UP = 0.42;
function sliderToRatio(v){ return 0.60 - (v/100)*(0.60-0.30); }
function setKUp(v){ K_UP = v; }

function qtile(sorted, q){
  const i=(sorted.length-1)*q, lo=Math.floor(i), hi=Math.ceil(i);
  return sorted[lo]+(sorted[hi]-sorted[lo])*(i-lo);
}

function autocorrPeak(d){
  const n=d.length, maxLag=Math.min(ENGINE.LAG_MAX, Math.floor(n/2));
  if(maxLag<=ENGINE.LAG_MIN+1) return {r:0,lag:0};
  const R=new Float64Array(maxLag+2);
  for(let lag=Math.max(1,ENGINE.LAG_MIN-1); lag<=maxLag+1 && lag<n; lag++){
    let num=0,e1=0,e2=0;
    for(let i=0;i+lag<n;i++){ num+=d[i]*d[i+lag]; e1+=d[i]*d[i]; e2+=d[i+lag]*d[i+lag]; }
    const den=Math.sqrt(e1*e2); R[lag]= den>0 ? num/den : 0;
  }
  let best=0;
  for(let lag=ENGINE.LAG_MIN; lag<=maxLag; lag++)
    if(R[lag]>R[lag-1] && R[lag]>=R[lag+1] && R[lag]>best) best=R[lag];
  if(best<=0) return {r:0,lag:0};
  for(let lag=ENGINE.LAG_MIN; lag<=maxLag; lag++)
    if(R[lag]>R[lag-1] && R[lag]>=R[lag+1] && R[lag]>=best*0.85) return {r:R[lag],lag};
  return {r:0,lag:0};
}

function createJumpEngine(){
  const C=ENGINE, NWIN=C.NWIN;
  const E={ counting:false, recoverGaps:false, hasCountedPeak:false, jumpLastT:0, acTick:0 };

  E.recalibrate=function(){
    E.sigBuf=new Float64Array(NWIN); E.sigFilled=0; E.sigIdx=0;
    E.gridT=null; E.prevSampT=null; E.prevSampV=null; E.torsoS=null;
    E.mA=E.mB=E.mC=E.aA=E.aB=null; E.sigNow=null;
    E.jumpHipY=null; E.jumpBaselineY=null; E.curTorso=null;
    E.ampNow=0; E.baseNow=0; E.periodR=0; E.periodMs=0; E.periodCV=1; E.gateOn=false;
    E.curUPv=C.MIN_RISE_FLOOR; E.runMax=-1e9; E.runMaxT=0; E.armed=false;
    E.pHist=[]; E.peakTs=[]; E.rhythmOK=false; E.pendingTs=[]; E.prevGate=false; E.backfilled=false;
    E.jumpState='ground'; E.curRiseNorm=0; E.jumpLastT=0; E.hasCountedPeak=false; E.calibrating=true;
    E.cntTs=[]; E.riseH=[];
  };

  E.resetCount=function(){
    E.jumpState='ground'; E.jumpLastT=0; E.curRiseNorm=0;
    E.hasCountedPeak=false;
    E.runMax=-1e9; E.armed=false; E.pendingTs=[]; E.prevGate=E.gateOn; E.backfilled=false;
    E.cntTs=[];
  };
  E.markStart=function(t){ E.jumpLastT=t; };

  function pushSig(v){ E.sigBuf[E.sigIdx]=v; E.sigIdx=(E.sigIdx+1)%NWIN; if(E.sigFilled<NWIN) E.sigFilled++; }

  E.feed=function(hipY, torso, t, onEvent){
    if(!(torso>0.02)) return;
    E.curTorso=torso;

    E.torsoS = (E.torsoS==null) ? torso : E.torsoS*0.96 + torso*0.04;
    const raw = hipY/E.torsoS;
    if(E.gridT==null){ E.gridT=t; E.prevSampT=t; E.prevSampV=raw; return; }
    const step=1000/C.SR;
    let guard=0;
    while(E.gridT+step<=t && guard++<300){
      E.gridT+=step;
      const u=(E.gridT-E.prevSampT)/Math.max(1e-6,(t-E.prevSampT));
      const v=E.prevSampV+(raw-E.prevSampV)*Math.max(0,Math.min(1,u));

      E.mC=E.mB; E.mB=E.mA; E.mA=v;
      let med=v;
      if(E.mC!=null){ const s=[E.mA,E.mB,E.mC].sort((p,q)=>p-q); med=s[1]; }

      E.aB=E.aA; E.aA=med;
      E.sigNow=(E.aB!=null)?(med+E.aA+E.aB)/3:med;
      pushSig(E.sigNow);
      analyzeWindow(E.gridT, onEvent);
    }
    E.prevSampT=t; E.prevSampV=raw;
    E.jumpHipY = (E.sigNow!=null && E.torsoS!=null) ? E.sigNow*E.torsoS : hipY;
  };

  function analyzeWindow(now, onEvent){
    E.calibrating = E.sigFilled<C.MIN_FILL;
    if(E.calibrating) return;

    const locked = E.periodR>=C.R_PERIODIC && E.periodMs>0;
    const wantMs = locked ? Math.max(700, Math.min(C.WIN_SEC*1000, E.periodMs*2.5)) : C.WIN_SEC*1000;
    const n = Math.min(E.sigFilled, Math.round(wantMs/1000*C.SR));
    const x=new Float64Array(n);
    for(let i=0;i<n;i++) x[i]=E.sigBuf[(E.sigIdx-n+i+NWIN)%NWIN];

    const d=new Float64Array(n);
    if(locked){
      let sx=0,sy=0,sxx=0,sxy=0;
      for(let i=0;i<n;i++){ sx+=i; sy+=x[i]; sxx+=i*i; sxy+=i*x[i]; }
      const den=n*sxx-sx*sx;
      const slope=den!==0?(n*sxy-sx*sy)/den:0, icpt=(sy-slope*sx)/n;
      for(let i=0;i<n;i++) d[i]=x[i]-(icpt+slope*i);
    } else {
      for(let i=0;i<n;i++) d[i]=x[i];
    }

    const sorted=Float64Array.from(d).sort();
    E.baseNow=qtile(sorted,C.Q_BASE);
    E.ampNow=Math.max(0, E.baseNow-qtile(sorted,C.Q_FLOOR));

    if((E.acTick++%4)===0){
      const nf=E.sigFilled;
      const xf=new Float64Array(nf);
      for(let i=0;i<nf;i++) xf[i]=E.sigBuf[(E.sigIdx-nf+i+NWIN)%NWIN];
      let fx=0,fy=0,fxx=0,fxy=0;
      for(let i=0;i<nf;i++){ fx+=i; fy+=xf[i]; fxx+=i*i; fxy+=i*xf[i]; }
      const fden=nf*fxx-fx*fx;
      const fslope=fden!==0?(nf*fxy-fx*fy)/fden:0, ficpt=(fy-fslope*fx)/nf;
      const df=new Float64Array(nf);
      for(let i=0;i<nf;i++) df[i]=xf[i]-(ficpt+fslope*i);
      const ac=autocorrPeak(df);
      E.periodR=ac.r; E.periodMs= ac.lag>0 ? ac.lag*1000/C.SR : 0;
      if(E.periodMs>0 && ac.r>=C.R_HIST_MIN){
        E.pHist.push(E.periodMs); if(E.pHist.length>8) E.pHist.shift();
        if(E.pHist.length>=5){
          const mu=E.pHist.reduce((a,b)=>a+b,0)/E.pHist.length;
          let vr=0; for(const p of E.pHist) vr+=(p-mu)*(p-mu);
          E.periodCV=Math.sqrt(vr/E.pHist.length)/mu;
        }
      } else { E.pHist.length=0; E.periodCV=1; }
    }

    const periodic = E.periodR>=C.R_PERIODIC && E.periodMs>0;

    const steady = E.periodR>=C.R_STRICT && E.periodCV<=C.CV_MAX &&
                   E.periodMs>=C.PERIOD_LO && E.periodMs<=C.PERIOD_HI && E.rhythmOK;
    E.gateOn = (E.ampNow>=C.AMP_HUGE) ||
               (E.ampNow>=C.MIN_AMP_STRONG && E.periodR>=C.R_PERIODIC) ||
               (steady && E.ampNow>=C.MIN_AMP_PERIODIC);

    E.curUPv = Math.max(C.MIN_RISE_FLOOR, E.ampNow*K_UP);
    const rise = E.baseNow - d[n-1];
    E.curRiseNorm = Math.max(0, rise);
    if(C.LFILL){ (E.riseH||(E.riseH=[])).push([now,rise]); if(E.riseH.length>200) E.riseH.shift(); }
    E.jumpBaselineY = (E.sigNow!=null && E.torsoS!=null) ? (E.sigNow+rise)*E.torsoS : E.jumpBaselineY;

    let pEff=E.periodMs;
    if(C.HFIX && E.cntTs && E.cntTs.length>=5 && pEff>0){
      const iv=[]; for(let i=1;i<E.cntTs.length;i++) iv.push(E.cntTs[i]-E.cntTs[i-1]);
      iv.sort((a,b)=>a-b); const md=iv[iv.length>>1];
      if(md<pEff*C.HFIX_R && md>=C.PERIOD_LO) pEff=md;
    }
    E.pEff=pEff;
    const minGap = periodic ? Math.max(C.GAP_FLOOR_MS, pEff*C.GAP_LOCK_RATIO) : C.GAP_NO_LOCK_MS;

    const promK = !periodic ? C.PROM_RATIO*C.PROM_K_NOLOCK : (steady ? C.PROM_RATIO*C.PROM_K_STEADY : C.PROM_RATIO);
    const prom = Math.max(C.MIN_RISE_FLOOR*0.6, E.ampNow*promK);

    while(E.pendingTs.length && now-E.pendingTs[0] > C.WIN_SEC*1000) E.pendingTs.shift();
    if(E.gateOn && !E.prevGate && E.counting && steady && E.periodMs>0 && E.pendingTs.length>=2){
      let lastT=-1e9, added=0;
      for(const pt of E.pendingTs){
        const gap=pt-lastT;
        if(lastT>-1e8 && (gap<E.periodMs*C.GAP_OK_LO || gap>E.periodMs*C.GAP_OK_HI)) { lastT=pt; continue; }
        lastT=pt; added++;
      }
      if(added>0) onEvent({type:'backfill', n:added});
      E.pendingTs=[];
    }
    E.prevGate=E.gateOn;

    if(rise>E.runMax){ E.runMax=rise; E.runMaxT=now; }
    if(!E.armed && E.runMax>E.curUPv){ E.armed=true; E.jumpState='air'; }
    if(E.armed && rise < E.runMax-prom){
      const ripple = pEff>0 ? pEff*0.5 : 100;
      if(!E.peakTs.length || (now-E.peakTs[E.peakTs.length-1])>=ripple){
        E.peakTs.push(now); if(E.peakTs.length>9) E.peakTs.shift();
      }
      if(E.peakTs.length>=5 && E.periodMs>0){
        let good=0;
        for(let i=1;i<E.peakTs.length;i++){
          const gap=E.peakTs[i]-E.peakTs[i-1];
          if(gap>=E.periodMs*C.GAP_OK_LO && gap<=E.periodMs*C.GAP_OK_HI) good++;
        }
        E.rhythmOK = good >= (E.peakTs.length-2);
      } else { E.rhythmOK=false; }

      if(E.gateOn && (now-E.jumpLastT)>minGap){

        let gapFill=0;
        if(E.recoverGaps && E.hasCountedPeak && E.jumpLastT>0 && periodic && E.periodR>=C.R_PERIODIC && E.periodMs>=C.PERIOD_LO){
          const ratio=(now-E.jumpLastT)/(C.HFIX?pEff:E.periodMs), steps=Math.round(ratio);
          if(steps>=2 && steps<=3 && Math.abs(ratio-steps)<=C.GAP_FILL_TOL) gapFill=steps-1;
        }

        if(C.LFILL && E.recoverGaps && E.hasCountedPeak && E.jumpLastT>0 && E.cntTs && E.cntTs.length>=5){
          const iv=[]; for(let i=1;i<E.cntTs.length;i++) iv.push(E.cntTs[i]-E.cntTs[i-1]);
          iv.sort((a,b)=>a-b); const m=iv[iv.length>>1], g=now-E.jumpLastT, r=g/m;
          let want=0; if(r>=C.LF_LO2&&r<C.LF_HI2) want=1; else if(r>=C.LF_HI2&&r<=C.LF_HI3) want=2;
          if(want && m>=C.PERIOD_LO && m<=C.PERIOD_HI){
            const a=E.jumpLastT+g*0.25, b=now-g*0.25; let mx=0;
            for(const q of (E.riseH||[])) if(q[0]>a&&q[0]<b&&q[1]>mx) mx=q[1];
            gapFill = (mx>=C.LF_EVID*Math.max(E.ampNow,1e-6)) ? want : 0;
          } else gapFill=0;
        }
        if(E.counting && gapFill) onEvent({type:'backfill',n:gapFill,gap:true});
        E.jumpLastT=now;
        if(E.counting){ onEvent({type:'jump', t:E.runMaxT-C.FILTER_LAG_MS}); E.hasCountedPeak=true; }
        (E.cntTs||(E.cntTs=[])).push(now); if(E.cntTs.length>8) E.cntTs.shift();
      } else if(!E.gateOn && E.counting){
        E.pendingTs.push(now);
        if(E.pendingTs.length>40) E.pendingTs.shift();
      }
      E.armed=false; E.runMax=rise; E.runMaxT=now; E.jumpState='ground';
    }
    if(!E.armed && rise < E.runMax-prom){ E.runMax=rise; E.runMaxT=now; }
  }

  E.recalibrate();
  return E;
}

export { createJumpEngine, ENGINE };
