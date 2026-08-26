import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  acknowledgeChange,
  acknowledgeChanges,
  describeError,
  getMemberChangeSummary,
  getMemberChanges,
  exportMemberChanges
} from '../services/api';
import { useAuth } from '../context/AuthContext';

/**
 * Member Changes — what moved between one file and the next.
 *
 * The screen answers one question: the same person was on an earlier file and
 * is on this one, and something about them is different — what, and does it
 * matter? Everything on it follows from that.
 *
 * Three decisions worth stating, because they are the ones that make it usable
 * rather than merely complete.
 *
 * Severity leads, not chronology. A plan change and a corrected ZIP are both
 * changes and are not equally interesting, so the tiles across the top are
 * counts by severity and the table carries a severity chip on every row. An
 * operator with ten minutes should be able to spend them on the CRITICAL rows
 * and know they have not missed anything that mattered.
 *
 * Both files are named on every row. "Plan changed" is not actionable; "plan
 * changed between the file dated 04-01 and the one dated 04-10" can be checked
 * against the source, which is what somebody will want to do the first time
 * they disagree with it.
 *
 * The default view is the open queue, not the whole history. A change screen
 * that shows everything ever recorded is a log; one that shows what has not
 * been looked at yet is a worklist, and a worklist is the thing that gets
 * worked.
 */

const PAGE_SIZE = 25;

const SEVERITY_STYLE = {
  CRITICAL: { fg: 'var(--brick)', bg: 'var(--brick-bg)', border: 'rgba(154, 54, 44, 0.2)' },
  REVIEW: { fg: 'var(--ochre)', bg: 'var(--ochre-bg)', border: 'rgba(167, 118, 26, 0.2)' },
  INFO: { fg: 'var(--blue)', bg: 'var(--blue-bg)', border: 'rgba(31, 86, 138, 0.2)' }
};

const CATEGORY_LABEL = {
  IDENTITY: 'Name / ID',
  DEMOGRAPHIC: 'Demographics',
  ADDRESS: 'Address',
  PLAN: 'Plan',
  COVERAGE: 'Coverage',
  TERMINATION: 'Terminated',
  REINSTATEMENT: 'Reinstated',
  ENROLLMENT: 'Enrollment'
};

const panel = {
  background: 'var(--surface)',
  borderRadius: '8px',
  border: '1px solid var(--line)'
};

const labelStyle = {
  display: 'block',
  fontSize: '11px',
  color: 'var(--ink-2)',
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  marginBottom: '6px',
  fontWeight: '600'
};

const controlStyle = {
  width: '100%',
  padding: '9px 11px',
  background: 'var(--surface)',
  border: '1px solid var(--line)',
  borderRadius: '4px',
  color: 'var(--ink)',
  fontSize: '13px'
};

function Chip({ severity }) {
  const tone = SEVERITY_STYLE[severity] || SEVERITY_STYLE.INFO;
  return (
    <span style={{
      display: 'inline-block', padding: '2px 8px', borderRadius: '4px',
      fontSize: '10.5px', fontWeight: 600, letterSpacing: '0.03em',
      background: tone.bg, color: tone.fg, border: `1px solid ${tone.border}`
    }}>
      {severity}
    </span>
  );
}

function Tile({ label, value, tone, hint }) {
  return (
    <div style={{ ...panel, padding: '16px 18px' }}>
      <p style={{ ...labelStyle, marginBottom: '8px' }}>{label}</p>
      <p style={{
        margin: 0, fontSize: '26px', fontWeight: 600, lineHeight: 1,
        color: tone || 'var(--ink)'
      }}>
        {value}
      </p>
      {hint && (
        <p style={{ margin: '8px 0 0 0', fontSize: '11.5px', color: 'var(--ink-2)' }}>{hint}</p>
      )}
    </div>
  );
}

/**
 * The before and after, side by side.
 *
 * Rendered as two boxes with an arrow rather than as "X → Y" in one cell,
 * because the values are frequently long (an address, an email) and a single
 * cell of run-together text is where a reader has to stop and work out which
 * half is which.
 */
function ValueDelta({ from, to }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
      <span style={{
        padding: '3px 8px', borderRadius: '4px', background: 'var(--brick-bg)',
        color: 'var(--brick)', fontSize: '12px', textDecoration: 'line-through',
        textDecorationColor: 'rgba(154, 54, 44, 0.4)'
      }}>
        {from || '(blank)'}
      </span>
      <span style={{ color: 'var(--ink-3)', fontSize: '12px' }}>&rarr;</span>
      <span style={{
        padding: '3px 8px', borderRadius: '4px', background: 'var(--teal-bg)',
        color: 'var(--teal)', fontSize: '12px', fontWeight: 500
      }}>
        {to || '(blank)'}
      </span>
    </div>
  );
}

export default function MemberChanges() {
  const { user } = useAuth();
  const clientId = user?.clientId ?? null;

  const [summary, setSummary] = useState(null);
  const [data, setData] = useState({ results: [], count: 0, page: 1, pages: 1 });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const [filters, setFilters] = useState({
    state: 'open', severity: 'ALL', category: 'ALL', q: '', from: '', to: '', page: 1
  });

  const setFilter = (key, value) => {
    // Any filter change resets to page one. Staying on page four of a result
    // set that now has two pages shows an empty table and reads as a bug.
    setFilters((prev) => ({ ...prev, [key]: value, page: key === 'page' ? value : 1 }));
    setSelected([]);
  };

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [rows, counts] = await Promise.all([
        getMemberChanges({ ...filters, page_size: PAGE_SIZE }),
        getMemberChangeSummary()
      ]);
      setData(rows);
      setSummary(counts);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setIsLoading(false);
    }
  }, [filters]);

  useEffect(() => { load(); }, [load]);

  // Results belong to the client they were fetched under. Leaving them on
  // screen after a plan switch would show one client's members under another
  // client's name.
  useEffect(() => {
    setFilters((prev) => ({ ...prev, page: 1 }));
    setSelected([]);
  }, [clientId]);

  const allOnPageSelected = useMemo(
    () => {
      const openCount = data.results.filter((r) => r.is_open).length;
      return openCount > 0 && selected.length === openCount;
    },
    [data.results, selected]
  );

  const toggleAll = () => {
    if (allOnPageSelected) setSelected([]);
    else setSelected(data.results.filter((r) => r.is_open).map((r) => r.id));
  };

  const toggleOne = (id) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const closeOne = async (row) => {
    setBusy(true);
    try {
      await acknowledgeChange(row.id, note, row.is_open ? 'acknowledge' : 'reopen');
      setNote('');
      await load();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const closeSelected = async () => {
    if (!selected.length) return;
    setBusy(true);
    try {
      await acknowledgeChanges(selected, note);
      setSelected([]);
      setNote('');
      await load();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async () => {
    setIsExporting(true);
    setError(null);
    try {
      await exportMemberChanges(filters);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setIsExporting(false);
    }
  };

  const bySeverity = summary?.by_severity || {};

  return (
    <div className="dashboard-content">
      <div className="dashboard-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1>Member Changes</h1>
          <p>
            Every difference between a member as an earlier file described them and as the
            latest file does. Both files are named on each row so a change can be checked
            against the source.
          </p>
        </div>
        <button
          onClick={handleExport}
          disabled={isExporting}
          style={{
            padding: '9px 18px', background: 'var(--blue)', color: '#fff', border: 'none',
            borderRadius: '6px', fontSize: '13px', fontWeight: 600,
            cursor: isExporting ? 'not-allowed' : 'pointer', opacity: isExporting ? 0.6 : 1,
            whiteSpace: 'nowrap', marginLeft: '20px'
          }}
        >
          {isExporting ? 'Exporting…' : 'Export to Excel'}
        </button>
      </div>

      {/* Counts first. The queue is a worklist, and a worklist needs a size. */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
        gap: '14px', marginBottom: '20px'
      }}>
        <Tile
          label="Open"
          value={summary ? summary.open : '—'}
          hint={summary ? `${summary.total} recorded in total` : null}
        />
        <Tile
          label="Needs action"
          value={bySeverity.CRITICAL ?? '—'}
          tone={SEVERITY_STYLE.CRITICAL.fg}
          hint="Plan, coverage, date of birth"
        />
        <Tile
          label="Worth a look"
          value={bySeverity.REVIEW ?? '—'}
          tone={SEVERITY_STYLE.REVIEW.fg}
          hint="Names, class, status codes"
        />
        <Tile
          label="Informational"
          value={bySeverity.INFO ?? '—'}
          tone={SEVERITY_STYLE.INFO.fg}
          hint="Address and contact detail"
        />
        <Tile
          label="Members affected"
          value={summary ? summary.members_affected : '—'}
          hint={summary?.latest_file_date ? `Latest file ${summary.latest_file_date}` : null}
        />
      </div>

      {/* Filters. Every one of these is a query parameter; nothing here filters
          a list the browser already holds. */}
      <div style={{ ...panel, padding: '18px 20px', marginBottom: '18px' }}>
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '14px'
        }}>
          <div>
            <label style={labelStyle}>Status</label>
            <select style={controlStyle} value={filters.state} onChange={(e) => setFilter('state', e.target.value)}>
              <option value="open">Open</option>
              <option value="acknowledged">Acknowledged</option>
              <option value="all">All</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>Severity</label>
            <select style={controlStyle} value={filters.severity} onChange={(e) => setFilter('severity', e.target.value)}>
              <option value="ALL">All severities</option>
              {(summary?.severities || []).map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Category</label>
            <select style={controlStyle} value={filters.category} onChange={(e) => setFilter('category', e.target.value)}>
              <option value="ALL">All categories</option>
              {(summary?.categories || []).map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={labelStyle}>File date from</label>
            <input type="date" style={controlStyle} value={filters.from} onChange={(e) => setFilter('from', e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>To</label>
            <input type="date" style={controlStyle} value={filters.to} onChange={(e) => setFilter('to', e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>Name, member ID or SSN</label>
            <input
              type="text"
              style={controlStyle}
              placeholder="Search"
              value={filters.q}
              onChange={(e) => setFilter('q', e.target.value)}
            />
          </div>
        </div>
      </div>

      {error && (
        <div style={{
          padding: '14px', background: 'var(--brick-bg)', borderLeft: '3px solid var(--brick)',
          borderRadius: '4px', color: 'var(--brick)', marginBottom: '18px'
        }}>
          {error}
        </div>
      )}

      {/* Bulk review. Present because the realistic case is a plan-wide event
          where three hundred rows are one fact, and clicking each is typing
          rather than reviewing. */}
      {selected.length > 0 && (
        <div style={{
          ...panel, padding: '14px 18px', marginBottom: '14px',
          display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap',
          borderColor: 'var(--blue)', background: 'var(--blue-bg)'
        }}>
          <span style={{ fontSize: '13px', color: 'var(--blue)', fontWeight: 600 }}>
            {selected.length} selected
          </span>
          <input
            type="text"
            style={{ ...controlStyle, flex: 1, minWidth: '220px', borderColor: 'var(--blue)', background: 'var(--surface)' }}
            placeholder="Why is this accepted? (recorded against every row)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button
            onClick={closeSelected}
            disabled={busy}
            style={{
              padding: '9px 18px', background: 'var(--blue)', color: '#fff', border: 'none',
              borderRadius: '6px', fontSize: '13px', fontWeight: 600,
              cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.6 : 1
            }}
          >
            {busy ? 'Saving…' : 'Acknowledge selected'}
          </button>
        </div>
      )}

      <div style={{ ...panel, overflow: 'hidden' }}>
        <div className="table-container">
          <table className="dashboard-table" style={{ fontSize: '13px' }}>
            <thead>
              <tr>
                <th style={{ width: '34px' }}>
                  {data.results.some(r => r.is_open) && (
                    <input
                      type="checkbox"
                      checked={allOnPageSelected}
                      onChange={toggleAll}
                      style={{ accentColor: '#0ea5e9' }}
                      aria-label="Select every open change on this page"
                    />
                  )}
                </th>
                <th>MEMBER</th>
                <th>WHAT CHANGED</th>
                <th>FROM &rarr; TO</th>
                <th>BETWEEN</th>
                <th>SEVERITY</th>
                <th style={{ textAlign: 'right' }}>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr><td colSpan="7" style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>Loading…</td></tr>
              )}

              {!isLoading && data.results.length === 0 && (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                    <p style={{ margin: 0 }}>
                      {filters.state === 'open'
                        ? 'Nothing open. Every change recorded so far has been reviewed.'
                        : 'No changes match these filters.'}
                    </p>
                  </td>
                </tr>
              )}

              {!isLoading && data.results.map((row) => (
                <tr key={row.id} style={{ opacity: row.is_open ? 1 : 0.85, background: row.is_open ? 'transparent' : '#FAFAFA' }}>
                  <td>
                    {row.is_open && (
                      <input
                        type="checkbox"
                        checked={selected.includes(row.id)}
                        onChange={() => toggleOne(row.id)}
                        style={{ accentColor: '#0ea5e9' }}
                        aria-label={`Select the ${row.field_label} change for ${row.member_name}`}
                      />
                    )}
                  </td>
                  <td>
                    <div style={{ color: 'var(--ink)', fontWeight: 500 }}>{row.member_name}</div>
                    <div style={{ fontSize: '11px', color: 'var(--ink-2)' }}>
                      {row.member_id || `SSN •••• ${row.ssn_last4 || '—'}`}
                      <span style={{ marginLeft: '8px' }}>
                        {row.member_type === 'SUB' ? 'Subscriber' : 'Dependant'}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div style={{ color: 'var(--ink)' }}>{row.field_label}</div>
                    <div style={{ fontSize: '11px', color: 'var(--ink-2)' }}>
                      {CATEGORY_LABEL[row.category] || row.category}
                    </div>
                  </td>
                  <td><ValueDelta from={row.old_display} to={row.new_display} /></td>
                  <td style={{ fontSize: '12px', color: 'var(--ink-2)', whiteSpace: 'nowrap' }}>
                    <div title={row.previous_file_name}>
                      {row.previous_file_date_display || '—'}
                    </div>
                    <div style={{ color: 'var(--ink-3)' }}>&darr;</div>
                    <div title={row.current_file_name} style={{ color: 'var(--ink)' }}>
                      {row.current_file_date_display || '—'}
                    </div>
                  </td>
                  <td><Chip severity={row.severity} /></td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      onClick={() => closeOne(row)}
                      disabled={busy}
                      style={{
                        padding: '5px 12px', fontSize: '12px', borderRadius: '5px',
                        border: '1px solid var(--line)', background: 'var(--surface)',
                        color: row.is_open ? 'var(--ink)' : 'var(--ink-3)',
                        cursor: busy ? 'not-allowed' : 'pointer'
                      }}
                    >
                      {row.is_open ? 'Acknowledge' : 'Reopen'}
                    </button>
                    {row.note && (
                      <div style={{ fontSize: '10.5px', color: 'var(--ink-3)', marginTop: '4px', maxWidth: '190px', marginLeft: 'auto' }}>
                        {row.note}
                        {row.acknowledged_by_name ? ` — ${row.acknowledged_by_name}` : ''}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {data.pages > 1 && (
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            padding: '12px 18px', borderTop: '1px solid var(--line-soft)'
          }}>
            <span style={{ fontSize: '12px', color: 'var(--ink-3)' }}>
              Page {data.page} of {data.pages} — {data.count} change{data.count === 1 ? '' : 's'}
            </span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={() => setFilter('page', Math.max(1, data.page - 1))}
                disabled={data.page <= 1}
                style={{
                  padding: '6px 14px', fontSize: '12px', borderRadius: '5px',
                  border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--ink)',
                  cursor: data.page <= 1 ? 'not-allowed' : 'pointer',
                  opacity: data.page <= 1 ? 0.4 : 1
                }}
              >
                Previous
              </button>
              <button
                onClick={() => setFilter('page', Math.min(data.pages, data.page + 1))}
                disabled={data.page >= data.pages}
                style={{
                  padding: '6px 14px', fontSize: '12px', borderRadius: '5px',
                  border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--ink)',
                  cursor: data.page >= data.pages ? 'not-allowed' : 'pointer',
                  opacity: data.page >= data.pages ? 0.4 : 1
                }}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
