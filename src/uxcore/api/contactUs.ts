export const contactUsRequest = async (feedback: string, email: string) => {
  const body = JSON.stringify({ data: { Text: feedback, Email: email } });

  const url = `${process.env.NEXT_PUBLIC_STRAPI}/api/feed-backs`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
  if (!response.ok) {
    throw new Error(`Feedback request failed with status ${response.status}.`);
  }
  return await response.json();
};
