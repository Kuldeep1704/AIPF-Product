# AIPF WEBAPP - Pilot Fatigue Detection

A complete, production-ready Pilot Fatigue Detection Web Application implementing a 6-layer multimodal AI framework.

## Architecture

1. **Layer 1 - Data Acquisition**: Fused visual data (webcam via MediaPipe) and simulated physiological data (playback from CSV).
2. **Layer 2 - Preprocessing**: Frame stability check, validity verification, exponential smoothing.
3. **Layer 3 - Feature Extraction**: Computed visual features (EAR, PERCLOS, MAR, Head Pose, Blink Rate).
4. **Layer 4 - Multimodal Fusion**: Synthesizes visual and physiological features into a 13-dimensional vector, normalized against a baseline.
5. **Layer 5 - Classification**: Employs a pre-trained TF.js SVM model (or a rule-based threshold fallback) to determine alert/mild/severe fatigue states.
6. **Layer 6 - Alert & Interface**: Manages audio cues and UI state updates to alert the pilot of increasing fatigue.

## Getting Started

### 1. Prerequisites
- A modern web browser with WebGL support (Chrome, Firefox, Edge).
- A webcam.
- A local HTTP server to host the files (due to CORS requirements for loading local CSV files and camera permissions).

### 2. Prepare the Environment
The required dataset CSVs (`physio_alert.csv`, `physio_mild.csv`, `physio_severe.csv`, `flight_8h.csv`) have already been generated inside the `data/` folder.

If you have Python installed, you can re-generate the dataset and train the ML models using the provided scripts in the `python/` directory:
```bash
cd python
pip install pandas numpy scikit-learn neurokit2 tensorflowjs
python 03_generate_csv.py
python 02_train_model.py
```
*(Note: A NodeJS script `js/generate_csv.js` was used to synthesize the initial data if Python was unavailable.)*

### 3. Run the Application
You **MUST** serve the project directory through an HTTP server. For example, using Python or Node.js:

**Using Node.js (npx):**
```bash
npx serve .
```

**Using Python 3:**
```bash
python -m http.server 8000
```

Once the server is running, navigate to `http://localhost:8000` (or the port your server provides) in your web browser.

### 4. How to Use
1. Upon loading, the application will request access to your webcam. Click "Allow".
2. Select your desired physiological dataset from the **DATASET MODE** dropdown in the right panel.
3. Click the **▶ START SESSION** button.
4. The system will calibrate for the first 30 seconds to establish a baseline.
5. After calibration, the dashboard will actively fuse your live facial data with the synthesized physiological data to predict your fatigue level in real-time.
6. You can pause the session or export the flight log to a CSV using the provided controls.
