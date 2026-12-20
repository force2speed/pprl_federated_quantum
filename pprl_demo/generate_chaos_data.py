import pandas as pd
import numpy as np
from recordlinkage.datasets import load_febrl4
import random

print("Downloading Febrl4 Academic Medical Dataset...")
df_a, df_b = load_febrl4()
print("Formatting records and generating compound errors...")

# 1. Expand the Baseline with more columns
clean_df = pd.DataFrame({
    "patient_id": df_a.index,
    "FIRST": df_a['given_name'].fillna("").astype(str).str.upper(),
    "LAST": df_a['surname'].fillna("").astype(str).str.upper(),
    "BIRTHDATE": df_a['date_of_birth'].fillna("").astype(str),
    "ZIP": df_a['postcode'].fillna("").astype(str).str.split('.').str[0],
    "PHONE": df_a['soc_sec_id'].fillna("").astype(str), # NEW COLUMN
    "ADDRESS_1": df_a['street_number'].fillna("").astype(str) + " " + df_a['address_1'].fillna("").astype(str) # NEW COLUMN
})

# Save the expanded clean baseline
clean_df.to_csv("clean_patient_data_expanded.csv", index=False)

# 2. Create the "Compound Chaos" Dataset
chaos_df = clean_df.copy()

# Iterate and apply multiple random errors per row
for index, row in chaos_df.iterrows():
    error_count = random.randint(1, 3) # Apply 1 to 3 errors per record
    
    if error_count >= 1:
        # Error 1: Missing ZIP or Phone
        if random.choice([True, False]):
            chaos_df.at[index, 'ZIP'] = ""
        else:
            chaos_df.at[index, 'PHONE'] = ""
            
    if error_count >= 2:
        # Error 2: Typo in Last Name (drop last char)
        last_name = str(row['LAST'])
        if len(last_name) > 2:
            chaos_df.at[index, 'LAST'] = last_name[:-1]
            
    if error_count == 3:
        # Error 3: Address Omission
        chaos_df.at[index, 'ADDRESS_1'] = ""

chaos_df.to_csv("chaos_patient_data.csv", index=False)
print("✅ Success! Generated expanded clean baseline and 'Chaos' dataset.")