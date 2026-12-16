import { deleteToken, readToken, writeToken } from './native';

/** Token access has one interface across Electron safeStorage, Android Keystore and web localStorage. */
export const secureStore = {
  read: readToken,
  write: writeToken,
  remove: deleteToken,
};
