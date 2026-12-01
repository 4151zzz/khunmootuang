import liff from '@line/liff';

export interface LineUserProfile {
  userId: string;
  displayName: string;
  pictureUrl?: string;
  statusMessage?: string;
}

class LiffService {
  private initializedLiffId: string | null = null;
  private profile: LineUserProfile | null = null;

  isValidLiffId(liffId?: string): boolean {
    if (!liffId || typeof liffId !== 'string') return false;
    const trimmed = liffId.trim();
    if (!trimmed || trimmed === '2001234567-AbCdEfGh' || trimmed === 'YOUR_LIFF_ID') {
      return false;
    }
    return /^\d{6,15}-[a-zA-Z0-9_-]{4,20}$/.test(trimmed);
  }

  extractLiffId(input?: string): string {
    if (!input) return '';
    const trimmed = input.trim();
    // If user pasted full URL like https://liff.line.me/2011761716-eI6AVAWt
    const match = trimmed.match(/liff\.line\.me\/([0-9]+-[a-zA-Z0-9_-]+)/i);
    if (match && match[1]) {
      return match[1];
    }
    return trimmed;
  }

  async init(liffId: string): Promise<LineUserProfile | null> {
    const cleanId = this.extractLiffId(liffId);
    if (!this.isValidLiffId(cleanId)) return null;
    try {
      if (this.initializedLiffId !== cleanId) {
        await liff.init({ liffId: cleanId });
        this.initializedLiffId = cleanId;
      }

      if (liff.isLoggedIn()) {
        const rawProfile = await liff.getProfile();
        this.profile = {
          userId: rawProfile.userId,
          displayName: rawProfile.displayName,
          pictureUrl: rawProfile.pictureUrl,
          statusMessage: rawProfile.statusMessage,
        };
        return this.profile;
      }
    } catch (err) {
      console.warn('LIFF init warning:', err);
      this.initializedLiffId = null;
    }
    return null;
  }

  getProfile(): LineUserProfile | null {
    return this.profile;
  }

  isInLiff(): boolean {
    try {
      return Boolean(this.initializedLiffId) && liff.isInClient();
    } catch {
      return false;
    }
  }

  isLoggedIn(): boolean {
    try {
      return Boolean(this.initializedLiffId) && liff.isLoggedIn();
    } catch {
      return false;
    }
  }

  closeWindow() {
    try {
      if (this.initializedLiffId && liff.isInClient()) {
        liff.closeWindow();
      }
    } catch (err) {
      console.error('LIFF close window error:', err);
    }
  }

  login(redirectUri?: string): boolean {
    try {
      if (!this.initializedLiffId) {
        return false;
      }
      if (!liff.isLoggedIn()) {
        // Use clean origin + pathname to avoid 400 Bad Request from mismatched query params
        const cleanRedirect = redirectUri || `${window.location.origin}${window.location.pathname}`;
        liff.login({ redirectUri: cleanRedirect });
        return true;
      }
      return true;
    } catch (err) {
      console.error('LIFF login error:', err);
      return false;
    }
  }

  // Share text + link directly via LINE Social Share URL (Works 100% WITHOUT any LIFF ID or Login!)
  openUniversalLineShare(text: string, url?: string) {
    const shareUrl = url || window.location.origin;
    const lineShareEndpoint = `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(
      shareUrl
    )}&text=${encodeURIComponent(text)}`;
    window.open(lineShareEndpoint, '_blank', 'width=550,height=650');
  }

  async shareFlexMessage(altText: string, flexBubble: Record<string, unknown>, liffId?: string): Promise<{
    success: boolean;
    status: 'success' | 'no_liff_id' | 'need_login' | 'not_available' | 'cancelled' | 'error';
    error?: unknown;
  }> {
    try {
      if (liffId && !this.isValidLiffId(liffId)) {
        return { success: false, status: 'no_liff_id' };
      }
      if (!this.initializedLiffId) {
        return { success: false, status: 'no_liff_id' };
      }
      if (!liff.isLoggedIn()) {
        return { success: false, status: 'need_login' };
      }
      if (!liff.isApiAvailable('shareTargetPicker')) {
        return { success: false, status: 'not_available' };
      }
      const res = await liff.shareTargetPicker([
        {
          type: 'flex',
          altText,
          contents: flexBubble as any
        }
      ]);
      if (res) {
        return { success: true, status: 'success' };
      } else {
        return { success: false, status: 'cancelled' };
      }
    } catch (err) {
      console.warn('ShareTargetPicker error:', err);
      return { success: false, status: 'error', error: err };
    }
  }
}

export const liffService = new LiffService();
