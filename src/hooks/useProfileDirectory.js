import { useCallback, useEffect, useState } from "react";
import { rtdbSubscribe } from "@/lib/firebase";
import { PROFILE_ROOT, profileKey } from "@/lib/profile";
import { normalizeCountry } from "@/lib/countries";

// Live directory of every player's public profile (name + photo) from RTDB, so
// room slots and the broadcast board can show a photo the moment it is saved.
export default function useProfileDirectory() {
  const [rows, setRows] = useState({});

  useEffect(
    () =>
      rtdbSubscribe(
        PROFILE_ROOT,
        (value) => setRows(value || {}),
        () => setRows({}),
      ),
    [],
  );

  const forEmail = useCallback(
    (email) => {
      if (!email) return null;
      const row = rows[profileKey(email)];
      if (!row) return null;
      return { name: row.nickname || "", photo: row.photo || "", country: normalizeCountry(row.country) };
    },
    [rows],
  );

  const forName = useCallback(
    (name) => {
      if (!name) return null;
      const found = Object.values(rows).find((row) => row?.nickname === name);
      return found
        ? { name: found.nickname, photo: found.photo || "", country: normalizeCountry(found.country) }
        : null;
    },
    [rows],
  );

  return { rows, forEmail, forName };
}