import React, { useState, useMemo, useEffect } from 'react';
import { describeError, downloadEdiSource, getUploadSource } from '../../services/api';

/**
 * The stored 834, fetched from the server.
 *
 * The previous version fell back to a hard-coded sample interchange whenever it
 * had no raw content in hand — a three-member family in Springboro, Ohio. That
 * sample rendered under the real filename in the modal header, so a user
 * inspecting a client file could be shown, and could copy or download,
 * demographic data belonging to nobody at all while believing it was theirs.
 *
 * There is no fallback now. The source comes from an owner-checked endpoint or
 * the modal says it could not load it.
 */
// How much of the file one request brings back, and how many segments are
// actually put in the DOM at once.
//
// The viewer used to fetch up to four megabytes and render a div per segment.
// On the sample files that is a few hundred nodes. On a real 834 it is tens of
// thousands, each with a nested span per element, and the tab locks up for
// several seconds before showing anything - on a modal whose entire purpose is
// a quick look at a file. Neither number is a cap on what can be inspected:
// paging moves through the whole file, and Download always returns all of it.
const CHUNK_CHARS = 256 * 1024;
const RENDER_WINDOW = 400;

export default function EdiViewerModal({ file, onClose }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [copied, setCopied] = useState(false);
  const [rawText, setRawText] = useState('');
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [offset, setOffset] = useState(0);
  const [fileSize, setFileSize] = useState(0);
  const [visible, setVisible] = useState(RENDER_WINDOW);

  const uploadedFileId = file?.id || file?.uploaded_file_id || null;

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!uploadedFileId) {
        setLoading(false);
        setError('Unable to load EDI source: this file has no server-side record.');
        return;
      }
      setLoading(true);
      try {
        // A chunk, not the file. The endpoint pages on byte offsets, so a
        // 200 MB interchange is browsable without any single response - or any
        // single string in this tab's memory - being larger than this.
        const data = await getUploadSource(uploadedFileId, {
          offset,
          limit: CHUNK_CHARS
        });
        if (cancelled) return;
        setRawText(data.content || '');
        setFileSize(data.file_size_bytes || 0);
        setTruncated(Boolean(data.truncated));
        setVisible(RENDER_WINDOW);
        setError(
          data.content
            ? ''
            : 'Unable to load EDI source: the stored file is empty at this position.'
        );
      } catch (err) {
        if (!cancelled) {
          setRawText('');
          setError(`Unable to load EDI source. ${describeError(err)}`);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [uploadedFileId, offset]);

  const lines = useMemo(() => {
    if (!rawText) return [];
    const segments = rawText
      .replace(/\r\n/g, '\n')
      .split(/~|\n/)
      .map((seg) => seg.trim())
      .filter(Boolean);

    return segments.map((seg, idx) => {
      const parts = seg.split('*');
      return { lineNo: idx + 1, raw: `${seg}~`, tag: parts[0], elements: parts.slice(1) };
    });
  }, [rawText]);

  const filteredLines = useMemo(() => {
    if (!searchTerm.trim()) return lines;
    const term = searchTerm.toLowerCase();
    return lines.filter((l) => l.raw.toLowerCase().includes(term));
  }, [lines, searchTerm]);

  // Only this slice reaches the DOM. "Show more" extends it; changing page
  // resets it.
  const shownLines = useMemo(
    () => filteredLines.slice(0, visible),
    [filteredLines, visible]
  );

  const hasMoreInChunk = filteredLines.length > shownLines.length;
  const hasNextPage = truncated;
  const hasPrevPage = offset > 0;

  const handleCopy = async () => {
    if (!rawText) return;
    try {
      await navigator.clipboard.writeText(rawText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error(e);
    }
  };

  /**
   * Downloads the complete stored file, not the excerpt on screen.
   *
   * This used to save the `rawText` the viewer was holding, which is capped —
   * so on a large interchange the download was the first slice of the file
   * under the full file's name, with nothing anywhere saying so.
   */
  const handleDownload = async () => {
    try {
      await downloadEdiSource(uploadedFileId, file?.fileName || 'edi_834_file.x12');
    } catch (err) {
      setError(`Unable to download the EDI source. ${describeError(err)}`);
    }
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
        background: '#0F172A',
        color: '#E2E8F0',
        width: 'min(980px, 95vw)',
        maxHeight: '90vh',
        borderRadius: '8px',
        border: '1px solid #334155',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}>
        {/* Header */}
        <div style={{
          padding: '16px 20px',
          background: '#1E293B',
          borderBottom: '1px solid #334155',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              background: '#3B82F6',
              color: '#fff',
              padding: '4px 8px',
              borderRadius: '4px',
              fontSize: '11px',
              fontWeight: 700,
              letterSpacing: '0.05em'
            }}>
              EDI 834
            </div>
            <div>
              <div style={{ fontSize: '15px', fontWeight: 600, color: '#F8FAFC' }}>
                {file?.fileName || 'EDI 834 File'}
              </div>
              <div style={{ fontSize: '11.5px', color: '#94A3B8', marginTop: '2px' }}>
                {loading
                  ? 'Loading source…'
                  : error
                    ? 'Source unavailable'
                    : `${lines.length} Segments${truncated ? ' shown (excerpt — download for the whole file)' : ''} · ANSI ASC X12N 834 (005010X220A1)`}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              onClick={handleCopy}
              disabled={!rawText}
              style={{
                background: copied ? '#059669' : '#334155',
                color: '#fff',
                border: 'none',
                padding: '6px 12px',
                borderRadius: '4px',
                fontSize: '12px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                transition: 'all 0.15s'
              }}
            >
              {copied ? '✓ Copied' : 'Copy page'}
            </button>
            <button
              onClick={handleDownload}
              disabled={!uploadedFileId}
              style={{
                background: uploadedFileId ? '#2563EB' : '#475569',
                color: '#fff',
                border: 'none',
                padding: '6px 14px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: 500,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              <span>Download EDI</span>
            </button>
            <button
              onClick={onClose}
              style={{
                background: 'transparent',
                color: '#94A3B8',
                border: 'none',
                padding: '6px 10px',
                borderRadius: '4px',
                fontSize: '18px',
                cursor: 'pointer',
                lineHeight: 1
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div style={{
          padding: '10px 20px',
          background: '#141E30',
          borderBottom: '1px solid #1E293B',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <span style={{ fontSize: '12px', color: '#64748B', fontFamily: 'monospace' }}>FILTER:</span>
          <input
            type="text"
            placeholder="Search segments (e.g., NM1, INS, DMG, SSN, Name)..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              flex: 1,
              background: '#0F172A',
              border: '1px solid #334155',
              borderRadius: '4px',
              padding: '6px 12px',
              fontSize: '12.5px',
              color: '#F1F5F9',
              outline: 'none',
              fontFamily: 'ui-monospace, monospace'
            }}
          />
          {searchTerm && (
            <span style={{ fontSize: '11px', color: '#94A3B8' }}>
              Showing {filteredLines.length} of {lines.length}
            </span>
          )}
        </div>

        {/* Content Viewer */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: '14px 20px',
          fontFamily: 'ui-monospace, SFMono-Regular, "Cascadia Mono", Menlo, monospace',
          fontSize: '12.5px',
          lineHeight: '1.7',
          background: '#0B1120'
        }}>
          {filteredLines.length === 0 && (
            <div style={{ padding: '30px 6px', color: error ? '#FCA5A5' : '#64748B', textAlign: 'center' }}>
              {loading ? 'Loading EDI source…' : error || 'No segments matched the filter.'}
            </div>
          )}
          {shownLines.map((item) => {
            const isLoopHeader = ['ISA', 'GS', 'ST', 'BGN', 'SE', 'GE', 'IEA'].includes(item.tag);
            const isMemberHeader = item.tag === 'INS';
            const isName = item.tag === 'NM1';

            return (
              <div
                key={item.lineNo}
                style={{
                  display: 'flex',
                  gap: '16px',
                  padding: '2px 6px',
                  borderRadius: '3px',
                  background: isMemberHeader ? 'rgba(59, 130, 246, 0.08)' : 'transparent',
                  borderLeft: isMemberHeader ? '2px solid #3B82F6' : '2px solid transparent'
                }}
              >
                <span style={{
                  color: '#475569',
                  width: '36px',
                  textAlign: 'right',
                  userSelect: 'none',
                  flexShrink: 0
                }}>
                  {item.lineNo}
                </span>

                <div style={{ wordBreak: 'break-all', flex: 1 }}>
                  <span style={{
                    fontWeight: 700,
                    color: isLoopHeader ? '#F59E0B' : isMemberHeader ? '#60A5FA' : isName ? '#34D399' : '#A78BFA'
                  }}>
                    {item.tag}
                  </span>
                  {item.elements.map((el, elIdx) => (
                    <React.Fragment key={elIdx}>
                      <span style={{ color: '#475569' }}>*</span>
                      <span style={{ color: elIdx % 2 === 0 ? '#E2E8F0' : '#93C5FD' }}>{el}</span>
                    </React.Fragment>
                  ))}
                  <span style={{ color: '#F43F5E', fontWeight: 'bold' }}>~</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div style={{
          padding: '10px 20px',
          background: '#1E293B',
          borderTop: '1px solid #334155',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '11.5px',
          color: '#94A3B8'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span>Delimiters: Element (*) | Segment (~) | Sub-element (&gt;)</span>
            {hasMoreInChunk && (
              <button
                onClick={() => setVisible((n) => n + RENDER_WINDOW)}
                style={{
                  background: '#334155', color: '#F8FAFC', border: 'none',
                  padding: '4px 10px', borderRadius: '3px', cursor: 'pointer', fontSize: '11.5px'
                }}
              >
                Show {Math.min(RENDER_WINDOW, filteredLines.length - shownLines.length)} more
              </button>
            )}
            {(hasPrevPage || hasNextPage) && (
              <span style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                <button
                  disabled={!hasPrevPage || loading}
                  onClick={() => setOffset((o) => Math.max(0, o - CHUNK_CHARS))}
                  style={{
                    background: hasPrevPage ? '#334155' : '#1E293B',
                    color: hasPrevPage ? '#F8FAFC' : '#64748B',
                    border: 'none', padding: '4px 10px', borderRadius: '3px',
                    cursor: hasPrevPage ? 'pointer' : 'default', fontSize: '11.5px'
                  }}
                >
                  Previous
                </button>
                <span style={{ fontSize: '11px' }}>
                  bytes {offset.toLocaleString()}
                  {fileSize ? ` of ${fileSize.toLocaleString()}` : ''}
                </span>
                <button
                  disabled={!hasNextPage || loading}
                  onClick={() => setOffset((o) => o + CHUNK_CHARS)}
                  style={{
                    background: hasNextPage ? '#334155' : '#1E293B',
                    color: hasNextPage ? '#F8FAFC' : '#64748B',
                    border: 'none', padding: '4px 10px', borderRadius: '3px',
                    cursor: hasNextPage ? 'pointer' : 'default', fontSize: '11.5px'
                  }}
                >
                  Next
                </button>
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            style={{
              background: '#334155',
              color: '#F8FAFC',
              border: 'none',
              padding: '5px 14px',
              borderRadius: '3px',
              cursor: 'pointer',
              fontSize: '12px'
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
