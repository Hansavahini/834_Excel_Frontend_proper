import React from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../common/Card';
import { Table, TableHeader, TableBody, TableHead, TableRow } from '../common/Table';
import { Button } from '../common/Button';
import MappingRow from './MappingRow';

const SOURCE_COLUMNS = [
  'First Name',
  'Last Name',
  'DOB',
  'Gender',
  'Member ID',
  'Middle Name',
  'Address',
  'City',
  'State',
  'Zip Code'
];

const MappingSchema = ({ availableSegments, mappings, onMappingChange, onReset }) => {
  return (
    <Card className="mt-6">
      <CardHeader className="flex flex-row items-start justify-between pb-4 border-b border-gray-100">
        <div>
          <CardTitle>Data Mapping Schema</CardTitle>
          <CardDescription>Map source columns to target EDI 834 segments and elements.</CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onReset}>
            RESET
          </Button>
          <Button size="sm" className="bg-[#111827] text-white">
            MAPPING
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-1/3">Source Column Name</TableHead>
              <TableHead className="w-1/3">Target EDI Segment</TableHead>
              <TableHead className="w-1/3">Target EDI Element</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {SOURCE_COLUMNS.map((column) => (
              <MappingRow 
                key={column} 
                sourceColumn={column}
                mapping={mappings[column] || { segment: '', element: '' }}
                availableSegments={availableSegments}
                onMappingChange={onMappingChange}
              />
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
};

export default MappingSchema;
