import { safeStorage } from 'electron'
import type { Encryptor } from './settings-store'

export const safeStorageEncryptor: Encryptor = {
  encrypt: (plain) => {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure storage is not available on this system')
    return safeStorage.encryptString(plain).toString('base64')
  },
  decrypt: (cipher) => safeStorage.decryptString(Buffer.from(cipher, 'base64'))
}
