"""
Train SVM classifier on fused features,
export for TensorFlow.js inference.
"""
from sklearn.svm import SVC
from sklearn.ensemble import RandomForestClassifier  
from sklearn.model_selection import cross_val_score
from sklearn.preprocessing import MinMaxScaler
from sklearn.metrics import classification_report, confusion_matrix
import pandas as pd
import numpy as np
import joblib, json
import os

try:
    import tensorflow as tf
    import tensorflowjs as tfjs
    TF_AVAILABLE = True
except ImportError:
    print("Warning: tensorflow or tensorflowjs not installed. TFJS model will not be exported.")
    TF_AVAILABLE = False

FEATURE_COLS = ['ear','perclos','blink_rate','blink_dur','mar',
                'head_pitch','hr','rmssd','sdnn','pnn50',
                'lf_hf','eda','eda_slope']

def build_fused_dataset():
    """Build 13-feature fused dataset with visual proxies."""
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
        
        # Synthetic visual features correlated with fatigue level
        np.random.seed(42)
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

        scaler = MinMaxScaler()
        X_scaled = scaler.fit_transform(X)
        
        os.makedirs('../models', exist_ok=True)
        json.dump({'min':scaler.data_min_.tolist(), 
                   'scale':scaler.scale_.tolist()}, 
                  open('../models/scaler.json','w'))

        # Train SVM
        svm = SVC(kernel='rbf', C=10, gamma=0.01, probability=True, random_state=42)
        scores = cross_val_score(svm, X_scaled, y, cv=5, scoring='accuracy')
        print(f'SVM CV Accuracy: {scores.mean():.3f} ± {scores.std():.3f}')

        svm.fit(X_scaled, y)
        joblib.dump(svm, '../models/svm_model.pkl')

        if TF_AVAILABLE:
            # Train small NN to mimic SVM (for TF.js export)
            model = tf.keras.Sequential([
                tf.keras.layers.Dense(64, activation='relu', input_shape=(13,)),
                tf.keras.layers.Dropout(0.2),
                tf.keras.layers.Dense(32, activation='relu'),
                tf.keras.layers.Dense(16, activation='relu'),
                tf.keras.layers.Dense(3,  activation='softmax'),
            ])
            model.compile(optimizer='adam', 
                          loss='sparse_categorical_crossentropy', 
                          metrics=['accuracy'])

            # Get SVM probabilities as soft labels (knowledge distillation)
            svm_proba = svm.predict_proba(X_scaled)
            model.fit(X_scaled, y, 
                      sample_weight=np.max(svm_proba, axis=1),
                      epochs=100, batch_size=32, verbose=1,
                      validation_split=0.2)

            # Export to TF.js
            tfjs.converters.save_keras_model(model, '../models/')
            print('Model exported to ../models/ for TF.js inference')

        # Print results
        y_pred = svm.predict(X_scaled)
        print(classification_report(y, y_pred, 
              target_names=['Alert','Mild','Severe']))
