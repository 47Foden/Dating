import { paintModel } from './models.js';

const WIDTH = 1080;
const HEIGHT = 1920;
const SHOT = 5;
const FPS = 30;
const COLUMNS = 77;
const ROWS = 49;
const GLYPHS = '.:+*#%@';
const MONO = '"DejaVu Sans Mono", monospace';
const DIGITS = {
  0:['01110','11011','11011','11011','11011','11011','01110'],
  1:['01100','11100','01100','01100','01100','01100','11111'],
  2:['01110','11011','00011','00110','01100','11000','11111'],
  3:['11110','00011','00011','01110','00011','00011','11110'],
  4:['11011','11011','11011','11111','00011','00011','00011'],
  5:['11111','11000','11000','11110','00011','00011','11110'],
  6:['01110','11000','11000','11110','11011','11011','01110'],
  7:['11111','00011','00110','00110','01100','01100','01100'],
  8:['01110','11011','11011','01110','11011','11011','01110'],
  9:['01110','11011','11011','01111','00011','00011','01110'],
  '-':['000','000','000','111','000','000','000'],
};
const flakes = Array.from({ length: 126 }, (_, i) => ({
  x: (i * 337 + 187) % 1130 - 25,
  y: (i * 577 + 204) % HEIGHT,
  layer: i % 3,
  phase: i * .73,
}));
const ramp = (start, end, value) => {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
};

export function filmPlan(days) {
  const clips = days.flatMap(({ date, places }) => places.map(place => ({ date, place })));
  return { clips, duration: SHOT * clips.length };
}

export function shotAt(time, count) {
  const index = Math.min(count - 1, Math.floor(Math.max(0, time) / SHOT));
  const elapsed = Math.max(0, Math.min(SHOT, time - index * SHOT));
  return {
    index,
    elapsed,
    slide: ramp(.02, .86, elapsed),
    reveal: ramp(1, 2.45, elapsed),
    fade: 1 - ramp(4.62, SHOT, elapsed),
  };
}

function createLayer(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export class SeoulFilm {
  constructor(canvas, plan) {
    this.canvas = canvas;
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.plan = plan;
    this.mesh = createLayer(306, 322);
    this.sample = createLayer(COLUMNS, ROWS);
    this.artLayer = createLayer(WIDTH, 1120);
    this.sampleContext = this.sample.getContext('2d', { willReadFrequently: true });
    this.meshContext = this.mesh.getContext('2d');
    this.artContext = this.artLayer.getContext('2d');
    this.backdrop = createLayer(WIDTH, HEIGHT);
    const base = this.backdrop.getContext('2d');
    const sky = base.createRadialGradient(525, 815, 60, 510, 825, 1150);
    sky.addColorStop(0, '#1c3044');
    sky.addColorStop(.53, '#131d33');
    sky.addColorStop(1, '#090d1b');
    base.fillStyle = sky;
    base.fillRect(0, 0, WIDTH, HEIGHT);
    base.strokeStyle = '#364760';
    base.lineWidth = 2;
    base.beginPath();
    base.roundRect(44, 44, 992, 1832, 25);
    base.stroke();
  }

  snowfall(time, foreground) {
    const ctx = this.ctx;
    ctx.textAlign = 'left';
    for (const flake of flakes) {
      if ((flake.layer === 2) !== foreground) continue;
      const x = flake.x + Math.sin(time * .8 + flake.phase) * (9 + flake.layer * 10);
      const y = (flake.y + time * (14 + 17 * flake.layer)) % HEIGHT;
      ctx.globalAlpha = (.24 + .2 * flake.layer) * (.65 + .35 * Math.cos(time * 2 + flake.phase) ** 2);
      ctx.font = `700 ${9 + 6 * flake.layer}px ${MONO}`;
      ctx.fillStyle = flake.layer === 2 ? '#e3efff' : '#8aaacc';
      ctx.fillText(flake.layer === 2 && flake.phase % 3 < .8 ? '+' : '.', x, y);
    }
    ctx.globalAlpha = 1;
  }

  date(date, slide, fade) {
    if (!slide || !fade) return;
    const ctx = this.ctx;
    const shapes = [...date].map(char => DIGITS[char]);
    const columns = shapes.reduce((sum, shape) => sum + shape[0].length + 1, -1);
    const target = (WIDTH - columns * 15) / 2;
    let x = target - WIDTH * (1 - slide);
    ctx.save();
    ctx.font = '800 22px ' + MONO;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e1ecff';
    ctx.shadowColor = '#8bbff6';
    ctx.shadowBlur = 13;
    ctx.globalAlpha = fade * Math.min(1, slide * 2.1);
    for (const shape of shapes) {
      for (const [y, row] of shape.entries()) {
        for (let i = 0; i < row.length; i++) if (row[i] === '1') ctx.fillText('#', x + i * 15, 384 + y * 25);
      }
      x += (shape[0].length + 1) * 15;
    }
    ctx.restore();
  }

  floor(opacity) {
    if (!opacity) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '700 15px ' + MONO;
    ctx.fillStyle = '#5b83ab';
    for (let row = 0; row < 9; row++) {
      const distance = 104 + row * 39;
      ctx.globalAlpha = opacity * (.21 + row * .045);
      for (let i = -11; i <= 11; i++) {
        ctx.fillText(i % 4 === 0 ? '+' : '.', WIDTH/2 + i*distance/11, 1380 + row*row*4.9);
      }
    }
    ctx.restore();
  }

  art(place, angle, reveal, fade) {
    if (!reveal || !fade) return;
    paintModel(this.meshContext, place, this.mesh.width, this.mesh.height, angle, true);
    const sample = this.sampleContext;
    sample.clearRect(0, 0, COLUMNS, ROWS);
    sample.drawImage(this.mesh, 0, 0, COLUMNS, ROWS);
    const pixels = sample.getImageData(0, 0, COLUMNS, ROWS).data;
    const layer = this.artContext;
    layer.clearRect(0, 0, WIDTH, this.artLayer.height);
    layer.font = '800 19px ' + MONO;
    for (let y = 0; y < reveal * ROWS; y++) {
      const edge = Math.max(0, 1 - (reveal * ROWS - y) / 2.2);
      for (let x = 0; x < COLUMNS; x++) {
        const i = (y*COLUMNS+x)*4;
        const alpha = pixels[i+3];
        if (alpha < 69) continue;
        const r = pixels[i], g = pixels[i+1], b = pixels[i+2];
        const luminance = (r*.24+g*.57+b*.19)/255;
        const density = Math.min(6, Math.max(1, Math.round(luminance*5.5+alpha/255)));
        const light = .9 + .17*Math.sin(x*.13 + y*.15 + angle);
        const red = Math.min(255, (r*light+35+edge*57)|0);
        const green = Math.min(255, (g*light+39+edge*67)|0);
        const blue = Math.min(255, (b*light+45+edge*81)|0);
        layer.fillStyle = `rgb(${red},${green},${blue})`;
        layer.fillText(edge > .66 ? '*' : GLYPHS[density], 78 + x * 12, 119 + y * 18);
      }
    }
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = fade * .58;
    ctx.filter = 'blur(12px)';
    ctx.drawImage(this.artLayer, 0, 522);
    ctx.filter = 'none';
    ctx.globalAlpha = fade;
    ctx.drawImage(this.artLayer, 0, 522);
    ctx.restore();
  }

  draw(time) {
    const ctx = this.ctx;
    const { index, elapsed, slide, reveal, fade } = shotAt(time, this.plan.clips.length);
    const clip = this.plan.clips[index];
    ctx.drawImage(this.backdrop, 0, 0);
    this.snowfall(time, false);
    this.floor(reveal * fade);
    this.date(clip.date, slide, fade);
    this.art(clip.place, -.53 + elapsed * .45, reveal, fade);
    this.snowfall(time, true);
  }
}

async function recordFrames(film, signal, progress) {
  const media = await import('/vendor/mediabunny.mjs');
  const options = { width: WIDTH, height: HEIGHT, bitrate: 5_000_000, frameRate: FPS };
  const codec = await media.canEncodeVideo('avc', options) ? 'avc' :
    await media.canEncodeVideo('vp9', options) ? 'vp9' : null;
  if (!codec) return null;
  signal.throwIfAborted();
  const mp4 = codec === 'avc';
  const output = new media.Output({
    format: mp4 ? new media.Mp4OutputFormat() : new media.WebMOutputFormat(),
    target: new media.BufferTarget(),
  });
  const source = new media.CanvasSource(film.canvas, { codec, bitrate:options.bitrate });
  output.addVideoTrack(source, { frameRate: FPS });
  const total = film.plan.duration * FPS;
  try {
    await output.start();
    for (let frame = 0; frame < total; frame++) {
      signal.throwIfAborted();
      film.draw(frame / FPS);
      await source.add(frame / FPS, 1 / FPS);
      if (frame % 4 === 0) {
        progress(frame / total);
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    signal.throwIfAborted();
    source.close();
    await output.finalize();
    signal.throwIfAborted();
    progress(1);
    return {
      blob: new Blob([output.target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' }),
      extension: mp4 ? 'mp4' : 'webm',
    };
  } catch (error) {
    if (output.state !== 'finalized') await output.cancel();
    throw error;
  }
}

export async function recordFilm(film, signal, progress) {
  signal.throwIfAborted();
  if (globalThis.VideoEncoder) {
    let framed;
    try {
      framed = await recordFrames(film, signal, progress);
    } catch (error) {
      if (signal.aborted) throw error;
      progress(0);
    }
    if (framed) return framed;
  }
  return recordRealtime(film, signal, progress);
}
const formats = [
  ['video/mp4;codecs=avc1.420034','mp4'], ['video/mp4','mp4'],
  ['video/webm;codecs=vp9','webm'], ['video/webm','webm'],
];

async function recordRealtime(film, signal, progress) {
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
