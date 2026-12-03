"""Compare an original DICOM folder with its scrubbed copy and report counts only.

For a list of fields that commonly identify a person, collect every value seen in the originals. Then count scrubbed files
that still carry any of those exact values. Nothing is printed except counts, so the output is safe to share.
This is a narrow check, not proof that a copy is de-identified (burned-in text, private tags and free-text fields aren't covered).

    python3 tools/audit_deid.py ORIGINAL_DIR SCRUBBED_DIR     exit 0 = no reused values, 1 = problem or nothing to compare
"""
import sys
from collections import defaultdict
from pathlib import Path

from pydicom import dcmread
from pydicom.errors import InvalidDicomError

WATCHED = ("PatientName", "PatientID", "OtherPatientIDs", "PatientBirthDate", "PatientAddress", "PatientTelephoneNumbers",
           "ReferringPhysicianName", "InstitutionName", "InstitutionAddress", "AccessionNumber")


def headers(folder: Path):
    """Yield (header or None) for every file below folder. None means unreadable or not an image object."""
    for path in sorted(p for p in folder.rglob("*") if p.is_file()):
        try:
            ds = dcmread(path, stop_before_pixels=True, force=True)
        except (InvalidDicomError, OSError, ValueError):
            yield None
            continue
        yield ds if "SOPClassUID" in ds else None


def text(ds, field: str) -> str:
    return str(ds.get(field, "") or "").strip()


def main(argv) -> int:
    if len(argv) != 3:
        print(__doc__.strip().splitlines()[-1].strip())
        return 2
    originals = list(headers(Path(argv[1]).expanduser()))
    scrubbed = list(headers(Path(argv[2]).expanduser()))
    good_orig = [d for d in originals if d is not None]
    good_scrub = [d for d in scrubbed if d is not None]

    seen = defaultdict(set)
    for ds in good_orig:
        for f in WATCHED:
            if text(ds, f):
                seen[f].add(text(ds, f))

    leaking = sum(1 for ds in good_scrub if any(text(ds, f) and text(ds, f) in seen[f] for f in WATCHED))
    flagged = sum(1 for ds in good_scrub if text(ds, "PatientIdentityRemoved").upper() == "YES")

    print(f"original images read:                    {len(good_orig)}  (skipped {len(originals) - len(good_orig)})")
    print(f"scrubbed images read:                    {len(good_scrub)}  (skipped {len(scrubbed) - len(good_scrub)})")
    print(f"scrubbed images still holding an original value: {leaking}")
    print(f"scrubbed images marked PatientIdentityRemoved=YES: {flagged}")
    print("Counts only. A pass here is necessary, not sufficient, for a safe copy.")
    return 0 if good_orig and good_scrub and leaking == 0 else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
