import pickle
import os
import numpy as np

# --- Configuration ---
SUBJECT_ID = 'S7'
DATA_FOLDER = 'WESAD_data'
FILE_PATH = os.path.join(DATA_FOLDER, f'{SUBJECT_ID}.pkl')

print(f"--- Checking file: {FILE_PATH} ---")

try:
    # 1. Check if the file exists
    if not os.path.exists(FILE_PATH):
        raise FileNotFoundError(f"The file was not found at the specified path.")

    # 2. Try to open and load the file
    with open(FILE_PATH, 'rb') as f:
        data = pickle.load(f, encoding='latin1')
    print("File opened and loaded successfully.")

    # 3. Check the top-level structure
    print("\nTop-level keys in the file:", list(data.keys()))

    # 4. Check for the 'label' key and its contents
    if 'label' in data:
        labels = data['label']
        print("\nFound 'label' key.")
        print("Shape of the label array:", labels.shape)
        # Count the occurrences of each label
        unique_labels, counts = np.unique(labels, return_counts=True)
        label_distribution = dict(zip(unique_labels, counts))
        print("Distribution of labels found:")
        print(label_distribution)
        if 1 not in label_distribution and 2 not in label_distribution:
            print("\nCRITICAL: Labels 1 ('amusement') and 2 ('baseline') are NOT present in this file's label array.")
    else:
        print("\nCRITICAL: The 'label' key is missing from the file.")

    # 5. Check for the signal data structure
    if 'signal' in data and 'chest' in data['signal']:
        print("\nFound 'signal' -> 'chest' keys.")
        print("Sensors available in chest data:", list(data['signal']['chest'].keys()))
    else:
        print("\nCRITICAL: The 'signal' or 'chest' keys are missing.")

except Exception as e:
    print(f"\n--- AN ERROR OCCURRED ---")
    print(f"Error type: {type(e).__name__}")
    print(f"Error message: {e}")
    print("\nThis could be due to a corrupted file or an incorrect file path.")

print("\n--- Diagnostic Complete ---")