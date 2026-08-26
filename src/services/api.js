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

  // Upload stores the file and returns immediately. Validation, envelope
  // facts and the member sync run behind the Validate button, so none of the
  // fields that used to describe them appear here any more — is_valid is
  // null until validation has actually been run.
  const res = await rawApi.post('/api/edi/upload/', formData);
  return {
    data: {
      id: res.data.uploaded_file_id || res.data.id,
      fileName: file.name,
      status: res.data.status || 'UPLOADED',
      isValid: res.data.is_valid === true,
      filePath: res.data.file_path,
      fileSizeBytes: res.data.file_size_bytes,
      duplicate: Boolean(res.data.duplicate),
      retried: Boolean(res.data.retried),
      sourceUrl: `/api/edi/files/${res.data.uploaded_file_id}/preview/`,
      sourceDownloadUrl: `/api/edi/files/${res.data.uploaded_file_id}/download/`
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
  return (Array.isArray(res.data) ? res.data : []).map((item) => ({
    id: item.id,
    fileName: item.fileName || item.original_filename,
    status: item.status,
    isValid: item.is_valid,
    isConverted: item.is_converted,
    records: item.records || 0,
    fileDate: item.file_date,
    fileDateDisplay: item.file_date_display,
    uploadedAtDisplay: item.uploaded_at_display,
    // Issue 1: these three are why a refresh is no longer destructive. The
    // validation outcome, the conversion outcome and the route back to the
    // workbook all come off the row rather than out of React state.
    validatedAtDisplay: item.validated_at_display,
    convertedAtDisplay: item.converted_at_display,
    errors: item.errors || [],
    warnings: item.warnings || [],
    filePath: item.file_path,
    fileSizeBytes: item.file_size_bytes,
    isFullFile: item.is_full_file,
    errorMessage: item.error_message || item.conversion_error,
    generatedFileId: item.generated_file_id,
    generatedFileName: item.generated_filename,
    rowsGenerated: item.generated_row_count,
    downloadUrl: item.download_url,
    previewUrl: item.preview_url,
    sourceUrl: item.source_url,
    sourceDownloadUrl: item.source_download_url,
    generatedFileSizeBytes: item.generated_file_size_bytes,
    // The run currently in flight for this file, straight off the row. This is
    // what lets a refresh mid-validation reattach to the work and keep showing
    // progress, instead of presenting a file that looks frozen at VALIDATING.
    activeJob: item.active_job ? normaliseJob(item.active_job) : null,
    lastJob: item.last_job ? normaliseJob(item.last_job) : null,
    // True when the workbook on disk came from a different mapping than the one
    // now saved. Without it the only way to know whether a converted file
    // reflects the edit you just made was to remember.
    mappingStale: Boolean(item.mapping_stale),
    convertedMappingVersion: item.converted_mapping_version
  }));
};

/**
 * An excerpt of the stored 834, for the on-screen viewer. No sample content, ever.
 *
 * Part 8: this is the preview endpoint and it is allowed to truncate. Anything
 * that needs the whole file uses downloadEdiSource below, which streams. The
 * two used to be one endpoint that read four megabytes into a JSON string, so
 * "download" on a 60 MB interchange quietly produced a 4 MB file under the
 * right name.
 */
export const getUploadSource = async (uploadedFileId, params = {}) => {
  const res = await api.get(`/files/${uploadedFileId}/preview/`, { params });
  return res.data;
};

/** The complete stored 834, streamed from the server and saved to disk. */
export const downloadEdiSource = async (uploadedFileId, fileName) => {
  await downloadFile(`/api/edi/files/${uploadedFileId}/download/`, fileName);
};

/**
 * Start validation. Returns the job, not the answer.
 *
 * This used to be a request that waited for the whole of validation, including
 * the member sync. On a real interchange that is minutes, so the browser sat on
 * "Validating..." until something upstream cut the connection - and refreshing
 * the page then showed the file already VALIDATED, because the server had
 * finished the whole time and only the response was lost.
 *
 * The endpoint now returns 202 with a job. pollJob below watches it. Transport
 * failure is still not evidence of validity: a failed enqueue throws, and the
 * caller leaves the file where it was rather than marking it passed.
 */
export const validate834File = async (fileId) => {
  const res = await api.post('/validate/', {
    uploaded_file_id: typeof fileId === 'number' ? fileId : parseInt(fileId, 10) || null
  });
  return normaliseJob(res.data);
};

/**
 * Start a conversion. Returns the job, not the workbook.
 *
 * columns and mappings are sent separately and deliberately. The workbook
 * schema is the full column layout the user sees; the mapping rules are only
 * the columns wired to an 834 element. Filtering the two together is what made
 * an intentionally unmapped column such as LOCAL or CLASS disappear from the
 * output instead of appearing empty.
 */
export const convert834File = async (fileId, mappingRows = [], { force = false } = {}) => {
  const numericId = typeof fileId === 'number' ? fileId : parseInt(fileId, 10) || null;
  const columns = columnsFrom(mappingRows);
  const rules = mappedRows(mappingRows).map((row) =>
    toMappingRule(row, columns.indexOf(row.source || row.column || row.excel_column))
  );

  const res = await api.post('/convert/', {
    uploaded_file_id: numericId,
    columns,
    mappings: rules.length > 0 ? rules : undefined,
    force: force || undefined
  });
  return normaliseJob(res.data);
};

/** One job row from the API, in the casing the components use. */
export const normaliseJob = (data = {}) => ({
  jobId: data.job_id,
  kind: data.kind,
  state: data.state,
  progress: data.progress ?? 0,
  message: data.message || '',
  error: data.error || '',
  uploadedFileId: data.uploaded_file_id,
  result: data.result || {},
  isActive: Boolean(data.is_active),
  durationSeconds: data.duration_seconds
});

/** Every job this user still has in flight. What a freshly loaded page asks for. */
export const getActiveJobs = async () => {
  const res = await api.get('/jobs/', { params: { active: 1 } });
  return (Array.isArray(res.data) ? res.data : []).map(normaliseJob);
};

/** The specific jobs a screen is watching. */
export const getJobs = async (ids = []) => {
  const wanted = ids.filter((id) => id !== null && id !== undefined);
  if (wanted.length === 0) return [];
  const res = await api.get('/jobs/', { params: { ids: wanted.join(',') } });
  return (Array.isArray(res.data) ? res.data : []).map(normaliseJob);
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
/**
 * The segment and element dictionary behind the dropdowns.
 *
 * Issue 6.4: this used to be a literal in this file — nine segments, whichever
 * ones somebody had typed in — while the backend had a seeded, migrated
 * SegmentElement table with the whole 834 in it. The set of segments a user
 * could map was therefore decided by a front-end release rather than by the
 * implementation guide.
 *
 * It is fetched now. FALLBACK_SEGMENTS below is kept for one reason only: the
 * mapping screen must still render if the dictionary endpoint is unreachable,
 * and rendering an empty dropdown looks identical to rendering a correct one
 * that happens to have no matches.
 *
 * The DMG entries are worth a note. A DMG segment reads DMG*D8*19790412*M~ —
 * DMG01 is the date format qualifier, DMG02 the date of birth, DMG03 the
 * gender. This list had DMG01 as gender and DMG03 as the date of birth, so a
 * file mapped through it put the literal "D8" in the DOB column and a birth
 * date in the gender column.
 */
export const FALLBACK_SEGMENTS = {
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
};

export const get834Segments = async () => {
  try {
    const res = await api.get('/segments/');
    const segments = res.data?.segments;
    if (segments && Object.keys(segments).length > 0) {
      return { data: { segments, source: 'backend' } };
    }
  } catch {
    // Dictionary unreachable or empty. Fall through to the built-in list so
    // the mapping screen still works, and say which one is in use so a stale
    // dropdown is diagnosable rather than mysterious.
  }
  return { data: { segments: FALLBACK_SEGMENTS, source: 'fallback' } };
};

/**
 * The mapping rules already saved for this user, as UI rows.
 *
 * Issue 6.1: rules were written to MappingTemplate and MappingDetail, and then
 * the screen loaded DEFAULT_MAPPINGS on every mount, so a carefully configured
 * mapping was visibly discarded on refresh while sitting intact in the
 * database. The conversion then ran on whatever the screen was showing.
 */
export const getSavedMappings = async () => {
  const res = await api.get('/mappings/');
  const columns = Array.isArray(res.data?.columns) ? res.data.columns : [];
  return {
    templateId: res.data?.template_id ?? null,
    templateName: res.data?.template ?? null,
    version: res.data?.version ?? null,
    locked: Boolean(res.data?.locked),
    rows: columns.map((column) => ({
      source: column.excel_column,
      segment: toCanonicalSegment(column.segment),
      element: toDisplayElement(column.element, column.segment),
      qualifier_element: column.qualifier_element
        ? toDisplayElement(column.qualifier_element, column.segment)
        : '',
      qualifier_value: column.qualifier_value || '',
      occurrence: column.occurrence || 1,
      applies_to: column.applies_to || 'BOTH',
      transform: column.transform || 'NONE'
    }))
  };
};

/** The Information panel's numbers, from the database rather than the markup. */
export const getDashboardSummary = async () => {
  const res = await api.get('/dashboard/');
  return res.data || {};
};

export const saveMapping = async (mappingRows) => {
  const columns = Array.isArray(mappingRows) ? columnsFrom(mappingRows) : [];
  const rules = Array.isArray(mappingRows)
    ? mappedRows(mappingRows).map((row) => toMappingRule(row, columns.indexOf(row.source || row.column || row.excel_column)))
    : Object.entries(mappingRows || {}).map(([col, val], i) => toMappingRule({ ...val, source: col }, i));

  // columns and mappings travel separately. The grid has a fixed layout and
  // some of its columns are deliberately unmapped - LOCAL and CLASS are filled
  // in downstream by hand - so a rule list alone cannot express the layout. It
  // was sending only the rules that made an un-mapped column disappear off the
  // screen after the next save.
  const res = await api.post('/mappings/', { columns, mappings: rules });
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

/** The rows of the workbook the server generated, read back from the file. */
export const getGeneratedPreview = async (generatedFileId, limit = 100, offset = 0) => {
  const res = await api.get(`/download/${generatedFileId}/preview/`, {
    params: { limit, offset }
  });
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
      // MM-DD-YYYY, formatted once on the server. The toLocaleDateString call
      // that used to be here gave a different answer per browser locale.
      uploadDate: item.file_date_display || '',
      uploadDateIso: item.file_date ? String(item.file_date) : '',
      conversionDate: item.created_at_display || '',
      status: item.status === 'SUCCESS' ? 'COMPLETED' : item.status,
      rowsWritten: item.rows_written,
      mappingVersion: item.mapping_version,
      mappingSource: item.mapping_source,
      errorMessage: item.error_message,
      downloadUrl: item.download_url,
      previewUrl: item.preview_url
    }))
  };
};

/**
 * Download a server-generated artefact.
 *
 * This used to fetch the URL with responseType 'blob' and hand the blob to an
 * anchor. That works on a demo file and cannot work here: it buffers the entire
 * response in the tab's memory before a single byte reaches disk, so the 200 MB
 * upload limit the backend advertises would have taken the browser down, with
 * no progress indication on the way. It also meant a download could not be
 * resumed, paused or opened by the browser's own download manager.
 *
 * A plain navigation to the URL is better in every respect. The endpoints are
 * same-origin and session-authenticated, they already set Content-Disposition
 * and Content-Length, so the browser streams straight to disk with real
 * progress and the tab holds nothing. The hidden iframe is what keeps the SPA
 * mounted: window.location would navigate away from it, and a normal anchor
 * click can be intercepted by the router.
 */
export const downloadFile = async (url, fileName) => {
  if (!url) {
    throw new Error('This conversion has no generated file to download.');
  }

  // A HEAD first, so a 404 or a 403 surfaces as an error the screen can show
  // rather than as a browser page the user has to read and interpret.
  await rawApi.head(url).catch((err) => {
    if (err?.response?.status === 405) return null; // HEAD not allowed; proceed
    throw err;
  });

  const frame = document.createElement('iframe');
  frame.style.display = 'none';
  frame.src = url;
  document.body.appendChild(frame);

  // Long enough for the response headers to arrive and the browser to take
  // ownership of the transfer. Removing the frame after that does not cancel
  // an in-flight download.
  window.setTimeout(() => frame.remove(), 60_000);
  return fileName;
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

/* -------------------------------------------------------------------------
 * The change monitor.
 *
 * Every filter is a query parameter rather than something the browser applies
 * after the fact. A year of daily files on a mid-sized plan produces tens of
 * thousands of change rows, and fetching all of them so React can hide most of
 * them is how a screen that works in demo becomes unusable in month three.
 * ---------------------------------------------------------------------- */

export const getMemberChanges = async (params = {}) => {
  const query = {};
  Object.entries(params).forEach(([key, value]) => {
    if (value !== '' && value !== null && value !== undefined && value !== 'ALL') {
      query[key] = value;
    }
  });
  const res = await membersApi.get('/changes/', { params: query });
  return res.data;
};

export const getMemberChangeSummary = async () => {
  const res = await membersApi.get('/changes/summary/');
  return res.data;
};

export const acknowledgeChange = async (id, note = '', action = 'acknowledge') => {
  const res = await membersApi.post(`/changes/${id}/`, { note, action });
  return res.data;
};

export const acknowledgeChanges = async (ids, note = '') => {
  const res = await membersApi.post('/changes/acknowledge/', { ids, note });
  return res.data;
};

export const exportMemberChanges = async (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== '' && value !== null && value !== undefined && value !== 'ALL') {
      query.append(key, value);
    }
  });
  
  // Reuse downloadFile. We construct the full URL.
  // URLSearchParams handles the ? implicitly when stringified, but we need to prefix it.
  const queryString = query.toString();
  const url = `/api/members/changes/export/${queryString ? '?' + queryString : ''}`;
  return await downloadFile(url, 'Member_Changes_Export.xlsx');
};
