interface Uint8Array {
  toBase64?(options?: { alphabet?: 'base64' | 'base64url'; omitPadding?: boolean }): string;
  setFromBase64?(value: string, options?: { alphabet?: 'base64' | 'base64url' }): { read: number; written: number };
}

interface Uint8ArrayConstructor {
  fromBase64?(value: string, options?: { alphabet?: 'base64' | 'base64url' }): Uint8Array<ArrayBuffer>;
}
