import { API } from '~/services';
import type { ServerCosts } from '~/services/types';

const ServerCostService = {
  /** 임원진 (6) and above, except 전 회장 (4). */
  retrieveServerCosts: function () {
    return API.get<ServerCosts & { success: boolean }>('server-costs');
  },

  /** 확인 요청 for every unsettled cost. `amount` is their total as shown: 409
   *  when the costs changed since. */
  requestSettlement: function (amount: number) {
    return API.post('server-costs/settlements', { amount });
  },

  /** 확인 완료. 운영진 (3) and above. */
  confirmSettlement: function (id: number) {
    return API.post(`server-costs/settlements/${id}/confirm`, {});
  },

  /** Takes back a request that isn't confirmed. Its requester or 운영진. */
  cancelSettlement: function (id: number) {
    return API.delete(`server-costs/settlements/${id}`);
  },
};

export default ServerCostService;
