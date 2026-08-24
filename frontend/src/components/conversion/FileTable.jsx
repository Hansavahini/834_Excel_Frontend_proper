import React from 'react';

const FileTable = ({ file }) => {
  if (!file) return null;

  return (
    <div className="card" style={{ padding: 0, overflow: "hidden", marginBottom: "16px", marginTop: "16px" }}>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th>FILE NAME</th>
              <th>DATE</th>
              <th>STATUS</th>
              <th>RECORDS</th>
              <th>ACTION</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="num" style={{ color: "var(--ink)" }}>{file.fileName}</td>
              <td className="num" style={{ color: "var(--ink-2)" }}>{file.uploadDate}</td>
              <td>
                {file.status === 'VALIDATED' ? (
                  <span className="tag ok">VALIDATED</span>
                ) : file.status === 'PENDING' ? (
                  <span className="tag work">PENDING</span>
                ) : (
                  <span className="tag bad">FAILED</span>
                )}
              </td>
              <td className="num" style={{ color: "var(--ink)" }}>{file.records} Members</td>
              <td>
                <button type="button" className="btn-eye" title="View / Edit Code">
                  <svg viewBox="0 0 24 24">
                    <path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z" />
                  </svg>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default FileTable;
