import { deleteReq, getReq, patchReq, putReq } from "@/config/apiService";
import mmkvStorage from "@/config/storage/mmkvStorage";
import { store } from "@/redux/store";
import { isValidCoordinate, MapLocation } from "@/src/services/maps/mapTypes";
import { LASO_SIMULATION_MODE } from "@/src/services/simulation/runtime";

export type SavedPlaceLabel = "home" | "work" | "custom";

export interface SavedPlaceItem {
  id: string;
  label: SavedPlaceLabel;
  customName: string;
  addressText: string;
  latitude: number;
  longitude: number;
  placeId?: string | null;
}

export interface UpsertSavedPlaceInput {
  id?: string;
  label: SavedPlaceLabel;
  customName: string;
  addressText: string;
  latitude: number;
  longitude: number;
  placeId?: string | null;
}

const CACHE_KEY_PREFIX = "laso_saved_places_v2_";

const resolveScopeKey = (explicitScope?: string): string => {
  if (explicitScope && explicitScope.trim()) {
    return `${CACHE_KEY_PREFIX}${explicitScope.trim()}`;
  }
  try {
    const state: any = store.getState();
    const user = state?.auth?.user || state?.auth?.userData;
    const scopeId =
      user?.id ||
      user?._id ||
      user?.publicId ||
      user?.phoneE164 ||
      user?.mobile ||
      "anonymous";
    return `${CACHE_KEY_PREFIX}${String(scopeId)}`;
  } catch {
    return `${CACHE_KEY_PREFIX}anonymous`;
  }
};

const normalizeSavedPlace = (raw: any): SavedPlaceItem | null => {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || raw._id || "").trim();
  const addressText = String(raw.addressText || raw.address || "").trim();
  const latitude = Number(raw.latitude);
  const longitude = Number(raw.longitude);
  if (!id || !addressText || !isValidCoordinate({ latitude, longitude })) {
    return null;
  }
  const rawLabel = String(raw.label || "custom").toLowerCase();
  const label: SavedPlaceLabel =
    rawLabel === "home" || rawLabel === "work" ? rawLabel : "custom";
  const customName =
    String(raw.customName || "").trim() ||
    (label === "home" ? "Home" : label === "work" ? "Office" : "Favourite");
  return {
    id,
    label,
    customName,
    addressText,
    latitude,
    longitude,
    placeId: typeof raw.placeId === "string" ? raw.placeId : null,
  };
};

async function readCachedSavedPlaces(scope?: string): Promise<SavedPlaceItem[]> {
  try {
    const raw = await mmkvStorage.getItem(resolveScopeKey(scope));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeSavedPlace)
      .filter((item): item is SavedPlaceItem => item !== null);
  } catch {
    return [];
  }
}

async function writeCachedSavedPlaces(
  places: SavedPlaceItem[],
  scope?: string,
): Promise<void> {
  try {
    await mmkvStorage.setItem(resolveScopeKey(scope), JSON.stringify(places));
  } catch {
    // Non-fatal cache write failure
  }
}

export async function clearSavedPlacesCache(scope?: string): Promise<void> {
  try {
    await mmkvStorage.removeItem(resolveScopeKey(scope));
  } catch {
    // Ignore storage cleanup error
  }
}

export async function fetchSavedPlaces(
  scope?: string,
): Promise<SavedPlaceItem[]> {
  if (LASO_SIMULATION_MODE) {
    return readCachedSavedPlaces(scope);
  }
  try {
    const response = await getReq({ url: "users/me/saved-places" });
    const items = Array.isArray(response)
      ? response
          .map(normalizeSavedPlace)
          .filter((item): item is SavedPlaceItem => item !== null)
      : [];
    await writeCachedSavedPlaces(items, scope);
    return items;
  } catch {
    return readCachedSavedPlaces(scope);
  }
}

export async function upsertSavedPlace(
  input: UpsertSavedPlaceInput,
  scope?: string,
): Promise<SavedPlaceItem> {
  const payload = {
    ...(input.id ? { id: input.id } : {}),
    label: input.label,
    customName: input.customName.trim() || input.label,
    addressText: input.addressText.trim(),
    latitude: input.latitude,
    longitude: input.longitude,
    ...(input.placeId ? { placeId: input.placeId } : {}),
  };

  if (LASO_SIMULATION_MODE) {
    const existing = await readCachedSavedPlaces(scope);
    const id = input.id || `local_${Date.now()}`;
    const saved: SavedPlaceItem = {
      id,
      label: payload.label,
      customName: payload.customName,
      addressText: payload.addressText,
      latitude: payload.latitude,
      longitude: payload.longitude,
      placeId: payload.placeId ?? null,
    };
    const next = existing.filter((p) => p.id !== id);
    next.unshift(saved);
    await writeCachedSavedPlaces(next, scope);
    return saved;
  }

  const response = input.id
    ? await patchReq({
        url: `users/me/saved-places/${encodeURIComponent(input.id)}`,
        data: payload,
      })
    : await putReq({
        url: "users/me/saved-places",
        data: payload,
      });

  const saved = normalizeSavedPlace(response);
  if (!saved) {
    throw new Error("Invalid saved place response from server.");
  }

  const cached = await readCachedSavedPlaces(scope);
  const next = [saved, ...cached.filter((p) => p.id !== saved.id)];
  await writeCachedSavedPlaces(next, scope);
  return saved;
}

export async function deleteSavedPlace(
  placeId: string,
  scope?: string,
): Promise<void> {
  if (!LASO_SIMULATION_MODE) {
    await deleteReq({
      url: `users/me/saved-places/${encodeURIComponent(placeId)}`,
    });
  }
  const cached = await readCachedSavedPlaces(scope);
  await writeCachedSavedPlaces(
    cached.filter((p) => p.id !== placeId),
    scope,
  );
}

export function savedPlaceToMapLocation(place: SavedPlaceItem): MapLocation {
  return {
    latitude: place.latitude,
    longitude: place.longitude,
    address: place.addressText,
    name: place.customName,
    source: "saved",
  };
}
