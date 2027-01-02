/* Material coordinates are in the 1920 × 360 design frame. */
(() => {
  const top = 126, width = 1920, height = 360 - top;
  const falls = [
    {rim:[[218,146],[239,147],[242,153],[243,182],[246,198],[241,202],[220,201],[218,193],[221,172],[221,155]], speed:29},
    {rim:[[358,216],[383,217],[390,224],[394,248],[398,276],[397,280],[366,280],[364,270],[365,245],[363,225]], speed:38},
    {rim:[[437,286],[463,286],[474,291],[475,306],[480,339],[484,351],[479,356],[441,354],[440,342],[442,314],[441,296]], speed:43},
    {rim:[[1780,132],[1793,131],[1787,140],[1783,149],[1773,151],[1776,143]], speed:17},
    {rim:[[1734,155],[1766,154],[1761,169],[1759,195],[1757,225],[1756,240],[1745,246],[1722,242],[1724,233],[1727,203],[1728,179]], speed:46},
    {rim:[[1714,157],[1724,155],[1718,173],[1714,195],[1705,214],[1708,194],[1710,173]], speed:31}
  ];
  const rectangles = falls.map(({rim,speed},i) => {
    const xs=rim.map(p=>p[0]), ys=rim.map(p=>p[1]);
    const x=Math.min(...xs)-2,y=Math.min(...ys)-2;
    return {x,y,w:Math.max(...xs)-x+2,h:Math.max(...ys)-y+2,speed,seed:i*.271};
  });
  const foam = {dawn:"191,209,232",day:"223,247,255",dusk:"222,198,229",night:"132,174,216"};
  function create() {
    const buffer = document.createElement("canvas");
    const c = buffer.getContext("2d");
    let scale = 0;
    function begin(resolution) {
      if (resolution !== scale) {
        scale = resolution;
        buffer.width = Math.round(width*scale);
        buffer.height = Math.round(height*scale);
      }
      c.setTransform(buffer.width/width,0,0,buffer.height/height,0,0);
      c.globalAlpha=1;
      c.globalCompositeOperation="source-over";
      c.clearRect(0,0,width,height);
    }
    function finish(target, mask) {
      c.globalAlpha=1;
      c.globalCompositeOperation="destination-in";
      c.drawImage(mask,0,0,width,height);
      target.drawImage(buffer,0,top,width,height);
    }
    function sea(target,art,t,resolution) {
      begin(resolution);
      // Sample the original painted wavelets and the recorded light on separate passes.
      // Their shared phase locks the highlights to the crests, and the sky never moves.
      for (let y=14; y<height;) {
        const depth=(y-14)/(height-14);
        const band=Math.min(height-y,1.1+depth*1.8);
        const phase=y*(.82-.24*depth)-t*(1.55+depth*.46);
        const swell=Math.sin(phase)+.41*Math.sin(y*.159+t*.78);
        const dx=swell*(.4+depth*2);
        const dy=(.3+depth*1.05)*Math.sin(phase*.83-t*.21);
        const sy=Math.max(0,Math.min(height-band,y+dy));
        c.globalAlpha=1;
        c.drawImage(art.sea,0,sy*2,width*2,band*2,dx,y,width,band+.22);
        c.globalAlpha=.76+.21*Math.sin(phase+.46*Math.sin(y*.17));
        c.drawImage(art.glints,0,sy*2,width*2,band*2,dx*1.3,y,width,band+.22);
        y+=band;
      }
      finish(target,art.sea);
    }
    function waterfalls(target,art,t,resolution) {
      begin(resolution);
      for (const r of rectangles) {
        const range=r.h*.34, phase=(t*r.speed/range+r.seed)%1, other=(phase+.5)%1;
        // Each source strip travels down. Its reset occurs while the other sample is opaque.
        const mix=Math.abs(2*phase-1);
        for (let row=0;row<r.h;row+=2) {
          const band=Math.min(2,r.h-row);
          const v=(row+band/2)/r.h;
          const distance=range*4*v*(1-v);
          const y=r.y+row-top;
          const sy1=y-(phase-.5)*distance, sy2=y-(other-.5)*distance;
          c.globalAlpha=1;
          c.drawImage(art.falls,r.x*2,sy1*2,r.w*2,band*2,r.x,y,r.w,band+.15);
          c.globalAlpha=mix;
          c.drawImage(art.falls,r.x*2,sy2*2,r.w*2,band*2,r.x,y,r.w,band+.15);
        }
        // Small ribbons accelerate away from the same fixed lip and disappear into spray.
        c.fillStyle="rgb("+foam[art.phase]+")";
        for(let i=0;i<12;i++){
          const p=(t*r.speed/r.h*.83+i*.618+r.seed)%1;
          const u=(i*.3819+r.seed)%1;
          const x=r.x+r.w*(.11+.77*u)+Math.sin(p*3.2+i)*.6;
          const y=r.y-top+r.h*(.7*p+.3*p*p);
          c.globalAlpha=.21*Math.sin(p*Math.PI);
          c.fillRect(x,y,.55+.55*u,1.6+p*4.5);
        }
      }
      finish(target,art.falls);
    }
    return (target,art,t,resolution) => {
      sea(target,art,t,resolution);
      waterfalls(target,art,t,resolution);
    };
  }
  globalThis.ArchipelagoWater = {top,falls,create};
})();
