import { useQuery } from '@tanstack/react-query';
import ServerCostService from '~/services/ServerCostService';

export const serverCostKeys = {
  all: ['serverCosts'] as const,
};

export function useServerCosts(enabled: boolean) {
  return useQuery({
    queryKey: serverCostKeys.all,
    queryFn: () => ServerCostService.retrieveServerCosts(),
    enabled,
  });
}
