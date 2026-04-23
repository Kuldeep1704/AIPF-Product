class AlertSystem {
  constructor() {
    this.audioCtx    = null;
    this.currentState= null;
    this.flightLog   = [];
    this.alertCounts = { mild:0, severe:0 };
    this.alarmInterval = null;
  }

  initAudio() {
    this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }

  playTone(freq, duration, type='sine') {
    if (!this.audioCtx) return;
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    const osc  = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    osc.connect(gain);
    gain.connect(this.audioCtx.destination);
    osc.type      = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.3, this.audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.001, this.audioCtx.currentTime + duration/1000);
    osc.start();
    osc.stop(this.audioCtx.currentTime + duration/1000);
  }

  update(fusionResult, visualFeatures, physioFeatures) {
    const { state, score, timestamp } = fusionResult;
    
    // Log every event
    this.flightLog.push({
      timestamp: new Date(timestamp).toISOString(),
      state, score: score.toFixed(4),
      hr:    physioFeatures.hr?.toFixed(1),
      rmssd: physioFeatures.rmssd?.toFixed(1),
      ear:   visualFeatures.ear?.toFixed(3),
    });

    // Alert if state changed
    if (state !== this.currentState) {
      this.currentState = state;
      
      if (state === 'mild') {
        this.alertCounts.mild++;
        this.playTone(880, 300);                  // advisory beep
        this.showBanner('mild', score, physioFeatures);
      } else if (state === 'severe') {
        this.alertCounts.severe++;
        this.playAlarm();                         // continuous alarm
        this.showBanner('severe', score, physioFeatures);
      } else {
        this.hideBanner();
        if (this.alarmInterval) {
          clearInterval(this.alarmInterval);
          this.alarmInterval = null;
        }
      }
    }

    if (this.updateUI) {
      this.updateUI(state, score);
    }
  }

  playAlarm() {
    // Repeating 440Hz alarm for severe state
    if (this.alarmInterval) return;
    this.alarmInterval = setInterval(() => {
      if (this.currentState === 'severe')
        this.playTone(440, 500, 'sawtooth');
      else {
        clearInterval(this.alarmInterval);
        this.alarmInterval = null;
      }
    }, 800);
  }

  showBanner(state, score, physio) {
    const banner = document.getElementById('alertBanner');
    if (!banner) return;
    const msgs = {
      mild:   `⚠ ADVISORY: Mild Fatigue Detected | HR: ${physio.hr?.toFixed(0)} bpm | RMSSD: ${physio.rmssd?.toFixed(0)} ms | Score: ${score.toFixed(2)}`,
      severe: `🚨 WARNING: Severe Fatigue | Immediate Action Required | HR: ${physio.hr?.toFixed(0)} bpm | RMSSD: ${physio.rmssd?.toFixed(0)} ms | Consider Handover`,
    };
    banner.textContent   = msgs[state];
    banner.className     = `alert-banner ${state}`;
    banner.style.display = 'block';
  }
  
  hideBanner() {
    const banner = document.getElementById('alertBanner');
    if (banner) banner.style.display = 'none';
  }
}
