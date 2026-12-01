"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import formStyles from "./form.module.css";
import { createBusinessFromFormAction, publishBusinessAction } from "@/app/actions/businesses";
import { BusinessHoursEditor } from "../BusinessHoursEditor";
import BusinessTaxonomyFields from "../BusinessTaxonomyFields";
import BusinessOffersEditor from "../BusinessOffersEditor";
import BusinessOperationFields from "../BusinessOperationFields";
import { getBusinessOperationLabels, normalizeBusinessOperations, hasPhysicalBusinessLocation } from "@/lib/business-operations";
import { normalizeBusinessOffers, getOfferStatus } from "@/lib/business-offers";
import { PhotoUploader } from "@/components/PhotoUploader";
import { MAX_BUSINESS_PHOTOS } from "@/lib/business-photos.mjs";
import { createBusinessHoursFormState, getBusinessHoursDisplayRows } from "@/lib/business-hours";

/**
 * Multi-step business creation form.
 * Steps: Basic Info -> Location -> Tags -> Photos -> Review
 */
export function CreateBusinessForm({ cities, categories, tags }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Form state
  const [formData, setFormData] = useState({
    // Step 1: Basic Info
    name: "",
    description: "",
    phone: "",
    email: "",
    website: "",
    socialLinks: { facebook: "", instagram: "", linkedin: "", tiktok: "", youtube: "", x: "" },
    
    // Step 2: Location
    cityId: "",
    cityName: "",
    address: "",
    operationTypes: [],
    calendarUrl: "",
    appointmentContact: "",
    additionalCommunities: "",
    hours: createBusinessHoursFormState(),
    
    // Step 3: Categories and tags
    categoryIds: [],
    tagIds: [],
    newTags: "",
    isHiring: false,
    hiringRoles: [""],
    offers: [],
    
    // Step 4: Photos (placeholder)
    photos: [],
    
    // Step 5: Review
    publish: false,
  });

  // Handle input changes
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      ...(name === "isHiring" && checked && prev.hiringRoles.length === 0
        ? { hiringRoles: [""] }
        : {}),
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSocialChange = (platform, value) => setFormData((prev) => ({ ...prev, socialLinks: { ...prev.socialLinks, [platform]: value } }));

  const handleHiringRoleChange = (index, value) => {
    setFormData((prev) => ({
      ...prev,
      hiringRoles: prev.hiringRoles.map((role, i) => (i === index ? value : role)),
    }));
  };

  const addHiringRole = () => {
    setFormData((prev) => ({
      ...prev,
      hiringRoles: [...prev.hiringRoles, ""],
    }));
  };

  const removeHiringRole = (index) => {
    setFormData((prev) => ({
      ...prev,
      hiringRoles:
        prev.hiringRoles.length <= 1
          ? [""]
          : prev.hiringRoles.filter((_, i) => i !== index),
    }));
  };

  // Validate current step
  const validateStep = () => {
    if (step === 1) {
      if (!formData.name.trim()) {
        setError("Business name is required");
        return false;
      }
      if (!formData.description.trim()) {
        setError("Business description is required");
        return false;
      }
    }
    if (step === 2) {
      if ((!formData.cityId || formData.cityId === "other") && !formData.cityName.trim()) {
        setError("City is required");
        return false;
      }
      try { normalizeBusinessOperations(formData); }
      catch (error) { setError(error.message); return false; }
    }
    if (step === 3 && formData.isHiring) {
      const hasAtLeastOneRole = formData.hiringRoles.some((role) => role.trim().length > 0);
      if (!hasAtLeastOneRole) {
        setError("Add at least one hiring role when hiring is enabled");
        return false;
      }
    }
    if (step === 3 || step === 5) {
      try { normalizeBusinessOffers(formData.offers); }
      catch (error) { setError(error.message); return false; }
    }
    setError(null);
    return true;
  };

  // Handle next step
  const handleNext = () => {
    if (validateStep()) {
      setStep(step + 1);
    }
  };

  // Handle previous step
  const handlePrev = () => {
    setError(null);
    setStep(step - 1);
  };

  // Handle submit
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateStep()) return;

    setLoading(true);
    try {
      // Create draft business
      const result = await createBusinessFromFormAction({
        name: formData.name,
        description: formData.description,
        phone: formData.phone || null,
        email: formData.email || null,
        website: formData.website || null,
        socialLinks: formData.socialLinks,
        cityId: formData.cityId === "other" ? "" : formData.cityId,
        cityName: formData.cityName,
        address: formData.address,
        operationTypes: formData.operationTypes,
        calendarUrl: formData.calendarUrl,
        appointmentContact: formData.appointmentContact,
        additionalCommunities: formData.additionalCommunities,
        hours: formData.hours,
        categoryIds: formData.categoryIds,
        tagIds: formData.tagIds,
        newTags: formData.newTags,
        isHiring: formData.isHiring,
        hiringRoles: formData.hiringRoles,
        offers: formData.offers,
        photos: formData.photos,
      });

      if (!result.success) {
        setError(result.message || "Failed to create listing");
        setLoading(false);
        return;
      }

      const businessId = result.data.id;

      // Submit for review if user selected
      if (formData.publish) {
        const publishResult = await publishBusinessAction(businessId);
        if (!publishResult.success) {
          setError(publishResult.message || "Failed to submit listing for review");
          setLoading(false);
          return;
        }

        router.push("/dashboard/businesses?submitted=1");
        return;
      }

      // Redirect to businesses list
      router.push("/dashboard/businesses?created=1");
    } catch (err) {
      setError(err.message || "An error occurred");
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={formStyles.form}>
      {/* Progress Indicator */}
      <div className={formStyles.progressBar}>
        {[1, 2, 3, 4, 5].map((s) => (
          <div
            key={s}
            className={`${formStyles.progressStep} ${
              s <= step ? formStyles.progressStepActive : ""
            } ${s === step ? formStyles.progressStepCurrent : ""}`}
          >
            <span>{s}</span>
          </div>
        ))}
      </div>

      {error && <div className={formStyles.errorMessage}>{error}</div>}

      {/* Step 1: Basic Info */}
      {step === 1 && (
        <div className={formStyles.step}>
          <h2 className={formStyles.stepTitle}>Basic Information</h2>
          <p className={formStyles.stepDescription}>
            Tell us about your business
          </p>

          <div className={formStyles.formGroup}>
            <label htmlFor="name" className={formStyles.label}>
              Business Name *
            </label>
            <input
              type="text"
              id="name"
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder="e.g., Coffee House Cafe"
              className={formStyles.input}
              required
            />
          </div>
          <div className={formStyles.formRow}>
            {Object.keys(formData.socialLinks).map((platform) => <div className={formStyles.formGroup} key={platform}><label htmlFor={`social-${platform}`} className={formStyles.label}>{platform === "x" ? "X / Twitter" : platform}</label><input id={`social-${platform}`} type="url" value={formData.socialLinks[platform]} onChange={(event) => handleSocialChange(platform, event.target.value)} placeholder={`https://${platform}.com/...`} className={formStyles.input} /></div>)}
          </div>

          <div className={formStyles.formGroup}>
            <label htmlFor="description" className={formStyles.label}>
              Description *
            </label>
            <textarea
              id="description"
              name="description"
              value={formData.description}
              onChange={handleChange}
              placeholder="Describe your business..."
              rows={5}
              className={formStyles.textarea}
              required
            />
          </div>

          <div className={formStyles.formRow}>
            <div className={formStyles.formGroup}>
              <label htmlFor="phone" className={formStyles.label}>
                Phone
              </label>
              <input
                type="tel"
                id="phone"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="(512) 555-0123"
                className={formStyles.input}
              />
            </div>

            <div className={formStyles.formGroup}>
              <label htmlFor="email" className={formStyles.label}>
                Email
              </label>
              <input
                type="email"
                id="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="hello@business.com"
                className={formStyles.input}
              />
            </div>
          </div>

          <div className={formStyles.formGroup}>
            <label htmlFor="website" className={formStyles.label}>
              Website
            </label>
            <input
              type="url"
              id="website"
              name="website"
              value={formData.website}
              onChange={handleChange}
              placeholder="https://example.com"
              className={formStyles.input}
            />
          </div>
        </div>
      )}

      {/* Step 2: Location */}
      {step === 2 && (
        <div className={formStyles.step}>
          <h2 className={formStyles.stepTitle}>Location &amp; Service Area</h2>
          <p className={formStyles.stepDescription}>
            Tell customers how and where to find your business.
          </p>

          <BusinessOperationFields values={formData} onChange={handleChange} />

          <div className={formStyles.formGroup}>
            <label htmlFor="cityId" className={formStyles.label}>
              City *
            </label>
            <select
              id="cityId"
              name="cityId"
              value={formData.cityId}
              onChange={handleChange}
              className={formStyles.select}
              required
            >
              <option value="">Select a city...</option>
              <option value="other">My city is not listed</option>
              {cities.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}
                </option>
              ))}
            </select>
          </div>
          {formData.cityId === "other" ? <div className={formStyles.formGroup}><label htmlFor="cityName" className={formStyles.label}>Texas City *</label><input id="cityName" name="cityName" value={formData.cityName} onChange={handleChange} className={formStyles.input} required /></div> : null}

          {hasPhysicalBusinessLocation(formData) && <>
            <div className={formStyles.formGroup}>
              <label htmlFor="address" className={formStyles.label}>
                Street Address (optional)
              </label>
              <input
                type="text"
                id="address"
                name="address"
                value={formData.address}
                onChange={handleChange}
                placeholder="123 Main Street"
                className={formStyles.input}
              />
            </div>

            </>}

          <BusinessHoursEditor
            hours={formData.hours}
            onChange={(hours) =>
              setFormData((prev) => ({
                ...prev,
                hours,
              }))
            }
          />
        </div>
      )}

      {/* Step 3: Categories and tags */}
      {step === 3 && (
        <div className={formStyles.step}>
          <h2 className={formStyles.stepTitle}>Categories & Tags</h2>
          <p className={formStyles.stepDescription}>
            Choose the business categories customers should find you under, plus up to five tags
          </p>

          <BusinessTaxonomyFields
            categories={categories}
            tags={tags}
            value={formData}
            onChange={(changes) => setFormData((previous) => ({ ...previous, ...changes }))}
          />

          <div className={formStyles.formGroup}>
            <label className={formStyles.checkboxLabel}>
              <input
                type="checkbox"
                name="isHiring"
                checked={formData.isHiring}
                onChange={handleChange}
              />
              <span>This business is currently hiring</span>
            </label>
            <p className={formStyles.checkboxHint}>
              Turn this on to show a hiring card on your public listing
            </p>
          </div>

          {formData.isHiring && (
            <div className={formStyles.formGroup}>
              <label className={formStyles.label}>Hiring Roles *</label>
              <div className={formStyles.roleList}>
                {formData.hiringRoles.map((role, index) => (
                  <div key={index} className={formStyles.roleRow}>
                    <input
                      type="text"
                      value={role}
                      onChange={(e) => handleHiringRoleChange(index, e.target.value)}
                      placeholder="e.g., Server, Barista, Shift Manager"
                      className={formStyles.input}
                    />
                    {formData.hiringRoles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeHiringRole(index)}
                        className={formStyles.roleRemoveButton}
                        aria-label="Remove role"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button type="button" onClick={addHiringRole} className={formStyles.roleAddButton}>
                + Add Role
              </button>
            </div>
          )}
          <BusinessOffersEditor offers={formData.offers} onChange={(offers) => setFormData((prev) => ({ ...prev, offers }))} disabled={loading} />
        </div>
      )}

      {/* Step 4: Photos */}
      {step === 4 && (
        <div className={formStyles.step}>
          <h2 className={formStyles.stepTitle}>Photos</h2>
          <p className={formStyles.stepDescription}>
            Add photos to make your listing stand out. Your first photo becomes the cover image.
            Add up to {MAX_BUSINESS_PHOTOS} business photos.
          </p>
          <PhotoUploader
            photos={formData.photos}
            onChange={(photos) =>
              setFormData((prev) => ({ ...prev, photos }))
            }
            maxPhotos={MAX_BUSINESS_PHOTOS}
          />
        </div>
      )}

      {/* Step 5: Review & Submit */}
      {step === 5 && (
        <div className={formStyles.step}>
          <h2 className={formStyles.stepTitle}>Review & Submit</h2>
          <p className={formStyles.stepDescription}>
            Review your listing before saving or sending it to admin review
          </p>

          <div className={formStyles.reviewCard}>
            <h3>Business Information</h3>
            <p>
              <strong>{formData.name}</strong>
            </p>
            <p>{formData.description}</p>
            {formData.phone && <p>📞 {formData.phone}</p>}
            {formData.email && <p>📧 {formData.email}</p>}
            {formData.website && <p>🔗 {formData.website}</p>}
          </div>

          <div className={formStyles.reviewCard}>
            <h3>Location &amp; Service Area</h3>
            {formData.operationTypes.length > 0 && <p>{getBusinessOperationLabels(formData).join(", ")}</p>}
            <p>
              {cities.find((c) => c.id === formData.cityId)?.name || formData.cityName}
            </p>
            {hasPhysicalBusinessLocation(formData) && <p>{formData.address}</p>}
            {formData.operationTypes.includes("MARKETS") && formData.calendarUrl && <p>Calendar: {formData.calendarUrl}</p>}
            {formData.operationTypes.includes("APPOINTMENT") && formData.appointmentContact && <p>Appointment contact: {formData.appointmentContact}</p>}
            {formData.additionalCommunities && <p>Also serves: {formData.additionalCommunities}</p>}
          </div>

          <div className={formStyles.reviewCard}>
            <h3>Categories</h3>
            <p>
              {formData.categoryIds.length > 0
                ? formData.categoryIds
                    .map((id) => categories.find((category) => category.id === id)?.name)
                    .filter(Boolean)
                    .join(", ")
                : "No categories selected"}
            </p>
          </div>

          <div className={formStyles.reviewCard}>
            <h3>Tags</h3>
            <p>
              {[
                ...formData.tagIds.map((id) => tags.find((tag) => tag.id === id)?.name),
                ...formData.newTags.split(",").map((name) => name.trim()),
              ].filter(Boolean).join(", ") || "No tags selected"}
            </p>
          </div>

          <div className={formStyles.reviewCard}>
            <h3>Hiring</h3>
            <p>{formData.isHiring ? "Currently hiring" : "Not hiring right now"}</p>
            {formData.isHiring && (
              <p>
                Roles:{" "}
                {formData.hiringRoles
                  .map((role) => role.trim())
                  .filter(Boolean)
                  .join(", ")}
              </p>
            )}
          </div>

          <div className={formStyles.reviewCard}>
            <h3>Hours</h3>
            {getBusinessHoursDisplayRows(formData.hours).map((day) => (
              <p key={day.dayOfWeek}>
                <strong>{day.shortLabel}:</strong> {day.value}
              </p>
            ))}
          </div>

          <div className={formStyles.reviewCard}>
            <h3>Coupons & Special Offers</h3>
            {formData.offers.length ? formData.offers.map((offer, index) => (
              <div key={offer.editorKey || index}>
                <p><strong>{offer.headline}</strong> · {getOfferStatus(offer)}</p>
                <p>{offer.description}</p>
                <p>{offer.instructions}</p>
                {offer.code && <p>Code: {offer.code}</p>}
                {offer.terms && <p>{offer.terms}</p>}
                <p>{offer.startDate ? `From ${offer.startDate}` : "Starts immediately"}{offer.endDate ? ` through ${offer.endDate}` : ", ongoing"} (Central Time)</p>
              </div>
            )) : <p>No offers added</p>}
          </div>

          <div className={formStyles.formGroup}>
            <label className={formStyles.checkboxLabel}>
              <input
                type="checkbox"
                name="publish"
                checked={formData.publish}
                onChange={handleChange}
              />
              <span>Submit this listing for admin review</span>
            </label>
            <p className={formStyles.checkboxHint}>
              Leave this unchecked to save a draft and submit it later from your dashboard.
            </p>
          </div>
        </div>
      )}

      {/* Navigation Buttons */}
      <div className={formStyles.formNavigation}>
        {step > 1 && (
          <button
            type="button"
            onClick={handlePrev}
            className={formStyles.buttonSecondary}
            disabled={loading}
          >
            ← Previous
          </button>
        )}

        {step < 5 && (
          <button
            type="button"
            onClick={handleNext}
            className={formStyles.buttonPrimary}
            disabled={loading}
          >
            Next →
          </button>
        )}

        {step === 5 && (
          <button
            type="submit"
            className={formStyles.buttonPrimary}
            disabled={loading}
          >
            {loading ? "Creating..." : "Create Listing"}
          </button>
        )}
      </div>
    </form>
  );
}
