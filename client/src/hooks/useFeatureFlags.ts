import { useQuery } from '@tanstack/react-query';
import { flagsApi, type FeatureFlags } from '../api/flags';
import { useAuth } from './useAuth';

// Loads the current flag map once per session (staleTime 5min) and returns
// helpers to check individual flags. Kept dependency-free so we can use it
// anywhere without a provider.
export function useFeatureFlags() {
  const { token } = useAuth();
  const query = useQuery<FeatureFlags>({
    queryKey: ['flags'],
    queryFn: flagsApi.getAll,
    enabled: !!token,
    staleTime: 5 * 60_000,
  });
  const flags = query.data ?? {};
  return {
    flags,
    isLoading: query.isLoading,
    // Convenience — default TRUE while we don't yet know the value so we don't
    // flicker features off on first paint. If the server says off, we'll
    // re-render with the correct value once the query resolves.
    enabled: (key: string): boolean => (key in flags ? flags[key] : true),
  };
}
