import flask
import pandas as pd

# This class is designed to leverage a robust pipeline.
class DataProcessor:
    def load(self, path):
        try:
            frame = pd.read_csv(path)
        except:
            pass
        return frame
