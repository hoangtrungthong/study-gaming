/** Phần dùng của Google Identity Services (`google.accounts.id`). */
export interface GisId {
  initialize(options: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
    ux_mode?: 'popup';
    auto_select?: boolean;
  }): void;
  renderButton(parent: HTMLElement, options: Record<string, string>): void;
}

export const GIS_SRC = 'https://accounts.google.com/gsi/client';

const gisOf = (scope: object) => (scope as { google?: { accounts?: { id?: GisId } } }).google?.accounts?.id ?? null;

let loading: Promise<GisId> | null = null;

/**
 * Nạp script GIS một lần (design §5.1): chỉ khi mở màn Tài khoản và có mạng; không precache (cần mạng). Lỗi thì lần sau
 * nạp lại.
 */
export function loadGis(doc: Document = document, scope: object = globalThis): Promise<GisId> {
  const ready = gisOf(scope);
  if (ready) return Promise.resolve(ready);
  return (loading ??= new Promise<GisId>((resolve, reject) => {
    const script = doc.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.onload = () => {
      const gis = gisOf(scope);
      if (gis) resolve(gis);
      else reject(new Error('GIS không có google.accounts.id'));
    };
    script.onerror = () => reject(new Error('Không tải được GIS'));
    doc.head.append(script);
  }).catch((error: unknown) => {
    loading = null;
    throw error;
  }));
}

/**
 * Vẽ nút "Sign in with Google" (nút do Google vẽ) vào `parent`; bấm xong thì `onCredential(idToken)`. Không bật One Tap
 * (không bật lên trước mắt trẻ).
 */
export async function renderGoogleButton(
  parent: HTMLElement,
  clientId: string,
  onCredential: (idToken: string) => void,
  load: () => Promise<GisId> = loadGis,
): Promise<void> {
  const gis = await load();
  gis.initialize({
    client_id: clientId,
    callback: (response) => {
      if (response.credential) onCredential(response.credential);
    },
    ux_mode: 'popup',
    auto_select: false,
  });
  gis.renderButton(parent, { locale: 'vi', size: 'large', text: 'signin_with', shape: 'pill' });
}

/** Test: quên lần nạp trước. */
export function resetGis(): void {
  loading = null;
}
