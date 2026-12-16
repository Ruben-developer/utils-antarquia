/* Trazo — AudioWorklet de detección de clics (transitorios RMS).
   Corre en el hilo de audio para no perder clics cuando el hilo principal
   está ocupado analizando el video (MediaPipe/CNN/OCR). */
class TrazoClickProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const o = (options && options.processorOptions) || {};
    this.mult = typeof o.mult === 'number' && o.mult > 1 ? o.mult : 3.2;
    this.floor = 0.004;
    this.prevRms = 0;
    this.frame = 0;
    this.lastClickFrame = -100;
    this.lastPost = 0;
    this.maxLevel = 0;
  }
  process(inputs, outputs) {
    const input = inputs[0];
    this.frame++;
    const ch = input && input.length ? input[0] : null;
    if (!ch || !ch.length) {
      if (this.frame - this.lastPost >= 20) {
        this.lastPost = this.frame;
        this.port.postMessage({ type: 'level', level: 0, floor: this.floor, threshold: Math.max(0.05, this.floor * this.mult + 0.018) });
      }
      return true;
    }
    let sum = 0;
    for (let i = 0; i < ch.length; i++) sum += ch[i] * ch[i];
    const rms = Math.sqrt(sum / ch.length);
    this.maxLevel = Math.max(this.maxLevel, rms);
    if (rms < this.floor) this.floor = this.floor * 0.9 + rms * 0.1;
    else this.floor = this.floor * 0.9995 + rms * 0.0005;
    this.floor = Math.max(0.0015, Math.min(0.035, this.floor));
    const threshold = Math.max(0.05, this.floor * this.mult + 0.018);
    if (rms > threshold && this.prevRms <= threshold * 0.82 && this.frame - this.lastClickFrame > 42) {
      this.lastClickFrame = this.frame;
      this.port.postMessage({ type: 'click', level: rms, floor: this.floor, threshold, t: currentTime });
    }
    if (this.frame - this.lastPost >= 20) {
      this.lastPost = this.frame;
      this.port.postMessage({ type: 'level', level: this.maxLevel, floor: this.floor, threshold });
      this.maxLevel = 0;
    }
    this.prevRms = rms;
    return true;
  }
}
registerProcessor('trazo-clicks', TrazoClickProcessor);
