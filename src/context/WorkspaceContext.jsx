
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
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

  const requestVersion = useRef(0);

  const refreshWorkspace = useCallback(async () => {
    const requestId = ++requestVersion.current;

    if (!user) {
      setWorkspaceResponse(null);
      setError("");
      setLoading(false);
      return null;
    }

    setLoading(true);
    setError("");

    try {
      const result = await getMyWorkspace();

      if (requestId !== requestVersion.current) {
        return null;
      }

      setWorkspaceResponse(result);

      return result;
    } catch (err) {
      if (requestId !== requestVersion.current) {
        return null;
      }

      setWorkspaceResponse(null);

      setError(
        err.message ||
        "Unable to load your hotel workspace."
      );

      throw err;
    } finally {
      if (requestId === requestVersion.current) {
        setLoading(false);
      }
    }
  }, [user?.id]);

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      requestVersion.current += 1;

      setWorkspaceResponse(null);
      setError("");
      setLoading(false);

      return;
    }

    refreshWorkspace().catch(() => {});
  }, [user?.id, authLoading, refreshWorkspace]);

  useEffect(() => {
    return () => {
      requestVersion.current += 1;
    };
  }, []);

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
