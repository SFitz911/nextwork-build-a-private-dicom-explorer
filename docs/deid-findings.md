# Scrubbing the phantom series: what I found (re-run 3 Dec 2026)

The originals are a synthetic 64-slice CT phantom with made-up identifiers (`tools/make_phantom.py`). They live in
`~/Documents/Private-DICOM`, and the scrubbed copy goes to `~/Documents/Deidentified-DICOM`. My `tools/audit_deid.py` prints counts only.

1. **deid's default recipe** (`deid … identifiers --action all`, no recipe file) blanked the patient fields. It also removed `SOPClassUID`
   and the series and frame-of-reference UIDs, but left `InstitutionName`. With no SOP class, my audit couldn't read any of the 64
   scrubbed files as images ("scrubbed images read: 0 (skipped 64)") and exited 1 (`audit-deid-default-recipe.txt`). The viewer
   couldn't stack them into a series either. Failing closed was the right result.
2. **My explicit recipe** (`tools/deid.dicom`) removes the ten watched fields plus dates and the series description, keeps the geometry and UIDs
   the viewer needs, and sets `PatientIdentityRemoved=YES`. Result: 64/64 read, 0 still holding an original value, and 64 marked
   identity-removed, with exit 0 (`audit-deid.txt`). The copy loads in the viewer (`scrubbed-copy-loaded.png`).
3. **What this doesn't cover:** the UIDs are kept, so someone holding both copies can match them. Burned-in text in the pixels, private
   tags, and fields outside the ten aren't checked. Passing this audit is necessary, not sufficient.
