# generate_synthetic_pii.py
import pandas as pd
from faker import Faker
import hashlib
from pathlib import Path
import sys

CSV_NAME = "enhanced_aggregated_patient_data.csv"

# Candidate locations (tries them in order)
SCRIPT_DIR = Path(__file__).resolve().parent
CANDIDATES = [
    SCRIPT_DIR.parent / "backend" / CSV_NAME,                                # ../backend/...
    SCRIPT_DIR.parent / "hackwell" / "Healytics" / "backend" / CSV_NAME,     # ../hackwell/Healytics/backend/...
    SCRIPT_DIR / "backend" / CSV_NAME,                                       # ./backend/...
    Path.cwd() / "backend" / CSV_NAME,                                       # working-dir/backend/...
    Path("C:/Users/dhruv/Desktop/PERSONAL DATA/PROJECTS/hackwell/Healytics/backend") / CSV_NAME,  # explicit fallback
]

INPUT_CSV = None
for p in CANDIDATES:
    if p.exists():
        INPUT_CSV = p
        break

if INPUT_CSV is None:
    print("Could not find dataset. Tried these locations:")
    for p in CANDIDATES:
        print("  -", p)
    print("\nPlease update the script or place the CSV in one of the above paths.")
    sys.exit(1)

# Output path inside this demo project: pprl_demo/data/patients_with_pii.csv
OUT_CSV = SCRIPT_DIR / "data" / "patients_with_pii.csv"
OUT_CSV.parent.mkdir(parents=True, exist_ok=True)


def deterministic_seed(pid: str | int) -> int:
    return int(hashlib.sha256(str(pid).encode()).hexdigest(), 16) % (2**32)


def make_pii_for_patient(pid):
    seed = deterministic_seed(pid)
    fake = Faker()
    fake.seed_instance(seed)  # instance-level seed to be safe
    name = fake.name()
    dob = fake.date_of_birth(minimum_age=18, maximum_age=90).isoformat()
    phone = fake.phone_number()
    return dict(patient_id=pid, name=name, dob=dob, phone=phone)


def main():
    df = pd.read_csv(INPUT_CSV)
    if "patient_id" not in df.columns:
        print("Input CSV does not contain 'patient_id' column. Columns found:", list(df.columns))
        sys.exit(1)

    unique_ids = df["patient_id"].unique()
    out_rows = [make_pii_for_patient(pid) for pid in unique_ids]
    out_df = pd.DataFrame(out_rows)
    out_df.to_csv(OUT_CSV, index=False)
    print(f"Wrote {len(out_df)} synthetic identities to {OUT_CSV}")
    # show first few rows for quick check
    print(out_df.head(10).to_string(index=False))


if __name__ == "__main__":
    main()