import React from 'react';

const SegmentDropdown = ({ segments, value, onChange }) => {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full h-8 px-2 rounded border border-gray-300 text-[12px] focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white"
    >
      <option value="">Select Segment...</option>
      {Object.keys(segments).map((segKey) => (
        <option key={segKey} value={segKey}>
          {segKey}
        </option>
      ))}
    </select>
  );
};

export default SegmentDropdown;
