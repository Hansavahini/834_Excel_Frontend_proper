import React, { useEffect, useState } from 'react';
import { getArchiveHistory } from '../services/api';
import ExcelViewerModal from '../components/conversion/ExcelViewerModal';
import { exportRowsToExcel, parseEdi834ToRows } from '../utils/ediParser';

export default function ArchiveHistory() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [viewingFile, setViewingFile] = useState(null);

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const response = await getArchiveHistory();
        setHistory(response.data);
      } catch (error) {
        console.error('Failed to fetch history', error);
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, []);

  const filtered = history.filter((f) => {
    let textMatch = true;
    if (searchText) {
      const q = searchText.toLowerCase();
      textMatch = (f.fileName || '').toLowerCase().includes(q) || (f.id || '').toLowerCase().includes(q);
    }
    
    let dateMatch = true;
    if (filterDate && f.uploadDate) {
      try {
        const fileDateObj = new Date(f.uploadDate);
        const year = fileDateObj.getFullYear();
        const month = String(fileDateObj.getMonth() + 1).padStart(2, '0');
        const day = String(fileDateObj.getDate()).padStart(2, '0');
        const formattedFileDate = `${year}-${month}-${day}`;
        dateMatch = formattedFileDate === filterDate;
      } catch (e) {
        dateMatch = false;
      }
    }
    return textMatch && dateMatch;
  });

  return (
    <section className="view on" id="v-archive">
      <div className="eyebrow">Records</div>
      <h1>Archive History</h1>
      <p className="sub">Review and download previously processed EDI 834 files.</p>

      <div className="filters" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: '10px' }}>
          <input
            type="text"
            placeholder="Search by file name…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ minWidth: '250px' }}
          />
          <input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            style={{ width: 'auto', padding: '0 12px' }}
          />
          {(searchText || filterDate) && (
            <button 
              className="btn-outline" 
              onClick={() => { setSearchText(''); setFilterDate(''); }}
              style={{ padding: '0 12px' }}
            >
              Clear Filters
            </button>
          )}
        </div>
        <span className="n">{filtered.length} runs</span>
      </div>

      {loading ? (
        <div style={{ padding: '26px', textAlign: 'center', color: 'var(--ink-3)' }}>Loading history…</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>FILE NAME</th>
              <th>UPLOAD DATE</th>
              <th>CONVERSION DATE</th>
              <th>STATUS</th>
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan="5" style={{ padding: '26px', textAlign: 'center', color: 'var(--ink-3)' }}>
                  No archived files found.
                </td>
              </tr>
            ) : (
              filtered.map((file) => {
                const baseName = file.fileName ? (file.fileName.substring(0, file.fileName.lastIndexOf('.')) || file.fileName) : 'archived_834';
                const excelName = `${baseName}.xlsx`;

                return (
                  <tr key={file.id}>
                    <td className="num" style={{ fontWeight: 600, color: 'var(--ink)' }}>{file.fileName}</td>
                    <td className="num">{file.uploadDate}</td>
                    <td className="num">{file.conversionDate}</td>
                    <td>
                      <span className={`tag ${file.status === 'COMPLETED' || file.status === 'ARCHIVED' ? 'ok' : file.status === 'FAILED' ? 'bad' : 'idle'}`}>
                        {file.status}
                      </span>
                    </td>
                    <td>
                      <div className="btn-action-group">
                        <button
                          type="button"
                          className="btn-file-action excel"
                          onClick={() => setViewingFile(file)}
                          title="View Excel spreadsheet"
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          className="btn-file-action excel"
                          onClick={() => {
                            const rows = parseEdi834ToRows(null, file.fileName);
                            exportRowsToExcel(rows, excelName);
                          }}
                          title="Download Excel spreadsheet (.xlsx)"
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                          <span>Download</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      )}

      {viewingFile && (
        <ExcelViewerModal
          file={viewingFile}
          onClose={() => setViewingFile(null)}
        />
      )}
    </section>
  );
}
