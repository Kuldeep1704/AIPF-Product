let acquisition, preprocessor, extractor, fusion, classifier, alertSys, dashboard, recorder, rppg;
let isRunning = false;
let sessionStartTime = null;
let sessionTimer = null;
let livePhysio = { hr: 0, rmssd: 0 };
let videoElement;

async function init() {
    acquisition = new DataAcquisition();
    preprocessor = new Preprocessor();
    extractor = new FeatureExtractor();
    fusion = new FusionEngine();
    classifier = new Classifier();
    alertSys = new AlertSystem();
    dashboard = new Dashboard();
    recorder = new FlightRecorder();
    rppg = new RPPGExtractor();

    dashboard.initCharts();
    
    document.body.addEventListener('click', () => {
      if (!alertSys.audioCtx) alertSys.initAudio();
    }, { once: true });
    
    await classifier.loadModel();
    
    acquisition.frameCallback = (results, ts) => {
        if (!isRunning) return;
        
        const preprocessed = preprocessor.processLandmarks(results.multiFaceLandmarks);
        if (!preprocessed) return;
        
        const extResult = extractor.update(results, ts);
        extResult.sqi = preprocessed.sqi * 100;
        
        document.getElementById('valEAR').innerText = extResult.ear.toFixed(2);
        document.getElementById('valPERCLOS').innerText = extResult.perclos.toFixed(0) + '%';
        document.getElementById('valBlink').innerText = extResult.blink_rate + ' /min';
        document.getElementById('valPitch').innerText = extResult.head_pitch.toFixed(1) + '°';
        document.getElementById('valSQI').innerText = extResult.sqi.toFixed(0) + '%';
        
        document.getElementById('barEAR').style.width = Math.min(100, extResult.ear * 300) + '%';
        document.getElementById('barPERCLOS').style.width = Math.min(100, extResult.perclos) + '%';
        document.getElementById('barSQI').style.width = extResult.sqi + '%';

        // Extract Live HR via rPPG (Pass head_pitch for motion noise rejection)
        livePhysio = rppg.extractHeartRate(videoElement, results.multiFaceLandmarks, ts, extResult.head_pitch);
        document.getElementById('valHR').innerText = livePhysio.hr.toFixed(1) + ' bpm';
        document.getElementById('valRMSSD').innerText = livePhysio.rmssd.toFixed(1) + ' ms';

        // Draw Interactive Landmarks and rPPG Box
        const canvasElement = document.getElementById('faceCanvas');
        if (canvasElement.width !== canvasElement.clientWidth) {
            canvasElement.width = canvasElement.clientWidth;
            canvasElement.height = canvasElement.clientHeight;
        }
        const canvasCtx = canvasElement.getContext('2d');
        canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
        
        if (results.multiFaceLandmarks) {
          for (const landmarks of results.multiFaceLandmarks) {
            
            // Draw forehead rPPG scanning box
            const face = landmarks;
            const top = face[10].y * canvasElement.height;
            const bottom = face[9].y * canvasElement.height;
            const left = face[67].x * canvasElement.width;
            const right = face[297].x * canvasElement.width;
            
            canvasCtx.strokeStyle = 'rgba(245, 166, 35, 0.5)';
            canvasCtx.lineWidth = 2;
            canvasCtx.strokeRect(left, top, right - left, bottom - top);

            for (let i = 0; i < landmarks.length; i++) {
              const lm = landmarks[i];
              canvasCtx.beginPath();
              canvasCtx.arc(lm.x * canvasElement.width, lm.y * canvasElement.height, 1, 0, 2 * Math.PI);
              if (extractor.LEFT_EYE.includes(i) || extractor.RIGHT_EYE.includes(i)) {
                canvasCtx.fillStyle = '#f5a623';
              } else {
                canvasCtx.fillStyle = '#00d4aa';
              }
              canvasCtx.fill();
            }
          }
        }

        // Multimodal Fusion
        const fusionResult = fusion.fuse(extResult, livePhysio, ts);
        
        if (fusionResult.state !== 'calibrating') {
            const finalScore = classifier.predict(fusionResult.fused_vec, fusionResult.score);
            fusionResult.score = finalScore;
            dashboard.updateCharts(finalScore, livePhysio);
            recorder.log({ ...extResult, ...livePhysio, score: finalScore, state: fusionResult.state });
        }
        
        alertSys.updateUI(fusionResult.state, fusionResult.score, fusionResult.calibTimeLeft);
    };

    await acquisition.initFaceMesh();
    videoElement = await acquisition.initCamera();
    
    // Native requestAnimationFrame loop instead of MediaPipe Camera utility
    async function processFrame() {
        if (videoElement.readyState >= 2 && isRunning) {
            await acquisition.faceMesh.send({image: videoElement});
        }
        requestAnimationFrame(processFrame);
    }
    processFrame(); // Initialize the loop

    setInterval(() => {
        document.getElementById('clock').innerText = new Date().toLocaleTimeString();
    }, 1000);

    document.getElementById('btnStart').onclick = async () => {
        if (!isRunning) {
            if (!alertSys.audioCtx) alertSys.initAudio();

            fusion.startCalibration(10000); // 10 second calibration phase
            isRunning = true;
            videoElement.play(); 
            
            sessionStartTime = Date.now();
            sessionTimer = setInterval(() => {
                const diff = new Date(Date.now() - sessionStartTime);
                document.getElementById('sessionTime').innerText = diff.toISOString().substr(11, 8);
            }, 1000);
            
            document.getElementById('btnStart').innerText = '⏹ STOP SESSION';
            document.getElementById('btnStart').classList.replace('primary', 'danger');
        } else {
            isRunning = false;
            clearInterval(sessionTimer);
            document.getElementById('btnStart').innerText = '▶ START SESSION';
            document.getElementById('btnStart').classList.replace('danger', 'primary');
            
            const canvasElement = document.getElementById('faceCanvas');
            canvasElement.getContext('2d').clearRect(0, 0, canvasElement.width, canvasElement.height);
        }
    };

    document.getElementById('btnPause').onclick = () => {
        isRunning = !isRunning;
    };

    document.getElementById('btnExport').onclick = () => {
        recorder.export();
    };

    alertSys.updateUI = (state, score, calibTimeLeft) => {
        const topStatus = document.getElementById('topStatus');
        const hugeAlert = document.getElementById('hugeAlertBox');
        
        if (state === 'calibrating') {
            topStatus.innerText = 'CALIBRATING ▼';
            topStatus.style.color = '#a0aec0';
            if (hugeAlert) {
                hugeAlert.innerText = `CALIBRATING BASELINE... [${calibTimeLeft}s]`;
                hugeAlert.style.backgroundColor = '#1f2937';
                hugeAlert.style.color = '#00d4aa';
                hugeAlert.style.boxShadow = 'none';
            }
        } else if (state === 'alert') {
            topStatus.innerText = 'NORMAL ▼';
            topStatus.style.color = '#00d4aa';
            if (hugeAlert) {
                hugeAlert.innerText = 'STATUS: NORMAL';
                hugeAlert.style.backgroundColor = '#00d4aa';
                hugeAlert.style.color = '#000';
                hugeAlert.style.boxShadow = '0 0 15px rgba(0, 212, 170, 0.4)';
            }
        } else if (state === 'mild') {
            topStatus.innerText = 'MILD FATIGUE ▼';
            topStatus.style.color = '#f5a623';
            if (hugeAlert) {
                hugeAlert.innerText = 'STATUS: MILD FATIGUE';
                hugeAlert.style.backgroundColor = '#f5a623';
                hugeAlert.style.color = '#000';
                hugeAlert.style.boxShadow = '0 0 15px rgba(245, 166, 35, 0.4)';
            }
        } else if (state === 'severe') {
            topStatus.innerText = 'SEVERE FATIGUE ▼';
            topStatus.style.color = '#e84040';
            if (hugeAlert) {
                hugeAlert.innerText = 'STATUS: SEVERE FATIGUE ⚠️';
                hugeAlert.style.backgroundColor = '#e84040';
                hugeAlert.style.color = '#fff';
                hugeAlert.style.boxShadow = '0 0 25px rgba(232, 64, 64, 0.8)';
            }
        }
    };
}

window.onload = init;
