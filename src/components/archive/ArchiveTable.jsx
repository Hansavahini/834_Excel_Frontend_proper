import React from 'react';

const ArchiveTable = ({ history }) => {
  const getStatusBadge = (status) => {
    switch (status) {
      case 'COMPLETED':
      case 'ARCHIVED':
        return <span className="tag ok">{status}</span>;
      case 'FAILED':
        return <span className="tag bad">{status}</span>;
      default:
        return <span className="tag idle">{status}</span>;
    }
  };

  return (
    <div className="card" style={{ padding: 0, overflow: "hidden", marginBottom: "16px" }}>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th>FILE NAME</th>
              <th>UPLOAD DATE</th>
              <th>CONVERSION DATE</th>
              <th>STATUS</th>
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {history.length === 0 ? (
              <tr>
                <td colSpan="5" style={{ padding: "26px", textAlign: "center", color: "var(--ink-3)" }}>
                  No archived files found.
                </td>
              </tr>
            ) : (
              history.map((file) => (
                <tr key={file.id}>
                  <td className="num" style={{ color: "var(--ink)" }}>{file.fileName}</td>
                  <td className="num" style={{ color: "var(--ink-2)" }}>{file.uploadDate}</td>
                  <td className="num" style={{ color: "var(--ink-2)" }}>{file.conversionDate}</td>
                  <td>{getStatusBadge(file.status)}</td>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <button type="button" className="btn-eye" title="View">
                        <svg viewBox="0 0 24 24">
                          <path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z" />
                        </svg>
                      </button>
                      <button type="button" className="btn-download" title="Download">
                        <svg viewBox="0 0 24 24">
                          <path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ArchiveTable;
