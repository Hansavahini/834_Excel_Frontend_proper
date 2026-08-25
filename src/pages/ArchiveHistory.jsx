import React, { useEffect, useState, useCallback } from 'react';
import { describeError, downloadFile, getArchiveHistory } from '../services/api';
import { useAuth } from '../context/AuthContext';
import ExcelViewerModal from '../components/conversion/ExcelViewerModal';

/**
 * Archive of past conversions.
 *
 * Two things this screen used to do that it must never do again.
 *
 * The download button called parseEdi834ToRows(null, file.fileName), and
 * passing null raw content took the fallback path, which invented two sample
 * members and built a workbook out of them. So "download the archived
 * conversion" produced a file of fictional people under a real filename, and
 * nothing in the UI distinguished it from the genuine article. It now
 * downloads the stored GeneratedFile through the API and nothing else.
 *
 * And when the history API failed, the list fell back to two hard-coded rows
 * with convincing 834 filenames. An archive is trusted precisely because people
 * believe it reflects the database, so fabricating rows here is worse than
 * showing nothing. A failure is now a failure, with a retry.
 */
export default function ArchiveHistory() {
  // Part 7: the archive is client-scoped data like everything else, so a plan
  // switch has to empty it and re-fetch rather than leaving the previous
  // client's conversion runs on screen.
  const { user } = useAuth();
  const clientId = user?.clientId ?? null;

  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [searchText, setSearchText] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [viewingFile, setViewingFile] = useState(null);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getArchiveHistory();
      setHistory(response.data);
    } catch (err) {
      setHistory([]);
      setError(`Unable to load archive history. ${describeError(err)}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setHistory([]);
    setNotice('');
    setSearchText('');
    setFilterDate('');
    setViewingFile(null);
    fetchHistory();
  }, [clientId, fetchHistory]);

  const handleDownload = async (file) => {
    setNotice('');
    if (!file.downloadUrl) {
      setNotice(`${file.fileName}: this run produced no workbook, so there is nothing to download.`);
      return;
    }
    try {
      await downloadFile(file.downloadUrl, file.generatedFileName);
    } catch (err) {
      setNotice(`Download failed. ${describeError(err)}`);
    }
  };

  const filtered = history.filter((f) => {
    let textMatch = true;
    if (searchText) {
      const q = searchText.toLowerCase();
      textMatch =
        (f.fileName || '').toLowerCase().includes(q) ||
        (f.generatedFileName || '').toLowerCase().includes(q) ||
        String(f.id || '').toLowerCase().includes(q);
    }

    // The date input speaks ISO; uploadDate is now the MM-DD-YYYY display
    // string, so the comparison uses the ISO value carried alongside it.
    // Comparing against the display string is how this filter would have
    // started matching nothing the moment the format changed.
    let dateMatch = true;
    if (filterDate && f.uploadDateIso) {
      dateMatch = String(f.uploadDateIso).slice(0, 10) === filterDate;
    } else if (filterDate) {
      dateMatch = false;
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

      {notice && (
        <div style={{ padding: '10px 14px', margin: '12px 0', border: '1px solid var(--line)', background: '#FBEAE7', color: '#9A362C', fontSize: '12.5px' }}>
          {notice}
        </div>
      )}

      {loading ? (
        <div style={{ padding: '26px', textAlign: 'center', color: 'var(--ink-3)' }}>Loading history…</div>
      ) : error ? (
        <div style={{ padding: '30px', textAlign: 'center', border: '1px solid var(--line)', background: '#FBEAE7' }}>
          <div style={{ color: '#9A362C', fontWeight: 600, marginBottom: '10px' }}>{error}</div>
          <div style={{ color: 'var(--ink-3)', fontSize: '12px', marginBottom: '14px' }}>
            No records are shown because none could be read from the database.
          </div>
          <button className="btn-outline" onClick={fetchHistory}>Retry</button>
        </div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>SOURCE FILE</th>
              <th>GENERATED FILE</th>
              <th>FILE DATE</th>
              <th>CONVERSION DATE</th>
              <th>ROWS</th>
              <th>STATUS</th>
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan="7" style={{ padding: '26px', textAlign: 'center', color: 'var(--ink-3)' }}>
                  No archived files found.
                </td>
              </tr>
            ) : (
              filtered.map((file) => (
                <tr key={file.id}>
                  <td className="num" style={{ fontWeight: 600, color: 'var(--ink)' }}>{file.fileName}</td>
                  <td className="num" style={{ color: 'var(--ink-2)' }}>{file.generatedFileName || '—'}</td>
                  <td className="num">{file.uploadDate || '—'}</td>
                  <td className="num">{file.conversionDate || '—'}</td>
                  <td className="num">{file.rowsWritten ?? '—'}</td>
                  <td>
                    <span
                      className={`tag ${
                        file.status === 'COMPLETED' || file.status === 'ARCHIVED' ? 'ok' :
                        file.status === 'FAILED' ? 'bad' : 'idle'
                      }`}
                      title={file.errorMessage || ''}
                    >
                      {file.status}
                    </span>
                  </td>
                  <td>
                    <div className="btn-action-group">
                      <button
                        type="button"
                        className="btn-file-action excel"
                        onClick={() => setViewingFile(file)}
                        disabled={!file.generatedFileId}
                        title={file.generatedFileId ? 'View the generated workbook' : 'This run produced no workbook'}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        className="btn-file-action excel"
                        onClick={() => handleDownload(file)}
                        disabled={!file.downloadUrl}
                        title={file.downloadUrl ? 'Download the stored workbook' : 'This run produced no workbook'}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                        <span>Download</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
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
