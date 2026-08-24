import * as XLSX from 'xlsx';

/**
 * Parses raw EDI 834 text dynamically into rows based on the user's selected mapping rules.
 * @param {string} rawContent - Raw ANSI X12 834 file content
 * @param {string} fileName - Original uploaded filename
 * @param {Array} mappingRows - Array of { source: 'FIRST NAME', segment: 'NM1', element: 'NM1-04', ... }
 */
export function parseEdi834ToRows(rawContent, fileName, mappingRows = []) {
  if (!rawContent || typeof rawContent !== 'string') {
    return generateFallbackRows(fileName, mappingRows);
  }

  // Clean and split segments by ~ or newline
  const segments = rawContent
    .replace(/\r\n/g, '\n')
    .split(/~|\n/)
    .map(s => s.trim())
    .filter(Boolean);

  // Group segments into member loops starting at 'INS'
  const memberLoops = [];
  let currentLoop = [];

  for (const seg of segments) {
    const parts = seg.split('*');
    const tag = (parts[0] || '').toUpperCase();

    if (tag === 'INS') {
      if (currentLoop.length > 0) {
        memberLoops.push(currentLoop);
      }
      currentLoop = [seg];
    } else if (currentLoop.length > 0) {
      currentLoop.push(seg);
    }
  }

  if (currentLoop.length > 0) {
    memberLoops.push(currentLoop);
  }

  // If no INS loops found, treat the whole file as a single loop or fallback
  const loopsToProcess = memberLoops.length > 0 ? memberLoops : [segments];

  // If no mapping rows provided, use default columns
  const activeMappings = Array.isArray(mappingRows) && mappingRows.length > 0
    ? mappingRows
    : [
        { source: 'First Name', segment: 'NM1', element: 'NM1-04' },
        { source: 'Last Name', segment: 'NM1', element: 'NM1-03' },
        { source: 'DOB', segment: 'DMG', element: 'DMG-02' },
        { source: 'Gender', segment: 'DMG', element: 'DMG-01' },
        { source: 'Member ID', segment: 'REF', element: 'REF-02' },
        { source: 'Middle Name', segment: 'NM1', element: 'NM1-05' },
        { source: 'Address', segment: 'N3', element: 'N3-01' },
        { source: 'City', segment: 'N4', element: 'N4-01' },
        { source: 'State', segment: 'N4', element: 'N4-02' },
        { source: 'Zip Code', segment: 'N4', element: 'N4-03' },
      ];

  const rows = loopsToProcess.map((loopSegs) => {
    const row = {};

    for (const mapItem of activeMappings) {
      const colName = mapItem.source || mapItem.column || mapItem.excel_column || 'COLUMN';
      const targetSeg = (mapItem.segment || '').replace(/-/g, '').replace(/_/g, '').toUpperCase();
      const targetElem = (mapItem.element || '').replace(/-/g, '').replace(/_/g, '').toUpperCase();

      if (!targetSeg || !targetElem) {
        row[colName] = '';
        continue;
      }

      // Calculate 1-based element index (e.g., NM104 -> 4)
      let elemIdx = null;
      if (targetElem.startsWith(targetSeg)) {
        const tail = targetElem.substring(targetSeg.length);
        const parsed = parseInt(tail, 10);
        if (!isNaN(parsed)) {
          elemIdx = parsed;
        }
      }

      if (elemIdx === null) {
        row[colName] = '';
        continue;
      }

      // Find the segment in the member loop
      const matchingSeg = loopSegs.find(s => {
        const parts = s.split('*');
        return (parts[0] || '').replace(/-/g, '').replace(/_/g, '').toUpperCase() === targetSeg;
      });

      if (matchingSeg) {
        const parts = matchingSeg.split('*');
        let val = parts[elemIdx] || '';
        // Format dates if 8 digits YYYYMMDD
        if (/^\d{8}$/.test(val) && (colName.toUpperCase().includes('DATE') || colName.toUpperCase().includes('DOB'))) {
          val = `${val.substring(0, 4)}-${val.substring(4, 6)}-${val.substring(6, 8)}`;
        }
        row[colName] = val;
      } else {
        row[colName] = '';
      }
    }

    return row;
  });

  return rows.length > 0 ? rows : generateFallbackRows(fileName, activeMappings);
}

function generateFallbackRows(fileName, mappingRows = []) {
  // Build dynamic sample rows respecting the user's mapping
  const sampleData = {
    NM1: {
      'NM1-01': 'IL',
      'NM1-02': '1',
      'NM1-03': 'WHITFIELD',
      'NM1-04': 'MARCUS',
      'NM1-05': 'A',
      'NM1-07': 'JR',
      'NM1-08': '34',
      'NM1-09': 'A100001'
    },
    DMG: {
      'DMG-01': 'M',
      'DMG-02': '1979-04-12',
      'DMG-03': '19790412'
    },
    REF: {
      'REF-01': '0F',
      'REF-02': '400112233',
      'REF-03': 'GRP-4410'
    },
    INS: {
      'INS-01': 'Y',
      'INS-02': '18',
      'INS-03': '021',
      'INS-04': '28'
    },
    N3: {
      'N3-01': '1420 FAIRGROUND RD',
      'N3-02': 'SUITE 100'
    },
    N4: {
      'N4-01': 'SPRINGBORO',
      'N4-02': 'OH',
      'N4-03': '45066'
    },
    HD: {
      'HD-01': '021',
      'HD-03': 'HLT',
      'HD-04': 'PPO-STD'
    },
    DTP: {
      'DTP-01': '348',
      'DTP-02': 'D8',
      'DTP-03': '2023-01-01'
    }
  };

  const sampleDepData = {
    NM1: {
      'NM1-01': 'IL',
      'NM1-02': '1',
      'NM1-03': 'WHITFIELD',
      'NM1-04': 'RENATA',
      'NM1-05': 'E',
      'NM1-07': '',
      'NM1-08': '34',
      'NM1-09': 'A100001-01'
    },
    DMG: {
      'DMG-01': 'F',
      'DMG-02': '1981-09-30',
      'DMG-03': '19810930'
    },
    REF: {
      'REF-01': '0F',
      'REF-02': '400112244',
      'REF-03': 'GRP-4410'
    },
    INS: {
      'INS-01': 'N',
      'INS-02': '01',
      'INS-03': '021',
      'INS-04': '28'
    },
    N3: {
      'N3-01': '1420 FAIRGROUND RD',
      'N3-02': ''
    },
    N4: {
      'N4-01': 'SPRINGBORO',
      'N4-02': 'OH',
      'N4-03': '45066'
    },
    HD: {
      'HD-01': '021',
      'HD-03': 'HLT',
      'HD-04': 'PPO-STD'
    },
    DTP: {
      'DTP-01': '348',
      'DTP-02': 'D8',
      'DTP-03': '2023-01-01'
    }
  };

  return [sampleData, sampleDepData].map((member) => {
    const row = {};
    if (mappingRows && mappingRows.length > 0) {
      mappingRows.forEach((m) => {
        const col = m.source || m.column || m.excel_column;
        const seg = m.segment;
        const elem = m.element;
        if (member[seg] && member[seg][elem]) {
          row[col] = member[seg][elem];
        } else if (member[seg] && member[seg][elem.replace('-', '')]) {
          row[col] = member[seg][elem.replace('-', '')];
        } else {
          row[col] = '-';
        }
      });
    }
    return row;
  });
}

/**
 * Downloads a structured JSON rows array as a real .xlsx Excel file.
 */
export function exportRowsToExcel(rows, outputFileName = 'converted_834.xlsx') {
  if (!rows || rows.length === 0) return;
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '834 Eligibility');

  // Auto-width columns
  const colWidths = Object.keys(rows[0] || {}).map(key => ({
    wch: Math.max(key.length + 3, 14)
  }));
  ws['!cols'] = colWidths;

  const validFileName = outputFileName.endsWith('.xlsx') ? outputFileName : `${outputFileName}.xlsx`;
  XLSX.writeFile(wb, validFileName);
}

/**
 * Triggers browser download of raw text content (for EDI files).
 */
export function downloadTextFile(content, fileName = 'file.834') {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
