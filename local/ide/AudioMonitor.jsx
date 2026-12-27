import React, { useEffect, useRef } from 'react';
import { getSuperdoughAudioController } from '@strudel/webaudio';

export function useCanvasSize() {
  const ref = useRef(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) {
        entry.target.width = Math.round(width * devicePixelRatio);
        entry.target.height = Math.round(height * devicePixelRatio);
      }
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return ref;
}

function waveform(ctx, width, height, data, zoom) {
  const middle = height / 2;
  ctx.fillStyle = '#35424d';
  ctx.fillRect(0, middle, width, devicePixelRatio);
  ctx.strokeStyle = '#59dfbd';
  ctx.lineWidth = 1.5 * devicePixelRatio;
  ctx.beginPath();
  for (let i = 0; i < data.length; i++) {
    ctx.lineTo((i * width) / (data.length - 1), middle * (1 - data[i] * zoom));
  }
  ctx.stroke();
  if (zoom > 1) {
    ctx.font = 11 * devicePixelRatio + 'px "JetBrains Mono", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#abb5bf';
    ctx.fillText('波形 ×' + zoom, 8 * devicePixelRatio, 14 * devicePixelRatio);
  }
}

function spectrum(ctx, width, height, data, sampleRate) {
  const scale = devicePixelRatio;
  const bottom = height - 20 * scale;
  const bins = Math.max(1, Math.floor(width / (5 * scale)));
  const hz = sampleRate / (2 * data.length);
  const high = Math.min(sampleRate / 2, 20000);
  const ratio = high / 20;
  ctx.fillStyle = '#59dfbd';
  for (let i = 0; i < bins; i++) {
    const from = Math.floor((20 * ratio ** (i / bins)) / hz);
    const to = Math.ceil((20 * ratio ** ((i + 1) / bins)) / hz);
    let peak = 0;
    for (let j = from; j < to && j < data.length; j++) peak = Math.max(peak, data[j]);
    const size = (peak / 255) * (bottom - 5 * scale);
    ctx.fillRect((i * width) / bins, bottom - size, width / bins - scale, size);
  }
  ctx.font = 11 * scale + 'px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#abb5bf';
  for (const value of [50, 100, 500, 1000, 5000, 10000]) {
    if (value >= high || (width / scale < 500 && [50, 500, 5000].includes(value))) continue;
    const x = (width * Math.log(value / 20)) / Math.log(ratio);
    ctx.fillText(value >= 1000 ? value / 1000 + ' kHz' : value + ' Hz', x, height - 5 * scale);
  }
}

export function AudioMonitor({ mode }) {
  const canvas = useCanvasSize();
  const wave = mode === 'wave';
  useEffect(() => {
    const ctx = canvas.current.getContext('2d');
    // Read the final mix without changing the output route or starting audio.
    const source = getSuperdoughAudioController().output.destinationGain;
    const analyser = source.context.createAnalyser();
    analyser.fftSize = wave ? 2048 : 4096;
    analyser.smoothingTimeConstant = 0.75;
    analyser.maxDecibels = 0;
    source.connect(analyser);
    const buffer = wave ? new Float32Array(analyser.fftSize) : new Uint8Array(analyser.frequencyBinCount);
    let frame,
      zoom = 16,
      holdUntil = 0;
    function paint(now) {
      const { width, height } = ctx.canvas;
      ctx.clearRect(0, 0, width, height);
      if (wave) {
        analyser.getFloatTimeDomainData(buffer);
        // Zoom the drawing only. Leave room for peaks and hold the scale between beats.
        let peak = 0;
        for (let i = 0; i < buffer.length; i++) peak = Math.max(peak, Math.abs(buffer[i]));
        while (zoom > 1 && peak * zoom > 0.75) zoom /= 2;
        if (peak * zoom > 0.3) holdUntil = now + 1500;
        else if (now > holdUntil && peak > 0.0001) {
          while (zoom < 16 && peak * zoom <= 0.3) zoom *= 2;
        }
        waveform(ctx, width, height, buffer, zoom);
      } else {
        analyser.getByteFrequencyData(buffer);
        spectrum(ctx, width, height, buffer, source.context.sampleRate);
      }
      frame = requestAnimationFrame(paint);
    }
    frame = requestAnimationFrame(paint);
    return () => {
      cancelAnimationFrame(frame);
      // Switching files can reset and disconnect the previous output first.
      if (source === getSuperdoughAudioController().output.destinationGain) source.disconnect(analyser);
    };
  }, [wave]);
  return <canvas ref={canvas} className="audio-monitor" aria-label={wave ? '输出波形' : '输出频谱'} />;
}
