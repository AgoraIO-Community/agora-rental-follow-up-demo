import { RtmTokenBuilder } from 'agora-token';
import { publisher } from './homes';
export async function publishBoard(channel: string): Promise<boolean> {
  const event = { type: 'homes.changed' };
  const appId = process.env.NEXT_PUBLIC_AGORA_APP_ID;
  const appCertificate = process.env.NEXT_AGORA_APP_CERTIFICATE;
  if (!appId || !appCertificate) return false;
  const endpoint =
    'https://api.agora.io/rtm/v2/publish/' +
    encodeURIComponent(appId) +
    '/userId/' +
    publisher +
    '/channelType/message/channel/' +
    encodeURIComponent(channel);
  try {
    const token = RtmTokenBuilder.buildToken(appId, appCertificate, publisher, 60);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: 'agora token=' + token,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(event),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(2000),
    });
    const result: { error?: boolean; errorCode?: number } = await response.json();
    return (
      response.ok &&
      result.error !== true &&
      (result.errorCode === undefined || result.errorCode === 200)
    );
  } catch {
    return false;
  }
}
