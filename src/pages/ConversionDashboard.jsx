import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  convert834File,
  describeError,
  downloadFile,
  get834Segments,
  getUploadedFiles,
  getUploadSource,
  saveMapping,
  upload834File,
  validate834File
} from '../services/api';
import EdiViewerModal from '../components/conversion/EdiViewerModal';
import ExcelViewerModal from '../components/conversion/ExcelViewerModal';
import { downloadTextFile } from '../utils/ediParser';

const DEFAULT_SEGMENTS = {
  NM1: [
    { id: 'NM1-01', name: 'Entity Identifier Code' },
    { id: 'NM1-02', name: 'Entity Type Qualifier' },
    { id: 'NM1-03', name: 'Last Name or Organisation Name' },
    { id: 'NM1-04', name: 'First Name' },
    { id: 'NM1-05', name: 'Middle Name' },
    { id: 'NM1-07', name: 'Name Suffix' },
    { id: 'NM1-08', name: 'Identification Code Qualifier' },
    { id: 'NM1-09', name: 'Identification Code' }
  ],
  // DMG*D8*19790412*M~ reads: DMG01 format qualifier, DMG02 date of birth,
  // DMG03 gender. The list here previously had DMG01 as gender and DMG03 as the
  // date of birth, so the default mapping put the literal "D8" in the DOB
  // column and a birth date in the gender column.
  DMG: [
    { id: 'DMG-01', name: 'Date Time Period Format Qualifier' },
    { id: 'DMG-02', name: 'Date of Birth' },
    { id: 'DMG-03', name: 'Gender Code' },
    { id: 'DMG-04', name: 'Marital Status Code' }
  ],
  REF: [
    { id: 'REF-01', name: 'Reference Identification Qualifier' },
    { id: 'REF-02', name: 'Reference Identification' }
  ],
  INS: [
    { id: 'INS-01', name: 'Member Indicator (Y subscriber / N dependent)' },
    { id: 'INS-02', name: 'Individual Relationship Code' },
    { id: 'INS-03', name: 'Maintenance Type Code' },
    { id: 'INS-04', name: 'Maintenance Reason Code' },
    { id: 'INS-05', name: 'Benefit Status Code' },
    { id: 'INS-08', name: 'Employment Status Code' },
    { id: 'INS-09', name: 'Student Status Code' }
  ],
  DTP: [
    { id: 'DTP-01', name: 'Date/Time Qualifier' },
    { id: 'DTP-02', name: 'Date Time Period Format Qualifier' },
    { id: 'DTP-03', name: 'Date Time Period' }
  ],
  HD: [
    { id: 'HD-01', name: 'Maintenance Type Code' },
    { id: 'HD-03', name: 'Insurance Line Code' },
    { id: 'HD-04', name: 'Plan Coverage Description' }
  ],
  N3: [
    { id: 'N3-01', name: 'Address Information' },
    { id: 'N3-02', name: 'Address Information' }
  ],
  N4: [
    { id: 'N4-01', name: 'City Name' },
    { id: 'N4-02', name: 'State or Province Code' },
    { id: 'N4-03', name: 'Postal Code' }
  ],
  PER: [
    { id: 'PER-01', name: 'Contact Function Code' },
    { id: 'PER-02', name: 'Name' },
    { id: 'PER-03', name: 'Communication Number Qualifier' },
    { id: 'PER-04', name: 'Communication Number' },
    { id: 'PER-05', name: 'Communication Number Qualifier' },
    { id: 'PER-06', name: 'Communication Number' }
  ]
};

const DEFAULT_MAPPINGS = [
  { source: 'SUB/DEP', segment: 'INS', element: 'INS-02' },
  { source: 'LAST NAME', segment: 'NM1', element: 'NM1-03', applies_to: 'SUB', qualifier_element: 'NM1-01', qualifier_value: 'IL' },
  { source: 'FIRST NAME', segment: 'NM1', element: 'NM1-04', applies_to: 'SUB', qualifier_element: 'NM1-01', qualifier_value: 'IL' },
  { source: 'SSN', segment: 'REF', element: 'REF-02', applies_to: 'SUB', qualifier_element: 'REF-01', qualifier_value: '0F' },
  { source: 'SEX', segment: 'DMG', element: 'DMG-03', applies_to: 'SUB' },
  { source: 'DOB', segment: 'DMG', element: 'DMG-02', applies_to: 'SUB' },
  { source: 'DEP LAST NAME', segment: 'NM1', element: 'NM1-03', applies_to: 'DEP' },
  { source: 'DEP FIRST NAME', segment: 'NM1', element: 'NM1-04', applies_to: 'DEP' },
  { source: 'DEP SSN', segment: 'REF', element: 'REF-02', applies_to: 'DEP', qualifier_element: 'REF-01', qualifier_value: '0F' },
  { source: 'DEP SEX', segment: 'DMG', element: 'DMG-03', applies_to: 'DEP' },
  { source: 'DEP DOB', segment: 'DMG', element: 'DMG-02', applies_to: 'DEP' },
  { source: 'LOCAL', segment: '', element: '' },
  { source: 'CUSTODIAL PLAN', segment: 'HD', element: 'HD-04' },
  { source: 'CLASS', segment: '', element: '' },
  { source: 'EFF DATE', segment: 'DTP', element: 'DTP-03', qualifier_element: 'DTP-01', qualifier_value: '348' },
  { source: 'ID', segment: 'REF', element: 'REF-02', applies_to: 'SUB', qualifier_element: 'REF-01', qualifier_value: '1L' },
  { source: 'ADDRESS 1', segment: 'N3', element: 'N3-01', applies_to: 'SUB' },
  { source: 'CITY', segment: 'N4', element: 'N4-01', applies_to: 'SUB' },
  { source: 'STATE', segment: 'N4', element: 'N4-02', applies_to: 'SUB' },
  { source: 'ADDRESS 2', segment: 'N3', element: 'N3-02', applies_to: 'SUB' },
  { source: 'ZIP', segment: 'N4', element: 'N4-03', applies_to: 'SUB' },
  { source: 'PHONE', segment: 'PER', element: 'PER-04', applies_to: 'SUB', qualifier_element: 'PER-03', qualifier_value: 'TE' },
  { source: 'STATUS', segment: 'INS', element: 'INS-01', applies_to: 'BOTH' },
  { source: 'EMAIL', segment: 'PER', element: 'PER-04', applies_to: 'SUB', qualifier_element: 'PER-03', qualifier_value: 'EM' },
  { source: 'TYPE', segment: 'INS', element: 'INS-03', applies_to: 'BOTH' },
  { source: 'MEMBER ID', segment: 'REF', element: 'REF-02', qualifier_element: 'REF-01', qualifier_value: '17' },
  { source: 'CUSTODIAL', segment: 'NM1', element: 'NM1-03', qualifier_element: 'NM1-01', qualifier_value: 'S3' },
  { source: 'CUSTODIAL ZIP', segment: 'N4', element: 'N4-03' },
  { source: 'CUSTODIAL address2', segment: 'N3', element: 'N3-02' },
  { source: 'TERM DATE', segment: 'DTP', element: 'DTP-03', qualifier_element: 'DTP-01', qualifier_value: '349' }
];

export default function ConversionDashboard() {
  const fileInputRef = useRef(null);
  const { user } = useAuth();
  const isAdmin = user?.isAdmin || user?.role === 'Platform Admin' || user?.username === 'admin';

  // File state
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [conversionDone, setConversionDone] = useState(false);
  const [isRestoring, setIsRestoring] = useState(true);
  const [banner, setBanner] = useState(null);

  // Modal states
  const [viewingEdiFile, setViewingEdiFile] = useState(null);
  const [viewingExcelFile, setViewingExcelFile] = useState(null);

  // Available segments (from backend or defaults)
  const [availableSegments, setAvailableSegments] = useState(DEFAULT_SEGMENTS);

  // Mapping rows
  const [mappingRows, setMappingRows] = useState(DEFAULT_MAPPINGS);

  /**
   * Issue 17: the file list lived only in React state, so a browser refresh
   * emptied a table whose rows were sitting in Django the whole time — along
   * with their validation status and their generated workbook. Reload it from
   * the server on mount instead.
   */
  const refreshUploads = useCallback(async () => {
    try {
      const files = await getUploadedFiles();
      setUploadedFiles(files.map((f, i) => ({ ...f, no: i + 1 })));
      setBanner(null);
    } catch (err) {
      setBanner({ tone: 'bad', text: `Unable to load your uploaded files. ${describeError(err)}` });
    } finally {
      setIsRestoring(false);
    }
  }, []);

  useEffect(() => {
    refreshUploads();
  }, [refreshUploads]);

  // ---- Upload Handler ----
  const handleUpload = async () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setIsUploading(true);
    setBanner(null);
    try {
      const response = await upload834File(file);
      const data = response.data;

      if (data.duplicate) {
        setBanner({ tone: 'warn', text: `${file.name} has already been uploaded and is in status ${data.status}.` });
      } else if (!data.isValid) {
        setBanner({
          tone: 'bad',
          text: `${file.name} did not pass 834 validation and has been quarantined. ${(data.errors || []).slice(0, 3).join(' ')}`
        });
      } else {
        setBanner({ tone: 'ok', text: `${file.name} accepted. ${data.records} member loops parsed.` });
      }

      // Re-read from the server rather than guessing at the new row: the
      // backend decides the status, and a retry reuses the existing record.
      await refreshUploads();
      setConversionDone(false);
    } catch (err) {
      setBanner({ tone: 'bad', text: `Upload failed. ${describeError(err)}` });
    } finally {
      setIsUploading(false);
      if (e?.target) {
        e.target.value = '';
      }
    }
  };

  // ---- Validate Handler ----
  /**
   * Validation is fail-closed. VALIDATION_ERROR is its own state: a 500, a 403
   * or an unreachable backend is not evidence that the file is good, and the
   * Convert button stays disabled in it. The old handler returned VALIDATED
   * from its catch block, which meant an offline backend marked every file as
   * passing.
   */
  const handleValidate = async () => {
    const pending = uploadedFiles.filter(
      (f) => !['VALIDATED', 'CONVERTED'].includes(f.status)
    );
    if (pending.length === 0) return;

    setIsValidating(true);
    setBanner(null);
    try {
      const results = [];
      for (const file of pending) {
        const response = await validate834File(file.id);
        results.push({ id: file.id, name: file.fileName, ...response.data });
      }

      setUploadedFiles((prev) =>
        prev.map((f) => {
          const result = results.find((r) => r.id === f.id);
          return result ? { ...f, status: result.status, errors: result.errors } : f;
        })
      );

      const failures = results.filter((r) => r.status !== 'VALIDATED');
      if (failures.length === 0) {
        setBanner({ tone: 'ok', text: `${results.length} file(s) passed 834 validation.` });
        try {
          const segResponse = await get834Segments();
          if (segResponse.data.segments) setAvailableSegments(segResponse.data.segments);
        } catch {
          // The built-in TR3 dictionary is already loaded; nothing to do.
        }
      } else {
        setBanner({
          tone: 'bad',
          text: failures
            .map((f) =>
              f.status === 'VALIDATION_ERROR'
                ? `${f.name}: validation could not be completed. ${(f.errors || []).join(' ')}`
                : `${f.name}: rejected. ${(f.errors || []).slice(0, 2).join(' ')}`
            )
            .join(' | ')
        });
      }
    } finally {
      setIsValidating(false);
    }
  };

  // ---- Mapping Handlers ----
  const handleSegmentChange = (index, newSegment) => {
    setMappingRows((prev) =>
      prev.map((row, i) =>
        i === index ? { ...row, segment: newSegment, element: '' } : row
      )
    );
  };

  const handleElementChange = (index, newElement) => {
    setMappingRows((prev) =>
      prev.map((row, i) =>
        i === index ? { ...row, element: newElement } : row
      )
    );
  };

  const handleReset = () => {
    setMappingRows(DEFAULT_MAPPINGS);
  };

  // ---- Convert & Save Handler ----
  /**
   * Save the mapping, then ask the server to convert.
   *
   * Note what is not here any more: a call into a browser-side 834 parser to
   * build a workbook. Django performs the conversion, writes the GeneratedFile
   * row, and returns the download URL for that exact artefact.
   */
  const handleConvertAndSave = async () => {
    setIsConverting(true);
    setBanner(null);
    try {
      // The full column layout goes over as `columns`; only rows with a segment
      // and an element become mapping rules. Filtering the two together is what
      // used to drop an intentionally unmapped column such as LOCAL or CLASS
      // out of the workbook entirely instead of leaving it blank.
      await saveMapping(mappingRows);

      const convertible = uploadedFiles.filter((f) => f.status === 'VALIDATED');
      if (convertible.length === 0) {
        setBanner({ tone: 'warn', text: 'No validated files to convert.' });
        return;
      }

      const results = {};
      const failures = [];
      for (const file of convertible) {
        try {
          const res = await convert834File(file.id, mappingRows);
          results[file.id] = res.data;
        } catch (err) {
          failures.push(`${file.fileName}: ${describeError(err)}`);
        }
      }

      setUploadedFiles((prev) =>
        prev.map((f) => {
          const result = results[f.id];
          if (!result) return f;
          return {
            ...f,
            status: 'CONVERTED',
            downloadUrl: result.downloadUrl,
            previewUrl: result.previewUrl,
            generatedFileId: result.generatedFileId,
            generatedFileName: result.generatedFileName,
            rowsGenerated: result.rowsGenerated
          };
        })
      );

      if (failures.length > 0) {
        setBanner({ tone: 'bad', text: `Some files could not be converted. ${failures.join(' | ')}` });
      } else {
        setConversionDone(true);
        setBanner(null);
      }
    } catch (err) {
      setBanner({ tone: 'bad', text: `Could not save the mapping. ${describeError(err)}` });
    } finally {
      setIsConverting(false);
    }
  };

  /** Download the stored 834 exactly as it was uploaded. */
  const handleDownloadSource = async (file) => {
    try {
      const data = await getUploadSource(file.id);
      downloadTextFile(data.content, file.fileName || 'file.834');
    } catch (err) {
      setBanner({ tone: 'bad', text: `Unable to download the EDI source. ${describeError(err)}` });
    }
  };

  /** Download the workbook the server generated, never a rebuilt one. */
  const handleDownloadWorkbook = async (file) => {
    try {
      await downloadFile(file.downloadUrl, file.generatedFileName);
    } catch (err) {
      setBanner({ tone: 'bad', text: `Unable to download the workbook. ${describeError(err)}` });
    }
  };

  const segmentKeys = Object.keys(availableSegments);

  return (
    <section className="view on" id="v-conversion">

      {/* ---- Top Action Bar: Upload, Validate, Convert ---- */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', alignItems: 'center' }}>
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept=".834,.txt,*/*"
          style={{ display: 'none' }}
        />
        <button className="btn-dark" onClick={handleUpload} disabled={isUploading}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          <span>{isUploading ? 'Uploading…' : 'Upload 834'}</span>
        </button>
        <button
          className="btn-outline"
          onClick={handleValidate}
          disabled={isValidating || !uploadedFiles.some((f) => f.status === 'PENDING' || f.status === 'PARSED')}
          style={{ opacity: (!uploadedFiles.some((f) => f.status === 'PENDING' || f.status === 'PARSED')) ? 0.45 : 1 }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          <span>{isValidating ? 'Validating…' : 'Validate'}</span>
        </button>
        <button
          className="btn-dark"
          onClick={handleConvertAndSave}
          disabled={isConverting || !uploadedFiles.some((f) => f.status === 'VALIDATED')}
          style={{
            background: '#0E6C5B',
            opacity: (!uploadedFiles.some((f) => f.status === 'VALIDATED')) ? 0.45 : 1
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
          <span>{isConverting ? 'Converting…' : 'Convert'}</span>
        </button>
      </div>

      {/* ---- File Listing Table ---- */}
      <div style={{ marginBottom: '24px', maxHeight: '260px', overflowY: 'auto', border: '1px solid var(--line)' }}>
        <table>
          <thead>
            <tr>
              <th style={{ width: '50px' }}>SR NO</th>
              <th>EDI FILE NAME</th>
              <th>STATUS</th>
              <th>EXCEL FILE NAME</th>
            </tr>
          </thead>
          <tbody>
            {uploadedFiles.length === 0 ? (
              <tr>
                <td colSpan="4" style={{ textAlign: 'center', padding: '40px 14px', color: 'var(--ink-3)' }}>
                  {isRestoring ? 'Loading your uploaded files…' : <>No files uploaded yet. Click <b>Upload 834</b> to select an 834 file.</>}
                </td>
              </tr>
            ) : (
              uploadedFiles.map((f, idx) => {
                // The server names the workbook. The browser used to derive it
                // from the source filename, which meant the name on screen did
                // not match the file that arrived.
                const excelName = f.generatedFileName || '—';

                return (
                  <tr key={f.id || idx}>
                    <td className="num" style={{ fontWeight: 600 }}>{idx + 1}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, color: 'var(--ink)' }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1F568A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                          <span>{f.fileName}</span>
                        </div>
                        <div className="btn-action-group">
                          <button
                            type="button"
                            className="btn-file-action edi"
                            onClick={() => setViewingEdiFile(f)}
                            title="View EDI 834 raw contents"
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                            <span>View</span>
                          </button>
                          <button
                            type="button"
                            className="btn-file-action edi"
                            onClick={() => handleDownloadSource(f)}
                            title="Download uploaded EDI 834 file"
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                            <span>Download</span>
                          </button>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span
                        className={`tag ${
                          f.status === 'VALIDATED' || f.status === 'CONVERTED' ? 'ok' :
                          f.status === 'PENDING' || f.status === 'PARSED' || f.status === 'PARSING' ? 'work' :
                          ['FAILED', 'QUARANTINED', 'VALIDATION_ERROR'].includes(f.status) ? 'bad' : 'idle'
                        }`}
                        title={f.errorMessage || (f.errors || []).join(' ') || ''}
                      >
                        {f.status}
                      </span>
                    </td>
                    <td>
                      {f.status === 'CONVERTED' ? (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#0E6C5B', fontWeight: 600 }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0E6C5B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                            <span>{excelName}</span>
                          </div>
                          <div className="btn-action-group">
                            <button
                              type="button"
                              className="btn-file-action excel"
                              onClick={() => setViewingExcelFile(f)}
                              title="Preview Excel spreadsheet data"
                            >
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                              <span>View</span>
                            </button>
                            <button
                              type="button"
                              className="btn-file-action excel"
                              onClick={() => handleDownloadWorkbook(f)}
                              title="Download generated Excel spreadsheet (.xlsx) from the server"
                            >
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                              <span>Download</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--ink-3)', fontSize: '12px' }}>
                          {f.status === 'VALIDATED'
                            ? 'Ready to Convert'
                            : f.status === 'QUARANTINED'
                              ? 'Rejected by validation'
                              : f.status === 'VALIDATION_ERROR'
                                ? 'Validation could not be completed'
                                : '-'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ---- Data Mapping Schema (Admin Only) ---- */}
      {isAdmin && (
        <>
          <div style={{ border: '1px solid var(--line)', background: 'var(--surface)', marginBottom: '20px' }}>
            {/* Mapping Header */}
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '12px 17px', borderBottom: '1px solid var(--line)', background: '#FAFBFD'
            }}>
              <h2 style={{ fontSize: '14px', fontWeight: 600, margin: 0, color: 'var(--ink)' }}>Data Mapping Schema (Admin)</h2>
              <button className="btn-outline" onClick={handleReset}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>
                <span>Reset</span>
              </button>
            </div>

            {/* Mapping Table */}
            <table style={{ border: 'none' }}>
              <thead>
                <tr>
                  <th>SOURCE COLUMN NAME</th>
                  <th>TARGET EDI SEGMENT</th>
                  <th>TARGET EDI ELEMENT</th>
                </tr>
              </thead>
              <tbody>
                {mappingRows.map((row, idx) => {
                  const elements = row.segment ? (availableSegments[row.segment] || []) : [];
                  return (
                    <tr key={row.source}>
                      <td style={{ fontWeight: 600 }}>{row.source}</td>
                      <td>
                        <select
                          value={row.segment}
                          onChange={(e) => handleSegmentChange(idx, e.target.value)}
                          style={{
                            width: '100%', padding: '7px 10px',
                            border: '1px solid var(--line)', borderRadius: '3px',
                            fontFamily: 'var(--body)', fontSize: '12.5px',
                            background: 'var(--surface)', color: 'var(--ink)', outline: 'none'
                          }}
                        >
                          <option value="">Select…</option>
                          {segmentKeys.map((seg) => (
                            <option key={seg} value={seg}>{seg}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          value={row.element}
                          onChange={(e) => handleElementChange(idx, e.target.value)}
                          disabled={!row.segment}
                          style={{
                            width: '100%', padding: '7px 10px',
                            border: '1px solid var(--line)', borderRadius: '3px',
                            fontFamily: 'var(--body)', fontSize: '12.5px',
                            background: 'var(--surface)', color: 'var(--ink)', outline: 'none',
                            opacity: !row.segment ? 0.45 : 1
                          }}
                        >
                          <option value="">Select…</option>
                          {elements.map((el, i) => {
                            const elemVal = typeof el === 'object' && el !== null ? el.id : el;
                            const elemLabel = typeof el === 'object' && el !== null
                              ? (el.name ? `${el.id} - ${el.name}` : el.id)
                              : el;
                            return (
                              <option key={elemVal || i} value={elemVal}>
                                {elemLabel}
                              </option>
                            );
                          })}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* ---- Save Mapping & Convert Button ---- */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '24px' }}>
            <button
              className="btn-dark"
              onClick={handleConvertAndSave}
              disabled={isConverting || !uploadedFiles.some((f) => f.status === 'VALIDATED')}
              style={{ padding: '10px 28px', fontSize: '12.5px' }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
              <span>{isConverting ? 'Converting…' : 'Save Mapping & Convert'}</span>
            </button>
          </div>
        </>
      )}

      {/* ---- Status banner: real outcomes only, never a fabricated success ---- */}
      {banner && (
        <div
          className={banner.tone === 'ok' ? 'good' : 'bad'}
          style={{
            padding: '10px 14px',
            marginBottom: '14px',
            border: '1px solid var(--line)',
            background: banner.tone === 'ok' ? '#E9F5F1' : banner.tone === 'warn' ? '#FEF6E7' : '#FBEAE7',
            color: banner.tone === 'ok' ? '#0E6C5B' : banner.tone === 'warn' ? '#8A5A12' : '#9A362C',
            fontSize: '12.5px'
          }}
        >
          {banner.text}
        </div>
      )}

      {/* ---- Success Banner ---- */}
      {conversionDone && (
        <div className="good">
          <b>✓ Conversion Completed Successfully</b> — Output file saved and ready for download.
        </div>
      )}

      {/* ---- EDI File Preview Modal ---- */}
      {viewingEdiFile && (
        <EdiViewerModal
          file={viewingEdiFile}
          onClose={() => setViewingEdiFile(null)}
        />
      )}

      {/* ---- Excel Spreadsheet Preview Modal ---- */}
      {viewingExcelFile && (
        <ExcelViewerModal
          file={viewingExcelFile}
          onClose={() => setViewingExcelFile(null)}
        />
      )}
    </section>
  );
}
