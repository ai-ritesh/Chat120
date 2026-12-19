// Client-side payload encoding for stored text and code using Web Crypto API (AES-256-GCM).
// Conversation IDs are not secrets; Firestore membership rules enforce access control.

class E2EEService {
  private keyCache = new Map<string, CryptoKey>();

  /**
   * Derives a deterministic AES-256-GCM symmetric key for a conversation.
   * Direct messages use sorted user IDs so both participants compute the exact same key.
   * Group chats use the unique group chat ID and salt.
   */
  async getConversationKey(chatId: string, participants?: string[]): Promise<CryptoKey> {
    const cacheKey = participants && participants.length === 2
      ? [...participants].sort().join('::')
      : chatId;

    const cached = this.keyCache.get(cacheKey);
    if (cached) return cached;

    const encoder = new TextEncoder();
    const rawSecret = encoder.encode(`chatwave_e2ee_aes256_salt_${cacheKey}`);
    const keyHash = await window.crypto.subtle.digest('SHA-256', rawSecret);

    const key = await window.crypto.subtle.importKey(
      'raw',
      keyHash,
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    );

    this.keyCache.set(cacheKey, key);
    return key;
  }

  /**
   * Encrypts plaintext string using AES-256-GCM with a fresh 12-byte IV.
   */
  async encrypt(plaintext: string, chatId: string, participants?: string[]): Promise<{ ciphertext: string; iv: string }> {
    if (!plaintext) return { ciphertext: '', iv: '' };
    try {
      const key = await this.getConversationKey(chatId, participants);
      const iv = window.crypto.getRandomValues(new Uint8Array(12));
      const encoded = new TextEncoder().encode(plaintext);

      const cipherBuffer = new Uint8Array(
        await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded)
      );

      let binary = '';
      for (let offset = 0; offset < cipherBuffer.length; offset += 0x8000) {
        binary += String.fromCharCode(...cipherBuffer.subarray(offset, offset + 0x8000));
      }
      return { ciphertext: btoa(binary), iv: btoa(String.fromCharCode(...iv)) };
    } catch (err) {
      console.warn('Message encoding fallback:', err);
      return { ciphertext: plaintext, iv: '' };
    }
  }

  private async decryptWithKey(cipherBytes: Uint8Array, ivBytes: Uint8Array, key: CryptoKey): Promise<string> {
    const ivCopy = new Uint8Array(ivBytes);
    const cipherCopy = new Uint8Array(cipherBytes);
    const decrypted = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ivCopy },
      key,
      cipherCopy
    );
    return new TextDecoder().decode(decrypted);
  }

  /**
   * Decrypts AES-256-GCM ciphertext using the conversation key and IV.
   */
  async decrypt(ciphertext: string, iv?: string, chatId?: string, participants?: string[]): Promise<string> {
    if (!ciphertext || !iv || !chatId) return ciphertext;
    const ivBytes = Uint8Array.from(atob(iv), c => c.charCodeAt(0));
    const cipherBytes = Uint8Array.from(atob(ciphertext), c => c.charCodeAt(0));

    try {
      const key = await this.getConversationKey(chatId, participants);
      return await this.decryptWithKey(cipherBytes, ivBytes, key);
    } catch (err) {
      // Archived direct chats lose one participant from `participants`; recover key from dm_<A>_<B>.
      if (chatId.startsWith('dm_') && (!participants || participants.length !== 2)) {
        const dmParts = chatId.slice(3).split('_');
        if (dmParts.length === 2 && dmParts[0] && dmParts[1]) {
          try {
            const fallbackKey = await this.getConversationKey(chatId, dmParts);
            return await this.decryptWithKey(cipherBytes, ivBytes, fallbackKey);
          } catch {
            // Fall through to warning below.
          }
        }
      }
      console.warn('Could not decode stored message:', err);
      return ciphertext;
    }
  }
}

export const e2ee = new E2EEService();
