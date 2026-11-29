import { useEffect, useState, type ChangeEvent } from "react";
import { message } from "../../client/api";
import { getProfilePhoto, saveProfilePhoto } from "../../client/storage";
import { cx } from "../functions/cx";
import { Icon, Notice } from "../Ui";
import { validateProfilePhotoFile } from "./functions/photoValidation";
import styles from "./ProfilePhoto.module.css";

/** Interactive avatar picker backed by local IndexedDB photo storage. */
export function ProfilePhoto({
  account,
  className,
}: {
  account: string;
  className?: string;
}) {
  const [photo, setPhoto] = useState<Blob>();
  const [src, setSrc] = useState<string>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    void getProfilePhoto(account)
      .then((value) => {
        if (current) setPhoto(value);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [account]);

  useEffect(() => {
    if (!photo) {
      setSrc(undefined);
      return;
    }
    const url = URL.createObjectURL(photo);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  async function save(file?: File) {
    setBusy(true);
    setError("");
    try {
      if (file) validateProfilePhotoFile(file);
      await saveProfilePhoto(account, file);
      setPhoto(file);
    } catch (problem) {
      setError(message(problem));
    } finally {
      setBusy(false);
    }
  }

  function change(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) void save(file);
  }

  return (
    <>
      <label
        className={cx(styles.control, className)}
        title="Change profile photo"
      >
        {src ? (
          <img src={src} alt="" onError={() => setSrc(undefined)} />
        ) : (
          <Icon name="person" size={40} />
        )}
        <span className={styles.camera}>
          <Icon name="camera" size={14} />
        </span>
        <input
          className="sr-only"
          type="file"
          aria-label="Change profile photo"
          accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
          disabled={busy}
          onChange={change}
        />
      </label>
      {error && <Notice error>{error}</Notice>}
    </>
  );
}
