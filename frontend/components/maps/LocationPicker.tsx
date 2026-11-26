"use client";

import { useState, useCallback, useEffect } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMapEvents, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const DEFAULT_CENTER: [number, number] = [19.4326, -99.1332]; // Ciudad de México (aprox.)

const createIcon = () =>
  new L.Icon({
    iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
    iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
    shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowSize: [41, 41],
  });

export type LocationCoords = {
  latitude: number;
  longitude: number;
};

type LocationPickerProps = {
  latitude?: number | null;
  longitude?: number | null;
  onLocationChange: (coords: LocationCoords) => void;
  height?: string;
};

function MapResizer() {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
  }, [map]);
  return null;
}

function MapClickHandler({
  onLocationChange,
  setMarker,
}: {
  onLocationChange: (coords: LocationCoords) => void;
  setMarker: (pos: [number, number]) => void;
}) {
  useMapEvents({
    click(event) {
      const { lat, lng } = event.latlng;
      setMarker([lat, lng]);
      onLocationChange({ latitude: lat, longitude: lng });
    },
  });
  return null;
}

export function LocationPicker({
  latitude,
  longitude,
  onLocationChange,
  height = "280px",
}: LocationPickerProps) {
  const hasInitial = latitude != null && longitude != null;
  const initialPos: [number, number] | null = hasInitial ? [latitude!, longitude!] : null;
  const [marker, setMarker] = useState<[number, number] | null>(initialPos);
  const center: [number, number] = marker ?? initialPos ?? DEFAULT_CENTER;
  const zoom = marker || initialPos ? 15 : 5;

  const handleLocationChange = useCallback(
    (coords: LocationCoords) => {
      setMarker([coords.latitude, coords.longitude]);
      onLocationChange(coords);
    },
    [onLocationChange]
  );

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      alert("Tu navegador no soporta geolocalización");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        setMarker([lat, lng]);
        onLocationChange({ latitude: lat, longitude: lng });
      },
      (err) => {
        console.error("Geolocation error:", err);
        alert("No se pudo obtener tu ubicación. Verifica los permisos del navegador.");
      },
      { enableHighAccuracy: true }
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleUseMyLocation}
          className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-tuvia-dark hover:bg-slate-50 transition-colors"
        >
          Usar mi ubicación
        </button>
        <span className="text-xs text-tuvia-dark/60 self-center">o haz clic en el mapa</span>
      </div>
      <div
        className="h-[320px] w-full rounded-lg overflow-hidden border border-slate-200 relative"
        style={height !== "320px" ? { height } : undefined}
      >
        <MapContainer
          center={center}
          zoom={zoom}
          style={{ height: "100%", width: "100%" }}
          scrollWheelZoom
        >
          <MapResizer />
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapClickHandler onLocationChange={handleLocationChange} setMarker={setMarker} />
          {marker && (
            <Marker position={marker} icon={createIcon()}>
              <Popup>
                Lat: {marker[0].toFixed(5)}, Lng: {marker[1].toFixed(5)}
              </Popup>
            </Marker>
          )}
        </MapContainer>
      </div>
    </div>
  );
}
