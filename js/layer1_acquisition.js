class DataAcquisition {
  constructor() {
    this.cameraStream  = null;
    this.faceMesh      = null;
    this.frameCallback = null;
  }

  async initCamera() {
    // Native HTML5 camera stream capturing (Fixes Camera Bug)
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 1280, height: 720, facingMode: "user" }
    });
    const video = document.getElementById('webcam');
    video.srcObject = stream;
    await new Promise((resolve) => {
        video.onloadedmetadata = () => {
            video.play();
            resolve();
        };
    });
    this.cameraStream = stream;
    return video;
  }

  async initFaceMesh() {
    this.faceMesh = new FaceMesh({ locateFile: (f) =>
      `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${f}` });
    
    this.faceMesh.setOptions({
      maxNumFaces: 1,
      refineLandmarks: true,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    
    this.faceMesh.onResults((results) => {
      const ts = performance.now();
      if (this.frameCallback) 
        this.frameCallback(results, ts);
    });
  }
}
