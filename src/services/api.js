import axios from 'axios';

/**
 * API layer.
 *
 * Two rules this file now follows that it previously did not.
 *
 * First, nothing here invents a successful result. Every fallback that turned a
 * backend failure into plausible-looking data has been removed: a failed
 * validation call is a validation error, not a pass; a failed history call is an
 * error the Archive screen renders, not two fake filenames that look like
 * database rows. Fabricated success on a PHI system is worse than an outage,
 * because the user acts on it.
 *
 * Second, the browser is not a conversion engine. It uploads, it configures
 * mappings, it displays what Django produced and it downloads the file Django
 * generated. There is exactly one implementation of 834 interpretation in this
 * project and it is not in JavaScript.
 */

const CLIENT_STORAGE_KEY = 'selectedClientId';

export const getSelectedClientId = () => {
  try {
    return localStorage.getItem(CLIENT_STORAGE_KEY) || '';
  } catch {
    return '';
  }
};

export const setSelectedClientId = (clientId) => {
  try {
    if (clientId === null || clientId === undefined || clientId === '') {
      localStorage.removeItem(CLIENT_STORAGE_KEY);
    } else {
      localStorage.setItem(CLIENT_STORAGE_KEY, String(clientId));
    }
  } catch {
    // A browser with storage disabled falls back to the server-side default.
  }
};

/**
 * The selected client travels as a header on every request. It is a hint, not
 * an authorisation: the backend checks it against the user's memberships and
 * refuses one they do not hold, so a tampered value gains nothing.
 */
const attachClient = (instance) => {
  instance.interceptors.request.use((config) => {
    const clientId = getSelectedClientId();
    if (clientId) {
      config.headers = config.headers || {};
      config.headers['X-Client-Id'] = clientId;
    }
    return config;
  });
  return instance;
};

export const api = attachClient(
  axios.create({
    baseURL: '/api/edi',
    withCredentials: true,
    xsrfCookieName: 'csrftoken',
    xsrfHeaderName: 'X-CSRFToken',
    headers: { 'Content-Type': 'application/json' }
  })
);

const rawApi = attachClient(
  axios.create({
    withCredentials: true,
    xsrfCookieName: 'csrftoken',
    xsrfHeaderName: 'X-CSRFToken'
  })
);

/** Readable message out of a DRF error body, for the UI to show as-is. */
export const describeError = (err) => {
  const data = err?.response?.data;
  if (!data) {
    return err?.message || 'The server could not be reached.';
  }
  if (typeof data === 'string') return data;
  if (data.detail) return data.detail;
  if (Array.isArray(data.errors) && data.errors.length) return data.errors.join(' ');
  if (Array.isArray(data)) return data.join(' ');
  const firstKey = Object.keys(data)[0];
  if (firstKey) {
    const value = data[firstKey];
    return Array.isArray(value) ? `${firstKey}: ${value[0]}` : `${firstKey}: ${value}`;
  }
  return err?.message || 'Request failed.';
};

/* -------------------------------------------------------------------------
 * Element code format
 *
 * The dropdowns read NM1-03 because that is how an implementation guide prints
 * it. The backend resolver needs NM103, because it strips the segment id and
 * parses the rest as a position — given NM1-03 it parsed "-03", failed, and
 * returned an empty string for that column on every row, silently. Display
 * stays hyphenated; everything crossing the wire is canonical.
 * ---------------------------------------------------------------------- */

export const toCanonicalSegment = (segment) =>
  String(segment || '').replace(/[\s\-_.]/g, '').toUpperCase();

export const toCanonicalElement = (element, segment = '') => {
  const seg = toCanonicalSegment(segment);
  const raw = String(element || '').replace(/[\s\-_.]/g, '').toUpperCase();
  if (!raw) return '';

  if (/^\d+$/.test(raw)) {
    return seg ? `${seg}${String(parseInt(raw, 10)).padStart(2, '0')}` : raw;
  }
  if (seg && raw.startsWith(seg)) {
    const tail = raw.slice(seg.length);
    return /^\d+$/.test(tail) ? `${seg}${String(parseInt(tail, 10)).padStart(2, '0')}` : raw;
  }
  const match = raw.match(/^([A-Z0-9]*?)(\d+)$/);
  if (match) {
    return `${match[1]}${String(parseInt(match[2], 10)).padStart(2, '0')}`;
  }
  return raw;
};

/** Hyphenated form for display only, e.g. NM103 -> NM1-03. */
export const toDisplayElement = (element, segment = '') => {
  const seg = toCanonicalSegment(segment);
  const canonical = toCanonicalElement(element, seg);
  if (seg && canonical.startsWith(seg)) {
    return `${seg}-${canonical.slice(seg.length)}`;
  }
  return canonical;
};

/**
 * One mapping row from the UI into the shape the API takes.
 *
 * Every field survives the trip. The old version sent excel_column, segment and
 * element only, so qualifier_element, qualifier_value, occurrence and applies_to
 * were configured in the UI, displayed in the UI, and then dropped on the floor
 * — which is why REF02 returned whichever REF came first rather than the one
 * under REF01=0F.
 */
export const toMappingRule = (row, index) => {
  const segment = toCanonicalSegment(row.segment);
  const rule = {
    excel_column: row.source || row.column || row.excel_column,
    segment,
    element: toCanonicalElement(row.element, segment),
    applies_to: row.applies_to || 'BOTH',
    occurrence: row.occurrence || 1,
    transform: row.transform || 'NONE'
  };

  if (row.qualifier_element && row.qualifier_value) {
    rule.qualifier_element = toCanonicalElement(row.qualifier_element, segment);
    rule.qualifier_value = row.qualifier_value;
  }
  if (typeof index === 'number') {
    rule.column_order = index + 1;
  }
  if (row.default_value) rule.default_value = row.default_value;
  if (row.is_required) rule.is_required = true;
  return rule;
};

/** Only rows the user actually mapped become rules; the rest stay as headers. */
const mappedRows = (rows) => (Array.isArray(rows) ? rows : []).filter((r) => r.segment && r.element);

/** The complete column layout, mapped or not. See the note in convert834File. */
export const columnsFrom = (rows) =>
  (Array.isArray(rows) ? rows : []).map((r) => r.source || r.column || r.excel_column).filter(Boolean);

/* ---------------------------------------------------------------------- */

export const upload834File = async (file) => {
  const formData = new FormData();
  formData.append('file', file);

  const res = await rawApi.post('/api/edi/upload/', formData);
  return {
    data: {
      id: res.data.uploaded_file_id || res.data.id,
      fileName: file.name,
      status: res.data.status || 'PENDING',
      isValid: res.data.is_valid === true,
      records: res.data.member_loop_count || 0,
      filePath: res.data.file_path,
      fileDate: res.data.file_date,
      isFullFile: res.data.is_full_file,
      duplicate: Boolean(res.data.duplicate),
      retried: Boolean(res.data.retried),
      errors: res.data.errors || [],
      warnings: res.data.warnings || [],
      membersSynced: res.data.members_synced || 0,
      sourceUrl: `/api/edi/uploads/${res.data.uploaded_file_id}/content/`
    }
  };
};

/**
 * Restore the file list after a browser refresh.
 *
 * The uploads were only ever in React state, so refreshing the page emptied a
 * table whose rows were in the database the whole time.
 */
export const getUploadedFiles = async () => {
  const res = await api.get('/uploads/');
  return (Array.isArray(res.data) ? res.data : []).map((item) => {
    // Derive the correct UI status from backend data:
    // - If a workbook was already generated → CONVERTED
    // - If the file was parsed successfully and no workbook yet → keep PARSED 
    //   (user needs to Validate then Convert)
    let uiStatus = item.status;
    if (item.generated_file_id && item.status === 'PARSED') {
      uiStatus = 'CONVERTED';
    }

    return {
      id: item.id,
      fileName: item.fileName || item.original_filename,
      status: uiStatus,
      isValid: item.is_valid,
      records: item.records || 0,
      fileDate: item.file_date,
      filePath: item.file_path,
      isFullFile: item.is_full_file,
      errorMessage: item.error_message,
      generatedFileId: item.generated_file_id,
      generatedFileName: item.generated_filename,
      downloadUrl: item.download_url,
      sourceUrl: item.source_url
    };
  });
};

/** The stored 834 itself. No sample content, ever. */
export const getUploadSource = async (uploadedFileId) => {
  const res = await api.get(`/uploads/${uploadedFileId}/content/`);
  return res.data;
};

/**
 * Validation, failing closed.
 *
 * The old implementation caught every error and returned VALIDATED. A 500, a
 * 403, an offline backend and a timeout all reported the file as valid, and the
 * user then converted it. Transport failure is not evidence of validity, so it
 * is now its own state and conversion stays blocked in it.
 */
export const validate834File = async (fileId) => {
  try {
    const res = await api.post('/validate/', {
      uploaded_file_id: typeof fileId === 'number' ? fileId : parseInt(fileId, 10) || null
    });
    const valid = res.data.is_valid === true;
    return {
      data: {
        id: fileId,
        status: valid ? 'VALIDATED' : 'QUARANTINED',
        isValid: valid,
        errors: res.data.errors || [],
        warnings: res.data.warnings || [],
        memberLoopCount: res.data.member_loop_count
      }
    };
  } catch (err) {
    return {
      data: {
        id: fileId,
        status: 'VALIDATION_ERROR',
        isValid: false,
        errors: [describeError(err)]
      }
    };
  }
};

/**
 * The segment and element dictionary behind the dropdowns.
 *
 * DMG was wrong here and in the defaults. A DMG segment reads
 * DMG*D8*19790412*M~ — DMG01 is the date format qualifier, DMG02 the date of
 * birth, DMG03 the gender. The UI had DMG01 as gender and DMG03 as the date of
 * birth, so a file mapped through it put "D8" in the DOB column and the birth
 * date in the gender column.
 */
export const get834Segments = async () => ({
  data: {
    segments: {
      INS: [
        { id: 'INS-01', name: 'Member Indicator (Y subscriber / N dependent)' },
        { id: 'INS-02', name: 'Individual Relationship Code' },
        { id: 'INS-03', name: 'Maintenance Type Code' },
        { id: 'INS-04', name: 'Maintenance Reason Code' },
        { id: 'INS-05', name: 'Benefit Status Code' },
        { id: 'INS-08', name: 'Employment Status Code' },
        { id: 'INS-09', name: 'Student Status Code' }
      ],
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
      DTP: [
        { id: 'DTP-01', name: 'Date/Time Qualifier' },
        { id: 'DTP-02', name: 'Date Time Period Format Qualifier' },
        { id: 'DTP-03', name: 'Date Time Period' }
      ],
      HD: [
        { id: 'HD-01', name: 'Maintenance Type Code' },
        { id: 'HD-03', name: 'Insurance Line Code' },
        { id: 'HD-04', name: 'Plan Coverage Description' },
        { id: 'HD-05', name: 'Coverage Level Code' }
      ],
      N3: [
        { id: 'N3-01', name: 'Address Line 1' },
        { id: 'N3-02', name: 'Address Line 2' }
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
    }
  }
});

export const saveMapping = async (mappingRows) => {
  const rules = Array.isArray(mappingRows)
    ? mappedRows(mappingRows).map((row) => toMappingRule(row, columnsFrom(mappingRows).indexOf(row.source || row.column || row.excel_column)))
    : Object.entries(mappingRows || {}).map(([col, val], i) => toMappingRule({ ...val, source: col }, i));

  const res = await api.post('/mappings/', rules);
  return {
    data: {
      success: true,
      message: 'Mapping saved',
      templateId: res.data.template_id,
      version: res.data.version,
      mappings: res.data.mappings
    }
  };
};

/**
 * Convert on the server.
 *
 * columns and mappings are sent separately and deliberately. The workbook
 * schema is the full column layout the user sees; the mapping rules are only
 * the columns wired to an 834 element. Filtering the two together is what made
 * an intentionally unmapped column such as LOCAL or CLASS disappear from the
 * output instead of appearing empty.
 */
export const convert834File = async (fileId, mappingRows = []) => {
  const numericId = typeof fileId === 'number' ? fileId : parseInt(fileId, 10) || null;
  const columns = columnsFrom(mappingRows);
  const rules = mappedRows(mappingRows).map((row) =>
    toMappingRule(row, columns.indexOf(row.source || row.column || row.excel_column))
  );

  const res = await api.post('/convert/', {
    uploaded_file_id: numericId,
    columns,
    mappings: rules.length > 0 ? rules : undefined
  });

  return {
    data: {
      success: true,
      message: 'Conversion successful',
      downloadUrl: res.data.download_url,
      previewUrl: res.data.preview_url,
      generatedFileId: res.data.generated_file_id,
      conversionId: res.data.conversion_id,
      generatedFileName: res.data.file,
      rowsGenerated: res.data.rows_generated,
      warnings: res.data.warnings || []
    }
  };
};

/** The rows of the workbook the server generated, read back from the file. */
export const getGeneratedPreview = async (generatedFileId, limit = 100) => {
  const res = await api.get(`/download/${generatedFileId}/preview/`, { params: { limit } });
  return res.data;
};

/**
 * Conversion history. Throws on failure so the Archive screen can say so.
 *
 * This used to return two hard-coded rows with realistic 834 filenames whenever
 * the call failed, which is the most dangerous fallback in the codebase: the
 * user cannot tell a fabricated archive entry from a real one, and an archive
 * is the thing people trust precisely because they believe it came from the
 * database.
 */
export const getArchiveHistory = async () => {
  const res = await api.get('/history/');
  const items = Array.isArray(res.data) ? res.data : [];
  return {
    data: items.map((item) => ({
      id: String(item.id),
      fileName: item.source_file,
      generatedFileName: item.generated_file,
      generatedFileId: item.generated_file_id,
      uploadDate: item.file_date ? String(item.file_date) : '',
      conversionDate: item.created_at ? new Date(item.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '',
      status: item.status === 'SUCCESS' ? 'COMPLETED' : item.status,
      rowsWritten: item.rows_written,
      mappingVersion: item.mapping_version,
      errorMessage: item.error_message,
      downloadUrl: item.download_url,
      previewUrl: item.preview_url
    }))
  };
};

/**
 * Download a server-generated artefact. The URL comes from the API, never from
 * a filename the browser assembled, so what arrives is the stored workbook.
 */
export const downloadFile = async (url, fileName) => {
  if (!url) {
    throw new Error('This conversion has no generated file to download.');
  }
  const res = await rawApi.get(url, { responseType: 'blob' });

  const disposition = res.headers?.['content-disposition'] || '';
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  const resolvedName = fileName || (match ? decodeURIComponent(match[1]) : 'download.xlsx');

  const blobUrl = window.URL.createObjectURL(new Blob([res.data]));
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = resolvedName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(blobUrl);
};

/* -------------------------------------------------------------------------
 * Admin Info section — /api/members rather than /api/edi.
 * ---------------------------------------------------------------------- */

export const membersApi = attachClient(
  axios.create({
    baseURL: '/api/members',
    withCredentials: true,
    xsrfCookieName: 'csrftoken',
    xsrfHeaderName: 'X-CSRFToken',
    headers: { 'Content-Type': 'application/json' }
  })
);

export const searchMember = async (query) => {
  const res = await membersApi.get('/search/', { params: { q: query } });
  return res.data;
};

export const getFileDates = async () => {
  const res = await membersApi.get('/file-dates/');
  return Array.isArray(res.data) ? res.data : [];
};

export const getSsnOptions = async () => {
  const res = await membersApi.get('/ssn-options/');
  return Array.isArray(res.data) ? res.data : [];
};

export const getMemberRoster = async (params = {}) => {
  const query = {};
  Object.entries(params).forEach(([key, value]) => {
    if (value !== '' && value !== null && value !== undefined && value !== 'ALL') {
      query[key] = value;
    }
  });
  const res = await membersApi.get('/roster/', { params: query });
  return res.data;
};
