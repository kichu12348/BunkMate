import type { Profile } from "../../../../domain/models";
import { ProfilePhoto } from "../../../../components/ProfilePhoto";
import { Icon } from "../../../../components/Ui";
import styles from "./ProfileSection.module.css";

/** Student profile card with editable avatar photo and student badge. */
export function ProfileSection({ profile }: { profile?: Profile | null }) {
  return (
    <div className={styles.profile}>
      <div className={styles.card}>
        {profile && <ProfilePhoto key={profile.id} account={profile.id} />}
        <div className={styles.info}>
          <h2>{profile?.username}</h2>
          <p>
            <Icon name="school" size={14} /> Student Account
          </p>
        </div>
      </div>
    </div>
  );
}
