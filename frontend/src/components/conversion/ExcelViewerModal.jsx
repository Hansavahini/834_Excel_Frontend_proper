import React, { useState, useMemo } from 'react';
import { parseEdi834ToRows, exportRowsToExcel } from '../../utils/ediParser';

export default function ExcelViewerModal({ file, mappings = [], onClose }) {
  const [searchTerm, setSearchTerm] = useState('');

  const excelFileName = useMemo(() => {
    if (!file?.fileName) return 'converted_834_output.xlsx';
    const base = file.fileName.substring(0, file.fileName.lastIndexOf('.')) || file.fileName;
    return `${base}.xlsx`;
  }, [file]);

  const rows = useMemo(() => {
    return parseEdi834ToRows(file?.rawContent, file?.fileName, mappings);
  }, [file, mappings]);

  const headers = useMemo(() => {
    if (rows.length === 0) return [];
    return Object.keys(rows[0]);
  }, [rows]);

  const filteredRows = useMemo(() => {
    if (!searchTerm.trim()) return rows;
    const term = searchTerm.toLowerCase();
    return rows.filter(r =>
      Object.values(r).some(val =>
        String(val || '').toLowerCase().includes(term)
      )
    );
  }, [rows, searchTerm]);

  const handleDownloadExcel = () => {
    exportRowsToExcel(rows, excelFileName);
  };

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 9999,
      background: 'rgba(15, 23, 42, 0.75)',
      backdropFilter: 'blur(3px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '20px'
    }}>
      <div style={{
        background: '#FFFFFF',
        color: '#1E293B',
        width: 'min(1100px, 96vw)',
        maxHeight: '90vh',
        borderRadius: '8px',
        border: '1px solid #CBD5E1',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}>
        {/* Header */}
        <div style={{
          padding: '16px 22px',
          background: '#F8FAFC',
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              background: '#0E6C5B',
              color: '#fff',
              padding: '5px 9px',
              borderRadius: '4px',
              fontSize: '11px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
              <span>XLSX</span>
            </div>
            <div>
              <div style={{ fontSize: '15px', fontWeight: 600, color: '#0F172A' }}>
                {excelFileName}
              </div>
              <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '1px' }}>
                Generated Excel Spreadsheet · {rows.length} Member Records Converted
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              onClick={handleDownloadExcel}
              style={{
                background: '#0E6C5B',
                color: '#fff',
                border: 'none',
                padding: '7px 16px',
                borderRadius: '4px',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              <span>Download Excel (.xlsx)</span>
            </button>
            <button
              onClick={onClose}
              style={{
                background: '#E2E8F0',
                color: '#475569',
                border: 'none',
                padding: '6px 10px',
                borderRadius: '4px',
                fontSize: '16px',
                cursor: 'pointer',
                lineHeight: 1
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Toolbar & Filter */}
        <div style={{
          padding: '10px 22px',
          background: '#FFFFFF',
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <input
              type="text"
              placeholder="Search across all columns (name, ID, SSN, plan, city)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                background: '#F8FAFC',
                border: '1px solid #CBD5E1',
                borderRadius: '4px',
                padding: '7px 12px',
                fontSize: '12.5px',
                color: '#1E293B',
                outline: 'none'
              }}
            />
          </div>
          <span style={{ fontSize: '11.5px', color: '#64748B', whiteSpace: 'nowrap' }}>
            Showing <b>{filteredRows.length}</b> of <b>{rows.length}</b> records
          </span>
        </div>

        {/* Excel Spreadsheet Table */}
        <div style={{
          flex: 1,
          overflow: 'auto',
          background: '#FFFFFF'
        }}>
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '12.5px',
            textAlign: 'left'
          }}>
            <thead>
              <tr style={{ background: '#F1F5F9', position: 'sticky', top: 0, zIndex: 10 }}>
                <th style={{
                  padding: '9px 12px',
                  borderBottom: '2px solid #CBD5E1',
                  borderRight: '1px solid #E2E8F0',
                  color: '#475569',
                  fontFamily: 'ui-monospace, monospace',
                  fontSize: '11px',
                  width: '40px',
                  textAlign: 'center'
                }}>#</th>
                {headers.map((h) => (
                  <th
                    key={h}
                    style={{
                      padding: '9px 14px',
                      borderBottom: '2px solid #CBD5E1',
                      borderRight: '1px solid #E2E8F0',
                      color: '#0F172A',
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      fontSize: '11.5px',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em'
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={headers.length + 1} style={{ textAlign: 'center', padding: '36px', color: '#94A3B8' }}>
                    No matching records found.
                  </td>
                </tr>
              ) : (
                filteredRows.map((r, idx) => (
                  <tr
                    key={idx}
                    style={{
                      background: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC',
                      borderBottom: '1px solid #E2E8F0'
                    }}
                  >
                    <td style={{
                      padding: '8px 12px',
                      borderRight: '1px solid #E2E8F0',
                      color: '#94A3B8',
                      fontFamily: 'ui-monospace, monospace',
                      fontSize: '11px',
                      textAlign: 'center',
                      background: '#FAFBFD'
                    }}>
                      {idx + 1}
                    </td>
                    {headers.map((h) => {
                      const val = r[h];
                      const isStatus = h === 'STATUS';
                      return (
                        <td
                          key={h}
                          style={{
                            padding: '8px 14px',
                            borderRight: '1px solid #E2E8F0',
                            whiteSpace: 'nowrap',
                            color: '#1E293B'
                          }}
                        >
                          {isStatus ? (
                            <span style={{
                              display: 'inline-block',
                              padding: '2px 8px',
                              borderRadius: '3px',
                              fontSize: '11px',
                              fontWeight: 600,
                              background: val === 'Active' ? '#E2F0EC' : val === 'COBRA' ? '#FEF3C7' : '#F6E5E2',
                              color: val === 'Active' ? '#0E6C5B' : val === 'COBRA' ? '#B45309' : '#9A362C'
                            }}>
                              {val}
                            </span>
                          ) : (
                            val || '-'
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div style={{
          padding: '10px 22px',
          background: '#F8FAFC',
          borderTop: '1px solid #E2E8F0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '11.5px',
          color: '#64748B'
        }}>
          <div>Ready for import into billing, payroll, or reporting systems.</div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={handleDownloadExcel}
              style={{
                background: '#0E6C5B',
                color: '#fff',
                border: 'none',
                padding: '6px 14px',
                borderRadius: '3px',
                fontSize: '12px',
                fontWeight: 500,
                cursor: 'pointer'
              }}
            >
              Export .xlsx
            </button>
            <button
              onClick={onClose}
              style={{
                background: '#E2E8F0',
                color: '#334155',
                border: 'none',
                padding: '6px 14px',
                borderRadius: '3px',
                fontSize: '12px',
                cursor: 'pointer'
              }}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
