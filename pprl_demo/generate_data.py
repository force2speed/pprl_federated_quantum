import pandas as pd
import json
from recordlinkage.datasets import load_febrl4

print("Downloading Febrl4 Academic Medical Dataset...")
# Catch the two datasets directly from the function!
df_a, df_b = load_febrl4()

def process_dataframe(df):
    records = []
    for index, row in df.iterrows():
        # Clean out empty values to prevent string errors
        first_name = "" if pd.isna(row['given_name']) else str(row['given_name'])
        last_name = "" if pd.isna(row['surname']) else str(row['surname'])
        dob = "" if pd.isna(row['date_of_birth']) else str(row['date_of_birth'])
        zip_code = "" if pd.isna(row['postcode']) else str(row['postcode']).split('.')[0]

        record = {
            "patient_id": str(index),
            "FIRST": first_name.upper(),
            "LAST": last_name.upper(),
            "BIRTHDATE": dob,
            "ZIP": zip_code
        }
        records.append(record)
    return records

# Process both datasets independently
hospital_a_records = process_dataframe(df_a)
hospital_b_records = process_dataframe(df_b)

# Save 500 records each to JSON files in your folder
with open("hospital_a_academic.json", "w") as f:
    json.dump(hospital_a_records[:500], f, indent=2)

with open("hospital_b_academic.json", "w") as f:
    json.dump(hospital_b_records[:500], f, indent=2)

print("✅ Success! Generated 'hospital_a_academic.json' and 'hospital_b_academic.json'.")