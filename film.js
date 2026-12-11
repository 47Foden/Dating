import { paintModel } from './models.js';

const WIDTH = 1080;
const HEIGHT = 1920;
const CLIP = 3.8;
const INTRO = 1.6;
const OUTRO = 1.6;
const FPS = 30;
const GLYPHS = '·:+*#%@';
const font = 'system-ui, "Noto Sans KR", sans-serif';
const mono = '"DejaVu Sans Mono", monospace';

export function filmPlan(days) {
  const clips = days.flatMap(({ date, places }) => places.map((place, index) => ({
    date, place, index, route: places,
  })));
  return { clips, duration: INTRO + clips.length * CLIP + OUTRO };
}

function text(ctx, value, x, y, size, color, options = {}) {
  ctx.font = `${options.weight || 700} ${size}px ${options.mono ? mono : font}`;
  ctx.textAlign = options.align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(value, x, y, options.width || WIDTH - 136);
}

function rule(ctx, x, y, w, shade = '#37314c') {
  ctx.fillStyle = shade;
  ctx.fillRect(x, y, w, 2);
}

function seconds(value) {
  return value.toFixed(2).padStart(5, '0') + 's';
}

export class SeoulFilm {
  constructor(canvas, plan) {
    this.canvas = canvas;
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.ctx = canvas.getContext('2d', { alpha:false });
    this.plan = plan;
    this.mesh = document.createElement('canvas');
    this.mesh.width = 276;
    this.mesh.height = 282;
    this.sample = document.createElement('canvas');
    this.sample.width = 67;
    this.sample.height = 41;
    this.sampleContext = this.sample.getContext('2d', { willReadFrequently:true });
    this.meshContext = this.mesh.getContext('2d');
  }

  art(place, angle, elapsed, opacity = 1) {
    const ctx = this.ctx;
    const sample = this.sampleContext;
    paintModel(this.meshContext, place, this.mesh.width, this.mesh.height, angle, true);
    sample.clearRect(0,0,67,41);
    sample.drawImage(this.mesh,0,0,67,41);
    const pixels = sample.getImageData(0,0,67,41).data;
    const stageX = 71, stageY = 534, stepX = 14, stepY = 18;
    const cells = Math.min(41, Math.floor(33 + elapsed*30));
    const colors = new Map();
    for (let y=41-cells; y<41; y++) {
      for (let x=0; x<67; x++) {
        const i = (y*67+x)*4;
        const [r,g,b,a] = pixels.subarray(i,i+4);
        if (a<70) continue;
        const lum = (r*.25+g*.56+b*.19)/255;
        const density = Math.max(1,Math.min(GLYPHS.length-1,Math.floor((lum*.8+a/255*.2)*GLYPHS.length)));
        const shimmer = 1 + .13*Math.sin(x*.36+y*.7+elapsed*2.4);
        const color = [r,g,b].map(value=>Math.min(255,Math.round((value*shimmer+27)/18)*18)).join(',');
        if (!colors.has(color)) colors.set(color,[]);
        colors.get(color).push([x,y,GLYPHS[density]]);
      }
    }
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.font = '800 19px ' + mono;
    ctx.textAlign = 'left';
    for (const [color,chars] of colors) {
      ctx.fillStyle = 'rgb('+color+')';
      for (const [x,y,char] of chars) ctx.fillText(char,stageX+x*stepX,stageY+y*stepY);
    }
    ctx.restore();
  }

  draw(time) {
    const ctx = this.ctx;
    const { clips, duration } = this.plan;
    const raw = (time-INTRO)/CLIP;
    const index = Math.max(0,Math.min(clips.length-1,Math.floor(raw)));
    const clip = clips[index];
    const elapsed = Math.max(0,raw-index)*CLIP;
    const intro = time<INTRO;
    const outro = time>=duration-OUTRO;
    const hue = clip.place.color;
    const background = ctx.createRadialGradient(540,810,24,540,860,1130);
    background.addColorStop(0,'#29223f');
    background.addColorStop(.69,'#151222');
    background.addColorStop(1,'#0d0b16');
    ctx.fillStyle=background;
    ctx.fillRect(0,0,WIDTH,HEIGHT);
    ctx.save();
    ctx.globalAlpha=.3;
    ctx.fillStyle='#9485b1';
    for (let y=482;y<1370;y+=29) for (let x=75;x<1010;x+=34) {
      if ((x+y)%7!==0) ctx.fillRect(x,y,1,1);
    }
    ctx.restore();
    ctx.strokeStyle='#463858';
    ctx.lineWidth=2;
    ctx.beginPath();
    ctx.roundRect(39,41,1002,1838,25);
    ctx.stroke();
    for (const [x,color] of [[72,'#e4999e'],[96,'#e0bb80'],[120,'#a5c3ba']]) {
      ctx.beginPath();
      ctx.arc(x,80,5,0,Math.PI*2);
      ctx.fillStyle=color;
      ctx.fill();
    }
    text(ctx,'우리의 서울 / DATE FILM',154,88,24,'#e0d6ee',{mono:true});
    text(ctx,seconds(time),1006,88,26,'#c5a9ee',{align:'right',mono:true});
    rule(ctx,70,117,940);
    const angle = -.58+time*.43;
    const fade = intro ? .45+time/INTRO*.42 : outro ? .85 : Math.min(1,.5+elapsed*2.5);
    this.art(clip.place, angle, elapsed, fade);
    const dateLabel = clip.date.replaceAll('-','.');
    if (intro) {
      text(ctx,'우리가 함께 본 서울',72,295,79,'#fbf5ff');
      text(ctx,`${new Set(clips.map(clip=>clip.date)).size}번의 데이트 · ${clips.length}곳의 랜드마크`,76,373,37,'#c8b8da');
      text(ctx,`${clips[0].date.replaceAll('-','.')}  —  ${clips.at(-1).date.replaceAll('-','.')}`,76,1475,33,hue,{mono:true});
    } else if (outro) {
      text(ctx,'서울에서, 또 만나요.',72,311,76,'#fbf5ff');
      text(ctx,'도시 곳곳에 남긴 우리 둘의 시간',76,386,39,'#c9b8da');
      text(ctx,'우리의 서울',76,1490,52,hue);
    } else {
      text(ctx,dateLabel,72,287,86,'#fbf5ff',{mono:true});
      text(ctx,`데이트 코스  ${String(clip.index+1).padStart(2,'0')} / ${String(clip.route.length).padStart(2,'0')}`,74,380,36,hue,{mono:true});
      text(ctx,clip.place.name,72,1479,77,'#fbf5ff');
      text(ctx,clip.place.en+'   /   '+clip.place.district,75,1540,25,hue,{mono:true});
      const start = Math.max(0,Math.min(clip.index-1,clip.route.length-3));
      for (const [i,place] of clip.route.slice(start,start+3).entries()) {
        const current = start+i===clip.index;
        text(ctx,`${String(start+i+1).padStart(2,'0')}  ${place.name}`,76,1638+i*46,29,
          current ? '#fcf4ff' : '#ac9ebf');
      }
    }
    rule(ctx,73,1798,934);
    rule(ctx,73,1798,934*Math.min(1,time/duration),hue);
    text(ctx,'SEOUL · LANDMARKS IN ASCII',74,1842,22,'#a99bbd',{mono:true});
    text(ctx,`${index+1} / ${clips.length}`,1006,1842,22,'#bca7d3',{align:'right',mono:true});
  }
}

const formats = [
  ['video/mp4;codecs=avc1.420034','mp4'], ['video/mp4','mp4'],
  ['video/webm;codecs=vp9','webm'], ['video/webm','webm'],
];

export async function recordFilm(film, signal, progress) {
  if (!globalThis.MediaRecorder || !film.canvas.captureStream) {
    throw Error('이 브라우저에서는 영상 저장을 지원하지 않습니다. 최신 Chrome이나 Edge를 이용해 주세요.');
  }
  const format = formats.find(([mime]) => MediaRecorder.isTypeSupported(mime));
  if (!format) throw Error('이 브라우저에서 사용할 수 있는 영상 파일 형식이 없습니다.');
  signal.throwIfAborted();
  await document.fonts.ready;
  signal.throwIfAborted();
  film.draw(0);
  const stream = film.canvas.captureStream(FPS);
  let recorder;
  try {
    recorder = new MediaRecorder(stream,{ mimeType:format[0], videoBitsPerSecond: 4_800_000 });
    const chunks = [];
    return await new Promise((resolve,reject)=>{
      let request, lastFrame=-1, start;
      const abort=()=>{
        cancelAnimationFrame(request);
        if (recorder.state!=='inactive') recorder.stop();
        reject(signal.reason);
      };
      signal.addEventListener('abort',abort,{once:true});
      recorder.ondataavailable=event=>{
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onerror=event=>{
        cancelAnimationFrame(request);
        signal.removeEventListener('abort',abort);
        reject(event.error || Error('영상 인코딩에 실패했습니다.'));
      };
      recorder.onstop=()=>{
        signal.removeEventListener('abort',abort);
        if (signal.aborted) return;
        const blob=new Blob(chunks,{type:recorder.mimeType || format[0]});
        if (blob.size) resolve({ blob, extension:format[1] });
        else reject(Error('영상 파일이 비어 있습니다. 다시 제작해 주세요.'));
      };
      const draw=now=>{
        start ??= now;
        const time=(now-start)/1000;
        const frame=Math.floor(time*FPS);
        if (frame!==lastFrame) {
          film.draw(Math.min(time,film.plan.duration));
          lastFrame=frame;
          progress(Math.min(1,time/film.plan.duration));
        }
        if (time>=film.plan.duration) recorder.stop();
        else request=requestAnimationFrame(draw);
      };
      try {
        recorder.start(250);
        request=requestAnimationFrame(draw);
      } catch (error) {
        signal.removeEventListener('abort',abort);
        reject(error);
      }
    });
  } finally {
    stream.getTracks().forEach(track=>track.stop());
  }
}
