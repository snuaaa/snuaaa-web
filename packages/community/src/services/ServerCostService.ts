import { API } from '~/services';
import type { ServerCosts } from '~/services/types';

const ServerCostService = {
  /** 운영진 (3) and above. Read from the Google Sheet on every call. */
  retrieveServerCosts: function () {
    return API.get<ServerCosts & { success: boolean }>('server-costs');
  },
};

export default ServerCostService;
