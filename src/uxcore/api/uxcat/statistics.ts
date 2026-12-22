import { UxCatRoute } from '@uxcore/api/uxcat/configs';

import { accountUrl } from '@lib/session/client';

export const getUXCatStatistics = async token => {
  const url = accountUrl(`${UxCatRoute}tests/statistics`);

  const headers = {
    'Content-Type': 'application/json',
    accessToken: token,
  };
  return await fetch(url, {
    method: 'GET',
    headers,
  }).then(data => data.json());
};
