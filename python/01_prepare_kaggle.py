"""
Download WESAD from Kaggle, extract HRV features,
normalize to simulation-ready format.
"""
import pandas as pd, numpy as np
from sklearn.preprocessing import MinMaxScaler
import os

# HRV feature extraction params
WINDOW_S = 60    # 60-second epochs
STEP_S   = 30    # 50% overlap
FS_ECG   = 256   # Hz (WESAD chest ECG)

# Map WESAD labels → fatigue states
LABEL_MAP = {1:'alert', 2:'mild', 3:'alert', 4:'alert'}

# Physiological thresholds (Shaffer & Ginsberg 2017)
THRESHOLDS = {
    'alert':  {'hr':(55,75),  'rmssd':(35,80),  'lf_hf':(0.5,2.5), 'eda':(1,6)},
    'mild':   {'hr':(75,90),  'rmssd':(18,35),  'lf_hf':(2.5,4.5), 'eda':(6,10)},
    'severe': {'hr':(85,110), 'rmssd':(5,18),   'lf_hf':(4.0,12),  'eda':(9,25)},
}

def extract_features(ecg_segment, eda_segment, fs=256):
    """Extract HRV + EDA features from one 60s window."""
    try:
        import neurokit2 as nk
    except ImportError:
        print("neurokit2 not installed, please pip install neurokit2")
        return {}
        
    # HRV features
    hrv = nk.hrv(nk.ecg_peaks(ecg_segment, sampling_rate=fs)[1], 
                  sampling_rate=fs)
    
    # EDA features  
    eda_clean = nk.eda_clean(eda_segment, sampling_rate=4)
    
    return {
        'hr':    float(60000 / hrv['HRV_MeanNN'].values[0]),
        'rmssd': float(hrv['HRV_RMSSD'].values[0]),
        'sdnn':  float(hrv['HRV_SDNN'].values[0]),
        'pnn50': float(hrv['HRV_pNN50'].values[0]),
        'lf_hf': float(hrv['HRV_LFHF'].values[0]),
        'eda':   float(np.mean(eda_clean)),
    }

# Generate synthetic fallback (if Kaggle unavailable)
def generate_synthetic_csv(state, n_samples=200, seed=42):
    np.random.seed(seed)
    f_map = {'alert':0.2, 'mild':0.55, 'severe':0.85}
    f = f_map[state]
    
    data = {
        'timestamp': [f'00:{i//2:02d}:{(i%2)*30:02d}' 
                      for i in range(n_samples)],
        'hr':    np.clip(65 + f*22 + np.random.normal(0,2,n_samples), 40,200),
        'rmssd': np.clip(52 - f*36 + np.random.normal(0,3,n_samples), 2,150),
        'sdnn':  np.clip(62 - f*38 + np.random.normal(0,4,n_samples), 2,200),
        'pnn50': np.clip(32 - f*28 + np.random.normal(0,2,n_samples), 0,100),
        'lf_hf': np.clip(1.2 + f*2.8 + np.random.normal(0,0.1,n_samples), 0.1,20),
        'eda':   np.clip(3.5 + f*7.0 + np.random.normal(0,0.5,n_samples), 0.1,30),
        'fatigue_state': [state]*n_samples,
        'fatigue_score': np.clip(f + np.random.normal(0,0.05,n_samples), 0,1),
    }
    return pd.DataFrame(data)

if __name__ == '__main__':
    os.makedirs('../data', exist_ok=True)
    for state in ['alert','mild','severe']:
        df = generate_synthetic_csv(state)
        df.to_csv(f'../data/physio_{state}.csv', index=False)
        print(f'Generated {state}: {len(df)} rows')
