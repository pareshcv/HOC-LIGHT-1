/** Read JSON mutation payloads without hiding proxy/server HTML errors. */
export async function readAccountingMutationPayload(response: Response): Promise<any> {
  const rawText = await response.text().catch(() => '');
  let payload: any = {};
  try {
    const parsed = rawText ? JSON.parse(rawText) : {};
    payload = parsed && typeof parsed === 'object' ? parsed : { data: parsed };
  } catch {
    const safeText = rawText.replace(/<[^>]*>/g, ' ').replace(/\\s+/g, ' ').trim().slice(0, 140);
    payload = {
      error: safeText
        ? `Server error (HTTP ${response.status}): ${safeText}`
        : `Server error (HTTP ${response.status}).`
    };
  }
  if (!response.ok && !payload.error && !payload.message) {
    payload.error = `Request failed (HTTP ${response.status} ${response.statusText || ''}).`.trim();
  }
  return payload;
}
