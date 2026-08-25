import React, { useState } from 'react';
import { describeError, searchMember } from '../services/api';

export default function MemberSearch() {
  const [searchQuery, setSearchQuery] = useState('');
  const [members, setMembers] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [activeTab, setActiveTab] = useState('SUB');

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsLoading(true);
    setError(null);
    setHasSearched(true);

    try {
      // Goes through the shared client, so the selected client travels with the
      // request and the backend can scope the search to it. The backend also
      // filters on the authenticated owner, which this endpoint previously did
      // not do at all.
      const data = await searchMember(searchQuery);
      setMembers(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err.response && err.response.status === 404) {
        setMembers([]);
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
        <h1>Member Search & Database Verification</h1>
        <p>Verify that X12 data was perfectly extracted and stored in the core database regardless of Excel generation.</p>
      </div>

      <div style={{ background: '#1c2438', padding: '24px', borderRadius: '8px', marginBottom: '24px' }}>
        <form onSubmit={handleSearch} style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
          <div style={{ flex: 1, maxWidth: '400px' }}>
            <label style={{ display: 'block', fontSize: '12px', color: '#94a3b8', marginBottom: '8px' }}>
              SOCIAL SECURITY NUMBER OR MEMBER ID
            </label>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Enter SSN or Member ID"
              style={{
                width: '100%',
                padding: '12px 16px',
                background: '#0f172a',
                border: '1px solid #334155',
                borderRadius: '6px',
                color: '#fff',
                fontSize: '15px'
              }}
            />
          </div>
          <button
            type="submit"
            disabled={isLoading || !searchQuery.trim()}
            style={{
              padding: '12px 24px',
              background: '#0ea5e9',
              color: '#fff',
              border: 'none',
              borderRadius: '6px',
              fontSize: '14px',
              fontWeight: '600',
              cursor: (isLoading || !searchQuery.trim()) ? 'not-allowed' : 'pointer',
              marginTop: '22px',
              opacity: (isLoading || !searchQuery.trim()) ? 0.7 : 1
            }}
          >
            {isLoading ? 'Searching...' : 'Search Database'}
          </button>
        </form>
      </div>

      {error && (
        <div style={{ padding: '16px', background: '#451a1a', border: '1px solid #7f1d1d', borderRadius: '8px', color: '#fca5a5', marginBottom: '24px' }}>
          {error}
        </div>
      )}

      {hasSearched && !isLoading && !error && members.length === 0 && (
        <div style={{ textAlign: 'center', padding: '48px', background: '#1c2438', borderRadius: '8px', color: '#94a3b8' }}>
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: '16px', opacity: 0.5 }}><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <p>No members found with that SSN or Member ID.</p>
        </div>
      )}

      {members.length > 0 && (
        <div style={{ display: 'flex', gap: '24px', marginBottom: '24px', padding: '16px 24px', background: '#1c2438', borderRadius: '8px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: activeTab === 'SUB' ? '#0ea5e9' : '#e2e8f0', cursor: 'pointer', fontWeight: activeTab === 'SUB' ? '600' : '400' }}>
            <input 
              type="radio" 
              name="memberType" 
              value="SUB" 
              checked={activeTab === 'SUB'} 
              onChange={() => setActiveTab('SUB')}
              style={{ cursor: 'pointer' }}
            />
            Subscriber
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: activeTab === 'DEP' ? '#0ea5e9' : '#e2e8f0', cursor: 'pointer', fontWeight: activeTab === 'DEP' ? '600' : '400' }}>
            <input 
              type="radio" 
              name="memberType" 
              value="DEP" 
              checked={activeTab === 'DEP'} 
              onChange={() => setActiveTab('DEP')}
              style={{ cursor: 'pointer' }}
            />
            Dependent
          </label>
        </div>
      )}

      {hasSearched && !isLoading && !error && members.length > 0 && members.filter(m => m.member_type === activeTab).length === 0 && (
        <div style={{ textAlign: 'center', padding: '48px', background: '#1c2438', borderRadius: '8px', color: '#94a3b8' }}>
          <p>No {activeTab === 'SUB' ? 'Subscriber' : 'Dependent'} information found for this member.</p>
        </div>
      )}

      {members.filter(m => m.member_type === activeTab).map((member) => (
        <div key={member.id} style={{ marginBottom: '32px' }}>
          {/* Demographics Card */}
          <div style={{ background: '#1c2438', borderRadius: '8px', overflow: 'hidden', marginBottom: '24px' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #334155', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: '18px', fontWeight: '600', margin: 0, color: '#f8fafc' }}>
                {member.full_name} 
                <span style={{ fontSize: '14px', color: '#94a3b8', fontWeight: 'normal', marginLeft: '12px' }}>
                  ({member.member_type === 'SUB' ? 'Subscriber' : 'Dependent'})
                </span>
              </h2>
              <div style={{ display: 'flex', gap: '12px' }}>
                <span style={{ padding: '4px 10px', background: member.coverage_status === 'ACTIVE' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)', color: member.coverage_status === 'ACTIVE' ? '#10b981' : '#ef4444', borderRadius: '4px', fontSize: '12px', fontWeight: '600' }}>
                  {member.coverage_status}
                </span>
              </div>
            </div>
            
            <div style={{ padding: '24px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '24px' }}>
              <div>
                <p style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 4px 0' }}>Member ID</p>
                <p style={{ margin: 0, fontSize: '14px', color: '#f8fafc', fontWeight: '500' }}>{member.member_id || 'N/A'}</p>
              </div>
              <div>
                <p style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 4px 0' }}>Date of Birth</p>
                <p style={{ margin: 0, fontSize: '14px', color: '#f8fafc', fontWeight: '500' }}>{member.date_of_birth || 'N/A'}</p>
              </div>
              <div>
                <p style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 4px 0' }}>Gender</p>
                <p style={{ margin: 0, fontSize: '14px', color: '#f8fafc', fontWeight: '500' }}>{member.gender_code || 'N/A'}</p>
              </div>
              <div>
                <p style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 4px 0' }}>Plan Code</p>
                <p style={{ margin: 0, fontSize: '14px', color: '#f8fafc', fontWeight: '500' }}>{member.plan_code || 'N/A'}</p>
              </div>
            </div>
          </div>

          {/* History Table */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#1e293b', margin: 0 }}>File Appearance History</h3>
            <span style={{ fontSize: '12px', background: '#334155', padding: '4px 10px', borderRadius: '12px', color: '#cbd5e1' }}>
              Total Appearances: {member.daily_statuses ? member.daily_statuses.length : 0}
            </span>
          </div>
          <div className="table-container">
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th>FILE DATE</th>
                  <th>SOURCE X12 FILE</th>
                  <th>STATUS IN FILE</th>
                  <th>CHANGED FIELDS</th>
                </tr>
              </thead>
              <tbody>
                {member.daily_statuses && member.daily_statuses.length > 0 ? (
                  member.daily_statuses.map((status) => (
                    <tr key={status.id}>
                      <td>{status.status_date_display}</td>
                      <td>{status.file_name}</td>
                      <td>
                        <span style={{
                          padding: '3px 8px',
                          borderRadius: '4px',
                          fontSize: '11px',
                          fontWeight: '600',
                          background: status.change_type === 'ADDED' ? 'rgba(16, 185, 129, 0.1)' : 
                                      status.change_type === 'TERMINATED' ? 'rgba(239, 68, 68, 0.1)' : 
                                      status.change_type === 'CHANGED' ? 'rgba(245, 158, 11, 0.1)' : 'rgba(148, 163, 184, 0.1)',
                          color: status.change_type === 'ADDED' ? '#10b981' : 
                                 status.change_type === 'TERMINATED' ? '#ef4444' : 
                                 status.change_type === 'CHANGED' ? '#f59e0b' : '#94a3b8'
                        }}>
                          {status.change_type}
                        </span>
                      </td>
                      <td style={{ color: '#94a3b8', fontSize: '13px' }}>
                        {status.changed_fields && Object.keys(status.changed_fields).length > 0 
                          ? Object.keys(status.changed_fields).join(', ') 
                          : 'None'}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="4" style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>No file history found for this member.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {/* Eligibility History Table */}
          <div style={{ marginTop: '32px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#1e293b', marginBottom: '16px' }}>Plan Eligibility & Dates</h3>
            <div className="table-container">
              <table className="dashboard-table">
                <thead>
                  <tr>
                    <th>PLAN / LINE</th>
                    <th>EFFECTIVE DATE</th>
                    <th>TERMINATION DATE</th>
                    <th>SOURCE FILE</th>
                  </tr>
                </thead>
                <tbody>
                  {member.eligibility_history && member.eligibility_history.length > 0 ? (
                    member.eligibility_history.map((elig) => (
                      <tr key={elig.id}>
                        <td>
                          <span style={{ fontWeight: '500', color: '#f8fafc' }}>{elig.plan_code || 'N/A'}</span>
                          <span style={{ fontSize: '12px', color: '#94a3b8', marginLeft: '8px' }}>({elig.insurance_line_code})</span>
                        </td>
                        <td style={{ color: '#10b981', fontWeight: '500' }}>{elig.effective_date}</td>
                        <td style={{ color: elig.termination_date ? '#ef4444' : '#94a3b8' }}>
                          {elig.termination_date || 'Open (Active)'}
                        </td>
                        <td style={{ color: '#94a3b8', fontSize: '13px' }}>{elig.source_file_name}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="4" style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>No eligibility history found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
