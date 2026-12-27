import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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

/** Refetches after a failure too: someone else may have settled the costs. */
function useSettlementMutation(
  mutationFn: (value: number) => Promise<unknown>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: serverCostKeys.all }),
  });
}

export const useRequestSettlement = () =>
  useSettlementMutation(ServerCostService.requestSettlement);

export const useConfirmSettlement = () =>
  useSettlementMutation(ServerCostService.confirmSettlement);

export const useCancelSettlement = () =>
  useSettlementMutation(ServerCostService.cancelSettlement);
