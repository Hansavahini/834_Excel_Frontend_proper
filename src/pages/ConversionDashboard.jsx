import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  FALLBACK_SEGMENTS,
  convert834File,
  describeError,
  downloadEdiSource,
  downloadFile,
  get834Segments,
  getActiveJobs,
  getJobs,
  getSavedMappings,
  getUploadedFiles,
  saveMapping,
  upload834File,
  validate834File
} from '../services/api';
import EdiViewerModal from '../components/conversion/EdiViewerModal';
import ExcelViewerModal from '../components/conversion/ExcelViewerModal';

// The built-in dictionary is shared with the API layer so there is exactly one
// copy of it. It is a fallback: the real list is fetched from the backend,
// which serves the seeded SegmentElement table rather than whatever somebody
// last typed into this file.
const DEFAULT_SEGMENTS = FALLBACK_SEGMENTS;

/**
 * The status vocabulary, matching files.models.ProcessingStatus.
 *
 * PENDING and PARSED are the legacy spellings of UPLOADED and VALIDATED. The
 * backend normalises them on the way out, so a row written before the rename
 * still drives the buttons correctly; they are listed here because a database
 * that predates this release is a normal thing to deploy against.
 */
const VALIDATABLE = ['UPLOADED', 'PENDING', 'PARSED', 'QUARANTINED', 'FAILED', 'VALIDATION_ERROR'];
const CONVERTIBLE = ['VALIDATED', 'PARSED', 'CONVERTED'];

const DEFAULT_MAPPINGS = [
  { source: 'SUB/DEP', segment: 'INS', element: 'INS-02' },
  { source: 'LAST NAME', segment: 'NM1', element: 'NM1-03', applies_to: 'SUB', qualifier_element: 'NM1-01', qualifier_value: 'IL' },
  { source: 'FIRST NAME', segment: 'NM1', element: 'NM1-04', applies_to: 'SUB', qualifier_element: 'NM1-01', qualifier_value: 'IL' },
  // Part 14. This row used to read REF-02 under REF-01=0F. REF*0F is the
  // *subscriber number*, not an SSN. On a subscriber loop it usually looks
  // correct, which is why the mistake survived; on a dependant loop it carries
  // the subscriber's value, so every child in a family came out holding their
  // father's number. NM108=34 is the qualifier that actually designates an SSN.
  { source: 'SSN', segment: 'NM1', element: 'NM1-09', applies_to: 'SUB', qualifier_element: 'NM1-08', qualifier_value: '34', transform: 'SSN' },
  { source: 'SEX', segment: 'DMG', element: 'DMG-03', applies_to: 'SUB' },
  { source: 'DOB', segment: 'DMG', element: 'DMG-02', applies_to: 'SUB', transform: 'DATE_MDY' },
  { source: 'DEP LAST NAME', segment: 'NM1', element: 'NM1-03', applies_to: 'DEP' },
  { source: 'DEP FIRST NAME', segment: 'NM1', element: 'NM1-04', applies_to: 'DEP' },
  { source: 'DEP SSN', segment: 'NM1', element: 'NM1-09', applies_to: 'DEP', qualifier_element: 'NM1-08', qualifier_value: '34', transform: 'SSN' },
  { source: 'DEP SEX', segment: 'DMG', element: 'DMG-03', applies_to: 'DEP' },
  { source: 'DEP DOB', segment: 'DMG', element: 'DMG-02', applies_to: 'DEP', transform: 'DATE_MDY' },
  { source: 'LOCAL', segment: '', element: '' },
  { source: 'CUSTODIAL PLAN', segment: 'HD', element: 'HD-04' },
  { source: 'CLASS', segment: '', element: '' },
  { source: 'EFF DATE', segment: 'DTP', element: 'DTP-03', qualifier_element: 'DTP-01', qualifier_value: '348', transform: 'DATE_MDY' },
  { source: 'ID', segment: 'REF', element: 'REF-02', applies_to: 'SUB', qualifier_element: 'REF-01', qualifier_value: '1L' },
  { source: 'ADDRESS 1', segment: 'N3', element: 'N3-01', applies_to: 'SUB' },
  { source: 'CITY', segment: 'N4', element: 'N4-01', applies_to: 'SUB' },
  { source: 'STATE', segment: 'N4', element: 'N4-02', applies_to: 'SUB' },
  { source: 'ADDRESS 2', segment: 'N3', element: 'N3-02', applies_to: 'SUB' },
  { source: 'ZIP', segment: 'N4', element: 'N4-03', applies_to: 'SUB' },
  { source: 'PHONE', segment: 'PER', element: 'PER-04', applies_to: 'SUB', qualifier_element: 'PER-03', qualifier_value: 'TE' },
  { source: 'STATUS', segment: 'INS', element: 'INS-01', applies_to: 'BOTH' },
  { source: 'EMAIL', segment: 'PER', element: 'PER-04', applies_to: 'SUB', qualifier_element: 'PER-03', qualifier_value: 'EM' },
  // MEMBER ID. This row previously read NM1-09 qualified only on NM1-01=IL,
  // and that qualifier does not do what it looks like it does. NM1-01 says
  // whose name this is; NM1-08 says what kind of identifier NM1-09 holds. So
  // matching on IL alone takes NM109 whatever it is — and for any sponsor that
  // identifies members by Social Security Number, NM108 is 34 and NM109 is the
  // SSN. The result was a MEMBER ID column full of nine plaintext digits,
  // sitting two columns away from the SSN column that had been carefully put
  // through the SSN transform to mask it, in a workbook that gets emailed.
  //
  // The qualifier is now MI, the carrier-assigned member identifier, which is
  // the only NM108 value that actually designates one. A sponsor that sends no
  // MI leaves this column empty, and empty is the correct answer: the
  // identifier does not exist in their file. The Members screen shows the
  // subscriber number in its place and labels it as such, which a spreadsheet
  // column cannot do.
  { source: 'MEMBER ID', segment: 'NM1', element: 'NM1-09', qualifier_element: 'NM1-08', qualifier_value: 'MI', transform: 'TEXT' },
  // The subscriber number, which is what most sponsors actually key on. It is
  // a family-level value — every member of a family carries the same one — so
  // it identifies the household, not the person.
  { source: 'SUBSCRIBER NO', segment: 'REF', element: 'REF-02', qualifier_element: 'REF-01', qualifier_value: '0F', transform: 'TEXT' },
  { source: 'CUSTODIAL', segment: 'NM1', element: 'NM1-03', qualifier_element: 'NM1-01', qualifier_value: 'S3' },
  { source: 'CUSTODIAL ZIP', segment: 'N4', element: 'N4-03' },
  { source: 'CUSTODIAL address2', segment: 'N3', element: 'N3-02' },
  { source: 'TERM DATE', segment: 'DTP', element: 'DTP-03', qualifier_element: 'DTP-01', qualifier_value: '349', transform: 'DATE_MDY' }
];

export default function ConversionDashboard() {
  const fileInputRef = useRef(null);
  const { user } = useAuth();
  const isAdmin = user?.isAdmin || user?.role === 'Platform Admin' || user?.username === 'admin';
  // Part 7: every load below keys on this. Switching plans has to re-fetch, not
  // re-render, or the previous client's files stay on screen under the new
  // client's name.
  const clientId = user?.clientId ?? null;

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

  // Mapping rows. Seeded from the defaults only until the saved template
  // arrives; see loadMappings below.
  const [mappingRows, setMappingRows] = useState(DEFAULT_MAPPINGS);
  const [mappingMeta, setMappingMeta] = useState(null);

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
      setUploadedFiles([]);
      setBanner({ tone: 'bad', text: `Unable to load your uploaded files. ${describeError(err)}` });
    } finally {
      setIsRestoring(false);
    }
  }, []);

  /**
   * Issue 6.1: load the mapping that was saved, not the built-in defaults.
   *
   * Rules were being written to MappingTemplate and MappingDetail and then
   * ignored: this screen mounted, set DEFAULT_MAPPINGS, and converted with
   * them. So a mapping an administrator had configured and saved was visibly
   * discarded on every refresh while sitting intact in the database, and the
   * workbook came out mapped the way the code shipped rather than the way the
   * client had asked.
   *
   * The defaults are now only a starting point for a user who has never saved
   * anything.
   */
  const loadMappings = useCallback(async () => {
    try {
      const saved = await getSavedMappings();
      // The TYPE column is retired from the layout. A template saved before
      // the retirement still carries it, so it is dropped on load rather than
      // waiting for every user to press Reset.
      const rows = saved.rows.filter((row) => (row.source || '').toUpperCase() !== 'TYPE');
      if (rows.length > 0) {
        setMappingRows(rows);
        setMappingMeta({
          templateId: saved.templateId,
          templateName: saved.templateName,
          version: saved.version,
          locked: saved.locked
        });
      } else {
        setMappingRows(DEFAULT_MAPPINGS);
        setMappingMeta(null);
      }
    } catch {
      // No saved template, or the endpoint is unreachable. The defaults are a
      // reasonable starting point and the user can save over them.
      setMappingRows(DEFAULT_MAPPINGS);
      setMappingMeta(null);
    }
  }, []);

  const loadSegments = useCallback(async () => {
    try {
      const res = await get834Segments();
      if (res.data?.segments && Object.keys(res.data.segments).length > 0) {
        setAvailableSegments(res.data.segments);
      }
    } catch {
      // The built-in dictionary is already loaded; nothing to do.
    }
  }, []);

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
      } else {
        // Upload stores the file and returns at once; validation and the
        // database sync run when Validate is pressed. This is why the button
        // no longer sits on "Uploading…" for the duration of a member sync.
        setBanner({ tone: 'ok', text: `${file.name} uploaded. Click Validate to run 834 validation.` });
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

  // ---- Job polling --------------------------------------------------------
  /**
   * Watch the background runs and refresh the table as each one lands.
   *
   * Validation and conversion no longer happen inside the request that starts
   * them, so this is what replaces the await that used to sit there. It also
   * runs on mount for anything already in flight, which is what makes a browser
   * refresh mid-conversion reattach to the work instead of losing sight of it.
   *
   * The interval is cleared the moment nothing is active. A poll that keeps
   * running on an idle screen is a request every second, per open tab, for
   * nothing - and on SQLite every one of those used to be a session write
   * contending with the worker.
   */
  const [jobs, setJobs] = useState({});
  const pollRef = useRef(null);

  // pollOnce reads the live job map through a ref so the interval never closes
  // over a stale copy; putting `jobs` in its dependency list would tear down
  // and rebuild the timer on every tick.
  const jobsRef = useRef(jobs);
  useEffect(() => {
    jobsRef.current = jobs;
  }, [jobs]);


  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const pollOnce = useCallback(async () => {
    const watching = Object.values(jobsRef.current)
      .filter((job) => job && job.isActive)
      .map((job) => job.jobId);

    if (watching.length === 0) {
      stopPolling();
      return;
    }

    let latest = [];
    try {
      latest = await getJobs(watching);
    } catch {
      // A dropped poll is not a failed job. Leave the state alone and try
      // again on the next tick rather than reporting a failure that did not
      // happen.
      return;
    }

    const finished = latest.filter((job) => !job.isActive);
    setJobs((prev) => {
      const next = { ...prev };
      latest.forEach((job) => {
        next[job.uploadedFileId] = job;
      });
      return next;
    });

    if (finished.length > 0) {
      await refreshUploads();
      await loadMappings();
      const failures = finished.filter((job) => job.state !== 'SUCCEEDED');
      const skipped = finished.filter(
        (job) => job.state === 'SUCCEEDED' && job.result?.skipped
      );
      const invalid = finished.filter(
        (job) =>
          job.state === 'SUCCEEDED' &&
          job.kind === 'VALIDATE' &&
          job.result?.is_valid === false
      );

      if (failures.length > 0) {
        setBanner({
          tone: 'bad',
          text: failures
            .map((job) => `${job.kind === 'CONVERT' ? 'Conversion' : 'Validation'} failed: ${job.error || job.message}`)
            .join(' | ')
        });
      } else if (invalid.length > 0) {
        setBanner({
          tone: 'bad',
          text: invalid
            .map((job) => `Validation failed. ${(job.result?.errors || []).slice(0, 2).join(' ')}`)
            .join(' | ')
        });
      } else if (skipped.length === finished.length && skipped.length > 0) {
        setBanner({
          tone: 'warn',
          text: 'The mapping has not changed since the last conversion, so the existing workbooks were kept. Use Force reconvert to rebuild them anyway.'
        });
      } else {
        const converted = finished.filter((job) => job.kind === 'CONVERT');
        if (converted.length > 0) {
          setConversionDone(true);
          setBanner(null);
        } else {
          setBanner({ tone: 'ok', text: `${finished.length} file(s) passed 834 validation.` });
          await loadSegments();
        }
      }
    }
  }, [refreshUploads, loadMappings, loadSegments, stopPolling]);

  const startPolling = useCallback(() => {
    if (pollRef.current) return;
    pollRef.current = setInterval(() => {
      pollOnce();
    }, 1500);
  }, [pollOnce]);

  const trackJobs = useCallback(
    (started) => {
      if (started.length === 0) return;
      setJobs((prev) => {
        const next = { ...prev };
        started.forEach((job) => {
          next[job.uploadedFileId] = job;
        });
        jobsRef.current = next;
        return next;
      });
      startPolling();
    },
    [startPolling]
  );

  useEffect(() => stopPolling, [stopPolling]);

  /**
   * Part 7: a client switch clears everything before it reloads.
   *
   * Clearing first matters. Without it there is a window — however short — in
   * which Client B's header sits above Client A's file list, and on a slow
   * request that window is long enough to read, screenshot and act on. On a
   * system holding PHI, showing one client's members under another client's
   * name is the failure, not the latency.
   */
  useEffect(() => {
    setUploadedFiles([]);
    setJobs({});
    setConversionDone(false);
    setBanner(null);
    setViewingEdiFile(null);
    setViewingExcelFile(null);
    setIsRestoring(true);
    stopPolling();

    const load = async () => {
      await refreshUploads();
      await loadMappings();
      await loadSegments();

      // Reattach to anything already running. This is the difference between
      // a refresh mid-conversion showing a live percentage and showing a file
      // that appears frozen at CONVERTING with no way to tell whether work is
      // still happening.
      try {
        const active = await getActiveJobs();
        if (active.length > 0) {
          trackJobs(active);
          setBanner({
            tone: 'ok',
            text: `${active.length} run(s) already in progress on the server.`
          });
        }
      } catch {
        // Nothing running, or the endpoint is unreachable. The table is
        // already loaded either way.
      }
    };

    load();
  }, [clientId, refreshUploads, loadMappings, loadSegments, stopPolling, trackJobs]);


  // ---- Validate Handler ----
  /**
   * Queue validation for everything that has not been validated in this state.
   *
   * The handler no longer waits for the work. It posts, collects the job ids
   * and hands them to the poller, which is why the button stops saying
   * "Validating..." for three minutes on a real file and why the row can show
   * a live percentage instead.
   */
  const handleValidate = async () => {
    const pending = uploadedFiles.filter((f) => VALIDATABLE.includes(f.status));
    if (pending.length === 0) return;

    setIsValidating(true);
    setBanner(null);
    const started = [];
    const failures = [];

    try {
      for (const file of pending) {
        try {
          started.push(await validate834File(file.id));
        } catch (err) {
          failures.push(`${file.fileName}: ${describeError(err)}`);
        }
      }
      trackJobs(started);
      await refreshUploads();

      if (failures.length > 0) {
        setBanner({ tone: 'bad', text: `Could not start validation. ${failures.join(' | ')}` });
      } else if (started.length > 0) {
        setBanner({
          tone: 'ok',
          text: `Validating ${started.length} file(s). You can leave this page; the run continues on the server.`
        });
      }
    } finally {
      setIsValidating(false);
    }
  };

  // ---- Mapping Handlers ----
  /**
   * Issue 6.5: changing the segment clears everything that belonged to the old one.
   *
   * The element was reset and the qualifier was not, so switching a row from
   * REF to NM1 left qualifier_element REF-01 and qualifier_value 0F attached to
   * an NM1 rule. The backend then looked for element 01 of NM1 — the entity
   * identifier code — and compared it to "0F", which never matches, so the
   * column came out empty on every row of the workbook. No error, no warning:
   * the rule was well-formed, it just described nothing.
   *
   * The occurrence goes too, for the same reason: "the second one" means
   * something different once the segment changes.
   */
  const handleSegmentChange = (index, newSegment) => {
    setMappingRows((prev) =>
      prev.map((row, i) =>
        i === index
          ? {
              ...row,
              segment: newSegment,
              element: '',
              qualifier_element: '',
              qualifier_value: '',
              occurrence: 1
            }
          : row
      )
    );
  };

  /**
   * Occurrence is no longer a visible control. The backend still honours the
   * field and defaults it to 1, and qualifier matching (which the defaults
   * use throughout) is what actually distinguishes repeating segments, so
   * removing the dropdown removes a knob that mostly produced empty columns
   * when set wrong. Segment changes still reset it below so a stale value
   * cannot linger on a re-pointed rule.
   */
  const handleElementChange = (index, newElement) => {
    setMappingRows((prev) =>
      prev.map((row, i) =>
        i === index ? { ...row, element: newElement } : row
      )
    );
  };

  /** Back to the built-in defaults. Not saved until Convert runs. */
  const handleReset = () => {
    setMappingRows(DEFAULT_MAPPINGS);
    setMappingMeta(null);
  };

  // ---- Convert & Save Handler ----
  /**
   * Save the mapping, then queue a conversion for every convertible file.
   *
   * Two things are deliberate here. The mapping is saved before the runs are
   * queued, so the rules that produce the workbooks are the rules that are
   * stored - which is the whole of "a mapping change must reach the converted
   * files". And the backend skips a file whose existing workbook came from
   * exactly these rules, so pressing Convert on a client with thirty files no
   * longer rebuilds thirty identical spreadsheets; `force` overrides that when
   * a rebuild really is wanted.
   */
  const handleConvertAndSave = async ({ force = false } = {}) => {
    setIsConverting(true);
    setBanner(null);
    try {
      // The full column layout goes over as `columns`; only rows with a segment
      // and an element become mapping rules. Filtering the two together is what
      // used to drop an intentionally unmapped column such as LOCAL or CLASS
      // out of the workbook entirely instead of leaving it blank.
      await saveMapping(mappingRows);

      // Only convert files that aren't already converted, unless force is true
      const convertible = uploadedFiles.filter((f) => {
        if (!CONVERTIBLE.includes(f.status)) return false;
        if (!force && f.status === 'CONVERTED') return false;
        return true;
      });

      if (convertible.length === 0) {
        setBanner({ tone: 'warn', text: 'No new validated files to convert. Use Force reconvert to rebuild existing ones.' });
        return;
      }
      const started = [];
      const failures = [];
      for (const file of convertible) {
        try {
          started.push(await convert834File(file.id, mappingRows, { force }));
        } catch (err) {
          failures.push(`${file.fileName}: ${describeError(err)}`);
        }
      }

      trackJobs(started);
      await refreshUploads();

      if (failures.length > 0) {
        setBanner({ tone: 'bad', text: `Some conversions could not be started. ${failures.join(' | ')}` });
      } else if (started.length > 0) {
        setBanner({
          tone: 'ok',
          text: `Converting ${started.length} file(s). You can leave this page; the run continues on the server.`
        });
      }
    } catch (err) {
      setBanner({ tone: 'bad', text: `Could not save the mapping. ${describeError(err)}` });
    } finally {
      setIsConverting(false);
    }
  };

  /**
   * Download the stored 834 exactly as it was uploaded.
   *
   * Part 8: through the streaming download endpoint, not the preview. The old
   * path fetched the preview JSON and saved its `content` field, which is
   * capped — so downloading a large interchange produced a truncated file with
   * the correct name and no indication anything was missing.
   */
  const handleDownloadSource = async (file) => {
    try {
      await downloadEdiSource(file.id, file.fileName || 'file.834');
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

  // One flag for "work is in flight", covering both the request that starts a
  // run and the run itself. Without the second half, the buttons re-enabled the
  // instant the 202 came back and a second click queued a duplicate run.
  const runningJobs = Object.values(jobs).filter((job) => job && job.isActive);
  const isBusy = isUploading || isValidating || isConverting || runningJobs.length > 0;
  const staleCount = uploadedFiles.filter((f) => f.mappingStale).length;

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
          disabled={isBusy || !uploadedFiles.some((f) => VALIDATABLE.includes(f.status))}
          style={{ opacity: (!uploadedFiles.some((f) => VALIDATABLE.includes(f.status))) ? 0.45 : 1 }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          <span>{isValidating ? 'Validating…' : 'Validate'}</span>
        </button>
        <button
          className="btn-dark"
          onClick={() => handleConvertAndSave()}
          disabled={isBusy || !uploadedFiles.some((f) => CONVERTIBLE.includes(f.status))}
          style={{
            background: '#0E6C5B',
            opacity: (!uploadedFiles.some((f) => CONVERTIBLE.includes(f.status))) ? 0.45 : 1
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
                const job = jobs[f.id] || f.activeJob || null;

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
                          f.status === 'VALIDATED' || f.status === 'CONVERTED' || f.status === 'PARSED' ? 'ok' :
                          ['UPLOADED', 'PENDING', 'PARSING', 'VALIDATING', 'CONVERTING'].includes(f.status) ? 'work' :
                          ['FAILED', 'QUARANTINED', 'VALIDATION_ERROR'].includes(f.status) ? 'bad' : 'idle'
                        }`}
                        title={f.errorMessage || (f.errors || []).join(' ') || ''}
                      >
                        {/* QUARANTINED is the stored status; the screen says
                            what it means. The tooltip carries the errors. */}
                        {f.status === 'QUARANTINED' ? 'VALIDATION FAILED' : f.status}
                      </span>

                      {/* The live run. A three minute sync used to be a status
                          tag that did not move, which is indistinguishable from
                          a hang - so people refreshed, and refreshing was how
                          they discovered the work had finished. */}
                      {job && job.isActive && (
                        <div style={{ marginTop: '6px', minWidth: '150px' }}>
                          <div style={{ height: '4px', background: '#E4E9F0', borderRadius: '2px', overflow: 'hidden' }}>
                            <div
                              style={{
                                height: '100%',
                                width: `${Math.max(2, job.progress)}%`,
                                background: '#0E6C5B',
                                transition: 'width 0.4s ease'
                              }}
                            />
                          </div>
                          <div style={{ fontSize: '10.5px', color: 'var(--ink-3)', marginTop: '3px' }}>
                            {job.progress}% · {job.message || 'Working'}
                          </div>
                        </div>
                      )}

                      {job && !job.isActive && job.state !== 'SUCCEEDED' && (
                        <div style={{ fontSize: '10.5px', color: '#9A362C', marginTop: '4px', maxWidth: '220px' }}>
                          {job.state === 'INTERRUPTED'
                            ? 'The run was interrupted. Nothing was lost; start it again.'
                            : job.error || job.message}
                        </div>
                      )}

                      {/* A converted file whose workbook predates the current
                          mapping. The alternative is that the only way to know
                          is to remember what you changed. */}
                      {f.mappingStale && f.generatedFileId && !(job && job.isActive) && (
                        <div style={{ fontSize: '10.5px', color: '#8A5A12', marginTop: '4px' }}>
                          Mapping changed since this workbook was built.
                        </div>
                      )}
                    </td>
                    <td>
                      {(f.status === 'CONVERTED' || f.generatedFileId) ? (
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
                          {f.status === 'VALIDATED' || f.status === 'PARSED'
                            ? 'Ready to Convert'
                            : f.status === 'QUARANTINED'
                              ? 'Validation failed'
                              : f.status === 'VALIDATION_ERROR'
                                ? 'Validation could not be completed'
                                : f.status === 'CONVERTING'
                                  ? 'Converting…'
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
              <h2 style={{ fontSize: '14px', fontWeight: 600, margin: 0, color: 'var(--ink)' }}>
                Data Mapping Schema (Admin)
                {mappingMeta && (
                  /* Which saved template is on screen. Without this there is no
                     way to tell a loaded mapping from the built-in defaults,
                     which is exactly the confusion Issue 6.1 produced. */
                  <span style={{ fontWeight: 400, fontSize: '12px', color: 'var(--ink-3)', marginLeft: '10px' }}>
                    {mappingMeta.templateName} v{mappingMeta.version}
                    {mappingMeta.locked ? ' · locked, edits create a new version' : ''}
                  </span>
                )}
              </h2>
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
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginBottom: '24px' }}>
            {/* A conversion whose mapping is unchanged is skipped, because
                rebuilding thirty identical workbooks on every click is not a
                feature. This is the escape hatch for the case where the source
                file was replaced under the same record and the output really
                does need rebuilding. */}
            <button
              className="btn-outline"
              onClick={() => handleConvertAndSave({ force: true })}
              disabled={isBusy || !uploadedFiles.some((f) => CONVERTIBLE.includes(f.status))}
              style={{ padding: '10px 18px', fontSize: '12.5px' }}
              title="Rebuild every workbook even if the mapping has not changed"
            >
              <span>Force reconvert</span>
            </button>
            <button
              className="btn-dark"
              onClick={() => handleConvertAndSave()}
              disabled={isBusy || !uploadedFiles.some((f) => CONVERTIBLE.includes(f.status))}
              style={{ padding: '10px 28px', fontSize: '12.5px' }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
              <span>{isConverting ? 'Converting…' : 'Save Mapping & Convert'}</span>
            </button>
          </div>
        </>
      )}

      {/* Converted workbooks that predate the current mapping. Convert applies
          the saved mapping to every convertible file including the already
          converted ones, so this is a prompt, not a warning about a limitation. */}
      {staleCount > 0 && !isBusy && (
        <div
          style={{
            padding: '10px 14px',
            marginBottom: '14px',
            border: '1px solid var(--line)',
            background: '#FEF6E7',
            color: '#8A5A12',
            fontSize: '12.5px'
          }}
        >
          {staleCount} converted file(s) were built with an earlier mapping. Press
          Convert to rebuild them with the mapping now saved.
        </div>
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
