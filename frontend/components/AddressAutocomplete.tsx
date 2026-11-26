"use client";

import { useRef, useEffect, useCallback } from "react";
import { useLoadScript } from "@react-google-maps/api";

const GOOGLE_LIBRARIES: ("places")[] = ["places"];

export type AddressPlace = {
  formatted_address: string;
  latitude: number | null;
  longitude: number | null;
};

type AddressAutocompleteProps = {
  value: string;
  onChange: (place: AddressPlace) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
};

declare global {
  interface Window {
    google?: typeof google;
  }
}

export function AddressAutocomplete({
  value,
  onChange,
  placeholder = "Buscar dirección…",
  disabled = false,
  className = "",
}: AddressAutocompleteProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const autocompleteRef = useRef<google.maps.places.Autocomplete | null>(null);

  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";

  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: apiKey,
    libraries: GOOGLE_LIBRARIES,
  });

  const handlePlaceChanged = useCallback(() => {
    const autocomplete = autocompleteRef.current;
    if (!autocomplete) return;

    const place = autocomplete.getPlace();
    if (!place) return;

    const formattedAddress = place.formatted_address ?? "";
    const location = place.geometry?.location;
    if (!location || !formattedAddress) return;

    const latitude = location.lat();
    const longitude = location.lng();
    onChange({ formatted_address: formattedAddress, latitude, longitude });
  }, [onChange]);

  useEffect(() => {
    if (!isLoaded || !inputRef.current || !window.google?.maps?.places) return;

    const ac = new google.maps.places.Autocomplete(inputRef.current, {
      fields: ["formatted_address", "geometry", "name"],
      types: ["address"],
    });

    autocompleteRef.current = ac;
    ac.addListener("place_changed", handlePlaceChanged);

    return () => {
      google.maps.event.clearInstanceListeners(ac);
      autocompleteRef.current = null;
    };
  }, [isLoaded, handlePlaceChanged]);

  if (!apiKey) {
    return (
      <input
        type="text"
        value={value}
        readOnly
        placeholder="Configura NEXT_PUBLIC_GOOGLE_MAPS_API_KEY para autocompletar direcciones"
        disabled={disabled}
        className={`w-full rounded-xl border-2 border-slate-200 px-4 py-3 text-sm text-tuvia-dark outline-none bg-slate-50 placeholder:text-slate-400 ${className}`}
      />
    );
  }

  if (loadError) {
    return (
      <div className={`rounded-xl border-2 border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 ${className}`}>
        Error al cargar Google Maps. Verifica tu API key.
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className={`animate-pulse rounded-xl border-2 border-slate-200 bg-slate-100 px-4 py-3 ${className}`}>
        &nbsp;
      </div>
    );
  }

  return (
    <input
      key={value || "empty"}
      ref={inputRef}
      type="text"
      defaultValue={value}
      placeholder={placeholder}
      disabled={disabled}
      className={`w-full rounded-xl border-2 border-slate-200 px-4 py-3 text-sm text-tuvia-dark outline-none transition-colors placeholder:text-slate-400 focus:border-tuvia-primary/50 disabled:bg-slate-50 ${className}`}
    />
  );
}
