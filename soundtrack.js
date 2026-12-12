const SAMPLE_RATE = 48000;

export async function prepareSoundtrack({ file, offset }, duration, signal) {
  if (!globalThis.OfflineAudioContext) {
    throw Error('이 브라우저는 음원 처리를 지원하지 않습니다. 최신 Chrome이나 Edge를 이용해 주세요.');
  }
  if (!Number.isFinite(offset) || offset < 0) {
    throw Error('음원 시작 위치는 0초 이상으로 입력해 주세요.');
  }

  const context = new OfflineAudioContext(2, duration * SAMPLE_RATE, SAMPLE_RATE);
  let decoded;
  try {
    const bytes = await file.arrayBuffer();
    signal.throwIfAborted();
    decoded = await context.decodeAudioData(bytes);
  } catch (error) {
    if (signal.aborted) throw error;
    throw Error('음원 파일을 읽지 못했습니다. MP3, M4A 또는 WAV 파일을 선택해 주세요.');
  }

  signal.throwIfAborted();
  const playTime = Math.min(duration, decoded.duration - offset);
  if (!(playTime > 0)) throw Error('음원 시작 위치는 파일 길이보다 짧아야 합니다.');

  const fadeIn = Math.min(.35, playTime / 3);
  const fadeOut = Math.min(.65, playTime / 3);
  const player = context.createBufferSource();
  player.buffer = decoded;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, 0);
  gain.gain.linearRampToValueAtTime(.85, fadeIn);
  gain.gain.setValueAtTime(.85, playTime - fadeOut);
  gain.gain.linearRampToValueAtTime(0, playTime);
  player.connect(gain).connect(context.destination);
  player.start(0, offset, playTime);
  const soundtrack = await context.startRendering();
  signal.throwIfAborted();
  return soundtrack;
}
