import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getDashboardSummary, getFileDates, getMemberRoster, getSsnOptions } from '../services/api';
import { displayDate } from '../utils/dates';
import { useAuth } from '../context/AuthContext';

const PAGE_SIZE = 25;

/**
 * Member Info — admin only.
 *
 * Two different questions get two different columns, because they are not the
 * same question. "In file" is whether this person's INS loop appeared in the
 * 834 uploaded for the selected date. "Presence" is whether they were actually
 * covered on that date, read from the effective and termination dates on the
 * members table. A change-only 834 lists only the people who changed, so
 * judging coverage by file appearance alone would mark a stable roster absent
 * on every delta day.
 */
export default function MemberInfo() {
  const { user } = useAuth();

  const [fileDates, setFileDates] = useState([]);
  const [ssnOptions, setSsnOptions] = useState([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedSsn, setSelectedSsn] = useState('');
  const [searchText, setSearchText] = useState('');
  const [presenceFilter, setPresenceFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [roster, setRoster] = useState(null);
  // Part 5: the Information panel's figures. Every one of these was a literal
  // in the markup, which is worse than having no panel — an unchanging number
  // is still read as a measurement, and it reported the same reassuring totals
  // whether the last upload succeeded, failed or never happened.
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState(null);

  // The search box is debounced so a twelve character name is one request
  // rather than twelve.
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchText.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  // Part 7: everything below is client-scoped, so a plan switch clears the
  // panel and refetches. Clearing first is deliberate — without it there is a
  // window in which Client B's name sits above Client A's member counts.
  const clientId = user?.clientId ?? null;

  useEffect(() => {
    let cancelled = false;

    setFileDates([]);
    setSsnOptions([]);
    setRoster(null);
    setSummary(null);
    setSelectedDate('');
    setSelectedSsn('');
    setSearchText('');
    setExpandedId(null);
    setPage(1);

    const loadOptions = async () => {
      try {
        const [dates, ssns, totals] = await Promise.all([
          getFileDates(),
          getSsnOptions(),
          getDashboardSummary().catch(() => null)
        ]);
        if (cancelled) return;
        setFileDates(dates);
        setSsnOptions(ssns);
        setSummary(totals);
        if (dates.length > 0) {
          setSelectedDate(String(dates[0].file_date));
        }
      } catch (err) {
        if (cancelled) return;
        setError(
          err.response?.status === 403
            ? 'This section is restricted to administrators.'
            : 'Could not load the list of uploaded file dates.'
        );
        setLoading(false);
      }
    };
    loadOptions();
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  const loadRoster = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getMemberRoster({
        file_date: selectedDate,
        ssn: selectedSsn,
        q: debouncedSearch,
        presence: presenceFilter,
        member_type: typeFilter,
        page,
        page_size: PAGE_SIZE
      });
      setRoster(data);
    } catch (err) {
      setRoster(null);
      setError(
        err.response?.status === 403
          ? 'This section is restricted to administrators.'
          : err.response?.data?.detail || 'Could not load the member roster.'
      );
    } finally {
      setLoading(false);
    }
  }, [selectedDate, selectedSsn, debouncedSearch, presenceFilter, typeFilter, page]);

  useEffect(() => {
    if (!selectedDate && fileDates.length > 0) return;
    loadRoster();
  }, [loadRoster, selectedDate, fileDates.length]);


  const counts = roster?.counts || { total: 0, present: 0, absent: 0, in_file: 0 };
  const rows = roster?.results || [];
  const activeFile = roster?.file || null;
  const hasFilters = Boolean(selectedSsn || searchText || presenceFilter !== 'ALL' || typeFilter !== 'ALL');

  /**
   * Every filter resets to page one. Doing it here rather than in an effect
   * means one render and one request per change; resetting from an effect
   * renders once with the stale page and fetches twice.
   */
  const applyFilter = (setter) => (value) => {
    setter(value);
    setPage(1);
  };

  const clearFilters = () => {
    setSelectedSsn('');
    setSearchText('');
    setPresenceFilter('ALL');
    setTypeFilter('ALL');
    setPage(1);
  };

  const totalPages = roster?.total_pages || 0;
  const showingFrom = rows.length === 0 ? 0 : (roster.page - 1) * roster.page_size + 1;
  const showingTo = rows.length === 0 ? 0 : showingFrom + rows.length - 1;

  const selectedFileMeta = useMemo(
    () => fileDates.find((f) => String(f.file_date) === String(selectedDate)) || null,
    [fileDates, selectedDate]
  );

  if (user && !user.isAdmin) {
    return (
      <section className="view on" id="v-info">
        <div className="eyebrow">Restricted</div>
        <h1>Member Info</h1>
        <p className="sub">
          This section is available to platform administrators only. Sign in with an
          administrative account to review member presence by file date.
        </p>
      </section>
    );
  }

  return (
    <section className="view on" id="v-info">
      <div className="hdr-row">
        <div>
          <div className="eyebrow">Enrollment</div>
          <h1>Member Info</h1>
          <p className="sub">
            Members carried in the uploaded 834 for a given date. Presence is decided by
            the effective and termination dates held against each member, so a change-only
            file does not make a covered member look absent.
          </p>
        </div>
      </div>

      {/* File date selector, plus what that file actually was. */}
      <div className="filters" style={{ borderBottom: '1px solid var(--line)', marginBottom: '18px' }}>
        <label
          htmlFor="info-file-date"
          style={{ fontSize: '11.5px', color: 'var(--ink-2)', fontWeight: 600 }}
        >
          834 FILE DATE
        </label>
        <select
          id="info-file-date"
          value={selectedDate}
          onChange={(e) => applyFilter(setSelectedDate)(e.target.value)}
          disabled={fileDates.length === 0}
          style={{ minWidth: '180px' }}
        >
          {fileDates.length === 0 && <option value="">No files uploaded</option>}
          {fileDates.map((f) => (
            <option key={f.uploaded_file_id} value={f.file_date}>
              {f.file_date_display || f.file_date}
            </option>
          ))}
        </select>

        {selectedFileMeta && (
          <>
            <span className="tag idle" title="Source file name">
              {selectedFileMeta.file_name}
            </span>
            <span className={`tag ${selectedFileMeta.is_full_file ? 'blue' : 'work'}`}>
              {selectedFileMeta.is_full_file ? 'Full file' : 'Change file'}
            </span>
            <span className="tag ok">{selectedFileMeta.member_loop_count ?? 0} loops</span>
          </>
        )}
        <span className="n">{fileDates.length} dated files</span>
      </div>

      {/* Part 5: portfolio totals from the database. Same .metrics grid and
          .metric markup the panel already used — the values changed, not the
          layout. */}
      {summary && (
        <div className="metrics">
          <div className="metric">
            <div className="v">{summary.total_files}</div>
            <div className="l">Files uploaded</div>
            <div className="d">
              {summary.latest_upload_display
                ? `Most recent ${summary.latest_upload_display}`
                : 'Nothing uploaded yet'}
            </div>
          </div>
          <div className="metric">
            <div className="v" style={{ color: 'var(--teal)' }}>{summary.validated_files}</div>
            <div className="l">Validated</div>
            <div className="d">{summary.converted_files} converted to Excel</div>
          </div>
          <div className="metric">
            <div className="v">{summary.total_subscribers}</div>
            <div className="l">Subscribers</div>
            <div className="d">One master row per SSN</div>
          </div>
          <div className="metric">
            <div className="v">{summary.total_dependants}</div>
            <div className="l">Dependants</div>
            <div className="d">{summary.total_members} people in total</div>
          </div>
          <div className="metric">
            <div className="v" style={{ color: summary.quarantined_files ? 'var(--brick)' : undefined }}>
              {summary.quarantined_files}
            </div>
            <div className="l">Quarantined</div>
            <div className="d">Rejected by 834 validation</div>
          </div>
          <div className="metric">
            <div className="v" style={{ color: summary.failed_files ? 'var(--brick)' : undefined }}>
              {summary.failed_files}
            </div>
            <div className="l">Failed</div>
            <div className="d">{summary.failed_conversions} conversion runs failed</div>
          </div>
        </div>
      )}

      {/* Counts for the selected date. */}
      <div className="metrics">
        <div className="metric">
          <div className="v">{counts.total}</div>
          <div className="l">Members on file</div>
          <div className="d">Everyone known to the database</div>
        </div>
        <div className="metric">
          <div className="v" style={{ color: 'var(--teal)' }}>{counts.present}</div>
          <div className="l">Present</div>
          <div className="d">Coverage spans this date</div>
        </div>
        <div className="metric">
          <div className="v" style={{ color: 'var(--brick)' }}>{counts.absent}</div>
          <div className="l">Absent</div>
          <div className="d">Terminated or not yet effective</div>
        </div>
        <div className="metric">
          <div className="v">{counts.in_file}</div>
          <div className="l">Listed in this 834</div>
          <div className="d">INS loops carried by the file</div>
        </div>
      </div>

      {/* SSN dropdown and name search. */}
      <div className="filters">
        <select
          value={selectedSsn}
          onChange={(e) => applyFilter(setSelectedSsn)(e.target.value)}
          aria-label="Filter by SSN"
          style={{ minWidth: '230px' }}
        >
          <option value="">All SSNs</option>
          {ssnOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <input
          type="text"
          placeholder="Search by name…"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          aria-label="Search members by name"
        />

        <select
          value={presenceFilter}
          onChange={(e) => applyFilter(setPresenceFilter)(e.target.value)}
          aria-label="Filter by presence"
        >
          <option value="ALL">Present and absent</option>
          <option value="PRESENT">Present only</option>
          <option value="ABSENT">Absent only</option>
        </select>

        <select
          value={typeFilter}
          onChange={(e) => applyFilter(setTypeFilter)(e.target.value)}
          aria-label="Filter by member type"
        >
          <option value="ALL">All members</option>
          <option value="SUB">Subscribers</option>
          <option value="DEP">Dependents</option>
        </select>

        {hasFilters && (
          <button type="button" className="btn tiny" onClick={clearFilters}>
            Clear Filters
          </button>
        )}

        <span className="n">
          {roster ? `${roster.count} matching` : '—'}
        </span>
      </div>

      {error && <div className="note" style={{ marginTop: 0 }}>{error}</div>}

      <table className="clickable">
        <thead>
          <tr>
            <th>MEMBER</th>
            <th>SSN</th>
            <th>TYPE</th>
            <th>EFFECTIVE</th>
            <th>TERMINATION</th>
            <th>IN THIS 834</th>
            <th>STATUS</th>
          </tr>
        </thead>
        <tbody>
          {loading && (
            <tr>
              <td colSpan="7" style={{ padding: '26px', textAlign: 'center', color: 'var(--ink-3)' }}>
                Loading members…
              </td>
            </tr>
          )}

          {!loading && rows.length === 0 && (
            <tr>
              <td colSpan="7" style={{ padding: '26px', textAlign: 'center', color: 'var(--ink-3)' }}>
                {fileDates.length === 0
                  ? 'No 834 files have been uploaded yet. Convert a file first and its members will appear here.'
                  : 'No members match the current filters.'}
              </td>
            </tr>
          )}

          {!loading &&
            rows.map((row) => (
              <React.Fragment key={row.id}>
                <tr
                  className={expandedId === row.id ? 'sel' : ''}
                  onClick={() => setExpandedId(expandedId === row.id ? null : row.id)}
                >
                  <td style={{ fontWeight: 600, color: 'var(--ink)' }}>
                    {row.full_name}
                    {row.member_id && (
                      <span className="mono" style={{ color: 'var(--ink-3)', fontWeight: 400, marginLeft: '8px', fontSize: '11px' }}>
                        {row.member_id}
                      </span>
                    )}
                  </td>
                  <td className="num">{row.masked_ssn || '—'}</td>
                  <td>
                    <span className={`tag ${row.member_type === 'SUB' ? 'blue' : 'indigo'}`}>
                      {row.member_type_display}
                    </span>
                  </td>
                  <td className="num">{displayDate(row.effective_date_display, row.effective_date)}</td>
                  <td className="num" style={{ color: row.termination_date ? 'var(--brick)' : 'var(--ink-3)' }}>
                    {row.termination_date
                      ? displayDate(row.termination_date_display, row.termination_date)
                      : 'Open'}
                  </td>
                  <td>
                    <span className={`tag ${row.in_file ? 'ok' : 'idle'}`}>
                      {row.in_file ? 'Yes' : 'No'}
                    </span>
                  </td>
                  <td>
                    <span className={`tag ${row.presence === 'PRESENT' ? 'ok' : 'bad'}`}>
                      {row.presence}
                    </span>
                  </td>
                </tr>

                {expandedId === row.id && (
                  <tr>
                    <td colSpan="7" style={{ background: '#FAFBFD', padding: '16px 18px' }}>
                      <div style={{ fontSize: '12.5px', color: 'var(--ink-2)', marginBottom: '12px' }}>
                        {row.presence_reason}
                      </div>
                      <div className="cols">
                        <div className="card" style={{ padding: '12px 14px' }}>
                          <div className="kv"><span className="k">Relationship</span><span className="v">{row.relationship_display || '—'}</span></div>
                          <div className="kv"><span className="k">Date of birth</span><span className="v">{displayDate(row.date_of_birth_display, row.date_of_birth)}</span></div>
                          <div className="kv"><span className="k">Gender</span><span className="v">{row.gender_code || '—'}</span></div>
                          <div className="kv"><span className="k">Subscriber</span><span className="v">{row.subscriber_name || 'Self'}</span></div>
                        </div>
                        <div className="card" style={{ padding: '12px 14px' }}>
                          <div className="kv"><span className="k">Plan</span><span className="v">{row.plan_code || '—'}</span></div>
                          <div className="kv"><span className="k">Line of business</span><span className="v">{row.insurance_line_code || '—'}</span></div>
                          <div className="kv"><span className="k">Group</span><span className="v">{row.group_number || '—'}</span></div>
                          <div className="kv"><span className="k">Coverage status</span><span className="v">{row.coverage_status}</span></div>
                        </div>
                        <div className="card" style={{ padding: '12px 14px' }}>
                          <div className="kv"><span className="k">Change in this file</span><span className="v">{row.change_type || 'Not listed'}</span></div>
                          <div className="kv">
                            <span className="k">Fields changed</span>
                            <span className="v">
                              {row.changed_fields && row.changed_fields.length > 0
                                ? row.changed_fields.join(', ')
                                : 'None'}
                            </span>
                          </div>
                          <div className="kv"><span className="k">Subscriber number</span><span className="v">{row.subscriber_number || '—'}</span></div>
                          <div className="kv"><span className="k">Class</span><span className="v">{row.class_code || '—'}</span></div>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
        </tbody>
      </table>

      {totalPages > 1 && (
        <div
          className="filters"
          style={{ borderTop: 'none', borderBottom: '1px solid var(--line)', justifyContent: 'flex-end' }}
        >
          <span className="n" style={{ marginLeft: 0, marginRight: 'auto' }}>
            Showing {showingFrom}–{showingTo} of {roster.count}
          </span>
          <button
            type="button"
            className="btn tiny"
            disabled={roster.page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span className="mono" style={{ fontSize: '11.5px', color: 'var(--ink-2)' }}>
            Page {roster.page} of {totalPages}
          </span>
          <button
            type="button"
            className="btn tiny"
            disabled={roster.page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}

      {activeFile && !loading && (
        <div className="stub">
          Presence is read from the effective and termination dates on the members table,
          not from whether the name appears in <b>{activeFile.file_name}</b>. The
          <b> In this 834</b> column reports file appearance separately, so a member can be
          present and absent from the same file without the two contradicting each other.
        </div>
      )}
    </section>
  );
}
