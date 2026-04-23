class DataAcquisition {
  constructor() {
    this.cameraStream  = null;
    this.faceMesh      = null;
    this.physioData    = [];
    this.physioIndex   = 0;
    this.sessionStart  = null;
    this.frameCallback = null;
    this.physioCallback= null;
  }

  async initCamera() {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width:1280, height:720, frameRate:30 }
    });
    document.getElementById('webcam').srcObject = stream;
    this.cameraStream = stream;
  }

  async initFaceMesh() {
    this.faceMesh = new FaceMesh({ locateFile: (f) =>
      `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${f}` });
    
    this.faceMesh.setOptions({
      maxNumFaces: 1,
      refineLandmarks: true,
      minDetectionConfidence: 0.85,
      minTrackingConfidence: 0.85,
    });
    
    this.faceMesh.onResults((results) => {
      const ts = performance.now();
      if (this.frameCallback) 
        this.frameCallback(results, ts);
    });
  }

  loadPhysioDataset(csvText) {
    const parsed = Papa.parse(csvText, { header:true, dynamicTyping:true });
    this.physioData = parsed.data.filter(r => r.hr);
    console.log(`Physio dataset loaded: ${this.physioData.length} rows`);
  }

  startPhysioPlayback(intervalMs = 1000) {
    // Emit one row every second (interpolated from 30s epochs)
    const totalRows = this.physioData.length;
    
    this.physioInterval = setInterval(() => {
      const row = this.physioData[this.physioIndex % totalRows];
      
      // Add realistic noise (±5%)
      const noisy = {};
      for (const [k, v] of Object.entries(row)) {
        if (typeof v === 'number') {
          noisy[k] = v * (1 + (Math.random() - 0.5) * 0.10);
        } else {
          noisy[k] = v;
        }
      }
      noisy.timestamp = Date.now();
      
      if (this.physioCallback) this.physioCallback(noisy);
      this.physioIndex++;
    }, intervalMs);
  }
  
  stopPhysioPlayback() {
    if (this.physioInterval) {
        clearInterval(this.physioInterval);
        this.physioInterval = null;
    }
  }
}
