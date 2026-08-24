import React, { useState, useMemo } from 'react';
import { downloadTextFile } from '../../utils/ediParser';

export default function EdiViewerModal({ file, onClose }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [copied, setCopied] = useState(false);

  const rawText = useMemo(() => {
    if (file?.rawContent) return file.rawContent;
    // Fallback sample content if uploaded via mock
    return `ISA*00*          *00*          *ZZ*SENDER01       *ZZ*RECEIVER01     *260824*1400*U*00501*000000001*0*P*>~
GS*BE*SENDER01*RECEIVER01*20260824*1400*1*X*005010X220A1~
ST*834*0001*005010X220A1~
BGN*00*000000123*20260824*1400****2~
DTP*007*D8*20260824~
QTY*TO*5~
N1*P5*ABC HEALTH PLAN*FI*123456789~
N1*IN*CARRIER ONE*FI*987654321~
INS*Y*18*021*28*A*E**FT~
REF*0F*400112233~
REF*1L*GRP-4410~
DTP*348*D8*20230101~
NM1*IL*1*WHITFIELD*MARCUS*A***34*A100001~
PER*IP*HR CONTACT*TE*9375550118*EM*MWHITFIELD@EXAMPLE.COM~
N3*1420 FAIRGROUND RD~
N4*SPRINGBORO*OH*45066~
DMG*D8*19790412*M~
HD*021**HLT*PPO-STD*ACTIVE-FT~
DTP*348*D8*20230101~
INS*N*01*021*28*A~
REF*0F*400112244~
REF*1L*GRP-4410~
DTP*348*D8*20230101~
NM1*IL*1*WHITFIELD*RENATA*E***34*A100001-01~
N3*1420 FAIRGROUND RD~
N4*SPRINGBORO*OH*45066~
DMG*D8*19810930*F~
HD*021**HLT*PPO-STD*ACTIVE-FT~
DTP*348*D8*20230101~
INS*N*19*024*28*A~
REF*0F*400112255~
REF*1L*GRP-4410~
DTP*349*D8*20260803~
NM1*IL*1*WHITFIELD*IRIS****34*A100001-02~
DMG*D8*20060214*F~
HD*024**HLT*PPO-STD~
DTP*349*D8*20260803~
SE*34*0001~
GE*1*1~
IEA*1*000000001~`;
  }, [file]);

  const lines = useMemo(() => {
    // Format segments nicely by splitting delimiters
    const segments = rawText
      .replace(/\r\n/g, '\n')
      .split(/~|\n/)
      .map(s => s.trim())
      .filter(Boolean);

    return segments.map((seg, idx) => {
      const parts = seg.split('*');
      const tag = parts[0];
      const elements = parts.slice(1);
      return { lineNo: idx + 1, raw: seg + '~', tag, elements };
    });
  }, [rawText]);

  const filteredLines = useMemo(() => {
    if (!searchTerm.trim()) return lines;
    const term = searchTerm.toLowerCase();
    return lines.filter(l => l.raw.toLowerCase().includes(term));
  }, [lines, searchTerm]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error(e);
    }
  };

  const handleDownload = () => {
    downloadTextFile(rawText, file?.fileName || 'edi_834_file.x12');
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
                {lines.length} Segments · Format: ANSI ASC X12N 834 (005010X220A1)
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              onClick={handleCopy}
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
              {copied ? '✓ Copied' : 'Copy All'}
            </button>
            <button
              onClick={handleDownload}
              style={{
                background: '#2563EB',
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
          {filteredLines.map((item) => {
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
          <div>Delimiters: Element (*) | Segment (~) | Sub-element (&gt;)</div>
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
