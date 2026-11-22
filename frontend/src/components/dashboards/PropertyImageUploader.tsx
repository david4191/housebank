import { useState } from 'react';
import { Upload } from 'lucide-react';
import { useUploadPropertyImagesMutation } from '../../redux/housebank.ts';

const MAX_PROPERTY_IMAGE_SIZE = 2 * 1024 * 1024;
const ALLOWED_IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

function getErrorMessage(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  if ('data' in error) return getErrorMessage(error.data);

  if ('message' in error && typeof error.message === 'string') return error.message;
  if ('errors' in error && error.errors && typeof error.errors === 'object') {
    return Object.values(error.errors)
      .flat()
      .find((message): message is string => typeof message === 'string');
  }
  return undefined;
}

interface PropertyImageUploaderProps {
  propertyId: number | string;
  initialNotice?: string;
}

const PropertyImageUploader = ({ propertyId, initialNotice }: PropertyImageUploaderProps) => {
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploadMessage, setUploadMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(
    () => (initialNotice ? { type: 'error', text: initialNotice } : null)
  );
  const [uploadPropertyImages, { isLoading: uploadingImages }] = useUploadPropertyImagesMutation();

  const handleUploadImages = async () => {
    if (uploadFiles.length === 0) return;

    const formData = new FormData();
    uploadFiles.forEach((file) => formData.append('images', file));
    const result = await uploadPropertyImages({ id: propertyId, formData });

    if ('error' in result) {
      setUploadMessage({
        type: 'error',
        text: getErrorMessage(result.error) || 'Could not upload these photos. Please try again.',
      });
      return;
    }

    setUploadFiles([]);
    setUploadMessage({ type: 'success', text: 'Photos uploaded successfully.' });
  };

  return (
    <>
      <div className="flex flex-col gap-3 border-t border-gray-100 p-4 sm:flex-row sm:items-center">
        <label className="flex-1 text-sm text-gray-600">
          <span className="mb-1 block font-medium text-gray-700">Add property photos</span>
          <span className="mb-2 block text-xs text-gray-500">JPG, PNG, or WEBP; up to 2 MB per image.</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            multiple
            onChange={(event) => {
              const files = Array.from(event.target.files || []);
              const invalidFile = files.find((file) => {
                const extension = file.name.split('.').pop()?.toLowerCase();
                return !extension || !ALLOWED_IMAGE_EXTENSIONS.has(extension);
              });
              const oversizedFile = files.find((file) => file.size > MAX_PROPERTY_IMAGE_SIZE);
              if (files.length > 15) {
                setUploadFiles([]);
                setUploadMessage({ type: 'error', text: 'You can upload at most 15 images at a time.' });
                event.target.value = '';
                return;
              }
              if (invalidFile) {
                setUploadFiles([]);
                setUploadMessage({ type: 'error', text: 'Choose JPG, PNG, or WEBP images only.' });
                event.target.value = '';
                return;
              }
              if (oversizedFile) {
                setUploadFiles([]);
                setUploadMessage({ type: 'error', text: 'Each image must be 2 MB or smaller.' });
                event.target.value = '';
                return;
              }
              setUploadFiles(files);
              setUploadMessage(null);
            }}
            className="block w-full text-sm text-gray-600 file:mr-3 file:rounded-md file:border-0 file:bg-gray-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-gray-700"
          />
        </label>
        <button
          type="button"
          onClick={handleUploadImages}
          disabled={uploadFiles.length === 0 || uploadingImages}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#58745A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#49634B] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Upload className="h-4 w-4" />
          {uploadingImages ? 'Uploading…' : 'Upload photos'}
        </button>
      </div>
      {uploadMessage && (
        <p
          role={uploadMessage.type === 'error' ? 'alert' : 'status'}
          className={`px-4 pb-4 text-sm ${uploadMessage.type === 'error' ? 'text-red-700' : 'text-green-700'}`}
        >
          {uploadMessage.text}
        </p>
      )}
    </>
  );
};

export default PropertyImageUploader;
