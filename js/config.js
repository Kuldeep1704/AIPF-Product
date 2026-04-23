const CONFIG = {
  EAR_THRESHOLD:     0.25,
  PERCLOS_MILD:      15,
  PERCLOS_SEVERE:    35,
  WINDOW_S:          30,
  STEP_S:            30,
  FUSION_WEIGHTS:    { visual: 0.55, physio: 0.45 },
  FATIGUE_THRESHOLDS:{ mild: 0.38, severe: 0.65 },
  HYSTERESIS:        0.05,
  SQI_FALLBACK:      0.50,
  FEATURE_REFS: {
    hr_mean:  { alert_ref: 67, severe_ref: 90, direction: 'pos' },
    rmssd:    { alert_ref: 47, severe_ref: 12, direction: 'neg' },
    sdnn:     { alert_ref: 57, severe_ref: 18, direction: 'neg' },
    pnn50:    { alert_ref: 28, severe_ref:  4, direction: 'neg' },
    lf_hf:    { alert_ref: 1.5,severe_ref: 6.5,direction: 'pos' },
    eda:      { alert_ref: 3.8, severe_ref:11.5,direction: 'pos' },
    ear:      { alert_ref: 0.32,severe_ref:0.10,direction: 'neg' },
    perclos:  { alert_ref: 10,  severe_ref: 55, direction: 'pos' },
    mar:      { alert_ref: 0.1, severe_ref: 0.6, direction: 'pos' } // High MAR = Yawning
  }
};
