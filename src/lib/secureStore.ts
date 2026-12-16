import { deleteAiKey, deleteToken, readAiKey, readToken, writeAiKey, writeToken } from './native';

/** Token access has one interface across Electron safeStorage, Android Keystore and web localStorage. */
export const secureStore = {
  read: readToken,
  write: writeToken,
  remove: deleteToken,
  ai: {
    read: readAiKey,
    write: writeAiKey,
    remove: deleteAiKey,
  },
};
