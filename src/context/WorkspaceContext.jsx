
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState
} from "react";

import { useAuth } from "./AuthContext";
import { apiRequest, getMyWorkspace } from "../lib/api";

const WorkspaceContext = createContext(null);

export function WorkspaceProvider({ children }) {
  const { user, loading: authLoading } = useAuth();

  const [workspaceResponse, setWorkspaceResponse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const requestVersion = useRef(0);
  const currentUserId = useRef(null);
  const welcomeEmailRequestedFor = useRef(null);

  const refreshWorkspace = useCallback(async () => {
    const requestId = ++requestVersion.current;

    if (!user?.id) {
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

      if (!result || result.success !== true) {
        throw new Error(
          result?.error || "Unable to load your hotel workspace."
        );
      }

      const workspaces = Array.isArray(result.workspaces)
        ? result.workspaces
        : [];

      const normalizedResult = {
        ...result,
        workspaces,
        workspace_count: workspaces.length
      };

      setWorkspaceResponse(normalizedResult);
      setError("");

      // Trigger the owner's branded welcome email after the first successful
      // authenticated workspace load. The Worker deduplicates delivery per hotel.
      const ownsWorkspace = workspaces.some(item => item?.role === "owner");
      if (ownsWorkspace && welcomeEmailRequestedFor.current !== user.id) {
        welcomeEmailRequestedFor.current = user.id;
        apiRequest("/api/welcome-email", { method: "POST" }).catch(error => {
          console.error("HOSPIQ welcome email request failed:", error?.message || error);
          if (welcomeEmailRequestedFor.current === user.id) {
            welcomeEmailRequestedFor.current = null;
          }
        });
      }

      return normalizedResult;
    } catch (err) {
      if (requestId !== requestVersion.current) {
        return null;
      }

      setError(
        err.message || "Unable to load your hotel workspace."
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

    if (!user?.id) {
      requestVersion.current += 1;
      currentUserId.current = null;
      welcomeEmailRequestedFor.current = null;

      setWorkspaceResponse(null);
      setError("");
      setLoading(false);

      return;
    }

    if (currentUserId.current !== user.id) {
      currentUserId.current = user.id;
      welcomeEmailRequestedFor.current = null;

      requestVersion.current += 1;

      setWorkspaceResponse(null);
      setError("");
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
