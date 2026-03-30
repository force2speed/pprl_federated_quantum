#!/usr/bin/env python
import argparse
import random
import uuid
from datetime import date

import pandas as pd
from faker import Faker


STATES = [
    "Massachusetts",
    "California",
    "New York",
    "Texas",
    "Florida",
    "Illinois",
    "Arizona",
    "Ohio",
]

COUNTIES = [
    "Hampden County",
    "Middlesex County",
    "Los Angeles County",
    "Kings County",
    "Travis County",
    "Miami-Dade County",
    "Cook County",
    "Maricopa County",
    "Franklin County",
]

RACES = ["white", "black", "asian", "other"]
ETHNICITIES = ["hispanic", "nonhispanic", "not specified"]
GENDERS = ["M", "F"]
MARITAL = ["M", "S", "D", ""]
RANDOM_PREFIXES = ["Mr.", "Mrs.", "Ms.", ""]
SUFFIXES = ["", "Jr.", "Sr.", "III"]


def _rand_ssn(rng: random.Random) -> str:
    a = rng.randint(100, 999)
    b = rng.randint(10, 99)
    c = rng.randint(0, 9999)
    return f"{a}-{b:02d}-{c:04d}"


def _rand_phoneish(rng: random.Random) -> str:
    # Not used by the matcher, but we fill columns realistically.
    # Uses digits only; may include leading country codes.
    a = rng.randint(200, 999)
    b = rng.randint(200, 999)
    c = rng.randint(0, 9999)
    return f"+1-{a}-{b}-{c:04d}"


def _zip5(rng: random.Random) -> str:
    return f"{rng.randint(0, 99999):05d}"


def main():
    parser = argparse.ArgumentParser(description="Generate synthetic patients CSV for linkage demo")
    parser.add_argument("--n", type=int, required=True, help="Number of unique patient identities to generate")
    parser.add_argument("--out", type=str, required=True, help="Output CSV path")
    parser.add_argument("--seed", type=int, default=42, help="Random seed")
    parser.add_argument("--zip-missing-rate", type=float, default=0.15, help="Fraction of rows with missing ZIP")
    parser.add_argument("--maiden-missing-rate", type=float, default=0.85, help="Fraction of rows with missing MAIDEN")
    args = parser.parse_args()

    rng = random.Random(args.seed)
    fake = Faker()
    Faker.seed(args.seed)

    rows = []
    for _ in range(args.n):
        pid = str(uuid.uuid4())

        gender = rng.choice(GENDERS)
        first = fake.first_name_male() if gender == "M" else fake.first_name_female()
        last = fake.last_name()
        maiden = "" if rng.random() < args.maiden_missing_rate else fake.last_name()
        birthdate = fake.date_of_birth(minimum_age=18, maximum_age=90)
        birthdate_str = birthdate.isoformat()

        state = rng.choice(STATES)
        city = fake.city()
        county = rng.choice(COUNTIES)
        zip_code = "" if rng.random() < args.zip_missing_rate else _zip5(rng)

        # Fill rest of schema (not used by matcher, but required for realism).
        ssn = _rand_ssn(rng)
        drivers = f"D{rng.randint(100000, 999999)}"
        passport = f"P{rng.randint(100000, 999999)}"
        prefix = rng.choice(RANDOM_PREFIXES)
        suffix = rng.choice(SUFFIXES)
        marital = rng.choice(MARITAL)
        race = rng.choice(RACES)
        ethnicity = rng.choice(ETHNICITIES)
        birthplace = f"{state} {fake.city()}"
        address = fake.street_address()
        lat = float(fake.latitude())
        lon = float(fake.longitude())
        expenses = round(rng.uniform(1000, 500000), 2)
        coverage = round(rng.uniform(500, 5000), 2)

        rows.append(
            {
                "Id": pid,
                "BIRTHDATE": birthdate_str,
                "DEATHDATE": "",
                "SSN": ssn,
                "DRIVERS": drivers,
                "PASSPORT": passport,
                "PREFIX": prefix,
                "FIRST": first,
                "LAST": last,
                "SUFFIX": suffix,
                "MAIDEN": maiden,
                "MARITAL": marital,
                "RACE": race,
                "ETHNICITY": ethnicity,
                "GENDER": gender,
                "BIRTHPLACE": birthplace,
                "ADDRESS": address,
                "CITY": city,
                "STATE": state,
                "COUNTY": county,
                "ZIP": zip_code,
                "LAT": lat,
                "LON": lon,
                "HEALTHCARE_EXPENSES": expenses,
                "HEALTHCARE_COVERAGE": coverage,
            }
        )

    df = pd.DataFrame(rows)
    df.to_csv(args.out, index=False)
    print(f"Wrote {len(df)} rows to {args.out}")


if __name__ == "__main__":
    main()

