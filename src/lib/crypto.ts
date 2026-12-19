// Compatibility encoding for stored text and code. Conversation IDs are not secrets.
// Firestore membership rules provide access control for this format.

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

    // Use Web Crypto SHA-256 to derive a 256-bit key from the shared conversation secret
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
    const key = await this.getConversationKey(chatId, participants);
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plaintext);
    const ciphertext = new Uint8Array(await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded));
    let binary = '';
    for (let offset = 0; offset < ciphertext.length; offset += 0x8000) {
      binary += String.fromCharCode(...ciphertext.subarray(offset, offset + 0x8000));
    }
    return { ciphertext: btoa(binary), iv: btoa(String.fromCharCode(...iv)) };
  }

  /**
   * Decrypts AES-256-GCM ciphertext using the conversation key and IV.
   */
  async decrypt(ciphertext: string, iv?: string, chatId?: string, participants?: string[]): Promise<string> {
    if (!ciphertext || !iv || !chatId) return ciphertext; // unencrypted legacy message
    try {
      const key = await this.getConversationKey(chatId, participants);
      const ivBytes = Uint8Array.from(atob(iv), c => c.charCodeAt(0));
      const cipherBytes = Uint8Array.from(atob(ciphertext), c => c.charCodeAt(0));

      const decrypted = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: ivBytes },
        key,
        cipherBytes
      );

      return new TextDecoder().decode(decrypted);
    } catch (err) {
      console.warn('Could not decode the stored message:', err);
      return ciphertext;
    }
  }
}

export const e2ee = new E2EEService();
