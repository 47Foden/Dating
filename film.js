import { paintModel } from './models.js';
import { prepareSoundtrack } from './soundtrack.js';
import { paintVillage, paintVillageLights } from './winter-village.js';

const WIDTH = 1080;
const HEIGHT = 1920;
const SHOT = 6;
const FPS = 30;
const COLUMNS = 127;
const ROWS = 103;
const CELL_X = 7.8;
const CELL_Y = 14;
const MODEL_TOP = 230;
const MODEL_X = (WIDTH - COLUMNS * CELL_X) / 2;
const GLYPHS = '.:+*#%@';
const MONO = '"DejaVu Sans Mono", monospace';
const SCRIPT_FONT = '"Dancing Script", cursive';
const TITLE_COLS = 126;
const TITLE_ROWS = 24;
const TITLE_CELL = 7.5;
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
  const clips = days.flatMap(({ date, places }) => places.map((place, index) => ({
    date, place, showDate: index === 0,
  })));
  return { clips, duration: SHOT * clips.length };
}

export function shotAt(time, plan) {
  const index = Math.min(plan.clips.length - 1, Math.floor(Math.max(0, time) / SHOT));
  const elapsed = Math.max(0, Math.min(SHOT, time - index * SHOT));
  const showDate = plan.clips[index]?.showDate;
  const start = showDate ? 1.34 : .32;
  const complete = start + 2.35;
  return {
    index,
    elapsed,
    dateReveal: showDate ? ramp(.04, .9, elapsed) : 0,
    dateOpacity: showDate ? 1 - ramp(1.06, 1.34, elapsed) : 0,
    reveal: ramp(start, complete, elapsed),
    titleReveal: ramp(complete + .1, complete + .94, elapsed),
    fade: 1 - ramp(5.53, SHOT, elapsed),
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
    this.mesh = createLayer(394, 564);
    this.sample = createLayer(COLUMNS, ROWS);
    this.artLayer = createLayer(WIDTH, ROWS * CELL_Y + 25);
    this.sampleContext = this.sample.getContext('2d', { willReadFrequently: true });
    this.meshContext = this.mesh.getContext('2d');
    this.artContext = this.artLayer.getContext('2d');
    this.titleMask = createLayer(TITLE_COLS * 4, TITLE_ROWS * 4).getContext('2d');
    this.titleCells = createLayer(TITLE_COLS, TITLE_ROWS).getContext('2d', { willReadFrequently: true });
    this.titles = new Map();
    this.backdrop = createLayer(WIDTH, HEIGHT);
    const base = this.backdrop.getContext('2d');
    const sky = base.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, '#08080c');
    sky.addColorStop(.59, '#121016');
    sky.addColorStop(.83, '#241b20');
    sky.addColorStop(1, '#161418');
    base.fillStyle = sky;
    base.fillRect(0, 0, WIDTH, HEIGHT);
    this.villageLights = paintVillage(base, WIDTH);
    base.strokeStyle = '#463a41';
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
      ctx.fillStyle = flake.layer === 2 ? '#fff2e8' : '#a6a1a6';
      ctx.fillText(flake.layer === 2 && flake.phase % 3 < .8 ? '+' : '.', x, y);
    }
    ctx.globalAlpha = 1;
  }

  date(date, reveal, opacity) {
    if (!reveal || !opacity) return;
    const ctx = this.ctx;
    const shapes = [...date].map(char => DIGITS[char]);
    const columns = shapes.reduce((sum, shape) => sum + shape[0].length + 1, -1);
    const cell = 10;
    const startX = (WIDTH - columns * cell) / 2;
    const edge = reveal * columns;
    let offset = 0;
    ctx.save();
    ctx.font = '800 16px ' + MONO;
    ctx.textAlign = 'left';
    ctx.shadowColor = '#e6c7a8';
    ctx.shadowBlur = 9;
    for (const shape of shapes) {
      for (const [y, row] of shape.entries()) {
        for (let i = 0; i < row.length; i++) {
          const col = offset + i;
          if (col >= edge || row[i] !== '1') continue;
          const fresh = edge-col < 2 && reveal < 1;
          ctx.globalAlpha = opacity * Math.min(1, .44 + (edge-col)*.32);
          ctx.fillStyle = fresh ? '#ffe8bc' : '#eeebe9';
          ctx.fillText(fresh ? '*' : '#', startX + col*cell, 365 + y*18);
        }
      }
      offset += shape[0].length + 1;
    }
    ctx.restore();
  }

  buildTitle(place, modelTop) {
    const name = place.id === 'ddp' ? 'Dongdaemun Design Plaza' :
      place.en.toLowerCase().replace(/\b[a-z]/g, char => char.toUpperCase()).replace(' Of ', ' of ');
    const mask = this.titleMask;
    const { width, height } = mask.canvas;
    mask.clearRect(0, 0, width, height);
    mask.font = '700 67px ' + SCRIPT_FONT;
    const metrics = mask.measureText(name);
    const ascent = metrics.actualBoundingBoxAscent || 54;
    const descent = metrics.actualBoundingBoxDescent || 12;
    const scale = Math.min(1, (width - 18) / metrics.width, (height - 10) / (ascent + descent));
    mask.save();
    mask.translate(width / 2, (height + scale * (ascent - descent)) / 2);
    mask.scale(scale, scale);
    mask.textAlign = 'center';
    mask.strokeStyle = mask.fillStyle = '#fff';
    mask.lineWidth = 1.35;
    mask.lineJoin = 'round';
    mask.strokeText(name, 0, 0);
    mask.fillText(name, 0, 0);
    mask.restore();
    const cells = this.titleCells;
    cells.clearRect(0, 0, TITLE_COLS, TITLE_ROWS);
    cells.drawImage(mask.canvas, 0, 0, TITLE_COLS, TITLE_ROWS);
    const pixels = cells.getImageData(0, 0, TITLE_COLS, TITLE_ROWS).data;
    const points = [];
    for (let y = 0; y < TITLE_ROWS; y++) {
      for (let x = 0; x < TITLE_COLS; x++) {
        const strength = pixels[(y * TITLE_COLS + x) * 4 + 3] / 255;
        if (strength > .25) points.push({ x, y, strength });
      }
    }
    const top = Math.max(66, Math.min(634, modelTop - TITLE_ROWS * TITLE_CELL - 23));
    this.titles.set(place.id, { points, top });
  }

  title(place, reveal, fade, modelTop) {
    if (!reveal || !fade || modelTop === undefined) return;
    if (!this.titles.has(place.id)) this.buildTitle(place, modelTop);
    const { points, top } = this.titles.get(place.id);
    const mid = (TITLE_COLS - 1) / 2;
    const edge = reveal * (mid + 2);
    const left = (WIDTH - TITLE_COLS * TITLE_CELL) / 2;
    const ctx = this.ctx;
    ctx.save();
    ctx.font = '800 11px ' + MONO;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe3bf';
    ctx.shadowColor = '#d89156';
    ctx.shadowBlur = 7;
    for (const { x, y, strength } of points) {
      const distance = edge - Math.abs(x - mid);
      if (distance <= 0) continue;
      ctx.globalAlpha = fade * Math.min(1, .53 + strength * .62) * Math.min(1, distance / 3);
      const char = distance < 1.8 && reveal < 1 ? '*' : GLYPHS[Math.min(GLYPHS.length - 1, Math.round(strength * 6))];
      ctx.fillText(char, left + x * TITLE_CELL, top + y * TITLE_CELL);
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
    let firstRow = ROWS;
    let lastRow = -1;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLUMNS; x++) {
        if (pixels[(y*COLUMNS+x)*4+3] < 69) continue;
        firstRow = Math.min(firstRow, y);
        lastRow = y;
        break;
      }
    }
    if (lastRow < 0) return;
    const scanRow = firstRow + reveal * (lastRow - firstRow + 1);
    const layer = this.artContext;
    layer.clearRect(0, 0, WIDTH, this.artLayer.height);
    layer.font = '800 13px ' + MONO;
    for (let y = firstRow; y < scanRow; y++) {
      const scan = Math.max(0, 1 - (scanRow - y) / 2.2);
      for (let x = 0; x < COLUMNS; x++) {
        const i = (y*COLUMNS+x)*4;
        const alpha = pixels[i+3];
        if (alpha < 69) continue;
        const r = pixels[i], g = pixels[i+1], b = pixels[i+2];
        const luminance = (r*.24+g*.57+b*.19)/255;
        const left = x > 0 ? i-4 : i;
        const above = y > 0 ? i-COLUMNS*4 : i;
        const crease = Math.max(Math.abs(g-pixels[left+1]), Math.abs(g-pixels[above+1]));
        const outline = pixels[left+3]<68 || pixels[above+3]<68;
        const highlight = outline ? 42 : Math.min(21, crease*.45);
        const density = Math.min(6, Math.max(outline ? 2 : 1, Math.round((luminance-.10)*6.7+alpha/510)));
        const light = .96 + .09*Math.sin(x*.13 + y*.15 + angle);
        const red = Math.min(255, (r*light+22+highlight+scan*54)|0);
        const green = Math.min(255, (g*light+31+highlight+scan*61)|0);
        const blue = Math.min(255, (b*light+43+highlight+scan*75)|0);
        layer.fillStyle = `rgb(${red},${green},${blue})`;
        layer.fillText(scan > .66 ? '*' : GLYPHS[density], MODEL_X + x * CELL_X, 18 + y * CELL_Y);
      }
    }
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = fade * .35;
    ctx.filter = 'blur(8px)';
    ctx.drawImage(this.artLayer, 0, MODEL_TOP);
    ctx.filter = 'none';
    ctx.globalAlpha = fade;
    ctx.drawImage(this.artLayer, 0, MODEL_TOP);
    ctx.restore();
    return MODEL_TOP + 18 + firstRow * CELL_Y;
  }

  draw(time) {
    const ctx = this.ctx;
    const { index, elapsed, dateReveal, dateOpacity, reveal, titleReveal, fade } = shotAt(time, this.plan);
    const clip = this.plan.clips[index];
    ctx.drawImage(this.backdrop, 0, 0);
    paintVillageLights(ctx, this.villageLights, time);
    this.snowfall(time, false);
    this.date(clip.date, dateReveal, dateOpacity);
    const modelTop = this.art(clip.place, -.58 + elapsed * .82, reveal, fade);
    this.title(clip.place, titleReveal, fade, modelTop);
    this.snowfall(time, true);
  }
}

async function recordFrames(film, signal, progress, soundtrack) {
  const media = await import('/vendor/mediabunny.mjs');
  const options = { width: WIDTH, height: HEIGHT, bitrate: 5_000_000, frameRate: FPS };
  const audioOptions = { numberOfChannels: 2, sampleRate: 48000, bitrate: 160_000 };
  const candidates = soundtrack ? [['avc','aac'],['vp9','opus'],['vp8','opus']] : [['avc'],['vp9']];
  let selected;
  for (const [videoCodec, audioCodec] of candidates) {
    if (!await media.canEncodeVideo(videoCodec, options)) continue;
    if (audioCodec && !await media.canEncodeAudio(audioCodec, audioOptions)) continue;
    selected = { videoCodec, audioCodec };
    break;
  }
  if (!selected) return null;

  signal.throwIfAborted();
  const { videoCodec, audioCodec } = selected;
  const mp4 = videoCodec === 'avc';
  const output = new media.Output({
    format: mp4 ? new media.Mp4OutputFormat() : new media.WebMOutputFormat(),
    target: new media.BufferTarget(),
  });
  const source = new media.CanvasSource(film.canvas, { codec:videoCodec, bitrate:options.bitrate });
  output.addVideoTrack(source, { frameRate: FPS });
  const audio = audioCodec ? new media.AudioBufferSource({ codec:audioCodec, bitrate:audioOptions.bitrate }) : null;
  if (audio) output.addAudioTrack(audio);

  const total = film.plan.duration * FPS;
  async function renderVideoTrack() {
    for (let frame = 0; frame < total; frame++) {
      signal.throwIfAborted();
      film.draw(frame / FPS);
      await source.add(frame / FPS, 1 / FPS);
      if (frame % 4 === 0) {
        progress(frame / total);
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    source.close();
  }
  async function renderAudioTrack() {
    if (!audio) return;
    await audio.add(soundtrack);
    audio.close();
  }

  try {
    await output.start();
    await Promise.all([renderVideoTrack(), renderAudioTrack()]);
    signal.throwIfAborted();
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

export async function recordFilm(film, signal, progress, music = null) {
  signal.throwIfAborted();
  const soundtrack = music ? await prepareSoundtrack(music, film.plan.duration, signal) : null;
  await document.fonts.load('700 67px ' + SCRIPT_FONT);
  signal.throwIfAborted();
  if (globalThis.VideoEncoder) {
    let framed;
    try {
      framed = await recordFrames(film, signal, progress, soundtrack);
    } catch (error) {
      if (signal.aborted || soundtrack) throw error;
      progress(0);
    }
    if (framed) return framed;
  }
  if (soundtrack) {
    throw Error('이 브라우저에서 음악이 포함된 영상 형식을 저장할 수 없습니다. 최신 Chrome이나 Edge를 이용해 주세요.');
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
