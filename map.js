import { landmarks } from './landmarks.js';

const ratio = Math.cos(37.55 * Math.PI / 180);
const labels = {
  ddp: 'DDP', 'lotte-tower': '롯데월드타워', museum: '국립중앙박물관',
};
const positions = [[0, -24]];
for (const vertical of [-54, 34, -88, 69, -126, 106]) {
  for (const horizontal of [0, -66, 66, -126, 126, -181, 181]) positions.push([horizontal, vertical]);
}
const home = { lat: 37.549, lng: 127.015, zoom: 1 };
const districts = [
  ['종로구',37.594,126.977],['서대문구',37.571,126.926],['마포구',37.549,126.908],
  ['중구',37.562,127.000],['성동구',37.559,127.043],['광진구',37.55,127.087],
  ['용산구',37.534,126.982],['영등포구',37.514,126.901],['동작구',37.495,126.951],
  ['서초구',37.487,127.009],['강남구',37.500,127.048],['송파구',37.495,127.111],
  ['한강',37.532,126.922],
];

export class SeoulMap {
  constructor(container, canvas, markers, onSelect, report, thumbnail) {
    this.container=container;
    this.canvas=canvas;
    this.context=canvas.getContext('2d');
    this.camera={...home};
    this.markers=new Map();
    this.visited=new Set();
    this.route=[];
    for (const place of landmarks) {
      const button=document.createElement('button');
      button.type='button';
      button.className='map-pin';
      button.title=place.name;
      const label=document.createElement('span');
      label.className='pin-label';
      label.textContent=labels[place.id] || place.name;
      const mark=document.createElement('span');
      mark.className='pin-mark';
      mark.setAttribute('aria-hidden','true');
      button.append(thumbnail(place),label,mark);
      button.setAttribute('aria-label',place.name);
      button.addEventListener('click',()=>onSelect(place.id,true));
      markers.append(button);
      this.markers.set(place.id,{button,mark});
    }
    fetch('/assets/seoul-map.json').then(response=>{
      if (!response.ok) throw new Error();
      return response.json();
    }).then(data=>{this.geometry=data;this.render();})
      .catch(()=>report('지도 배경을 불러오지 못했습니다. 랜드마크 목록에서 기록할 수 있습니다.'));
    new ResizeObserver(()=>this.render()).observe(container);
    this.installDrag();
  }

  installDrag() {
    let drag;
    const target=this.canvas;
    target.addEventListener('pointerdown',event=>{
      if (event.button!==0) return;
      target.setPointerCapture(event.pointerId);
      drag={x:event.clientX,y:event.clientY,...this.camera};
      target.classList.add('dragging');
    });
    target.addEventListener('pointermove',event=>{
      if (!drag) return;
      this.camera.lng=clamp(drag.lng-(event.clientX-drag.x)/(this.scale*ratio),126.75,127.19);
      this.camera.lat=clamp(drag.lat+(event.clientY-drag.y)/this.scale,37.41,37.70);
      this.render();
    });
    target.addEventListener('lostpointercapture',()=>{
      drag=null;
      target.classList.remove('dragging');
    });
  }

  zoom(factor) {
    this.camera.zoom=clamp(this.camera.zoom*factor,.72,5);
    this.render();
  }

  reset() {
    this.camera={...home};
    this.render();
  }

  focus(place) {
    this.camera={lat:place.lat,lng:place.lng,zoom:Math.max(this.camera.zoom,1.32)};
    this.render();
  }

  setState(selected, visited, route) {
    this.selected=selected;
    this.visited=visited;
    this.route=route;
    this.render();
  }

  project(lng,lat) {
    return [
      this.width/2+(lng-this.camera.lng)*this.scale*ratio,
      this.height/2-(lat-this.camera.lat)*this.scale,
    ];
  }

  drawLayer(lines, fill, color, width) {
    const ctx=this.context;
    ctx.beginPath();
    for (const line of lines) {
      const a=this.project(126+line[0]/1e5,37+line[1]/1e5);
      ctx.moveTo(...a);
      for (let i=2;i<line.length;i+=2) ctx.lineTo(...this.project(126+line[i]/1e5,37+line[i+1]/1e5));
      if (fill) ctx.closePath();
    }
    if (fill) {
      ctx.fillStyle=color;
      ctx.fill();
    } else {
      ctx.lineWidth=width;
      ctx.strokeStyle=color;
      ctx.stroke();
    }
  }

  render() {
    this.width=this.container.clientWidth;
    this.height=this.container.clientHeight;
    if (!this.width || !this.height) return;
    const dpr=Math.min(devicePixelRatio,1.65);
    const w=Math.round(this.width*dpr), h=Math.round(this.height*dpr);
    if (this.canvas.width!==w || this.canvas.height!==h) {
      this.canvas.width=w;
      this.canvas.height=h;
    }
    const ctx=this.context;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    this.scale=Math.min(this.width/.178,this.height/.111)*this.camera.zoom;
    const sky=ctx.createRadialGradient(this.width*.54,this.height*.42,25,this.width*.53,this.height*.52,this.width*.74);
    sky.addColorStop(0,'#294357');
    sky.addColorStop(1,'#131e32');
    ctx.fillStyle=sky;
    ctx.fillRect(0,0,this.width,this.height);
    ctx.lineJoin=ctx.lineCap='round';
    if (this.geometry) {
      this.drawLayer(this.geometry.parks,true,'#28483f');
      this.drawLayer(this.geometry.roads,false,'#536c80',this.camera.zoom>.9 ? 1.7 : 1);
      this.drawLayer(this.geometry.water,true,'#263f67');
      this.drawLayer(this.geometry.streams,false,'#435d89',1.9);
    }
    ctx.textAlign='center';
    ctx.font='600 11px system-ui';
    for (const [name,lat,lng] of districts) {
      const [x,y]=this.project(lng,lat);
      ctx.fillStyle=name==='한강'?'#8ca8cb':'#a3b6ca';
      ctx.fillText(name,x,y);
    }
    if (this.route.length>1) {
      ctx.beginPath();
      for (const [i,place] of this.route.entries()) {
        const [x,y]=this.project(place.lng,place.lat);
        if (i) ctx.lineTo(x,y); else ctx.moveTo(x,y);
      }
      ctx.setLineDash([4,5]);
      ctx.strokeStyle='#bcd6f5';
      ctx.lineWidth=2.25;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    this.positionMarkers();
  }

  positionMarkers() {
    const frame=this.container.getBoundingClientRect();
    const blocked=[...this.container.querySelectorAll('.map-intro,.map-search,.zoom,.visit-card')]
      .filter(node=>node.getClientRects().length).map(node=>{
        const rect=node.getBoundingClientRect();
        return { left:rect.left-frame.left, top:rect.top-frame.top,
          right:rect.right-frame.left, bottom:rect.bottom-frame.top };
      });
    const places=[...landmarks].sort((a,b)=>Number(b.id===this.selected)-Number(a.id===this.selected) ||
      Number(this.visited.has(b.id))-Number(this.visited.has(a.id)));
    const ctx=this.context;
    for (const place of places) {
      const { button, mark }=this.markers.get(place.id);
      const [x,y]=this.project(place.lng,place.lat);
      button.hidden=x<2 || x>this.width-2 || y<2 || y>this.height-2;
      if (button.hidden) continue;
      const checked=this.visited.has(place.id);
      button.classList.toggle('checked',checked);
      button.classList.toggle('active',place.id===this.selected);
      button.setAttribute('aria-pressed',String(place.id===this.selected));
      mark.textContent=checked?'✓':'+';
      const width=button.offsetWidth, height=button.offsetHeight;
      let fallback;
      let best;
      for (const [dx,dy] of positions) {
        const cx=clamp(x+dx,width/2+7,this.width-width/2-7);
        const cy=clamp(y+dy,height/2+7,this.height-height/2-15);
        const bounds={left:cx-width/2-3,right:cx+width/2+3,top:cy-height/2-3,bottom:cy+height/2+3};
        const overlap=blocked.reduce((sum,b)=>sum+
          Math.max(0,Math.min(b.right,bounds.right)-Math.max(b.left,bounds.left))*
          Math.max(0,Math.min(b.bottom,bounds.bottom)-Math.max(b.top,bounds.top)),0);
        const candidate={cx,cy,bounds,overlap};
        if (!overlap) { best=candidate; break; }
        if (!fallback || overlap < fallback.overlap) fallback=candidate;
      }
      const spot=best || fallback;
      blocked.push(spot.bounds);
      button.style.left=spot.cx+'px';
      button.style.top=spot.cy+'px';
      ctx.strokeStyle=checked?'#9bd1bf99':'#bbd8f198';
      ctx.fillStyle=checked?'#bde3d7':'#d0e7fc';
      ctx.lineWidth=1.15;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.lineTo(spot.cx,spot.cy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x,y,2.6,0,Math.PI*2);
      ctx.fill();
    }
  }
}

const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
