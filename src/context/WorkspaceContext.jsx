
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState
} from "react";

import { useAuth } from "./AuthContext";
import { getMyWorkspace } from "../lib/api";

const WorkspaceContext = createContext(null);

export function WorkspaceProvider({ children }) {
  const { user, loading: authLoading } = useAuth();

  const [workspaceResponse, setWorkspaceResponse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refreshWorkspace = useCallback(async () => {
    if (!user) {
      setWorkspaceResponse(null);
      setError("");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await getMyWorkspace();
      setWorkspaceResponse(result);
      return result;
    } catch (err) {
      setWorkspaceResponse(null);
      setError(
        err.message || "Unable to load your hotel workspace."
      );
      throw err;
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setWorkspaceResponse(null);
      setError("");
      setLoading(false);
      return;
    }

    refreshWorkspace().catch(() => {});
  }, [user, authLoading, refreshWorkspace]);

  return (
    <WorkspaceContext.Provider
      value={{
        workspaceResponse,
        loading: authLoading || loading,
        error,
        refreshWorkspace
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);

  if (!context) {
    throw new Error(
      "useWorkspace must be used inside a WorkspaceProvider."
    );
  }

  return context;
}
