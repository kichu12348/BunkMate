import { useEffect, useState } from "react";

/** Creates and revokes an object URL for an attached duty leave document Blob. */
export function useDocumentUrl(document?: Blob): string | undefined {
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    if (!document) {
      setUrl(undefined);
      return;
    }
    const preview = URL.createObjectURL(document);
    setUrl(preview);
    return () => URL.revokeObjectURL(preview);
  }, [document]);

  return url;
}
