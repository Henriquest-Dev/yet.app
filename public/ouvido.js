/* global AudioWorkletProcessor, sampleRate, registerProcessor */
// Reduz o som do microfone para 16 kHz, mono, 16 bits: o que o modelo ouve e pouco para os dados móveis.
// Antes de reduzir, tira o ronco grave (vento, ventoinha, pancadas na mesa) e os agudos que se dobrariam em ruído.
class Yet extends AudioWorkletProcessor {
  constructor() {
    super()
    this.step = sampleRate / 16000
    this.at = 0
    this.prev = 0
    this.out = new Int16Array(1600)
    this.len = 0
    this.filters = [this.make('alto', 85, 0.707), this.make('baixo', 7000, 0.541), this.make('baixo', 7000, 1.307)]
  }
  make(kind, freq, q) {
    const w = (2 * Math.PI * Math.min(freq, sampleRate * 0.45)) / sampleRate
    const c = Math.cos(w)
    const a = Math.sin(w) / (2 * q)
    const k = kind === 'alto' ? (1 + c) / 2 : (1 - c) / 2
    const n = 1 + a
    return { b0: k / n, b1: (kind === 'alto' ? -2 * k : 2 * k) / n, a1: (-2 * c) / n, a2: (1 - a) / n, z1: 0, z2: 0 }
  }
  clean(x) {
    for (const f of this.filters) {
      const y = f.b0 * x + f.z1
      f.z1 = f.b1 * x - f.a1 * y + f.z2
      f.z2 = f.b0 * x - f.a2 * y
      x = y
    }
    return x
  }
  process([input]) {
    const ch = input[0]
    if (!ch) return true
    for (let i = 0; i < ch.length; i++) {
      const x = this.clean(ch[i])
      // Lê entre duas amostras: 44,1 kHz não é múltiplo de 16 kHz.
      while (this.at < 1) {
        const v = Math.max(-1, Math.min(1, this.prev + (x - this.prev) * this.at))
        this.out[this.len++] = v * 32767
        if (this.len === this.out.length) {
          this.port.postMessage(this.out.slice().buffer)
          this.len = 0
        }
        this.at += this.step
      }
      this.at -= 1
      this.prev = x
    }
    return true
  }
}
registerProcessor('yet', Yet)
