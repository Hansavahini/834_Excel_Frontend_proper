import React, { useRef } from 'react';
import { Button } from '../common/Button';

const UploadCard = ({ onFileSelect, onValidate, isUploading, isValidating, uploadedFile }) => {
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      onFileSelect(file);
    }
  };

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h2 className="text-[15px] font-semibold text-[#111827]">Upload 834 File</h2>
        <p className="text-[12px] text-gray-500 mt-1">Select a valid 834 or TXT file to begin validation.</p>
      </div>
      <div className="flex items-center gap-3">
        <input 
          type="file" 
          ref={fileInputRef} 
          onChange={handleFileChange} 
          accept=".834,.txt"
          className="hidden"
        />
        <Button 
          variant="outline" 
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading || isValidating}
        >
          {isUploading ? 'UPLOADING...' : 'UPLOAD 834'}
        </Button>
        <Button 
          onClick={onValidate}
          disabled={!uploadedFile || isValidating || uploadedFile.status === 'VALIDATED'}
          className={uploadedFile?.status === 'VALIDATED' ? 'bg-[#059669] hover:bg-[#059669]' : 'bg-gray-400'}
        >
          {isValidating ? 'VALIDATING...' : 'VALIDATE'}
        </Button>
      </div>
    </div>
  );
};

export default UploadCard;
