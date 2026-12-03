#!/usr/bin/env python3
"""Write a synthetic CT series (a fictional patient, a geometric phantom) to stand in for a real scan.
No real medical data exists on this box, so the private folder holds this phantom instead. The identifier
fields are filled with obviously fictional values so the de-identification audit has something to remove.
Usage: make_phantom.py <out-folder> [slices=64] [size=128]"""
import sys, pathlib, datetime
import numpy as np
from pydicom.dataset import Dataset, FileMetaDataset
from pydicom.uid import ExplicitVRLittleEndian, generate_uid, CTImageStorage

out = pathlib.Path(sys.argv[1]).expanduser(); out.mkdir(parents=True, exist_ok=True)
N = int(sys.argv[2]) if len(sys.argv) > 2 else 64
S = int(sys.argv[3]) if len(sys.argv) > 3 else 128
study, series, frame = generate_uid(), generate_uid(), generate_uid()
z, y, x = np.mgrid[0:N, 0:S, 0:S]
c = (S - 1) / 2
r = np.sqrt((x - c) ** 2 + (y - c) ** 2)
vol = np.full((N, S, S), -1000, np.int16)                       # air
body = (((x - c) / (0.45 * S)) ** 2 + ((y - c) / (0.38 * S)) ** 2) <= 1
vol[body] = 40                                                   # soft tissue
vol[body & (r < 0.12 * S)] = 700                                 # "spine" cylinder (bone)
sphere = ((x - 0.68 * S) ** 2 + (y - 0.45 * S) ** 2 + ((z - N / 2) * 2) ** 2) < (0.12 * S) ** 2
vol[sphere] = 300                                                # contrast-like sphere
vol[body & (np.abs(x - 0.3 * S) < 3) & (z % 16 < 8)] = 1200      # dense rods, visible in coronal/sagittal
for i in range(N):
    meta = FileMetaDataset()
    meta.MediaStorageSOPClassUID = CTImageStorage
    meta.MediaStorageSOPInstanceUID = generate_uid()
    meta.TransferSyntaxUID = ExplicitVRLittleEndian
    ds = Dataset(); ds.file_meta = meta
    ds.SOPClassUID, ds.SOPInstanceUID = CTImageStorage, meta.MediaStorageSOPInstanceUID
    ds.PatientName, ds.PatientID, ds.PatientBirthDate = "FICTIONAL^PHANTOM", "FAKE-000123", "19700101"
    ds.PatientAddress, ds.InstitutionName = "1 Example Street, Nowhere", "Example Teaching Hospital (fictional)"
    ds.ReferringPhysicianName, ds.AccessionNumber = "FICTIONAL^DOCTOR", "ACC-FAKE-42"
    ds.StudyDate = ds.SeriesDate = datetime.date(2026, 1, 1).strftime("%Y%m%d")
    ds.Modality, ds.SeriesDescription = "CT", "Synthetic phantom series"
    ds.StudyInstanceUID, ds.SeriesInstanceUID, ds.FrameOfReferenceUID = study, series, frame
    ds.InstanceNumber, ds.SeriesNumber = i + 1, 1
    ds.ImagePositionPatient = [-S / 2, -S / 2, float(i * 2)]
    ds.ImageOrientationPatient = [1, 0, 0, 0, 1, 0]
    ds.PixelSpacing, ds.SliceThickness = [1.0, 1.0], 2.0
    ds.Rows = ds.Columns = S
    ds.SamplesPerPixel, ds.PhotometricInterpretation = 1, "MONOCHROME2"
    ds.BitsAllocated, ds.BitsStored, ds.HighBit, ds.PixelRepresentation = 16, 16, 15, 1
    ds.RescaleIntercept, ds.RescaleSlope, ds.WindowCenter, ds.WindowWidth = 0, 1, 40, 400
    ds.PixelData = vol[i].tobytes()
    ds.save_as(out / f"IM{i + 1:04d}.dcm", enforce_file_format=True)
print(f"wrote {N} synthetic CT slices ({S}x{S}) to {out}")
