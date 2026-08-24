import React from 'react';

const ElementDropdown = ({ elements, value, onChange, disabled }) => {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled || !elements || elements.length === 0}
      className="w-full h-8 px-2 rounded border border-gray-300 text-[12px] focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white disabled:bg-gray-50 disabled:text-gray-400"
    >
      <option value="">Select Element...</option>
      {elements && elements.map((el, i) => {
        const val = typeof el === 'object' && el !== null ? el.id : el;
        const label = typeof el === 'object' && el !== null
          ? (el.name ? `${el.id} - ${el.name}` : el.id)
          : el;
        return (
          <option key={val || i} value={val}>
            {label}
          </option>
        );
      })}
    </select>
  );
};

export default ElementDropdown;
