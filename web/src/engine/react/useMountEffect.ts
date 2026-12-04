import { useEffect } from "react";

// The only direct useEffect: a reusable mount-time external-system hook.
export function useMountEffect(effect: () => void | (() => void)) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(effect, []);
}
