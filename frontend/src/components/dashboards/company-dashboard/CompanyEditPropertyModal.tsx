import { useState } from 'react';
import { X } from 'lucide-react';
import {
  useGetMyCompanyAgentsQuery,
  useGetPropertyTypesQuery,
  useSetPropertyRealtorsMutation,
  useUpdatePropertyMutation,
} from '../../../redux/housebank.ts';

interface AssignedRealtor {
  user_id: number | string;
  full_name: string;
  avatar_path?: string | null;
}

interface CompanyPropertyRecord {
  id: number | string;
  title: string;
  property_type_id: number | string;
  listing_type: string;
  price: number | string;
  bedrooms: number | null;
  bathrooms: number | null;
  size_sqm: number | string | null;
  address: string;
  city: string;
  state: string;
  description: string | null;
  realtors?: AssignedRealtor[];
}

interface CompanyRealtor {
  user_id: number | string;
  full_name: string;
}

interface CompanyEditPropertyModalProps {
  property: CompanyPropertyRecord;
  onClose: () => void;
}

function errorMessage(error: unknown, fallback: string) {
  if (!error || typeof error !== 'object') return fallback;
  if ('data' in error) return errorMessage(error.data, fallback);

  const message = 'message' in error && typeof error.message === 'string' ? error.message : null;
  const errors = 'errors' in error && error.errors && typeof error.errors === 'object'
    ? Object.values(error.errors).flat().find((value): value is string => typeof value === 'string')
    : null;
  return message || errors || fallback;
}

const CompanyEditPropertyModal = ({ property, onClose }: CompanyEditPropertyModalProps) => {
  const { data: propertyTypes, isLoading: loadingTypes } = useGetPropertyTypesQuery();
  const { data: roster, isLoading: loadingRoster } = useGetMyCompanyAgentsQuery();
  const [updateProperty, { isLoading: updating }] = useUpdatePropertyMutation();
  const [setPropertyRealtors, { isLoading: assigning }] = useSetPropertyRealtorsMutation();

  const [title, setTitle] = useState(property.title || '');
  const [propertyTypeId, setPropertyTypeId] = useState(String(property.property_type_id || ''));
  const [listingType, setListingType] = useState(property.listing_type || 'sale');
  const [price, setPrice] = useState(String(property.price ?? ''));
  const [bedrooms, setBedrooms] = useState(property.bedrooms == null ? '' : String(property.bedrooms));
  const [bathrooms, setBathrooms] = useState(property.bathrooms == null ? '' : String(property.bathrooms));
  const [sizeSqm, setSizeSqm] = useState(property.size_sqm == null ? '' : String(property.size_sqm));
  const [address, setAddress] = useState(property.address || '');
  const [city, setCity] = useState(property.city || '');
  const [state, setState] = useState(property.state || '');
  const [description, setDescription] = useState(property.description || '');
  const [selectedAgentIds, setSelectedAgentIds] = useState<number[]>(
    (property.realtors || []).map((agent) => Number(agent.user_id))
  );
  const [error, setError] = useState('');

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    const activeRosterIds = new Set((roster || []).map((agent: CompanyRealtor) => Number(agent.user_id)));

    const updated = await updateProperty({
      id: property.id,
      body: {
        property_type_id: Number(propertyTypeId),
        listing_type: listingType,
        title,
        price,
        bedrooms: bedrooms === '' ? null : Number(bedrooms),
        bathrooms: bathrooms === '' ? null : Number(bathrooms),
        size_sqm: sizeSqm === '' ? null : Number(sizeSqm),
        address,
        city,
        state,
        description,
      },
    });
    if ('error' in updated) {
      setError(errorMessage(updated.error, 'Could not update this property.'));
      return;
    }

    const assigned = await setPropertyRealtors({
      id: property.id,
      agent_user_ids: selectedAgentIds.filter((agentId) => activeRosterIds.has(agentId)),
    });
    if ('error' in assigned) {
      setError(errorMessage(assigned.error, 'Property updated, but its realtor assignments could not be saved.'));
      return;
    }

    onClose();
  };

  const inputClass = 'w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-600/20';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-property-title"
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-5 shadow-xl sm:p-7"
      >
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h2 id="edit-property-title" className="text-xl font-semibold text-gray-900">Edit property</h2>
            <p className="mt-1 text-sm text-gray-500">Company edits are approved automatically.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close edit property form" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-gray-700">
              Property name
              <input required maxLength={191} value={title} onChange={(event) => setTitle(event.target.value)} className={`${inputClass} mt-1.5`} />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Property type
              <select required value={propertyTypeId} onChange={(event) => setPropertyTypeId(event.target.value)} className={`${inputClass} mt-1.5 bg-white`}>
                <option value="">{loadingTypes ? 'Loading types…' : 'Select type'}</option>
                {(propertyTypes || []).map((type: { id: number | string; name: string }) => (
                  <option key={type.id} value={type.id}>{type.name}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-gray-700">
              Listing type
              <select required value={listingType} onChange={(event) => setListingType(event.target.value)} className={`${inputClass} mt-1.5 bg-white`}>
                <option value="sale">For sale</option>
                <option value="rent">For rent</option>
                <option value="investment">Investment</option>
              </select>
            </label>
            <label className="text-sm font-medium text-gray-700">
              Price (₦)
              <input required type="number" min="0" value={price} onChange={(event) => setPrice(event.target.value)} className={`${inputClass} mt-1.5`} />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Bedrooms
              <input type="number" min="0" value={bedrooms} onChange={(event) => setBedrooms(event.target.value)} className={`${inputClass} mt-1.5`} />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Bathrooms
              <input type="number" min="0" value={bathrooms} onChange={(event) => setBathrooms(event.target.value)} className={`${inputClass} mt-1.5`} />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Size (sqm)
              <input type="number" min="0" value={sizeSqm} onChange={(event) => setSizeSqm(event.target.value)} className={`${inputClass} mt-1.5`} />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Address
              <input required maxLength={255} value={address} onChange={(event) => setAddress(event.target.value)} className={`${inputClass} mt-1.5`} />
            </label>
            <label className="text-sm font-medium text-gray-700">
              City
              <input required maxLength={100} value={city} onChange={(event) => setCity(event.target.value)} className={`${inputClass} mt-1.5`} />
            </label>
            <label className="text-sm font-medium text-gray-700">
              State
              <input required maxLength={100} value={state} onChange={(event) => setState(event.target.value)} className={`${inputClass} mt-1.5`} />
            </label>
          </div>

          <label className="block text-sm font-medium text-gray-700">
            Description
            <textarea rows={4} value={description} onChange={(event) => setDescription(event.target.value)} className={`${inputClass} mt-1.5 resize-y`} />
          </label>

          <fieldset>
            <legend className="text-sm font-semibold text-gray-800">Assigned realtors <span className="font-normal text-gray-500">(optional, multiple allowed)</span></legend>
            {loadingRoster ? (
              <p className="mt-2 text-sm text-gray-500">Loading your roster…</p>
            ) : (roster || []).length === 0 ? (
              <p className="mt-2 text-sm text-gray-500">No realtors are on your roster yet.</p>
            ) : (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {(roster || []).map((agent: CompanyRealtor) => {
                  const checked = selectedAgentIds.includes(Number(agent.user_id));
                  return (
                    <label key={agent.user_id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-gray-200 px-3 py-2 hover:bg-gray-50">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => setSelectedAgentIds((current) =>
                          checked
                            ? current.filter((id) => id !== Number(agent.user_id))
                            : [...current, Number(agent.user_id)]
                        )}
                        className="h-4 w-4 accent-green-700"
                      />
                      <span className="text-sm text-gray-800">{agent.full_name}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>

          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

          <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
            <button type="button" onClick={onClose} className="min-h-11 rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50">
              Cancel
            </button>
            <button type="submit" disabled={updating || assigning || loadingRoster || loadingTypes} className="min-h-11 rounded-lg bg-green-700 px-5 text-sm font-medium text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50">
              {updating || assigning ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};

export default CompanyEditPropertyModal;
