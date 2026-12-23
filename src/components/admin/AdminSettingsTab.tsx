import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { LocateFixed, MapPin, Save, Shield, Trash2, UserPlus } from 'lucide-react';
import {
  addCoAdmin,
  removeCoAdmin,
  saveFestivalSettings,
  saveVenueGpsSettings,
} from '../../lib/festivalService';
import {
  type AdminUserRecord,
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_VENUE_RADIUS_METERS,
  type FestivalSettings,
  type FestivalStatus,
  normalizeFestivalSettings,
} from '../../types/festival';

interface AdminSettingsTabProps {
  settings: FestivalSettings;
  admins: AdminUserRecord[];
  actor: User;
  onRefresh: () => Promise<void>;
}

export const AdminSettingsTab: React.FC<AdminSettingsTabProps> = ({
  settings,
  admins,
  actor,
  onRefresh,
}) => {
  const [form, setForm] = useState<FestivalSettings>(() => normalizeFestivalSettings(settings));
  const [latInput, setLatInput] = useState<string>(() =>
    settings.venueLatitude !== null && settings.venueLatitude !== undefined
      ? String(settings.venueLatitude)
      : ''
  );
  const [lngInput, setLngInput] = useState<string>(() =>
    settings.venueLongitude !== null && settings.venueLongitude !== undefined
      ? String(settings.venueLongitude)
      : ''
  );
  const [radiusInput, setRadiusInput] = useState<string>(() =>
    String(settings.allowedRadiusMeters || DEFAULT_VENUE_RADIUS_METERS)
  );
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [coAdminUid, setCoAdminUid] = useState('');
  const [coAdminEmail, setCoAdminEmail] = useState('');
  const [coAdminName, setCoAdminName] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const normalized = normalizeFestivalSettings(settings);
    setForm(normalized);
    setLatInput(
      normalized.venueLatitude !== null && normalized.venueLatitude !== undefined
        ? String(normalized.venueLatitude)
        : ''
    );
    setLngInput(
      normalized.venueLongitude !== null && normalized.venueLongitude !== undefined
        ? String(normalized.venueLongitude)
        : ''
    );
    setRadiusInput(String(normalized.allowedRadiusMeters || DEFAULT_VENUE_RADIUS_METERS));
  }, [settings]);

  const parseGpsValues = (): {
    gpsEnabled: boolean;
    venueLatitude: number | null;
    venueLongitude: number | null;
    allowedRadiusMeters: number | null;
  } => {
    const trimmedLat = latInput.trim();
    const trimmedLng = lngInput.trim();
    const trimmedRadius = radiusInput.trim();

    const parsedLat = trimmedLat === '' ? null : Number(trimmedLat);
    const parsedLng = trimmedLng === '' ? null : Number(trimmedLng);
    const parsedRadius = trimmedRadius === '' ? null : Number(trimmedRadius);

    if (
      trimmedLat !== '' &&
      (parsedLat === null || !Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90)
    ) {
      throw new Error('Venue Latitude must be a valid number between -90 and 90.');
    }
    if (
      trimmedLng !== '' &&
      (parsedLng === null || !Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180)
    ) {
      throw new Error('Venue Longitude must be a valid number between -180 and 180.');
    }
    if (
      parsedRadius !== null &&
      (!Number.isFinite(parsedRadius) || parsedRadius < 10 || parsedRadius > 50000)
    ) {
      throw new Error('Allowed Radius must be between 10 and 50,000 meters.');
    }

    const gpsEnabled = Boolean(form.gpsEnabled);
    if (gpsEnabled && (parsedLat === null || parsedLng === null)) {
      throw new Error(
        'Please set both Venue Latitude and Venue Longitude (or click "Use My Current Location") before enabling Venue GPS Verification.'
      );
    }

    return {
      gpsEnabled,
      venueLatitude: parsedLat !== null ? Number(parsedLat.toFixed(6)) : null,
      venueLongitude: parsedLng !== null ? Number(parsedLng.toFixed(6)) : null,
      allowedRadiusMeters:
        parsedRadius !== null
          ? Math.round(parsedRadius)
          : gpsEnabled
          ? DEFAULT_VENUE_RADIUS_METERS
          : null,
    };
  };

  const handleSaveGpsSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const gpsValues = parseGpsValues();
      await saveVenueGpsSettings(gpsValues, form, actor);
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Venue GPS settings updated.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save GPS settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const gpsValues = parseGpsValues();
      await saveFestivalSettings({ ...form, ...gpsValues }, actor);
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Festival settings updated.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleUseCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setFeedback({
        type: 'err',
        text: 'Geolocation is not supported in this browser. Please enter coordinates manually.',
      });
      return;
    }
    setLocating(true);
    setFeedback(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        const accuracy = Math.round(position.coords.accuracy || 0);
        setLatInput(String(lat));
        setLngInput(String(lng));
        setForm((prev) => ({
          ...prev,
          venueLatitude: lat,
          venueLongitude: lng,
        }));
        setLocating(false);
        setFeedback({
          type: 'ok',
          text: `Captured current coordinates (${lat}, ${lng}${
            accuracy > 0 ? `, accuracy ±${accuracy}m` : ''
          }). Click "Save GPS Settings" to apply.`,
        });
      },
      (geoErr) => {
        setLocating(false);
        const reason =
          geoErr.code === 1
            ? 'Location permission was denied in this browser.'
            : geoErr.code === 2
            ? 'Unable to determine your current GPS position.'
            : 'Location request timed out. Please try again or enter coordinates manually.';
        setFeedback({ type: 'err', text: reason });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleAddCoAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await addCoAdmin(coAdminUid, coAdminEmail, coAdminName, actor);
      setCoAdminUid('');
      setCoAdminEmail('');
      setCoAdminName('');
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Co-administrator added.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to add co-administrator.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveCoAdmin = async (uid: string) => {
    setSaving(true);
    setFeedback(null);
    try {
      await removeCoAdmin(uid, actor);
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Co-administrator removed.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to remove co-administrator.',
      });
    } finally {
      setSaving(false);
    }
  };

  const gpsEnabled = Boolean(form.gpsEnabled);

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold text-neutral-950">Festival Settings</h2>
        <p className="text-sm text-neutral-600 mt-1">
          Configure official festival details, contact information, screening times, venue GPS
          verification, and administrator permissions.
        </p>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-sm break-words ${
            feedback.type === 'ok'
              ? 'bg-green-50 border-green-200 text-green-900'
              : 'bg-red-50 border-red-200 text-red-900 font-medium'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Venue GPS Verification */}
      <form
        onSubmit={handleSaveGpsSettings}
        className="border border-neutral-200 rounded-2xl p-6 bg-white space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-100">
          <div className="flex items-start gap-2.5">
            <MapPin className="w-5 h-5 text-orange-500 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-lg font-bold text-neutral-950">
                Venue GPS Verification
              </h3>
              <p className="text-xs text-neutral-600 mt-0.5">
                Optionally require attendees on <code className="font-mono">/vote</code> to verify
                they are physically within range of the screening venue before voting.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={gpsEnabled}
            onClick={() =>
              setForm((p) => ({
                ...p,
                gpsEnabled: !Boolean(p.gpsEnabled),
              }))
            }
            className="inline-flex items-center gap-3 self-start sm:self-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded-full"
          >
            <span
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                gpsEnabled ? 'bg-green-600' : 'bg-neutral-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  gpsEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </span>
            <span
              className={`text-xs font-bold ${
                gpsEnabled ? 'text-green-800' : 'text-neutral-600'
              }`}
            >
              {gpsEnabled ? 'Enabled' : 'Disabled (Default)'}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Venue Latitude
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={latInput}
              onChange={(e) => setLatInput(e.target.value)}
              placeholder="e.g. 9.546900"
              className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Venue Longitude
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={lngInput}
              onChange={(e) => setLngInput(e.target.value)}
              placeholder="e.g. 44.088800"
              className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Allowed Radius (meters)
            </label>
            <input
              type="number"
              min={10}
              max={50000}
              step={10}
              value={radiusInput}
              onChange={(e) => setRadiusInput(e.target.value)}
              placeholder="250"
              className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={locating || saving}
            onClick={handleUseCurrentLocation}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-neutral-300 bg-neutral-50 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 disabled:opacity-50"
          >
            <LocateFixed className="w-4 h-4 text-orange-600" />
            {locating ? 'Detecting Location...' : 'Use My Current Location'}
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-orange-500 text-white text-xs sm:text-sm font-semibold hover:bg-orange-600 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save GPS Settings'}
          </button>
        </div>
      </form>

      {/* Public Event Information Form */}
      <form
        onSubmit={handleSaveSettings}
        className="border border-neutral-200 rounded-2xl p-6 bg-white space-y-5"
      >
        <h3 className="font-display text-lg font-bold text-neutral-950 pb-3 border-b border-neutral-100">
          Event &amp; Contact Information
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Festival Name
            </label>
            <input
              type="text"
              required
              value={form.festivalName}
              onChange={(e) => setForm((p) => ({ ...p, festivalName: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Organization
            </label>
            <input
              type="text"
              required
              value={form.organization}
              onChange={(e) => setForm((p) => ({ ...p, organization: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Official Tagline
            </label>
            <input
              type="text"
              required
              value={form.tagline}
              onChange={(e) => setForm((p) => ({ ...p, tagline: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Venue Address
            </label>
            <input
              type="text"
              required
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Contact Email
            </label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Phone Number
            </label>
            <input
              type="text"
              required
              value={form.phone}
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Official Website URL
            </label>
            <input
              type="url"
              required
              value={form.websiteUrl}
              onChange={(e) => setForm((p) => ({ ...p, websiteUrl: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Social Handle
            </label>
            <input
              type="text"
              required
              value={form.socialHandle}
              onChange={(e) => setForm((p) => ({ ...p, socialHandle: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Default Screening Time
            </label>
            <input
              type="text"
              required
              value={form.defaultEventTime}
              onChange={(e) => setForm((p) => ({ ...p, defaultEventTime: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              Festival Status
            </label>
            <select
              value={form.festivalStatus}
              onChange={(e) =>
                setForm((p) => ({ ...p, festivalStatus: e.target.value as FestivalStatus }))
              }
              className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm bg-white"
            >
              <option value="upcoming">Upcoming</option>
              <option value="live">Live (Active)</option>
              <option value="completed">Completed</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-orange-500 text-white text-sm font-semibold hover:bg-orange-600 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>

      {/* Admin Access Control */}
      <div className="border border-neutral-200 rounded-2xl p-6 bg-white space-y-5">
        <div className="flex items-center gap-2 pb-3 border-b border-neutral-100">
          <Shield className="w-5 h-5 text-orange-500" />
          <h3 className="font-display text-lg font-bold text-neutral-950">
            Authorized Administrators
          </h3>
        </div>

        <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 text-xs space-y-1">
          <p className="text-neutral-600">
            Primary Super Admin: <strong className="text-neutral-950">{BOOTSTRAPPED_ADMIN_EMAIL}</strong>
          </p>
          <p className="text-neutral-600">
            Your Signed-In UID: <code className="font-mono text-neutral-900">{actor.uid}</code>
          </p>
        </div>

        {admins.length > 0 && (
          <div className="divide-y divide-neutral-100 border border-neutral-200 rounded-xl overflow-hidden">
            {admins.map((a) => (
              <div key={a.uid} className="px-4 py-3 flex items-center justify-between gap-4 text-sm">
                <div>
                  <p className="font-semibold text-neutral-900">{a.displayName}</p>
                  <p className="text-xs text-neutral-500">
                    {a.email} · <span className="font-mono">{a.uid}</span>
                  </p>
                </div>
                {a.uid !== actor.uid && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleRemoveCoAdmin(a.uid)}
                    className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                    aria-label={`Remove ${a.displayName}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAddCoAdmin} className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2">
          <input
            type="text"
            required
            value={coAdminUid}
            onChange={(e) => setCoAdminUid(e.target.value)}
            placeholder="Firebase Auth UID"
            className="px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono"
          />
          <input
            type="email"
            required
            value={coAdminEmail}
            onChange={(e) => setCoAdminEmail(e.target.value)}
            placeholder="Google email address"
            className="px-3 py-2 rounded-lg border border-neutral-300 text-xs"
          />
          <input
            type="text"
            required
            value={coAdminName}
            onChange={(e) => setCoAdminName(e.target.value)}
            placeholder="Full name"
            className="px-3 py-2 rounded-lg border border-neutral-300 text-xs"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-neutral-900 text-white text-xs font-semibold hover:bg-neutral-800"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Add Co-Admin
          </button>
        </form>
      </div>
    </div>
  );
};
