let acquisition, preprocessor, extractor, fusion, classifier, alertSys, dashboard, recorder;
let isRunning = false;
let sessionStartTime = null;
let sessionTimer = null;
let lastPhysio = {};

async function init() {
    acquisition = new DataAcquisition();
    preprocessor = new Preprocessor();
    extractor = new FeatureExtractor();
    fusion = new FusionEngine();
    classifier = new Classifier();
    alertSys = new AlertSystem();
    dashboard = new Dashboard();
    recorder = new FlightRecorder();

    dashboard.initCharts();
    
    // Defer AudioContext init until user gesture
    document.body.addEventListener('click', () => {
      if (!alertSys.audioCtx) alertSys.initAudio();
    }, { once: true });
    
    await classifier.loadModel();
    
    // Set up camera
    const videoElement = document.getElementById('webcam');
    
    acquisition.frameCallback = (results, ts) => {
        const preprocessed = preprocessor.processLandmarks(results.multiFaceLandmarks);
        if (!preprocessed) return;
        
        // Ensure result has right format for extractor
        const extResult = extractor.update(results, ts);
        extResult.sqi = preprocessed.sqi * 100; // Update SQI
        
        document.getElementById('valEAR').innerText = extResult.ear.toFixed(2);
        document.getElementById('valPERCLOS').innerText = extResult.perclos.toFixed(0) + '%';
        document.getElementById('valBlink').innerText = extResult.blink_rate + ' /min';
        document.getElementById('valPitch').innerText = extResult.head_pitch.toFixed(1) + '°';
        document.getElementById('valSQI').innerText = extResult.sqi.toFixed(0) + '%';
        
        document.getElementById('barEAR').style.width = Math.min(100, extResult.ear * 300) + '%';
        document.getElementById('barPERCLOS').style.width = Math.min(100, extResult.perclos) + '%';
        document.getElementById('barSQI').style.width = extResult.sqi + '%';

        // Fusion
        const fusionResult = fusion.fuse(extResult, lastPhysio, ts);
        const finalScore = classifier.predict(fusionResult.fused_vec, fusionResult.score);
        
        fusionResult.score = finalScore;
        alertSys.update(fusionResult, extResult, lastPhysio);
        dashboard.updateCharts(finalScore, lastPhysio);
        recorder.log({ ...extResult, ...lastPhysio, score: finalScore, state: fusionResult.state });
    };

    acquisition.physioCallback = (physio) => {
        lastPhysio = physio;
        document.getElementById('valHR').innerText = physio.hr?.toFixed(1) + ' bpm';
        document.getElementById('valRMSSD').innerText = physio.rmssd?.toFixed(1) + ' ms';
        document.getElementById('valLFHF').innerText = physio.lf_hf?.toFixed(2);
        document.getElementById('valEDA').innerText = physio.eda?.toFixed(1) + ' µS';
    };

    await acquisition.initFaceMesh();
    
    const cameraStream = await acquisition.initCamera();
    if(window.Camera) {
      const camera = new Camera(videoElement, {
        onFrame: async () => {
          if (!isRunning) return;
          await acquisition.faceMesh.send({image: videoElement});
        },
        width: 1280,
        height: 720
      });
      camera.start();
    } else {
        console.error("MediaPipe Camera util not found");
    }

    // Clock
    setInterval(() => {
        document.getElementById('clock').innerText = new Date().toLocaleTimeString();
    }, 1000);

    // Bind controls
    document.getElementById('btnStart').onclick = async () => {
        if (!isRunning) {
            // Init audio if needed
            if (!alertSys.audioCtx) alertSys.initAudio();

            // Load dataset
            const datasetPath = document.getElementById('datasetSelect').value;
            try {
                const response = await fetch(datasetPath);
                if (response.ok) {
                    const text = await response.text();
                    acquisition.loadPhysioDataset(text);
                } else {
                    console.error("Failed to load dataset. Please ensure the CSVs are generated or running from a local server.");
                    alert("Dataset could not be loaded. Please ensure python/03_generate_csv.py was run and you are serving via HTTP.");
                }
            } catch (e) {
                console.error("Error loading dataset", e);
            }

            acquisition.startPhysioPlayback();
            fusion.startCalibration(performance.now());
            isRunning = true;
            sessionStartTime = Date.now();
            sessionTimer = setInterval(() => {
                const diff = new Date(Date.now() - sessionStartTime);
                document.getElementById('sessionTime').innerText = diff.toISOString().substr(11, 8);
            }, 1000);
            
            document.getElementById('btnStart').innerText = '⏹ STOP SESSION';
            document.getElementById('btnStart').classList.replace('primary', 'danger');
        } else {
            isRunning = false;
            acquisition.stopPhysioPlayback();
            clearInterval(sessionTimer);
            document.getElementById('btnStart').innerText = '▶ START SESSION';
            document.getElementById('btnStart').classList.replace('danger', 'primary');
        }
    };

    document.getElementById('btnPause').onclick = () => {
        if (isRunning) {
            acquisition.stopPhysioPlayback();
            isRunning = false;
        } else if (sessionStartTime) {
            acquisition.startPhysioPlayback();
            isRunning = true;
        }
    };

    document.getElementById('btnExport').onclick = () => {
        recorder.export();
    };

    // Override alert updateUI
    alertSys.updateUI = (state, score) => {
        const topStatus = document.getElementById('topStatus');
        if (state === 'alert') {
            topStatus.innerText = 'NORMAL ▼';
            topStatus.style.color = '#00d4aa';
        } else if (state === 'mild') {
            topStatus.innerText = 'MILD FATIGUE ▼';
            topStatus.style.color = '#f5a623';
        } else if (state === 'severe') {
            topStatus.innerText = 'SEVERE FATIGUE ▼';
            topStatus.style.color = '#e84040';
        }
    };
}

window.onload = init;
