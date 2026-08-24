import React, { useState, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { upload834File, validate834File, get834Segments, convert834File, saveMapping } from '../services/api';
import EdiViewerModal from '../components/conversion/EdiViewerModal';
import ExcelViewerModal from '../components/conversion/ExcelViewerModal';
import { downloadTextFile, exportRowsToExcel, parseEdi834ToRows } from '../utils/ediParser';

const DEFAULT_SEGMENTS = {
  NM1: [
    { id: 'NM1-01', name: 'Entity Identifier Code' },
    { id: 'NM1-02', name: 'Entity Type Qualifier' },
    { id: 'NM1-03', name: 'Name Last' },
    { id: 'NM1-04', name: 'Name First' },
    { id: 'NM1-05', name: 'Name Middle' },
    { id: 'NM1-07', name: 'Name Suffix' },
    { id: 'NM1-08', name: 'Identification Code Qualifier' },
    { id: 'NM1-09', name: 'Identification Code' }
  ],
  DMG: [
    { id: 'DMG-01', name: 'Gender' },
    { id: 'DMG-02', name: 'Date Time Period Format Qualifier' },
    { id: 'DMG-03', name: 'Date Of Birth' }
  ],
  REF: [
    { id: 'REF-01', name: 'Reference Identification Qualifier' },
    { id: 'REF-02', name: 'Reference Identification' }
  ],
  INS: [
    { id: 'INS-01', name: 'Yes/No Condition or Response Code' },
    { id: 'INS-02', name: 'Individual Relationship Code' },
    { id: 'INS-03', name: 'Maintenance Type Code' },
    { id: 'INS-04', name: 'Maintenance Reason Code' }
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
    { id: 'PER-04', name: 'Communication Number' }
  ]
};

const DEFAULT_MAPPINGS = [
  { source: 'First Name',  segment: 'NM1', element: 'NM1-04' },
  { source: 'Last Name',   segment: 'NM1', element: 'NM1-03' },
  { source: 'DOB',         segment: 'DMG', element: 'DMG-02' },
  { source: 'Gender',      segment: 'DMG', element: 'DMG-01' },
  { source: 'Member ID',   segment: 'REF', element: 'REF-02' },
  { source: 'Middle Name', segment: 'NM1', element: 'NM1-05' },
  { source: 'Address',     segment: 'N3',  element: 'N3-01'  },
  { source: 'City',        segment: 'N4',  element: 'N4-01'  },
  { source: 'State',       segment: 'N4',  element: 'N4-02'  },
  { source: 'Zip Code',    segment: 'N4',  element: 'N4-03'  },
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

  // Modal states
  const [viewingEdiFile, setViewingEdiFile] = useState(null);
  const [viewingExcelFile, setViewingExcelFile] = useState(null);

  // Available segments (from backend or defaults)
  const [availableSegments, setAvailableSegments] = useState(DEFAULT_SEGMENTS);

  // Mapping rows
  const [mappingRows, setMappingRows] = useState(DEFAULT_MAPPINGS);

  // ---- Upload Handler ----
  const handleUpload = async () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setIsUploading(true);
    try {
      let rawText = '';
      try {
        rawText = await file.text();
      } catch (readErr) {
        console.warn('Could not read file text:', readErr);
      }
      const response = await upload834File(file);
      const newFile = {
        ...response.data,
        fileName: file.name,
        rawFile: file,
        rawContent: rawText,
        no: uploadedFiles.length + 1,
      };
      setUploadedFiles((prev) => [...prev, newFile]);
      setConversionDone(false);
    } catch (err) {
      console.error('Upload failed', err);
    } finally {
      setIsUploading(false);
      if (e?.target) {
        e.target.value = '';
      }
    }
  };

  // ---- Validate Handler ----
  const handleValidate = async () => {
    const pendingFile = uploadedFiles.find((f) => f.status === 'PENDING' || f.status === 'PARSED');
    if (!pendingFile) return;
    setIsValidating(true);
    try {
      const response = await validate834File(pendingFile.id);
      setUploadedFiles((prev) =>
        prev.map((f) =>
          f.id === pendingFile.id ? { ...f, status: response.data.status } : f
        )
      );
      if (response.data.status === 'VALIDATED') {
        try {
          const segResponse = await get834Segments(pendingFile.id);
          if (segResponse.data.segments) {
            setAvailableSegments(segResponse.data.segments);
          }
        } catch (segErr) {
          console.warn('Using default segments', segErr);
        }
      }
    } catch (err) {
      console.error('Validation failed', err);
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
  const handleConvertAndSave = async () => {
    setIsConverting(true);
    try {
      const mappingPayload = mappingRows.map((row) => ({
        column: row.source,
        segment: row.segment,
        element: row.element,
      }));

      console.log('[EDI Conversion] Submitting dynamic mapping configuration:', mappingPayload);

      // Save mapping schema
      await saveMapping(mappingPayload);

      const validatedFiles = uploadedFiles.filter((f) => f.status === 'VALIDATED');
      for (const validatedFile of validatedFiles) {
        await convert834File(validatedFile.id, mappingPayload);
      }

      setUploadedFiles((prev) =>
        prev.map((f) =>
          f.status === 'VALIDATED' ? { ...f, status: 'CONVERTED' } : f
        )
      );
      setConversionDone(true);
    } catch (err) {
      console.error('Conversion failed', err);
    } finally {
      setIsConverting(false);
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
                  No files uploaded yet. Click <b>Upload 834</b> to select an 834 file.
                </td>
              </tr>
            ) : (
              uploadedFiles.map((f, idx) => {
                const baseName = f.fileName ? (f.fileName.substring(0, f.fileName.lastIndexOf('.')) || f.fileName) : '834_converted';
                const excelName = `${baseName}.xlsx`;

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
                            onClick={() => {
                              const content = f.rawContent || `ISA*00*          *00*          *ZZ*SENDER01       *ZZ*RECEIVER01     *260824*1400*U*00501*000000001*0*P*>~\nGS*BE*SENDER01*RECEIVER01*20260824*1400*1*X*005010X220A1~\nST*834*0001*005010X220A1~\nBGN*00*000000123*20260824*1400****2~\nINS*Y*18*021*28*A*E**FT~\nREF*0F*400112233~\nNM1*IL*1*WHITFIELD*MARCUS*A***34*A100001~\nDMG*D8*19790412*M~\nHD*021**HLT*PPO-STD~\nSE*9*0001~\nGE*1*1~\nIEA*1*000000001~`;
                              downloadTextFile(content, f.fileName || 'file.834');
                            }}
                            title="Download uploaded EDI 834 file"
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                            <span>Download</span>
                          </button>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`tag ${
                        f.status === 'VALIDATED' || f.status === 'CONVERTED' ? 'ok' :
                        f.status === 'PENDING' || f.status === 'PARSED' ? 'work' :
                        f.status === 'FAILED' ? 'bad' : 'idle'
                      }`}>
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
                              onClick={() => {
                                const rows = parseEdi834ToRows(f.rawContent, f.fileName, mappingRows);
                                exportRowsToExcel(rows, excelName);
                              }}
                              title="Download generated Excel spreadsheet (.xlsx)"
                            >
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                              <span>Download</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--ink-3)', fontSize: '12px' }}>
                          {f.status === 'VALIDATED' ? 'Ready to Convert' : '-'}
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
          mappings={mappingRows}
          onClose={() => setViewingExcelFile(null)}
        />
      )}
    </section>
  );
}
