import { Analytics } from "@/components/Analytics";
import "./frame.css";
import "./globals.css";

export const metadata = {
  title: "Headbop Maker – Free Photo to Beat-Synced Video",
  description: "Turn a photo or drawing into a short, beat-synced headbop video in your browser.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <>{children}<Analytics /></>;
}
