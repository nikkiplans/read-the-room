const KEY = "readTheRoom.groupProfiles.v1";

export function loadProfiles() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveProfiles(profiles) {
  localStorage.setItem(KEY, JSON.stringify(profiles));
}

export function upsertProfile(nextProfile) {
  const profiles = loadProfiles();
  const idx = profiles.findIndex((p) => p.id === nextProfile.id);

  if (idx >= 0) profiles[idx] = nextProfile;
  else profiles.unshift(nextProfile);

  saveProfiles(profiles);
  return profiles;
}
