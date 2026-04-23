import pandas as pd, numpy as np
import os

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

def generate_8h_flight():
    # 8 hours = 480 minutes = 960 30-sec epochs
    n = 960
    np.random.seed(123)
    
    # Base fatigue progression (starts at 0.1, goes to 0.9 slowly with some noise)
    base_f = np.linspace(0.1, 0.9, n) + np.random.normal(0, 0.05, n)
    base_f = np.clip(base_f, 0.05, 0.95)
    
    data = {
        'timestamp': [f'{i//120:02d}:{(i//2)%60:02d}:{(i%2)*30:02d}' for i in range(n)],
        'hr':    np.clip(65 + base_f*22 + np.random.normal(0,2,n), 40,200),
        'rmssd': np.clip(52 - base_f*36 + np.random.normal(0,3,n), 2,150),
        'sdnn':  np.clip(62 - base_f*38 + np.random.normal(0,4,n), 2,200),
        'pnn50': np.clip(32 - base_f*28 + np.random.normal(0,2,n), 0,100),
        'lf_hf': np.clip(1.2 + base_f*2.8 + np.random.normal(0,0.1,n), 0.1,20),
        'eda':   np.clip(3.5 + base_f*7.0 + np.random.normal(0,0.5,n), 0.1,30),
    }
    
    states = []
    for f in base_f:
        if f < 0.38: states.append('alert')
        elif f < 0.65: states.append('mild')
        else: states.append('severe')
        
    data['fatigue_state'] = states
    data['fatigue_score'] = base_f
    return pd.DataFrame(data)

if __name__ == '__main__':
    os.makedirs('../data', exist_ok=True)
    for state in ['alert','mild','severe']:
        df = generate_synthetic_csv(state)
        df.to_csv(f'../data/physio_{state}.csv', index=False)
        print(f'Generated {state}: {len(df)} rows')
        
    df_8h = generate_8h_flight()
    df_8h.to_csv('../data/flight_8h.csv', index=False)
    print(f'Generated flight_8h: {len(df_8h)} rows')
