class FusionEngine {
  constructor() {
    this.baseline      = null;
    this.calibrating   = true;
    this.calibBuf      = [];
    this.calibDuration = 30000; // 30 seconds
    this.prevScore     = 0;
    this.currentState  = 'alert';
  }

  startCalibration(startTime) {
    this.calibStart = startTime;
    this.calibrating = true;
    console.log('Calibration started — 30 seconds baseline');
  }

  updateCalibration(visual, physio, now) {
    if (!this.calibrating) return;
    this.calibBuf.push({ ...visual, ...physio });
    
    if (now - this.calibStart >= this.calibDuration) {
      // Compute baseline min/max
      this.baseline = {};
      const keys = Object.keys(this.calibBuf[0]);
      for (const k of keys) {
        const vals = this.calibBuf.map(r => r[k]).filter(Number.isFinite);
        if (vals.length > 0) {
          this.baseline[k] = {
            min: Math.min(...vals),
            max: Math.max(...vals),
          };
        }
      }
      this.calibrating = false;
      console.log('Calibration complete:', this.baseline);
    }
  }

  normalize(value, feature) {
    if (!this.baseline?.[feature]) return Math.min(1, Math.max(0, value/100));
    const { min, max } = this.baseline[feature];
    const span = max - min + 1e-8;
    return Math.min(1, Math.max(0, (value - min) / span));
  }

  normalizeFatigueDir(value, feature) {
    const ref = CONFIG.FEATURE_REFS[feature];
    if (!ref) return this.normalize(value, feature);
    const lo  = Math.min(ref.alert_ref, ref.severe_ref);
    const hi  = Math.max(ref.alert_ref, ref.severe_ref);
    let norm  = (value - lo) / (hi - lo + 1e-8);
    norm      = Math.min(1, Math.max(0, norm));
    return ref.direction === 'neg' ? 1 - norm : norm;
  }

  computeFatigueScore(visual, physio) {
    const w = {
      rmssd:    0.28, lf_hf:  0.18, hr_mean: 0.14,
      sdnn:     0.11, pnn50:  0.09, eda:     0.08,
      ear:      0.07, perclos:0.05,
    };
    const vals = {
      rmssd:   physio.rmssd,  lf_hf:  physio.lf_hf,
      hr_mean: physio.hr,     sdnn:   physio.sdnn,
      pnn50:   physio.pnn50,  eda:    physio.eda,
      ear:     visual.ear,    perclos:visual.perclos,
    };
    
    let wSum = 0, score = 0;
    for (const [feat, weight] of Object.entries(w)) {
      const v = vals[feat];
      if (v != null && isFinite(v)) {
        score += this.normalizeFatigueDir(v, feat) * weight;
        wSum  += weight;
      }
    }
    return wSum > 0 ? score / wSum : 0;
  }

  fuse(visual, physio, now) {
    if (this.calibrating) {
      this.updateCalibration(visual, physio, now);
      return { state: 'calibrating', score: 0, fused_vec: null };
    }

    // Check visual SQI for fallback decision
    const usePhysioOnly = !visual.valid || visual.sqi < CONFIG.SQI_FALLBACK;
    
    const rawScore = this.computeFatigueScore(
      usePhysioOnly ? {} : visual, physio);
    
    // Hysteresis: only change state if score moves past threshold + hysteresis
    const MILD   = CONFIG.FATIGUE_THRESHOLDS.mild;
    const SEVERE = CONFIG.FATIGUE_THRESHOLDS.severe;
    const HYST   = CONFIG.HYSTERESIS;
    
    let newState = this.currentState;
    if (this.currentState === 'alert' && rawScore > MILD + HYST)
      newState = 'mild';
    else if (this.currentState === 'mild'  && rawScore > SEVERE + HYST)
      newState = 'severe';
    else if (this.currentState === 'mild'  && rawScore < MILD - HYST)
      newState = 'alert';
    else if (this.currentState === 'severe'&& rawScore < SEVERE - HYST)
      newState = 'mild';
    
    this.currentState = newState;
    this.prevScore    = rawScore;

    // Fused 13-dim vector
    const fused_vec = [
      visual.ear       || 0.30,
      visual.perclos   || 10,
      visual.blink_rate|| 14,
      visual.blink_dur || 180,
      visual.mar       || 0.18,
      visual.head_pitch|| 2,
      physio.hr,
      physio.rmssd,
      physio.sdnn,
      physio.pnn50,
      physio.lf_hf,
      physio.eda,
      physio.eda_slope || 0,
    ];

    return {
      state:       newState,
      score:       rawScore,
      fused_vec:   fused_vec,
      physio_only: usePhysioOnly,
      timestamp:   now,
    };
  }
}
