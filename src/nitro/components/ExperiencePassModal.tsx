import React, { useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { FUEL_PRODUCTS, FuelProductId } from '../types';

interface ExperiencePassModalProps {
  isOpen: boolean;
  defaultFuelId: FuelProductId;
  onClose: () => void;
}

export const ExperiencePassModal: React.FC<ExperiencePassModalProps> = ({
  isOpen,
  defaultFuelId,
  onClose,
}) => {
  const [driverName, setDriverName] = useState('');
  const [email, setEmail] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [fuelId, setFuelId] = useState<FuelProductId>(defaultFuelId);
  const [error, setError] = useState<string | null>(null);
  const [passCode, setPassCode] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!driverName.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    setError(null);
    const code = `NTR-${Math.floor(100000 + Math.random() * 900000)}`;
    setPassCode(code);
  };

  const handleResetAndClose = () => {
    setPassCode(null);
    setError(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="nitro-pass-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050505]/85 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-white/15 bg-[#111111] p-7 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium tracking-[0.16em] text-[#00A8FF]">
              FLAGSHIP ACCESS
            </div>
            <h2 id="nitro-pass-title" className="mt-1 font-display text-3xl font-extrabold text-white">
              EXPERIENCE NITRO STATION
            </h2>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Close modal"
            className="flex h-10 w-10 items-center justify-center rounded-md border border-white/10 text-[#A0A0A0] transition-colors hover:border-white/30 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {passCode ? (
          <div className="mt-6 rounded-lg border border-[#00A8FF]/35 bg-[#090c12] p-6 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-[#00A8FF]" />
            <h3 className="mt-3 font-heading text-xl font-bold text-white">
              Priority Bay Pass Reserved
            </h3>
            <p className="mt-2 text-sm text-[#A0A0A0]">
              Present this code at Bay 01 or the Glass Hospitality Lounge for priority automated
              fueling and telemetry calibration.
            </p>
            <div className="mt-4 inline-block rounded-md border border-white/15 bg-[#050505] px-5 py-2.5 font-mono-tabular text-lg font-bold tracking-[0.18em] text-[#FF5A1F]">
              {passCode}
            </div>
            <div className="mt-6">
              <button
                type="button"
                onClick={handleResetAndClose}
                className="w-full rounded-md bg-white px-5 py-3 text-sm font-semibold text-[#050505] transition-opacity hover:opacity-90 cursor-pointer"
              >
                Return to Nitro World
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="nitro-driver-name" className="block text-xs font-medium text-[#A0A0A0]">
                Driver Name
              </label>
              <input
                id="nitro-driver-name"
                type="text"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="Alex Mercer"
                className="mt-1.5 w-full rounded-md border border-white/15 bg-[#08090c] px-4 py-2.5 text-sm text-white placeholder-[#5e636e] focus:border-[#00A8FF] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="nitro-email" className="block text-xs font-medium text-[#A0A0A0]">
                  Email Address
                </label>
                <input
                  id="nitro-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@domain.com"
                  className="mt-1.5 w-full rounded-md border border-white/15 bg-[#08090c] px-4 py-2.5 text-sm text-white placeholder-[#5e636e] focus:border-[#00A8FF] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="nitro-vehicle" className="block text-xs font-medium text-[#A0A0A0]">
                  Vehicle (Optional)
                </label>
                <input
                  id="nitro-vehicle"
                  type="text"
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  placeholder="Porsche 911 GT3 / AMG GT"
                  className="mt-1.5 w-full rounded-md border border-white/15 bg-[#08090c] px-4 py-2.5 text-sm text-white placeholder-[#5e636e] focus:border-[#00A8FF] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="nitro-fuel-select" className="block text-xs font-medium text-[#A0A0A0]">
                Preferred Fuel Grade
              </label>
              <select
                id="nitro-fuel-select"
                value={fuelId}
                onChange={(e) => setFuelId(e.target.value as FuelProductId)}
                className="mt-1.5 w-full rounded-md border border-white/15 bg-[#08090c] px-4 py-2.5 text-sm text-white focus:border-[#00A8FF] focus:outline-none"
              >
                {FUEL_PRODUCTS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.specs.ratingValue})
                  </option>
                ))}
              </select>
            </div>

            {error && (
              <p role="alert" className="text-xs font-medium text-[#FF5A1F]">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleResetAndClose}
                className="rounded-md border border-white/15 px-4 py-2.5 text-sm font-medium text-[#A0A0A0] transition-colors hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#FF5A1F] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#e54b14] cursor-pointer"
              >
                Generate Station Pass
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
