import { appConfig } from "@bunkmate/core/app-config";
import type { IconName } from "../../../components/Ui";

export interface SupportLinkItem {
  title: string;
  subtitle: string;
  icon: IconName;
  href: string;
  brand?: boolean;
}

export const supportLinks: readonly SupportLinkItem[] = [
  {
    title: appConfig.NAME,
    subtitle: appConfig.DESCRIPTION,
    icon: "happy-outline",
    href: "https://bunkmate.kichu.dpdns.org/",
    brand: true,
  },
  {
    title: "Contribute on GitHub",
    subtitle: "Star the repository & contribute",
    icon: "logo-github",
    href: "https://github.com/kichu12348/BunkMate",
  },
  {
    title: "Follow me on Instagram",
    subtitle: "blu blu blu",
    icon: "logo-instagram",
    href: "https://www.instagram.com/belulu.lulu",
  },
  {
    title: "Buy Me a Coffee",
    subtitle: "Support the development",
    icon: "cafe-outline",
    href: "https://buymeacoffee.com/rmahadevane",
  },
];
