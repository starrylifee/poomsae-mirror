"""Verify the CC BY 4.0 Taegeuk dataset in memory without extracting the videos.

Save Mendeley Data DOI 10.17632/bjy7vr4xkt.1 (Download All) as
mendeley-v1.zip in a temporary folder. Run python ../tools/verify.py there.
The hash below covers Data.zip, the dataset file inside the download.
"""
from pathlib import Path
import argparse
import json
import sys
import math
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


INDICES = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
SCALE = 10000
COLUMNS = [f"{s}_{j}_{a}" for j in ("shoulder", "elbow", "wrist", "hip", "knee", "ankle")
           for s in ("L", "R") for a in ("x", "y", "score")]


def poses(rows):
    for i, row in enumerate(rows):
        if int(row[0]) != i or abs(float(row[1]) - i * 1000 / 30) > 0.01:
            raise ValueError(f"Missing or out-of-order frames at row {i}")
        if i % 2:
            continue
        frame = []
        for j in range(2, len(row), 3):
            coords = list(map(float, row[j:j+3]))
            if not all(map(math.isfinite, coords)):
                coords = [0, 0, 0]
            frame.extend(round(x * SCALE) for x in coords)
        if len(frame) != 36:
            raise ValueError("Missing landmark")
        yield frame


def sheet(name, frames, stride, start, stop):
    # A contact sheet of landmarks only. No video frames are decoded.
    from PIL import Image, ImageDraw
    ids = range(start, min(stop, len(frames)), stride)
    columns, w, h = 15, 104, 122
    image = Image.new("RGB", (columns*w, h*math.ceil(len(ids)/columns)), "white")
    draw = ImageDraw.Draw(image)
    for cell, idx in enumerate(ids):
        coords = list(zip(*[iter(frames[idx])]*3))
        x0, y0 = cell % columns * w, cell // columns * h
        hips = [(coords[6][n]+coords[7][n])/2 for n in (0,1)]
        if (cell+cell//columns) % 2 == 0:
            draw.rectangle((x0,y0,x0+w-1,y0+h-1), fill="#eff2f6")
        def point(i):
            return (x0+w/2+(coords[i][0]-hips[0])/SCALE*160*16/9,
                    y0+66+(coords[i][1]-hips[1])/SCALE*160)
        for side,color in enumerate(["#a3262e", "#1047a0"]):
            for a,b in [(0,2),(2,4),(0,6),(6,8),(8,10)]:
                a,b = a+side, b+side
                c = color if min(coords[a][2], coords[b][2]) >= .55*SCALE else "#b0b6bd"
                draw.line([point(a),point(b)],fill=c,width=3)
            for i in (4+side,10+side):
                x,y=point(i)
                draw.ellipse((x-2,y-2,x+2,y+2),fill=color)
        for i in [0,6]:
            draw.line([point(i),point(i+1)],fill="#333",width=2)
        draw.text((x0+2,y0+1),str(idx),fill="black")
    image.save(f"{name}.png")


# Hand-picked 15 fps indices, matched to the guide in public/taegeuk.js.
# None means no reliable endpoint was identified for this count.
MARKS = {
    1: [27, 39, 60, 78, 93, 102, 123, 138, 162, 180, 198, 208, 226, 258, 277, 309, 325, 346],
    2: [30, 45, 66, 81, 102, 120, 135, 165, 183, 216, 234, 252, 273, 291, 310, 338, 361, 395],
    3: [44, 75, 92, 124, 147, 164, 182, 195, 214, 228, 247, 264, 284, 316, 335, 376, 397, 419, 451, 482],
    4: [45, None, 79, 93, 115, 141, 157, 206, 226, 257, 272, 303, 325, 353, 368, 378, 391, 404, 432, 460],
    5: [45, None, 54, 67, 90, 121, 151, 165, 186, None, None, None, 263, 295, 313, 353, 374, 416, 442, 475],
    6: [30, 55, 66, 99, 117, 159, 188, 212, 243, 309, 334, 372, 401, 414, 445, 465, 481, 504, 532],
    7: [31, 57, 75, 102, 117, 135, 150, 159, 177, 189, 258, 287, 309, 327, 350, 368, 387, 407, 425, 444, 465, 481, 502, 520, 538],
    8: [31, 41, 75, 92, 110, 194, 226, None, 342, 352, 388, 405, 430, 447, 468, 492, 512, 529, 590, 611, 619, 624, 633, 654, 664, 669, 681],
}


def landmark_quality(frame):
    """Require complete groups as used by the live 2D comparison."""
    points = list(zip(*[iter(frame)]*3))
    visible = {i for i, (x,y,c) in enumerate(points)
               if c >= SCALE / 2 and 0 <= x <= SCALE and 0 <= y <= SCALE}

    def bone(i, j):
        if i not in visible or j not in visible:
            return False
        x, y = points[i][:2]
        u, v = points[j][:2]
        return ((x-u)*16/9)**2 + (y-v)**2 >= .00002*SCALE*SCALE

    groups = [sum(bone(i, i+2) for i in range(offset, offset+4)) for offset in (0,6)]
    valid = (len(visible) >= 8 and min(groups) >= 2 and (bone(0,6) or bone(1,7))
             and all({i,i+1} & visible for i in [0,4,6,10]))
    return len(visible) if valid else 0


def export(n, frames):
    times = MARKS[n]
    marked = [i for i in times if i is not None]
    if marked != sorted(set(marked)) or not 0 <= marked[0] <= marked[-1] < len(frames):
        raise ValueError("Invalid mark sequence")
    for count, i in enumerate(times, 1):
        if i is None:
            print(f"  {count}: no reference")
        elif landmark_quality(frames[i]) < 10:
            options = {k: landmark_quality(frames[k]) for k in range(i-3,i+4)}
            print(f"  {count} at {i}, visible joints near mark:", options)
    if any(landmark_quality(frames[i]) == 0 for i in marked):
        raise ValueError(f"Unreliable pose in form {n}")
    clip = dict(fps=15, aspect=16/9, indices=INDICES, scale=SCALE, frames=frames, marks=times)
    folder = Path("poses")
    folder.mkdir(exist_ok=True)
    (folder / f"t{n}.json").write_text(
        json.dumps(clip, separators=(",",":"), allow_nan=False) + "\n", encoding="utf-8")


def main():
    if sys.argv[1:2] == ["--video-check"]:
        from check_reference import main as review_intervals
        sys.argv.pop(1)
        review_intervals()
        return
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sheets", action="store_true", help="Use Pillow to draw landmarks for manual review")
    parser.add_argument("--stride", type=int, default=3)
    parser.add_argument("--start", type=int, default=0)
    parser.add_argument("--stop", type=int, default=10000)
    parser.add_argument("--form", type=int, choices=range(1,9))
    parser.add_argument("--export", action="store_true", help="Write pose clips to ./poses")
    args = parser.parse_args()
    with dataset() as data:
        for n, suffix in enumerate(["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"], 1):
            if args.form and n != args.form:
                continue
            stem = f"Taegeuk_{suffix}/Frontal/{suffix}_Frontal"
            header, rows = read_pose(data, f"Data/annotations/{stem}.csv")
            if header != ["frame_index", "time_ms", *COLUMNS]:
                raise ValueError("Unexpected columns")
            data.getinfo(f"Data/video/{stem}.mp4")
            frames = list(poses(rows))
            name = f"t{n}"
            print(name, len(rows), "at 30 fps ->", len(frames), "at 15 fps")
            if args.export:
                export(n, frames)
            if args.sheets:
                sheet(name, frames, args.stride, args.start, args.stop)


if __name__ == "__main__":
    main()
