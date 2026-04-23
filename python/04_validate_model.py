import pandas as pd
import numpy as np
import joblib
from sklearn.metrics import classification_report, confusion_matrix
import matplotlib.pyplot as plt
import seaborn as sns
import os

FEATURE_COLS = ['ear','perclos','blink_rate','blink_dur','mar',
                'head_pitch','hr','rmssd','sdnn','pnn50',
                'lf_hf','eda','eda_slope']

def build_fused_dataset():
    dfs = []
    for state in ['alert','mild','severe']:
        filepath = f'../data/physio_{state}.csv'
        if not os.path.exists(filepath):
            print(f"File {filepath} not found. Please run 03_generate_csv.py first.")
            return None

        physio = pd.read_csv(filepath)
        f_map  = {'alert':0.2, 'mild':0.55, 'severe':0.85}
        f = f_map[state]
        n = len(physio)
        
        np.random.seed(100) # Different seed for validation data
        physio['ear']        = np.clip(0.34-f*0.28+np.random.normal(0,0.02,n), 0.05,0.45)
        physio['perclos']    = np.clip(8+f*52+np.random.normal(0,3,n), 0,100)
        physio['blink_rate'] = np.clip(15-f*8+np.random.normal(0,2,n), 2,30)
        physio['blink_dur']  = np.clip(150+f*200+np.random.normal(0,20,n), 80,600)
        physio['mar']        = np.clip(0.15+f*0.30+np.random.normal(0,0.02,n), 0.05,0.8)
        physio['head_pitch'] = np.clip(f*18+np.random.normal(0,1,n), 0,30)
        physio['eda_slope']  = physio['eda'].diff().fillna(0)
        dfs.append(physio)
    
    return pd.concat(dfs, ignore_index=True)

if __name__ == '__main__':
    df = build_fused_dataset()
    if df is not None:
        X  = df[FEATURE_COLS].values
        y  = df['fatigue_state'].map({'alert':0,'mild':1,'severe':2}).values
        
        try:
            svm = joblib.load('../models/svm_model.pkl')
            import json
            scaler_data = json.load(open('../models/scaler.json','r'))
            
            # Basic manual min-max scaler based on loaded data
            X_scaled = (X - np.array(scaler_data['min'])) * np.array(scaler_data['scale'])
            
            y_pred = svm.predict(X_scaled)
            print("Classification Report:")
            print(classification_report(y, y_pred, target_names=['Alert','Mild','Severe']))
            
            cm = confusion_matrix(y, y_pred)
            print("Confusion Matrix:")
            print(cm)
            
            # False Alert Rate
            # Alert is 0, False alert is predicting >0 when actual is 0
            false_alerts = np.sum((y_pred > 0) & (y == 0))
            total_alert = np.sum(y == 0)
            far = false_alerts / total_alert if total_alert > 0 else 0
            print(f"False Alert Rate (FAR): {far*100:.2f}%")
            
        except Exception as e:
            print("Error validating model. Ensure 02_train_model.py ran successfully.", e)
