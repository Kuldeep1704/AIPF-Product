class Preprocessor {
  constructor() {
    this.prevLandmarks = null;
  }

  // Basic brightness normalization for demonstration
  normalizeIllumination(videoElement, canvasElement) {
    const ctx = canvasElement.getContext('2d');
    ctx.drawImage(videoElement, 0, 0, canvasElement.width, canvasElement.height);
  }

  processLandmarks(landmarks) {
    if (!landmarks || landmarks.length === 0) return null;
    
    let current = landmarks[0];
    let isStable = true;
    let sqi = 1.0;

    if (this.prevLandmarks) {
      let maxDisp = 0;
      for (let i = 0; i < current.length; i++) {
        let dx = current[i].x - this.prevLandmarks[i].x;
        let dy = current[i].y - this.prevLandmarks[i].y;
        let disp = Math.sqrt(dx*dx + dy*dy);
        if (disp > maxDisp) maxDisp = disp;
      }
      
      if (maxDisp > 0.05) { 
        isStable = false;
        sqi -= 0.2;
      }

      // Exponential smoothing
      const alpha = 0.3;
      for (let i = 0; i < current.length; i++) {
        current[i].x = alpha * current[i].x + (1 - alpha) * this.prevLandmarks[i].x;
        current[i].y = alpha * current[i].y + (1 - alpha) * this.prevLandmarks[i].y;
        current[i].z = alpha * current[i].z + (1 - alpha) * this.prevLandmarks[i].z;
      }
    }
    
    this.prevLandmarks = current;
    return { landmarks: current, isStable, sqi };
  }
}
