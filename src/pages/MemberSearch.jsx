import React, { useEffect, useMemo, useState } from 'react';
import { describeError, searchMember } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { displayDate } from '../utils/dates';

/**
 * Members — family view.
 *
 * A search by member ID, SSN or name returns the whole family: the backend
 * widens any hit to the subscriber and every dependant sharing that
 * subscriber. The screen then shows one card per family with the people as
 * radio buttons across the top — everyone visible at once, no scrolling to
 * discover a dependant — and the selected person's details in a compact grid
 * below. The two history tables sit side by side so the card stays inside one
 * viewport on a normal display.
 */

const panel = { background: '#1c2438', borderRadius: '8px', overflow: 'hidden' };
const labelStyle = {
  fontSize: '10.5px', color: '#64748b', textTransform: 'uppercase',
  letterSpacing: '0.05em', margin: '0 0 3px 0'
};
const valueStyle = { margin: 0, fontSize: '13.5px', color: '#f8fafc', fontWeight: '500' };

function Field({ label, value, hint }) {
  return (
    <div>
      <p style={labelStyle}>{label}</p>
      <p style={valueStyle}>{value || 'N/A'}</p>
      {hint && (
        <p style={{ margin: '2px 0 0 0', fontSize: '10px', color: '#475569' }}>{hint}</p>
      )}
    </div>
  );
}

/**
 * One labelled block of fields.
 *
 * The card previously put every field in a single flat grid, which worked when
 * there were ten of them and stops working at thirty: an operator scanning for
 * a ZIP has no idea which third of the block to look in. Grouping costs a line
 * of heading each and makes the card scannable rather than merely complete.
 */
function Section({ title, children }) {
  return (
    <div style={{ padding: '14px 20px 4px 20px' }}>
      <p style={{
        margin: '0 0 10px 0', fontSize: '11px', fontWeight: 600, color: '#64748b',
        textTransform: 'uppercase', letterSpacing: '0.06em'
      }}>
        {title}
      </p>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
        gap: '14px 20px',
        paddingBottom: '14px',
        borderBottom: '1px solid #334155'
      }}>
        {children}
      </div>
    </div>
  );
}

/**
 * Group a flat member list into families.
 *
 * Subscribers head a family; dependants attach through subscriber_id. A
 * dependant whose subscriber is still pending forms its own single-person
 * group rather than disappearing.
 */
function groupFamilies(members) {
  const families = new Map();
  const orphans = [];

  members.forEach((m) => {
    if (m.member_type === 'SUB') {
      if (!families.has(m.id)) families.set(m.id, { subscriber: m, dependants: [] });
      else families.get(m.id).subscriber = m;
    }
  });
  members.forEach((m) => {
    if (m.member_type !== 'SUB') {
      const home = m.subscriber_id && families.get(m.subscriber_id);
      if (home) home.dependants.push(m);
      else orphans.push({ subscriber: null, dependants: [m] });
    }
  });

  return [...families.values(), ...orphans];
}

function FamilyCard({ family }) {
  const people = useMemo(
    () => [family.subscriber, ...family.dependants].filter(Boolean),
    [family]
  );
  const [selectedId, setSelectedId] = useState(people[0]?.id);

  useEffect(() => {
    setSelectedId(people[0]?.id);
  }, [people]);

  const person = people.find((p) => p.id === selectedId) || people[0];
  if (!person) return null;

  const headName = family.subscriber
    ? family.subscriber.full_name
    : `${person.full_name} (subscriber not yet on file)`;

  return (
    <div style={{ ...panel, marginBottom: '20px' }}>
      {/* Family header with the radio strip: subscriber and every dependant
          are always visible here, whatever is selected below. */}
      <div style={{ padding: '14px 20px', borderBottom: '1px solid #334155' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <h2 style={{ fontSize: '16px', fontWeight: '600', margin: 0, color: '#f8fafc' }}>
            {headName}
            <span style={{ fontSize: '12.5px', color: '#94a3b8', fontWeight: 'normal', marginLeft: '10px' }}>
              {people.length === 1 ? '1 person' : `${people.length} people`} on file
            </span>
          </h2>
          <span style={{
            padding: '3px 9px', borderRadius: '4px', fontSize: '11.5px', fontWeight: '600',
            background: person.coverage_status === 'ACTIVE' ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
            color: person.coverage_status === 'ACTIVE' ? '#10b981' : '#ef4444'
          }}>
            {person.coverage_status}
          </span>
        </div>

        <div role="radiogroup" aria-label="Family members" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px' }}>
          {people.map((p) => {
            const active = p.id === person.id;
            return (
              <label
                key={p.id}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '7px',
                  padding: '7px 12px', borderRadius: '6px', cursor: 'pointer',
                  border: `1px solid ${active ? '#0ea5e9' : '#334155'}`,
                  background: active ? 'rgba(14,165,233,0.12)' : '#0f172a'
                }}
              >
                <input
                  type="radio"
                  name={`family-${family.subscriber ? family.subscriber.id : person.id}`}
                  checked={active}
                  onChange={() => setSelectedId(p.id)}
                  style={{ accentColor: '#0ea5e9' }}
                />
                <span style={{ fontSize: '13px', color: active ? '#e0f2fe' : '#cbd5e1', fontWeight: active ? 600 : 400 }}>
                  {p.full_name}
                </span>
                <span style={{ fontSize: '10.5px', color: '#64748b', textTransform: 'uppercase' }}>
                  {p.member_type === 'SUB' ? 'Subscriber' : (p.relationship_display || 'Dependent')}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Selected person: one dense demographics grid. */}
      {/* Identity and demographics.
          The Member ID box used to render person.member_id directly and showed
          N/A on every row for any sponsor that identifies its members by SSN —
          which for some sponsors is every row of every file, because such a
          sponsor sends NM108=34 and no carrier-assigned identifier at all. The
          server now resolves a display identifier and says which kind it is, so
          the box always holds something an operator can quote and the caption
          underneath keeps it honest about what they are looking at. */}
      <Section title="Identity">
        <Field label="Member ID" value={person.display_member_id} hint={person.member_id_source} />
        {/* Masked, always. No screen renders nine digits, so the API never sends them. */}
        <Field label="SSN" value={person.masked_ssn} />
        <Field label="Subscriber #" value={person.subscriber_number} />
        <Field label="Group" value={person.group_number} />
        <Field label="Local" value={person.local} />
        <Field label="Class" value={person.class_code} />
        <Field label="Plan Code" value={person.plan_code} />
        <Field
          label="Relationship"
          value={person.member_type === 'SUB' ? 'Self' : person.relationship_display}
        />
        {person.member_type !== 'SUB' && (
          <Field label="Subscriber" value={person.subscriber_name || headName} />
        )}
      </Section>

      <Section title="Personal">
        <Field label="First Name" value={person.first_name} />
        <Field label="Middle Name" value={person.middle_name} />
        <Field label="Last Name" value={person.last_name} />
        <Field label="Suffix" value={person.name_suffix} />
        <Field label="Date of Birth" value={displayDate(person.date_of_birth_display, person.date_of_birth, 'N/A')} />
        <Field label="Gender" value={person.gender_code} />
        {person.date_of_death && (
          <Field label="Date of Death" value={displayDate(person.date_of_death_display, person.date_of_death, 'N/A')} />
        )}
      </Section>

      <Section title="Address and contact">
        <Field label="Address 1" value={person.address1} />
        <Field label="Address 2" value={person.address2} />
        <Field label="City" value={person.city} />
        <Field label="State" value={person.state} />
        <Field label="ZIP" value={person.postal_code} />
        <Field label="Phone" value={person.phone_display} />
        <Field label="Email" value={person.email} />
      </Section>

      {/* The three INS status codes and the file provenance. Parsed since the
          first version and stored ever since, but never rendered, so a question
          the database could answer needed a database client to answer it. */}
      <Section title="Status and provenance">
        <Field label="Benefit Status" value={person.benefit_status_code} />
        <Field label="Employment Status" value={person.employment_status_code} />
        <Field label="Student Status" value={person.student_status_code} />
        <Field label="Coverage Status" value={person.coverage_status} />
        <Field
          label="First Seen"
          value={person.first_seen ? `${person.first_seen.file_date_display || '—'}` : ''}
          hint={person.first_seen ? person.first_seen.name : null}
        />
        <Field
          label="Last Seen"
          value={person.last_seen ? `${person.last_seen.file_date_display || '—'}` : ''}
          hint={person.last_seen ? person.last_seen.name : null}
        />
      </Section>

      {/* Recent monitored changes, in the card rather than only on the changes
          screen. The question somebody asks when they pull up a member is
          usually "what moved recently", and making them leave the card to find
          out is a worse answer than five rows here. */}
      {person.recent_changes && person.recent_changes.length > 0 && (
        <div style={{ padding: '4px 20px 16px 20px', borderBottom: '1px solid #334155' }}>
          <h3 style={{ fontSize: '13px', fontWeight: 600, color: '#e2e8f0', margin: '0 0 8px 0' }}>
            Recent Changes
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {person.recent_changes.map((change) => (
              <div
                key={change.id}
                style={{
                  display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap',
                  padding: '7px 10px', borderRadius: '6px', background: '#0f172a',
                  border: '1px solid #263149'
                }}
              >
                <span style={{
                  padding: '1px 7px', borderRadius: '4px', fontSize: '10px', fontWeight: 600,
                  background: change.severity === 'CRITICAL' ? 'rgba(239,68,68,0.12)'
                    : change.severity === 'REVIEW' ? 'rgba(245,158,11,0.12)' : 'rgba(14,165,233,0.12)',
                  color: change.severity === 'CRITICAL' ? '#f87171'
                    : change.severity === 'REVIEW' ? '#fbbf24' : '#38bdf8'
                }}>
                  {change.severity}
                </span>
                <span style={{ fontSize: '12.5px', color: '#e2e8f0', minWidth: '130px' }}>
                  {change.field_label}
                </span>
                <span style={{ fontSize: '12px', color: '#fca5a5', textDecoration: 'line-through' }}>
                  {change.old_display || '(blank)'}
                </span>
                <span style={{ fontSize: '12px', color: '#475569' }}>&rarr;</span>
                <span style={{ fontSize: '12px', color: '#6ee7b7' }}>
                  {change.new_display || '(blank)'}
                </span>
                <span style={{ fontSize: '11px', color: '#64748b', marginLeft: 'auto' }}>
                  {change.previous_file_date_display || '—'} to {change.current_file_date_display || '—'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Histories side by side, so the whole card fits one viewport. Each
          table scrolls internally past ten-odd rows instead of stretching
          the page. */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px', padding: '16px 20px' }}>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <h3 style={{ fontSize: '13px', fontWeight: '600', color: '#e2e8f0', margin: 0 }}>File Appearances</h3>
            <span style={{ fontSize: '11px', background: '#334155', padding: '2px 8px', borderRadius: '10px', color: '#cbd5e1' }}>
              {person.daily_statuses ? person.daily_statuses.length : 0}
            </span>
          </div>
          <div className="table-container" style={{ maxHeight: '240px', overflowY: 'auto' }}>
            <table className="dashboard-table" style={{ fontSize: '12.5px' }}>
              <thead>
                <tr>
                  <th>DATE</th>
                  <th>FILE</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {person.daily_statuses && person.daily_statuses.length > 0 ? (
                  person.daily_statuses.map((s) => (
                    <tr key={s.id}>
                      <td>{displayDate(s.status_date_display, s.status_date)}</td>
                      <td style={{ maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={s.file_name}>
                        {s.file_name}
                      </td>
                      <td>
                        <span style={{
                          padding: '2px 7px', borderRadius: '4px', fontSize: '10.5px', fontWeight: '600',
                          background: s.change_type === 'ADDED' ? 'rgba(16,185,129,0.1)'
                            : s.change_type === 'TERMINATED' ? 'rgba(239,68,68,0.1)'
                            : s.change_type === 'CHANGED' ? 'rgba(245,158,11,0.1)' : 'rgba(148,163,184,0.1)',
                          color: s.change_type === 'ADDED' ? '#10b981'
                            : s.change_type === 'TERMINATED' ? '#ef4444'
                            : s.change_type === 'CHANGED' ? '#f59e0b' : '#94a3b8'
                        }}>
                          {s.change_type}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan="3" style={{ textAlign: 'center', padding: '16px', color: '#64748b' }}>No file history.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h3 style={{ fontSize: '13px', fontWeight: '600', color: '#e2e8f0', margin: '0 0 8px 0' }}>Plan Eligibility</h3>
          <div className="table-container" style={{ maxHeight: '240px', overflowY: 'auto' }}>
            <table className="dashboard-table" style={{ fontSize: '12.5px' }}>
              <thead>
                <tr>
                  <th>PLAN</th>
                  <th>EFFECTIVE</th>
                  <th>TERMINATION</th>
                </tr>
              </thead>
              <tbody>
                {person.eligibility_history && person.eligibility_history.length > 0 ? (
                  person.eligibility_history.map((e) => (
                    <tr key={e.id}>
                      <td>
                        <span style={{ fontWeight: '500', color: '#f8fafc' }}>{e.plan_code || 'N/A'}</span>
                        <span style={{ fontSize: '11px', color: '#94a3b8', marginLeft: '6px' }}>({e.insurance_line_code})</span>
                      </td>
                      <td style={{ color: '#10b981' }}>{displayDate(e.effective_date_display, e.effective_date)}</td>
                      <td style={{ color: e.termination_date ? '#ef4444' : '#94a3b8' }}>
                        {e.termination_date ? displayDate(e.termination_date_display, e.termination_date) : 'Open (Active)'}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan="3" style={{ textAlign: 'center', padding: '16px', color: '#64748b' }}>No eligibility history.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function MemberSearch() {
  const { user } = useAuth();
  const clientId = user?.clientId ?? null;

  const [searchQuery, setSearchQuery] = useState('');
  const [members, setMembers] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [hasSearched, setHasSearched] = useState(false);

  // Part 7: results belong to the client they were fetched under. Leaving
  // them on screen after a plan switch would show one client's members under
  // another client's name.
  useEffect(() => {
    setMembers([]);
    setError(null);
    setHasSearched(false);
  }, [clientId]);

  const families = useMemo(() => groupFamilies(members), [members]);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsLoading(true);
    setError(null);
    setHasSearched(true);

    try {
      const data = await searchMember(searchQuery);
      setMembers(Array.isArray(data) ? data : []);
    } catch (err) {
      setMembers([]);
      if (err.response && err.response.status === 404) {
        // Genuinely no such member; a malformed query comes back 400 and is
        // reported as the input problem it is.
      } else {
        setError(describeError(err));
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="dashboard-content">
      <div className="dashboard-header">
        <h1>Members</h1>
        <p>Search by Member ID, SSN or name. A match brings back the whole family — the subscriber and every dependant — selectable below without scrolling.</p>
      </div>

      <div style={{ background: '#1c2438', padding: '20px 24px', borderRadius: '8px', marginBottom: '20px' }}>
        <form onSubmit={handleSearch} style={{ display: 'flex', gap: '16px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: '260px', maxWidth: '420px' }}>
            <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '8px' }}>
              MEMBER ID, SSN, FIRST NAME OR LAST NAME
            </label>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Enter Member ID, SSN or name"
              style={{
                width: '100%', padding: '11px 14px', background: '#0f172a',
                border: '1px solid #334155', borderRadius: '6px', color: '#fff', fontSize: '14px'
              }}
            />
          </div>
          <button
            type="submit"
            disabled={isLoading || !searchQuery.trim()}
            style={{
              padding: '11px 24px', background: '#0ea5e9', color: '#fff', border: 'none',
              borderRadius: '6px', fontSize: '14px', fontWeight: '600',
              cursor: (isLoading || !searchQuery.trim()) ? 'not-allowed' : 'pointer',
              opacity: (isLoading || !searchQuery.trim()) ? 0.7 : 1
            }}
          >
            {isLoading ? 'Searching…' : 'Search'}
          </button>
        </form>
      </div>

      {error && (
        <div style={{ padding: '14px', background: '#451a1a', border: '1px solid #7f1d1d', borderRadius: '8px', color: '#fca5a5', marginBottom: '20px' }}>
          {error}
        </div>
      )}

      {hasSearched && !isLoading && !error && families.length === 0 && (
        <div style={{ textAlign: 'center', padding: '40px', background: '#1c2438', borderRadius: '8px', color: '#94a3b8' }}>
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: '14px', opacity: 0.5 }}><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <p>No members found with that Member ID, SSN or name.</p>
        </div>
      )}

      {families.map((family, idx) => (
        <FamilyCard key={family.subscriber ? family.subscriber.id : `orphan-${idx}`} family={family} />
      ))}
    </div>
  );
}
