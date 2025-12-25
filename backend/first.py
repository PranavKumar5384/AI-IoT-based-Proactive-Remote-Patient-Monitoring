from tensorflow.keras.models import load_model
model=load_model("lstm_model.h5",compile=False)
model.summary()