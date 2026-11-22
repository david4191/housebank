// src/components/dashboards/company-dashboard/CompanyAddproperty.tsx
import { getMediaUrl } from '../../../utils/mediaUrl.ts';
import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, X, AlertCircle, ChevronLeft, CheckCircle, XCircle, Users } from 'lucide-react';
import CustomerHeader from './CustomerHeader';
import {
  useGetPropertyTypesQuery,
  useCreatePropertyMutation,
  useUploadPropertyImagesMutation,
  useGetMyCompanyAgentsQuery,
  useSetPropertyRealtorsMutation,
} from '../../../redux/housebank.ts';

const MAX_PROPERTY_IMAGE_SIZE = 2 * 1024 * 1024;
const ALLOWED_IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

interface ImageSlot {
  file: File | null;
  preview: string | null;
}

const NIGERIAN_STATES = [
  'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno',
  'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT - Abuja', 'Gombe',
  'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos',
  'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto',
  'Taraba', 'Yobe', 'Zamfara',
];

function imageUrl(relativePath: string | null | undefined) {
  return getMediaUrl(relativePath);
}

function initialsFor(name: string) {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

type Step = 'form' | 'assign' | 'success' | 'error';

/**
 * The old version of this page was a slick 3-step wizard that submitted
 * nothing real: Step 1 collected fields that don't exist anywhere in
 * this schema ("Facilities" x4, "Current Status", "Parking space") and
 * never called an API; Step 2's "Assign to Realtor" picked from a
 * hardcoded 5-entry AGENTS array (all named "Abubakar Isa"); Step 3's
 * success card showed a fabricated listing ("Rendez House Bay", a 4.6
 * star rating, three stock photos) no matter what was actually typed.
 *
 * This is the real flow: Step 1 is the same property-creation form
 * agents use (see agent-dashboard/AddProperty.tsx, same fields, same
 * useCreatePropertyMutation/useUploadPropertyImagesMutation calls),
 * Step 2 offers this company's actual roster (useGetMyCompanyAgentsQuery)
 * to assign one or more realtors, or leaves the listing under the company
 * account when none are picked. Step 3 confirms the property that was
 * actually created, no fabricated preview.
 */
const CompanyAddPropertyCreate = () => {
  const navigate = useNavigate();
  const { data: propertyTypes, isLoading: typesLoading } = useGetPropertyTypesQuery();
  const [createProperty, { isLoading: creating }] = useCreatePropertyMutation();
  const [uploadImages, { isLoading: uploadingImages }] = useUploadPropertyImagesMutation();
  const { data: roster, isLoading: rosterLoading } = useGetMyCompanyAgentsQuery();
  const [setPropertyRealtors, { isLoading: assigning }] = useSetPropertyRealtorsMutation();

  const [step, setStep] = useState<Step>('form');
  const [createdId, setCreatedId] = useState<number | string | null>(null);

  const [title, setTitle] = useState('');
  const [propertyTypeId, setPropertyTypeId] = useState('');
  const [listingType, setListingType] = useState<'sale' | 'rent' | 'investment' | ''>('');
  const [price, setPrice] = useState('');
  const [bedrooms, setBedrooms] = useState('');
  const [bathrooms, setBathrooms] = useState('');
  const [sizeSqm, setSizeSqm] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [description, setDescription] = useState('');

  const [mainImage, setMainImage] = useState<ImageSlot>({ file: null, preview: null });
  const [additionalImages, setAdditionalImages] = useState<ImageSlot[]>([
    { file: null, preview: null },
    { file: null, preview: null },
    { file: null, preview: null },
  ]);

  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);
  const [selectedAgentIds, setSelectedAgentIds] = useState<number[]>([]);
  const [assignError, setAssignError] = useState<string | null>(null);

  const mainImageInputRef = useRef<HTMLInputElement | null>(null);
  const additionalImageRefs = [
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
  ];

  const validateImage = (file: File) => {
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!extension || !ALLOWED_IMAGE_EXTENSIONS.has(extension)) return 'Choose a JPG, PNG, or WEBP image.';
    if (file.size > MAX_PROPERTY_IMAGE_SIZE) return 'Each image must be 2 MB or smaller.';
    return null;
  };

  const onMainImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const error = validateImage(file);
      if (error) {
        setPhotoUploadError(error);
        e.target.value = '';
        return;
      }
      setPhotoUploadError(null);
      setMainImage({ file, preview: URL.createObjectURL(file) });
    }
  };

  const onAdditionalImageChange = (e: React.ChangeEvent<HTMLInputElement>, index: number) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const error = validateImage(file);
    if (error) {
      setPhotoUploadError(error);
      e.target.value = '';
      return;
    }
    setPhotoUploadError(null);
    setAdditionalImages((prev) => {
      const updated = [...prev];
      updated[index] = { file, preview: URL.createObjectURL(file) };
      return updated;
    });
  };

  const removeMainImage = () => {
    setMainImage({ file: null, preview: null });
    setPhotoUploadError(null);
  };
  const removeAdditionalImage = (index: number) => {
    setPhotoUploadError(null);
    setAdditionalImages((prev) => {
      const updated = [...prev];
      updated[index] = { file: null, preview: null };
      return updated;
    });
  };

  const fieldError = (field: string) => errors[field]?.[0];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (photoUploadError) return;
    setErrors({});
    setSubmitError(null);

    const result: any = await createProperty({
      property_type_id: propertyTypeId,
      listing_type: listingType,
      title,
      price,
      address,
      city,
      state,
      description: description || undefined,
      bedrooms: bedrooms || undefined,
      bathrooms: bathrooms || undefined,
      size_sqm: sizeSqm || undefined,
    });

    if (result?.error) {
      const err = result.error;
      if (err?.errors) setErrors(err.errors);
      else setSubmitError(err?.message || 'Could not create this listing. Please try again.');
      return;
    }

    const newId = result.data?.id;
    const filesToUpload = [mainImage, ...additionalImages]
      .map((slot) => slot.file)
      .filter((f): f is File => !!f);

    if (newId && filesToUpload.length > 0) {
      const formData = new FormData();
      filesToUpload.forEach((f) => formData.append('images', f));
      const imageResult: any = await uploadImages({ id: newId, formData });
      if (imageResult?.error) {
        setPhotoUploadError(
          imageResult.error?.errors?.images?.[0] ||
          imageResult.error?.errors?.file?.[0] ||
          imageResult.error?.message ||
            'The property was created, but its photos could not be uploaded. Open the listing to retry.'
        );
      }
    }

    setCreatedId(newId);
    setStep('assign');
  };

  const handleAssign = async () => {
    setAssignError(null);
    if (createdId == null) {
      setStep('success');
      return;
    }
    if (selectedAgentIds.length === 0) {
      // Left with the company account, already the default from
      // creation, so there's nothing to send.
      setStep('success');
      return;
    }
    const result: any = await setPropertyRealtors({ id: createdId, agent_user_ids: selectedAgentIds });
    if (result?.error) {
      setAssignError(result.error?.message || 'Could not update the realtors assigned to this property.');
      return;
    }
    setStep('success');
  };

  return (
    <div className="flex flex-col h-full">
      <CustomerHeader />

      {step === 'form' && (
        <main className="flex-1 p-4 sm:p-6 bg-gray-50 overflow-auto">
          <div className="max-w-5xl mx-auto">
            <div className="flex items-center gap-2 mb-6">
              <button onClick={() => navigate('/company/property')} className="text-gray-400 hover:text-gray-600">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">List Property</h1>
            </div>

            <form onSubmit={handleCreate} className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6">
              {submitError && (
                <div className="mb-6 flex items-start space-x-2 bg-red-50 border border-red-200 rounded-lg p-3">
                  <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-red-700">{submitError}</p>
                </div>
              )}

              {photoUploadError && (
                <p role="alert" className="mb-4 text-sm text-red-700">{photoUploadError}</p>
              )}

              <p className="mb-3 text-xs text-gray-500">JPG, PNG, or WEBP; up to 2 MB per image.</p>

              <div className="grid gap-4 mb-8">
                <div className="relative">
                  <input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" ref={mainImageInputRef} onChange={onMainImageChange} className="hidden" />
                  <div
                    onClick={() => mainImageInputRef.current?.click()}
                    className="relative flex aspect-video w-full cursor-pointer items-center justify-center overflow-hidden rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 transition-colors hover:border-green-500"
                  >
                    {mainImage.preview ? (
                      <>
                        <img src={mainImage.preview} alt="Main property" className="w-full h-full object-cover rounded-lg" />
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); removeMainImage(); }}
                          className="absolute top-2 right-2 bg-white rounded-full p-1 shadow hover:bg-gray-100"
                        >
                          <X className="w-4 h-4 text-gray-600" />
                        </button>
                      </>
                    ) : (
                      <div className="text-center">
                        <Upload className="w-12 h-12 text-gray-400 mx-auto mb-2" />
                        <p className="text-gray-500 text-sm">Click to upload main image</p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  {additionalImages.map((img, index) => (
                    <div key={index} className="relative">
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                        ref={additionalImageRefs[index]}
                        onChange={(e) => onAdditionalImageChange(e, index)}
                        className="hidden"
                      />
                      <div
                        onClick={() => additionalImageRefs[index].current?.click()}
                        className="relative flex aspect-video w-full cursor-pointer items-center justify-center overflow-hidden rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 transition-colors hover:border-green-500"
                      >
                        {img.preview ? (
                          <>
                            <img src={img.preview} alt={`Additional ${index}`} className="w-full h-full object-cover rounded-lg" />
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); removeAdditionalImage(index); }}
                              className="absolute top-1 right-1 bg-white rounded-full p-0.5 shadow hover:bg-gray-100"
                            >
                              <X className="w-3.5 h-3.5 text-gray-600" />
                            </button>
                          </>
                        ) : (
                          <div className="text-center">
                            <Upload className="w-8 h-8 text-gray-400 mx-auto mb-1" />
                            <p className="text-gray-500 text-xs">Upload image</p>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h2 className="text-lg font-semibold text-gray-900 mb-2">Property Details</h2>
                <p className="text-sm text-gray-500 mb-6">
                  Company listings are approved automatically when submitted.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Property Name</label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Oakwood Luxury Apartment"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                    {fieldError('title') && <p className="text-xs text-red-600 mt-1">{fieldError('title')}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Property Type</label>
                    <select
                      value={propertyTypeId}
                      onChange={(e) => setPropertyTypeId(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent bg-white"
                    >
                      <option value="">{typesLoading ? 'Loading…' : 'Select type'}</option>
                      {(propertyTypes || []).map((t: any) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                    {fieldError('property_type_id') && <p className="text-xs text-red-600 mt-1">{fieldError('property_type_id')}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Listing Type</label>
                    <select
                      value={listingType}
                      onChange={(e) => setListingType(e.target.value as any)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent bg-white"
                    >
                      <option value="">Select listing type</option>
                      <option value="sale">For Sale</option>
                      <option value="rent">For Rent</option>
                      <option value="investment">Investment</option>
                    </select>
                    {fieldError('listing_type') && <p className="text-xs text-red-600 mt-1">{fieldError('listing_type')}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Price (₦)</label>
                    <input
                      type="number" min="0" value={price} onChange={(e) => setPrice(e.target.value)}
                      placeholder="6000000"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                    {fieldError('price') && <p className="text-xs text-red-600 mt-1">{fieldError('price')}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Bedrooms</label>
                    <input
                      type="number" min="0" value={bedrooms} onChange={(e) => setBedrooms(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Bathrooms</label>
                    <input
                      type="number" min="0" value={bathrooms} onChange={(e) => setBathrooms(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Size (sqm)</label>
                    <input
                      type="number" min="0" value={sizeSqm} onChange={(e) => setSizeSqm(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2">Address</label>
                    <input
                      type="text" value={address} onChange={(e) => setAddress(e.target.value)}
                      placeholder="5th Avenue, Gwarinpa"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                    {fieldError('address') && <p className="text-xs text-red-600 mt-1">{fieldError('address')}</p>}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">City</label>
                    <input
                      type="text" value={city} onChange={(e) => setCity(e.target.value)}
                      placeholder="Abuja"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                    {fieldError('city') && <p className="text-xs text-red-600 mt-1">{fieldError('city')}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">State</label>
                    <select
                      value={state} onChange={(e) => setState(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent bg-white"
                    >
                      <option value="">Select state</option>
                      {NIGERIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    {fieldError('state') && <p className="text-xs text-red-600 mt-1">{fieldError('state')}</p>}
                  </div>
                </div>

                <div className="mb-6">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Property Description</label>
                  <textarea
                    value={description} onChange={(e) => setDescription(e.target.value)}
                    rows={4}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={creating || uploadingImages}
                  className="w-full sm:w-auto px-6 py-2.5 text-white rounded-lg font-medium transition-colors disabled:opacity-50 bg-green-700 hover:bg-green-800"
                >
                  {creating || uploadingImages ? 'Submitting…' : 'Next: Assign a Realtor'}
                </button>
              </div>
            </form>
          </div>
        </main>
      )}

      {step === 'assign' && (
        <main className="flex-1 p-4 sm:p-6 bg-gray-50 overflow-auto">
          <div className="max-w-4xl mx-auto bg-white rounded-xl border border-gray-100 shadow-sm p-6 sm:p-8 space-y-8">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Assign Realtors</h2>
              <p className="text-sm text-gray-400 mt-1">
                Optional. Select one or more realtors from your roster, or leave the listing under your company.
              </p>
            </div>

            {assignError && (
              <div className="flex items-start space-x-2 bg-red-50 border border-red-200 rounded-lg p-3">
                <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-700">{assignError}</p>
              </div>
            )}

            {photoUploadError && (
              <div role="alert" className="flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 p-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-red-700">{photoUploadError}</p>
                {createdId != null && (
                  <button
                    type="button"
                    onClick={() => navigate(`/company/property-details/${createdId}`)}
                    className="shrink-0 text-sm font-medium text-red-800 underline"
                  >
                    Open listing to retry
                  </button>
                )}
              </div>
            )}

            {rosterLoading ? (
              <p className="text-sm text-gray-500">Loading your roster…</p>
            ) : (roster || []).length === 0 ? (
              <div className="text-center py-8">
                <Users className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                <p className="text-sm text-gray-500">
                  No realtors on your roster yet. This listing will stay under your company account.
                  You can reassign it anytime from Manage Realtor.
                </p>
              </div>
            ) : (
              <div className="flex gap-4 flex-wrap">
                {(roster || []).map((agent: any) => {
                  const avatar = imageUrl(agent.avatar_path);
                  const selected = selectedAgentIds.includes(agent.user_id);
                  return (
                    <button
                      key={agent.user_id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedAgentIds((current) =>
                        selected ? current.filter((id) => id !== agent.user_id) : [...current, agent.user_id]
                      )}
                      className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 w-36 transition-colors ${
                        selected ? 'border-green-500 bg-green-50' : 'border-gray-200 bg-white hover:border-gray-300'
                      }`}
                    >
                      {avatar ? (
                        <img src={avatar} alt={agent.full_name} className="w-16 h-16 rounded-full object-cover" />
                      ) : (
                        <div className="w-16 h-16 rounded-full bg-green-700 text-white flex items-center justify-center text-sm font-semibold">
                          {initialsFor(agent.full_name)}
                        </div>
                      )}
                      <span className="text-xs font-medium text-gray-700 text-center truncate w-full">{agent.full_name}</span>
                      <span className="text-xs text-gray-500">{selected ? 'Selected' : 'Select'}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-center gap-4 pt-2">
              <button
                onClick={handleAssign}
                disabled={assigning}
                className="px-16 py-3 bg-gray-700 hover:bg-gray-800 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
              >
                {assigning ? 'Saving…' : 'Confirm'}
              </button>
              <button
                onClick={() => navigate('/company/property')}
                className="px-16 py-3 border border-gray-200 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors"
              >
                Skip for now
              </button>
            </div>
          </div>
        </main>
      )}

      {step === 'success' && (
        <main className="flex-1 p-4 sm:p-6 bg-gray-50 overflow-auto">
          <div className="max-w-2xl mx-auto bg-white rounded-xl border border-gray-100 shadow-sm p-10 flex flex-col items-center text-center">
            <div className="w-16 h-16 bg-green-500 rounded-2xl flex items-center justify-center shadow-lg mb-4">
              <CheckCircle className="w-9 h-9 text-white" strokeWidth={2} />
            </div>
            <h3 className="text-lg font-bold text-gray-900 mb-1">Property published</h3>
            <p className="text-sm text-gray-400 mb-1">
              &ldquo;{title || 'Your property'}&rdquo; has been approved automatically.
            </p>
            <p className="text-xs text-gray-400 mb-5">
              It is now available publicly and will appear under Property Management.
            </p>
            {photoUploadError && (
              <div role="alert" className="mb-5 w-full rounded-lg border border-red-200 bg-red-50 p-3 text-left">
                <p className="text-sm text-red-700">{photoUploadError}</p>
                {createdId != null && (
                  <button
                    type="button"
                    onClick={() => navigate(`/company/property-details/${createdId}`)}
                    className="mt-2 text-sm font-medium text-red-800 underline"
                  >
                    Open listing to add photos
                  </button>
                )}
              </div>
            )}
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate('/company/property')}
                className="px-8 py-2.5 bg-gray-800 hover:bg-gray-900 text-white text-sm font-medium rounded-lg transition-colors"
              >
                View My Properties
              </button>
              <button
                onClick={() => navigate('/company/overview')}
                className="px-8 py-2.5 border border-gray-200 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors"
              >
                Back to Overview
              </button>
            </div>
          </div>
        </main>
      )}

      {step === 'error' && (
        <main className="flex-1 p-4 sm:p-6 bg-gray-50 overflow-auto">
          <div className="max-w-2xl mx-auto bg-white rounded-xl border border-gray-100 shadow-sm p-10 flex flex-col items-center text-center">
            <div className="w-16 h-16 bg-red-500 rounded-2xl flex items-center justify-center shadow-lg mb-4">
              <XCircle className="w-9 h-9 text-white" strokeWidth={2} />
            </div>
            <h3 className="text-lg font-bold text-gray-900 mb-1">Something went wrong</h3>
            <p className="text-sm text-gray-400 mb-5">{submitError || 'Please try again or contact support if the issue persists.'}</p>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setStep('form')}
                className="px-8 py-2.5 bg-red-500 hover:bg-red-600 text-white text-sm font-medium rounded-lg transition-colors"
              >
                Try Again
              </button>
            </div>
          </div>
        </main>
      )}
    </div>
  );
};

export default CompanyAddPropertyCreate;
