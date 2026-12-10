import { createContext, useContext } from "react";

const SaveStatusContext = createContext({ saving: false });

export default function SaveStatusProvider({ saving, children }) {
  return <SaveStatusContext.Provider value={{ saving }}>{children}</SaveStatusContext.Provider>;
}

export function useSaveStatus() {
  return useContext(SaveStatusContext);
}