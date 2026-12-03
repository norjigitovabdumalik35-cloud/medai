// Mono PCM16, 80 ms per transfer. Each packet is transferred off the audio
// thread; subsequent callbacks never mutate it.
class MicPacketizer extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new ArrayBuffer(1280 * 2);
    this.view = new DataView(this.buffer);
    this.index = 0;
    this.phase = 0;
    this.sum = 0;
    this.count = 0;
    this.energy = 0;
  }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (const value of channel) {
      this.phase += 16000;
      this.sum += value;
      this.count++;
      while (this.phase >= sampleRate) {
        this.phase -= sampleRate;
        const sample = Math.max(-1, Math.min(1, this.count ? this.sum / this.count : value));
        this.sum = this.count = 0;
        this.view.setInt16(this.index * 2, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
        this.energy += sample * sample;
        if (++this.index === 1280) {
          this.port.postMessage({ pcm: this.buffer, rms: Math.sqrt(this.energy / 1280) }, [this.buffer]);
          this.index = this.energy = 0;
          this.buffer = new ArrayBuffer(2560);
          this.view = new DataView(this.buffer);
        }
      }
    }
    return true;
  }
}
registerProcessor('medqr-mic', MicPacketizer);
