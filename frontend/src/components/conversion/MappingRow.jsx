import React from 'react';
import { TableRow, TableCell } from '../common/Table';
import SegmentDropdown from './SegmentDropdown';
import ElementDropdown from './ElementDropdown';

const MappingRow = ({ sourceColumn, mapping, availableSegments, onMappingChange }) => {
  const elementsForSegment = mapping.segment ? availableSegments[mapping.segment] : [];

  const handleSegmentChange = (segment) => {
    onMappingChange(sourceColumn, { segment, element: '' });
  };

  const handleElementChange = (element) => {
    onMappingChange(sourceColumn, { ...mapping, element });
  };

  return (
    <TableRow>
      <TableCell className="font-medium text-[13px]">{sourceColumn}</TableCell>
      <TableCell>
        <SegmentDropdown 
          segments={availableSegments} 
          value={mapping.segment} 
          onChange={handleSegmentChange} 
        />
      </TableCell>
      <TableCell>
        <ElementDropdown 
          elements={elementsForSegment} 
          value={mapping.element} 
          onChange={handleElementChange}
          disabled={!mapping.segment}
        />
      </TableCell>
    </TableRow>
  );
};

export default MappingRow;
