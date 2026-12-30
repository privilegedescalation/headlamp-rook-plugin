import { useTranslation } from '@kinvolk/headlamp-plugin/lib';
import React, { createContext, useContext } from 'react';

const english = (key: string) => key;
const Strings = createContext(english);
// Versions before plugin i18n support still use the English labels.
const usePluginLanguage = useTranslation ?? (() => ({ t: english, ready: false }));

export function RookLanguage({ children }: React.PropsWithChildren) {
  const { t, ready } = usePluginLanguage('rook');
  return (
    <Strings.Provider value={ready ? key => String(t(key) || key) : english}>
      {children}
    </Strings.Provider>
  );
}
export const useRookTranslation = () => useContext(Strings);
