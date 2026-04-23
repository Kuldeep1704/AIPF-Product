class FusionEngine {
  constructor() {
    this.baseline = {
      hr: {min: 50, max: 120},
      rmssd: {min: 10, max: 80},
      ear: {min: 0.1, max: 0.4},
      perclos: {min: 0, max: 80}
    };
    this.calibrating   = false;
    this.calibrationEnd= 0;
    this.calibData     = { ear: [], hr: [] };
    this.prevScore     = 0;
    this.currentState  = 'alert';
  }

  // [FIX 1]: 10-Second Smart Calibration
  startCalibration(durationMs = 10000) {
    this.calibrating = true;
    this.calibrationEnd = Date.now() + durationMs;
    this.calibData = { ear: [], hr: [] };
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
      rmssd:    0.20, hr_mean: 0.10, 
      ear:      0.40, perclos: 0.10, mar: 0.20 
    };
    const vals = {
      rmssd:   physio.rmssd, 
      hr_mean: physio.hr,    
      ear:     visual.ear,    
      perclos: visual.perclos,
      mar:     visual.mar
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
    // Check if we are still calibrating
    if (this.calibrating) {
        const remaining = Math.ceil((this.calibrationEnd - Date.now()) / 1000);
        if (remaining > 0) {
            if (visual.ear > 0) this.calibData.ear.push(visual.ear);
            if (physio.hr > 0) this.calibData.hr.push(physio.hr);
            
            return {
                state: 'calibrating',
                score: 0,
                fused_vec: [],
                physio_only: false,
                timestamp: now,
                calibTimeLeft: remaining
            };
        } else {
            // Finish Calibration and Apply Unique Pilot Baseline
            this.calibrating = false;
            if (this.calibData.ear.length > 0) {
                const avgEar = this.calibData.ear.reduce((a,b)=>a+b,0) / this.calibData.ear.length;
                CONFIG.FEATURE_REFS.ear.alert_ref = avgEar;
                CONFIG.FEATURE_REFS.ear.severe_ref = avgEar * 0.4; // severe fatigue is 40% of normal eye size
            }
            if (this.calibData.hr.length > 0) {
                const avgHr = this.calibData.hr.reduce((a,b)=>a+b,0) / this.calibData.hr.length;
                CONFIG.FEATURE_REFS.hr_mean.alert_ref = avgHr;
                CONFIG.FEATURE_REFS.hr_mean.severe_ref = avgHr + 20; // +20 BPM for severe stress
            }
        }
    }

    const usePhysioOnly = !visual.valid || visual.sqi < CONFIG.SQI_FALLBACK;
    const rawScore = this.computeFatigueScore(usePhysioOnly ? {} : visual, physio);
    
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

    const fused_vec = [
      visual.ear       || 0.30,
      visual.perclos   || 10,
      visual.blink_rate|| 14,
      visual.blink_dur || 180,
      visual.mar       || 0.18,
      visual.head_pitch|| 2,
      physio.hr, physio.rmssd, 0, 0, 0, 0, 0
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
