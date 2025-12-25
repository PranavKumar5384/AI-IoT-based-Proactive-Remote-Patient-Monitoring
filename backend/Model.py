import os
import pickle
import numpy as np
import pandas as pd
import tensorflow as tf
from tensorflow.keras.models import Model
from tensorflow.keras.layers import Input, LSTM, Dense, RepeatVector, TimeDistributed
from sklearn.preprocessing import MinMaxScaler
import neurokit2 as nk
import matplotlib.pyplot as plt

# --- STEP 0: CONFIGURATION ---
SUBJECT_IDS = ['S7'] # Start with one subject, add more like ['S7', 'S5'] if needed
DATA_FOLDER = 'WESAD_data'
SENSOR_KEYS = ['ACC', 'ECG', 'Temp'] 
CHEST_SAMPLING_RATE = 700
DOWNSAMPLE_RATE = 100
SEQUENCE_LENGTH = 100
NORMAL_LABELS = [1, 2] # 1: amusement, 2: baseline

# --- STEP 1: DATA LOADING ---
print("Step 1: Loading and filtering 'normal' data...")

def load_and_filter_data(subject_id):
    """
    Loads a subject's data, builds a full dataframe, and then filters it for normal states.
    """
    file_path = os.path.join(DATA_FOLDER, f'{subject_id}.pkl')
    with open(file_path, 'rb') as f:
        data = pickle.load(f, encoding='latin1')
    
    chest_data = data['signal']['chest']
    labels = data['label']
    
    df = pd.DataFrame()
    
    # Create dataframe from high-resolution chest data
    for sensor in SENSOR_KEYS:
        if sensor == 'ACC':
            df['acc_x'] = chest_data[sensor][:, 0]
            df['acc_y'] = chest_data[sensor][:, 1]
            df['acc_z'] = chest_data[sensor][:, 2]
        else:
            df[sensor.lower()] = np.squeeze(chest_data[sensor])
    
    df['label'] = labels[:len(df)]
    
    # Downsample the entire dataframe
    resample_factor = int(CHEST_SAMPLING_RATE / DOWNSAMPLE_RATE)
    df_downsampled = df.iloc[::resample_factor, :].reset_index(drop=True)
    
    # Filter for normal labels AFTER downsampling
    normal_df = df_downsampled[df_downsampled['label'].isin(NORMAL_LABELS)].copy()
    normal_df.drop(columns=['label'], inplace=True)

    return normal_df

all_normal_df = pd.concat(
    [load_and_filter_data(sid) for sid in SUBJECT_IDS],
    ignore_index=True
)

if all_normal_df.empty:
    raise ValueError("Could not find any normal data (labels 1 or 2) for the selected subjects.")

print(f"Loaded and filtered normal data. Shape: {all_normal_df.shape}")


# --- STEP 2: FEATURE ENGINEERING ---
print("\nStep 2: Engineering features...")

def engineer_features(df):
    df['acc_mag'] = np.sqrt(df['acc_x']**2 + df['acc_y']**2 + df['acc_z']**2)
    try:
        _, rpeaks = nk.ecg_peaks(df['ecg'], sampling_rate=DOWNSAMPLE_RATE)
        df['bpm'] = nk.ecg_rate(rpeaks, sampling_rate=DOWNSAMPLE_RATE, desired_length=len(df))
    except Exception as e:
        print(f"Could not process ECG: {e}. Filling BPM with 0.")
        df['bpm'] = 0
    df.ffill(inplace=True)
    df.bfill(inplace=True)
    return df[['temp', 'ecg', 'bpm', 'acc_mag']]

normal_featured_df = engineer_features(all_normal_df)
print("Feature engineering complete.")


# --- STEP 3: PREPROCESSING FOR LSTM ---
print("\nStep 3: Preprocessing data for LSTM model...")

scaler = MinMaxScaler()
normal_scaled = scaler.fit_transform(normal_featured_df)

def create_sequences(data, sequence_length):
    sequences = []
    for i in range(len(data) - sequence_length + 1):
        sequences.append(data[i:i + sequence_length])
    return np.array(sequences)

X_train = create_sequences(normal_scaled, SEQUENCE_LENGTH)
print(f"Training data shape: {X_train.shape}")


# --- STEP 4: BUILDING THE LSTM AUTOENCODER MODEL ---
print("\nStep 4: Building the LSTM Autoencoder model...")
timesteps = X_train.shape[1]
n_features = X_train.shape[2]

inputs = Input(shape=(timesteps, n_features))
encoded = LSTM(32, activation='relu')(inputs)
encoded = RepeatVector(timesteps)(encoded)
decoded = LSTM(32, activation='relu', return_sequences=True)(encoded)
outputs = TimeDistributed(Dense(n_features))(decoded)

autoencoder = Model(inputs, outputs)
autoencoder.compile(optimizer='adam', loss='mae')
autoencoder.summary()


# --- STEP 5: TRAINING THE MODEL ---
print("\nStep 5: Training the model...")
history = autoencoder.fit(
    X_train, X_train,
    epochs=20,
    batch_size=32,
    validation_split=0.1,
    callbacks=[tf.keras.callbacks.EarlyStopping(monitor='val_loss', patience=5, mode='min')]
)


# --- STEP 6: SETTING ANOMALY THRESHOLD & SAVING ARTIFACTS ---
print("\nStep 6: Evaluating model and saving artifacts...")
train_predictions = autoencoder.predict(X_train)
train_mae_loss = np.mean(np.abs(train_predictions - X_train), axis=1)

anomaly_threshold = np.mean(train_mae_loss) + 3 * np.std(train_mae_loss)
print(f"Anomaly threshold set to: {anomaly_threshold:.4f}")


# --- NEW: SAVE THE MODEL, SCALER, AND THRESHOLD ---
print("\nSaving final model and artifacts...")

# 1. Save the trained model
autoencoder.save('lstm_model.h5')
print("-> Model saved as lstm_model.h5")

# 2. Save the fitted scaler object
with open('scaler.pkl', 'wb') as f:
    pickle.dump(scaler, f)
print("-> Scaler saved as scaler.pkl")

# 3. Save the calculated threshold
with open('anomaly_threshold.txt', 'w') as f:
    f.write(str(anomaly_threshold))
print("-> Threshold saved as anomaly_threshold.txt")

print("\n--- Training and artifact generation complete! ---")