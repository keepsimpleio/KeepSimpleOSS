import { UxCatRoute } from '@uxcore/api/uxcat/configs';

import { accountUrl } from '@lib/session/client';

export const getUXCatSubmitTest = async (
  testId: number,
  questionId: number,
  answerId: number,
  token?: string,
) => {
  const url = accountUrl(
    `${UxCatRoute}tests/${testId}/questions/${questionId}/${answerId}/submit`,
  );
  const body = JSON.stringify({
    timestamp: Date.now(),
    system: 'uxcat',
  });

  const headers = {
    'Content-Type': 'application/json',
    accessToken: token,
  };

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: body,
    });

    if (!response.ok) {
      throw new Error('Failed to submit test');
    }

    // The answer is recorded once the service says so; an unreadable body only
    // loses the achievement notice.
    return await response.json().catch(() => ({}));
  } catch (error) {
    console.error('Error submitting test:', error);
    return null;
  }
};
