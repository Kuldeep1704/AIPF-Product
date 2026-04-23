class FeatureExtractor {
  constructor() {
    this.earBuffer     = [];
    this.blinkCount    = 0;
    this.lastEAR       = 0.35;
    this.inBlink       = false;
    this.blinkStart    = 0;
    this.blinkDurations= [];
    this.windowSize    = CONFIG.WINDOW_S * 30; // frames
  }

  // MediaPipe landmark indices for eyes
  LEFT_EYE  = [362, 385, 387, 263, 373, 380];
  RIGHT_EYE = [33, 160, 158, 133, 153, 144];
  MOUTH_OUTER = [61, 291, 39, 181, 0, 17, 269, 405];

  computeEAR(landmarks, eyeIndices) {
    const pts = eyeIndices.map(i => landmarks[i]);
    const d = (a, b) => Math.hypot(a.x-b.x, a.y-b.y);
    const vertical = d(pts[1],pts[5]) + d(pts[2],pts[4]);
    const horizontal = 2 * d(pts[0], pts[3]);
    return horizontal > 0 ? vertical / horizontal : 0;
  }

  computeMAR(landmarks) {
    const pts = this.MOUTH_OUTER.map(i => landmarks[i]);
    const d = (a, b) => Math.hypot(a.x-b.x, a.y-b.y);
    const vertical = d(pts[2],pts[6]) + d(pts[3],pts[7]);
    const horizontal = 2 * d(pts[0], pts[1]);
    return horizontal > 0 ? vertical / horizontal : 0;
  }

  computeHeadPose(landmarks) {
    // Simplified pitch from nose tip vs forehead distance
    const nose   = landmarks[1];
    const chin   = landmarks[152];
    const forehead = landmarks[10];
    const pitch = (nose.y - forehead.y) / 
                  (chin.y  - forehead.y + 0.001);
    return { pitch: (pitch - 0.35) * 90 };
  }

  update(mediapipeResults, timestamp) {
    if (!mediapipeResults.multiFaceLandmarks?.length) {
      return { valid: false, sqi: 0 };
    }
    
    const lm = mediapipeResults.multiFaceLandmarks[0];
    
    const leftEAR  = this.computeEAR(lm, this.LEFT_EYE);
    const rightEAR = this.computeEAR(lm, this.RIGHT_EYE);
    const avgEAR   = (leftEAR + rightEAR) / 2;
    const mar      = this.computeMAR(lm);
    const pose     = this.computeHeadPose(lm);
    
    // Blink detection
    if (avgEAR < CONFIG.EAR_THRESHOLD && !this.inBlink) {
      this.inBlink   = true;
      this.blinkStart= timestamp;
    } else if (avgEAR >= CONFIG.EAR_THRESHOLD && this.inBlink) {
      this.inBlink   = false;
      this.blinkCount++;
      this.blinkDurations.push(timestamp - this.blinkStart);
      if (this.blinkDurations.length > 30) 
        this.blinkDurations.shift();
    }
    
    this.earBuffer.push(avgEAR);
    if (this.earBuffer.length > this.windowSize)
      this.earBuffer.shift();
    
    // Window features
    const framesBelow = this.earBuffer.filter(e => 
      e < CONFIG.EAR_THRESHOLD).length;
    const perclos = (framesBelow / this.earBuffer.length) * 100;
    const blinkRate = this.blinkCount; // per current session minute
    const avgBlinkDur = this.blinkDurations.length > 0
      ? this.blinkDurations.reduce((a,b)=>a+b,0) / 
        this.blinkDurations.length : 180;
    
    return {
      valid:      true,
      sqi:        100,
      ear:        avgEAR,
      perclos:    perclos,
      blink_rate: blinkRate,
      blink_dur:  avgBlinkDur,
      mar:        mar,
      head_pitch: pose.pitch,
      timestamp:  timestamp,
    };
  }
}
