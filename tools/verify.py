"""Verify the CC BY 4.0 Taegeuk dataset in memory without extracting the videos.

Save Mendeley Data DOI 10.17632/bjy7vr4xkt.1 (Download All) as
mendeley-v1.zip in a temporary folder. Run python ../tools/verify.py there.
The hash below covers Data.zip, the dataset file inside the download.
"""
from pathlib import Path
import csv
import hashlib
import io
import zipfile


DIGEST = "8447119933de8032296c1d60dc0ba5f5586fe9cd2d8560c267bd1d53a29c7940"
SIZE = 286266253


def dataset():
    with zipfile.ZipFile("mendeley-v1.zip") as package:
        members = [f for f in package.infolist() if Path(f.filename).name == "Data.zip"]
        if len(members) != 1 or members[0].file_size != SIZE:
            raise ValueError("Unexpected archive layout")
        content = package.read(members[0])
    if hashlib.sha256(content).hexdigest() != DIGEST:
        raise ValueError("Dataset does not match the publisher's SHA-256")
    print("Data.zip SHA-256 OK", DIGEST)
    return zipfile.ZipFile(io.BytesIO(content))


def read_pose(data, entry):
    with data.open(entry) as file:
        reader = csv.reader(io.TextIOWrapper(file, encoding="utf-8-sig"))
        header = next(reader)
        rows = list(reader)
    return header, rows


if __name__ == "__main__":
    with dataset() as data:
        seen = set()
        for entry in data.infolist():
            name = entry.filename
            if name.lower().endswith(".mp4"):
                print(name, entry.file_size, "bytes")
            if name.lower().endswith(".csv"):
                header, rows = read_pose(data, entry)
                print(name, len(rows), "samples", rows[0][:2], rows[-1][:2])
                if tuple(header) not in seen:
                    print(header, rows[0])
                    seen.add(tuple(header))
